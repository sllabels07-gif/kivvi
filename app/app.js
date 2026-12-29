const KIVVI_CLOUD_URL = atob("aHR0cHM6Ly9raXZ2aS10azl6Lm9ucmVuZGVyLmNvbQ==");

let appState = null;
let viewedProfileId = null;
let activeChatUserId = null;
let feedFilter = 'all';
let currentFriendsTab = 'friends';
let currentTheme = localStorage.getItem('kivvi_theme') || 'default';
let activeStickerPackId = 'basic';
let pendingPostImage = '';
let pushTimer = null;

const STICKER_PACKS = new Array(
  { id: 'basic', name: 'Базовый Sims 2007', price: 0, items: new Array('😊', '😂', '😍', '😎', '😭', '😡', '👍', '❤️', '🔥', '🎉', '💎', '👻') },
  { id: 'plumbob', name: 'Настроения Пламбоба', price: 150, items: new Array('💚', '💛', '🧡', '❤️', '💜', '💙', '✨', '⚡', '🍀', '🌟', '👑', '💫') },
  { id: 'vampire', name: 'Тайны Форготн Холлоу', price: 200, items: new Array('🧛', '🦇', '⚰️', '🕯️', '🌙', '🩸', '🥀', '🕷️', '🔮', '🐺', '💀', '🏰') },
  { id: 'party', name: 'Тусовка в Сан-Мишуно', price: 250, items: new Array('🍸', '🥂', '🍾', '🍕', '🎤', '🎧', '💃', '🕺', '📸', '🚖', '🛍️', '🎸') }
);

const SIMS4_TRAITS = new Array(
  { icon: '💖', name: 'Романтик' }, { icon: '😄', name: 'Весёлый(ая)' }, { icon: '🧠', name: 'Гений' },
  { icon: '🎨', name: 'Творец' }, { icon: '🔥', name: 'Холерик' }, { icon: '🌧️', name: 'Угрюмый(ая)' },
  { icon: '😎', name: 'Самоуверенный(ая)' }, { icon: '🤪', name: 'Безумный(ая)' }, { icon: '📚', name: 'Книжный червь' },
  { icon: '💻', name: 'Гик' }, { icon: '🎵', name: 'Меломан' }, { icon: '✨', name: 'Перфекционист' },
  { icon: '🎯', name: 'Карьерист' }, { icon: '💤', name: 'Лежебока' }, { icon: '🏃', name: 'Активный(ая)' },
  { icon: '😇', name: 'Добрый(ая)' }, { icon: '😈', name: 'Злой(ая)' }, { icon: '🐺', name: 'Одиночка' },
  { icon: '🗣️', name: 'Дружелюбный(ая)' }, { icon: '🏡', name: 'Семьянин' }, { icon: '🤝', name: 'Душа компании' },
  { icon: '🐍', name: 'Ревнивый(ая)' }, { icon: '🥳', name: 'Тусовщик' }, { icon: '🧛', name: 'Вампир' }
);

function showPush(text) {
  const box = document.getElementById('push-toast');
  const txt = document.getElementById('push-text');
  if (!box || !txt) return;
  txt.textContent = text;
  box.classList.add('show');
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => box.classList.remove('show'), 3800);
}
function closeModals() { document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('show')); }
function getCloudUser() { try { return JSON.parse(localStorage.getItem('kivvi_cloud_user') || 'null'); } catch (e) { return null; } }
function getDmKey(u1, u2) { const a = Number(u1), b = Number(u2); return Math.min(a, b) + '_' + Math.max(a, b); }
function getMe() {
  if (!appState || !Array.isArray(appState.accounts)) return null;
  return appState.accounts.find(a => Number(a.id) === Number(appState.current_user)) || appState.accounts.at(0) || null;
}
function renderMiniAva(u, size = 34) {
  const d = el('div', { className: 'mini-ava', style: `width:${size}px;height:${size}px;` });
  if (u && u.avatar) d.appendChild(el('img', { src: u.avatar }));
  else d.textContent = ((u && u.account_name) || '?').charAt(0).toUpperCase();
  return d;
}

async function loginCloud() {
  const email = (document.getElementById('cloud-email')?.value || '').trim().toLowerCase();
  const pass = (document.getElementById('cloud-pass')?.value || '').trim();
  const st = document.getElementById('login-status');
  if (!email || !pass) { showPush('⚠️ Введите Email и пароль от облака!'); return; }
  const uid = btoa(unescape(encodeURIComponent(email + '::' + pass)));
  const u = { google_id: uid, email: email, name: email.split('@').at(0) };
  localStorage.setItem('kivvi_cloud_user', JSON.stringify(u));
  if (st) st.textContent = '⏳ Подключаемся к серверу Render...';
  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(u)
    }).then(r => r.json());
    if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      appState = res.data;
      if (!appState.current_user) appState.current_user = appState.accounts.at(0).id;
      localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
      if (st) st.textContent = '';
      enterWorkspace();
      showPush(`✅ Загружено симов: ${appState.accounts.length}`);
    } else if (st) {
      st.textContent = '⚠️ В облаке пока пусто. Нажми «Синхронизировать сейчас» в Kivvi на ПК.';
    }
  } catch (e) {
    if (st) st.textContent = '⏳ Сервер Render просыпается — нажми кнопку ещё раз через 15 секунд!';
  }
}

async function forceCloudSync(silent = false) {
  const u = getCloudUser();
  if (!u || !u.google_id) return;
  if (!silent) showPush('🔄 Обновляем данные из облака...');
  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(u)
    }).then(r => r.json());
    if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      const keepUser = appState ? appState.current_user : res.data.current_user;
      appState = res.data;
      if (keepUser && appState.accounts.some(a => Number(a.id) === Number(keepUser))) appState.current_user = keepUser;
      localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
      renderAll();
      if (!silent) showPush('✅ Данные обновлены из облака!');
    }
  } catch (e) {
    if (!silent) showPush('⏳ Облако просыпается, попробуй через 15 сек');
  }
}

async function saveAndPushCloud() {
  if (!appState) return;
  localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
  const u = getCloudUser();
  if (!u || !u.google_id) return;
  try {
    await fetch(`${KIVVI_CLOUD_URL}/api/cloud/sync_push`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ google_id: u.google_id, data: appState })
    });
  } catch (e) {}
}

function logoutCloud() {
  localStorage.removeItem('kivvi_cloud_user');
  localStorage.removeItem('kivvi_cached_cloud_state');
  appState = null;
  document.getElementById('main-workspace').style.display = 'none';
  document.getElementById('screen-login').style.display = 'flex';
  showPush('☁️ Вы вышли из облака');
}

function enterWorkspace() {
  document.getElementById('screen-login').style.display = 'none';
  document.getElementById('main-workspace').style.display = 'flex';
  const me = getMe();
  if (me) { viewedProfileId = me.id; if (me.theme) applyTheme(me.theme, true); }
  renderAll();
  switchView('feed');
}

function switchView(v) {
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
  const t = document.getElementById('view-' + v);
  if (t) t.classList.add('active');
  renderAll();
}
function openMyProfile() { const me = getMe(); if (me) viewedProfileId = me.id; switchView('profile'); }
function openSimProfile(id) { viewedProfileId = Number(id); switchView('profile'); }
function renderAll() { if (!appState) return; renderFeed(); renderProfile(); renderSimsList(); renderFriendsPage(); renderChat(); renderSettings(); }

function setFeedFilter(f, btn) {
  feedFilter = f;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderFeed();
}

function handlePostPhoto(ev) {
  const file = ev.target.files && ev.target.files.item(0);
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 640 / img.width);
      canvas.width = img.width * scale; canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      pendingPostImage = canvas.toDataURL('image/jpeg', 0.8);
      document.getElementById('feed-photo-status').textContent = '📎 Фото прикреплено';
      document.getElementById('prof-photo-status').textContent = '📎 Фото прикреплено';
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  ev.target.value = '';
}

async function publishPost(source) {
  const me = getMe(); if (!me) return;
  const titleEl = document.getElementById(source === 'feed' ? 'feed-post-title' : 'prof-post-title');
  const textEl = document.getElementById(source === 'feed' ? 'feed-post-text' : 'prof-post-text');
  const text = (textEl?.value || '').trim();
  if (!text && !pendingPostImage) { showPush('Напиши текст или прикрепи фото!'); return; }
  const maxId = (appState.posts || new Array()).reduce((m, p) => Math.max(m, Number(p.id) || 0), 100);
  appState.posts = appState.posts || new Array();
  appState.posts.unshift({
    id: maxId + 1, author_id: me.id, author_name: me.account_name, username: me.username,
    title: (titleEl?.value || '').trim() || 'Запись на стене', text: text,
    image: pendingPostImage || '', liked_by: new Array(), comments: new Array()
  });
  if (titleEl) titleEl.value = '';
  if (textEl) textEl.value = '';
  pendingPostImage = '';
  document.getElementById('feed-photo-status').textContent = '';
  document.getElementById('prof-photo-status').textContent = '';
  renderAll(); showPush('✅ Запись опубликована!'); await saveAndPushCloud();
}

function buildPostNode(p) {
  const me = getMe();
  const likesArr = p.liked_by || new Array();
  const isLiked = me && likesArr.includes(me.id);
  const author = (appState.accounts || new Array()).find(a => Number(a.id) === Number(p.author_id));
  const headChildren = new Array(
    renderMiniAva(author, 32),
    el('div', {}, new Array(
      el('div', { style: 'font-weight:bold;font-size:12.5px;', text: p.author_name }),
      el('div', { style: 'font-size:10.5px;color:var(--sims-blue);', text: p.username })
    ))
  );
  if (me && Number(p.author_id) === Number(me.id)) {
