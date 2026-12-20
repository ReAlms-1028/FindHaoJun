/* 找浩峻！— 游戏流程、随机事件、音频与交互 */
(function () {
  'use strict';

  const D = window.HaojunData;
  const FAMILY = D.family;
  const QUOTES = D.quotes;
  const QB = D.quoteBank;
  const FORTUNES = D.quoteFortunes;
  const CHARTS = D.chartPool || [];
  const CHART_DROP_RATE = D.chartDropRate || 0.3;
  const FAMILY_COUNT = FAMILY.filter(function (m) { return !m.isFriend; }).length;
  const isActualFamily = function (m) { return !m.isFriend; };
  const byId = new Map(FAMILY.map((m) => [m.id, m]));
  const chartById = new Map(CHARTS.map((c) => [c.id, c]));
  const STORE_BEST = 'haojun-find-best-v1';
  const STORE_LEADERBOARD = 'haojun-find-leaderboard-v1';
  const STORE_LAST_PLAYER = 'haojun-find-last-player-v1';
  const STORE_SETTINGS = 'haojun-find-settings-v1';
  const STORE_CHARTS = 'haojun-find-charts-v1';
  const MAX_NAME_LENGTH = 16;
  const AVATAR_SPEED = 5.55;
  const BOOST_MULT = 1.48;
  const GREET_RADIUS = 2.62;
  const EVENT_TOTAL = 5;
  const EVENTS_PER_RUN = 3;
  const EVENT_MILESTONES = [2, 4, 6, 8, 10];
  const PAR_TIME = 150;
  const S_RANK_TIME = 105;
  const WRONG_GREET_TIME = 5;
  const WRONG_GREET_SCORE = 20;
  const QUIZ_WRONG_TIME = 4;
  const PRAISE_DURATION = 8;
  const PRAISE_STEP = 12;
  const DANCE_DURATION = 10;
  const DANCE_DIRS = [
    { key: 'left', arrow: '←', label: '左' },
    { key: 'up', arrow: '↑', label: '上' },
    { key: 'down', arrow: '↓', label: '下' },
    { key: 'right', arrow: '→', label: '右' }
  ];
  const DIR_ARROW = { left: '←', up: '↑', down: '↓', right: '→' };
  const DIR_LABEL = { left: '左', up: '上', down: '下', right: '右' };
  const KEY_TO_DIR = {
    ArrowLeft: 'left', ArrowUp: 'up', ArrowDown: 'down', ArrowRight: 'right',
    KeyA: 'left', KeyW: 'up', KeyS: 'down', KeyD: 'right'
  };
  const $id = (id) => document.getElementById(id);
  const UI_IDS = [
    'app', 'gameCanvas', 'hud', 'timerCard', 'timerText', 'scoreText', 'foundStat', 'musicToggleHud', 'soundToggleHud',
    'helpHudBtn', 'pauseBtn', 'goalCounter', 'progressFill', 'targetRelation', 'targetName', 'targetZone', 'targetTrait',
    'targetHint', 'radarStatus', 'minimap', 'quoteTicker', 'radarBtn', 'radarCount', 'boostBadge', 'boostLabel',
    'boostText', 'interactPrompt', 'interactName', 'menuScreen', 'startBtn', 'menuHelpBtn', 'musicToggleMenu',
    'soundToggleMenu', 'dancePreviewBtn', 'resultScreen', 'resultKicker', 'resultStamp', 'rankLetter', 'rankTitle',
    'rankLine', 'finalScore', 'bestLine', 'resultTime', 'resultFound', 'resultEvents', 'resultWrong', 'resultQuote',
    'againBtn', 'resultQuotesBtn', 'homeBtn', 'savePhotoBtn', 'photoTitle', 'photoCaption', 'toast', 'helpModal',
    'rosterList', 'quoteList', 'pauseModal', 'pauseFound', 'pauseScore', 'pauseTime', 'resumeBtn', 'restartBtn',
    'pauseHelpBtn', 'quitBtn', 'eventModal', 'eventCard', 'previewModal', 'previewClose', 'previewVideo',
    'previewFallback', 'touchControls', 'joystick', 'joyKnob', 'touchRadar', 'touchInteract', 'fatalError',
    'fatalDetail', 'bgm', 'quoteBar', 'quoteLabel', 'pauseQuote', 'startForm', 'playerName', 'nameHint', 'nameError',
    'leaderboardBtn', 'leaderboardModal', 'leaderboardBody', 'leaderboardClearBtn', 'resultLeaderboardBtn', 'bestLabel',
    'collectionBtn', 'resultCollectionBtn', 'collectionModal', 'collectionWho', 'collectionSummary', 'collectionBody',
    'rewardModal', 'rewardCard', 'friendChatModal', 'friendChatCard', 'friendChatTitle', 'friendChatIntro',
    'friendChatQuotes', 'friendChatNote', 'friendChatBtn'
  ];

  let ui = null;
  let world = null;
  let audioCtx = null;
  let toastTimer = null;
  let quoteSwitchTimer = null;
  let quoteFlashTimer = null;
  let settings = { music: true, sound: true };
  let audioError = false;
  let leaderboardHighlight = '';
  let tapStart = { x: 0, y: 0, t: 0 };
  let lastHud = { timer: '', score: '', found: '', radar: '', goal: '', boost: '' };
  const keys = new Set();
  const joy = { x: 0, y: 0, active: false, pointerId: null, max: 42 };

  const state = {
    mode: 'menu', paused: false, eventOpen: false, eventType: null, eventPending: false, eventDelay: 0, eventDone: false,
    finishPending: false, finishSuccess: false, finishDelay: 0,
    elapsed: 0, playerName: '', score: 0, combo: 0, wrong: 0, foundCount: 0,
    targetOrder: [], targetIndex: -1, currentTarget: null,
    eventsQueue: [], eventsDone: 0, lastMilestone: 0,
    radarLeft: 3, radarRemaining: 0, boostRemaining: 0, boostName: '父爱加速',
    greetCooldown: 0, quoteIndex: 0, quoteTimer: 0, nearestId: null,
    helpFromPause: false, result: null, dance: null, praise: null, quoteDraw: null, quizAnswered: false, quizCorrectName: '马冲',
    completionBonus: 0, rewardOpen: false, reward: null, chartsThisRun: 0, chartDrops: [], forcedChartId: null, forcedDrop: null,
    friendChatOpen: false, friendChatId: null
  };

  /* ------------------------------------------------------------ 小工具 */
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
  }
  function loadJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch (err) { return fallback; }
  }
  function saveJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* file:// 下个别环境禁用存储，不影响游戏 */ } }
  function loadSettings() {
    const s = loadJSON(STORE_SETTINGS, null);
    if (s && typeof s === 'object') {
      if (typeof s.music === 'boolean') settings.music = s.music;
      if (typeof s.sound === 'boolean') settings.sound = s.sound;
    }
  }
  function saveSettings() { saveJSON(STORE_SETTINGS, settings); }
  function loadBest() {
    const b = loadJSON(STORE_BEST, null);
    if (!b || typeof b.score !== 'number' || !isFinite(b.score)) return null;
    return b;
  }
  function normalizeName(raw) { return String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim(); }
  function getNameError(raw) {
    const name = normalizeName(raw);
    if (!name) return '先输入一个用户名，再出发找家人。';
    if (Array.from(name).length > MAX_NAME_LENGTH) return '用户名最多 ' + MAX_NAME_LENGTH + ' 个字符。';
    return '';
  }
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; });
  }

  /* ------------------------------------------------------------ 本地排行榜（按用户名分开记录最佳成绩） */
  function sortLeaderboard(list) {
    return list.slice().sort(function (a, b) {
      return b.score - a.score || a.time - b.time || String(a.at).localeCompare(String(b.at));
    });
  }
  function loadLeaderboard() {
    const raw = loadJSON(STORE_LEADERBOARD, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (e) {
      return e && typeof e.name === 'string' && typeof e.score === 'number' && isFinite(e.score) && typeof e.time === 'number' && isFinite(e.time);
    }).map(function (e) {
      return {
        name: normalizeName(e.name), score: Math.max(0, Math.round(e.score)), time: Math.max(0, Math.round(e.time)),
        found: typeof e.found === 'number' ? e.found : 0, success: !!e.success, events: typeof e.events === 'number' ? e.events : 0,
        wrong: typeof e.wrong === 'number' ? e.wrong : 0, at: typeof e.at === 'string' ? e.at : ''
      };
    }).filter(function (e) { return e.name.length > 0; });
  }
  function saveLeaderboard(list) { saveJSON(STORE_LEADERBOARD, sortLeaderboard(list).slice(0, 50)); }
  function findLeaderboardEntry(name) {
    const list = loadLeaderboard();
    for (let i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }
  function recordLeaderboardRun(name, run) {
    const board = loadLeaderboard();
    const entry = { name: name, score: Math.max(0, Math.round(run.score)), time: Math.max(0, Math.round(run.time)), found: run.found, success: !!run.success, events: run.events, wrong: run.wrong, at: new Date().toISOString() };
    let prev = null;
    for (let i = 0; i < board.length; i++) if (board[i].name === name) { prev = board[i]; break; }
    const improved = !prev || entry.score > prev.score || (entry.score === prev.score && entry.time < prev.time);
    if (improved) {
      const kept = board.filter(function (e) { return e.name !== name; });
      kept.push(entry);
      saveLeaderboard(kept);
    }
    const sorted = sortLeaderboard(loadLeaderboard());
    let rank = 0;
    for (let i = 0; i < sorted.length; i++) if (sorted[i].name === name) { rank = i + 1; break; }
    return { improved: improved, previous: prev, best: improved ? entry : prev, rank: rank, total: sorted.length };
  }
  function renderLeaderboard() {
    const board = sortLeaderboard(loadLeaderboard());
    if (!board.length) {
      ui.leaderboardBody.innerHTML = '<div class="lb-empty"><b>榜单还是空的</b><span>回到首页输入用户名、出发找齐家人，就能抢占第一名！</span></div>';
      return;
    }
    let html = '<div class="lb-scroll"><table class="lb-table"><thead><tr><th>名次</th><th>玩家</th><th>最佳成绩</th><th>用时</th><th>找到</th><th>战绩</th></tr></thead><tbody>';
    board.forEach(function (e, i) {
      const isMe = leaderboardHighlight && e.name === leaderboardHighlight;
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : ('#' + (i + 1));
      html += '<tr' + (isMe ? ' class="is-me"' : '') + '><td class="lb-rank">' + medal + '</td>';
      html += '<td class="lb-name">' + escapeHTML(e.name) + (isMe ? '<span class="lb-you">我</span>' : '') + '</td>';
      html += '<td class="lb-score">' + e.score + '</td><td>' + formatDuration(e.time) + '</td><td>' + e.found + ' / ' + FAMILY.length + '</td>';
      html += '<td>' + (e.success ? '<span class="lb-status ok">全家福</span>' : '<span class="lb-status">进行中</span>') + '</td></tr>';
    });
    html += '</tbody></table></div>';
    ui.leaderboardBody.innerHTML = html;
  }
  function openLeaderboard(highlightName) {
    leaderboardHighlight = normalizeName(highlightName || '');
    renderLeaderboard();
    ui.leaderboardModal.hidden = false;
    const closeBtn = ui.leaderboardModal.querySelector('.modal-close');
    if (closeBtn) { try { closeBtn.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }
  }
  function closeLeaderboard() {
    if (ui.leaderboardModal.hidden) return;
    ui.leaderboardModal.hidden = true;
    updateNameHint();
  }
  function clearLeaderboard() {
    const ok = window.confirm('确定清空本机排行榜吗？所有用户名的成绩都会被删除，而且不能恢复。');
    if (!ok) return;
    try { localStorage.removeItem(STORE_LEADERBOARD); } catch (err) { /* 忽略 */ }
    leaderboardHighlight = '';
    renderLeaderboard();
    showToast('本机排行榜已清空。', '', 1900);
  }
  function updateNameHint() {
    if (!ui.playerName) return;
    const name = normalizeName(ui.playerName.value);
    if (!name) { ui.nameHint.textContent = '输入用户名后出发；同名玩家共用一张成绩单。'; updateMenuCollectionBadge(); return; }
    const rec = findLeaderboardEntry(name);
    if (rec) ui.nameHint.textContent = '欢迎回来，' + name + '！你的最佳成绩是 ' + rec.score + ' 分，这次争取刷新它。';
    else ui.nameHint.textContent = '新玩家「' + name + '」：你的成绩会单独记入本地排行榜。';
    updateMenuCollectionBadge();
  }

  /* ------------------------------------------------------------ 浩峻写谱：掉谱与玩家谱面收藏（按用户名分开保存） */
  function loadChartDB() {
    const raw = loadJSON(STORE_CHARTS, null);
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }
  function chartRecordFor(nameRaw) {
    const name = normalizeName(nameRaw);
    if (!name) return { charts: {}, totalDrops: 0 };
    const rec = loadChartDB()['u:' + name];
    if (!rec || typeof rec !== 'object') return { charts: {}, totalDrops: 0 };
    return { charts: rec.charts && typeof rec.charts === 'object' ? rec.charts : {}, totalDrops: rec.totalDrops || 0, updatedAt: rec.updatedAt || '' };
  }
  function ownedChartIds(nameRaw) {
    const rec = chartRecordFor(nameRaw);
    return CHARTS.filter(function (c) { return (rec.charts[c.id] || 0) > 0; }).map(function (c) { return c.id; });
  }
  function addChartToCollection(nameRaw, chartId) {
    const name = normalizeName(nameRaw);
    if (!name) return chartRecordFor('');
    const db = loadChartDB();
    const key = 'u:' + name;
    let rec = db[key];
    if (!rec || typeof rec !== 'object') rec = { charts: {}, totalDrops: 0 };
    if (!rec.charts || typeof rec.charts !== 'object') rec.charts = {};
    rec.charts[chartId] = (rec.charts[chartId] || 0) + 1;
    rec.totalDrops = (rec.totalDrops || 0) + 1;
    rec.updatedAt = new Date().toISOString();
    db[key] = rec;
    saveJSON(STORE_CHARTS, db);
    return rec;
  }
  function activePlayerName() { return normalizeName(state.playerName || normalizeName(ui.playerName.value) || state.lastPlayer || ''); }
  function updateMenuCollectionBadge() {
    if (!ui.collectionBtn) return;
    const ids = ownedChartIds(normalizeName(ui.playerName.value) || state.lastPlayer || '');
    ui.collectionBtn.innerHTML = '🎼 谱面收藏 <span class="collection-count">' + ids.length + ' / ' + CHARTS.length + '</span>';
  }
  function rollChart(randValue) {
    const total = CHARTS.reduce(function (sum, c) { return sum + (c.weight || 0); }, 0);
    if (!total) return null;
    let r = Math.max(0, Math.min(0.999999999, randValue)) * total;
    for (let i = 0; i < CHARTS.length; i++) {
      r -= (CHARTS[i].weight || 0);
      if (r < 0) return CHARTS[i];
    }
    return CHARTS[CHARTS.length - 1];
  }
  function tryDropChartForMember(member) {
    if (!member || !isActualFamily(member.data)) return null; // 梅西哥是好友，不掉谱
    let dropped;
    if (state.forcedDrop !== null && state.forcedDrop !== undefined) {
      dropped = !!state.forcedDrop;
      state.forcedDrop = null;
    } else {
      dropped = Math.random() < CHART_DROP_RATE;
    }
    if (!dropped) { state.forcedChartId = null; return null; }
    let chart = state.forcedChartId ? chartById.get(state.forcedChartId) : null;
    state.forcedChartId = null;
    if (!chart) chart = rollChart(Math.random());
    if (!chart) return null;
    addChartToCollection(state.playerName, chart.id);
    state.chartsThisRun += 1;
    state.chartDrops.push(chart.id);
    openReward(chart);
    return chart;
  }
  function openReward(chart) {
    const index = CHARTS.findIndex(function (c) { return c.id === chart.id; });
    const rec = chartRecordFor(state.playerName);
    const count = rec.charts[chart.id] || 1;
    state.rewardOpen = true;
    state.reward = chart;
    keys.clear(); resetJoystick();
    ui.interactPrompt.hidden = true; ui.touchInteract.disabled = true;
    ui.rewardCard.className = 'reward-card' + (chart.rare ? ' is-rare' : '');
    ui.rewardCard.innerHTML =
      '<div class="reward-top"><span>🎼 浩峻写谱</span><span>谱面掉落</span></div>' +
      '<div class="reward-seal" aria-hidden="true">' + (chart.rare ? '✦' : '♪') + '</div>' +
      '<div class="reward-rarity">' + (chart.rare ? '✦ 稀有谱面 · RARE DROP ✦' : '普通谱面 · CHART DROP') + '</div>' +
      '<h2 id="rewardTitle">' + escapeHTML(chart.name) + '</h2>' +
      '<div class="reward-difficulty">[' + escapeHTML(chart.difficulty) + ']</div>' +
      '<div class="reward-full-title">' + escapeHTML(chart.title) + '</div>' +
      '<p class="reward-note">No.' + pad2(index + 1) + ' / ' + pad2(CHARTS.length) + ' · 已收入「' + escapeHTML(activePlayerName()) + '」的谱面收藏册' + (count > 1 ? '（第 ' + count + ' 张）' : '') + '</p>' +
      (chart.authorNote ? '<p class="reward-author">✍ ' + escapeHTML(chart.authorNote) + '</p>' : '') +
      '<button id="rewardClaimBtn" class="btn btn-primary reward-claim" type="button" data-reward-claim><span>收下谱面，继续找</span><i aria-hidden="true">→</i></button>' +
      '<span class="reward-hint">Enter / 空格 收下</span>';
    ui.rewardModal.hidden = false;
    updateMenuCollectionBadge();
    sfx(chart.rare ? 'win' : 'good');
    const btn = ui.rewardCard.querySelector('#rewardClaimBtn');
    if (btn) { try { btn.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }
  }
  function claimReward() {
    if (!state.rewardOpen) return;
    state.rewardOpen = false; state.reward = null;
    ui.rewardModal.hidden = true;
    ui.rewardCard.innerHTML = '';
    state.greetCooldown = Math.max(state.greetCooldown, 0.18);
    updateMusicVolume();
    updateHUD(true);
  }
  function renderCollection(nameRaw) {
    const name = normalizeName(nameRaw || activePlayerName());
    const rec = chartRecordFor(name);
    const owned = CHARTS.filter(function (c) { return (rec.charts[c.id] || 0) > 0; });
    ui.collectionWho.textContent = name ? ('玩家：' + name + ' · 谱面按用户名分开收藏') : '先输入用户名，抽到的谱面会收进你的专属收藏册。';
    ui.collectionSummary.innerHTML = '<div class="collection-progress"><span>已收集 <b>' + owned.length + '</b> / ' + CHARTS.length + '</span><span>累计掉谱 <b>' + (rec.totalDrops || 0) + '</b> 张</span></div><div class="collection-bar"><i style="width:' + (CHARTS.length ? (owned.length / CHARTS.length * 100) : 0) + '%"></i></div>';
    let html = '<div class="chart-grid">';
    CHARTS.forEach(function (c, i) {
      const count = rec.charts[c.id] || 0;
      const isOwned = count > 0;
      html += '<div class="chart-slot' + (isOwned ? ' is-owned' : ' is-locked') + (c.rare ? ' is-rare' : '') + '">';
      html += '<div class="chart-slot-top"><span class="chart-no">No.' + pad2(i + 1) + '</span><span class="chart-tag">' + (c.rare ? '✦ 稀有' : '普通') + '</span></div>';
      html += '<b class="chart-slot-name">' + escapeHTML(c.name) + '</b>';
      html += '<span class="chart-slot-diff">[' + escapeHTML(c.difficulty) + ']</span>';
      html += '<span class="chart-slot-state">' + (isOwned ? ('已获得 ×' + count) : '未获得') + '</span>';
      html += '</div>';
    });
    html += '</div>';
    ui.collectionBody.innerHTML = html;
  }
  function openCollection(nameRaw) {
    leaderboardHighlight = normalizeName(nameRaw || '');
    renderCollection(nameRaw);
    ui.collectionModal.hidden = false;
    const closeBtn = ui.collectionModal.querySelector('.modal-close');
    if (closeBtn) { try { closeBtn.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }
  }
  function closeCollection() {
    if (ui.collectionModal.hidden) return;
    ui.collectionModal.hidden = true;
  }

  /* ------------------------------------------------------------ 好友对话：阿俊 / m-号机 */
  function openFriendChat(m) {
    if (!m || !m.data || !m.data.chatIntro) return;
    state.friendChatOpen = true;
    state.friendChatId = m.id;
    keys.clear(); resetJoystick();
    ui.interactPrompt.hidden = true; ui.touchInteract.disabled = true;
    ui.friendChatTitle.textContent = m.data.chatTitle || ('和' + m.data.name + '聊两句');
    ui.friendChatIntro.textContent = m.data.chatIntro;
    ui.friendChatQuotes.innerHTML = (m.data.quotes || []).map(function (q) {
      return '<p class="friend-chat-quote">“' + escapeHTML(q) + '”</p>';
    }).join('');
    ui.friendChatNote.textContent = m.data.chatNote || '';
    const guaranteed = !!m.data.guaranteedChart;
    ui.friendChatBtn.innerHTML = '<span>' + (guaranteed ? '收下阿俊递来的谱面' : '听他说完，继续找') + '</span><i aria-hidden="true">→</i>';
    ui.friendChatCard.className = 'modal-card friend-chat-card' + (m.id === 'mhaoji' ? ' is-mhaoji' : '') + (m.id === 'ajun' ? ' is-ajun' : '');
    ui.friendChatModal.hidden = false;
    sfx('event');
    try { ui.friendChatBtn.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
  }
  function closeFriendChat() {
    if (!state.friendChatOpen) return;
    const m = byId.get(state.friendChatId);
    state.friendChatOpen = false;
    state.friendChatId = null;
    ui.friendChatModal.hidden = true;
    keys.clear(); resetJoystick();
    // 和阿俊对话必掉浩峻亲笔写的「宛城，炎上！！[ULTIMA 15+]」；m-号机不掉谱
    if (m && m.guaranteedChart) {
      const chart = chartById.get(m.guaranteedChart);
      if (chart) {
        addChartToCollection(state.playerName, chart.id);
        state.chartsThisRun += 1;
        state.chartDrops.push(chart.id);
        openReward(chart);
      }
    }
    state.greetCooldown = Math.max(state.greetCooldown, 0.18);
    updateMusicVolume();
    updateHUD(true);
  }

  /* ------------------------------------------------------------ 音效（WebAudio 合成，无额外素材） */
  function ensureAudio() {
    if (audioCtx) { if (audioCtx.state === 'suspended') { audioCtx.resume().catch(function () {}); } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { audioCtx = new AC(); } catch (err) { audioCtx = null; }
  }
  function tone(freq, when, dur, type, gain, endFreq) {
    if (!audioCtx || !settings.sound) return;
    const t0 = audioCtx.currentTime + (when || 0);
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain || 0.055), t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.04);
  }
  function sfx(name) {
    if (!settings.sound) return;
    ensureAudio();
    if (!audioCtx) return;
    switch (name) {
      case 'click': tone(540, 0, 0.045, 'triangle', 0.026); break;
      case 'good':
        tone(660, 0, 0.1, 'triangle', 0.058); tone(880, 0.075, 0.11, 'triangle', 0.055); tone(1320, 0.155, 0.2, 'triangle', 0.05); break;
      case 'wrong': tone(210, 0, 0.2, 'sawtooth', 0.035, 130); tone(148, 0.15, 0.16, 'square', 0.022, 102); break;
      case 'event':
        [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.08, 0.16, 'triangle', 0.052); }); break;
      case 'radar':
        tone(392, 0, 0.18, 'sine', 0.045, 784); tone(1046, 0.14, 0.22, 'triangle', 0.036); break;
      case 'win':
        [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, i * 0.11, 0.28, 'triangle', 0.055); });
        tone(1319, 0.72, 0.55, 'sine', 0.032); break;
      case 'start': tone(523, 0, 0.1, 'triangle', 0.05); tone(784, 0.08, 0.14, 'triangle', 0.05); break;
      default: break;
    }
  }

  /* ------------------------------------------------------------ Toast */
  function showToast(text, type, duration) {
    if (!ui.toast) return;
    clearTimeout(toastTimer);
    ui.toast.textContent = text;
    ui.toast.className = 'toast show' + (type ? ' ' + type : '');
    toastTimer = setTimeout(function () { ui.toast.className = 'toast' + (type ? ' ' + type : ''); }, duration || 2400);
  }

  /* ------------------------------------------------------------ 设置与音乐 */
  function updateSettingsUI() {
    ui.musicToggleMenu.textContent = settings.music ? '🎵 音乐：开' : '🎵 音乐：关';
    ui.soundToggleMenu.textContent = settings.sound ? '🔊 音效：开' : '🔇 音效：关';
    ui.musicToggleMenu.classList.toggle('is-off', !settings.music);
    ui.soundToggleMenu.classList.toggle('is-off', !settings.sound);
    ui.musicToggleMenu.setAttribute('aria-pressed', String(settings.music));
    ui.soundToggleMenu.setAttribute('aria-pressed', String(settings.sound));
    ui.musicToggleHud.textContent = settings.music ? '🎵' : '🔇';
    ui.soundToggleHud.textContent = settings.sound ? '🔊' : '🔇';
    ui.musicToggleHud.classList.toggle('is-off', !settings.music);
    ui.soundToggleHud.classList.toggle('is-off', !settings.sound);
    ui.musicToggleHud.setAttribute('aria-pressed', String(settings.music));
    ui.soundToggleHud.setAttribute('aria-pressed', String(settings.sound));
    ui.musicToggleHud.title = '背景音乐：' + (settings.music ? '开' : '关');
    ui.soundToggleHud.title = '音效：' + (settings.sound ? '开' : '关');
  }
  function updateMusicVolume() {
    if (!ui.bgm) return;
    let target = 0;
    if (settings.music && !audioError) {
      if (state.mode === 'playing') {
        if (state.eventOpen && state.eventType === 'dance') target = 0.045;
        else if (state.paused) target = 0.1;
        else target = 0.28;
      } else if (state.mode === 'result') target = 0.17;
    }
    ui.bgm.volume = target;
    if (target > 0) {
      if (ui.bgm.paused) {
        const p = ui.bgm.play();
        if (p && p.catch) p.catch(function () {});
      }
    } else if (!ui.bgm.paused) {
      ui.bgm.pause();
    }
  }
  function applySettings() {
    updateSettingsUI();
    updateMusicVolume();
    ui.previewVideo.muted = !settings.sound;
    const dv = ui.eventCard ? ui.eventCard.querySelector('#danceVideo') : null;
    if (dv) dv.muted = !settings.sound;
  }
  function toggleMusic() {
    if (audioError && !settings.music) { showToast('音乐文件没有加载成功，暂时听不到背景音乐。', 'error', 2600); return; }
    settings.music = !settings.music;
    saveSettings(); applySettings();
    if (state.mode !== 'menu') showToast(settings.music ? '背景音乐已开启 🎵' : '背景音乐已关闭', '', 1600);
  }
  function toggleSound() {
    settings.sound = !settings.sound;
    saveSettings(); applySettings();
    if (settings.sound) sfx('click');
    if (state.mode !== 'menu') showToast(settings.sound ? '音效已开启 🔊' : '音效已关闭', '', 1600);
  }

  /* ------------------------------------------------------------ 帮助名册 */
  function buildHelpContent() {
    const roster = ui.rosterList;
    roster.textContent = '';
    FAMILY.forEach(function (m) {
      const pal = D.palettes[m.palette];
      const item = document.createElement('div'); item.className = 'roster-item';
      const rel = document.createElement('span'); rel.className = 'roster-rel'; rel.style.background = pal.dark; rel.textContent = m.relation;
      const name = document.createElement('span'); name.className = 'roster-name'; name.textContent = m.name;
      const station = document.createElement('span'); station.className = 'roster-station'; station.textContent = m.station;
      station.title = m.station;
      item.appendChild(rel); item.appendChild(name); item.appendChild(station); roster.appendChild(item);
    });
    const list = ui.quoteList;
    list.textContent = '';
    QUOTES.forEach(function (q) {
      const item = document.createElement('div'); item.className = 'quote-item'; item.textContent = q; list.appendChild(item);
    });
  }

  /* ------------------------------------------------------------ 屏显切换 */
  function openHelp(fromPause) {
    if (state.mode === 'playing') {
      if (state.eventOpen || state.eventPending || state.finishPending) return;
      if (!state.paused) pauseGame();
      state.helpFromPause = true;
      ui.pauseModal.hidden = true;
    } else {
      state.helpFromPause = false;
    }
    ui.helpModal.hidden = false;
    const closeBtn = ui.helpModal.querySelector('.modal-close');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  }
  function closeHelp() {
    if (ui.helpModal.hidden) return;
    ui.helpModal.hidden = true;
    if (state.helpFromPause && state.mode === 'playing') {
      state.helpFromPause = false;
      if (state.paused) { fillPauseStats(); ui.pauseModal.hidden = false; }
    } else {
      state.helpFromPause = false;
    }
  }
  function openPreview() {
    if (state.mode !== 'menu') return;
    ui.previewFallback.hidden = true;
    ui.previewModal.hidden = false;
    ui.previewVideo.muted = !settings.sound;
    try { ui.previewVideo.currentTime = 0; } catch (err) { /* 忽略 */ }
    const p = ui.previewVideo.play();
    if (p && p.catch) p.catch(function () {});
    ui.previewClose.focus({ preventScroll: true });
  }
  function closePreview() {
    if (ui.previewModal.hidden) return;
    ui.previewVideo.pause();
    ui.previewModal.hidden = true;
  }
  function fillPauseStats() {
    ui.pauseFound.textContent = state.foundCount + ' / ' + FAMILY.length;
    ui.pauseScore.textContent = String(Math.max(0, Math.round(state.score)));
    ui.pauseTime.textContent = formatClock(state.elapsed);
    ui.pauseQuote.textContent = pickQuoteFromKeys(['study', 'stream', 'guarantee', 'gaokao'], ui.pauseQuote.textContent);
  }

  function setAppMode(mode) {
    // mode: menu | play | result
    ui.app.dataset.mode = mode;
  }

  /* ------------------------------------------------------------ 一局开始 */
  function startRun() {
    ensureAudio();
    // 清掉所有临时弹窗 & 计时器
    cleanupDance();
    clearTimeout(quoteFlashTimer);
    ui.previewVideo.pause();
    ui.eventModal.hidden = true; ui.helpModal.hidden = true; ui.pauseModal.hidden = true; ui.previewModal.hidden = true; ui.leaderboardModal.hidden = true;
    ui.collectionModal.hidden = true; ui.rewardModal.hidden = true; ui.friendChatModal.hidden = true;
    state.mode = 'playing'; state.paused = false; state.eventOpen = false; state.eventType = null;
    state.eventPending = false; state.eventDelay = 0; state.finishPending = false; state.finishSuccess = false; state.finishDelay = 0;
    state.playerName = normalizeName(ui.playerName.value) || '浩峻的朋友';
    state.elapsed = 0; state.score = 0; state.combo = 0; state.wrong = 0; state.foundCount = 0;
    state.targetOrder = shuffle(FAMILY.map(function (m) { return m.id; }));
    state.targetIndex = 0; state.currentTarget = null;
    state.eventsQueue = shuffle(D.eventOrder.slice()); state.eventsDone = 0; state.lastMilestone = 0;
    state.radarLeft = 3; state.radarRemaining = 0; state.boostRemaining = 0; state.boostName = '父爱加速';
    state.greetCooldown = 0; state.quoteIndex = 0; state.quoteTimer = 0; state.nearestId = null;
    state.helpFromPause = false; state.result = null; state.dance = null; state.quizAnswered = false; state.completionBonus = 0;
    state.praise = null; state.quoteDraw = null;
    state.rewardOpen = false; state.reward = null; state.chartsThisRun = 0; state.chartDrops = [];
    state.forcedChartId = null; state.forcedDrop = null;
    state.friendChatOpen = false; state.friendChatId = null;
    keys.clear(); resetJoystick();
    lastHud = { timer: '', score: '', found: '', radar: '', goal: '', boost: '' };
    ui.interactPrompt.hidden = true; ui.boostBadge.hidden = true; ui.toast.className = 'toast';
    ui.quoteBar.classList.remove('is-flash'); ui.quoteLabel.textContent = '浩峻语录';
    ui.menuScreen.classList.add('is-hidden');
    ui.resultScreen.classList.add('is-hidden');
    ui.hud.classList.remove('is-hidden');
    setAppMode('play');
    world.resetRun();
    world.setMode('play');
    world.setView('play', true);
    setTargetAt(0, true);
    applyQuote(pickQuoteAvoiding(''), true);
    updateTimer(true);
    updateHUD(true);
    updateSettingsUI();
    ui.touchInteract.disabled = true;
    try { ui.bgm.currentTime = 0; } catch (err) { /* 忽略 */ }
    updateMusicVolume();
    sfx('start');
    const m = byId.get(state.currentTarget);
    showToast('出发！先去找「' + m.relation + ' · ' + m.name + '」，金色箭头正在等他/她。', 'event', 3000);
  }

  function setTargetAt(index, silent) {
    const total = FAMILY.length;
    if (index >= total) return;
    state.targetIndex = index;
    const id = state.targetOrder[index];
    state.currentTarget = id;
    const m = byId.get(id);
    ui.targetRelation.textContent = m.relation;
    ui.targetName.textContent = m.name;
    ui.targetZone.textContent = m.zone + ' · ' + m.station;
    ui.targetTrait.textContent = m.trait;
    ui.targetHint.textContent = m.hint;
    ui.goalCounter.textContent = pad2(index + 1) + ' / ' + pad2(total);
    world.setTarget(id);
    if (!silent) { /* 任务卡可以留待 CSS/HUD 刷新 */ }
    updateHUD(false);
  }

  /* ------------------------------------------------------------ HUD 与语录 */
  function updateTimer(force) {
    const text = formatClock(state.elapsed);
    if (force || text !== lastHud.timer) { ui.timerText.textContent = text; lastHud.timer = text; }
    if (ui.timerCard.classList.contains('urgent')) ui.timerCard.classList.remove('urgent');
  }
  function updateHUD(force) {
    if (state.mode !== 'playing') return;
    const scoreText = String(Math.max(0, Math.round(state.score)));
    if (force || scoreText !== lastHud.score) { ui.scoreText.textContent = scoreText; lastHud.score = scoreText; }
    const foundText = state.foundCount + ' / ' + FAMILY.length;
    if (force || foundText !== lastHud.found) {
      ui.foundStat.textContent = foundText; lastHud.found = foundText;
      const pct = Math.round(state.foundCount / FAMILY.length * 100);
      ui.progressFill.style.width = pct + '%';
    }
    const goal = pad2(Math.min(state.targetIndex + 1, FAMILY.length)) + ' / ' + pad2(FAMILY.length);
    if (force || goal !== lastHud.goal) { ui.goalCounter.textContent = goal; lastHud.goal = goal; }
    const radarCount = String(state.radarLeft);
    if (force || radarCount !== lastHud.radar) { ui.radarCount.textContent = radarCount; lastHud.radar = radarCount; }
    const canRadar = state.radarLeft > 0 && state.radarRemaining <= 0 && !state.paused && !state.eventOpen && !state.eventPending && !state.finishPending && !state.rewardOpen && !state.friendChatOpen;
    ui.radarBtn.disabled = !canRadar;
    ui.touchRadar.disabled = !canRadar;
    ui.radarStatus.textContent = state.radarRemaining > 0 ? ('扫描中 ' + Math.ceil(state.radarRemaining) + ' 秒') : (state.radarLeft > 0 ? 'Q 开幸福雷达' : '雷达已用完');
    updateTimer(force);
    updateBoostHUD(force);
  }
  function updateBoostHUD(force) {
    const show = state.boostRemaining > 0 && state.mode === 'playing' && !state.finishPending;
    if (ui.boostBadge.hidden === show) ui.boostBadge.hidden = !show;
    if (show) {
      ui.boostLabel.textContent = state.boostName;
      const t = state.boostRemaining.toFixed(1) + 's';
      if (force || t !== lastHud.boost) { ui.boostText.textContent = t; lastHud.boost = t; }
    } else {
      lastHud.boost = '';
    }
  }
  function applyQuote(text, immediate) {
    clearTimeout(quoteSwitchTimer);
    ui.quoteTicker.classList.remove('is-switching');
    if (immediate) { ui.quoteTicker.textContent = text; return; }
    ui.quoteTicker.classList.add('is-switching');
    quoteSwitchTimer = setTimeout(function () {
      ui.quoteTicker.textContent = text;
      ui.quoteTicker.classList.remove('is-switching');
    }, 230);
  }
  function pickQuoteAvoiding(avoid) {
    const pool = QUOTES.filter(function (q) { return q !== avoid; });
    const list = pool.length ? pool : QUOTES;
    return list[Math.floor(Math.random() * list.length)];
  }
  function pickQuoteFromKeys(keys, avoid) {
    const texts = keys.map(function (k) { return QB[k]; }).filter(Boolean);
    const pool = texts.filter(function (q) { return q !== avoid; });
    const list = pool.length ? pool : (texts.length ? texts : QUOTES);
    return list[Math.floor(Math.random() * list.length)];
  }
  // 在情境里自然引用一句浩峻语录：底部语录条短暂切换为情境标签 + 随机金句
  function flashQuote(text, label, duration) {
    clearTimeout(quoteFlashTimer);
    clearTimeout(quoteSwitchTimer);
    ui.quoteBar.classList.remove('is-switching');
    ui.quoteBar.classList.add('is-flash');
    ui.quoteLabel.textContent = label || '浩峻说';
    ui.quoteTicker.textContent = text;
    ui.quoteTicker.classList.remove('is-switching');
    quoteFlashTimer = setTimeout(function () {
      ui.quoteBar.classList.remove('is-flash');
      ui.quoteLabel.textContent = '浩峻语录';
      state.quoteTimer = 0;
      state.quoteIndex = (state.quoteIndex + 1) % QUOTES.length;
      applyQuote(QUOTES[state.quoteIndex], true);
    }, duration || 3200);
  }
  function cycleQuote(immediate) {
    state.quoteIndex = (state.quoteIndex + 1) % QUOTES.length;
    applyQuote(QUOTES[state.quoteIndex], !!immediate);
  }

  /* ------------------------------------------------------------ 暂停 / 返回首页 */
  function pauseGame() {
    if (state.mode !== 'playing' || state.paused || state.eventOpen || state.eventPending || state.finishPending || state.rewardOpen || state.friendChatOpen) return;
    state.paused = true;
    keys.clear(); resetJoystick();
    ui.interactPrompt.hidden = true; ui.touchInteract.disabled = true;
    fillPauseStats();
    ui.pauseModal.hidden = false;
    updateHUD(true);
    updateMusicVolume();
    ui.resumeBtn.focus({ preventScroll: true });
  }
  function resumeGame() {
    if (state.mode !== 'playing' || !state.paused) return;
    ui.pauseModal.hidden = true; ui.helpModal.hidden = true; state.helpFromPause = false; state.paused = false;
    lastHud.timer = '';
    updateHUD(true);
    updateMusicVolume();
  }
  function goMenu() {
    cleanupDance();
    state.mode = 'menu'; state.paused = false; state.eventOpen = false; state.eventPending = false; state.finishPending = false;
    state.finishSuccess = false; state.eventType = null; state.helpFromPause = false; state.nearestId = null; state.currentTarget = null;
    keys.clear(); resetJoystick();
    ui.pauseModal.hidden = true; ui.helpModal.hidden = true; ui.eventModal.hidden = true; ui.previewModal.hidden = true; ui.leaderboardModal.hidden = true;
    ui.collectionModal.hidden = true; ui.rewardModal.hidden = true; ui.friendChatModal.hidden = true;
    state.rewardOpen = false; state.reward = null;
    state.friendChatOpen = false; state.friendChatId = null;
    ui.interactPrompt.hidden = true; ui.boostBadge.hidden = true; ui.toast.className = 'toast';
    ui.previewVideo.pause();
    ui.hud.classList.add('is-hidden'); ui.resultScreen.classList.add('is-hidden'); ui.menuScreen.classList.remove('is-hidden');
    setAppMode('menu');
    world.clearTarget(); world.setReveal([]); world.resetRun(); world.setMode('menu'); world.setView('menu', true);
    updateNameHint();
    updateMusicVolume();
  }

  /* ------------------------------------------------------------ 雷达与加速 */
  function remainingIds(excludeTarget) {
    return world.members.filter(function (m) { return m.state === 'station' && (!excludeTarget || m.id !== state.currentTarget); }).map(function (m) { return m.id; });
  }
  function canActNow() {
    return state.mode === 'playing' && !state.paused && !state.eventOpen && !state.eventPending && !state.finishPending && !state.rewardOpen && !state.friendChatOpen;
  }
  function useRadar(fromCheer) {
    if (!canActNow()) return;
    if (state.radarRemaining > 0) {
      if (!fromCheer) showToast('幸福雷达正在扫描中，看准金色光柱再出发！', '', 1700);
      return;
    }
    if (!fromCheer) {
      if (state.radarLeft <= 0) { showToast('本局雷达次数用完啦，相信自己的方向感！', '', 1900); return; }
      state.radarLeft -= 1;
    }
    state.radarRemaining = fromCheer ? 9 : 6;
    world.setReveal(remainingIds(true));
    world.radarPulse();
    sfx('radar');
    updateHUD(true);
    if (!fromCheer) {
      // 开雷达“点名”还没找到的亲友：顺势带出浩峻的报菜名梗
      flashQuote(QB.dishes, '报菜名雷达', 2800);
      showToast('幸福雷达启动！金色光柱会标出还没找到的亲友。', 'event', 2200);
    }
  }
  function activateBoost(seconds, label) {
    state.boostRemaining = Math.max(state.boostRemaining, seconds);
    state.boostName = label;
    updateBoostHUD(true);
    world.spawnConfetti(world.getAvatarPosition().x, 2.1, world.getAvatarPosition().z, 18, ['#ffd15a', '#fff5d0', '#ffad3b']);
  }

  /* ------------------------------------------------------------ 互动与找家人 */
  function findNearest() {
    if (!world) return null;
    const p = world.getAvatarPosition();
    let best = null, bestD = GREET_RADIUS * GREET_RADIUS;
    world.members.forEach(function (m) {
      if (m.state !== 'station') return;
      const dx = p.x - m.root.position.x, dz = p.z - m.root.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD) { bestD = d2; best = m; }
    });
    return best;
  }
  function updateInteractPrompt() {
    if (!canActNow()) { state.nearestId = null; ui.interactPrompt.hidden = true; ui.touchInteract.disabled = true; return; }
    const nearest = findNearest();
    state.nearestId = nearest ? nearest.id : null;
    ui.touchInteract.disabled = !nearest;
    const desktopWide = window.innerWidth > 900 && !world.isCoarse;
    if (!nearest || !desktopWide) { ui.interactPrompt.hidden = true; return; }
    ui.interactName.textContent = nearest.data.relation + ' · ' + nearest.data.name;
    const pos = world.projectPosition(nearest.root.position.x, nearest.labelY + 0.52, nearest.root.position.z);
    ui.interactPrompt.style.left = clamp(pos.x, 165, window.innerWidth - 165).toFixed(1) + 'px';
    ui.interactPrompt.style.top = clamp(pos.y, 120, window.innerHeight - 180).toFixed(1) + 'px';
    ui.interactPrompt.hidden = false;
  }
  function tryInteract() {
    if (!canActNow()) return;
    const nearest = findNearest();
    state.nearestId = nearest ? nearest.id : null;
    if (!nearest) { showToast('附近没有家人。跟着金色箭头，或按 Q 开雷达找找看！', '', 1800); return; }
    greetMember(nearest.id);
  }
  function greetMember(id) {
    if (!canActNow() || state.greetCooldown > 0) return;
    const m = world.membersById.get(id);
    if (!m || m.state !== 'station') return;
    const p = world.getAvatarPosition();
    const d = Math.hypot(p.x - m.root.position.x, p.z - m.root.position.z);
    if (d > GREET_RADIUS + 0.22) { showToast('再走近一点，和家人打个招呼吧。', '', 1600); return; }
    state.greetCooldown = 0.42;
    if (id === state.currentTarget) onCorrectGreeting(m); else onWrongGreeting(m);
  }
  function onCorrectGreeting(m) {
    state.combo += 1;
    state.foundCount += 1;
    const gain = 100 + Math.min(50, (state.combo - 1) * 10);
    state.score += gain;
    const px = m.root.position.x, pz = m.root.position.z;
    world.collectMember(m.id, false);
    world.spawnConfetti(px, 2.15, pz, 36, [m.palette.primary, m.palette.pale, '#ffd15a', '#fffaf2']);
    world.spawnConfetti(px, 1.7, pz, 12, ['#ff8fb0', '#8fd4ff', '#a6e3b8']);
    sfx('good');
    showToast('找到' + m.data.relation + ' ' + m.data.name + '！ +' + gain + ' 分' + (state.combo > 1 ? ' · 连续认出 ×' + state.combo : ''), 'success', 2300);
    // 每次找到家人，底部语录条随机引用一句浩峻语录
    flashQuote(pickQuoteAvoiding(ui.quoteTicker.textContent), '找到' + m.data.relation + '啦', 3200);
    const foundNow = state.foundCount;
    if (foundNow >= FAMILY.length) {
      state.finishPending = true; state.finishSuccess = true; state.finishDelay = 1.2;
      world.clearTarget(); state.currentTarget = null; state.nearestId = null;
      ui.interactPrompt.hidden = true; ui.touchInteract.disabled = true;
      tryDropChartForMember(m);
      if (m.data.chatIntro) openFriendChat(m);
      updateHUD(true);
      return;
    }
    setTargetAt(state.targetIndex + 1, false);
    if (EVENT_MILESTONES.indexOf(foundNow) >= 0 && state.eventsDone < EVENTS_PER_RUN && state.eventsQueue.length > 0) {
      state.eventPending = true; state.eventDelay = 0.68;
      state.lastMilestone = foundNow;
      state.nearestId = null;
      ui.interactPrompt.hidden = true; ui.touchInteract.disabled = true;
    }
    if (state.radarRemaining > 0) { world.setReveal(remainingIds(true)); }
    tryDropChartForMember(m);
    if (m.data.chatIntro) openFriendChat(m);
    updateHUD(true);
  }
  function onWrongGreeting(m) {
    state.wrong += 1;
    state.combo = 0;
    state.score = Math.max(0, state.score - WRONG_GREET_SCORE);
    state.elapsed += WRONG_GREET_TIME;
    state.greetCooldown = 0.55;
    sfx('wrong');
    flashQuote(QB.sorry, '认错人啦', 2800);
    showToast('认错人啦！我是' + m.data.relation + ' ' + m.data.name + '，不是这次的目标。用时 +5 秒，扣 20 分', 'error', 2400);
    world.spawnConfetti(m.root.position.x, 2.0, m.root.position.z, 8, ['#b9a9c2', '#dfd6e4']);
    updateHUD(true);
  }

  /* ------------------------------------------------------------ 随机事件 */
  function openNextEvent() {
    if (!state.eventsQueue.length) return;
    if (state.finishPending || state.mode !== 'playing' || state.rewardOpen || state.friendChatOpen) return;
    const type = state.eventsQueue.shift();
    state.eventType = type; state.eventOpen = true; state.eventDone = false; state.quizAnswered = false;
    state.quizCorrect = false;
    keys.clear(); resetJoystick();
    world.moveAvatar(world.getAvatarPosition().x, world.getAvatarPosition().z, 0, 0, false);
    ui.interactPrompt.hidden = true; ui.touchInteract.disabled = true;
    ui.pauseModal.hidden = true;
    sfx('event');
    renderEvent(type);
    ui.eventModal.hidden = false;
    updateHUD(true);
    updateMusicVolume();
    const first = ui.eventCard.querySelector('.quiz-option, [data-event-primary]:not([disabled]), .dance-key');
    if (first) { try { first.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }
  }
  function eventHeader(typeLabel) {
    return '<div class="event-head"><span class="event-count">随机事件 ' + (state.eventsDone + 1) + ' / ' + EVENT_TOTAL + '</span><span class="event-type">FAMILY SIDE QUEST · ' + typeLabel + '</span></div>';
  }
  function renderEvent(type) {
    if (type === 'quiz') renderQuizEvent();
    else if (type === 'cheer') renderCheerEvent();
    else if (type === 'dance') renderDanceEvent();
    else if (type === 'praise') renderPraiseEvent();
    else if (type === 'quote') renderQuoteEvent();
    ui.eventCard.className = 'modal-card event-card' + (type === 'dance' ? ' is-dance' : '');
  }
  function renderQuizEvent() {
    const options = shuffle(['马冲', '马义', '秦启亮']);
    state.quizCorrectName = '马冲';
    let html = eventHeader('老爸抽查');
    html += '<h2 id="eventTitle">马浩峻的爸爸叫什么？</h2>';
    html += '<p class="event-intro">浩峻的爸爸发来一条突击语音。答对就能获得 <b>8 秒「父爱加速」</b>，还有 120 分！</p>';
    html += '<div class="quiz-question"><small>🔊 语音消息 · 请回答</small><strong>马浩峻的爸爸叫什么？</strong></div>';
    html += '<div class="quiz-options" role="group" aria-label="爸爸的名字">';
    options.forEach(function (name, i) {
      html += '<button class="quiz-option" type="button" data-quiz="' + name + '" data-quiz-index="' + i + '">' + name + '</button>';
    });
    html += '</div><div id="quizFeedback" class="quiz-feedback" role="status"></div>';
    html += '<div class="event-actions"><button id="eventPrimary" class="btn btn-primary" type="button" data-event-primary disabled><span>选一个答案</span><i aria-hidden="true">→</i></button><span class="event-hint">键盘 1 / 2 / 3 也可以作答</span></div>';
    ui.eventCard.innerHTML = html;
  }
  function answerQuiz(name) {
    if (state.eventType !== 'quiz' || state.quizAnswered) return;
    state.quizAnswered = true;
    const correct = name === state.quizCorrectName;
    const options = ui.eventCard.querySelectorAll('.quiz-option');
    options.forEach(function (b) {
      b.disabled = true;
      if (b.dataset.quiz === state.quizCorrectName) b.classList.add('is-correct');
      else if (b.dataset.quiz === name) b.classList.add('is-wrong');
    });
    const fb = ui.eventCard.querySelector('#quizFeedback');
    const primary = ui.eventCard.querySelector('#eventPrimary');
    state.quizCorrect = correct;
    if (correct) {
      state.score += 120;
      activateBoost(8, '父爱加速');
      sfx('good');
      fb.className = 'quiz-feedback show good';
      fb.innerHTML = '<b>答对啦！</b> 马浩峻的爸爸就是<b>马冲</b>。父爱加速生效 8 秒，再奖励 120 分！';
      primary.disabled = false;
      primary.innerHTML = '<span>带着父爱继续找</span><i aria-hidden="true">→</i>';
      showToast('父爱加速生效 8 秒！移动速度提升啦。', 'event', 2100);
    } else {
      state.elapsed += QUIZ_WRONG_TIME;
      sfx('wrong');
      fb.className = 'quiz-feedback show bad';
      fb.innerHTML = '<b>差一点！</b> 马浩峻的爸爸叫<b>马冲</b>。已用时 +4 秒——高考 376 分没关系，爸爸的名字以后得会！';
      primary.disabled = false;
      primary.innerHTML = '<span>记住了，继续找</span><i aria-hidden="true">→</i>';
      updateTimer(true);
    }
    updateHUD(true);
    try { primary.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
  }
  function renderCheerEvent() {
    let html = eventHeader('亲友应援');
    html += '<h2 id="eventTitle">全家福摇人现场</h2>';
    html += '<p class="event-intro">亲友团举起了灯牌，全场的应援声把小镇都照亮了！</p>';
    html += '<div class="cheer-stage"><div class="cheer-lights" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>';
    html += '<p class="cheer-line">马浩峻！马浩峻！我们喜！欢！你！</p><p class="cheer-sub">—— 幸福里全体亲友团</p>';
    html += '<div class="event-reward">◎ 幸福雷达免费启动 9 秒 · +80 分</div></div>';
    html += '<div class="event-actions"><button id="eventPrimary" class="btn btn-primary" type="button" data-event-primary><span>收下应援，继续找</span><i aria-hidden="true">→</i></button><span class="event-hint">家人的位置会被金色光柱标出来</span></div>';
    ui.eventCard.innerHTML = html;
  }
  function claimCheer() {
    if (state.eventType !== 'cheer' || state.eventDone) return;
    state.eventDone = true;
    state.score += 80;
    state.eventsDone += 1;
    closeEventCore();
    state.radarRemaining = Math.max(state.radarRemaining, 9);
    world.setReveal(remainingIds(true));
    world.radarPulse();
    sfx('radar');
    updateHUD(true);
    flashQuote(QB.cheer, '亲友应援', 3000);
    showToast('亲友团应援成功！雷达照亮全场 9 秒，+80 分', 'event', 2400);
  }
  function finishSimpleEvent() {
    if (!state.eventOpen || state.eventDone) return;
    const quizRight = state.quizCorrect;
    state.eventDone = true;
    state.eventsDone += 1;
    closeEventCore();
    flashQuote(quizRight ? QB.praise : QB.dad, quizRight ? '答对啦' : '老爸抽查', 3200);
    updateHUD(true);
    const m = state.currentTarget ? byId.get(state.currentTarget) : null;
    showToast(m ? ('继续找「' + m.relation + ' · ' + m.name + '」！') : '继续找家人！', 'event', 1800);
  }

  /* ------------------------------------------------------------ 随机事件 4：夸夸补给站 */
  function renderPraiseEvent() {
    state.praise = { taps: 0, total: 8, locked: false, completed: false };
    let html = eventHeader('夸夸补给站');
    html += '<h2 id="eventTitle">夸夸补给站</h2>';
    html += '<p class="event-intro">亲友团轮番夸浩峻，句句都是真心话。连点按钮，把「帅气值」充满！</p>';
    html += '<div class="praise-layout">';
    html += '<div class="praise-poster" aria-hidden="true"><span class="praise-spark ps1">✦</span><span class="praise-spark ps2">♥</span><span class="praise-spark ps3">✦</span><div class="praise-face">浩</div><span class="praise-name">马浩峻</span><span class="praise-tag">幸福里公认门面</span></div>';
    html += '<div class="praise-copy"><blockquote class="praise-line">“你真的太帅了，真的太帅了，真是又帅又可爱，真的非常帅”</blockquote><p class="praise-sub">—— 亲友团夸夸实录 · 第 376 条</p>';
    html += '<div class="praise-meter-head"><span>帅气值</span><b id="praiseValue">0%</b></div>';
    html += '<div class="praise-meter" id="praiseMeter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-label="帅气值"><div id="praiseMeterFill" class="praise-meter-fill"></div><div class="praise-meter-hearts" aria-hidden="true"><i>♥</i><i>♥</i><i>♥</i><i>♥</i><i>♥</i></div></div>';
    html += '<div class="praise-actions"><button class="btn btn-primary praise-btn" type="button" data-praise-tap><span>夸一句</span><i aria-hidden="true">♥</i></button><span class="event-hint">连点按钮，或连按 <kbd>空格</kbd> / <kbd>回车</kbd></span></div>';
    html += '<div id="praiseFloat" class="praise-float" aria-hidden="true"></div><div id="praiseMessage" class="praise-message" role="status"></div><div id="praiseResult" class="praise-result"></div></div></div>';
    ui.eventCard.innerHTML = html;
    updatePraiseUI();
  }
  function updatePraiseUI() {
    const p = state.praise;
    if (!p) return;
    const pct = Math.min(100, Math.round(p.taps / p.total * 100));
    const value = ui.eventCard.querySelector('#praiseValue');
    if (value) value.textContent = pct + '%';
    const meter = ui.eventCard.querySelector('#praiseMeter');
    if (meter) meter.setAttribute('aria-valuenow', String(pct));
    const fill = ui.eventCard.querySelector('#praiseMeterFill');
    if (fill) fill.style.width = pct + '%';
    const hearts = ui.eventCard.querySelectorAll('.praise-meter-hearts i');
    for (let i = 0; i < hearts.length; i++) hearts[i].classList.toggle('is-on', p.taps > 0 && pct >= (i + 1) * 20);
    if (!p.locked) {
      const msg = ui.eventCard.querySelector('#praiseMessage');
      if (msg) {
        const left = p.total - p.taps;
        msg.className = 'praise-message';
        msg.textContent = left > 0 ? ('还差 ' + left + ' 句真心话，帅气值就满了。') : '帅气值正在溢出……';
      }
    }
  }
  function spawnPraiseFloat() {
    const wrap = ui.eventCard.querySelector('#praiseFloat');
    if (!wrap) return;
    const words = ['帅！', '又帅又可爱！', '真的太帅了！', '666', '门面担当！', '真心帅！'];
    const span = document.createElement('span');
    span.className = 'praise-float-word';
    span.textContent = words[Math.floor(Math.random() * words.length)];
    span.style.left = (8 + Math.random() * 66).toFixed(1) + '%';
    wrap.appendChild(span);
    setTimeout(function () { if (span.parentNode) span.parentNode.removeChild(span); }, 900);
  }
  function tapPraise() {
    const p = state.praise;
    if (!p || p.locked || state.eventType !== 'praise' || state.eventDone) return;
    p.taps = Math.min(p.total, p.taps + 1);
    sfx('click');
    spawnPraiseFloat();
    updatePraiseUI();
    if (p.taps >= p.total) endPraiseRound();
  }
  function endPraiseRound() {
    const p = state.praise;
    if (!p || p.locked) return;
    p.locked = true; p.completed = true;
    state.score += 100;
    activateBoost(9, '自信光环');
    sfx('good');
    updatePraiseUI();
    const meter = ui.eventCard.querySelector('#praiseMeter');
    if (meter) meter.classList.add('is-full');
    const msg = ui.eventCard.querySelector('#praiseMessage');
    if (msg) { msg.className = 'praise-message good'; msg.innerHTML = '<b>帅气值 100%！</b>亲友团全票通过：浩峻是幸福里公认的门面。'; }
    const actions = ui.eventCard.querySelector('.praise-actions');
    if (actions) actions.innerHTML = '<button class="btn btn-primary" type="button" data-event-primary><span>收下「自信光环」，继续找</span><i aria-hidden="true">→</i></button><span class="event-hint">自信光环：加速 9 秒 · 奖励 100 分</span>';
    updateHUD(true);
    const primary = ui.eventCard.querySelector('[data-event-primary]');
    if (primary) { try { primary.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }
  }
  function finishPraiseEvent() {
    const p = state.praise;
    if (state.eventType !== 'praise' || !p || !p.completed || state.eventDone) return;
    state.eventDone = true;
    state.eventsDone += 1;
    closeEventCore();
    flashQuote(pickQuoteFromKeys(['praise', 'kashiwagi'], ui.quoteTicker.textContent), '夸夸补给站', 3200);
    updateHUD(true);
    const m = state.currentTarget ? byId.get(state.currentTarget) : null;
    showToast(m ? ('带着自信继续找「' + m.relation + ' · ' + m.name + '」') : '带着自信继续找家人！', 'event', 1900);
  }

  /* ------------------------------------------------------------ 随机事件 5：金句签筒 */
  function renderQuoteEvent() {
    const keys = Object.keys(QB);
    const key = keys[Math.floor(Math.random() * keys.length)];
    state.quoteDraw = { key: key, drawn: false };
    let html = eventHeader('金句签筒');
    html += '<h2 id="eventTitle">金句签筒，摇一支！</h2>';
    html += '<p class="event-intro">签筒里装着浩峻的 ' + QUOTES.length + ' 句名言。摇出一支，抽中哪句就领哪句对应的奖励。</p>';
    html += '<div class="quote-lot-stage"><div class="quote-tube" aria-hidden="true"><i class="tube-stick ts1">浩</i><i class="tube-stick ts2">峻</i><i class="tube-stick ts3">金</i><i class="tube-stick ts4">句</i><div class="tube-body"><span>浩峻金句</span></div><div class="tube-shadow"></div></div>';
    html += '<div class="quote-lot-copy"><p class="lot-hint">心诚则灵：签筒摇晃以后，你会得到一句浩峻的「名言」和一份随机小奖励。</p><div id="quoteLotResult" class="quote-lot-result" hidden></div>';
    html += '<div class="event-actions quote-lot-actions"><button id="eventPrimary" class="btn btn-primary" type="button" data-quote-draw><span>摇一摇签筒</span><i aria-hidden="true">→</i></button><span class="event-hint">键盘 空格 / 回车 也可以抽签</span></div></div></div>';
    ui.eventCard.innerHTML = html;
  }
  function drawQuoteLot() {
    const d = state.quoteDraw;
    if (state.eventType !== 'quote' || !d || d.drawn || state.eventDone) return;
    d.drawn = true;
    const fortune = FORTUNES[d.key] || { title: '浩峻金句', reward: '+40 分', effect: 'score', amount: 40 };
    if (fortune.effect === 'score') state.score += fortune.amount;
    else if (fortune.effect === 'radar') state.radarLeft += fortune.amount;
    else if (fortune.effect === 'boost') activateBoost(fortune.seconds, fortune.boostName);
    const stage = ui.eventCard.querySelector('.quote-lot-stage');
    if (stage) stage.classList.add('is-drawn');
    const result = ui.eventCard.querySelector('#quoteLotResult');
    if (result) {
      result.hidden = false;
      result.innerHTML = '<span class="lot-title">' + escapeHTML(fortune.title) + '</span><blockquote class="quote-lot-quote">' + escapeHTML(QB[d.key]) + '</blockquote><p class="quote-lot-reward">' + escapeHTML(fortune.reward) + '</p>';
    }
    const actions = ui.eventCard.querySelector('.quote-lot-actions');
    if (actions) actions.innerHTML = '<button class="btn btn-primary" type="button" data-event-primary><span>收下这支签，继续找</span><i aria-hidden="true">→</i></button>';
    sfx('event');
    updateHUD(true);
    const primary = ui.eventCard.querySelector('[data-event-primary]');
    if (primary) { try { primary.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }
  }
  function finishQuoteEvent() {
    const d = state.quoteDraw;
    if (state.eventType !== 'quote' || !d || !d.drawn || state.eventDone) return;
    state.eventDone = true;
    state.eventsDone += 1;
    const key = d.key;
    const title = (FORTUNES[key] && FORTUNES[key].title) || '浩峻金句';
    closeEventCore();
    flashQuote(QB[key], title, 3500);
    updateHUD(true);
    const m = state.currentTarget ? byId.get(state.currentTarget) : null;
    showToast(m ? ('金句签已收下，继续找「' + m.relation + ' · ' + m.name + '」') : '金句签已收下，继续找家人！', 'event', 1900);
  }

  function closeEventCore() {
    cleanupDance();
    ui.eventModal.hidden = true;
    state.eventOpen = false; state.eventType = null; state.eventPending = false; state.dance = null; state.quizAnswered = false;
    state.quizCorrect = false; state.praise = null; state.quoteDraw = null;
    state.greetCooldown = 0.25;
    keys.clear(); resetJoystick();
    ui.interactPrompt.hidden = true; ui.touchInteract.disabled = true;
    updateMusicVolume();
    updateHUD(true);
  }

  /* ------------------------------------------------------------ 浩峻舞池 */
  function makeDanceSequence() {
    const seq = [];
    while (seq.length < 4) {
      const d = DANCE_DIRS[Math.floor(Math.random() * DANCE_DIRS.length)].key;
      if (seq.length && seq[seq.length - 1] === d) continue;
      seq.push(d);
      if (seq.length === 2 && seq[0] === d) seq.pop();
      if (seq.length === 3 && seq[1] === d) seq.pop();
    }
    return seq;
  }
  function renderDanceEvent() {
    const seq = makeDanceSequence();
    let html = eventHeader('浩峻舞池');
    html += '<h2 id="eventTitle">浩峻舞池，限时营业！</h2>';
    html += '<div class="dance-layout"><div class="dance-video-wrap"><video id="danceVideo" src="assets/haojun-dance.mp4" poster="assets/haojun-poster.jpg" muted playsinline loop preload="auto" aria-label="马浩峻跳舞视频"></video><span class="dance-video-badge">● 浩峻本人出镜</span></div>';
    html += '<div class="dance-copy"><span class="dance-contract">幸福里舞王争霸赛</span>';
    html += '<p class="event-intro">跟着视频节奏，在 <b>10 秒</b>内按出下面 4 个舞步。方向键或 WASD 都行，也可以直接点舞步按钮！</p>';
    html += '<div id="danceSequence" class="dance-sequence" aria-label="舞步顺序"></div>';
    html += '<div class="dance-timer-row"><span>剩余时间</span><div class="dance-timer-track"><div id="danceTimerFill" class="dance-timer-fill"></div></div><b id="danceTimerText">10.0s</b></div>';
    html += '<div class="dance-pad" role="group" aria-label="舞步按钮">';
    DANCE_DIRS.forEach(function (d) { html += '<button class="dance-key" type="button" data-dance-dir="' + d.key + '" aria-label="舞步：' + d.label + '">' + d.arrow + '<small>' + d.label + '</small></button>'; });
    html += '</div><div id="danceMessage" class="dance-message" role="status">准备！先按高亮的舞步，动作要快，姿势要帅。</div><div id="danceActions" class="dance-actions"></div></div></div>';
    ui.eventCard.innerHTML = html;
    state.dance = { seq: seq, index: 0, timeLeft: DANCE_DURATION, duration: DANCE_DURATION, locked: false, success: false, timerId: null, video: ui.eventCard.querySelector('#danceVideo'), finished: false, retriesLeft: 1, consolationGiven: false };
    renderDanceSequence();
    updateDanceTimer();
    const video = state.dance.video;
    if (video) {
      video.muted = !settings.sound;
      const p = video.play();
      if (p && p.catch) p.catch(function () {});
      video.addEventListener('error', function () {
        const msg = ui.eventCard.querySelector('#danceMessage');
        if (msg && state.eventOpen) msg.textContent = '视频暂时播不出来，不过舞步照样可以按——动作要快，姿势要帅！';
      });
    }
    state.dance.timerId = setInterval(tickDance, 100);
  }
  function renderDanceSequence(missDir) {
    const d = state.dance;
    const wrap = ui.eventCard.querySelector('#danceSequence');
    if (!d || !wrap) return;
    wrap.innerHTML = '';
    d.seq.forEach(function (dir, i) {
      const step = document.createElement('div');
      step.className = 'dance-step';
      if (i < d.index) step.classList.add('is-done');
      else if (i === d.index && !d.locked) step.classList.add('is-next');
      if (missDir && dir === missDir && i === d.index) step.classList.add('is-miss');
      step.textContent = DIR_ARROW[dir];
      step.setAttribute('aria-label', '第 ' + (i + 1) + ' 步：' + DIR_LABEL[dir] + (i < d.index ? '（已完成）' : ''));
      wrap.appendChild(step);
    });
  }
  function updateDanceTimer() {
    const d = state.dance;
    if (!d) return;
    const t = Math.max(0, d.timeLeft);
    const fill = ui.eventCard.querySelector('#danceTimerFill');
    const txt = ui.eventCard.querySelector('#danceTimerText');
    if (fill) { fill.style.width = (t / d.duration * 100).toFixed(1) + '%'; fill.classList.toggle('is-low', t <= 3.2); }
    if (txt) txt.textContent = t.toFixed(1) + 's';
  }
  function tickDance() {
    const d = state.dance;
    if (!d || d.locked || state.eventType !== 'dance') return;
    d.timeLeft -= 0.1;
    if (d.timeLeft <= 0) { d.timeLeft = 0; updateDanceTimer(); endDanceRound(false, '时间到！别慌，帅就完事了。'); return; }
    updateDanceTimer();
  }
  function danceInput(dir) {
    const d = state.dance;
    if (!d || d.locked || state.eventType !== 'dance' || state.eventDone) return;
    if (dir !== d.seq[d.index]) {
      d.timeLeft = Math.max(0.05, d.timeLeft - 0.5);
      sfx('wrong');
      renderDanceSequence(dir);
      const msg = ui.eventCard.querySelector('#danceMessage');
      if (msg) { msg.className = 'dance-message bad'; msg.innerHTML = '哎呀，不是这个方向！看清楚带黄框的舞步，再试一次（时间 -0.5 秒）。'; }
      updateDanceTimer();
      setTimeout(function () { if (state.dance === d && !d.locked) renderDanceSequence(); }, 380);
      return;
    }
    d.index += 1;
    sfx('click');
    if (d.index >= d.seq.length) { renderDanceSequence(); endDanceRound(true, ''); return; }
    renderDanceSequence();
    const msg = ui.eventCard.querySelector('#danceMessage');
    if (msg) { msg.className = 'dance-message'; msg.textContent = '漂亮！还剩 ' + (d.seq.length - d.index) + ' 个舞步，别停下来！'; }
  }
  function setDanceButtonsDisabled(disabled) {
    ui.eventCard.querySelectorAll('.dance-key').forEach(function (b) { b.disabled = disabled; });
  }
  function endDanceRound(success, failText) {
    const d = state.dance;
    if (!d || d.locked) return;
    d.locked = true; d.success = success;
    if (d.timerId) { clearInterval(d.timerId); d.timerId = null; }
    setDanceButtonsDisabled(true);
    renderDanceSequence();
    const msg = ui.eventCard.querySelector('#danceMessage');
    const actions = ui.eventCard.querySelector('#danceActions');
    if (success) {
      state.score += 150;
      activateBoost(10, '舞王光环');
      sfx('good');
      if (msg) { msg.className = 'dance-message good'; msg.innerHTML = '<b>一跳惊人！</b> 4 个舞步全对，舞王光环生效 10 秒，再奖励 150 分！'; }
      if (actions) actions.innerHTML = '<button id="eventPrimary" class="btn btn-primary" type="button" data-event-primary><span>收下舞王光环，继续找</span><i aria-hidden="true">→</i></button><span class="event-hint">视频还在放，可以多看两眼</span>';
      showToast('舞王光环生效 10 秒！移动速度提升啦。', 'event', 2200);
    } else {
      const firstFail = !d.consolationGiven;
      if (firstFail) { state.score += 30; d.consolationGiven = true; }
      if (msg) {
        msg.className = 'dance-message bad';
        msg.innerHTML = '<b>' + (failText || '时间到！') + '</b> ' + (firstFail ? '勇敢开跳就很帅，送你 30 分安慰奖。' : '重在参与，这次不加分，但姿势依然很帅！');
      }
      if (actions) {
        actions.innerHTML = (d.retriesLeft > 0 ? '<button class="btn btn-ghost btn-small" type="button" data-dance-retry><span>再来一遍</span><i aria-hidden="true">↻</i></button>' : '') +
          '<button id="eventPrimary" class="btn btn-primary" type="button" data-event-primary><span>' + (firstFail ? '收下安慰奖，继续找' : '继续找家人') + '</span><i aria-hidden="true">→</i></button>';
      }
    }
    updateHUD(true);
    const primary = ui.eventCard.querySelector('[data-event-primary]');
    if (primary) { try { primary.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }
  }
  function retryDance() {
    const d = state.dance;
    if (!d || state.eventType !== 'dance' || state.eventDone) return;
    if (d.retriesLeft <= 0) return;
    d.retriesLeft -= 1;
    d.index = 0; d.timeLeft = DANCE_DURATION; d.locked = false; d.success = false;
    setDanceButtonsDisabled(false);
    renderDanceSequence(); updateDanceTimer();
    const msg = ui.eventCard.querySelector('#danceMessage');
    const actions = ui.eventCard.querySelector('#danceActions');
    if (msg) { msg.className = 'dance-message'; msg.textContent = '再来一遍！先按高亮的舞步，这次一定行。'; }
    if (actions) actions.innerHTML = '';
    if (d.video) { const p = d.video.play(); if (p && p.catch) p.catch(function () {}); }
    if (d.timerId) clearInterval(d.timerId);
    d.timerId = setInterval(tickDance, 100);
    const first = ui.eventCard.querySelector('.dance-key');
    if (first) { try { first.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ } }
  }
  function finishDanceEvent() {
    const d = state.dance;
    if (!d || !d.locked || state.eventDone) return;
    state.eventDone = true;
    state.eventsDone += 1;
    closeEventCore();
    flashQuote(QB.praise, d.success ? '舞王打卡' : '勇敢开跳', 3000);
    const m = state.currentTarget ? byId.get(state.currentTarget) : null;
    showToast(m ? ('舞池打卡成功！继续找「' + m.relation + ' · ' + m.name + '」') : '舞池打卡成功！继续找家人！', 'event', 1900);
  }
  function cleanupDance() {
    const d = state.dance;
    if (d) {
      if (d.timerId) { clearInterval(d.timerId); d.timerId = null; }
      if (d.video) { try { d.video.pause(); d.video.removeAttribute('src'); d.video.load(); } catch (err) { /* 忽略 */ } }
      d.locked = true;
    }
    const leftover = ui && ui.eventCard ? ui.eventCard.querySelector('#danceVideo') : null;
    if (leftover) { try { leftover.pause(); } catch (err) { /* 忽略 */ } }
  }

  /* ------------------------------------------------------------ 结算 */
  function pickResultQuote(success, letter) {
    if (!success) return pickQuoteAvoiding(ui.quoteTicker.textContent);
    if (letter === 'S') return pickQuoteFromKeys(['gaokao', 'praise', 'kashiwagi'], ui.quoteTicker.textContent);
    return pickQuoteAvoiding(ui.quoteTicker.textContent);
  }
  function finishRun(success) {
    state.finishPending = false; state.eventPending = false; state.paused = false;
    cleanupDance();
    clearTimeout(quoteFlashTimer);
    ui.quoteBar.classList.remove('is-flash'); ui.quoteLabel.textContent = '浩峻语录';
    state.mode = 'result'; state.eventOpen = false; state.eventType = null;
    keys.clear(); resetJoystick();
    ui.interactPrompt.hidden = true; ui.boostBadge.hidden = true; ui.touchInteract.disabled = true;
    ui.pauseModal.hidden = true; ui.helpModal.hidden = true; ui.eventModal.hidden = true; ui.previewModal.hidden = true; ui.leaderboardModal.hidden = true;
    ui.collectionModal.hidden = true; ui.rewardModal.hidden = true; ui.friendChatModal.hidden = true;
    state.rewardOpen = false; state.reward = null;
    state.friendChatOpen = false; state.friendChatId = null;
    // 正计时玩法：比标准时间 PAR_TIME 更快完成，就多拿时间奖励
    const usedSeconds = Math.max(0, Math.round(state.elapsed));
    if (success) {
      state.completionBonus = 300 + Math.max(0, PAR_TIME - usedSeconds) * 4;
      state.score += state.completionBonus;
    } else {
      state.completionBonus = 0;
    }
    const finalScore = Math.max(0, Math.round(state.score));
    let letter, title, line, kicker;
    if (success) {
      if (state.wrong <= 2 && usedSeconds <= S_RANK_TIME) { letter = 'S'; title = '全家福首席寻亲官'; line = '13 位家人加梅西哥、陈俊甫、m-号机，16 位亲友整整齐齐，今晚必须加鸡腿！'; }
      else { letter = 'A'; title = '幸福里人形导航'; line = '一个都没落下，这张全家福必须站 C 位！'; }
      kicker = '全家福出炉！';
    } else {
      letter = 'B'; title = '全家福见习寻亲官'; line = '还差 ' + (FAMILY.length - state.foundCount) + ' 位亲友，喝口水再战一局！'; kicker = '差一点点就团圆';
    }
    const lb = recordLeaderboardRun(state.playerName, { score: finalScore, time: usedSeconds, found: state.foundCount, success: success, events: state.eventsDone, wrong: state.wrong });
    const isNewBest = lb.improved;
    const resultQuote = pickResultQuote(success, letter);
    state.result = { success: success, score: finalScore, completionBonus: state.completionBonus, letter: letter, title: title, time: usedSeconds, found: state.foundCount, events: state.eventsDone, wrong: state.wrong, isNewBest: isNewBest, quote: resultQuote, playerName: state.playerName, rank: lb.rank, bestScore: lb.best.score, charts: state.chartsThisRun, chartDrops: state.chartDrops.slice() };

    ui.resultKicker.textContent = kicker;
    ui.resultStamp.textContent = state.foundCount + ' / ' + FAMILY.length;
    ui.rankLetter.textContent = letter;
    ui.rankLetter.className = 'rank-letter' + (letter === 'A' ? ' rank-a' : letter === 'B' ? ' rank-b' : '');
    ui.rankTitle.textContent = title;
    ui.rankLine.textContent = line;
    ui.finalScore.textContent = String(finalScore);
    ui.bestLabel.textContent = state.playerName + ' 的最佳';
    const bestPrefix = isNewBest ? (lb.previous ? '新纪录！' : '首次上榜！') : '个人最佳 ';
    ui.bestLine.textContent = bestPrefix + lb.best.score + ' 分 · 第 ' + lb.rank + ' 名';
    ui.resultTime.textContent = formatDuration(usedSeconds);
    ui.resultFound.textContent = state.foundCount + ' / ' + FAMILY.length;
    ui.resultEvents.textContent = state.eventsDone + ' / ' + EVENTS_PER_RUN;
    ui.resultWrong.textContent = String(state.wrong);
    ui.resultQuote.textContent = resultQuote;
    ui.photoTitle.textContent = success ? '浩峻全家福' : '下次一定全家福';
    ui.photoCaption.textContent = success ? '13 位家人和梅西哥、陈俊甫、m-号机，16 位亲友已全部就位，点下面按钮保存 3D 合影。' : '还有亲友没找到，先保存这张“下次一定”纪念照吧。';
    ui.savePhotoBtn.textContent = success ? '保存 3D 全家福 PNG' : '保存这张“下次一定”纪念照 PNG';

    world.clearTarget(); world.setReveal([]); world.placeAvatarForPhoto();
    world.setMode('result');
    world.setAvatarBoost(false);
    world.setView('result', true);
    if (success) {
      world.spawnConfetti(0, 2.6, 0.2, 150, ['#ff6f84', '#ffd15a', '#6ed2b9', '#8b8df1', '#fff6e7', '#ff9a5b']);
      setTimeout(function () { if (state.mode === 'result' && state.result && state.result.success) world.spawnConfetti(0, 3.0, 0.2, 90, ['#ff6f84', '#ffd15a', '#6ed2b9', '#8b8df1', '#fff6e7', '#ff9a5b']); }, 750);
    }
    ui.hud.classList.add('is-hidden'); ui.menuScreen.classList.add('is-hidden'); ui.resultScreen.classList.remove('is-hidden');
    setAppMode('result');
    ui.resultScreen.scrollTop = 0;
    updateSettingsUI(); updateMusicVolume(); updateNameHint();
    sfx(success ? 'win' : 'wrong');
    const again = ui.againBtn; try { again.focus({ preventScroll: true }); } catch (err) { /* 忽略 */ }
  }
  function savePhoto() {
    if (state.mode !== 'result') return;
    try {
      const dataUrl = world.exportPhoto();
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = '找浩峻_幸福里全家福.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('全家福已生成！请到浏览器的下载列表查收 PNG。', 'success', 3200);
    } catch (err) {
      showToast('导出照片失败了：' + (err && err.message ? err.message : '未知错误'), 'error', 3200);
    }
  }

  /* ------------------------------------------------------------ 每帧主循环 */
  function gameLoop(dt, t) {
    if (state.mode !== 'playing') return;
    const canRun = !state.paused && !state.eventOpen && !state.eventPending && !state.finishPending && !state.rewardOpen && !state.friendChatOpen;
    if (canRun) {
      state.elapsed += dt;
      if (state.greetCooldown > 0) state.greetCooldown = Math.max(0, state.greetCooldown - dt);
      if (state.boostRemaining > 0) {
        state.boostRemaining = Math.max(0, state.boostRemaining - dt);
        if (state.boostRemaining === 0) showToast('加速时间结束，继续稳稳地找！', '', 1500);
      }
      if (state.radarRemaining > 0) {
        state.radarRemaining = Math.max(0, state.radarRemaining - dt);
        if (state.radarRemaining === 0) {
          world.setReveal([]);
          showToast('雷达扫描结束，继续加油！', '', 1600);
          updateHUD(true);
        }
      }
      if (state.finishPending) {
        world.moveAvatar(world.getAvatarPosition().x, world.getAvatarPosition().z, 0, 0, false);
        updateInteractPrompt();
      } else {
        updateMovement(dt);
        updateInteractPrompt();
        state.quoteTimer += dt;
        if (state.quoteTimer >= 4.7 && !ui.quoteBar.classList.contains('is-flash')) { state.quoteTimer = 0; cycleQuote(false); }
      }
      updateTimer(false);
      updateBoostHUD(false);
    } else {
      const p = world.getAvatarPosition();
      world.moveAvatar(p.x, p.z, 0, 0, false);
      if (ui.interactPrompt.hidden === false) ui.interactPrompt.hidden = true;
      if (state.eventOpen || state.paused || state.finishPending || state.rewardOpen || state.friendChatOpen) ui.touchInteract.disabled = true;
    }
    world.setAvatarBoost(state.boostRemaining > 0 && !state.finishPending && state.mode === 'playing');
    if (state.finishPending && !state.rewardOpen && !state.friendChatOpen) {
      state.finishDelay -= dt;
      if (state.finishDelay <= 0) { const ok = state.finishSuccess; finishRun(ok); return; }
    } else if (state.eventPending && !state.rewardOpen && !state.friendChatOpen) {
      state.eventDelay -= dt;
      if (state.eventDelay <= 0) { state.eventPending = false; openNextEvent(); }
    }
    if (state.mode === 'playing' && ui.minimap) world.drawMinimap(ui.minimap, state.radarRemaining > 0);
  }
  function updateMovement(dt) {
    const basis = world.getMoveBasis();
    let ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + joy.x;
    let iy = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + joy.y;
    const len = Math.hypot(ix, iy);
    if (len > 1) { ix /= len; iy /= len; }
    const speed = AVATAR_SPEED * (state.boostRemaining > 0 ? BOOST_MULT : 1);
    const p = world.getAvatarPosition();
    if (len > 0.1) {
      const fwd = -iy;
      const dx = (basis.rx * ix + basis.fx * fwd) * speed * dt;
      const dz = (basis.rz * ix + basis.fz * fwd) * speed * dt;
      const res = world.resolvePosition(p.x + dx, p.z + dz);
      const movedX = res.x - p.x, movedZ = res.z - p.z;
      const moved = Math.hypot(movedX, movedZ);
      if (moved > 0.0001) world.moveAvatar(res.x, res.z, movedX / moved, movedZ / moved, true);
      else world.moveAvatar(p.x, p.z, 0, 0, false);
    } else {
      world.moveAvatar(p.x, p.z, 0, 0, false);
    }
  }

  /* ------------------------------------------------------------ 键盘 / 触屏 / 指针 */
  function onEventKey(e) {
    const code = e.code;
    if (state.eventType === 'praise') {
      if (code === 'Space' || code === 'Enter') {
        e.preventDefault();
        if (e.repeat) return;
        const p = state.praise;
        if (p && !p.locked) { tapPraise(); return; }
        const primary = ui.eventCard.querySelector('[data-event-primary]');
        if (primary && !primary.disabled) primary.click();
      }
      return;
    }
    if (state.eventType === 'quote' && state.quoteDraw && !state.quoteDraw.drawn) {
      if (code === 'Space' || code === 'Enter') { e.preventDefault(); if (!e.repeat) drawQuoteLot(); }
      return;
    }
    if (state.eventType === 'dance') {
      const dir = KEY_TO_DIR[code];
      if (dir) { e.preventDefault(); if (!e.repeat) danceInput(dir); return; }
      if (code === 'Space' || code === 'Enter') {
        const target = e.target;
        // 让键盘用户可以用 Tab + Enter/Space 正常激活自己的按钮
        if (document.activeElement && document.activeElement.tagName === 'BUTTON' && ui.eventCard.contains(document.activeElement)) return;
        const primary = ui.eventCard.querySelector('[data-event-primary]');
        if (primary && !primary.disabled) { e.preventDefault(); if (!e.repeat) primary.click(); }
      }
      return;
    }
    if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Numpad1' || code === 'Numpad2' || code === 'Numpad3') {
      if (state.eventType !== 'quiz' || state.quizAnswered) return;
      const idx = Number(code.slice(-1)) - 1;
      const opt = ui.eventCard.querySelector('.quiz-option[data-quiz-index="' + idx + '"]');
      if (opt) { e.preventDefault(); opt.click(); }
      return;
    }
    if (code === 'Enter' || code === 'Space') {
      const ae = document.activeElement;
      if (ae && ae.tagName === 'BUTTON' && ui.eventCard.contains(ae)) return; // 原生按钮激活
      const primary = ui.eventCard.querySelector('[data-event-primary]');
      if (primary && !primary.disabled) { e.preventDefault(); if (!e.repeat) primary.click(); }
      else if (code === 'Space') e.preventDefault();
      return;
    }
    if (code === 'KeyR' && state.eventType === 'dance' && state.dance && state.dance.locked && !state.dance.success && !state.eventDone) {
      e.preventDefault(); if (!e.repeat) retryDance();
    }
  }
  function onKeyDown(e) {
    const code = e.code;
    const ae = e.target;
    const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
    if (typing) return;
    if (!ui.previewModal.hidden) { if (code === 'Escape') { e.preventDefault(); closePreview(); } return; }
    if (!ui.helpModal.hidden) { if (code === 'Escape') { e.preventDefault(); closeHelp(); } return; }
    if (!ui.leaderboardModal.hidden) { if (code === 'Escape') { e.preventDefault(); closeLeaderboard(); } return; }
    if (!ui.collectionModal.hidden) { if (code === 'Escape' || code === 'Enter' || code === 'Space') { e.preventDefault(); closeCollection(); } return; }
    if (state.mode === 'playing' && state.friendChatOpen) {
      if (code === 'Enter' || code === 'Space' || code === 'Escape') { e.preventDefault(); if (!e.repeat) closeFriendChat(); }
      else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'KeyQ'].indexOf(code) >= 0) e.preventDefault();
      return;
    }
    if (state.mode === 'playing' && state.rewardOpen) {
      if (code === 'Enter' || code === 'Space') { e.preventDefault(); if (!e.repeat) claimReward(); }
      else if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'KeyQ'].indexOf(code) >= 0) e.preventDefault();
      return;
    }
    if (state.mode === 'playing') {
      if (state.eventOpen) { onEventKey(e); return; }
      if (!ui.pauseModal.hidden) {
        if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); resumeGame(); }
        return;
      }
      if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); pauseGame(); return; }
      if (state.paused) return;
      if (code === 'KeyH') { e.preventDefault(); if (!e.repeat) openHelp(false); return; }
      if (state.eventPending || state.finishPending) { if (['Space', 'KeyE', 'KeyQ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(code) >= 0) e.preventDefault(); return; }
      // 方向键 / WASD / 空格 / EQ：先阻止页面默认动作
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyE', 'KeyQ'].indexOf(code) >= 0) {
        if (ae && ae.tagName === 'BUTTON' && code === 'Space') { /* 游戏里空格固定为打招呼 */ }
        e.preventDefault();
      }
      keys.add(code);
      if (e.repeat) return;
      if (code === 'Space' || code === 'KeyE') { tryInteract(); }
      else if (code === 'KeyQ') { useRadar(false); }
      return;
    }
    if (state.mode === 'menu') {
      if (code === 'Escape' && !ui.helpModal.hidden) { e.preventDefault(); closeHelp(); }
      return;
    }
    if (state.mode === 'result') {
      if (code === 'Escape' && !ui.helpModal.hidden) { e.preventDefault(); closeHelp(); }
      else if (code === 'Escape') { e.preventDefault(); goMenu(); }
    }
  }
  function onKeyUp(e) { keys.delete(e.code); }
  function resetJoystick() {
    joy.x = 0; joy.y = 0; joy.active = false; joy.pointerId = null;
    if (ui.joyKnob) ui.joyKnob.style.transform = 'translate(0px, 0px)';
  }
  function bindJoystick() {
    const j = ui.joystick;
    function updateUI(dx, dy) { ui.joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)'; }
    function onDown(e) {
      if (!canActNow()) return;
      e.preventDefault();
      joy.active = true; joy.pointerId = e.pointerId;
      try { j.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      onMove(e);
    }
    function onMove(e) {
      if (!joy.active || e.pointerId !== joy.pointerId) return;
      e.preventDefault();
      const r = j.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const max = r.width * 0.34; joy.max = max;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      joy.x = dx / max; joy.y = dy / max;
      if (Math.hypot(joy.x, joy.y) < 0.16) { joy.x = 0; joy.y = 0; }
      updateUI(dx, dy);
    }
    function onUp(e) {
      if (joy.pointerId !== null && e.pointerId !== joy.pointerId) return;
      resetJoystick();
    }
    j.addEventListener('pointerdown', onDown);
    j.addEventListener('pointermove', onMove);
    j.addEventListener('pointerup', onUp);
    j.addEventListener('pointercancel', onUp);
    j.addEventListener('lostpointercapture', onUp);
  }
  function bindCanvasTap() {
    const c = ui.gameCanvas;
    c.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      tapStart = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    c.addEventListener('pointerup', function (e) {
      if (!canActNow() || state.greetCooldown > 0) return;
      const moved = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
      if (moved > 12 || performance.now() - tapStart.t > 650) return;
      const id = world.pickMemberAt(e.clientX, e.clientY);
      if (!id) return;
      if (id === 'haojun') { showToast('这就是又帅又可爱的浩峻本人！', '', 1600); return; }
      const m = world.membersById.get(id);
      if (!m || m.state !== 'station') return;
      const p = world.getAvatarPosition();
      const d = Math.hypot(p.x - m.root.position.x, p.z - m.root.position.z);
      if (d <= GREET_RADIUS + 0.22) greetMember(id);
      else showToast('再走近一点，和' + m.data.relation + ' ' + m.data.name + '打个招呼吧。', '', 1700);
    });
  }

  /* ------------------------------------------------------------ 绑定界面事件 */
  function bindUI() {
    ui.startForm.addEventListener('submit', function (e) {
      e.preventDefault();
      ensureAudio();
      const raw = ui.playerName.value;
      const err = getNameError(raw);
      if (err) {
        ui.nameError.textContent = err; ui.nameError.hidden = false;
        ui.playerName.classList.add('is-invalid');
        sfx('wrong');
        ui.playerName.focus({ preventScroll: true });
        return;
      }
      ui.nameError.hidden = true; ui.nameError.textContent = '';
      ui.playerName.classList.remove('is-invalid');
      state.playerName = normalizeName(raw);
      saveJSON(STORE_LAST_PLAYER, state.playerName);
      sfx('click');
      startRun();
    });
    ui.playerName.addEventListener('input', function () {
      ui.nameError.hidden = true; ui.nameError.textContent = '';
      ui.playerName.classList.remove('is-invalid');
      updateNameHint();
    });
    ui.leaderboardBtn.addEventListener('click', function () { sfx('click'); openLeaderboard(normalizeName(ui.playerName.value)); });
    ui.resultLeaderboardBtn.addEventListener('click', function () { sfx('click'); openLeaderboard(state.playerName); });
    ui.leaderboardModal.addEventListener('click', function (e) {
      if (e.target === ui.leaderboardModal || (e.target.closest && e.target.closest('[data-close="leaderboard"]'))) closeLeaderboard();
    });
    ui.leaderboardClearBtn.addEventListener('click', clearLeaderboard);
    ui.collectionBtn.addEventListener('click', function () { sfx('click'); openCollection(normalizeName(ui.playerName.value) || state.lastPlayer || ''); });
    ui.resultCollectionBtn.addEventListener('click', function () { sfx('click'); openCollection(state.playerName); });
    ui.collectionModal.addEventListener('click', function (e) {
      if (e.target === ui.collectionModal || (e.target.closest && e.target.closest('[data-close="collection"]'))) closeCollection();
    });
    ui.menuHelpBtn.addEventListener('click', function () { sfx('click'); openHelp(false); });
    ui.dancePreviewBtn.addEventListener('click', function () { sfx('click'); openPreview(); });
    ui.previewClose.addEventListener('click', closePreview);
    ui.previewModal.addEventListener('click', function (e) { if (e.target === ui.previewModal) closePreview(); });
    ui.musicToggleMenu.addEventListener('click', toggleMusic);
    ui.soundToggleMenu.addEventListener('click', toggleSound);
    ui.musicToggleHud.addEventListener('click', toggleMusic);
    ui.soundToggleHud.addEventListener('click', toggleSound);
    ui.helpModal.addEventListener('click', function (e) {
      if (e.target === ui.helpModal || (e.target.closest && e.target.closest('[data-close="help"]'))) closeHelp();
    });
    ui.pauseBtn.addEventListener('click', pauseGame);
    ui.resumeBtn.addEventListener('click', resumeGame);
    ui.restartBtn.addEventListener('click', function () { ensureAudio(); sfx('click'); startRun(); });
    ui.pauseHelpBtn.addEventListener('click', function () { sfx('click'); openHelp(true); });
    ui.quitBtn.addEventListener('click', goMenu);
    ui.helpHudBtn.addEventListener('click', function () { sfx('click'); openHelp(false); });
    ui.radarBtn.addEventListener('click', function () { useRadar(false); });
    ui.touchRadar.addEventListener('click', function () { useRadar(false); });
    ui.touchInteract.addEventListener('click', function () { ensureAudio(); tryInteract(); });
    ui.againBtn.addEventListener('click', function () { ensureAudio(); sfx('click'); startRun(); });
    ui.homeBtn.addEventListener('click', goMenu);
    ui.resultQuotesBtn.addEventListener('click', function () { sfx('click'); openHelp(false); });
    ui.savePhotoBtn.addEventListener('click', savePhoto);
    ui.eventCard.addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn || btn.disabled || !state.eventOpen) return;
      if (btn.dataset.quiz !== undefined) { answerQuiz(btn.dataset.quiz); return; }
      if (btn.dataset.danceDir !== undefined) { danceInput(btn.dataset.danceDir); return; }
      if (btn.dataset.danceRetry !== undefined) { retryDance(); return; }
      if (btn.dataset.praiseTap !== undefined) { tapPraise(); return; }
      if (btn.dataset.quoteDraw !== undefined) { drawQuoteLot(); return; }
      if (btn.dataset.eventPrimary !== undefined) {
        if (state.eventType === 'quiz') finishSimpleEvent();
        else if (state.eventType === 'cheer') claimCheer();
        else if (state.eventType === 'dance') finishDanceEvent();
        else if (state.eventType === 'praise') finishPraiseEvent();
        else if (state.eventType === 'quote') finishQuoteEvent();
      }
    });
    ui.rewardCard.addEventListener('click', function (e) {
      const btn = e.target.closest ? e.target.closest('[data-reward-claim]') : null;
      if (btn && state.rewardOpen) claimReward();
    });
    ui.friendChatBtn.addEventListener('click', function (e) { e.preventDefault(); sfx('click'); closeFriendChat(); });
    ui.friendChatModal.addEventListener('click', function (e) { if (e.target === ui.friendChatModal) closeFriendChat(); });
    // 点一下弹窗里的按钮后让按钮失焦，避免空格触发意料之外的按钮
    ui.pauseModal.addEventListener('click', function (e) {
      const b = e.target.closest ? e.target.closest('button') : null;
      if (b && b !== ui.pauseHelpBtn && b !== ui.quitBtn) { setTimeout(function () { if (b.isConnected) b.blur(); }, 0); }
    });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () { keys.clear(); resetJoystick(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        keys.clear(); resetJoystick();
        if (state.mode === 'playing' && !state.paused && !state.eventOpen && !state.eventPending && !state.finishPending && !state.rewardOpen && !state.friendChatOpen) pauseGame();
        if (!ui.previewModal.hidden) ui.previewVideo.pause();
      }
    });
    ui.previewVideo.addEventListener('error', function () { ui.previewFallback.hidden = false; });
    ui.previewVideo.addEventListener('playing', function () { ui.previewFallback.hidden = true; });
    ui.bgm.addEventListener('error', function () {
      audioError = true;
      updateSettingsUI();
      showToast('背景音乐没有加载成功，其它玩法不受影响。', 'error', 3000);
    });
    bindJoystick();
    bindCanvasTap();
  }

  /* ------------------------------------------------------------ 初始化 */
  function init() {
    ui = {};
    UI_IDS.forEach(function (id) { ui[id] = $id(id); });
    buildHelpContent();
    loadSettings();
    ui.playerName.value = loadJSON(STORE_LAST_PLAYER, '');
    if (typeof ui.playerName.value !== 'string') ui.playerName.value = '';
    updateNameHint();
    updateSettingsUI();
    ui.previewVideo.muted = !settings.sound;
    ui.previewFallback.hidden = true;
    try {
      if (!window.THREE) throw new Error('three.min.js 没有加载');
      world = new window.HaojunWorld(ui.gameCanvas);
    } catch (err) {
      showFatal(err);
      return;
    }
    world.onFrame = gameLoop;
    bindUI();
    // 初始画面
    state.mode = 'menu';
    setAppMode('menu');
    ui.hud.classList.add('is-hidden'); ui.resultScreen.classList.add('is-hidden'); ui.menuScreen.classList.remove('is-hidden');
    applyQuote(QUOTES[0], true);
    updateMusicVolume();
    window.__haojunDebug = createDebug();
  }
  function showFatal(err) {
    const box = $id('fatalError'), detail = $id('fatalDetail');
    if (box) box.hidden = false;
    if (detail) detail.textContent = '请用新版 Edge 或 Chrome 打开 index.html，并确认 three.min.js 与 js 文件夹和它在同一个目录。' + (err && err.message ? '（' + err.message + '）' : '');
    const menu = $id('menuScreen'), hud = $id('hud');
    if (menu) menu.classList.add('is-hidden');
    if (hud) hud.classList.add('is-hidden');
  }

  /* ------------------------------------------------------------ 测试用调试接口（不影响正常游玩） */
  function createDebug() {
    return {
      getState: function () {
        const p = world.getAvatarPosition();
        return {
          mode: state.mode, paused: state.paused, eventOpen: state.eventOpen, eventPending: state.eventPending,
          rewardOpen: state.rewardOpen, reward: state.reward ? Object.assign({}, state.reward) : null,
          chartsThisRun: state.chartsThisRun, chartDrops: state.chartDrops.slice(),
          eventType: state.eventType, eventDone: state.eventDone, finishPending: state.finishPending,
          finishSuccess: state.finishSuccess, elapsed: state.elapsed, score: state.score, combo: state.combo, greetCooldown: state.greetCooldown,
          wrong: state.wrong, foundCount: state.foundCount, targetId: state.currentTarget,
          targetOrder: state.targetOrder.slice(), targetIndex: state.targetIndex, eventsQueue: state.eventsQueue.slice(),
          eventsDone: state.eventsDone, radarLeft: state.radarLeft, radarRemaining: state.radarRemaining,
          boostRemaining: state.boostRemaining, boostName: state.boostName, nearestId: state.nearestId,
          quizAnswered: state.quizAnswered, quizCorrect: state.quizCorrect, playerName: state.playerName,
          praise: state.praise ? { taps: state.praise.taps, total: state.praise.total, locked: state.praise.locked, completed: state.praise.completed } : null,
          quoteDraw: state.quoteDraw ? { key: state.quoteDraw.key, drawn: state.quoteDraw.drawn } : null,
          dance: state.dance ? { seq: state.dance.seq.slice(), index: state.dance.index, timeLeft: state.dance.timeLeft, locked: state.dance.locked, success: state.dance.success } : null,
          result: state.result ? Object.assign({}, state.result) : null,
          leaderboard: loadLeaderboard(), lastPlayer: loadJSON(STORE_LAST_PLAYER, ''),
          members: world.members.map(function (m) { return { id: m.id, state: m.state, x: +m.root.position.x.toFixed(2), z: +m.root.position.z.toFixed(2), visible: m.label.sprite.visible, beacon: m.beacon.visible, ring: m.ringGroup.visible, marker: m.marker.visible }; }),
          avatar: { x: +p.x.toFixed(2), z: +p.z.toFixed(2), yaw: world.avatar.root.rotation.y },
          bgm: { paused: ui.bgm.paused, time: ui.bgm.currentTime, volume: ui.bgm.volume, readyState: ui.bgm.readyState, error: audioError },
          eventModalHidden: ui.eventModal.hidden, pauseModalHidden: ui.pauseModal.hidden, helpModalHidden: ui.helpModal.hidden,
          previewModalHidden: ui.previewModal.hidden, hudHidden: ui.hud.classList.contains('is-hidden'), resultHidden: ui.resultScreen.classList.contains('is-hidden'),
          leaderboardModalHidden: ui.leaderboardModal.hidden, nameErrorHidden: ui.nameError.hidden, nameErrorText: ui.nameError.textContent,
          collectionModalHidden: ui.collectionModal.hidden, rewardModalHidden: ui.rewardModal.hidden,
          collectionWhoText: ui.collectionWho.textContent, collectionSummaryText: ui.collectionSummary.textContent.replace(/\s+/g, ' ').trim(),
          collectionBodyText: ui.collectionBody.textContent.replace(/\s+/g, ' ').trim(),
          rewardCardText: ui.rewardCard.textContent.replace(/\s+/g, ' ').trim(),
          rewardTitleText: ui.rewardCard.querySelector('#rewardTitle') ? ui.rewardCard.querySelector('#rewardTitle').textContent : '',
          friendChatOpen: state.friendChatOpen, friendChatId: state.friendChatId,
          friendChatModalHidden: ui.friendChatModal.hidden, friendChatTitleText: ui.friendChatTitle.textContent, friendChatIntroText: ui.friendChatIntro.textContent,
          friendChatQuotesText: ui.friendChatQuotes.textContent.replace(/\s+/g, ' ').trim(),
          friendChatNoteText: ui.friendChatNote.textContent,
          friendChatBtnText: ui.friendChatBtn.textContent.replace(/\s+/g, ' ').trim(),
          collectionBtnText: ui.collectionBtn.textContent.trim(), resultCollectionBtnText: ui.resultCollectionBtn.textContent.trim(),
          ownedCharts: ownedChartIds(activePlayerName()),
          chartCollection: chartRecordFor(activePlayerName()),
          chartPool: CHARTS.map(function (c) { return { id: c.id, title: c.title, rare: !!c.rare, weight: c.weight }; }),
          chartDropRate: CHART_DROP_RATE,
          forcedDrop: state.forcedDrop, forcedChartId: state.forcedChartId,
          nameHintText: ui.nameHint.textContent, timerText: ui.timerText.textContent, timerLabel: ui.timerCard.textContent.replace(/\s+/g, ' ').trim(),
          quoteBarFlash: ui.quoteBar.classList.contains('is-flash'), quoteTickerText: ui.quoteTicker.textContent, quoteLabelText: ui.quoteLabel.textContent,
          quoteBarText: ui.quoteBar.textContent.replace(/\s+/g, ' ').trim(), bestLabel: ui.bestLabel.textContent, bestLine: ui.bestLine.textContent,
          resultEventsText: ui.resultEvents.textContent, resultQuoteText: ui.resultQuote.textContent,
          settingMusic: settings.music, settingSound: settings.sound, canvasSize: { w: ui.gameCanvas.width, h: ui.gameCanvas.height },
          lowFx: world.lowFx, qualityReduced: world.qualityReduced, pixelRatio: world.renderer.getPixelRatio()
        };
      },
      teleport: function (id) {
        const m = world.membersById.get(id);
        if (!m) throw new Error('unknown member: ' + id);
        const p = world.resolvePosition(m.root.position.x, m.root.position.z + 1.6);
        world.moveAvatar(p.x, p.z, 0, 0, false);
        updateInteractPrompt();
        return { id: id, x: p.x, z: p.z, nearest: state.nearestId };
      },
      teleportToTarget: function () { return this.teleport(state.currentTarget); },
      teleportToMember: function (id) { return this.teleport(id); },
      setElapsed: function (seconds) { state.elapsed = seconds; updateTimer(true); return state.elapsed; },
      setRadarLeft: function (n) { state.radarLeft = n; updateHUD(true); return state.radarLeft; },
      skipDelay: function () { if (state.eventPending) state.eventDelay = 0.01; if (state.finishPending) state.finishDelay = 0.01; },
      setGreetCooldown: function (seconds) { state.greetCooldown = Math.max(0, Number(seconds) || 0); return state.greetCooldown; },
      interact: tryInteract,
      radar: function () { useRadar(false); },
      startRun: startRun,
      goMenu: goMenu,
      setLowFx: function (v) { world.setLowFx(!!v); return world.lowFx; },
      setNextChartDrop: function (forced, chartId) {
        state.forcedDrop = forced === null || forced === undefined ? null : !!forced;
        state.forcedChartId = chartId || null;
        return { forcedDrop: state.forcedDrop, forcedChartId: state.forcedChartId };
      },
      setEventQueue: function (types) {
        state.eventsQueue = Array.isArray(types) ? types.slice() : [];
        return state.eventsQueue.slice();
      },
      claimReward: claimReward,
      closeFriendChat: closeFriendChat,
      openCollection: openCollection,
      closeCollection: closeCollection,
      simulateChartRolls: function (count) {
        const n = Math.max(1, Math.min(200000, count || 10000));
        const hits = {};
        CHARTS.forEach(function (c) { hits[c.id] = 0; });
        for (let i = 0; i < n; i++) { const c = rollChart(Math.random()); if (c) hits[c.id] += 1; }
        return { n: n, hits: hits };
      },
      world: world
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
