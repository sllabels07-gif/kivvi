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
    headChildren.push(el('button', {
      className: 'pill-btn', style: 'margin-left:auto;padding:2px 7px;font-size:10px;color:#E53E3E;', text: '🗑️',
      onClick: (e) => { e.stopPropagation(); deletePost(p.id); }
    }));
  }
  const children = new Array(
    el('div', { style: 'display:flex;align-items:center;gap:8px;margin-bottom:6px;cursor:pointer;', onClick: () => openSimProfile(p.author_id) }, headChildren),
    el('div', { style: 'font-weight:bold;font-size:12px;color:var(--sims-dark-blue);margin-bottom:3px;', text: p.title }),
    el('div', { style: 'font-size:12.5px;line-height:1.4;', text: p.text })
  );
  if (p.image) children.push(el('img', { src: p.image, style: 'width:100%;max-height:240px;object-fit:cover;border-radius:8px;margin-top:6px;' }));
  (p.comments || new Array()).forEach(c => {
    children.push(el('div', { style: 'background:var(--sims-light-blue);padding:4px 8px;border-radius:7px;font-size:11px;margin-top:4px;' }, new Array(
      el('b', { text: c.author + ': ' }), c.text
    )));
  });
  const cInp = el('input', { type: 'text', placeholder: 'Комментарий...', style: 'flex:1;min-width:0;padding:5px 9px;border-radius:12px;border:1px solid var(--sims-border);background:var(--inner-bg);color:var(--text-main);font-size:11px;' });
  children.push(el('div', { style: 'display:flex;align-items:center;gap:6px;margin-top:8px;' }, new Array(
    el('button', { className: 'pill-btn' + (isLiked ? ' primary' : ''), style: 'padding:3px 9px;font-size:11px;', text: `❤️ ${likesArr.length}`, onClick: () => toggleLike(p.id) }),
    cInp,
    el('button', { className: 'pill-btn primary', style: 'padding:4px 9px;font-size:11px;', text: '➤', onClick: () => submitComment(p.id, cInp) })
  )));
  return el('div', { className: 'post-card' }, children);
}

async function toggleLike(postId) {
  const me = getMe(); const p = (appState.posts || new Array()).find(x => Number(x.id) === Number(postId));
  if (!me || !p) return;
  p.liked_by = p.liked_by || new Array();
  if (p.liked_by.includes(me.id)) p.liked_by = p.liked_by.filter(id => id !== me.id);
  else p.liked_by.push(me.id);
  renderAll(); await saveAndPushCloud();
}
async function submitComment(postId, inp) {
  const me = getMe(); const txt = (inp?.value || '').trim();
  const p = (appState.posts || new Array()).find(x => Number(x.id) === Number(postId));
  if (!me || !p || !txt) return;
  p.comments = p.comments || new Array(); p.comments.push({ author_id: me.id, author: me.account_name, text: txt });
  inp.value = ''; renderAll(); await saveAndPushCloud();
}
async function deletePost(postId) {
  appState.posts = (appState.posts || new Array()).filter(p => Number(p.id) !== Number(postId));
  renderAll(); showPush('Пост удалён'); await saveAndPushCloud();
}

function renderFeed() {
  const me = getMe(); let posts = appState.posts || new Array();
  if (feedFilter === 'friends' && me) posts = posts.filter(p => Number(p.author_id) === Number(me.id) || (me.friends || new Array()).includes(p.author_id));
  else if (feedFilter === 'subs' && me) posts = posts.filter(p => Number(p.author_id) === Number(me.id) || (me.subscriptions || new Array()).includes(p.author_id));
  const box = document.getElementById('feed-posts-list'); if (!box) return;
  box.innerHTML = '';
  if (!posts.length) box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:16px;font-size:12px;', text: 'В ленте пока пусто' }));
  else posts.forEach(p => box.appendChild(buildPostNode(p)));
}

function renderProfile() {
  const accounts = appState.accounts || new Array(); if (!accounts.length) return;
  const u = accounts.find(a => Number(a.id) === Number(viewedProfileId)) || getMe();
  const me = getMe(); const isMe = me && Number(u.id) === Number(me.id);
  document.getElementById('prof-acc-name').textContent = u.account_name;
  document.getElementById('prof-username').textContent = u.username;
  document.getElementById('prof-quote').textContent = u.quote || 'В сети Kivvi 2007';
  const parts = (u.account_name || '').trim().split(/\s+/);
  document.getElementById('prof-fname').textContent = u.first_name || parts.at(0) || '-';
  document.getElementById('prof-lname').textContent = u.last_name || parts.slice(1).join(' ') || '-';
  document.getElementById('prof-age').textContent = u.age || 'Молодой';
  document.getElementById('prof-city').textContent = u.city || 'Виллоу Крик';
  document.getElementById('prof-rel').textContent = u.relationship || 'Свободен(а)';
  document.getElementById('prof-bio').textContent = u.bio || '...';
  const pBox = document.getElementById('prof-photo-box'); pBox.innerHTML = '';
  if (u.avatar) pBox.appendChild(el('img', { src: u.avatar })); else pBox.textContent = 'Нет фото';

  const tBox = document.getElementById('prof-traits-box'); tBox.innerHTML = '';
  const uTraits = Array.isArray(u.traits) ? u.traits : new Array();
  if (uTraits.length) {
    uTraits.forEach(tName => {
      const f = SIMS4_TRAITS.find(x => x.name === tName);
      tBox.appendChild(el('div', { className: 'trait-box', title: tName, text: f ? f.icon : '✨' }));
    });
  } else {
    tBox.appendChild(el('div', { className: 'trait-box', text: '💎' }));
    tBox.appendChild(el('div', { className: 'trait-box', text: '✨' }));
  }

  document.getElementById('btn-edit-prof').style.display = isMe ? 'inline-flex' : 'none';
  document.getElementById('my-post-composer').style.display = isMe ? 'block' : 'none';
  document.getElementById('other-actions-row').style.display = isMe ? 'none' : 'flex';

  const fGrid = document.getElementById('prof-friends-grid'); fGrid.innerHTML = '';
  const friends = accounts.filter(a => (u.friends || new Array()).includes(a.id));
  if (friends.length) {
    friends.forEach(f => fGrid.appendChild(el('div', { className: 'friend-tile', onClick: () => openSimProfile(f.id) }, new Array(
      el('div', { style: 'display:flex;justify-content:center;' }, new Array(renderMiniAva(f, 34))),
      el('div', { style: 'margin-top:4px;', text: f.first_name || f.account_name.split(' ').at(0) })
    ))));
  } else {
    fGrid.appendChild(el('div', { style: 'grid-column:span 3;text-align:center;font-size:11px;color:var(--text-muted);', text: 'Пока нет друзей' }));
  }

  const pList = document.getElementById('profile-posts-list'); pList.innerHTML = '';
  const up = (appState.posts || new Array()).filter(p => Number(p.author_id) === Number(u.id));
  if (up.length) up.forEach(p => pList.appendChild(buildPostNode(p)));
  else pList.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);font-size:12px;padding:12px;', text: 'Пока нет записей' }));
}

function startChatWithViewed() { if (viewedProfileId) { activeChatUserId = Number(viewedProfileId); switchView('chat'); } }
async function toggleRelation(act) {
  const me = getMe(); const tid = Number(viewedProfileId); if (!me || !tid || me.id === tid) return;
  me.friends = me.friends || new Array(); me.subscriptions = me.subscriptions || new Array();
  if (act === 'friend') {
    if (me.friends.includes(tid)) { me.friends = me.friends.filter(x => x !== tid); showPush('Удалён из друзей'); }
    else { me.friends.push(tid); showPush('Добавлен в друзья!'); }
  } else if (act === 'subscribe') {
    if (me.subscriptions.includes(tid)) { me.subscriptions = me.subscriptions.filter(x => x !== tid); showPush('Вы отписались'); }
    else { me.subscriptions.push(tid); showPush('Вы подписались!'); }
  }
  renderAll(); await saveAndPushCloud();
}

function openEditProfileModal() {
  const me = getMe(); if (!me) return;
  document.getElementById('edit-first-name').value = me.first_name || '';
  document.getElementById('edit-last-name').value = me.last_name || '';
  document.getElementById('edit-username').value = me.username || '';
  document.getElementById('edit-quote').value = me.quote || '';
  document.getElementById('edit-city').value = me.city || '';
  document.getElementById('edit-rel').value = me.relationship || '';
  document.getElementById('edit-bio').value = me.bio || '';
  document.getElementById('modal-edit-prof').classList.add('show');
}
async function saveProfileEdit() {
  const me = getMe(); if (!me) return;
  const fn = document.getElementById('edit-first-name').value.trim();
  const ln = document.getElementById('edit-last-name').value.trim();
  me.first_name = fn; me.last_name = ln; if (fn || ln) me.account_name = (fn + ' ' + ln).trim();
  let un = document.getElementById('edit-username').value.trim(); if (un && !un.startsWith('@')) un = '@' + un;
  if (un) me.username = un;
  me.quote = document.getElementById('edit-quote').value; me.city = document.getElementById('edit-city').value;
  me.relationship = document.getElementById('edit-rel').value; me.bio = document.getElementById('edit-bio').value;
  closeModals(); renderAll(); showPush('✅ Профиль обновлён!'); await saveAndPushCloud();
}

function renderSimsList() {
  const box = document.getElementById('all-sims-list'); if (!box) return;
  box.innerHTML = '';
  (appState.accounts || new Array()).forEach(a => box.appendChild(el('div', { className: 'friend-tile', style: 'padding:10px;', onClick: () => openSimProfile(a.id) }, new Array(
    el('div', { style: 'display:flex;justify-content:center;' }, new Array(renderMiniAva(a, 42))),
    el('div', { style: 'margin-top:5px;font-size:12px;', text: a.account_name }),
    el('div', { style: 'font-size:10px;color:var(--text-muted);', text: a.city || 'Виллоу Крик' })
  ))));
}

function setFriendsTab(tab) {
  currentFriendsTab = tab;
  new Array('friends', 'followers', 'subs', 'blocked').forEach(t => { const b = document.getElementById('ftab-' + t); if (b) b.className = (t === tab) ? 'pill-btn primary' : 'pill-btn'; });
  renderFriendsPage();
}
function renderFriendsPage() {
  const me = getMe(); const box = document.getElementById('friends-center-list'); if (!me || !box) return;
  box.innerHTML = '';
  let ids = me.friends || new Array();
  if (currentFriendsTab === 'subs') ids = me.subscriptions || new Array();
  else if (currentFriendsTab === 'blocked') ids = me.blocked || new Array();
  else if (currentFriendsTab === 'followers') ids = (appState.accounts || new Array()).filter(a => a.id !== me.id && (a.subscriptions || new Array()).includes(me.id)).map(a => a.id);
  const users = (appState.accounts || new Array()).filter(a => ids.includes(a.id));
  if (!users.length) { box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:16px;font-size:12px;', text: 'Пока никого нет' })); return; }
  users.forEach(u => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => openSimProfile(u.id) }, new Array(
    el('div', { style: 'display:flex;align-items:center;gap:8px;' }, new Array(renderMiniAva(u, 34), el('div', {}, new Array(el('b', { text: u.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: u.username }))))),
    el('button', { className: 'pill-btn', text: '💬 Чат', onClick: (e) => { e.stopPropagation(); activeChatUserId = u.id; switchView('chat'); } })
  ))));
}

function renderChat() {
  const me = getMe(); if (!me) return;
  const myChats = appState.chats || {};
  const contacts = (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id) && (Number(a.id) === Number(activeChatUserId) || (Array.isArray(myChats[getDmKey(me.id, a.id)]) && myChats[getDmKey(me.id, a.id)].length > 0)));
  if (!activeChatUserId && contacts.length) activeChatUserId = contacts.at(0).id;

  const cList = document.getElementById('chat-contact-list'); cList.innerHTML = '';
  contacts.forEach(c => cList.appendChild(el('div', { className: 'contact-item' + (Number(c.id) === Number(activeChatUserId) ? ' active' : ''), onClick: () => { activeChatUserId = c.id; renderChat(); } }, new Array(
    renderMiniAva(c, 32),
    el('div', {}, new Array(el('div', { style: 'font-weight:bold;font-size:12px;', text: c.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: c.username })))
  ))));

  const peer = (appState.accounts || new Array()).find(a => Number(a.id) === Number(activeChatUserId));
  const msgBox = document.getElementById('chat-messages'); const loreWrap = document.getElementById('chat-lore-btn-wrap');
  msgBox.innerHTML = '';
  if (!peer) {
    document.getElementById('chat-target-name').textContent = 'Выберите чат';
    if (loreWrap) loreWrap.style.display = 'none';
    msgBox.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:20px;font-size:12px;', text: 'Нажми ✉️ выше, чтобы начать чат!' }));
    return;
  }
  document.getElementById('chat-target-name').textContent = peer.account_name;
  document.getElementById('chat-target-user').textContent = peer.username;
  if (loreWrap) loreWrap.style.display = 'block';

  (myChats[getDmKey(me.id, peer.id)] || new Array()).forEach(m => {
    const isMe = m.sender_id ? Number(m.sender_id) === Number(me.id) : m.sender === 'me';
    msgBox.appendChild(el('div', { className: 'msg-bubble ' + (isMe ? 'me' : 'them') }, new Array(
      el('div', { text: m.text || '' }),
      el('div', { style: 'font-size:9px;opacity:0.65;text-align:right;margin-top:2px;', text: m.time || '' })
    )));
  });
  msgBox.scrollTop = msgBox.scrollHeight;
}

async function sendChat() {
  const me = getMe(); const peer = (appState.accounts || new Array()).find(a => Number(a.id) === Number(activeChatUserId));
  const inp = document.getElementById('chat-input'); const txt = (inp?.value || '').trim();
  if (!me || !peer || !txt) return;
  inp.value = ''; const d = new Date(); const ts = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const ck = getDmKey(me.id, peer.id);
  appState.chats = appState.chats || {}; appState.chats[ck] = appState.chats[ck] || new Array();
  appState.chats[ck].push({ sender: 'me', sender_id: me.id, text: txt, time: ts, date: 'Сегодня' });
  renderChat();

  const st = appState.settings || {};
  if (!st.api_key) {
    appState.chats[ck].push({ sender: 'them', sender_id: peer.id, text: '(Укажи API-ключ в Настройках, чтобы сим ответил!)', time: ts });
    renderChat(); await saveAndPushCloud(); return;
  }
  const typEl = document.getElementById('typing-indicator'); if (typEl) typEl.textContent = `✍️ ${peer.account_name} печатает...`;
  const traits = (peer.traits || new Array()).join(', ') || 'обычный характер';
  const worldLore = st.world_lore ? `Общий сюжет городка: ${st.world_lore}. ` : '';
  const chatLore = (appState.chat_lores && appState.chat_lores[ck]) ? `Контекст переписки: ${appState.chat_lores[ck]}. ` : '';
  const sysPrompt = `Ты персонаж The Sims 4: ${peer.account_name}. Город: ${peer.city || 'Виллоу Крик'}. Черты: ${traits}. О себе: ${peer.bio || ''}. Роль: ${peer.ai_prompt || ''}. ${worldLore}${chatLore}Собеседник: ${me.account_name}. Отвечай живо (1-3 предложения) от первого лица в стиле соцсетей 2007 года.`;
  const recentMsgs = appState.chats[ck].slice(-6).map(m => ({ role: (m.sender_id ? Number(m.sender_id) === Number(me.id) : m.sender === 'me') ? 'user' : 'assistant', content: m.text || '' }));
  try {
    const aiRes = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/ai_chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: st.api_key, provider: st.provider || 'deepseek', messages: new Array({ role: 'system', content: sysPrompt }).concat(recentMsgs) })
    }).then(r => r.json());
    const replyTxt = (aiRes && aiRes.ok && aiRes.reply) ? aiRes.reply : `(Ошибка ИИ: ${aiRes?.error || 'нет ответа'})`;
    const d2 = new Date(); const ts2 = String(d2.getHours()).padStart(2, '0') + ':' + String(d2.getMinutes()).padStart(2, '0');
    appState.chats[ck].push({ sender: 'them', sender_id: peer.id, text: replyTxt, time: ts2, date: 'Сегодня' });
  } catch (e) {
    appState.chats[ck].push({ sender: 'them', sender_id: peer.id, text: '(Сервер Render просыпается, напиши ещё раз через 15 сек)', time: ts });
  } finally {
    if (typEl) typEl.textContent = ''; renderChat(); await saveAndPushCloud();
  }
}

function openNewChatModal() {
  const me = getMe(); if (!me) return;
  const box = document.getElementById('new-chat-contacts-list'); box.innerHTML = '';
  (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id)).forEach(u => {
    box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => { closeModals(); activeChatUserId = u.id; renderChat(); } }, new Array(
      el('div', { style: 'display:flex;align-items:center;gap:8px;' }, new Array(renderMiniAva(u, 32), el('div', {}, new Array(el('b', { text: u.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: u.username }))))),
      el('span', { className: 'pill-btn primary', style: 'padding:3px 9px;', text: 'Написать' })
    )));
  });
  document.getElementById('modal-new-chat').classList.add('show');
}
function openChatLoreModal() {
  const me = getMe(); if (!me || !activeChatUserId) return;
  document.getElementById('chat-lore-input').value = (appState.chat_lores && appState.chat_lores[getDmKey(me.id, activeChatUserId)]) || '';
  document.getElementById('modal-chat-lore').classList.add('show');
}
async function saveChatLore() {
  const me = getMe(); if (!me || !activeChatUserId) return;
  appState.chat_lores = appState.chat_lores || {};
  appState.chat_lores[getDmKey(me.id, activeChatUserId)] = document.getElementById('chat-lore-input').value;
  closeModals(); showPush('✅ Лор чата сохранён!'); await saveAndPushCloud();
}

function toggleStickerDrawer() { const dr = document.getElementById('chat-sticker-drawer'); dr.style.display = (dr.style.display === 'none') ? 'block' : 'none'; if (dr.style.display === 'block') renderStickers(); }
function renderStickers() {
  const me = getMe(); const owned = (me && me.sticker_packs) || new Array('basic');
  const packs = STICKER_PACKS.filter(p => owned.includes(p.id));
  if (!packs.find(p => p.id === activeStickerPackId)) activeStickerPackId = 'basic';
  const tabs = document.getElementById('sticker-pack-tabs'); tabs.innerHTML = '';
  packs.forEach(p => tabs.appendChild(el('button', { className: 'pill-btn' + (p.id === activeStickerPackId ? ' primary' : ''), style: 'padding:2px 7px;font-size:10px;', text: p.name, onClick: () => { activeStickerPackId = p.id; renderStickers(); } })));
  const cur = packs.find(p => p.id === activeStickerPackId) || STICKER_PACKS.at(0);
  const grid = document.getElementById('sticker-grid'); grid.innerHTML = '';
  cur.items.forEach(s => grid.appendChild(el('div', { style: 'font-size:22px;text-align:center;cursor:pointer;padding:3px;', text: s, onClick: () => { document.getElementById('chat-input').value += s; } })));
}

function openStickerShop() {
  const me = getMe(); if (!me) return;
  if (typeof me.simoleons !== 'number') me.simoleons = 1000;
  const owned = me.sticker_packs || new Array('basic');
  document.getElementById('shop-balance').textContent = me.simoleons + ' §';
  const list = document.getElementById('shop-packs-list'); list.innerHTML = '';
  STICKER_PACKS.forEach(p => {
    const rightEl = owned.includes(p.id)
      ? el('span', { style: 'color:#16a34a;font-weight:bold;font-size:11px;', text: '✔ Куплено' })    
      : el('button', { className: 'pill-btn primary', text: `${p.price} §`, onClick: () => buyPack(p.id, p.price) });
    list.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(
      el('div', {}, new Array(el('b', { text: p.name }), el('div', { style: 'font-size:15px;', text: p.items.slice(0, 6).join(' ') }))),
      rightEl
    )));
  });
  document.getElementById('modal-shop').classList.add('show');
}
async function buyPack(id, price) {
  const me = getMe(); if (!me || (me.simoleons || 1000) < price) { showPush('Недостаточно симолеонов!'); return; }
  me.simoleons = (me.simoleons || 1000) - price; me.sticker_packs = me.sticker_packs || new Array('basic'); me.sticker_packs.push(id);
  openStickerShop(); showPush('🎉 Стикерпак куплен!'); await saveAndPushCloud();
}
async function addSimoleons(amt) { const me = getMe(); if (!me) return; me.simoleons = (me.simoleons || 1000) + amt; openStickerShop(); showPush(`💰 +${amt} §!`); await saveAndPushCloud(); }

function openPasswordBookModal() {
  if (!appState) { try { appState = JSON.parse(localStorage.getItem('kivvi_cached_cloud_state') || 'null'); } catch (e) {} }
  filterPasswordBook(); document.getElementById('modal-passwords').classList.add('show');
}
function filterPasswordBook() {
  const q = (document.getElementById('pwd-search-input')?.value || '').trim().toLowerCase();
  const accs = ((appState && appState.accounts) || new Array()).filter(a => !q || (a.account_name || '').toLowerCase().includes(q) || (a.username || '').toLowerCase().includes(q));
  const box = document.getElementById('modal-pwd-items'); if (!box) return;
  box.innerHTML = '';
  if (!accs.length) { box.textContent = 'Сначала войди в облако'; return; }
  accs.forEach(a => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => switchActiveSimById(a.id) }, new Array(
    el('div', { style: 'display:flex;align-items:center;gap:8px;' }, new Array(
      renderMiniAva(a, 32),
      el('div', {}, new Array(
        el('b', { text: a.account_name + ' ' }),
        el('span', { style: 'font-size:10px;color:var(--sims-blue);', text: a.username }),
        el('div', { style: 'font-size:10px;color:var(--text-muted);', text: `Логин: ${a.login} • Пароль: ${a.password}` })
      ))
    )),
    el('button', { className: 'pill-btn primary', style: 'padding:3px 9px;', text: 'Выбрать' })
  ))));
}
async function switchActiveSimById(id) {
  if (!appState) return;
  appState.current_user = Number(id); viewedProfileId = Number(id); activeChatUserId = null; closeModals();
  if (document.getElementById('screen-login').style.display !== 'none') enterWorkspace(); else renderAll();
  const me = getMe(); if (me) showPush(`👤 Активный сим: ${me.account_name}`); await saveAndPushCloud();
}

function renderSettings() {
  if (!appState) return;
  const s = appState.settings || {}; const u = getCloudUser();
  document.getElementById('cloud-user-status').textContent = u ? `✅ Подключено к облаку: ${u.email}` : 'Не подключено';
  const sel = document.getElementById('mobile-sim-switcher');
  if (sel && appState.accounts) {
    sel.innerHTML = '';
    appState.accounts.forEach(a => {
      const opt = el('option', { value: a.id, text: `${a.account_name} (${a.username})` });
      if (Number(a.id) === Number(appState.current_user)) opt.selected = true;
      sel.appendChild(opt);
    });
  }
  document.getElementById('set-provider').value = s.provider || 'deepseek';
  document.getElementById('set-api-key').value = s.api_key || '';
  document.getElementById('set-world-lore').value = s.world_lore || '';
  const me = getMe(); if (me) document.getElementById('set-sim-prompt').value = me.ai_prompt || '';
}
async function saveAllSettings() {
  if (!appState) return;
  appState.settings = appState.settings || {};
  appState.settings.provider = document.getElementById('set-provider').value;
  appState.settings.api_key = document.getElementById('set-api-key').value.trim();
  appState.settings.world_lore = document.getElementById('set-world-lore').value.trim();
  const me = getMe(); if (me) me.ai_prompt = document.getElementById('set-sim-prompt').value.trim();
  showPush('✅ Настройки сохранены!'); await saveAndPushCloud();
}

function openSearchModal(val) { const inp = document.getElementById('global-search-input'); if (inp && typeof val === 'string') inp.value = val; runGlobalSearch(); document.getElementById('modal-search').classList.add('show'); }
function runGlobalSearch() {
  const q = (document.getElementById('global-search-input')?.value || '').trim().toLowerCase();
  const box = document.getElementById('global-search-results'); if (!box || !appState) return;
  box.innerHTML = '';
  const users = (appState.accounts || new Array()).filter(u => !q || (u.account_name || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q));
  if (!users.length) { box.textContent = 'Ничего не найдено'; return; }
  users.forEach(u => box.appendChild(el('div', { className: 'contact-item', onClick: () => { closeModals(); openSimProfile(u.id); } }, new Array(
    renderMiniAva(u, 32), el('div', {}, new Array(el('b', { text: u.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: u.username })))
  ))));
}

function applyTheme(t, skipSave = false) {
  currentTheme = t || 'default'; localStorage.setItem('kivvi_theme', currentTheme);
  document.body.classList.remove('theme-default', 'theme-dark', 'theme-pink', 'theme-neon', 'theme-leopard');
  document.body.classList.add('theme-' + currentTheme);
  if (!skipSave && appState) { const me = getMe(); if (me) me.theme = currentTheme; saveAndPushCloud(); }
}
function cycleTheme() { const order = new Array('default', 'pink', 'neon', 'leopard', 'dark'); applyTheme(order.at((order.indexOf(currentTheme) + 1) % order.length)); showPush('🎨 Тема изменена'); }

window.addEventListener('DOMContentLoaded', () => {
  buildMobileUI();
  applyTheme(currentTheme, true);
  try { const cached = localStorage.getItem('kivvi_cached_cloud_state'); if (cached) appState = JSON.parse(cached); } catch (e) {}
  if (getCloudUser() && appState && Array.isArray(appState.accounts) && appState.accounts.length > 0) {
    enterWorkspace();
    forceCloudSync(true);
  }
});      
