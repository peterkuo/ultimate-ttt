'use strict';

// Ultimate Tic-Tac-Toe Web App Controller
// Full alignment with TWO-PLAYER-GAME-SPEC.md (xiangqi master blueprint)
// MIT License — © 2026 TaiOne

(() => {
  const E = UltimateTTTEngine;
  const AI = UltimateTTTAI;
  const Classics = UltimateTTTClassics;
  const PvP = BoardPvP;

  const STORAGE_KEY = 'uttt_v1_state';
  const PREFS_KEY = 'uttt_v1_prefs';
  const SCHEMA_VERSION = 1;
  const VALID_EVAL_PROFILES = ['fast', 'deep', 'ultra'];
  const CANONICAL_URL = 'https://peterkuo.github.io/ultimate-ttt/';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // State
  let lang = 'en';
  let mode = 'solo'; // 'solo' | 'local' | 'online' | 'spectator' | 'study' | 'setup'
  let aiLevel = 4;
  let humanSide = E.X;
  let evalOn = false;
  let evalProfile = 'fast';
  let evalResult = null;
  let soundOn = true;
  let aiThinking = false;
  let aiTimer = null;

  // Game timeline (supports branching, undo/forward, history inspection)
  let initialState = E.createInitialState(E.X);
  let initialFen = null;
  let moveHistory = []; // array of moves 0..80
  let viewPly = 0;      // 0..moveHistory.length
  let currentState = E.cloneState(initialState);

  // Study mode state
  let verifiedGames = Classics.getVerifiedGames(E);
  let studyGame = null;
  let studyPly = 0;
  let studyTimer = null;
  let studyGuessMode = false;
  let studyCat = 'all';
  let studySearchTerm = '';
  let studyReturnSnapshot = null;

  // Setup mode state
  let setupState = E.createInitialState(E.X);
  let setupTool = 'x'; // 'x' | 'o' | 'erase'
  let setupClearBackup = null;

  // PvP state
  let pvpSession = null;
  let pvpGuard = PvP.createProtocolGuard('m1');
  let pvpOutSeq = 0;
  let pvpConnecting = false;
  let pvpRole = null; // 'host' | 'guest' | 'spectator'
  let pvpMySide = E.X;
  let pvpRoomCode = '';
  let pvpRules = PvP.defaultRules();
  let pvpLocalAssist = 'off';
  let pvpPendingRequest = null; // incoming consent request
  let pvpEndedReason = null; // 'resign_me' | 'resign_opp' | 'draw' | 'disconnect' | null
  let pvpSpecCount = 0;
  let pvpCreateSide = 'x';
  let pvpCreateUndo = 'consent';

  // DOM helpers
  const $ = id => document.getElementById(id);
  const el = {
    version: $('version'),
    activeVersion: $('activeVersion'),
    appTitle: $('appTitle'),
    modeBadge: $('modeBadge'),
    levelSelect: $('levelSelect'),
    pvpRoomBadge: $('pvpRoomBadge'),
    pvpRulesBtn: $('pvpRulesBtn'),
    language: $('language'),
    quickShareBtn: $('quickShareBtn'),
    help: $('help'),
    boardSvg: $('boardSvg'),
    statusText: $('statusText'),
    targetHint: $('targetHint'),
    statusMeta: $('statusMeta'),
    cancelConnectBtn: $('cancelConnectBtn'),
    resumeAiBtn: $('resumeAiBtn'),
    backToStudyBtn: $('backToStudyBtn'),
    pvpConsentBanner: $('pvpConsentBanner'),
    pvpConsentText: $('pvpConsentText'),
    pvpAcceptBtn: $('pvpAcceptBtn'),
    pvpDeclineBtn: $('pvpDeclineBtn'),
    evalSummaryBar: $('evalSummaryBar'),
    evalBarFill: $('evalBarFill'),
    evalSummaryText: $('evalSummaryText'),
    playBar: $('playBar'),
    undoBtn: $('undoBtn'),
    redoBtn: $('redoBtn'),
    swapBtn: $('swapBtn'),
    evalSlot: $('evalSlot'),
    evalBtn: $('evalBtn'),
    evalProfileSelect: $('evalProfileSelect'),
    newGameQuickBtn: $('newGameQuickBtn'),
    menuBtn: $('menuBtn'),
    moveLog: $('moveLog'),
    setupBar: $('setupBar'),
    setupToolX: $('setupToolX'),
    setupToolO: $('setupToolO'),
    setupToolErase: $('setupToolErase'),
    setupTurnBtn: $('setupTurnBtn'),
    setupTargetSelect: $('setupTargetSelect'),
    setupClearBtn: $('setupClearBtn'),
    setupShareBtn: $('setupShareBtn'),
    setupCancelBtn: $('setupCancelBtn'),
    setupStartBtn: $('setupStartBtn'),
    studyBar: $('studyBar'),
    studyTitle: $('studyTitle'),
    studyNote: $('studyNote'),
    studyMoves: $('studyMoves'),
    studyFirstBtn: $('studyFirstBtn'),
    studyPrevBtn: $('studyPrevBtn'),
    studyPlayBtn: $('studyPlayBtn'),
    studyPlayLabel: $('studyPlayLabel'),
    studyNextBtn: $('studyNextBtn'),
    studyEvalBtn: $('studyEvalBtn'),
    studyGuessBtn: $('studyGuessBtn'),
    studyTakeoverBtn: $('studyTakeoverBtn'),
    studyShareBtn: $('studyShareBtn'),
    studyListBtn: $('studyListBtn'),
    studyExitBtn: $('studyExitBtn'),
    studyStatus: $('studyStatus'),
    helpDialog: $('helpDialog'),
    close: $('close'),
    soundToggle: $('soundToggle'),
    newGameDialog: $('newGameDialog'),
    optSideX: $('optSideX'),
    optSideO: $('optSideO'),
    restartEndgameBtn: $('restartEndgameBtn'),
    newGameBtn: $('newGameBtn'),
    gameDialog: $('gameDialog'),
    soloAiBtn: $('soloAiBtn'),
    pvpBtn: $('pvpBtn'),
    studyLibraryBtn: $('studyLibraryBtn'),
    endgameBtn: $('endgameBtn'),
    notationBtn: $('notationBtn'),
    shareDialog: $('shareDialog'),
    shareSystemBtn: $('shareSystemBtn'),
    shareRoomRow: $('shareRoomRow'),
    shareRoomLinkBtn: $('shareRoomLinkBtn'),
    shareRoomQrBtn: $('shareRoomQrBtn'),
    sharePosLinkBtn: $('sharePosLinkBtn'),
    sharePosQrBtn: $('sharePosQrBtn'),
    shareNotationBtn: $('shareNotationBtn'),
    shareFallbackRow: $('shareFallbackRow'),
    shareFallbackInput: $('shareFallbackInput'),
    ioDialog: $('ioDialog'),
    copyFenBtn: $('copyFenBtn'),
    copyPgnBtn: $('copyPgnBtn'),
    downloadTxtBtn: $('downloadTxtBtn'),
    importFile: $('importFile'),
    importInput: $('importInput'),
    applyImportBtn: $('applyImportBtn'),
    importToStudyBtn: $('importToStudyBtn'),
    importToSetupBtn: $('importToSetupBtn'),
    importStatus: $('importStatus'),
    qrDialog: $('qrDialog'),
    qrBox: $('qrBox'),
    studyDialog: $('studyDialog'),
    studySearch: $('studySearch'),
    studyCats: $('studyCats'),
    studyList: $('studyList'),
    pvpDialog: $('pvpDialog'),
    pvpLobbyPanel: $('pvpLobbyPanel'),
    pvpActivePanel: $('pvpActivePanel'),
    pvpTabCreate: $('pvpTabCreate'),
    pvpTabJoin: $('pvpTabJoin'),
    pvpTabLocal: $('pvpTabLocal'),
    pvpPaneCreate: $('pvpPaneCreate'),
    pvpPaneJoin: $('pvpPaneJoin'),
    pvpPaneLocal: $('pvpPaneLocal'),
    pvpSideX: $('pvpSideX'),
    pvpSideO: $('pvpSideO'),
    pvpSideRand: $('pvpSideRand'),
    pvpUndoConsent: $('pvpUndoConsent'),
    pvpUndoNone: $('pvpUndoNone'),
    pvpAssistSelect: $('pvpAssistSelect'),
    pvpCreateBtn: $('pvpCreateBtn'),
    pvpCreatedBox: $('pvpCreatedBox'),
    pvpCreatedCode: $('pvpCreatedCode'),
    pvpQrBox: $('pvpQrBox'),
    pvpCopyInviteBtn: $('pvpCopyInviteBtn'),
    pvpJoinInput: $('pvpJoinInput'),
    pvpJoinBtn: $('pvpJoinBtn'),
    pvpLocalAssistSelect: $('pvpLocalAssistSelect'),
    pvpStartLocalBtn: $('pvpStartLocalBtn'),
    pvpLobbyStatus: $('pvpLobbyStatus'),
    pvpActiveInfo: $('pvpActiveInfo'),
    pvpActiveCopyBtn: $('pvpActiveCopyBtn'),
    pvpMidUndo: $('pvpMidUndo'),
    pvpMidAssist: $('pvpMidAssist'),
    pvpProposeRulesBtn: $('pvpProposeRulesBtn'),
    pvpActiveDrawBtn: $('pvpActiveDrawBtn'),
    pvpActiveRematchBtn: $('pvpActiveRematchBtn'),
    pvpActiveResignBtn: $('pvpActiveResignBtn'),
    pvpLeaveBtn: $('pvpLeaveBtn'),
    pvpActiveStatus: $('pvpActiveStatus'),
    errorEscape: $('errorEscape'),
    errorEscapeText: $('errorEscapeText'),
    errorReloadBtn: $('errorReloadBtn'),
    errorResetBtn: $('errorResetBtn'),
    errorDismissBtn: $('errorDismissBtn'),
    appToast: $('appToast')
  };

  function t(key) {
    return (messages[lang] && messages[lang][key]) || (messages.en && messages.en[key]) || key;
  }

  let toastTimer = null;
  let toastHideTimer = null;
  function showToast(msg) {
    if (!el.appToast) return;
    el.appToast.textContent = msg;
    if (toastTimer) clearTimeout(toastTimer);
    if (toastHideTimer) clearTimeout(toastHideTimer);
    try {
      if (typeof el.appToast.showPopover === 'function') el.appToast.showPopover();
      else el.appToast.hidden = false;
    } catch {
      el.appToast.hidden = false;
    }
    el.appToast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      el.appToast.classList.remove('is-visible');
      toastHideTimer = setTimeout(() => {
        try {
          if (typeof el.appToast.hidePopover === 'function') el.appToast.hidePopover();
          else el.appToast.hidden = true;
        } catch {
          el.appToast.hidden = true;
        }
      }, 200);
    }, 1800);
  }

  let audioCtx = null;
  function playClickSound(isWin = false) {
    if (!soundOn) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = isWin ? 'triangle' : 'sine';
      osc.frequency.value = isWin ? 540 : 320;
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (isWin ? 0.18 : 0.06));
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + (isWin ? 0.19 : 0.07));
    } catch {}
  }

  // Language setup
  function initLanguages() {
    el.language.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    el.language.appendChild(autoOpt);
    for (const code of Object.keys(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = messages[code].name;
      el.language.appendChild(opt);
    }

    const urlLang = new URLSearchParams(location.search).get('lang');
    let savedPref = 'auto';
    try {
      const rawPrefs = localStorage.getItem(PREFS_KEY);
      if (rawPrefs) {
        const p = JSON.parse(rawPrefs);
        if (p && typeof p === 'object' && !Array.isArray(p)) {
          if (typeof p.lang === 'string' && (p.lang === 'auto' || messages[p.lang])) savedPref = p.lang;
          if (Number.isInteger(p.aiLevel)) aiLevel = Math.max(1, Math.min(6, p.aiLevel));
          if (typeof p.soundOn === 'boolean') soundOn = p.soundOn;
          if (typeof p.evalProfile === 'string' && VALID_EVAL_PROFILES.includes(p.evalProfile)) evalProfile = p.evalProfile;
        } else {
          localStorage.removeItem(PREFS_KEY);
        }
      }
    } catch {
      try { localStorage.removeItem(PREFS_KEY); } catch {}
    }

    const chosen = (urlLang && messages[urlLang]) ? urlLang : savedPref;
    el.language.value = chosen;
    applyLanguage(chosen);
  }

  function applyLanguage(pref) {
    lang = (pref && pref !== 'auto' && messages[pref])
      ? pref
      : detectLanguage(navigator.languages || [], navigator.language);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('appTitle');
    el.language.options[0].textContent = t('auto');

    for (const node of document.querySelectorAll('[data-text]')) {
      const k = node.dataset.text;
      if (messages[lang] && messages[lang][k] !== undefined) node.textContent = t(k);
    }
    for (const node of document.querySelectorAll('[data-html]')) {
      const k = node.dataset.html;
      if (messages[lang] && messages[lang][k] !== undefined) node.innerHTML = t(k);
    }

    // Populate difficulty dropdown
    el.levelSelect.innerHTML = '';
    for (let lv = 1; lv <= 6; lv++) {
      const opt = document.createElement('option');
      opt.value = String(lv);
      opt.textContent = t('level' + lv);
      el.levelSelect.appendChild(opt);
    }
    el.levelSelect.value = String(aiLevel);
    el.evalProfileSelect.value = evalProfile;
    el.soundToggle.checked = soundOn;
    el.studySearch.placeholder = t('studySearchPlaceholder');

    // Localized accessible labels for icon/select controls
    el.levelSelect.setAttribute('aria-label', t('levelLabel'));
    el.language.setAttribute('aria-label', t('language'));
    el.evalProfileSelect.setAttribute('aria-label', t('evalStrength'));
    el.quickShareBtn.setAttribute('aria-label', t('shareTitle'));
    el.quickShareBtn.setAttribute('title', t('shareTitle'));
    el.help.setAttribute('aria-label', t('help'));
    el.help.setAttribute('title', t('help'));
    if (el.close) el.close.setAttribute('aria-label', t('close'));
    if (el.errorDismissBtn) el.errorDismissBtn.setAttribute('aria-label', t('close'));

    populateSetupTargets();
    renderAll();
  }

  function savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        lang: el.language.value,
        aiLevel,
        soundOn,
        evalProfile
      }));
    } catch {}
  }

  function saveGameState() {
    window._utttBusy = (mode === 'online' || moveHistory.length > 0);
    if (mode === 'online' || mode === 'spectator' || mode === 'study' || mode === 'setup') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        mode,
        humanSide,
        initialFen,
        moveHistory,
        viewPly,
        pvpLocalAssist
      }));
    } catch {}
  }

  function restoreGameState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || !Array.isArray(d.moveHistory)) {
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      if (d.schemaVersion !== undefined && d.schemaVersion !== SCHEMA_VERSION) {
        return false;
      }
      if (!d.moveHistory.every(m => Number.isInteger(m) && m >= 0 && m < 81)) {
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      const start = d.initialFen ? E.fromFen(String(d.initialFen)) : E.createInitialState(E.X);
      if (!start) {
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      const replayed = E.replayMoves(d.moveHistory, start);
      if (!replayed) {
        localStorage.removeItem(STORAGE_KEY);
        return false;
      }
      initialState = start;
      initialFen = d.initialFen ? String(d.initialFen) : null;
      moveHistory = d.moveHistory.slice();
      const rawPly = Number(d.viewPly);
      viewPly = Number.isFinite(rawPly)
        ? Math.max(0, Math.min(moveHistory.length, Math.trunc(rawPly)))
        : moveHistory.length;
      humanSide = d.humanSide === E.O ? E.O : E.X;
      mode = d.mode === 'local' ? 'local' : 'solo';
      pvpLocalAssist = typeof d.pvpLocalAssist === 'string' ? d.pvpLocalAssist : 'off';
      recomputeCurrentState();
      return true;
    } catch {
      try { localStorage.removeItem(STORAGE_KEY); } catch {}
      return false;
    }
  }

  function recomputeCurrentState() {
    currentState = E.replayMoves(moveHistory.slice(0, viewPly), initialState) || E.cloneState(initialState);
  }

  function getActiveState() {
    if (mode === 'setup') return setupState;
    return currentState;
  }

  function canCurrentSideEvaluate() {
    if (mode === 'solo' || mode === 'study' || mode === 'setup') return true;
    if (mode === 'local') {
      return PvP.canUseAssist({ assist: pvpLocalAssist }, currentState.turn);
    }
    if (mode === 'online') {
      return PvP.canUseAssist(pvpRules, pvpMySide);
    }
    return false;
  }

  function computeEvaluationIfEnabled() {
    if (!evalOn || !canCurrentSideEvaluate()) {
      evalResult = null;
      return;
    }
    const st = getActiveState();
    const oppLv = (mode === 'solo' && !studyReturnSnapshot) ? aiLevel : 6;
    evalResult = AI.evaluatePosition(st, { profile: evalProfile, opponentLevel: oppLv });
  }

  // Board SVG Rendering (540 x 540)
  function svgEl(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
  }

  function renderBoard() {
    const svg = el.boardSvg;
    svg.innerHTML = '';
    const st = getActiveState();
    const activeMask = (mode === 'setup') ? 0x1FF : E.getActiveBoardsMask(st);
    const pad = 12;
    const total = 540 - pad * 2; // 516
    const macroGap = 10;
    const macroSize = (total - macroGap * 2) / 3; // 165.33
    const cellSize = macroSize / 3;

    // Background
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 540, height: 540, fill: '#efe8d8', rx: 12 }));

    // Top-3 eval map for overlay
    const evalMap = new Map();
    if (evalOn && evalResult && evalResult.topMoves && !st.finished) {
      evalResult.topMoves.slice(0, 3).forEach((m, idx) => {
        evalMap.set(m.move, { rank: idx + 1, winRate: m.winRate });
      });
    }

    for (let b = 0; b < 9; b++) {
      const br = (b / 3) | 0;
      const bc = b % 3;
      const bx = pad + bc * (macroSize + macroGap);
      const by = pad + br * (macroSize + macroGap);
      const macroOwner = E.getMacroCell(st, b);
      const isClosed = macroOwner !== E.EMPTY;
      const isActive = !st.finished && ((activeMask >> b) & 1) !== 0 && !isClosed;

      const fill = isClosed
        ? (macroOwner === E.X ? '#f8e6e5' : macroOwner === E.O ? '#e3eef7' : '#e2ddd0')
        : (isActive ? '#fffdf6' : '#e5decb');
      const stroke = isActive ? '#38574a' : '#c6beae';
      const strokeW = isActive ? 3.5 : 1.5;

      // Sub-board container
      svg.appendChild(svgEl('rect', {
        x: bx, y: by, width: macroSize, height: macroSize,
        rx: 8, fill, stroke, 'stroke-width': strokeW
      }));

      // Sub-board coordinate label (WCAG AA contrast)
      const label = svgEl('text', {
        x: bx + 5, y: by + 13,
        fill: isActive ? '#38574a' : '#5a5348',
        'font-size': 10, 'font-weight': 700, 'pointer-events': 'none'
      });
      label.textContent = E.MACRO_NAMES[b];
      svg.appendChild(label);

      // Internal 3x3 grid lines
      for (let k = 1; k <= 2; k++) {
        svg.appendChild(svgEl('line', {
          x1: bx + cellSize * k, y1: by + 6,
          x2: bx + cellSize * k, y2: by + macroSize - 6,
          stroke: '#d3cbb9', 'stroke-width': 1.2
        }));
        svg.appendChild(svgEl('line', {
          x1: bx + 6, y1: by + cellSize * k,
          x2: bx + macroSize - 6, y2: by + cellSize * k,
          stroke: '#d3cbb9', 'stroke-width': 1.2
        }));
      }

      // Draw 9 micro cells
      for (let c = 0; c < 9; c++) {
        const cr = (c / 3) | 0;
        const cc = c % 3;
        const cx = bx + cc * cellSize;
        const cy = by + cr * cellSize;
        const move = b * 9 + c;
        const cellVal = E.getCell(st, move);
        const isLast = (st.lastMove === move && mode !== 'setup');

        if (isLast) {
          svg.appendChild(svgEl('rect', {
            x: cx + 2, y: cy + 2, width: cellSize - 4, height: cellSize - 4,
            rx: 5, fill: '#f6e2a8', stroke: '#c7a44b', 'stroke-width': 1.2, opacity: 0.9
          }));
        }

        // Clickable target rect
        const playable = mode === 'setup' || (isActive && cellVal === E.EMPTY);
        const hit = svgEl('rect', {
          x: cx + 1, y: cy + 1, width: cellSize - 2, height: cellSize - 2,
          rx: 5,
          fill: 'transparent',
          class: playable ? 'cell-playable' : '',
          style: playable ? 'cursor:pointer' : 'cursor:default'
        });
        hit.dataset.move = String(move);
        if (playable) {
          hit.setAttribute('role', 'button');
          hit.setAttribute('tabindex', '0');
          hit.setAttribute('aria-label', E.moveToNotation(move));
          hit.addEventListener('click', () => handleCellClick(move));
          hit.addEventListener('keydown', ev => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              handleCellClick(move);
            }
          });
        }
        svg.appendChild(hit);

        // Draw X or O piece
        const midX = cx + cellSize / 2;
        const midY = cy + cellSize / 2;
        const r = cellSize * 0.28;
        if (cellVal === E.X) {
          const op = isClosed ? 0.28 : 1;
          svg.appendChild(svgEl('line', {
            x1: midX - r, y1: midY - r, x2: midX + r, y2: midY + r,
            stroke: '#b52b27', 'stroke-width': 4.2, 'stroke-linecap': 'round', opacity: op, 'pointer-events': 'none'
          }));
          svg.appendChild(svgEl('line', {
            x1: midX + r, y1: midY - r, x2: midX - r, y2: midY + r,
            stroke: '#b52b27', 'stroke-width': 4.2, 'stroke-linecap': 'round', opacity: op, 'pointer-events': 'none'
          }));
        } else if (cellVal === E.O) {
          const op = isClosed ? 0.28 : 1;
          svg.appendChild(svgEl('circle', {
            cx: midX, cy: midY, r: r * 0.96,
            fill: 'none', stroke: '#245985', 'stroke-width': 4, opacity: op, 'pointer-events': 'none'
          }));
        } else if (evalMap.has(move) && isActive) {
          const ev = evalMap.get(move);
          const badgeFill = ev.rank === 1 ? '#38574a' : '#524c42';
          svg.appendChild(svgEl('circle', {
            cx: midX, cy: midY, r: cellSize * 0.28,
            fill: badgeFill, opacity: ev.rank === 1 ? 0.92 : 0.78, 'pointer-events': 'none'
          }));
          const txt = svgEl('text', {
            x: midX, y: midY + 4, 'text-anchor': 'middle',
            fill: '#ffffff', 'font-size': 11, 'font-weight': 700, 'pointer-events': 'none'
          });
          txt.textContent = `${Math.round(ev.winRate * 100)}%`;
          svg.appendChild(txt);
        }
      }

      // Macro overlay for closed sub-boards
      if (isClosed) {
        const mx = bx + macroSize / 2;
        const my = by + macroSize / 2;
        const mr = macroSize * 0.30;
        if (macroOwner === E.X) {
          svg.appendChild(svgEl('line', {
            x1: mx - mr, y1: my - mr, x2: mx + mr, y2: my + mr,
            stroke: '#b52b27', 'stroke-width': 11, 'stroke-linecap': 'round', opacity: 0.88, 'pointer-events': 'none'
          }));
          svg.appendChild(svgEl('line', {
            x1: mx + mr, y1: my - mr, x2: mx - mr, y2: my + mr,
            stroke: '#b52b27', 'stroke-width': 11, 'stroke-linecap': 'round', opacity: 0.88, 'pointer-events': 'none'
          }));
        } else if (macroOwner === E.O) {
          svg.appendChild(svgEl('circle', {
            cx: mx, cy: my, r: mr,
            fill: 'none', stroke: '#245985', 'stroke-width': 10.5, opacity: 0.88, 'pointer-events': 'none'
          }));
        } else {
          const eq = svgEl('text', {
            x: mx, y: my + 16, 'text-anchor': 'middle',
            fill: '#595247', 'font-size': 48, 'font-weight': 700, 'pointer-events': 'none'
          });
          eq.textContent = '=';
          svg.appendChild(eq);
        }
      }
    }

    // Macro winning line highlight
    if (st.finished && st.winLine && st.winLine.length === 3) {
      const centerOf = b => {
        const br = (b / 3) | 0;
        const bc = b % 3;
        return [
          pad + bc * (macroSize + macroGap) + macroSize / 2,
          pad + br * (macroSize + macroGap) + macroSize / 2
        ];
      };
      const [x1, y1] = centerOf(st.winLine[0]);
      const [x2, y2] = centerOf(st.winLine[2]);
      svg.appendChild(svgEl('line', {
        x1, y1, x2, y2,
        stroke: st.winner === E.X ? '#b52b27' : '#245985',
        'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.65, 'pointer-events': 'none'
      }));
    }
  }

  function renderStatus() {
    const st = getActiveState();
    // Mode badge
    const badgeMap = {
      solo: ['modeSolo', ''],
      local: ['modeLocal', 'is-pvp'],
      online: ['modeOnline', 'is-pvp'],
      spectator: ['modeSpectator', 'is-pvp'],
      study: ['modeStudy', 'is-study'],
      setup: ['modeSetup', 'is-setup']
    };
    const [bKey, bCls] = badgeMap[mode] || ['modeSolo', ''];
    if (mode === 'solo') {
      const sideLabel = humanSide === E.X ? 'X' : 'O';
      el.modeBadge.textContent = `${t(bKey)} · ${sideLabel}`;
      el.modeBadge.className = 'mode-badge ' + (humanSide === E.X ? 'is-side-x' : 'is-side-o');
    } else {
      el.modeBadge.textContent = t(bKey);
      el.modeBadge.className = 'mode-badge' + (bCls ? ' ' + bCls : '');
    }

    el.levelSelect.hidden = (mode !== 'solo' || pvpConnecting);
    el.pvpRoomBadge.hidden = !(mode === 'online' || mode === 'spectator' || (pvpConnecting && pvpRoomCode));
    el.pvpRulesBtn.hidden = (mode !== 'online');
    if (mode === 'online' || mode === 'spectator' || (pvpConnecting && pvpRoomCode)) {
      const specSuffix = pvpSpecCount > 0 ? ` · ${t('pvpSpecCount')} ${pvpSpecCount}` : '';
      el.pvpRoomBadge.textContent = `#${pvpRoomCode}${specSuffix}`;
    }

    // Panels visibility
    el.playBar.hidden = (mode === 'setup' || mode === 'study');
    el.setupBar.hidden = (mode !== 'setup');
    el.studyBar.hidden = (mode !== 'study');
    el.moveLog.hidden = (mode === 'setup' || mode === 'study');
    el.backToStudyBtn.hidden = !studyReturnSnapshot || mode === 'study';
    if (el.cancelConnectBtn) el.cancelConnectBtn.hidden = !(pvpConnecting && pvpRole === 'guest');

    // Status text & target sub-board hint
    if (mode === 'setup') {
      el.statusText.textContent = st.turn === E.X ? t('turnX') : t('turnO');
      el.targetHint.textContent = st.activeBoard >= 0
        ? `${t('targetForced')}: ${E.MACRO_NAMES[st.activeBoard]}`
        : t('targetFree');
    } else if (pvpConnecting && pvpRole === 'guest') {
      el.statusText.textContent = `${t('pvpJoining')} #${pvpRoomCode}`;
      el.targetHint.textContent = '';
    } else if (pvpEndedReason === 'resign_me') {
      el.statusText.textContent = t('pvpYouResigned');
      el.targetHint.textContent = '';
    } else if (pvpEndedReason === 'resign_opp') {
      el.statusText.textContent = t('pvpOpponentResigned');
      el.targetHint.textContent = '';
    } else if (pvpEndedReason === 'draw') {
      el.statusText.textContent = t('pvpDrawAgreed');
      el.targetHint.textContent = '';
    } else if (pvpEndedReason === 'disconnect') {
      el.statusText.textContent = navigator.onLine ? t('pvpDisconnected') : t('pvpSelfOffline');
      el.targetHint.textContent = '';
    } else if (aiThinking) {
      el.statusText.textContent = t('aiThinking');
      el.targetHint.textContent = '';
    } else if (st.finished) {
      el.statusText.textContent = st.winner === E.X ? t('winX') : st.winner === E.O ? t('winO') : t('drawGame');
      el.targetHint.textContent = '';
    } else {
      el.statusText.textContent = st.turn === E.X ? t('turnX') : t('turnO');
      el.targetHint.textContent = st.activeBoard >= 0
        ? `${t('targetForced')}: ${E.MACRO_NAMES[st.activeBoard]}`
        : t('targetFree');
    }

    el.statusMeta.textContent = mode === 'study'
      ? `${studyPly}/${studyGame ? studyGame.validMoves.length : 0}`
      : `#${viewPly}/${moveHistory.length}`;

    // Resume AI button when AI's turn is paused (including history inspection or imported O-to-move)
    const showResume = (mode === 'solo' && !pvpConnecting && !st.finished && !aiThinking && st.turn !== humanSide);
    el.resumeAiBtn.hidden = !showResume;

    // Highlight New Game button as primary CTA when game finishes
    const isGameOver = Boolean(st.finished || pvpEndedReason);
    el.newGameQuickBtn.classList.toggle('primary-btn', isGameOver && mode !== 'online' && mode !== 'spectator');

    // Action buttons state
    const allowUndo = mode === 'online' ? (pvpRules.undo === 'consent' && viewPly > 0 && !pvpEndedReason) : (viewPly > 0 && mode !== 'spectator');
    const allowRedo = (mode !== 'online' && mode !== 'spectator' && viewPly < moveHistory.length);
    el.undoBtn.disabled = !allowUndo || aiThinking;
    el.redoBtn.disabled = !allowRedo || aiThinking;
    el.swapBtn.disabled = (mode !== 'solo') || aiThinking;

    const evalAllowed = canCurrentSideEvaluate();
    el.evalBtn.disabled = !evalAllowed;
    el.evalBtn.setAttribute('aria-pressed', String(evalOn && evalAllowed));
    el.studyEvalBtn.setAttribute('aria-pressed', String(evalOn));

    // Eval summary bar
    if (evalOn && evalAllowed && evalResult) {
      el.evalSummaryBar.hidden = false;
      const sideXProb = st.turn === E.X ? evalResult.winRate : (1 - evalResult.winRate);
      el.evalBarFill.style.width = `${Math.round(sideXProb * 100)}%`;
      const ctxTag = (mode === 'solo' && !studyReturnSnapshot) ? ` (${t('evalVsLv')}${aiLevel})` : '';
      const bestStr = evalResult.bestMove >= 0 ? ` · ${t('evalBest')} ${E.moveToNotation(evalResult.bestMove)}` : '';
      const mateStr = evalResult.mateIn
        ? ` · ${evalResult.mateIn > 0 ? t('evalMateIn') : t('evalLossIn')} ${Math.abs(evalResult.mateIn)}`
        : '';
      el.evalSummaryText.textContent = `${t('evalLabel')}${ctxTag}: X ${Math.round(sideXProb * 100)}% / O ${Math.round((1 - sideXProb) * 100)}%${bestStr}${mateStr}`;
    } else {
      el.evalSummaryBar.hidden = true;
    }
  }

  function renderMoveLog() {
    el.moveLog.innerHTML = '';
    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'move-chip' + (viewPly === 0 ? ' is-current' : '');
    startBtn.textContent = '0';
    startBtn.onclick = () => jumpToPly(0);
    el.moveLog.appendChild(startBtn);

    let turnTracker = initialState.turn;
    for (let i = 0; i < moveHistory.length; i++) {
      const mv = moveHistory[i];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `move-chip ${turnTracker === E.X ? 'is-x' : 'is-o'}${viewPly === i + 1 ? ' is-current' : ''}`;
      chip.textContent = `${i + 1}. ${E.moveToNotation(mv)}`;
      chip.onclick = () => jumpToPly(i + 1);
      el.moveLog.appendChild(chip);
      turnTracker = turnTracker === E.X ? E.O : E.X;
    }
    el.moveLog.scrollTop = el.moveLog.scrollHeight;
  }

  function renderAll() {
    computeEvaluationIfEnabled();
    renderBoard();
    renderStatus();
    if (mode !== 'setup' && mode !== 'study') renderMoveLog();
    if (mode === 'study') renderStudyBar();
    if (mode === 'setup') renderSetupControls();
  }

  function jumpToPly(ply) {
    if (mode === 'online' || mode === 'spectator' || aiThinking) return;
    viewPly = Math.max(0, Math.min(moveHistory.length, ply));
    recomputeCurrentState();
    saveGameState();
    renderAll();
  }

  // Handling Board Clicks
  function handleCellClick(move) {
    if (aiThinking) return;

    if (mode === 'setup') {
      const b = (move / 9) | 0;
      const c = move % 9;
      if (setupTool === 'x') {
        setupState.oBoards[b] &= ~(1 << c);
        setupState.xBoards[b] |= (1 << c);
      } else if (setupTool === 'o') {
        setupState.xBoards[b] &= ~(1 << c);
        setupState.oBoards[b] |= (1 << c);
      } else {
        setupState.xBoards[b] &= ~(1 << c);
        setupState.oBoards[b] &= ~(1 << c);
      }
      setupClearBackup = null;
      E.recomputeMacros(setupState);
      renderAll();
      return;
    }

    if (mode === 'study') {
      if (!studyGuessMode || !studyGame || studyPly >= studyGame.validMoves.length) return;
      const expected = studyGame.validMoves[studyPly];
      if (move === expected) {
        playClickSound(false);
        el.studyStatus.textContent = t('studyGuessRight');
        goStudyPly(studyPly + 1);
      } else {
        el.studyStatus.textContent = t('studyGuessWrong');
      }
      return;
    }

    if (pvpConnecting || mode === 'spectator' || pvpEndedReason) return;
    if (mode === 'solo' && currentState.turn !== humanSide) return;
    if (mode === 'online' && currentState.turn !== pvpMySide) return;

    if (!E.isLegalMove(currentState, move)) return;

    applyPlayMove(move, true);
  }

  function applyPlayMove(move, isLocalAction = true) {
    if (viewPly < moveHistory.length) {
      moveHistory = moveHistory.slice(0, viewPly);
    }
    const next = E.applyMove(currentState, move);
    if (!next) return;
    moveHistory.push(move);
    viewPly = moveHistory.length;
    currentState = next;
    playClickSound(next.finished);

    if (mode === 'online' && isLocalAction && pvpSession) {
      pvpOutSeq += 1;
      const pkt = { type: 'move', matchId: pvpGuard.getMatchId(), seq: pvpOutSeq, move, from: pvpRole };
      pvpSession.send(pkt);
      if (pvpRole === 'host') {
        pvpSession.broadcastSpectators({ type: 'state', fen: E.toFen(currentState), moves: moveHistory, rules: pvpRules });
      }
    }

    saveGameState();
    renderAll();

    if (mode === 'solo' && !currentState.finished && currentState.turn !== humanSide) {
      scheduleAiMove();
    }
  }

  function scheduleAiMove() {
    if (aiTimer) clearTimeout(aiTimer);
    aiThinking = true;
    renderStatus();
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (mode !== 'solo' || currentState.finished || currentState.turn === humanSide) {
        aiThinking = false;
        renderAll();
        return;
      }
      const mv = AI.chooseMove(currentState, aiLevel);
      aiThinking = false;
      if (mv >= 0 && E.isLegalMove(currentState, mv)) {
        applyPlayMove(mv, false);
      } else {
        renderAll();
      }
    }, 60);
  }

  // Setup Mode
  function populateSetupTargets() {
    el.setupTargetSelect.innerHTML = '';
    const freeOpt = document.createElement('option');
    freeOpt.value = '-1';
    freeOpt.textContent = t('setupTargetFree');
    el.setupTargetSelect.appendChild(freeOpt);
    for (let b = 0; b < 9; b++) {
      const opt = document.createElement('option');
      opt.value = String(b);
      opt.textContent = E.MACRO_NAMES[b];
      el.setupTargetSelect.appendChild(opt);
    }
  }

  function enterSetupMode(fromState = null) {
    stopStudyPlayback();
    mode = 'setup';
    setupState = E.cloneState(fromState || currentState);
    setupClearBackup = null;
    renderAll();
  }

  function renderSetupControls() {
    el.setupToolX.setAttribute('aria-pressed', String(setupTool === 'x'));
    el.setupToolO.setAttribute('aria-pressed', String(setupTool === 'o'));
    el.setupToolErase.setAttribute('aria-pressed', String(setupTool === 'erase'));
    el.setupTurnBtn.textContent = setupState.turn === E.X ? t('turnX') : t('turnO');
    el.setupTargetSelect.value = String(setupState.activeBoard);
    el.setupClearBtn.textContent = setupClearBackup ? `↶ ${t('undo')}` : t('setupClear');
  }

  // Study Mode
  function stopStudyPlayback() {
    if (studyTimer) { clearInterval(studyTimer); studyTimer = null; }
    el.studyPlayBtn.setAttribute('aria-pressed', 'false');
    el.studyPlayLabel.textContent = t('studyPlay');
  }

  function openStudyDialog() {
    renderStudyLibrary();
    el.studyDialog.showModal();
  }

  function renderStudyLibrary() {
    el.studyCats.innerHTML = '';
    for (const c of Classics.CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn';
      btn.setAttribute('aria-pressed', String(studyCat === c.id));
      btn.textContent = lang === 'zh-TW' ? c.zhTW : lang === 'zh-CN' ? c.zhCN : c.en;
      btn.onclick = () => { studyCat = c.id; renderStudyLibrary(); };
      el.studyCats.appendChild(btn);
    }

    el.studyList.innerHTML = '';
    const q = studySearchTerm.trim().toLowerCase();
    for (const g of verifiedGames) {
      if (studyCat !== 'all' && g.cat !== studyCat) continue;
      const title = lang === 'zh-TW' ? g.title.zhTW : lang === 'zh-CN' ? g.title.zhCN : g.title.en;
      const note = lang === 'zh-TW' ? g.note.zhTW : lang === 'zh-CN' ? g.note.zhCN : g.note.en;
      if (q && !title.toLowerCase().includes(q) && !note.toLowerCase().includes(q)) continue;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'menu-item';
      const stg = document.createElement('strong');
      stg.textContent = `${title} (${g.validMoves.length})`;
      const sp = document.createElement('span');
      sp.textContent = note;
      item.appendChild(stg);
      item.appendChild(sp);
      item.onclick = () => {
        el.studyDialog.close();
        startStudyGame(g, 0);
      };
      el.studyList.appendChild(item);
    }
  }

  function startStudyGame(game, startPly = 0) {
    stopStudyPlayback();
    leavePvpSession(false);
    mode = 'study';
    studyGame = game;
    studyGuessMode = false;
    studyReturnSnapshot = null;
    el.studyStatus.textContent = '';
    goStudyPly(startPly);
  }

  function goStudyPly(ply) {
    if (!studyGame) return;
    studyPly = Math.max(0, Math.min(studyGame.validMoves.length, ply));
    const base = studyGame.fen ? E.fromFen(studyGame.fen) : E.createInitialState(E.X);
    currentState = E.replayMoves(studyGame.validMoves.slice(0, studyPly), base) || base;
    renderAll();
  }

  function renderStudyBar() {
    if (!studyGame) return;
    el.studyTitle.textContent = lang === 'zh-TW' ? studyGame.title.zhTW : lang === 'zh-CN' ? studyGame.title.zhCN : studyGame.title.en;
    el.studyNote.textContent = lang === 'zh-TW' ? studyGame.note.zhTW : lang === 'zh-CN' ? studyGame.note.zhCN : studyGame.note.en;
    el.studyGuessBtn.setAttribute('aria-pressed', String(studyGuessMode));

    el.studyMoves.innerHTML = '';
    for (let i = 0; i < studyGame.validMoves.length; i++) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'move-chip' + (studyPly === i + 1 ? ' is-current' : '');
      chip.textContent = `${i + 1}. ${E.moveToNotation(studyGame.validMoves[i])}`;
      chip.onclick = () => { stopStudyPlayback(); goStudyPly(i + 1); };
      el.studyMoves.appendChild(chip);
    }
  }

  // Sharing & QR
  function getCleanAppUrl() {
    if (location.origin === 'null' || location.protocol === 'file:') return CANONICAL_URL;
    return location.origin + location.pathname;
  }

  function buildShareUrl(kind = 'pos') {
    const base = getCleanAppUrl();
    if (kind === 'room' && pvpRoomCode) {
      return `${base}?room=${encodeURIComponent(pvpRoomCode)}`;
    }
    const fen = E.toFen(getActiveState());
    return `${base}#fen=${encodeURIComponent(fen)}`;
  }

  async function shareCleanApp() {
    const url = getCleanAppUrl();
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('appTitle'), text: t('shareText'), url });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyText(url);
  }

  function renderQrInto(container, text) {
    container.innerHTML = '';
    try {
      const svgStr = QrEncode(text, 'svg', { ecc: 'medium', border: 2 });
      container.innerHTML = svgStr;
    } catch {
      container.textContent = text;
    }
  }

  async function copyText(str) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(str);
        showToast(t('shareCopied'));
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      if (ok) {
        showToast(t('shareCopied'));
        return true;
      }
    } catch {}
    el.shareFallbackRow.hidden = false;
    el.shareFallbackInput.value = str;
    if (el.shareDialog.open) el.shareFallbackInput.select();
    showToast(t('shareCopyFail'));
    return false;
  }

  function openQrModal(url) {
    renderQrInto(el.qrBox, url);
    el.qrDialog.showModal();
  }

  // Online P2P Flow
  function nextDeterministicMatchId() {
    const cur = String(pvpGuard.getMatchId() || 'm1');
    const num = Number(cur.replace(/\D/g, '')) || 1;
    return 'm' + (num + 1);
  }

  function leavePvpSession(switchToSolo = true) {
    if (pvpSession) { pvpSession.close(); pvpSession = null; }
    pvpConnecting = false;
    pvpRole = null;
    pvpRoomCode = '';
    pvpEndedReason = null;
    pvpPendingRequest = null;
    pvpSpecCount = 0;
    el.pvpConsentBanner.hidden = true;
    if (switchToSolo) {
      mode = 'solo';
      renderAll();
    }
  }

  function startOnlineRoom(role, code) {
    leavePvpSession(false);
    pvpRole = role;
    pvpRoomCode = PvP.sanitizeRoomCode(code);
    pvpConnecting = (role === 'guest');
    pvpEndedReason = null;
    pvpPendingRequest = null;
    pvpGuard.reset('m1');
    pvpOutSeq = 0;

    if (role === 'host') {
      pvpRules = PvP.normalizeRules({ undo: pvpCreateUndo, assist: el.pvpAssistSelect.value });
      pvpMySide = pvpCreateSide === 'rand' ? (Math.random() < 0.5 ? E.X : E.O) : (pvpCreateSide === 'o' ? E.O : E.X);
      el.pvpCreatedCode.textContent = pvpRoomCode;
      el.pvpCreatedBox.hidden = false;
      renderQrInto(el.pvpQrBox, buildShareUrl('room'));
      el.pvpLobbyStatus.textContent = t('pvpWaiting');
    } else {
      el.pvpLobbyStatus.textContent = `${t('pvpJoining')} #${pvpRoomCode}`;
      renderAll();
    }

    const fn = role === 'host' ? PvP.createRoom : PvP.joinRoom;
    pvpSession = fn('ultimate-ttt', pvpRoomCode, {
      onStatus: (st, detail) => {
        if (st === 'waiting' || st === 'connecting' || st === 'signaling') {
          el.pvpLobbyStatus.textContent = role === 'guest' ? `${t('pvpJoining')} #${pvpRoomCode}` : t('pvpWaiting');
          if (role === 'guest') renderStatus();
        } else if (st === 'connected') {
          pvpConnecting = false;
          mode = 'online';
          initialState = E.createInitialState(E.X);
          initialFen = null;
          moveHistory = [];
          viewPly = 0;
          recomputeCurrentState();
          if (role === 'host') {
            pvpSession.send({
              type: 'init',
              matchId: pvpGuard.getMatchId(),
              hostSide: pvpMySide,
              rules: pvpRules
            });
          }
          if (el.pvpDialog.open) el.pvpDialog.close();
          showToast(t('pvpConnected'));
          renderAll();
        } else if (st === 'disconnected') {
          pvpConnecting = false;
          if (!pvpEndedReason) pvpEndedReason = 'disconnect';
          renderAll();
        } else if (st === 'error') {
          const wasConnecting = pvpConnecting;
          pvpConnecting = false;
          el.pvpLobbyStatus.textContent = String(detail || 'Error');
          if (wasConnecting) {
            showToast(String(detail || 'Error'));
            renderAll();
          }
        }
      },
      onSpectator: (specPeerId, count) => {
        pvpSpecCount = count;
        if (specPeerId && pvpSession) {
          pvpSession.sendToSpectator(specPeerId, {
            type: 'spectator_init',
            fen: E.toFen(currentState),
            moves: moveHistory,
            rules: pvpRules
          });
        }
        renderStatus();
      },
      onMessage: pkt => handlePvpPacket(pkt)
    });
  }

  function handlePvpPacket(pkt) {
    if (!pkt || typeof pkt !== 'object') return;
    if (pkt.type === 'spectator_init' || pkt.type === 'state') {
      mode = 'spectator';
      const parsed = pkt.fen ? E.fromFen(pkt.fen) : E.createInitialState(E.X);
      if (parsed) currentState = parsed;
      if (Array.isArray(pkt.moves)) { moveHistory = pkt.moves.slice(); viewPly = moveHistory.length; }
      if (pkt.rules) pvpRules = PvP.normalizeRules(pkt.rules);
      if (el.pvpDialog.open) el.pvpDialog.close();
      renderAll();
      return;
    }
    if (pkt.type === 'init' && pvpRole === 'guest') {
      pvpMySide = pkt.hostSide === E.X ? E.O : E.X;
      pvpRules = PvP.normalizeRules(pkt.rules);
      pvpGuard.reset(pkt.matchId || 'm1');
      pvpOutSeq = 0;
      renderAll();
      return;
    }

    const expectedRole = (pvpRole === 'host' || pvpRole === 'guest') ? (pvpRole === 'host' ? 'guest' : 'host') : null;
    const v = pvpGuard.validateIncoming(pkt, expectedRole);
    if (!v.ok) return;

    if (pkt.type === 'move') {
      if (E.isLegalMove(currentState, pkt.move)) {
        applyPlayMove(pkt.move, false);
      }
    } else if (pkt.type === 'resign') {
      pvpEndedReason = 'resign_opp';
      renderAll();
    } else if (pkt.type === 'req_undo' || pkt.type === 'req_draw' || pkt.type === 'req_rules' || pkt.type === 'req_rematch') {
      pvpPendingRequest = pkt;
      const msgKey = pkt.type === 'req_undo' ? 'pvpConsentUndo'
        : pkt.type === 'req_draw' ? 'pvpConsentDraw'
        : pkt.type === 'req_rules' ? 'pvpConsentRules'
        : 'pvpConsentRematch';
      el.pvpConsentText.textContent = t(msgKey);
      el.pvpConsentBanner.hidden = false;
    } else if (pkt.type === 'resp_consent') {
      if (el.pvpDialog.open) el.pvpDialog.close(); // Auto-close waiting dialog on consent!
      if (pkt.accepted) {
        applyApprovedConsent(pkt.reqType, pkt.payload);
      }
    }
  }

  function applyApprovedConsent(reqType, payload) {
    if (reqType === 'req_undo' && moveHistory.length > 0) {
      moveHistory.pop();
      viewPly = moveHistory.length;
      recomputeCurrentState();
    } else if (reqType === 'req_draw') {
      pvpEndedReason = 'draw';
    } else if (reqType === 'req_rules' && payload) {
      pvpRules = PvP.normalizeRules(payload);
    } else if (reqType === 'req_rematch') {
      pvpEndedReason = null;
      const nextId = (payload && typeof payload.nextMatchId === 'string' && payload.nextMatchId)
        ? payload.nextMatchId
        : nextDeterministicMatchId();
      pvpGuard.reset(nextId);
      pvpOutSeq = 0;
      initialState = E.createInitialState(E.X);
      moveHistory = [];
      viewPly = 0;
      recomputeCurrentState();
    }
    if (mode === 'online' && pvpRole === 'host' && pvpSession &&
        (reqType === 'req_undo' || reqType === 'req_rematch' || reqType === 'req_rules')) {
      pvpSession.broadcastSpectators({
        type: 'state',
        fen: E.toFen(currentState),
        moves: moveHistory,
        rules: pvpRules
      });
    }
    renderAll();
  }

  // Event Wiring
  function bindEvents() {
    el.language.addEventListener('change', () => {
      applyLanguage(el.language.value);
      savePrefs();
    });

    el.levelSelect.addEventListener('change', () => {
      aiLevel = Number(el.levelSelect.value) || 4;
      savePrefs();
      renderAll();
    });

    el.evalProfileSelect.addEventListener('change', () => {
      evalProfile = el.evalProfileSelect.value;
      savePrefs();
      renderAll();
    });

    el.soundToggle.addEventListener('change', () => {
      soundOn = el.soundToggle.checked;
      savePrefs();
    });

    el.help.addEventListener('click', () => el.helpDialog.showModal());

    // Global keyboard shortcuts (? opens help; Esc closes dialogs natively)
    document.addEventListener('keydown', ev => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const tag = ev.target && ev.target.tagName ? ev.target.tagName.toLowerCase() : '';
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (ev.target && ev.target.isContentEditable);
      if (ev.key === '?' && !typing) {
        if (!document.querySelector('dialog[open]')) {
          ev.preventDefault();
          el.helpDialog.showModal();
        }
      } else if (ev.key === 'Escape') {
        const openDlg = document.querySelector('dialog[open]');
        if (openDlg) openDlg.close();
      }
    });

    // Global error escape hatch controls
    if (el.errorReloadBtn) {
      el.errorReloadBtn.addEventListener('click', () => {
        if (location.protocol !== 'file:') {
          location.replace(location.href);
        } else {
          el.errorEscape.hidden = true;
          renderAll();
        }
      });
    }
    if (el.errorResetBtn) {
      el.errorResetBtn.addEventListener('click', () => {
        try { localStorage.removeItem(PREFS_KEY); } catch {}
        try { localStorage.removeItem(STORAGE_KEY); } catch {}
        aiLevel = 4;
        evalProfile = 'fast';
        soundOn = true;
        evalOn = false;
        leavePvpSession(false);
        mode = 'solo';
        initialState = E.createInitialState(E.X);
        initialFen = null;
        moveHistory = [];
        viewPly = 0;
        recomputeCurrentState();
        el.language.value = 'auto';
        applyLanguage('auto');
        el.errorEscape.hidden = true;
        showToast(t('errResetDone'));
      });
    }
    if (el.errorDismissBtn) {
      el.errorDismissBtn.addEventListener('click', () => {
        el.errorEscape.hidden = true;
      });
    }

    // Independent Share Dialog
    el.quickShareBtn.addEventListener('click', () => {
      el.shareRoomRow.hidden = !(mode === 'online' || mode === 'spectator');
      el.shareFallbackRow.hidden = true;
      el.shareDialog.showModal();
    });
    if (el.shareSystemBtn) {
      el.shareSystemBtn.addEventListener('click', () => shareCleanApp());
    }
    el.sharePosLinkBtn.addEventListener('click', () => copyText(buildShareUrl('pos')));
    el.sharePosQrBtn.addEventListener('click', () => { el.shareDialog.close(); openQrModal(buildShareUrl('pos')); });
    el.shareRoomLinkBtn.addEventListener('click', () => copyText(buildShareUrl('room')));
    el.shareRoomQrBtn.addEventListener('click', () => { el.shareDialog.close(); openQrModal(buildShareUrl('room')); });
    el.shareNotationBtn.addEventListener('click', () => copyText(E.formatMoveList(moveHistory, initialFen) || E.toFen(getActiveState())));

    // Play controls
    el.undoBtn.addEventListener('click', () => {
      if (mode === 'online' && pvpSession) {
        pvpSession.send({ type: 'req_undo', matchId: pvpGuard.getMatchId() });
        showToast(t('pvpPendingSent'));
        return;
      }
      if (viewPly > 0) {
        const stepBack = (mode === 'solo' && viewPly >= 2 && currentState.turn === humanSide) ? 2 : 1;
        jumpToPly(Math.max(0, viewPly - stepBack));
      }
    });

    el.redoBtn.addEventListener('click', () => {
      if (viewPly < moveHistory.length) jumpToPly(viewPly + 1);
    });

    el.swapBtn.addEventListener('click', () => {
      if (mode !== 'solo' || aiThinking) return;
      humanSide = humanSide === E.X ? E.O : E.X;
      saveGameState();
      renderAll();
      if (!currentState.finished && currentState.turn !== humanSide) scheduleAiMove();
    });

    el.evalBtn.addEventListener('click', () => {
      evalOn = !evalOn;
      renderAll();
    });

    if (el.cancelConnectBtn) {
      el.cancelConnectBtn.addEventListener('click', () => leavePvpSession(true));
    }

    el.resumeAiBtn.addEventListener('click', () => {
      if (mode === 'solo' && !currentState.finished && currentState.turn !== humanSide) {
        moveHistory = moveHistory.slice(0, viewPly);
        scheduleAiMove();
      }
    });

    el.backToStudyBtn.addEventListener('click', () => {
      if (studyReturnSnapshot) {
        const snap = studyReturnSnapshot;
        studyReturnSnapshot = null;
        startStudyGame(snap.game, snap.ply);
      }
    });

    // New game dialog
    el.newGameQuickBtn.addEventListener('click', () => {
      el.optSideX.setAttribute('aria-pressed', String(humanSide === E.X));
      el.optSideO.setAttribute('aria-pressed', String(humanSide === E.O));
      el.restartEndgameBtn.hidden = !initialFen;
      el.newGameDialog.showModal();
    });
    el.optSideX.addEventListener('click', () => {
      humanSide = E.X;
      el.optSideX.setAttribute('aria-pressed', 'true');
      el.optSideO.setAttribute('aria-pressed', 'false');
    });
    el.optSideO.addEventListener('click', () => {
      humanSide = E.O;
      el.optSideX.setAttribute('aria-pressed', 'false');
      el.optSideO.setAttribute('aria-pressed', 'true');
    });
    el.newGameBtn.addEventListener('click', () => {
      el.newGameDialog.close();
      leavePvpSession(false);
      mode = 'solo';
      studyReturnSnapshot = null;
      initialState = E.createInitialState(E.X);
      initialFen = null;
      moveHistory = [];
      viewPly = 0;
      recomputeCurrentState();
      saveGameState();
      renderAll();
      if (humanSide === E.O) scheduleAiMove();
    });
    el.restartEndgameBtn.addEventListener('click', () => {
      el.newGameDialog.close();
      moveHistory = [];
      viewPly = 0;
      recomputeCurrentState();
      saveGameState();
      renderAll();
      if (mode === 'solo' && currentState.turn !== humanSide) scheduleAiMove();
    });

    // Modes Menu
    el.menuBtn.addEventListener('click', () => el.gameDialog.showModal());
    el.soloAiBtn.addEventListener('click', () => {
      el.gameDialog.close();
      leavePvpSession(true);
      saveGameState();
    });
    el.pvpBtn.addEventListener('click', () => {
      el.gameDialog.close();
      openPvpDialog();
    });
    el.studyLibraryBtn.addEventListener('click', () => {
      el.gameDialog.close();
      openStudyDialog();
    });
    el.endgameBtn.addEventListener('click', () => {
      el.gameDialog.close();
      enterSetupMode();
    });
    el.notationBtn.addEventListener('click', () => {
      el.gameDialog.close();
      el.importStatus.textContent = '';
      el.ioDialog.showModal();
    });

    // Save / Load Notation (#ioDialog)
    el.copyFenBtn.addEventListener('click', () => copyText(E.toFen(getActiveState())));
    el.copyPgnBtn.addEventListener('click', () => copyText(E.formatMoveList(moveHistory, initialFen) || E.toFen(getActiveState())));
    el.downloadTxtBtn.addEventListener('click', () => {
      const content = E.formatMoveList(moveHistory, initialFen) || E.toFen(getActiveState());
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.setAttribute('href', blobUrl);
      a.setAttribute('download', 'ultimate-ttt-game.txt');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    });
    el.importFile.addEventListener('change', async () => {
      const f = el.importFile.files && el.importFile.files[0];
      if (!f) return;
      el.importInput.value = await f.text();
    });

    function runImport(targetMode) {
      const parsed = E.parseNotation(el.importInput.value);
      if (!parsed) {
        el.importStatus.textContent = t('importBad');
        return;
      }
      el.importStatus.textContent = t('importOk');
      el.ioDialog.close();
      if (targetMode === 'setup') {
        enterSetupMode(parsed.finalState);
      } else if (targetMode === 'study') {
        const customGame = {
          id: 'imported',
          cat: 'endgame',
          title: { en: 'Imported Game', zhTW: '匯入棋局', zhCN: '导入棋局' },
          note: { en: parsed.initialFen || 'Standard start', zhTW: parsed.initialFen || '標準開局', zhCN: parsed.initialFen || '标准开局' },
          fen: parsed.initialFen,
          validMoves: parsed.moves
        };
        startStudyGame(customGame, 0);
      } else {
        leavePvpSession(false);
        mode = 'solo';
        initialState = parsed.initialState;
        initialFen = parsed.initialFen;
        moveHistory = parsed.moves.slice();
        viewPly = moveHistory.length;
        recomputeCurrentState();
        humanSide = currentState.turn;
        saveGameState();
        renderAll();
      }
    }
    el.applyImportBtn.addEventListener('click', () => runImport('play'));
    el.importToStudyBtn.addEventListener('click', () => runImport('study'));
    el.importToSetupBtn.addEventListener('click', () => runImport('setup'));

    // Setup Bar events
    el.setupToolX.addEventListener('click', () => { setupTool = 'x'; renderSetupControls(); });
    el.setupToolO.addEventListener('click', () => { setupTool = 'o'; renderSetupControls(); });
    el.setupToolErase.addEventListener('click', () => { setupTool = 'erase'; renderSetupControls(); });
    el.setupTurnBtn.addEventListener('click', () => {
      setupState.turn = setupState.turn === E.X ? E.O : E.X;
      E.recomputeMacros(setupState);
      renderAll();
    });
    el.setupTargetSelect.addEventListener('change', () => {
      setupState.activeBoard = Number(el.setupTargetSelect.value);
      E.recomputeMacros(setupState);
      renderAll();
    });
    el.setupClearBtn.addEventListener('click', () => {
      if (setupClearBackup) {
        setupState = E.cloneState(setupClearBackup);
        setupClearBackup = null;
        renderAll();
        return;
      }
      const hasAnyPiece = setupState.xBoards.some(v => v !== 0) || setupState.oBoards.some(v => v !== 0);
      if (!hasAnyPiece) return;
      setupClearBackup = E.cloneState(setupState);
      setupState = E.createInitialState(E.X);
      showToast(t('setupCleared'));
      renderAll();
    });
    el.setupShareBtn.addEventListener('click', () => openQrModal(buildShareUrl('pos')));
    el.setupCancelBtn.addEventListener('click', () => { mode = 'solo'; renderAll(); });
    el.setupStartBtn.addEventListener('click', () => {
      initialState = E.cloneState(setupState);
      initialFen = E.toFen(setupState);
      moveHistory = [];
      viewPly = 0;
      mode = 'solo';
      humanSide = setupState.turn;
      recomputeCurrentState();
      saveGameState();
      renderAll();
    });

    // Study Bar events
    el.studySearch.addEventListener('input', () => { studySearchTerm = el.studySearch.value; renderStudyLibrary(); });
    el.studyFirstBtn.addEventListener('click', () => { stopStudyPlayback(); goStudyPly(0); });
    el.studyPrevBtn.addEventListener('click', () => { stopStudyPlayback(); goStudyPly(studyPly - 1); });
    el.studyNextBtn.addEventListener('click', () => { stopStudyPlayback(); goStudyPly(studyPly + 1); });
    el.studyPlayBtn.addEventListener('click', () => {
      if (studyTimer) {
        stopStudyPlayback();
      } else {
        el.studyPlayBtn.setAttribute('aria-pressed', 'true');
        el.studyPlayLabel.textContent = t('studyPause');
        studyTimer = setInterval(() => {
          if (!studyGame || studyPly >= studyGame.validMoves.length) stopStudyPlayback();
          else goStudyPly(studyPly + 1);
        }, 900);
      }
    });
    el.studyEvalBtn.addEventListener('click', () => { evalOn = !evalOn; renderAll(); });
    el.studyGuessBtn.addEventListener('click', () => {
      studyGuessMode = !studyGuessMode;
      el.studyStatus.textContent = studyGuessMode ? t('studyGuessPrompt') : '';
      renderStudyBar();
    });
    el.studyTakeoverBtn.addEventListener('click', () => {
      if (!studyGame) return;
      stopStudyPlayback();
      studyReturnSnapshot = { game: studyGame, ply: studyPly };
      initialState = E.cloneState(currentState);
      initialFen = E.toFen(currentState);
      moveHistory = [];
      viewPly = 0;
      mode = 'solo';
      humanSide = currentState.turn;
      recomputeCurrentState();
      renderAll();
    });
    el.studyShareBtn.addEventListener('click', () => openQrModal(buildShareUrl('pos')));
    el.studyListBtn.addEventListener('click', () => openStudyDialog());
    el.studyExitBtn.addEventListener('click', () => {
      stopStudyPlayback();
      mode = 'solo';
      recomputeCurrentState();
      renderAll();
    });

    // PvP Dialog events
    function openPvpDialog() {
      const inOnline = (mode === 'online');
      el.pvpLobbyPanel.hidden = inOnline;
      el.pvpActivePanel.hidden = !inOnline;
      if (inOnline) {
        el.pvpActiveInfo.textContent = `#${pvpRoomCode} (${pvpMySide === E.X ? 'X' : 'O'})`;
        el.pvpMidUndo.value = pvpRules.undo;
        el.pvpMidAssist.value = pvpRules.assist;
        el.pvpActiveStatus.textContent = '';
      } else {
        el.pvpLobbyStatus.textContent = '';
        el.pvpCreatedBox.hidden = true;
      }
      el.pvpDialog.showModal();
    }
    el.pvpRulesBtn.addEventListener('click', openPvpDialog);

    function setPvpTab(tab) {
      el.pvpTabCreate.setAttribute('aria-pressed', String(tab === 'create'));
      el.pvpTabJoin.setAttribute('aria-pressed', String(tab === 'join'));
      el.pvpTabLocal.setAttribute('aria-pressed', String(tab === 'local'));
      el.pvpPaneCreate.hidden = tab !== 'create';
      el.pvpPaneJoin.hidden = tab !== 'join';
      el.pvpPaneLocal.hidden = tab !== 'local';
    }
    el.pvpTabCreate.addEventListener('click', () => setPvpTab('create'));
    el.pvpTabJoin.addEventListener('click', () => setPvpTab('join'));
    el.pvpTabLocal.addEventListener('click', () => setPvpTab('local'));

    const setSideBtn = s => {
      pvpCreateSide = s;
      el.pvpSideX.setAttribute('aria-pressed', String(s === 'x'));
      el.pvpSideO.setAttribute('aria-pressed', String(s === 'o'));
      el.pvpSideRand.setAttribute('aria-pressed', String(s === 'rand'));
    };
    el.pvpSideX.addEventListener('click', () => setSideBtn('x'));
    el.pvpSideO.addEventListener('click', () => setSideBtn('o'));
    el.pvpSideRand.addEventListener('click', () => setSideBtn('rand'));

    const setUndoBtn = u => {
      pvpCreateUndo = u;
      el.pvpUndoConsent.setAttribute('aria-pressed', String(u === 'consent'));
      el.pvpUndoNone.setAttribute('aria-pressed', String(u === 'none'));
    };
    el.pvpUndoConsent.addEventListener('click', () => setUndoBtn('consent'));
    el.pvpUndoNone.addEventListener('click', () => setUndoBtn('none'));

    el.pvpCreateBtn.addEventListener('click', () => startOnlineRoom('host', PvP.generateRoomCode()));
    el.pvpCopyInviteBtn.addEventListener('click', () => copyText(buildShareUrl('room')));
    el.pvpActiveCopyBtn.addEventListener('click', () => copyText(buildShareUrl('room')));
    el.pvpJoinBtn.addEventListener('click', () => {
      const c = PvP.sanitizeRoomCode(el.pvpJoinInput.value);
      if (c.length < 4) return;
      startOnlineRoom('guest', c);
    });
    el.pvpStartLocalBtn.addEventListener('click', () => {
      el.pvpDialog.close();
      leavePvpSession(false);
      mode = 'local';
      pvpLocalAssist = el.pvpLocalAssistSelect.value;
      initialState = E.createInitialState(E.X);
      initialFen = null;
      moveHistory = [];
      viewPly = 0;
      recomputeCurrentState();
      saveGameState();
      renderAll();
    });

    el.pvpProposeRulesBtn.addEventListener('click', () => {
      if (!pvpSession) return;
      const proposed = PvP.normalizeRules({ undo: el.pvpMidUndo.value, assist: el.pvpMidAssist.value });
      pvpSession.send({ type: 'req_rules', matchId: pvpGuard.getMatchId(), payload: proposed });
      el.pvpActiveStatus.textContent = t('pvpPendingSent');
    });
    el.pvpActiveDrawBtn.addEventListener('click', () => {
      if (!pvpSession) return;
      pvpSession.send({ type: 'req_draw', matchId: pvpGuard.getMatchId() });
      el.pvpActiveStatus.textContent = t('pvpPendingSent');
    });
    el.pvpActiveRematchBtn.addEventListener('click', () => {
      if (!pvpSession) return;
      pvpSession.send({
        type: 'req_rematch',
        matchId: pvpGuard.getMatchId(),
        payload: { nextMatchId: nextDeterministicMatchId() }
      });
      el.pvpActiveStatus.textContent = t('pvpPendingSent');
    });
    el.pvpActiveResignBtn.addEventListener('click', () => {
      if (!pvpSession) return;
      pvpSession.send({ type: 'resign', matchId: pvpGuard.getMatchId() });
      pvpEndedReason = 'resign_me';
      el.pvpDialog.close();
      renderAll();
    });
    el.pvpLeaveBtn.addEventListener('click', () => {
      el.pvpDialog.close();
      leavePvpSession(true);
    });

    el.pvpAcceptBtn.addEventListener('click', () => {
      if (!pvpPendingRequest || !pvpSession) return;
      const req = pvpPendingRequest;
      pvpPendingRequest = null;
      el.pvpConsentBanner.hidden = true;
      pvpSession.send({ type: 'resp_consent', matchId: pvpGuard.getMatchId(), reqType: req.type, payload: req.payload, accepted: true });
      applyApprovedConsent(req.type, req.payload);
    });
    el.pvpDeclineBtn.addEventListener('click', () => {
      if (!pvpPendingRequest || !pvpSession) return;
      const req = pvpPendingRequest;
      pvpPendingRequest = null;
      el.pvpConsentBanner.hidden = true;
      pvpSession.send({ type: 'resp_consent', matchId: pvpGuard.getMatchId(), reqType: req.type, accepted: false });
    });
  }

  // URL Deep-link handling (?room=XXXX or #fen=...)
  function handleInitialUrl() {
    const params = new URLSearchParams(location.search);
    const room = params.get('room');
    if (room && PvP.sanitizeRoomCode(room).length >= 4) {
      el.pvpJoinInput.value = PvP.sanitizeRoomCode(room);
      startOnlineRoom('guest', room);
      return true;
    }
    const hash = location.hash.replace(/^#/, '');
    if (hash) {
      const hp = new URLSearchParams(hash);
      const fen = hp.get('fen');
      if (fen) {
        const st = E.fromFen(fen);
        if (st) {
          initialState = st;
          initialFen = E.toFen(st);
          moveHistory = [];
          viewPly = 0;
          recomputeCurrentState();
          humanSide = currentState.turn;
          return true;
        }
      }
    }
    return false;
  }

  // Global error escape hatch (does not affect normal screen)
  function showErrorEscape() {
    if (el.errorEscape) el.errorEscape.hidden = false;
  }
  const prevOnError = window.onerror;
  window.onerror = function (msg, src, line, col, err) {
    showErrorEscape();
    if (typeof prevOnError === 'function') return prevOnError.call(this, msg, src, line, col, err);
    return false;
  };
  window.addEventListener('unhandledrejection', () => {
    showErrorEscape();
  });

  // Boot
  if (typeof RELEASE !== 'undefined') {
    el.version.textContent = RELEASE;
    if (el.activeVersion) el.activeVersion.textContent = RELEASE;
  }
  initLanguages();
  bindEvents();
  if (!handleInitialUrl()) {
    restoreGameState();
  }
  renderAll();
})();
