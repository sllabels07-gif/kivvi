const KIVVI_CLOUD_URL = atob("aHR0cHM6Ly9raXZ2aS10azl6Lm9ucmVuZGVyLmNvbQ==");

let appState = null;
let viewedProfileId = null;
let activeChatUserId = null;
let feedFilter = 'all';
let currentFriendsTab = 'friends';
let currentTheme = localStorage.getItem('kivvi_theme') || 'default';
let activeStickerPackId = 'basic';
let pendingPostImage = '';
let selectedEditTraits = [];
let pushTimer = null;

const STICKER_PACKS = [
  { id: 'basic', name: 'Базовый Sims 2007', price: 0, items: ['😊', '😂', '😍', '😎', '😭', '😡', '👍', '❤️', '🔥', '🎉', '💎', '👻'] },
  { id: 'plumbob', name: 'Настроения Пламбоба', price: 150, items: ['💚', '💛', '🧡', '❤️', '💜', '💙', '✨', '⚡', '🍀', '🌟', '👑', '💫'] },
  { id: 'vampire', name: 'Тайны Форготн Холлоу', price: 200, items: ['🧛', '🦇', '⚰️', '🕯️', '🌙', '🩸', '🥀', '🕷️', '🔮', '🐺', '💀', '🏰'] },
  { id: 'party', name: 'Тусовка в Сан-Мишуно', price: 250, items: ['🍸', '🥂', '🍾', '🍕', '🎤', '🎧', '💃', '🕺', '📸', '🚖', '🛍️', '🎸'] }
];

const SIMS4_TRAITS = [
  { icon: '💖', name: 'Романтик' }, { icon: '😄', name: 'Весёлый(ая)' }, { icon: '🧠', name: 'Гений' },
  { icon: '🎨', name: 'Творец' }, { icon: '🔥', name: 'Холерик' }, { icon: '🌧️', name: 'Угрюмый(ая)' },
  { icon: '😎', name: 'Самоуверенный(ая)' }, { icon: '🤪', name: 'Безумный(ая)' }, { icon: '📚', name: 'Книжный червь' },
  { icon: '💻', name: 'Гик' }, { icon: '🎵', name: 'Меломан' }, { icon: '✨', name: 'Перфекционист' },
  { icon: '🎯', name: 'Карьерист' }, { icon: '💤', name: 'Лежебока' }, { icon: '🏃', name: 'Активный(ая)' },
  { icon: '😇', name: 'Добрый(ая)' }, { icon: '😈', name: 'Злой(ая)' }, { icon: '🐺', name: 'Одиночка' },
  { icon: '🗣️', name: 'Дружелюбный(ая)' }, { icon: '🏡', name: 'Семьянин' }, { icon: '🤝', name: 'Душа компании' },
  { icon: '🐍', name: 'Ревнивый(ая)' }, { icon: '🥳', name: 'Тусовщик' }, { icon: '🧛', name: 'Вампир' }
];

function showPush(text) {
  const el = document.getElementById('push-toast');
  const txt = document.getElementById('push-text');
  if (!el || !txt) return;
  txt.innerText = text;
  el.classList.add('show');
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => el.classList.remove('show'), 3800);
}
function closeModals() {
  document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('show'));
}

function getCloudUser() {
  try { return JSON.parse(localStorage.getItem('kivvi_cloud_user') || 'null'); }
  catch (e) { return null; }
}

function getDmKey(uid1, uid2) {
  const a = Number(uid1), b = Number(uid2);
  return Math.min(a, b) + '_' + Math.max(a, b);
}

function getMe() {
  if (!appState || !Array.isArray(appState.accounts)) return null;
  return appState.accounts.find(a => Number(a.id) === Number(appState.current_user)) || appState.accounts[0] || null;
}

function renderMiniAva(u, size = 34) {
  if (!u) return `<div class="mini-ava" style="width:${size}px;height:${size}px;">?</div>`;
  if (u.avatar) {
    return `<div class="mini-ava" style="width:${size}px;height:${size}px;"><img src="${u.avatar}"></div>`;
  }
  const ch = (u.account_name || '?').charAt(0).toUpperCase();
  return `<div class="mini-ava" style="width:${size}px;height:${size}px;">${ch}</div>`;
}

// === ОБЛАЧНАЯ АВТОРИЗАЦИЯ И СИНХРОНИЗАЦИЯ С RENDER ===
async function loginCloud() {
  const email = (document.getElementById('cloud-email')?.value || '').trim().toLowerCase();
  const pass = (document.getElementById('cloud-pass')?.value || '').trim();
  const st = document.getElementById('login-status');
  if (!email || !pass) {
    showPush('⚠️ Введите Email и пароль от облака!');
    return;
  }
  const uid = btoa(unescape(encodeURIComponent(email + '::' + pass)));
  const u = { google_id: uid, email: email, name: email.split('@')[0] };
  localStorage.setItem('kivvi_cloud_user', JSON.stringify(u));
  if (st) st.innerText = '⏳ Подключаемся к серверу Render...';

  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(u)
    }).then(r => r.json());

    if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      appState = res.data;
      if (!appState.current_user) appState.current_user = appState.accounts[0].id;
      localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
      if (res.updated_at) localStorage.setItem('kivvi_last_cloud_ts', String(res.updated_at));
      if (st) st.innerText = '';
      enterWorkspace();
      showPush(`✅ Загружено симов: ${appState.accounts.length}`);
    } else {
      if (st) st.innerText = '⚠️ В облаке пока пусто. Зайди в Kivvi на ПК и нажми «Синхронизировать сейчас».';
    }
  } catch (e) {
    if (st) st.innerText = '⏳ Сервер Render просыпается — нажми кнопку ещё раз через 15 секунд!';
  }
}

async function forceCloudSync(silent = false) {
  const u = getCloudUser();
  if (!u || !u.google_id) return;
  if (!silent) showPush('🔄 Обновляем данные из облака...');
  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(u)
    }).then(r => r.json());

    if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      const keepUser = appState ? appState.current_user : res.data.current_user;
      appState = res.data;
      if (keepUser && appState.accounts.some(a => Number(a.id) === Number(keepUser))) {
        appState.current_user = keepUser;
      }
      localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
      if (res.updated_at) localStorage.setItem('kivvi_last_cloud_ts', String(res.updated_at));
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
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/sync_push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ google_id: u.google_id, data: appState })
    }).then(r => r.json());
    if (res && res.updated_at) {
      localStorage.setItem('kivvi_last_cloud_ts', String(res.updated_at));
    }
  } catch (e) {}
}

function logoutCloud() {
  localStorage.removeItem('kivvi_cloud_user');
  localStorage.removeItem('kivvi_cached_cloud_state');
  appState = null;
  const ws = document.getElementById('main-workspace');
  const lg = document.getElementById('screen-login');
  if (ws) ws.style.display = 'none';
  if (lg) lg.style.display = 'flex';
  showPush('☁️ Вы вышли из облака');
}

function enterWorkspace() {
  const lg = document.getElementById('screen-login');
  const ws = document.getElementById('main-workspace');
  if (lg) lg.style.display = 'none';
  if (ws) ws.style.display = 'flex';
  const me = getMe();
  if (me) {
    viewedProfileId = me.id;
    if (me.theme) applyTheme(me.theme, true);
  }
  renderAll();
  switchView('feed');
}

// === НАВИГАЦИЯ ===
function switchView(v) {
  document.querySelectorAll('.view-panel').forEach(el => el.classList.remove('active'));
  const target = document.getElementById('view-' + v);
  if (target) target.classList.add('active');
  renderAll();
}
function openMyProfile() {
  const me = getMe();
  if (me) viewedProfileId = me.id;
  switchView('profile');
}
function openSimProfile(id) {
  viewedProfileId = Number(id);
  switchView('profile');
}

function renderAll() {
  if (!appState) return;
  renderFeed();
  renderProfile();
  renderSimsList();
  renderFriendsPage();
  renderChat();
  renderSettings();
}

// === ЛЕНТА И ПОСТЫ ===
function setFeedFilter(f, btn) {
  feedFilter = f;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderFeed();
}

function handlePostPhoto(ev, source) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const maxW = 640;
      const scale = Math.min(1, maxW / img.width);
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      pendingPostImage = canvas.toDataURL('image/jpeg', 0.8);
      const st1 = document.getElementById('feed-photo-status');
      const st2 = document.getElementById('prof-photo-status');
      if (st1) st1.innerText = '📎 Фото прикреплено';
      if (st2) st2.innerText = '📎 Фото прикреплено';
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  ev.target.value = '';
}

async function publishPost(source) {
  const me = getMe();
  if (!me) return;
  const titleEl = document.getElementById(source === 'feed' ? 'feed-post-title' : 'prof-post-title');
  const textEl = document.getElementById(source === 'feed' ? 'feed-post-text' : 'prof-post-text');
  const text = (textEl?.value || '').trim();
  if (!text && !pendingPostImage) {
    showPush('Напиши текст поста или прикрепи фото!');
    return;
  }
  const title = (titleEl?.value || '').trim() || 'Запись на стене';
  const maxId = (appState.posts || []).reduce((m, p) => Math.max(m, Number(p.id) || 0), 100);

  appState.posts = appState.posts || [];
  appState.posts.unshift({
    id: maxId + 1,
    author_id: me.id,
    author_name: me.account_name,
    username: me.username,
    title: title,
    text: text,
    image: pendingPostImage || '',
    liked_by: [],
    comments: []
  });

  if (titleEl) titleEl.value = '';
