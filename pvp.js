'use strict';

// Zero-dependency WebRTC P2P room transport using PeerJS signaling WebSocket.
// Supports 4-digit room code, QR join (?room=XXXX), up to 8 read-only spectators,
// AI assist consent rules (off/both/x/o), and strict disconnect vs resign separation.
const BoardPvP = (() => {
  const SIGNAL_URL = 'wss://0.peerjs.com/peerjs';
  const MAX_SPECTATORS = 8;
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];

  function randomToken(len = 8) {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let out = '';
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function generateRoomCode() {
    return String(1000 + Math.floor(Math.random() * 9000));
  }

  function sanitizeRoomCode(raw) {
    return String(raw || '').replace(/[^0-9]/g, '').slice(0, 6);
  }

  function defaultRules() {
    return { undo: 'consent', assist: 'off', assistCap: 3 };
  }

  function normalizeRules(r) {
    const base = defaultRules();
    if (!r || typeof r !== 'object') return base;
    let assist = 'off';
    if (r.assist === 'both' || r.assist === 'x' || r.assist === 'o') {
      assist = r.assist;
    }
    return {
      undo: r.undo === 'none' ? 'none' : 'consent',
      assist,
      assistCap: Number.isInteger(Number(r.assistCap)) ? Math.max(1, Math.min(6, Number(r.assistCap))) : 3
    };
  }

  function canUseAssist(rules, side) {
    if (!rules || rules.assist === 'off') return false;
    if (rules.assist === 'both') return true;
    if (rules.assist === 'x') return side === 1 || side === 'x';
    if (rules.assist === 'o') return side === 2 || side === 'o';
    return false;
  }

  function openSession(role, gameFamily, roomCode, callbacks = {}) {
    const code = sanitizeRoomCode(roomCode);
    const onStatus = typeof callbacks.onStatus === 'function' ? callbacks.onStatus : () => {};
    const onMessage = typeof callbacks.onMessage === 'function' ? callbacks.onMessage : () => {};
    const onSpectator = typeof callbacks.onSpectator === 'function' ? callbacks.onSpectator : () => {};

    if (!code || code.length < 4) {
      onStatus('error', 'invalidCode');
      return { role, roomCode: code, send: () => false, broadcastSpectators: () => {}, sendToSpectator: () => false, spectatorCount: () => 0, close: () => {}, isConnected: () => false };
    }
    if (typeof WebSocket === 'undefined' || typeof RTCPeerConnection === 'undefined') {
      onStatus('error', 'unsupported');
      return { role, roomCode: code, send: () => false, broadcastSpectators: () => {}, sendToSpectator: () => false, spectatorCount: () => 0, close: () => {}, isConnected: () => false };
    }

    const hostId = `taione-${gameFamily}-${code}-h`;
    const myId = role === 'host' ? hostId : `taione-${gameFamily}-${code}-g-${randomToken(5)}`;
    const token = randomToken(10);
    const guestConnId = 'dc_' + randomToken(6);
    let activeConnId = guestConnId;

    let ws = null;
    let pc = null;
    let dc = null;
    let remotePeerId = role === 'guest' ? hostId : null;
    let closed = false;
    let connected = false;
    let heartbeatTimer = null;
    let connectTimer = null;
    let reconnectTimer = null;
    let reconnectDelay = 3000;
    let pendingIce = [];
    let remoteDescSet = false;
    const spectators = new Map();

    function countConnectedSpectators() {
      let n = 0;
      for (const s of spectators.values()) if (s.connected) n++;
      return n;
    }

    function cleanupSpectator(peerId, notify = true) {
      const s = spectators.get(peerId);
      if (!s) return;
      spectators.delete(peerId);
      try { if (s.dc) { s.dc.onopen = s.dc.onclose = s.dc.onmessage = s.dc.onerror = null; s.dc.close(); } } catch {}
      try { if (s.pc) { s.pc.onicecandidate = s.pc.ondatachannel = s.pc.onconnectionstatechange = null; s.pc.close(); } } catch {}
      if (notify && !closed) onSpectator(null, countConnectedSpectators());
    }

    function wsSend(obj) {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
    }

    function cleanupPc() {
      remoteDescSet = false;
      pendingIce = [];
      if (dc) {
        try { dc.onopen = dc.onclose = dc.onmessage = dc.onerror = null; dc.close(); } catch {}
        dc = null;
      }
      if (pc) {
        try { pc.onicecandidate = pc.ondatachannel = pc.onconnectionstatechange = null; pc.close(); } catch {}
        pc = null;
      }
    }

    function wireDataChannel(channel) {
      dc = channel;
      const handleOpen = () => {
        if (closed || connected) return;
        if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
        connected = true;
        onStatus('connected', { roomCode: code });
      };
      dc.onopen = handleOpen;
      dc.onclose = () => {
        if (closed) return;
        const wasConnected = connected;
        connected = false;
        if (wasConnected) onStatus('disconnected', 'peerLeft');
      };
      dc.onerror = () => {
        if (!closed && !connected) onStatus('error', 'channelError');
      };
      dc.onmessage = ev => {
        if (closed) return;
        try {
          const data = JSON.parse(String(ev.data));
          onMessage(data);
        } catch {}
      };
      if (dc.readyState === 'open') handleOpen();
    }

    function createPeerConnection() {
      cleanupPc();
      pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pc.onicecandidate = ev => {
        if (ev.candidate && remotePeerId) {
          wsSend({ type: 'CANDIDATE', dst: remotePeerId, payload: { candidate: ev.candidate, type: 'data', connectionId: activeConnId } });
        }
      };
      pc.onconnectionstatechange = () => {
        if (closed || !pc) return;
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          if (connected) {
            connected = false;
            onStatus('disconnected', 'connectionLost');
          }
        }
      };
      return pc;
    }

    async function flushIce() {
      if (!pc || !remoteDescSet) return;
      while (pendingIce.length > 0) {
        const cand = pendingIce.shift();
        try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch {}
      }
    }

    async function startGuestOffer() {
      try {
        onStatus('connecting', { roomCode: code });
        if (connectTimer) clearTimeout(connectTimer);
        connectTimer = setTimeout(() => {
          connectTimer = null;
          if (!closed && !connected) {
            onStatus('error', 'networkError');
            close();
          }
        }, 15000);
        const conn = createPeerConnection();
        wireDataChannel(conn.createDataChannel('board-pvp', { ordered: true }));
        const offer = await conn.createOffer();
        await conn.setLocalDescription(offer);
        wsSend({
          type: 'OFFER', dst: hostId,
          payload: { sdp: conn.localDescription, type: 'data', connectionId: guestConnId, label: 'board-pvp', serialization: 'json', reliable: true, browser: 'Chrome' }
        });
      } catch {
        onStatus('error', 'offerFailed');
      }
    }

    async function handleSpectatorOffer(senderId, payload) {
      if (spectators.size >= MAX_SPECTATORS) return;
      cleanupSpectator(senderId, false);
      const specConnId = (payload && payload.connectionId) || ('dc_' + randomToken(6));
      const spec = { pc: null, dc: null, remoteDescSet: false, pendingIce: [], connected: false, connId: specConnId };
      spectators.set(senderId, spec);
      try {
        const conn = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        spec.pc = conn;
        conn.onicecandidate = ev => {
          if (ev.candidate) {
            wsSend({ type: 'CANDIDATE', dst: senderId, payload: { candidate: ev.candidate, type: 'data', connectionId: spec.connId } });
          }
        };
        conn.onconnectionstatechange = () => {
          if (closed) return;
          if (conn.connectionState === 'failed' || conn.connectionState === 'disconnected' || conn.connectionState === 'closed') {
            cleanupSpectator(senderId, true);
          }
        };
        conn.ondatachannel = ev => {
          spec.dc = ev.channel;
          const handleSpecOpen = () => {
            if (closed || !spectators.has(senderId) || spec.connected) return;
            spec.connected = true;
            onSpectator(senderId, countConnectedSpectators());
          };
          spec.dc.onopen = handleSpecOpen;
          spec.dc.onclose = () => cleanupSpectator(senderId, true);
          spec.dc.onerror = () => cleanupSpectator(senderId, true);
          if (spec.dc.readyState === 'open') handleSpecOpen();
        };
        const sdp = payload && payload.sdp ? payload.sdp : payload;
        await conn.setRemoteDescription(new RTCSessionDescription(sdp));
        spec.remoteDescSet = true;
        while (spec.pendingIce.length > 0) {
          const cand = spec.pendingIce.shift();
          try { await conn.addIceCandidate(new RTCIceCandidate(cand)); } catch {}
        }
        const answer = await conn.createAnswer();
        await conn.setLocalDescription(answer);
        wsSend({ type: 'ANSWER', dst: senderId, payload: { sdp: conn.localDescription, type: 'data', connectionId: spec.connId, browser: 'Chrome' } });
      } catch {
        cleanupSpectator(senderId, false);
      }
    }

    async function handleHostOffer(senderId, payload) {
      if (connected) { await handleSpectatorOffer(senderId, payload); return; }
      try {
        remotePeerId = senderId;
        activeConnId = (payload && payload.connectionId) || guestConnId;
        onStatus('connecting', { roomCode: code });
        const conn = createPeerConnection();
        conn.ondatachannel = ev => wireDataChannel(ev.channel);
        const sdp = payload && payload.sdp ? payload.sdp : payload;
        await conn.setRemoteDescription(new RTCSessionDescription(sdp));
        remoteDescSet = true;
        await flushIce();
        const answer = await conn.createAnswer();
        await conn.setLocalDescription(answer);
        wsSend({ type: 'ANSWER', dst: senderId, payload: { sdp: conn.localDescription, type: 'data', connectionId: activeConnId, browser: 'Chrome' } });
      } catch {
        onStatus('error', 'answerFailed');
      }
    }

    async function handleGuestAnswer(payload) {
      if (!pc) return;
      try {
        const sdp = payload && payload.sdp ? payload.sdp : payload;
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        remoteDescSet = true;
        await flushIce();
      } catch {
        onStatus('error', 'answerFailed');
      }
    }

    async function handleCandidate(senderId, payload) {
      const cand = payload && payload.candidate ? payload.candidate : payload;
      if (!cand) return;
      const spec = role === 'host' && senderId ? spectators.get(senderId) : null;
      if (spec) {
        if (spec.pc && spec.remoteDescSet) { try { await spec.pc.addIceCandidate(new RTCIceCandidate(cand)); } catch {} }
        else spec.pendingIce.push(cand);
        return;
      }
      if (pc && remoteDescSet) { try { await pc.addIceCandidate(new RTCIceCandidate(cand)); } catch {} }
      else pendingIce.push(cand);
    }

    onStatus('signaling', { roomCode: code });
    const url = `${SIGNAL_URL}?key=peerjs&id=${encodeURIComponent(myId)}&token=${encodeURIComponent(token)}`;

    function openSignalingWs(isReconnect = false) {
      if (closed) return false;
      if (ws) { try { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; ws.close(); } catch {} ws = null; }
      try { ws = new WebSocket(url); } catch { if (!isReconnect) onStatus('error', 'networkError'); return false; }
      ws.onopen = () => {
        if (closed) return;
        reconnectDelay = 3000;
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        heartbeatTimer = setInterval(() => wsSend({ type: 'HEARTBEAT' }), 20000);
      };
      ws.onmessage = ev => {
        if (closed) return;
        let msg;
        try { msg = JSON.parse(String(ev.data)); } catch { return; }
        if (msg.type === 'OPEN') {
          if (role === 'host') { if (!connected) onStatus('waiting', { roomCode: code }); }
          else startGuestOffer();
        } else if (msg.type === 'OFFER' && role === 'host') {
          handleHostOffer(msg['src'], msg.payload);
        } else if (msg.type === 'ANSWER' && role === 'guest') {
          handleGuestAnswer(msg.payload);
        } else if (msg.type === 'CANDIDATE') {
          handleCandidate(msg['src'], msg.payload);
        } else if (msg.type === 'ID-TAKEN') {
          if (!isReconnect) { onStatus('error', 'roomTaken'); close(); }
        } else if (msg.type === 'EXPIRE') {
          onStatus('error', 'roomNotFound'); close();
        } else if (msg.type === 'ERROR') {
          const m = String(msg.payload && msg.payload.msg || '');
          if (/not exist|unavailable/i.test(m)) { onStatus('error', 'roomNotFound'); close(); }
          else if (!connected) onStatus('error', 'signalError');
        } else if (msg.type === 'LEAVE' && msg['src'] === remotePeerId) {
          if (connected) { connected = false; onStatus('disconnected', 'peerLeft'); }
        }
      };
      ws.onerror = () => { if (!closed && !connected) onStatus('error', 'networkError'); };
      ws.onclose = () => {
        if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
        if (closed) return;
        if (role === 'host' && connected) {
          if (reconnectTimer) clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(() => { reconnectTimer = null; openSignalingWs(true); }, reconnectDelay);
          reconnectDelay = Math.min(15000, reconnectDelay * 2);
        } else if (!connected) {
          onStatus('error', 'networkError');
        }
      };
      return true;
    }

    if (!openSignalingWs(false)) {
      return { role, roomCode: code, send: () => false, broadcastSpectators: () => {}, sendToSpectator: () => false, spectatorCount: () => 0, close: () => {}, isConnected: () => false };
    }

    function send(obj) {
      if (closed || !connected || !dc || dc.readyState !== 'open') return false;
      try { dc.send(JSON.stringify(obj)); return true; } catch { return false; }
    }

    function sendToSpectator(peerId, obj) {
      if (closed) return false;
      const s = spectators.get(peerId);
      if (!s || !s.connected || !s.dc || s.dc.readyState !== 'open') return false;
      try { s.dc.send(JSON.stringify(obj)); return true; } catch { return false; }
    }

    function broadcastSpectators(obj) {
      if (closed) return;
      const raw = JSON.stringify(obj);
      for (const s of spectators.values()) {
        if (s.connected && s.dc && s.dc.readyState === 'open') { try { s.dc.send(raw); } catch {} }
      }
    }

    function close() {
      if (closed) return;
      closed = true;
      connected = false;
      if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
      if (connectTimer) { clearTimeout(connectTimer); connectTimer = null; }
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
      for (const peerId of Array.from(spectators.keys())) cleanupSpectator(peerId, false);
      cleanupPc();
      if (ws) { try { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; ws.close(); } catch {} ws = null; }
    }

    return { role, roomCode: code, send, sendToSpectator, broadcastSpectators, spectatorCount: countConnectedSpectators, close, isConnected: () => connected };
  }

  // Packet validation & anti-replay guard (also verified by P2P fault-injection test)
  function createProtocolGuard(matchId = 'm1') {
    let curMatchId = String(matchId);
    let lastSeq = 0;
    const seenIds = new Set();

    function reset(newMatchId) {
      curMatchId = String(newMatchId);
      lastSeq = 0;
      seenIds.clear();
    }

    function validateIncoming(pkt, expectedRole = null) {
      if (!pkt || typeof pkt !== 'object') return { ok: false, reason: 'malformed' };
      if (typeof pkt.type !== 'string') return { ok: false, reason: 'missingType' };
      if (pkt.matchId !== undefined && String(pkt.matchId) !== curMatchId) {
        return { ok: false, reason: 'staleMatch' };
      }
      if (expectedRole && pkt.from && pkt.from !== expectedRole) {
        return { ok: false, reason: 'wrongRole' };
      }
      if (pkt.type === 'move') {
        if (!Number.isInteger(pkt.seq) || pkt.seq <= lastSeq) {
          return { ok: false, reason: pkt.seq <= lastSeq ? 'duplicateOrOutOfOrder' : 'invalidSeq' };
        }
        if (!Number.isInteger(pkt.move) || pkt.move < 0 || pkt.move >= 81) {
          return { ok: false, reason: 'invalidMove' };
        }
        if (pkt.seq !== lastSeq + 1) {
          return { ok: false, reason: 'outOfOrder' };
        }
        const idKey = `${curMatchId}:${pkt.seq}`;
        if (seenIds.has(idKey)) return { ok: false, reason: 'duplicate' };
        seenIds.add(idKey);
        lastSeq = pkt.seq;
      }
      return { ok: true };
    }

    return { reset, validateIncoming, getLastSeq: () => lastSeq, getMatchId: () => curMatchId };
  }

  return {
    SIGNAL_URL,
    MAX_SPECTATORS,
    generateRoomCode,
    sanitizeRoomCode,
    defaultRules,
    normalizeRules,
    canUseAssist,
    createProtocolGuard,
    createRoom: (gameFamily, roomCode, cb) => openSession('host', gameFamily, roomCode, cb),
    joinRoom: (gameFamily, roomCode, cb) => openSession('guest', gameFamily, roomCode, cb)
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = BoardPvP;
}
