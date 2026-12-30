const KIVVI_CLOUD_URL = atob("aHR0cHM6Ly9raXZ2aS10azl6Lm9ucmVuZGVyLmNvbQ==");
let appState = null, viewedProfileId = null, activeChatUserId = null;
let feedFilter = 'all', currentFriendsTab = 'friends', activeStickerPackId = 'basic';
let currentTheme = localStorage.getItem('kivvi_theme') || 'default', pendingPostImage = '', pushTimer = null;
let isSyncing = false;

const STICKER_PACKS = new Array(
  { id: 'basic', name: 'Базовый 2007', price: 0, items: new Array('😊','😂','😍','😎','😭','😡','👍','❤️','🔥','🎉','💎','👻') },
  { id: 'plumbob', name: 'Пламбоб', price: 150, items: new Array('💚','💛','🧡','❤️','💜','💙','✨','⚡','🍀','🌟','👑','💫') },
  { id: 'vampire', name: 'Вампиры', price: 200, items: new Array('🧛','🦇','⚰️','🕯️','🌙','🩸','🥀','🕷️','🔮','🐺','💀','🏰') },
  { id: 'party', name: 'Тусовка', price: 250, items: new Array('🍸','🥂','🍾','🍕','🎤','🎧','💃','🕺','📸','🚖','🛍️','🎸') }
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

function showPush(t) {
  const b = document.getElementById('push-toast'), x = document.getElementById('push-text');
  if (!b || !x) return;
  x.textContent = t; b.classList.add('show');
  clearTimeout(pushTimer); pushTimer = setTimeout(() => b.classList.remove('show'), 3500);
}
function closeModals() { document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('show')); }
function getCloudUser() { try { return JSON.parse(localStorage.getItem('kivvi_cloud_user') || 'null'); } catch (e) { return null; } }
function getDmKey(a, b) { return Math.min(Number(a), Number(b)) + '_' + Math.max(Number(a), Number(b)); }
function getMe() { return (appState && Array.isArray(appState.accounts)) ? (appState.accounts.find(a => Number(a.id) === Number(appState.current_user)) || appState.accounts.at(0)) : null; }
function renderMiniAva(u, s = 34) {
  const d = el('div', { className: 'mini-ava', style: `width:${s}px;height:${s}px;` });
  if (u && u.avatar) d.appendChild(el('img', { src: u.avatar }));
  else d.textContent = ((u && u.account_name) || '?').charAt(0).toUpperCase();
  return d;
}

async function loginCloud() {
  const email = (document.getElementById('cloud-email')?.value || '').trim().toLowerCase();
  const pass = (document.getElementById('cloud-pass')?.value || '').trim();
  const st = document.getElementById('login-status');
  if (!email || !pass) { showPush('⚠️ Введите Email и пароль от облака!'); return; }
  const u = { google_id: btoa(unescape(encodeURIComponent(email + '::' + pass))), email: email, name: email.split('@').at(0) };
  localStorage.setItem('kivvi_cloud_user', JSON.stringify(u));
  if (st) st.textContent = '⏳ Подключаемся к облаку Render...';
  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(u) }).then(r => r.json());
    if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      appState = res.data;
      if (!appState.current_user) appState.current_user = appState.accounts.at(0).id;
      localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
      if (st) st.textContent = '';
      enterWorkspace(); showPush(`✅ Загружено симов: ${appState.accounts.length}`);
    } else if (st) st.textContent = '⚠️ В облаке пусто. Нажми «Синхронизировать сейчас» в Kivvi на ПК.';
  } catch (e) { if (st) st.textContent = '⏳ Сервер Render просыпается — нажми ещё раз через 15 сек!'; }
}

async function forceCloudSync(silent = false) {
  const u = getCloudUser(); if (!u || !u.google_id || isSyncing) return;
  isSyncing = true;
  if (!silent) showPush('🔄 Синхронизируем с ПК...');
  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(u) }).then(r => r.json());
    if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      const oldJson = JSON.stringify(appState || {});
      const keep = appState ? appState.current_user : res.data.current_user;
      if (keep && res.data.accounts.some(a => Number(a.id) === Number(keep))) res.data.current_user = keep;
      const newJson = JSON.stringify(res.data);
      const remoteTs = Number(res.data.updated_at || 0);
      const localTs = Number((appState && appState.updated_at) || 0);
      if (remoteTs > localTs) {
        appState = res.data;
        localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
        const activeEl = document.activeElement;
        if (!activeEl || (activeEl.tagName !== 'INPUT' && activeEl.tagName !== 'TEXTAREA' && activeEl.tagName !== 'SELECT')) renderAll();
      }
      if (!silent) showPush('✅ Синхронизировано с ПК!');
    }
  } catch (e) { if (!silent) showPush('⏳ Облако просыпается, попробуй через 15 сек'); }
  finally { isSyncing = false; }
}

async function saveAndPushCloud() {
  if (!appState) return;
  appState.updated_at = Date.now();
  localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
  const u = getCloudUser(); if (!u || !u.google_id) return;
  try {
    await fetch(`${KIVVI_CLOUD_URL}/api/cloud/sync_push`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ google_id: u.google_id, data: appState })
    });
  } catch (e) {}
}

function logoutCloud() {
  localStorage.removeItem('kivvi_cloud_user'); localStorage.removeItem('kivvi_cached_cloud_state'); appState = null;
  document.getElementById('main-workspace').style.display = 'none';
  document.getElementById('screen-login').style.display = 'flex';
  showPush('☁️ Вы вышли из облака');
}
function enterWorkspace() {
  document.getElementById('screen-login').style.display = 'none';
  document.getElementById('main-workspace').style.display = 'flex';
  const me = getMe();
  if (me) { viewedProfileId = me.id; if (me.theme) applyTheme(me.theme, true); }
  renderAll(); switchView('feed');
}
function updateSidebarActive(key) {
  document.querySelectorAll('.left-sidebar .pill-btn').forEach(b => b.classList.remove('primary'));
  const elBtn = document.getElementById('snav-' + key);
  if (elBtn) elBtn.classList.add('primary');
}
function switchView(v) {
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
  const t = document.getElementById('view-' + v); if (t) t.classList.add('active');
  if (v === 'friends') updateSidebarActive(currentFriendsTab === 'followers' ? 'followers' : (currentFriendsTab === 'blocked' ? 'blocked' : 'friends'));
  else updateSidebarActive(v);
  renderAll();
}
function openMyProfile() { const me = getMe(); if (me) viewedProfileId = me.id; switchView('profile'); }
function openSimProfile(id) { viewedProfileId = Number(id); switchView('profile'); }
function renderAll() {
  if (!appState) return;
  const me = getMe();
  const inReqs = (me && Array.isArray(me.friend_requests_in)) ? me.friend_requests_in : new Array();
  const navBtn = document.getElementById('snav-friends');
  if (navBtn) navBtn.textContent = inReqs.length ? `Мои друзья (+${inReqs.length})` : 'Мои друзья';
  renderFeed(); renderProfile(); renderSimsList(); renderFriendsPage(); renderChat(); renderSettings();
}
function setFeedFilter(f, btn) {
  feedFilter = f;
  if (btn && btn.parentElement) { btn.parentElement.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active')); btn.classList.add('active'); }
  renderFeed();
}
function handlePostPhoto(ev) {
  const file = ev.target.files && ev.target.files.item(0); if (!file) return;
  const r = new FileReader();
  r.onload = e => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'), s = Math.min(1, 640 / img.width);
      c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      pendingPostImage = c.toDataURL('image/jpeg', 0.8);
      document.getElementById('feed-photo-status').textContent = '📎 Фото готово';
      document.getElementById('prof-photo-status').textContent = '📎 Фото готово';
    };
    img.src = e.target.result;
  };
  r.readAsDataURL(file); ev.target.value = '';
}
async function publishPost(src) {
  const me = getMe(); if (!me) return;
  const tEl = document.getElementById(src === 'feed' ? 'feed-post-title' : 'prof-post-title');
  const xEl = document.getElementById(src === 'feed' ? 'feed-post-text' : 'prof-post-text');
  const txt = (xEl?.value || '').trim(); if (!txt && !pendingPostImage) { showPush('Напиши текст или прикрепи фото!'); return; }
  const maxId = (appState.posts || new Array()).reduce((m, p) => Math.max(m, Number(p.id) || 0), 100);
  appState.posts = appState.posts || new Array();
  appState.posts.unshift({ id: maxId + 1, author_id: me.id, author_name: me.account_name, username: me.username, title: (tEl?.value || '').trim() || 'Запись', text: txt, image: pendingPostImage || '', liked_by: new Array(), comments: new Array() });
  if (tEl) tEl.value = ''; if (xEl) xEl.value = ''; pendingPostImage = '';
  document.getElementById('feed-photo-status').textContent = ''; document.getElementById('prof-photo-status').textContent = '';
  renderAll(); showPush('✅ Опубликовано и отправлено в облако!'); await saveAndPushCloud();
}

function openLikesModal(postId) {
  const p = (appState.posts || new Array()).find(x => Number(x.id) === Number(postId));
  const box = document.getElementById('modal-likes-list'); if (!p || !box) return;
  box.innerHTML = '';
  const ids = p.liked_by || new Array();
  const likers = (appState.accounts || new Array()).filter(a => ids.includes(a.id));
  if (!likers.length) box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:12px;font-size:12px;', text: 'Пока никто не поставил лайк' }));
  else likers.forEach(u => box.appendChild(el('div', { className: 'contact-item', onClick: () => { closeModals(); openSimProfile(u.id); } }, new Array(renderMiniAva(u, 32), el('div', {}, new Array(el('b', { text: u.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: u.username })))))));
  document.getElementById('modal-likes').classList.add('show');
}

function buildPostNode(p) {
  const me = getMe(), likes = p.liked_by || new Array(), isLiked = me && likes.includes(me.id);
  const author = (appState.accounts || new Array()).find(a => Number(a.id) === Number(p.author_id));
  const head = new Array(renderMiniAva(author, 32), el('div', {}, new Array(el('div', { style: 'font-weight:bold;font-size:12.5px;', text: p.author_name }), el('div', { style: 'font-size:10.5px;color:var(--sims-blue);', text: p.username }))));
  if (me && Number(p.author_id) === Number(me.id)) head.push(el('button', { className: 'pill-btn', style: 'margin-left:auto;padding:2px 7px;font-size:10px;color:#E53E3E;', text: '🗑️', onClick: e => { e.stopPropagation(); deletePost(p.id); } }));
  const kids = new Array(
    el('div', { style: 'display:flex;align-items:center;gap:8px;margin-bottom:6px;cursor:pointer;', onClick: () => openSimProfile(p.author_id) }, head),
    el('div', { style: 'font-weight:bold;font-size:12px;color:var(--sims-dark-blue);margin-bottom:3px;', text: p.title }),
    el('div', { style: 'font-size:12.5px;line-height:1.4;', text: p.text })
  );
  if (p.image) kids.push(el('img', { src: p.image, style: 'width:100%;max-height:240px;object-fit:cover;border-radius:8px;margin-top:6px;' }));
  (p.comments || new Array()).forEach(c => kids.push(el('div', { style: 'background:var(--sims-light-blue);padding:4px 8px;border-radius:7px;font-size:11px;margin-top:4px;' }, new Array(el('b', { text: c.author + ': ' }), c.text))));
  const cInp = el('input', { type: 'text', placeholder: 'Комментарий...', style: 'flex:1;min-width:0;padding:5px 9px;border-radius:12px;border:1px solid var(--sims-border);background:var(--inner-bg);color:var(--text-main);font-size:11px;' });
  kids.push(el('div', { style: 'display:flex;align-items:center;gap:5px;margin-top:8px;' }, new Array(
    el('button', { className: 'pill-btn' + (isLiked ? ' primary' : ''), style: 'padding:3px 9px;font-size:11px;', text: `❤️ ${likes.length}`, onClick: () => toggleLike(p.id) }),
    el('button', { className: 'pill-btn', style: 'padding:3px 8px;font-size:10.5px;', text: '👥 Кто', onClick: () => openLikesModal(p.id) }),
    cInp, el('button', { className: 'pill-btn primary', style: 'padding:4px 9px;font-size:11px;', text: '➤', onClick: () => submitComment(p.id, cInp) })
  )));
  return el('div', { className: 'post-card' }, kids);
}
async function toggleLike(id) {
  const me = getMe(), p = (appState.posts || new Array()).find(x => Number(x.id) === Number(id)); if (!me || !p) return;
  p.liked_by = p.liked_by || new Array();
  p.liked_by = p.liked_by.includes(me.id) ? p.liked_by.filter(x => x !== me.id) : p.liked_by.concat(me.id);
  renderAll(); await saveAndPushCloud();
}
async function submitComment(id, inp) {
  const me = getMe(), txt = (inp?.value || '').trim(), p = (appState.posts || new Array()).find(x => Number(x.id) === Number(id));
  if (!me || !p || !txt) return;
  p.comments = p.comments || new Array(); p.comments.push({ author_id: me.id, author: me.account_name, text: txt });
  inp.value = ''; renderAll(); await saveAndPushCloud();
}
async function deletePost(id) { appState.posts = (appState.posts || new Array()).filter(p => Number(p.id) !== Number(id)); renderAll(); showPush('Пост удалён'); await saveAndPushCloud(); }

function renderFeed() {
  const me = getMe();
  const sugWrap = document.getElementById('feed-suggestions-wrap'), sugList = document.getElementById('feed-suggestions-list');
  if (me && sugWrap && sugList) {
    const friends = me.friends || new Array(), outReqs = me.friend_requests_out || new Array(), blocked = me.blocked || new Array();
    const candidates = (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id) && !friends.includes(a.id) && !blocked.includes(a.id));
    sugList.innerHTML = '';
    if (!candidates.length) sugWrap.style.display = 'none';
    else {
      sugWrap.style.display = 'block';
      candidates.slice(0, 8).forEach(u => {
        const sent = outReqs.includes(u.id);
        sugList.appendChild(el('div', { className: 'friend-tile', style: 'min-width:105px;flex-shrink:0;padding:6px;' }, new Array(
          el('div', { style: 'display:flex;justify-content:center;cursor:pointer;', onClick: () => openSimProfile(u.id) }, new Array(renderMiniAva(u, 32))),
          el('div', { style: 'margin-top:3px;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: u.first_name || u.account_name.split(' ').at(0) }),
          el('button', { className: 'pill-btn' + (sent ? '' : ' primary'), style: 'margin-top:4px;padding:2px 7px;font-size:9.5px;width:100%;', text: sent ? '⏳ Отправлено' : '➕ В друзья', onClick: () => sendFriendRequest(u.id) })
        )));
      });
    }
  }
  let posts = appState.posts || new Array();
  if (feedFilter === 'friends' && me) posts = posts.filter(p => Number(p.author_id) === Number(me.id) || (me.friends || new Array()).includes(p.author_id));
  else if (feedFilter === 'subs' && me) posts = posts.filter(p => Number(p.author_id) === Number(me.id) || (me.subscriptions || new Array()).includes(p.author_id));
  const box = document.getElementById('feed-posts-list'); if (!box) return; box.innerHTML = '';
  if (!posts.length) box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:16px;font-size:12px;', text: 'В ленте пока пусто' }));
  else posts.forEach(p => box.appendChild(buildPostNode(p)));

  const evBox = document.getElementById('feed-events-list');
  if (evBox) {
    evBox.innerHTML = '';
    const events = (Array.isArray(appState.events) && appState.events.length) ? appState.events : new Array(
      { title: '🎉 Городская вечеринка', place: 'Паб "У Пеппер"', status: 'Активно / Скоро' },
      { title: '🎪 Фестиваль в Сан-Мишуно', place: 'Площадь специй', status: 'Активно / Скоро' }
    );
    events.slice(0, 5).forEach(ev => {
      evBox.appendChild(el('div', { className: 'event-card' }, new Array(
        el('div', { style: 'font-weight:bold;font-size:11.5px;color:var(--sims-dark-blue);word-break:break-word;', text: ev.title || ev.name || 'Событие' }),
        el('div', { style: 'font-size:10px;color:var(--text-muted);margin:3px 0 6px;', text: `${ev.place || ev.location || 'Виллоу Крик'} • ${ev.status || 'Активно / Скоро'}` }),
        el('button', { className: 'pill-btn primary', style: 'width:100%;padding:4px 8px;font-size:10.5px;', text: 'Перейти →', onClick: () => showPush(`📍 Событие: ${ev.title || ev.name || 'Мероприятие'}`) })
      )));
    });
  }
  const topBox = document.getElementById('feed-top-users');
  if (topBox) {
    topBox.innerHTML = '';
    const counts = {};
    (appState.posts || new Array()).forEach(p => { counts[p.author_id] = (counts[p.author_id] || 0) + 1; });
    const ranked = (appState.accounts || new Array()).slice().sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0)).slice(0, 5);
    ranked.forEach((u, idx) => {
      const c = counts[u.id] || 0;
      topBox.appendChild(el('div', { style: 'display:flex;justify-content:space-between;align-items:center;font-size:11px;cursor:pointer;', onClick: () => openSimProfile(u.id) }, new Array(
        el('span', { style: 'font-weight:bold;', text: `${idx + 1}. ${u.account_name} ${idx === 0 ? '👑' : '⭐'}` }),
        el('span', { style: 'color:var(--sims-blue);font-weight:bold;', text: `${c} п.` })
      )));
    });
  }
}

function renderProfile() {
  const accs = appState.accounts || new Array(); if (!accs.length) return;
  const u = accs.find(a => Number(a.id) === Number(viewedProfileId)) || getMe(), me = getMe(), isMe = me && Number(u.id) === Number(me.id);
  document.getElementById('prof-acc-name').textContent = u.account_name; document.getElementById('prof-username').textContent = u.username;
  document.getElementById('prof-quote').textContent = u.quote || 'В сети Kivvi 2007';
  const parts = (u.account_name || '').trim().split(/\s+/);
  document.getElementById('prof-fname').textContent = u.first_name || parts.at(0) || '-';
  document.getElementById('prof-lname').textContent = u.last_name || parts.slice(1).join(' ') || '-';
  document.getElementById('prof-age').textContent = u.age || 'Молодой'; document.getElementById('prof-city').textContent = u.city || 'Виллоу Крик';
  document.getElementById('prof-rel').textContent = u.relationship || 'Свободен(а)'; document.getElementById('prof-bio').textContent = u.bio || '...';
  const pBox = document.getElementById('prof-photo-box'); pBox.innerHTML = '';
  if (u.avatar) pBox.appendChild(el('img', { src: u.avatar })); else pBox.textContent = 'Нет фото';
  const tBox = document.getElementById('prof-traits-box'); tBox.innerHTML = '';
  (Array.isArray(u.traits) ? u.traits : new Array()).forEach(tn => { const f = SIMS4_TRAITS.find(x => x.name === tn); tBox.appendChild(el('div', { className: 'trait-box', title: tn, text: f ? f.icon : '✨' })); });
  document.getElementById('btn-edit-prof').style.display = isMe ? 'inline-flex' : 'none';
  document.getElementById('my-post-composer').style.display = isMe ? 'block' : 'none';
  document.getElementById('other-actions-row').style.display = isMe ? 'none' : 'flex';
  if (!isMe && me) {
    const isFr = (me.friends || new Array()).includes(u.id);
    const isSent = (me.friend_requests_out || new Array()).includes(u.id);
    const isIn = (me.friend_requests_in || new Array()).includes(u.id);
    const fBtn = document.getElementById('btn-prof-friend');
    if (fBtn) fBtn.textContent = isFr ? '💔 Удалить из друзей' : (isIn ? '✅ Принять заявку' : (isSent ? '⏳ Заявка отправлена' : '➕ В друзья'));
    const sBtn = document.getElementById('btn-prof-sub');
    if (sBtn) sBtn.textContent = (me.subscriptions || new Array()).includes(u.id) ? '✔ Вы подписаны' : '⭐ Подписаться';
    const bBtn = document.getElementById('btn-prof-block');
    if (bBtn) bBtn.textContent = (me.blocked || new Array()).includes(u.id) ? '🔓 Разблокировать' : '🚫 В ЧС';
  }
  const fGrid = document.getElementById('prof-friends-grid'); fGrid.innerHTML = '';
  const fr = accs.filter(a => (u.friends || new Array()).includes(a.id));
  fr.forEach(f => fGrid.appendChild(el('div', { className: 'friend-tile', onClick: () => openSimProfile(f.id) }, new Array(el('div', { style: 'display:flex;justify-content:center;' }, new Array(renderMiniAva(f, 34))), el('div', { style: 'margin-top:4px;', text: f.first_name || f.account_name.split(' ').at(0) })))));
  const pList = document.getElementById('profile-posts-list'); pList.innerHTML = '';
  (appState.posts || new Array()).filter(p => Number(p.author_id) === Number(u.id)).forEach(p => pList.appendChild(buildPostNode(p)));
}

function startChatWithViewed() { if (viewedProfileId) { activeChatUserId = Number(viewedProfileId); switchView('chat'); } }
async function sendFriendRequest(targetId) {
  const me = getMe(), target = (appState.accounts || new Array()).find(a => Number(a.id) === Number(targetId));
  if (!me || !target || me.id === target.id) return;
  me.friends = me.friends || new Array(); me.friend_requests_out = me.friend_requests_out || new Array(); me.friend_requests_in = me.friend_requests_in || new Array();
  target.friends = target.friends || new Array(); target.friend_requests_in = target.friend_requests_in || new Array();
  if (me.friends.includes(target.id)) {
    me.friends = me.friends.filter(x => x !== target.id);
    target.friends = target.friends.filter(x => x !== me.id);
    showPush('Удалён из друзей');
  } else if (me.friend_requests_in.includes(target.id)) {
    await acceptFriendRequest(target.id); return;
  } else if (me.friend_requests_out.includes(target.id)) {
    me.friend_requests_out = me.friend_requests_out.filter(x => x !== target.id);
    target.friend_requests_in = target.friend_requests_in.filter(x => x !== me.id);
    showPush('Заявка отменена');
  } else {
    me.friend_requests_out.push(target.id);
    if (!target.friend_requests_in.includes(me.id)) target.friend_requests_in.push(me.id);
    showPush(`📩 Заявка отправлена: ${target.account_name}`);
  }
  renderAll(); await saveAndPushCloud();
}
async function acceptFriendRequest(fromId) {
  const me = getMe(), sender = (appState.accounts || new Array()).find(a => Number(a.id) === Number(fromId));
  if (!me || !sender) return;
  me.friend_requests_in = (me.friend_requests_in || new Array()).filter(x => x !== sender.id);
  sender.friend_requests_out = (sender.friend_requests_out || new Array()).filter(x => x !== me.id);
  me.friends = me.friends || new Array(); if (!me.friends.includes(sender.id)) me.friends.push(sender.id);
  sender.friends = sender.friends || new Array(); if (!sender.friends.includes(me.id)) sender.friends.push(me.id);
  renderAll(); showPush(`🎉 Вы теперь друзья с ${sender.account_name}!`); await saveAndPushCloud();
}
async function declineFriendRequest(fromId) {
  const me = getMe(), sender = (appState.accounts || new Array()).find(a => Number(a.id) === Number(fromId));
  if (!me) return;
  me.friend_requests_in = (me.friend_requests_in || new Array()).filter(x => x !== Number(fromId));
  if (sender) sender.friend_requests_out = (sender.friend_requests_out || new Array()).filter(x => x !== me.id);
  renderAll(); showPush('Заявка отклонена'); await saveAndPushCloud();
}
async function toggleRelation(act) {
  const me = getMe(), tid = Number(viewedProfileId); if (!me || !tid || me.id === tid) return;
  if (act === 'friend') { await sendFriendRequest(tid); return; }
  me.subscriptions = me.subscriptions || new Array(); me.blocked = me.blocked || new Array();
  if (act === 'subscribe') { me.subscriptions = me.subscriptions.includes(tid) ? me.subscriptions.filter(x => x !== tid) : me.subscriptions.concat(tid); showPush('Подписка обновлена'); }
  else if (act === 'block') { me.blocked = me.blocked.includes(tid) ? me.blocked.filter(x => x !== tid) : me.blocked.concat(tid); showPush('Чёрный список обновлён'); }
  renderAll(); await saveAndPushCloud();
}      
function openEditProfileModal() {
  const me = getMe(); if (!me) return;
  document.getElementById('edit-first-name').value = me.first_name || ''; document.getElementById('edit-last-name').value = me.last_name || '';
  document.getElementById('edit-username').value = me.username || ''; document.getElementById('edit-quote').value = me.quote || '';
  document.getElementById('edit-city').value = me.city || ''; document.getElementById('edit-rel').value = me.relationship || '';
  document.getElementById('edit-bio').value = me.bio || ''; document.getElementById('modal-edit-prof').classList.add('show');
}
async function saveProfileEdit() {
  const me = getMe(); if (!me) return;
  me.first_name = document.getElementById('edit-first-name').value.trim(); me.last_name = document.getElementById('edit-last-name').value.trim();
  if (me.first_name || me.last_name) me.account_name = (me.first_name + ' ' + me.last_name).trim();
  let un = document.getElementById('edit-username').value.trim(); if (un && !un.startsWith('@')) un = '@' + un; if (un) me.username = un;
  me.quote = document.getElementById('edit-quote').value; me.city = document.getElementById('edit-city').value;
  me.relationship = document.getElementById('edit-rel').value; me.bio = document.getElementById('edit-bio').value;
  closeModals(); renderAll(); showPush('✅ Профиль обновлён!'); await saveAndPushCloud();
}
function renderSimsList() {
  const box = document.getElementById('all-sims-list'); if (!box) return; box.innerHTML = '';
  (appState.accounts || new Array()).forEach(a => box.appendChild(el('div', { className: 'friend-tile', style: 'padding:10px;', onClick: () => openSimProfile(a.id) }, new Array(el('div', { style: 'display:flex;justify-content:center;' }, new Array(renderMiniAva(a, 42))), el('div', { style: 'margin-top:5px;font-size:12px;', text: a.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: a.city || 'Виллоу Крик' })))));
}
function setFriendsTab(tab) {
  currentFriendsTab = tab;
  new Array('friends','followers','subs','blocked').forEach(t => { const b = document.getElementById('ftab-' + t); if (b) b.className = (t === tab) ? 'pill-btn primary' : 'pill-btn'; });
  updateSidebarActive(tab === 'followers' ? 'followers' : (tab === 'blocked' ? 'blocked' : 'friends'));
  renderFriendsPage();
}
function renderFriendsPage() {
  const me = getMe(), box = document.getElementById('friends-center-list'); if (!me || !box) return; box.innerHTML = '';
  const titles = { friends: 'Мои друзья', followers: 'Подписчики', subs: 'Мои подписки', blocked: 'Чёрный список' };
  const tEl = document.getElementById('friends-center-title'); if (tEl) tEl.textContent = titles[currentFriendsTab] || 'Мои друзья';
  let ids = me.friends || new Array();
  if (currentFriendsTab === 'subs') ids = me.subscriptions || new Array();
  else if (currentFriendsTab === 'blocked') ids = me.blocked || new Array();
  else if (currentFriendsTab === 'followers') ids = (appState.accounts || new Array()).filter(a => a.id !== me.id && (a.subscriptions || new Array()).includes(me.id)).map(a => a.id);
  const users = (appState.accounts || new Array()).filter(a => ids.includes(a.id));
  if (!users.length) box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:16px;font-size:12px;', text: 'В этом разделе пока никого нет' }));
  else users.forEach(u => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => openSimProfile(u.id) }, new Array(el('div', { style: 'display:flex;align-items:center;gap:8px;' }, new Array(renderMiniAva(u, 34), el('div', {}, new Array(el('b', { text: u.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: u.username }))))), el('button', { className: 'pill-btn', text: '💬 Чат', onClick: e => { e.stopPropagation(); activeChatUserId = u.id; switchView('chat'); } })))));

  const inBox = document.getElementById('friends-in-requests'), outBox = document.getElementById('friends-out-requests');
  const inIds = me.friend_requests_in || new Array(), outIds = me.friend_requests_out || new Array();
  const inTitle = document.getElementById('req-in-title'); if (inTitle) inTitle.textContent = `📩 Входящие заявки (${inIds.length})`;
  const outTitle = document.getElementById('req-out-title'); if (outTitle) outTitle.textContent = `⏳ Отправленные (${outIds.length})`;
  if (inBox) {
    inBox.innerHTML = '';
    const inUsers = (appState.accounts || new Array()).filter(a => inIds.includes(a.id));
    if (!inUsers.length) inBox.appendChild(el('div', { style: 'font-size:11px;color:var(--text-muted);text-align:center;padding:8px;', text: 'Новых заявок нет' }));
    else inUsers.forEach(u => inBox.appendChild(el('div', { className: 'contact-item', style: 'flex-direction:column;align-items:stretch;gap:6px;' }, new Array(
      el('div', { style: 'display:flex;align-items:center;gap:7px;cursor:pointer;', onClick: () => openSimProfile(u.id) }, new Array(renderMiniAva(u, 28), el('b', { style: 'font-size:11.5px;', text: u.account_name }))),
      el('div', { style: 'display:flex;gap:5px;' }, new Array(
        el('button', { className: 'pill-btn primary', style: 'flex:1;padding:3px 6px;font-size:10px;', text: '✅ Принять', onClick: () => acceptFriendRequest(u.id) }),
        el('button', { className: 'pill-btn', style: 'flex:1;padding:3px 6px;font-size:10px;', text: '✖ Отклонить', onClick: () => declineFriendRequest(u.id) })
      ))
    ))));
  }
  if (outBox) {
    outBox.innerHTML = '';
    const outUsers = (appState.accounts || new Array()).filter(a => outIds.includes(a.id));
    if (!outUsers.length) outBox.appendChild(el('div', { style: 'font-size:11px;color:var(--text-muted);text-align:center;padding:8px;', text: 'Нет отправленных заявок' }));
    else outUsers.forEach(u => outBox.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(
      el('span', { style: 'font-size:11px;font-weight:bold;cursor:pointer;', text: u.account_name, onClick: () => openSimProfile(u.id) }),
      el('button', { className: 'pill-btn', style: 'padding:2px 7px;font-size:10px;', text: 'Отменить', onClick: () => sendFriendRequest(u.id) })
    ))));
  }
}
function setFriendsTab(tab) {
  currentFriendsTab = tab;
  new Array('friends','followers','subs','blocked').forEach(t => { const b = document.getElementById('ftab-' + t); if (b) b.className = (t === tab) ? 'pill-btn primary' : 'pill-btn'; });
  updateSidebarActive(tab === 'followers' ? 'followers' : (tab === 'blocked' ? 'blocked' : 'friends'));
  renderFriendsPage();
}

function renderFriendsPage() {
  const me = getMe(), box = document.getElementById('friends-center-list'); if (!me || !box) return; box.innerHTML = '';
  const titles = { friends: 'Мои друзья', followers: 'Подписчики', subs: 'Мои подписки', blocked: 'Чёрный список' };
  const tEl = document.getElementById('friends-center-title'); if (tEl) tEl.textContent = titles[currentFriendsTab] || 'Мои друзья';
  let ids = me.friends || new Array();
  if (currentFriendsTab === 'subs') ids = me.subscriptions || new Array();
  else if (currentFriendsTab === 'blocked') ids = me.blocked || new Array();
  else if (currentFriendsTab === 'followers') ids = (appState.accounts || new Array()).filter(a => a.id !== me.id && (a.subscriptions || new Array()).includes(me.id)).map(a => a.id);
  const users = (appState.accounts || new Array()).filter(a => ids.includes(a.id));
  if (!users.length) box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:16px;font-size:12px;', text: 'В этом разделе пока никого нет' }));
  else users.forEach(u => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => openSimProfile(u.id) }, new Array(el('div', { style: 'display:flex;align-items:center;gap:8px;' }, new Array(renderMiniAva(u, 34), el('div', {}, new Array(el('b', { text: u.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: u.username }))))), el('button', { className: 'pill-btn', text: '💬 Чат', onClick: e => { e.stopPropagation(); activeChatUserId = u.id; switchView('chat'); } })))));

  const inBox = document.getElementById('friends-in-requests'), outBox = document.getElementById('friends-out-requests');
  const inIds = me.friend_requests_in || new Array(), outIds = me.friend_requests_out || new Array();
  const inTitle = document.getElementById('req-in-title'); if (inTitle) inTitle.textContent = `📩 Входящие заявки (${inIds.length})`;
  const outTitle = document.getElementById('req-out-title'); if (outTitle) outTitle.textContent = `⏳ Отправленные (${outIds.length})`;
  if (inBox) {
    inBox.innerHTML = '';
    const inUsers = (appState.accounts || new Array()).filter(a => inIds.includes(a.id));
    if (!inUsers.length) inBox.appendChild(el('div', { style: 'font-size:11px;color:var(--text-muted);text-align:center;padding:8px;', text: 'Новых заявок нет' }));
    else inUsers.forEach(u => inBox.appendChild(el('div', { className: 'contact-item', style: 'flex-direction:column;align-items:stretch;gap:6px;' }, new Array(
      el('div', { style: 'display:flex;align-items:center;gap:7px;cursor:pointer;', onClick: () => openSimProfile(u.id) }, new Array(renderMiniAva(u, 28), el('b', { style: 'font-size:11.5px;', text: u.account_name }))),
      el('div', { style: 'display:flex;gap:5px;' }, new Array(
        el('button', { className: 'pill-btn primary', style: 'flex:1;padding:3px 6px;font-size:10px;', text: '✅ Принять', onClick: () => acceptFriendRequest(u.id) }),
        el('button', { className: 'pill-btn', style: 'flex:1;padding:3px 6px;font-size:10px;', text: '✖ Отклонить', onClick: () => declineFriendRequest(u.id) })
      ))
    ))));
  }
  if (outBox) {
    outBox.innerHTML = '';
    const outUsers = (appState.accounts || new Array()).filter(a => outIds.includes(a.id));
    if (!outUsers.length) outBox.appendChild(el('div', { style: 'font-size:11px;color:var(--text-muted);text-align:center;padding:8px;', text: 'Нет отправленных заявок' }));
    else outUsers.forEach(u => outBox.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(
      el('span', { style: 'font-size:11px;font-weight:bold;cursor:pointer;', text: u.account_name, onClick: () => openSimProfile(u.id) }),
      el('button', { className: 'pill-btn', style: 'padding:2px 7px;font-size:10px;', text: 'Отменить', onClick: () => sendFriendRequest(u.id) })
    ))));
  }
}
function renderChat() {
  const me = getMe(); if (!me) return;
  const chats = appState.chats || {};
  const contacts = (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id) && (Number(a.id) === Number(activeChatUserId) || (Array.isArray(chats[getDmKey(me.id, a.id)]) && chats[getDmKey(me.id, a.id)].length > 0)));
  if (!activeChatUserId && contacts.length) activeChatUserId = contacts.at(0).id;
  const cList = document.getElementById('chat-contact-list'); cList.innerHTML = '';
  contacts.forEach(c => cList.appendChild(el('div', { className: 'contact-item' + (Number(c.id) === Number(activeChatUserId) ? ' active' : ''), onClick: () => { activeChatUserId = c.id; renderChat(); } }, new Array(renderMiniAva(c, 32), el('div', {}, new Array(el('div', { style: 'font-weight:bold;font-size:12px;', text: c.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: c.username })))))));
  const peer = (appState.accounts || new Array()).find(a => Number(a.id) === Number(activeChatUserId));
  const msgBox = document.getElementById('chat-messages'), loreWrap = document.getElementById('chat-lore-btn-wrap'); msgBox.innerHTML = '';
  if (!peer) { document.getElementById('chat-target-name').textContent = 'Выберите чат'; if (loreWrap) loreWrap.style.display = 'none'; return; }
  document.getElementById('chat-target-name').textContent = peer.account_name; document.getElementById('chat-target-user').textContent = peer.username;
  if (loreWrap) loreWrap.style.display = 'block';
  (chats[getDmKey(me.id, peer.id)] || new Array()).forEach(m => {
    const isMe = m.sender_id ? Number(m.sender_id) === Number(me.id) : m.sender === 'me';
    msgBox.appendChild(el('div', { className: 'msg-bubble ' + (isMe ? 'me' : 'them') }, new Array(el('div', { text: m.text || '' }), el('div', { style: 'font-size:9px;opacity:0.65;text-align:right;margin-top:2px;', text: m.time || '' }))));
  });
  msgBox.scrollTop = msgBox.scrollHeight;
}
async function sendChat() {
  const me = getMe(), peer = (appState.accounts || new Array()).find(a => Number(a.id) === Number(activeChatUserId));
  const inp = document.getElementById('chat-input'), txt = (inp?.value || '').trim(); if (!me || !peer || !txt) return;
  inp.value = ''; const d = new Date(), ts = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'), ck = getDmKey(me.id, peer.id);
  appState.chats = appState.chats || {}; appState.chats[ck] = appState.chats[ck] || new Array();
  appState.chats[ck].push({ sender: 'me', sender_id: me.id, text: txt, time: ts, date: 'Сегодня' }); renderChat();
  const st = appState.settings || {};
  if (!st.api_key) { appState.chats[ck].push({ sender: 'them', sender_id: peer.id, text: '(Укажи API-ключ в Настройках!)', time: ts }); renderChat(); await saveAndPushCloud(); return; }
  const typ = document.getElementById('typing-indicator'); if (typ) typ.textContent = `✍️ ${peer.account_name} печатает...`;
  const sys = `Ты персонаж The Sims 4: ${peer.account_name}. Город: ${peer.city || 'Виллоу Крик'}. Черты: ${(peer.traits || new Array()).join(', ')}. О себе: ${peer.bio || ''}. Роль: ${peer.ai_prompt || ''}. ${st.world_lore ? 'Сюжет города: ' + st.world_lore + '. ' : ''}${(appState.chat_lores && appState.chat_lores[ck]) ? 'Контекст чата: ' + appState.chat_lores[ck] + '. ' : ''}Собеседник: ${me.account_name}. Отвечай кратко от первого лица.`;
  const msgs = new Array({ role: 'system', content: sys }).concat(appState.chats[ck].slice(-6).map(m => ({ role: (m.sender_id ? Number(m.sender_id) === Number(me.id) : m.sender === 'me') ? 'user' : 'assistant', content: m.text || '' })));
  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/ai_chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: st.api_key, provider: st.provider || 'deepseek', messages: msgs }) }).then(r => r.json());
    const d2 = new Date(), ts2 = String(d2.getHours()).padStart(2,'0') + ':' + String(d2.getMinutes()).padStart(2,'0');
    appState.chats[ck].push({ sender: 'them', sender_id: peer.id, text: (res && res.ok && res.reply) ? res.reply : `(Ошибка: ${res?.error || 'нет ответа'})`, time: ts2, date: 'Сегодня' });
  } catch (e) { appState.chats[ck].push({ sender: 'them', sender_id: peer.id, text: '(Сервер Render просыпается, напиши через 15 сек)', time: ts }); }
  finally { if (typ) typ.textContent = ''; renderChat(); await saveAndPushCloud(); }
}

function openNewChatModal() {
  const me = getMe(); if (!me) return; const box = document.getElementById('new-chat-contacts-list'); box.innerHTML = '';
  (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id)).forEach(u => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => { closeModals(); activeChatUserId = u.id; renderChat(); } }, new Array(el('div', { style: 'display:flex;align-items:center;gap:8px;' }, new Array(renderMiniAva(u, 32), el('b', { text: u.account_name }))), el('span', { className: 'pill-btn primary', style: 'padding:3px 9px;', text: 'Написать' })))));
  document.getElementById('modal-new-chat').classList.add('show');
}
function openChatLoreModal() { const me = getMe(); if (!me || !activeChatUserId) return; document.getElementById('chat-lore-input').value = (appState.chat_lores && appState.chat_lores[getDmKey(me.id, activeChatUserId)]) || ''; document.getElementById('modal-chat-lore').classList.add('show'); }
async function saveChatLore() { const me = getMe(); if (!me || !activeChatUserId) return; appState.chat_lores = appState.chat_lores || {}; appState.chat_lores[getDmKey(me.id, activeChatUserId)] = document.getElementById('chat-lore-input').value; closeModals(); showPush('✅ Лор сохранён!'); await saveAndPushCloud(); }
function toggleStickerDrawer() { const d = document.getElementById('chat-sticker-drawer'); d.style.display = (d.style.display === 'none') ? 'block' : 'none'; if (d.style.display === 'block') renderStickers(); }
function renderStickers() {
  const me = getMe(), owned = (me && me.sticker_packs) || new Array('basic'), packs = STICKER_PACKS.filter(p => owned.includes(p.id));
  const tabs = document.getElementById('sticker-pack-tabs'); tabs.innerHTML = '';
  packs.forEach(p => tabs.appendChild(el('button', { className: 'pill-btn' + (p.id === activeStickerPackId ? ' primary' : ''), style: 'padding:2px 7px;font-size:10px;', text: p.name, onClick: () => { activeStickerPackId = p.id; renderStickers(); } })));
  const cur = packs.find(p => p.id === activeStickerPackId) || STICKER_PACKS.at(0), grid = document.getElementById('sticker-grid'); grid.innerHTML = '';
  cur.items.forEach(s => grid.appendChild(el('div', { style: 'font-size:22px;text-align:center;cursor:pointer;padding:3px;', text: s, onClick: () => { document.getElementById('chat-input').value += s; } })));
}
function openStickerShop() {
  const me = getMe(); if (!me) return; if (typeof me.simoleons !== 'number') me.simoleons = 1000;
  const owned = me.sticker_packs || new Array('basic'); document.getElementById('shop-balance').textContent = me.simoleons + ' §';
  const list = document.getElementById('shop-packs-list'); list.innerHTML = '';
  STICKER_PACKS.forEach(p => list.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(el('div', {}, new Array(el('b', { text: p.name }), el('div', { style: 'font-size:15px;', text: p.items.slice(0,6).join(' ') }))), owned.includes(p.id) ? el('span', { style: 'color:#16a34a;font-weight:bold;font-size:11px;', text: '✔ Куплено' }) : el('button', { className: 'pill-btn primary', text: `${p.price} §`, onClick: () => buyPack(p.id, p.price) })))));
  document.getElementById('modal-shop').classList.add('show');
}
async function buyPack(id, price) { const me = getMe(); if (!me || (me.simoleons || 1000) < price) return; me.simoleons -= price; me.sticker_packs = (me.sticker_packs || new Array('basic')).concat(id); openStickerShop(); showPush('🎉 Куплено!'); await saveAndPushCloud(); }
async function addSimoleons(a) { const me = getMe(); if (!me) return; me.simoleons = (me.simoleons || 1000) + a; openStickerShop(); showPush(`💰 +${a} §!`); await saveAndPushCloud(); }

function openPasswordBookModal() { if (!appState) { try { appState = JSON.parse(localStorage.getItem('kivvi_cached_cloud_state') || 'null'); } catch (e) {} } filterPasswordBook(); document.getElementById('modal-passwords').classList.add('show'); }
function filterPasswordBook() {
  const q = (document.getElementById('pwd-search-input')?.value || '').trim().toLowerCase();
  const accs = ((appState && appState.accounts) || new Array()).filter(a => !q || (a.account_name || '').toLowerCase().includes(q) || (a.username || '').toLowerCase().includes(q));
  const box = document.getElementById('modal-pwd-items'); if (!box) return; box.innerHTML = '';
  accs.forEach(a => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => switchActiveSimById(a.id) }, new Array(el('div', { style: 'display:flex;align-items:center;gap:8px;' }, new Array(renderMiniAva(a, 32), el('div', {}, new Array(el('b', { text: a.account_name }), el('div', { style: 'font-size:10px;color:var(--text-muted);', text: `${a.login} • ${a.password}` }))))), el('button', { className: 'pill-btn primary', style: 'padding:3px 9px;', text: 'Выбрать' })))));
}
async function switchActiveSimById(id) {
  if (!appState) return; appState.current_user = Number(id); viewedProfileId = Number(id); activeChatUserId = null; closeModals();
  if (document.getElementById('screen-login').style.display !== 'none') enterWorkspace(); else renderAll();
  const me = getMe(); if (me) showPush(`👤 Сим: ${me.account_name}`); await saveAndPushCloud();
}

function renderSettings() {
  if (!appState) return;
  const s = appState.settings || {}, u = getCloudUser();
  document.getElementById('cloud-user-status').textContent = u ? `✅ Облако: ${u.email}` : 'Не подключено';
  const sel = document.getElementById('mobile-sim-switcher');
  if (sel && Array.isArray(appState.accounts)) {
    sel.innerHTML = '';
    appState.accounts.forEach(a => {
      const o = el('option', { value: a.id, text: `${a.account_name} (${a.username})` });
      if (Number(a.id) === Number(appState.current_user)) o.selected = true;
      sel.appendChild(o);
    });
  }
  document.getElementById('set-provider').value = s.provider || 'deepseek';
  document.getElementById('set-api-key').value = s.api_key || '';
  document.getElementById('set-world-lore').value = s.world_lore || '';
  const me = getMe();
  if (me) document.getElementById('set-sim-prompt').value = me.ai_prompt || '';
}

async function saveAllSettings() {
  if (!appState) return;
  appState.settings = appState.settings || {};
  appState.settings.provider = document.getElementById('set-provider').value;
  appState.settings.api_key = document.getElementById('set-api-key').value.trim();
  appState.settings.world_lore = document.getElementById('set-world-lore').value.trim();
  const me = getMe();
  if (me) me.ai_prompt = document.getElementById('set-sim-prompt').value.trim();
  showPush('✅ Настройки и лор сохранены!');
  await saveAndPushCloud();
}

function openSearchModal(v) { const i = document.getElementById('global-search-input'); if (i && typeof v === 'string') i.value = v; runGlobalSearch(); document.getElementById('modal-search').classList.add('show'); }
function runGlobalSearch() {
  const q = (document.getElementById('global-search-input')?.value || '').trim().toLowerCase(), box = document.getElementById('global-search-results'); if (!box || !appState) return; box.innerHTML = '';
  (appState.accounts || new Array()).filter(u => !q || (u.account_name || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q)).forEach(u => box.appendChild(el('div', { className: 'contact-item', onClick: () => { closeModals(); openSimProfile(u.id); } }, new Array(renderMiniAva(u, 32), el('b', { text: u.account_name })))));
}
function applyTheme(t, skip = false) {
  currentTheme = t || 'default'; localStorage.setItem('kivvi_theme', currentTheme);
  document.body.classList.remove('theme-default','theme-dark','theme-pink','theme-neon','theme-leopard'); document.body.classList.add('theme-' + currentTheme);
  if (!skip && appState) { const me = getMe(); if (me) me.theme = currentTheme; saveAndPushCloud(); }
}
function cycleTheme() { const o = new Array('default','pink','neon','leopard','dark'); applyTheme(o.at((o.indexOf(currentTheme) + 1) % o.length)); showPush('🎨 Тема изменена'); }
async function generateCityNewsPost() {
  if (!appState || !Array.isArray(appState.accounts) || !appState.accounts.length) return;
  const me = getMe();
  const others = appState.accounts.filter(a => Number(a.id) !== Number(me && me.id));
  const pool = others.length ? others : appState.accounts;
  const actor = pool.at(Math.floor(Math.random() * pool.length));
  const templates = new Array(
    { title: '🍹 Вечер в баре Сан-Мишуно', text: 'Кто сегодня вечером собирается в караоке-бар «Уотерсайд»? Настроение на высоте, надо срочно обсудить последние сплетни города!' },
    { title: '🔮 Странные огни над Виллоу Крик', text: 'Только что видели загадочное свечение возле парка Магнолия Блоссом! Кто-нибудь ещё это заметил или мне пора выспаться?' },
    { title: '💔 Драма в центре города', text: 'Кое-кто сегодня устроил настоящий скандал прямо в кофейне! Подробности расскажу только в личке 😉' },
    { title: '🎉 Срочный сбор на вечеринку!', text: 'Устраиваем спонтанную тусовку сегодня ночью! Пишите в чат, кто придёт, позовём весь район!' },
    { title: '📸 Удачный кадр дня', text: 'Обожаю прогулки по набережной на закате. В такие моменты понимаешь, что жизнь в городке прекрасна!' }
  );
  const pick = templates.at(Math.floor(Math.random() * templates.length));
  let postTitle = pick.title, postText = pick.text;
  const st = appState.settings || {};
  if (st.api_key) {
    showPush(`✨ ${actor.account_name} пишет новость...`);
    try {
      const prompt = `Ты персонаж The Sims 4: ${actor.account_name} (${actor.city || 'Виллоу Крик'}, черты: ${(actor.traits || new Array()).join(', ')}). Придумай короткий, живой и интригующий пост-сплетню или приглашение на событие в соцсеть города (2-3 предложения) от первого лица. Без хэштегов.`;
      const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/ai_chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: st.api_key, provider: st.provider || 'deepseek', messages: new Array({ role: 'user', content: prompt }) })
      }).then(r => r.json());
      if (res && res.ok && res.reply) { postTitle = `✨ Новости от ${actor.first_name || actor.account_name}`; postText = res.reply; }
    } catch (e) {}
  }
  const maxId = (appState.posts || new Array()).reduce((m, p) => Math.max(m, Number(p.id) || 0), 100);
  appState.posts = appState.posts || new Array();
  appState.posts.unshift({ id: maxId + 1, author_id: actor.id, author_name: actor.account_name, username: actor.username, title: postTitle, text: postText, image: '', liked_by: new Array(), comments: new Array() });
  renderAll();
  showPush(`📰 Новый пост от ${actor.account_name}!`);
  await saveAndPushCloud();
}
window.addEventListener('DOMContentLoaded', () => {
  buildMobileUI(); applyTheme(currentTheme, true);
  try { const c = localStorage.getItem('kivvi_cached_cloud_state'); if (c) appState = JSON.parse(c); } catch (e) {}
  if (getCloudUser() && appState && Array.isArray(appState.accounts) && appState.accounts.length > 0) { enterWorkspace(); forceCloudSync(true); }
  setInterval(() => { if (getCloudUser() && appState) forceCloudSync(true); }, 4000);
});  
