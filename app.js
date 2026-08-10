const builtinPacks = [
  {
    id: 'built-in-truth', name: '内置真心话', source: 'builtin', enabled: true,
    items: DEEP_TALK_PROMPTS.map((text, index) => ({ id: `truth-${index}`, type: 'truth', text }))
  },
  {
    id: 'built-in-cards', name: '内置行动卡', source: 'builtin', enabled: true,
    items: [
      [1, '用一个夸张的表情模仿对方此刻的心情。'], [1, '为对方选一首歌，并说出你为什么选它。'], [1, '不说话，用手势让对方猜一个电影名。'], [1, '互相给对方拍一张“今天的你”照片。'], [1, '一起做 20 秒奇怪的舞蹈。'],
      [2, '给对方 60 秒夸夸时间：只说具体、真实的优点。'], [2, '给对方一个不少于 20 秒的拥抱。'], [2, '一起复刻第一次约会中的一个小细节。'], [2, '轮流为对方挑选一个小零食或饮料。'], [2, '对着对方说一句今天一直想说却没说出口的谢谢。'],
      [3, '十分钟内一起完成一道简单食物或饮品。'], [3, '各自写下最想一起去的地方，同时展示。'], [3, '背对背坐好，凭记忆画出对方常用的一个物品。'], [3, '合作用三样身边物品搭一个“我们的地标”。'], [3, '闭眼 30 秒，凭声音猜对方正在做什么。'],
      [4, '轮流为对方安排接下来 20 分钟的专属约会。'], [4, '一起完成一个只属于今晚的小心愿。'], [4, '为对方录一段 15 秒的“未来可回看”的语音。'], [4, '一起制作一张“下次约会兑换券”。'], [4, '暂时放下手机十分钟，只做一件共同喜欢的小事。'],
      [5, '在双方都舒适的前提下，为对方完成一个温柔而私密的请求。'], [5, '关掉主灯，用你们都喜欢的方式制造十分钟的亲密时光。'], [5, '轮流说出一个希望被温柔对待的亲密边界。'], [5, '为对方准备一个只在今晚兑现的小小惊喜。'], [5, '用一个双方都同意的方式，表达此刻的喜欢。']
    ].map(([level, text], index) => ({ id: `card-${index}`, type: 'action_card', level, text }))
  },
  {
    id: 'built-in-chess', name: '内置飞行棋事件', source: 'builtin', enabled: true,
    items: FLIGHT_TASKS.map((text, index) => ({ id: `flight-task-${index}`, type: 'chess_event', text, effect: 'task', value: 0 }))
  }
];

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => {}));
}

const STORAGE_KEY = 'couple-dining-content-packs-v1';
const PACK_STATE_KEY = 'couple-dining-pack-state-v1';
const CONTENT_OVERRIDE_KEY = 'couple-dining-content-overrides-v1';
const DELETED_CONTENT_KEY = 'couple-dining-deleted-content-v1';
const CARD_LEVEL_KEY = 'couple-dining-card-levels-v1';
const DEFAULT_CARD_LEVELS = [
  { id: 1, name: '轻松破冰' }, { id: 2, name: '甜蜜互动' }, { id: 3, name: '默契挑战' },
  { id: 4, name: '心动冒险' }, { id: 5, name: '私密挑战' }
];
let customPacks = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
let packStates = JSON.parse(localStorage.getItem(PACK_STATE_KEY) || '{}');
let contentOverrides = JSON.parse(localStorage.getItem(CONTENT_OVERRIDE_KEY) || '{}');
let deletedContentIds = new Set(JSON.parse(localStorage.getItem(DELETED_CONTENT_KEY) || '[]'));
let cardLevels = JSON.parse(localStorage.getItem(CARD_LEVEL_KEY) || 'null') || DEFAULT_CARD_LEVELS;
let activeLevel = cardLevels[0].id;
let currentRotation = 0;
let pendingImport = null;
let chess = null;
let activePackId = null;

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
function sortedLevels() { return [...cardLevels].sort((a, b) => a.id - b.id); }
function levelName(id) { return sortedLevels().find((level) => Number(level.id) === Number(id))?.name || `Lv.${id}`; }
function saveLevels() { localStorage.setItem(CARD_LEVEL_KEY, JSON.stringify(cardLevels)); }
function levelOptions(selected) { return sortedLevels().map((level) => `<option value="${level.id}" ${Number(selected) === Number(level.id) ? 'selected' : ''}>Lv.${level.id} ${escape(level.name)}</option>`).join(''); }

function allPacks() {
  return [...builtinPacks, ...customPacks].map((pack) => ({
    ...pack,
    enabled: packStates[pack.id] ?? pack.enabled,
    items: pack.items.filter((item) => !deletedContentIds.has(item.id)).map((item) => {
      const resolved = { ...item, ...(contentOverrides[item.id] || {}) };
      if (resolved.level === null) delete resolved.level;
      return resolved;
    })
  }));
}
function savePacks() { localStorage.setItem(STORAGE_KEY, JSON.stringify(customPacks)); }
function savePackStates() { localStorage.setItem(PACK_STATE_KEY, JSON.stringify(packStates)); }
function saveContentChanges() {
  localStorage.setItem(CONTENT_OVERRIDE_KEY, JSON.stringify(contentOverrides));
  localStorage.setItem(DELETED_CONTENT_KEY, JSON.stringify([...deletedContentIds]));
}
function available(type) { return allPacks().filter((pack) => pack.enabled).flatMap((pack) => pack.items.filter((item) => item.type === type)); }
function pick(items) { return items[Math.floor(Math.random() * items.length)]; }
function showScreen(id) { $$('.screen').forEach((screen) => screen.classList.toggle('active', screen.id === id)); window.scrollTo({ top: 0, behavior: 'smooth' }); if (id === 'library-screen') renderLibrary(); if (id === 'chess-screen' && !chess) startChess(); }
function openModal(id) { $(`#${id}`).hidden = false; }
function closeModal(id) { $(`#${id}`).hidden = true; }
function escape(text) { const node = document.createElement('span'); node.textContent = text; return node.innerHTML; }
function findRawContent(id) {
  for (const pack of [...builtinPacks, ...customPacks]) { const item = pack.items.find((entry) => entry.id === id); if (item) return { pack, item }; }
  return null;
}
function findResolvedContent(id) {
  for (const pack of allPacks()) { const item = pack.items.find((entry) => entry.id === id); if (item) return { pack, item }; }
  return null;
}

$$('[data-go]').forEach((button) => button.addEventListener('click', () => showScreen(button.dataset.go)));
$$('.close-modal').forEach((button) => button.addEventListener('click', () => closeModal(button.dataset.close)));
$$('.modal').forEach((modal) => modal.addEventListener('click', (event) => { if (event.target === modal) modal.hidden = true; }));

function setTruthPrompt(text, label = '这一题，留给你们慢慢回答') {
  $('#truth-prompt').innerHTML = `<p class="prompt-label">${label}</p><h3>${escape(text)}</h3>`;
}
function spinTruth() {
  const question = pick(available('truth'));
  if (!question) return setTruthPrompt('题库里还没有真心话，去内容库添加一条吧。');
  currentRotation += 1440 + Math.floor(Math.random() * 360);
  $('#truth-wheel').style.transform = `rotate(${currentRotation}deg)`;
  $('#spin-truth').disabled = true;
  $('#spin-truth').textContent = '正在转动…';
  setTimeout(() => { setTruthPrompt(question.text); $('#truth-actions').hidden = false; $('#spin-truth').disabled = false; $('#spin-truth').textContent = '开始转动'; }, 2700);
}
$('#spin-truth').addEventListener('click', spinTruth);
$('#again-truth').addEventListener('click', spinTruth);
$('#skip-truth').addEventListener('click', spinTruth);
$('#truth-reset').addEventListener('click', () => { $('#truth-actions').hidden = true; setTruthPrompt('今晚，最想让对方知道什么？', '转动轮盘，遇见一个问题'); });

function drawCard() {
  const card = pick(available('action_card').filter((item) => Number(item.level) === activeLevel));
  if (!card) { $('#action-prompt').innerHTML = '<p class="prompt-label">这一等级暂时没有卡牌</p><h3>去内容库，添加一张行动卡吧。</h3>'; return; }
  $('#action-prompt').innerHTML = `<span class="card-shine">✦</span><p class="prompt-label">Lv.${activeLevel} · ${escape(levelName(activeLevel))}</p><h3>${escape(card.text)}</h3>`;
  $('#card-actions').hidden = false;
}
function renderCardLevels() {
  const levels = sortedLevels();
  if (!levels.some((level) => Number(level.id) === Number(activeLevel))) activeLevel = levels[0].id;
  $('#level-picker').innerHTML = levels.map((level) => `<button class="level ${Number(level.id) === Number(activeLevel) ? 'active' : ''}" data-level="${level.id}">Lv.${level.id}</button>`).join('');
  $('#level-hint').textContent = `Lv.${activeLevel} · ${levelName(activeLevel)}`;
  $('#manual-level').innerHTML = levelOptions(activeLevel);
  $('#edit-content-level').innerHTML = levelOptions(activeLevel);
  $$('.level').forEach((button) => button.addEventListener('click', () => {
    activeLevel = Number(button.dataset.level); renderCardLevels(); $('#card-actions').hidden = true;
    $('#action-prompt').innerHTML = '<span class="card-shine">✦</span><p class="prompt-label">准备好一起玩了吗？</p><h3>抽一张属于你们的行动卡</h3>';
  }));
}
$('#draw-card').addEventListener('click', drawCard); $('#skip-card').addEventListener('click', drawCard); $('#done-card').addEventListener('click', drawCard);

const ROUTE_PATH = 'M 58 454 C 13 398 41 330 131 344 C 220 358 250 300 186 253 C 100 190 158 91 278 123 C 394 154 434 65 360 42 C 257 14 193 69 235 136 C 288 222 428 208 451 288 C 474 370 386 426 286 383 C 202 348 151 415 216 468 C 278 518 380 487 423 420';
const SAFE_STEPS = new Set([0, 25, 50, 75, 100]);
const TRAPS = {
  12: { back: 5, name: '乱流云', note: '被乱流卷回 5 格。' },
  21: { back: 7, name: '忘带燃料', note: '忘带燃料，回退 7 格补给。' },
  38: { back: 9, name: '迷航星雾', note: '驶入星雾，回退 9 格。' },
  57: { back: 6, name: '小行星带', note: '避开小行星，回退 6 格。' },
  68: { back: 12, name: '时间漩涡', note: '被时间漩涡带回 12 格。' },
  84: { back: 8, name: '逆风层', note: '逆风来袭，回退 8 格。' },
  94: { back: 5, name: '信号中断', note: '通讯中断，回退 5 格重连。' }
};
const SVG_NS = 'http://www.w3.org/2000/svg';
function startChess() { chess = { current: 0, players: [{ progress: -1 }, { progress: -1 }], finished: false }; renderChess(); }
function pointOnRoute(path, step) { return path.getPointAtLength((path.getTotalLength() * step) / 100); }
function makeSvgNode(name, attrs = {}) { const node = document.createElementNS(SVG_NS, name); Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value)); return node; }
function renderChess() {
  const board = $('#chess-board'); board.innerHTML = '';
  const svg = makeSvgNode('svg', { viewBox: '0 0 480 530', class: 'route-map', role: 'img', 'aria-label': '100 格星空飞行棋航线' });
  const path = makeSvgNode('path', { d: ROUTE_PATH, class: 'route-line', fill: 'none' }); svg.appendChild(path);
  for (let step = 0; step <= 100; step += 1) {
    const point = pointOnRoute(path, step); const trap = TRAPS[step];
    const dot = makeSvgNode('circle', { cx: point.x, cy: point.y, r: SAFE_STEPS.has(step) ? 6.2 : trap ? 5.4 : 2.8, class: `route-dot${SAFE_STEPS.has(step) ? ' safe-dot' : ''}${trap ? ' trap-dot' : ''}` });
    svg.appendChild(dot);
    if (SAFE_STEPS.has(step) || trap) { const mark = makeSvgNode('text', { x: point.x, y: point.y + 3.7, class: 'route-mark', 'text-anchor': 'middle' }); mark.textContent = SAFE_STEPS.has(step) ? '♥' : '!' ; svg.appendChild(mark); }
  }
  const center = makeSvgNode('text', { x: 240, y: 299, class: 'route-title', 'text-anchor': 'middle' }); center.textContent = '100 格航线'; svg.appendChild(center);
  const subtitle = makeSvgNode('text', { x: 240, y: 322, class: 'route-subtitle', 'text-anchor': 'middle' }); subtitle.textContent = '安全岛只有 5 处'; svg.appendChild(subtitle);
  chess.players.forEach((player, index) => {
    if (player.progress < 0 || player.progress > 100) return;
    const point = pointOnRoute(path, player.progress); const token = makeSvgNode('text', { x: point.x + (index ? 9 : -9), y: point.y + 5, class: `route-token ${index ? 'token-b' : 'token-a'}`, 'text-anchor': 'middle' }); token.textContent = '✈'; svg.appendChild(token);
  });
  board.appendChild(svg);
  ['a', 'b'].forEach((letter, index) => { const p = chess.players[index].progress; $(`#${letter}-status`).textContent = p < 0 ? '在机场' : p >= 100 ? '已抵达 ✦' : `飞行中 · ${p}/100`; });
}
function setChessMessage(text) { $('#chess-message').innerHTML = text; }
function openEvent(title, text) { $('#event-title').textContent = title; $('#event-text').textContent = text; openModal('event-modal'); }
function resolveLanding(playerIndex) {
  const player = chess.players[playerIndex];
  if (SAFE_STEPS.has(player.progress)) { setChessMessage(`玩家 ${playerIndex ? 'B' : 'A'} 抵达安全岛，可以安心休整。`); return; }
  const trap = TRAPS[player.progress];
  if (trap) { player.progress = Math.max(0, player.progress - trap.back); renderChess(); openEvent(`陷阱：${trap.name}`, trap.note); return; }
  const task = pick(available('chess_event').filter((item) => item.effect === 'task'));
  openEvent('航线任务 ✦', task ? task.text : '去内容库添加飞行棋行动任务吧。');
}
function rollDice() {
  if (chess.finished) return; const dice = $('#roll-dice'); const current = chess.current; const player = chess.players[current]; const roll = Math.floor(Math.random() * 6) + 1; dice.textContent = roll; dice.disabled = true;
  setTimeout(() => {
    let note = `玩家 ${current ? 'B' : 'A'} 掷出了 ${roll}。`;
    if (player.progress < 0) { if (roll === 6) { player.progress = 0; note += ' 顺利起飞，抵达第 0 格安全岛！'; } else { note += ' 需要掷到 6 才能起飞。'; } } else if (player.progress + roll > 100) { note += ' 还差一点，必须刚好抵达终点。'; } else { player.progress += roll; if (player.progress === 100) { chess.finished = true; note = `🎉 玩家 ${current ? 'B' : 'A'} 率先抵达终点！`; } }
    const other = chess.players[current ? 0 : 1]; if (!chess.finished && player.progress > 0 && other.progress > 0 && player.progress === other.progress) { other.progress = -1; note += ' 遇到对方飞机，对方返回机场。'; }
    renderChess(); setChessMessage(note);
    const getsExtraTurn = roll === 6 && !chess.finished;
    if (!chess.finished && player.progress >= 0) resolveLanding(current);
    if (!chess.finished && !getsExtraTurn) chess.current = current ? 0 : 1;
    if (!chess.finished) setTimeout(() => setChessMessage(`轮到 <b class="${chess.current ? 'blue' : 'coral'}">${chess.current ? 'B' : 'A'}</b> 掷骰子`), 900);
    dice.disabled = false;
  }, 380);
}
$('#roll-dice').addEventListener('click', rollDice); $('#restart-chess').addEventListener('click', startChess); $('#close-event').addEventListener('click', () => closeModal('event-modal'));

function typeName(type) { return { truth: '真心话', action_card: '行动卡', chess_event: '飞行棋事件' }[type] || type; }
function renderLibrary() {
  const list = $('#pack-list'); list.innerHTML = allPacks().map((pack) => {
    const counts = pack.items.reduce((acc, item) => { acc[item.type] = (acc[item.type] || 0) + 1; return acc; }, {});
    const countText = Object.entries(counts).map(([type, count]) => `${count} 条${typeName(type)}`).join(' · ');
    const removeButton = pack.source === 'builtin' ? '' : `<button class="remove-pack" data-pack-remove="${pack.id}">删除题库</button>`;
    return `<article class="pack-card ${pack.source === 'builtin' ? '' : 'imported'}"><h3>${escape(pack.name)}</h3><p>${countText || '还没有内容'}</p><footer><span class="tag">${pack.source === 'builtin' ? '内置，可编辑' : '本地新增'}</span><span class="pack-controls"><button class="view-pack" data-pack-view="${pack.id}">查看</button>${removeButton}<label class="switch">启用 <input type="checkbox" data-pack-toggle="${pack.id}" ${pack.enabled ? 'checked' : ''}></label></span></footer></article>`;
  }).join('');
  $$('[data-pack-toggle]').forEach((input) => input.addEventListener('change', () => { packStates[input.dataset.packToggle] = input.checked; savePackStates(); }));
  $$('[data-pack-remove]').forEach((button) => button.addEventListener('click', () => {
    const pack = customPacks.find((item) => item.id === button.dataset.packRemove);
    if (pack && window.confirm(`删除“${pack.name}”中的全部内容吗？此操作无法恢复。`)) { customPacks = customPacks.filter((item) => item.id !== pack.id); delete packStates[pack.id]; savePacks(); savePackStates(); renderLibrary(); }
  }));
  $$('[data-pack-view]').forEach((button) => button.addEventListener('click', () => showPackItems(button.dataset.packView)));
  renderGlobalSearch();
}

function normalizedText(value) { return String(value).toLowerCase().replace(/\s+/g, ''); }
function fuzzyMatch(value, query) {
  const text = normalizedText(value); const needle = normalizedText(query);
  if (!needle) return true;
  if (text.includes(needle)) return true;
  let index = 0;
  for (const character of needle) { index = text.indexOf(character, index); if (index === -1) return false; index += 1; }
  return true;
}
function renderGlobalSearch() {
  const query = $('#library-search').value.trim(); const panel = $('#search-results');
  if (!query) { panel.hidden = true; panel.innerHTML = ''; return; }
  const results = allPacks().flatMap((pack) => pack.items.map((item) => ({ pack, item }))).filter(({ pack, item }) => {
    const hint = item.type === 'action_card' ? `${typeName(item.type)} ${levelName(item.level)} Lv.${item.level}` : typeName(item.type);
    return fuzzyMatch(`${item.text} ${pack.name} ${hint}`, query);
  });
  const visible = results.slice(0, 100);
  panel.hidden = false;
  panel.innerHTML = `<p class="search-summary">匹配 ${results.length} 条${results.length > visible.length ? '，已显示前 100 条' : ''}</p>${visible.map(({ pack, item }) => {
    const note = item.type === 'action_card' ? `情侣卡牌 · Lv.${item.level} ${levelName(item.level)}` : typeName(item.type);
    return `<article class="content-item"><p>${escape(pack.name)} · ${escape(note)}</p><h3>${escape(item.text)}</h3><footer><button data-search-edit="${item.id}">编辑</button><button class="content-delete" data-search-delete="${item.id}">删除</button></footer></article>`;
  }).join('') || '<p class="empty-items">没有匹配的内容。</p>'}`;
  $$('[data-search-edit]').forEach((button) => button.addEventListener('click', () => openContentEditor(button.dataset.searchEdit)));
  $$('[data-search-delete]').forEach((button) => button.addEventListener('click', () => deleteContent(button.dataset.searchDelete)));
}

function actionCardCount(levelId) { return allPacks().flatMap((pack) => pack.items).filter((item) => item.type === 'action_card' && Number(item.level) === Number(levelId)).length; }
function renderLevelConfig() {
  $('#level-config-list').innerHTML = sortedLevels().map((level) => `<article class="level-config"><span>Lv.${level.id}</span><input data-level-name="${level.id}" maxlength="16" value="${escape(level.name)}" /><button data-level-save="${level.id}">保存</button><button class="content-delete" data-level-delete="${level.id}">删除</button><small>${actionCardCount(level.id)} 张行动卡</small></article>`).join('');
  $$('[data-level-save]').forEach((button) => button.addEventListener('click', () => {
    const level = cardLevels.find((entry) => Number(entry.id) === Number(button.dataset.levelSave)); const input = $(`[data-level-name="${button.dataset.levelSave}"]`); const name = input.value.trim();
    if (!level || !name) return; level.name = name; saveLevels(); renderCardLevels(); renderLevelConfig(); renderLibrary(); renderContentItems();
  }));
  $$('[data-level-delete]').forEach((button) => button.addEventListener('click', () => {
    const id = Number(button.dataset.levelDelete); const usage = actionCardCount(id);
    if (usage) return window.alert(`Lv.${id} 仍有 ${usage} 张行动卡，请先把这些卡牌调整到其他等级。`);
    if (cardLevels.length <= 1 || !window.confirm(`删除 Lv.${id} 吗？`)) return;
    cardLevels = cardLevels.filter((level) => Number(level.id) !== id); if (Number(activeLevel) === id) activeLevel = sortedLevels()[0].id;
    saveLevels(); renderCardLevels(); renderLevelConfig(); renderLibrary();
  }));
}
$('#library-search').addEventListener('input', renderGlobalSearch);
$('#show-levels').addEventListener('click', () => { renderLevelConfig(); openModal('levels-modal'); });
$('#add-level-form').addEventListener('submit', (event) => {
  event.preventDefault(); const name = $('#new-level-name').value.trim(); if (!name) return;
  const id = Math.max(...cardLevels.map((level) => Number(level.id)), 0) + 1; cardLevels.push({ id, name }); saveLevels(); $('#new-level-name').value = '';
  renderCardLevels(); renderLevelConfig(); renderLibrary();
});

function showPackItems(packId) {
  activePackId = packId;
  $('#content-search').value = '';
  renderContentItems();
  openModal('content-items-modal');
}
function renderContentItems() {
  const pack = allPacks().find((entry) => entry.id === activePackId);
  if (!pack) { closeModal('content-items-modal'); return; }
  const query = $('#content-search').value.trim().toLowerCase();
  const items = pack.items.filter((item) => item.text.toLowerCase().includes(query));
  $('#items-title').textContent = pack.name;
  $('#items-count').textContent = `共 ${items.length} 条内容${query ? '（已筛选）' : ''}`;
  $('#restore-builtin').hidden = pack.source !== 'builtin';
  $('#content-items').innerHTML = items.length ? items.map((item) => {
    const note = item.type === 'action_card' ? `情侣卡牌 · Lv.${item.level} ${levelName(item.level)}` : typeName(item.type);
    return `<article class="content-item"><p>${escape(note)}</p><h3>${escape(item.text)}</h3><footer><button data-content-edit="${item.id}">编辑</button><button class="content-delete" data-content-delete="${item.id}">删除</button></footer></article>`;
  }).join('') : '<p class="empty-items">没有匹配的内容。</p>';
  $$('[data-content-edit]').forEach((button) => button.addEventListener('click', () => openContentEditor(button.dataset.contentEdit)));
  $$('[data-content-delete]').forEach((button) => button.addEventListener('click', () => deleteContent(button.dataset.contentDelete)));
}
function updateEditLevelField() { $('#edit-level-field').hidden = $('#edit-content-type').value !== 'action_card'; }
function openContentEditor(id) {
  const record = findResolvedContent(id); if (!record) return;
  const { item } = record;
  renderCardLevels();
  $('#edit-content-id').value = item.id;
  $('#edit-content-type').value = item.type;
  $('#edit-content-level').value = item.level || 1;
  $('#edit-content-text').value = item.text;
  updateEditLevelField();
  openModal('edit-content-modal');
}
function deleteContent(id) {
  const record = findRawContent(id); if (!record || !window.confirm('删除这条内容吗？删除后可通过“恢复内置内容”找回内置题目。')) return;
  if (record.pack.source === 'builtin') {
    deletedContentIds.add(id);
    delete contentOverrides[id];
    saveContentChanges();
  } else {
    record.pack.items = record.pack.items.filter((item) => item.id !== id);
    savePacks();
  }
  renderLibrary();
  renderContentItems();
}
function restoreBuiltinContent() {
  const builtinIds = new Set(builtinPacks.flatMap((pack) => pack.items.map((item) => item.id)));
  Object.keys(contentOverrides).forEach((id) => { if (builtinIds.has(id)) delete contentOverrides[id]; });
  deletedContentIds = new Set([...deletedContentIds].filter((id) => !builtinIds.has(id)));
  saveContentChanges();
  renderLibrary();
  renderContentItems();
}
$('#show-manual').addEventListener('click', () => openModal('manual-modal')); $('#show-import').addEventListener('click', () => openModal('import-modal'));
$('#content-search').addEventListener('input', renderContentItems);
$('#restore-builtin').addEventListener('click', () => { if (window.confirm('恢复全部内置内容，并撤销对内置内容的本机修改吗？')) restoreBuiltinContent(); });
$('#edit-content-type').addEventListener('change', updateEditLevelField);
$('#edit-content-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const id = $('#edit-content-id').value; const record = findRawContent(id); const type = $('#edit-content-type').value; const text = $('#edit-content-text').value.trim();
  if (!record || !text) return;
  const changes = { type, text, level: type === 'action_card' ? Number($('#edit-content-level').value) : null };
  if (type === 'chess_event') changes.effect = 'task';
  if (record.pack.source === 'builtin') { contentOverrides[id] = changes; saveContentChanges(); }
  else { Object.assign(record.item, changes); if (type !== 'chess_event') delete record.item.effect; savePacks(); }
  closeModal('edit-content-modal'); renderLibrary(); renderContentItems();
});
function updateManualFields() { const type = $('#manual-type').value; $('#manual-level-field').hidden = type !== 'action_card'; $('#manual-effect-field').hidden = type !== 'chess_event'; }
$('#manual-type').addEventListener('change', updateManualFields); updateManualFields();
$('#manual-form').addEventListener('submit', (event) => {
  event.preventDefault(); const type = $('#manual-type').value; const text = $('#manual-text').value.trim(); if (!text) return;
  const name = $('#manual-pack').value.trim() || '我的内容'; let pack = customPacks.find((item) => item.name === name && item.source === 'manual');
  if (!pack) { pack = { id: `manual-${Date.now()}`, name, source: 'manual', enabled: true, items: [] }; customPacks.push(pack); }
  const item = { id: `custom-${Date.now()}`, type, text }; if (type === 'action_card') item.level = Number($('#manual-level').value); if (type === 'chess_event') { item.effect = 'task'; item.value = 0; }
  pack.items.push(item); savePacks(); event.target.reset(); updateManualFields(); closeModal('manual-modal'); renderLibrary();
});
function validateImport(raw) {
  let data; try { data = JSON.parse(raw); } catch { return { error: 'JSON 格式不正确，请检查逗号、引号和括号。' }; }
  if (!data || !Array.isArray(data.items)) return { error: '需要包含 items 数组。' };
  const allowedTypes = ['truth', 'action_card', 'chess_event']; const items = []; const errors = []; const seen = new Set(allPacks().flatMap((pack) => pack.items).map((item) => `${item.type}|${item.level || ''}|${item.text.trim()}`)); let duplicates = 0;
  const validLevelIds = new Set(sortedLevels().map((level) => Number(level.id)));
  data.items.forEach((item, index) => { const type = item && item.type; const text = item && typeof item.text === 'string' ? item.text.trim() : ''; if (!allowedTypes.includes(type) || !text) { errors.push(`第 ${index + 1} 条缺少有效 type 或 text`); return; } if (type === 'action_card' && !validLevelIds.has(Number(item.level))) { errors.push(`第 ${index + 1} 条行动卡的 level 必须是当前已维护的等级`); return; } const key = `${type}|${item.level || ''}|${text}`; if (seen.has(key)) { duplicates += 1; return; } seen.add(key); const clean = { id: `import-${Date.now()}-${index}`, type, text }; if (type === 'action_card') clean.level = Number(item.level); if (type === 'chess_event') { clean.effect = 'task'; clean.value = 0; } items.push(clean); });
  if (errors.length) return { error: `${errors[0]}。请修正后重新解析。` }; return { name: typeof data.name === 'string' && data.name.trim() ? data.name.trim().slice(0, 24) : '导入题库', items, duplicates };
}
$('#parse-json').addEventListener('click', () => { const result = validateImport($('#json-input').value); const panel = $('#import-result'); panel.hidden = false; $('#confirm-import').hidden = true; pendingImport = null; if (result.error) { panel.className = 'import-result error'; panel.textContent = result.error; return; } panel.className = 'import-result'; panel.textContent = `可导入 ${result.items.length} 条内容${result.duplicates ? `，已跳过 ${result.duplicates} 条重复内容` : ''}。`; if (result.items.length) { pendingImport = result; $('#confirm-import').hidden = false; } });
$('#confirm-import').addEventListener('click', () => { if (!pendingImport) return; customPacks.push({ id: `import-pack-${Date.now()}`, name: pendingImport.name, source: 'imported', enabled: true, items: pendingImport.items }); savePacks(); pendingImport = null; $('#json-input').value = ''; $('#import-result').hidden = true; $('#confirm-import').hidden = true; closeModal('import-modal'); renderLibrary(); });

renderCardLevels();
renderLibrary();
