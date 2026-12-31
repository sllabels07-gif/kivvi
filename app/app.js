const KIVVI_CLOUD_URL = atob("aHR0cHM6Ly9raXZ2aS10azl6Lm9ucmVuZGVyLmNvbQ==");
let appState = null, viewedProfileId = null, activeChatUserId = null, renameTargetId = null;
let feedFilter = 'all', currentFriendsTab = 'friends', activeStickerPackId = 'basic';
let currentTheme = localStorage.getItem('kivvi_theme') || 'default', pendingPostImage = '', pushTimer = null;
let isSyncing = false;

const STICKER_PACKS = new Array(
  { id: 'basic', name: 'Базовый 2007', price: 0, items: new Array('😊','😂','😍','😎','😭','😡','👍','❤️','🔥','🎉','💎','👻') },
  { id: 'plumbob', name: 'Пламбоб', price: 150, items: new Array('💚','💛','🧡','❤️','💜','💙','✨','⚡','🍀','🌟','👑','💫') },
  { id: 'vampire', name: 'Вампиры', price: 200, items: new Array('🧛','🦇','⚰️','🕯️','🌙','🩸','🥀','🕷️','🔮','🐺','💀','🏰') },
  { id: 'party', name: 'Тусовка', price: 250, items: new Array('🍸','🥂','🍾','🍕','🎤','🎧','💃','🕺','📸','🚖','🛍️','🎸') }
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

function getDisplayName(u) {
  if (!u) return 'Сим';
  const me = getMe();
  if (me && Number(u.id) !== Number(me.id) && me.contact_aliases && me.contact_aliases[String(u.id)]) {
    return me.contact_aliases[String(u.id)];
  }
  return u.account_name || 'Сим';
}

function renderMiniAva(u, s = 44) {
  const d = el('div', { className: 'mini-ava', style: `width:${s}px;height:${s}px;` });
  if (u && u.avatar) d.appendChild(el('img', { src: u.avatar }));
  else d.textContent = getDisplayName(u).charAt(0).toUpperCase();
  return d;
}

function mergeStates(localSt, remoteSt) {
  if (!localSt || !Array.isArray(localSt.accounts)) return remoteSt;
  if (!remoteSt || !Array.isArray(remoteSt.accounts)) return localSt;
  const base = Number(remoteSt.updated_at || 0) >= Number(localSt.updated_at || 0) ? JSON.parse(JSON.stringify(remoteSt)) : JSON.parse(JSON.stringify(localSt));
  const other = Number(remoteSt.updated_at || 0) >= Number(localSt.updated_at || 0) ? localSt : remoteSt;
  const postMap = new Map();
  (other.posts || new Array()).forEach(p => postMap.set(Number(p.id), p));
  (base.posts || new Array()).forEach(p => postMap.set(Number(p.id), p));
  base.posts = Array.from(postMap.values()).sort((a, b) => Number(b.id) - Number(a.id));
  base.chats = base.chats || {};
  Object.keys(other.chats || {}).forEach(k => {
    const arrA = base.chats[k] || new Array(), arrB = other.chats[k] || new Array();
    if (arrB.length > arrA.length) base.chats[k] = arrB;
  });
  const grpMap = new Map();
  (other.group_chats || new Array()).forEach(g => grpMap.set(String(g.id), g));
  (base.group_chats || new Array()).forEach(g => {
    const prev = grpMap.get(String(g.id));
    if (!prev) {
      grpMap.set(String(g.id), g);
    } else {
      const winner = (g.messages || new Array()).length >= (prev.messages || new Array()).length ? g : prev;
      winner.avatar = g.avatar || prev.avatar || '';
      if (g.title && g.title !== 'Общая беседа') winner.title = g.title;
      else if (prev.title) winner.title = prev.title;
      grpMap.set(String(g.id), winner);
    }
  });
  base.group_chats = Array.from(grpMap.values());
  return base;
}

async function loginCloud() {
  const email = (document.getElementById('cloud-email')?.value || '').trim().toLowerCase();
  const pass = (document.getElementById('cloud-pass')?.value || '').trim();
  const st = document.getElementById('login-status');
  if (!email || !pass) { showPush('⚠️ Введите Email и пароль от облака!'); return; }
  const u = { google_id: btoa(unescape(encodeURIComponent(email + '::' + pass))), email: email, name: email.split('@').at(0) };
  localStorage.setItem('kivvi_cloud_user', JSON.stringify(u));
  if (st) st.textContent = '⏳ Загружаем твоих симов с облака...';
  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(u) }).then(r => r.json());
    if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      appState = res.data; lastServerTs = Number(res.updated_at || 0); localStorage.setItem('kivvi_last_server_ts', String(lastServerTs));
      if (!appState.current_user) appState.current_user = appState.accounts.at(0).id;
      localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
      if (st) st.textContent = '';
      enterWorkspace(); showPush(`✅ Загружено симов: ${appState.accounts.length}`);
    } else if (st) st.textContent = '⚠️ В облаке пусто. Нажми «Синхронизировать сейчас» в Kivvi на ПК.';
  } catch (e) { if (st) st.textContent = '⏳ Сервер Render просыпается — нажми ещё раз через 15 сек!'; }
}

let lastServerTs = Number(localStorage.getItem('kivvi_last_server_ts') || 0);

async function forceCloudSync(silent = false) {
  const u = getCloudUser(); if (!u || !u.google_id || isSyncing) return;
  isSyncing = true;
  if (!silent) showPush('🔄 Синхронизируем...');
  try {
    const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(u)
    }).then(r => r.json());
    if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
      const srvTs = Number(res.updated_at || res.data.updated_at || 0);
      if (!appState || srvTs > lastServerTs || !silent) {
        const keep = appState ? appState.current_user : res.data.current_user;
        appState = res.data;
        if (keep && appState.accounts.some(a => Number(a.id) === Number(keep))) appState.current_user = keep;
        lastServerTs = srvTs;
        localStorage.setItem('kivvi_last_server_ts', String(lastServerTs));
        localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
        const activeEl = document.activeElement;
        if (!activeEl || (activeEl.tagName !== 'INPUT' && activeEl.tagName !== 'TEXTAREA' && activeEl.tagName !== 'SELECT')) renderAll();
      }
      if (!silent) showPush('✅ Всё синхронизировано!');
    }
  } catch (e) { if (!silent) showPush('⏳ Облако просыпается...'); }
  finally { isSyncing = false; }
}

function compactStateForCloud(st) {
  const copy = JSON.parse(JSON.stringify(st));
  if (Array.isArray(copy.posts) && copy.posts.length > 40) copy.posts = copy.posts.slice(0, 40);
  (copy.posts || new Array()).forEach(p => {
    if (p.image && p.image.length > 180000) p.image = '';
  });
  return copy;
}

async function saveAndPushCloud() {
  if (!appState) return;
  isSyncing = true;
  appState.updated_at = Date.now();
  localStorage.setItem('kivvi_cached_cloud_state', JSON.stringify(appState));
  const u = getCloudUser();
  try {
    if (u && u.google_id) {
      const payload = compactStateForCloud(appState);
      const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/sync_push`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ google_id: u.google_id, data: payload })
      }).then(r => r.json());
      if (res && res.ok && res.updated_at) {
        lastServerTs = Number(res.updated_at);
        localStorage.setItem('kivvi_last_server_ts', String(lastServerTs));
      }
    }
  } catch (e) { showPush('⚠️ Сервер облака просыпается, повтори через 5 сек'); }
  finally { isSyncing = false; }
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
function switchView(v) {
  document.querySelectorAll('.view-panel').forEach(p => p.classList.remove('active'));
  const t = document.getElementById('view-' + v); if (t) t.classList.add('active');
  document.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
  const nb = document.getElementById('nav-' + v); if (nb) nb.classList.add('active');
  if (v === 'chat') {
    document.getElementById('chat-list-screen').style.display = 'flex';
    document.getElementById('chat-room-screen').style.display = document.body.classList.contains('tablet-mode') ? 'flex' : 'none';
  }
  renderAll();
}
function openMyProfile() { const me = getMe(); if (me) viewedProfileId = me.id; switchView('profile'); }
function openSimProfile(id) { viewedProfileId = Number(id); switchView('profile'); }
function renderAll() {
  if (!appState) return;
  const me = getMe();
  const inReqs = (me && Array.isArray(me.friend_requests_in)) ? me.friend_requests_in : new Array();
  const lbl = document.getElementById('nav-friends-lbl');
  if (lbl) lbl.textContent = inReqs.length ? `Друзья (+${inReqs.length})` : 'Друзья';
  renderFeed(); renderProfile(); renderFriendsPage(); renderChat(); renderSettings();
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
  renderAll(); showPush('✅ Опубликовано!'); await saveAndPushCloud();
}

function openLikesModal(postId) {
  const p = (appState.posts || new Array()).find(x => Number(x.id) === Number(postId));
  const box = document.getElementById('modal-likes-list'); if (!p || !box) return;
  box.innerHTML = '';
  const ids = p.liked_by || new Array();
  const likers = (appState.accounts || new Array()).filter(a => ids.includes(a.id));
  if (!likers.length) box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:12px;', text: 'Пока никто не поставил лайк' }));
  else likers.forEach(u => box.appendChild(el('div', { className: 'contact-item', onClick: () => { closeModals(); openSimProfile(u.id); } }, new Array(renderMiniAva(u, 38), el('div', {}, new Array(el('b', { text: getDisplayName(u) }), el('div', { style: 'font-size:12px;color:var(--text-muted);', text: u.username })))))));
  document.getElementById('modal-likes').classList.add('show');
}

function buildPostNode(p) {
  const me = getMe(), likes = p.liked_by || new Array(), isLiked = me && likes.includes(me.id);
  const author = (appState.accounts || new Array()).find(a => Number(a.id) === Number(p.author_id));
  const dispName = author ? getDisplayName(author) : p.author_name;
  const head = new Array(renderMiniAva(author, 40), el('div', {}, new Array(el('div', { style: 'font-weight:800;font-size:15px;', text: dispName }), el('div', { style: 'font-size:12px;color:var(--sims-blue);', text: p.username }))));
  if (me && Number(p.author_id) === Number(me.id)) head.push(el('button', { className: 'pill-btn', style: 'margin-left:auto;padding:5px 10px;font-size:12px;color:#E53E3E;', text: '🗑️', onClick: e => { e.stopPropagation(); deletePost(p.id); } }));
  const kids = new Array(
    el('div', { style: 'display:flex;align-items:center;gap:10px;cursor:pointer;', onClick: () => openSimProfile(p.author_id) }, head),
    el('div', { style: 'font-weight:700;font-size:14px;color:var(--sims-dark-blue);', text: p.title }),
    el('div', { style: 'font-size:15px;line-height:1.45;', text: p.text })
  );
  if (p.image) kids.push(el('img', { src: p.image, style: 'width:100%;max-height:280px;object-fit:cover;border-radius:12px;' }));
  (p.comments || new Array()).forEach(c => {
    const cAuthor = (appState.accounts || new Array()).find(a => Number(a.id) === Number(c.author_id));
    kids.push(el('div', { style: 'background:var(--sims-light-blue);padding:7px 10px;border-radius:10px;font-size:13.5px;' }, new Array(el('b', { text: (cAuthor ? getDisplayName(cAuthor) : c.author) + ': ' }), c.text)));
  });
  const cInp = el('input', { type: 'text', placeholder: 'Комментарий...', style: 'flex:1;min-width:0;padding:8px 12px;border-radius:14px;border:1.5px solid var(--sims-border);background:var(--inner-bg);color:var(--text-main);font-size:14px;' });
  kids.push(el('div', { style: 'display:flex;align-items:center;gap:6px;margin-top:4px;' }, new Array(
    el('button', { className: 'pill-btn' + (isLiked ? ' primary' : ''), style: 'padding:6px 12px;font-size:13px;', text: `❤️ ${likes.length}`, onClick: () => toggleLike(p.id) }),
    el('button', { className: 'pill-btn', style: 'padding:6px 10px;font-size:13px;', text: '👥', onClick: () => openLikesModal(p.id) }),
    cInp, el('button', { className: 'pill-btn primary', style: 'padding:8px 12px;', text: '➤', onClick: () => submitComment(p.id, cInp) })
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
        sugList.appendChild(el('div', { className: 'friend-tile', style: 'min-width:120px;flex-shrink:0;' }, new Array(
          el('div', { style: 'display:flex;justify-content:center;', onClick: () => openSimProfile(u.id) }, new Array(renderMiniAva(u, 42))),
          el('div', { style: 'margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: getDisplayName(u) }),
          el('button', { className: 'pill-btn' + (sent ? '' : ' primary'), style: 'margin-top:6px;padding:5px 8px;font-size:12px;width:100%;', text: sent ? '⏳ Отправлено' : '➕ В друзья', onClick: () => sendFriendRequest(u.id) })
        )));
      });
    }
  }
  let posts = appState.posts || new Array();
  if (feedFilter === 'friends' && me) posts = posts.filter(p => Number(p.author_id) === Number(me.id) || (me.friends || new Array()).includes(p.author_id));
  else if (feedFilter === 'subs' && me) posts = posts.filter(p => Number(p.author_id) === Number(me.id) || (me.subscriptions || new Array()).includes(p.author_id));
  const box = document.getElementById('feed-posts-list'); if (!box) return; box.innerHTML = '';
  if (!posts.length) box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:20px;', text: 'В ленте пока пусто' }));
  else posts.forEach(p => box.appendChild(buildPostNode(p)));
}

function renderProfile() {
  const accs = appState.accounts || new Array(); if (!accs.length) return;
  const u = accs.find(a => Number(a.id) === Number(viewedProfileId)) || getMe(), me = getMe(), isMe = me && Number(u.id) === Number(me.id);
  const alias = !isMe && me && me.contact_aliases && me.contact_aliases[String(u.id)];
  document.getElementById('prof-acc-name').textContent = alias ? `${alias} (${u.account_name})` : u.account_name;
  document.getElementById('prof-username').textContent = u.username;
  document.getElementById('prof-quote').textContent = u.quote || 'В сети Kivvi';
  document.getElementById('prof-age').textContent = u.age || 'Молодой';
  document.getElementById('prof-city').textContent = u.city || 'Виллоу Крик';
  document.getElementById('prof-rel').textContent = u.relationship || 'Свободен(а)';
  document.getElementById('prof-bio').textContent = u.bio || '...';
  const pBox = document.getElementById('prof-photo-box'); pBox.innerHTML = '';
  if (u.avatar) pBox.appendChild(el('img', { src: u.avatar })); else pBox.textContent = 'Нет фото';
  document.getElementById('btn-edit-prof').style.display = isMe ? 'inline-flex' : 'none';
  document.getElementById('my-post-composer').style.display = isMe ? 'block' : 'none';
  document.getElementById('other-actions-row').style.display = isMe ? 'none' : 'grid';
  if (!isMe && me) {
    const isFr = (me.friends || new Array()).includes(u.id);
    const isSent = (me.friend_requests_out || new Array()).includes(u.id);
    const isIn = (me.friend_requests_in || new Array()).includes(u.id);
    const fBtn = document.getElementById('btn-prof-friend');
    if (fBtn) fBtn.textContent = isFr ? '💔 Удалить' : (isIn ? '✅ Принять' : (isSent ? '⏳ Отправлено' : '➕ В друзья'));
    const sBtn = document.getElementById('btn-prof-sub');
    if (sBtn) sBtn.textContent = (me.subscriptions || new Array()).includes(u.id) ? '✔ Подписан' : '⭐ Подписка';
    const bBtn = document.getElementById('btn-prof-block');
    if (bBtn) bBtn.textContent = (me.blocked || new Array()).includes(u.id) ? '🔓 Из ЧС' : '🚫 В ЧС';
  }
  const fGrid = document.getElementById('prof-friends-grid'); fGrid.innerHTML = '';
  accs.filter(a => (u.friends || new Array()).includes(a.id)).forEach(f => fGrid.appendChild(el('div', { className: 'friend-tile', onClick: () => openSimProfile(f.id) }, new Array(el('div', { style: 'display:flex;justify-content:center;' }, new Array(renderMiniAva(f, 42))), el('div', { style: 'margin-top:5px;', text: getDisplayName(f) })))));
  const pList = document.getElementById('profile-posts-list'); pList.innerHTML = '';
  (appState.posts || new Array()).filter(p => Number(p.author_id) === Number(u.id)).forEach(p => pList.appendChild(buildPostNode(p)));
}

function openRenameContactModal() {
  const me = getMe();
  const targetId = document.getElementById('view-chat').classList.contains('active') ? activeChatUserId : viewedProfileId;
  if (activeGroupId && document.getElementById('view-chat').classList.contains('active')) {
    const grp = (appState.group_chats || new Array()).find(g => g.id === activeGroupId);
    if (!grp) return;
    const newName = prompt('Новое название беседы:', grp.title);
    if (newName && newName.trim()) { grp.title = newName.trim(); renderChat(); saveAndPushCloud(); }
    return;
  }  
  if (!me || !targetId || Number(targetId) === Number(me.id)) return;
  renameTargetId = Number(targetId);
  const target = (appState.accounts || new Array()).find(a => Number(a.id) === renameTargetId);
  const inp = document.getElementById('rename-contact-input');
  inp.value = (me.contact_aliases && me.contact_aliases[String(renameTargetId)]) || '';
  inp.placeholder = target ? `Например: Сестра (${target.account_name})` : 'Имя контакта...';
  document.getElementById('modal-rename').classList.add('show');
}
async function saveContactAlias() {
  const me = getMe(); if (!me || !renameTargetId) return;
  me.contact_aliases = me.contact_aliases || {};
  const val = (document.getElementById('rename-contact-input')?.value || '').trim();
  if (val) me.contact_aliases[String(renameTargetId)] = val;
  else delete me.contact_aliases[String(renameTargetId)];
  closeModals(); renderAll(); showPush(val ? `✅ Записан как «${val}»` : '✅ Имя сброшено'); await saveAndPushCloud();
}

function startChatWithViewed() { if (viewedProfileId) { activeChatUserId = Number(viewedProfileId); switchView('chat'); openChatRoom(activeChatUserId); } }
async function sendFriendRequest(targetId) {
  const me = getMe(), target = (appState.accounts || new Array()).find(a => Number(a.id) === Number(targetId));
  if (!me || !target || me.id === target.id) return;
  me.friends = me.friends || new Array(); me.friend_requests_out = me.friend_requests_out || new Array(); me.friend_requests_in = me.friend_requests_in || new Array();
  target.friends = target.friends || new Array(); target.friend_requests_in = target.friend_requests_in || new Array();
  if (me.friends.includes(target.id)) { me.friends = me.friends.filter(x => x !== target.id); target.friends = target.friends.filter(x => x !== me.id); showPush('Удалён из друзей'); }
  else if (me.friend_requests_in.includes(target.id)) { await acceptFriendRequest(target.id); return; }
  else if (me.friend_requests_out.includes(target.id)) { me.friend_requests_out = me.friend_requests_out.filter(x => x !== target.id); target.friend_requests_in = target.friend_requests_in.filter(x => x !== me.id); showPush('Заявка отменена'); }
  else { me.friend_requests_out.push(target.id); if (!target.friend_requests_in.includes(me.id)) target.friend_requests_in.push(me.id); showPush(`📩 Заявка отправлена`); }
  renderAll(); await saveAndPushCloud();
}
async function acceptFriendRequest(fromId) {
  const me = getMe(), sender = (appState.accounts || new Array()).find(a => Number(a.id) === Number(fromId));
  if (!me || !sender) return;
  me.friend_requests_in = (me.friend_requests_in || new Array()).filter(x => x !== sender.id);
  sender.friend_requests_out = (sender.friend_requests_out || new Array()).filter(x => x !== me.id);
  me.friends = me.friends || new Array(); if (!me.friends.includes(sender.id)) me.friends.push(sender.id);
  sender.friends = sender.friends || new Array(); if (!sender.friends.includes(me.id)) sender.friends.push(me.id);
  renderAll(); showPush(`🎉 Теперь вы друзья с ${getDisplayName(sender)}!`); await saveAndPushCloud();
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
  else if (act === 'block') { me.blocked = me.blocked.includes(tid) ? me.blocked.filter(x => x !== tid) : me.blocked.concat(tid); showPush('ЧС обновлён'); }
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

function setFriendsTab(tab) {
  currentFriendsTab = tab;
  new Array('friends','requests','sims','subs').forEach(t => { const b = document.getElementById('ftab-' + t); if (b) b.className = (t === tab) ? 'pill-btn primary' : 'pill-btn'; });
  renderFriendsPage();
}
function renderFriendsPage() {
  const me = getMe(), box = document.getElementById('friends-center-list'); if (!me || !box) return; box.innerHTML = '';
  const accs = appState.accounts || new Array();
  if (currentFriendsTab === 'requests') {
    const inIds = me.friend_requests_in || new Array(), outIds = me.friend_requests_out || new Array();
    const inUsers = accs.filter(a => inIds.includes(a.id)), outUsers = accs.filter(a => outIds.includes(a.id));
    if (!inUsers.length && !outUsers.length) { box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:20px;', text: 'Новых заявок в друзья нет' })); return; }
    inUsers.forEach(u => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(
      el('div', { style: 'display:flex;align-items:center;gap:10px;', onClick: () => openSimProfile(u.id) }, new Array(renderMiniAva(u, 42), el('div', {}, new Array(el('b', { text: getDisplayName(u) }), el('div', { style: 'font-size:12px;color:var(--sims-blue);', text: 'Входящая заявка' }))))),
      el('div', { style: 'display:flex;gap:6px;' }, new Array(
        el('button', { className: 'pill-btn primary', style: 'padding:7px 10px;', text: '✅', onClick: () => acceptFriendRequest(u.id) }),
        el('button', { className: 'pill-btn', style: 'padding:7px 10px;', text: '✖', onClick: () => declineFriendRequest(u.id) })
      ))
    ))));
    outUsers.forEach(u => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(
      el('div', { style: 'display:flex;align-items:center;gap:10px;', onClick: () => openSimProfile(u.id) }, new Array(renderMiniAva(u, 42), el('div', {}, new Array(el('b', { text: getDisplayName(u) }), el('div', { style: 'font-size:12px;color:var(--text-muted);', text: 'Отправлена вами' }))))),
      el('button', { className: 'pill-btn', style: 'padding:7px 10px;font-size:12px;', text: 'Отменить', onClick: () => sendFriendRequest(u.id) })
    ))));
    return;
  }
  let list = new Array();
  if (currentFriendsTab === 'friends') list = accs.filter(a => (me.friends || new Array()).includes(a.id));
  else if (currentFriendsTab === 'sims') list = accs.filter(a => Number(a.id) !== Number(me.id));
  else if (currentFriendsTab === 'subs') list = accs.filter(a => (me.subscriptions || new Array()).includes(a.id) || (me.blocked || new Array()).includes(a.id));
  if (!list.length) { box.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:20px;', text: 'Список пуст' })); return; }
  list.forEach(u => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => openSimProfile(u.id) }, new Array(
    el('div', { style: 'display:flex;align-items:center;gap:10px;' }, new Array(renderMiniAva(u, 44), el('div', {}, new Array(el('div', { style: 'font-weight:800;font-size:15px;', text: getDisplayName(u) }), el('div', { style: 'font-size:12px;color:var(--text-muted);', text: u.username }))))),
    el('button', { className: 'pill-btn primary', style: 'padding:8px 12px;', text: '💬', onClick: e => { e.stopPropagation(); activeChatUserId = u.id; switchView('chat'); openChatRoom(u.id); } })
  ))));
}

function openChatRoom(id) {
  activeGroupId = null;
  activeChatUserId = Number(id);
  const isTab = document.body.classList.contains('tablet-mode');
  document.getElementById('chat-list-screen').style.display = isTab ? 'flex' : 'none';
  document.getElementById('chat-room-screen').style.display = 'flex';
  renderChat();
}
function closeChatRoom() {
  const isTab = document.body.classList.contains('tablet-mode');
  document.getElementById('chat-list-screen').style.display = 'flex';
  document.getElementById('chat-room-screen').style.display = isTab ? 'flex' : 'none';
  renderChat();
}
function renderChat() {
  const me = getMe(); if (!me) return;
  const chats = appState.chats || {}, groups = appState.group_chats || new Array();
  const contacts = (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id) && (Number(a.id) === Number(activeChatUserId) || (Array.isArray(chats[getDmKey(me.id, a.id)]) && chats[getDmKey(me.id, a.id)].length > 0)));
  const cList = document.getElementById('chat-contact-list');
  if (cList) {
    cList.innerHTML = '';
    groups.filter(g => (g.members || new Array()).map(Number).includes(Number(me.id))).forEach(g => {
      const last = (g.messages || new Array()).at(-1);
      cList.appendChild(el('div', { className: 'contact-item' + (g.id === activeGroupId ? ' active' : ''), onClick: () => openGroupRoom(g.id) }, new Array(
        (() => {
          const av = el('div', { className: 'mini-ava' });
          if (g.avatar) av.appendChild(el('img', { src: g.avatar })); else av.textContent = '👥';
          return av;
        })(),
        el('div', { style: 'flex:1;min-width:0;' }, new Array(
          el('div', { style: 'font-weight:bold;font-size:14px;', text: g.title }),
          el('div', { style: 'font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: last ? `${last.sender_name}: ${last.text}` : `Участников: ${(g.members || new Array()).length}` })
        ))
      )));
    });
    if (!contacts.length && !groups.length) cList.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:20px;', text: 'Пока нет чатов и бесед' }));
    contacts.forEach(c => {
      const last = (chats[getDmKey(me.id, c.id)] || new Array()).at(-1);
      cList.appendChild(el('div', { className: 'contact-item' + (!activeGroupId && Number(c.id) === Number(activeChatUserId) ? ' active' : ''), onClick: () => { activeGroupId = null; openChatRoom(c.id); } }, new Array(
        renderMiniAva(c, 42),
        el('div', { style: 'flex:1;min-width:0;' }, new Array(
          el('div', { style: 'font-weight:bold;font-size:14px;', text: getDisplayName(c) }),
          el('div', { style: 'font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: last ? last.text : c.username })
        ))
      )));
    });
  }
  const msgBox = document.getElementById('chat-messages'); if (!msgBox) return;
  if (activeGroupId) {
    const grp = groups.find(g => g.id === activeGroupId); if (!grp) return;
    document.getElementById('chat-target-name').textContent = '👥 ' + grp.title;
    document.getElementById('chat-target-user').textContent = `Участников: ${(grp.members || new Array()).length}`;
    msgBox.innerHTML = '';
    (grp.messages || new Array()).forEach(m => {
      const isMe = Number(m.sender_id) === Number(me.id);
      const kids = new Array();
      if (!isMe) kids.push(el('div', { style: 'font-size:11px;font-weight:bold;color:var(--sims-blue);margin-bottom:2px;', text: m.sender_name || 'Сим' }));
      kids.push(el('div', { text: m.text || '' }), el('div', { style: 'font-size:10px;opacity:0.65;text-align:right;margin-top:2px;', text: m.time || '' }));
      msgBox.appendChild(el('div', { className: 'msg-bubble ' + (isMe ? 'me' : 'them') }, kids));
    });
    msgBox.scrollTop = msgBox.scrollHeight;
    return;
  }
  const peer = (appState.accounts || new Array()).find(a => Number(a.id) === Number(activeChatUserId)); if (!peer) return;
  document.getElementById('chat-target-name').textContent = getDisplayName(peer);
  document.getElementById('chat-target-user').textContent = peer.username;
  msgBox.innerHTML = '';
  (chats[getDmKey(me.id, peer.id)] || new Array()).forEach(m => {
    const isMe = m.sender_id ? Number(m.sender_id) === Number(me.id) : m.sender === 'me';
    msgBox.appendChild(el('div', { className: 'msg-bubble ' + (isMe ? 'me' : 'them') }, new Array(el('div', { text: m.text || '' }), el('div', { style: 'font-size:10px;opacity:0.65;text-align:right;margin-top:2px;', text: m.time || '' }))));
  });
  msgBox.scrollTop = msgBox.scrollHeight;
}

function buildRichPersonaPrompt(target, sender, st, chatLore = "") {
    const tName = target.account_name || "Сим";
    const sName = sender ? (sender.account_name || "Собеседник") : "Собеседник";
    const sId = sender ? sender.id : null;

    const rawAge = String(target.age || "").trim();
    const ageLower = rawAge.toLowerCase();
    let ageStyle = "ВОЗРАСТ — МОЛОДОЙ ВЗРОСЛЫЙ (20–30 лет): живой разговорный язык, естественные сокращения (короче, хз, ща, жиза, ну такое, блин, ага), лёгкая ирония, скобочки ) если уместно.";
    if (["ребен", "ребён", "child", "малыш"].some(w => ageLower.includes(w))) {
        ageStyle = "ВОЗРАСТ — РЕБЁНОК: пиши по-детски искренне, просто и эмоционально, как школьник в чате. Никаких взрослых терминов, цинизма и сложного сленга.";
    } else if (["подрост", "teen", "тинейдж"].some(w => ageLower.includes(w))) {
        ageStyle = "ВОЗРАСТ — ПОДРОСТОК: пиши эмоционально, с юношеским максимализмом и естественным подростковым сленгом (треш, кринж, забей, рил, вайб, лол), короткими фразами с маленькой буквы.";
    } else if (["пожил", "стар", "elder"].some(w => ageLower.includes(w))) {
        ageStyle = "ВОЗРАСТ — ПОЖИЛОЙ: пиши спокойно, по-житейски мудро или слегка ворчливо (по характеру). СТРОГО БЕЗ молодёжного сленга (никаких «кринж», «хз», «вайб», «рил»). Пиши грамотнее, с точками.";
    } else if (["взросл", "adult"].some(w => ageLower.includes(w)) && !ageLower.includes("молод") && !ageLower.includes("young")) {
        ageStyle = "ВОЗРАСТ — ВЗРОСЛЫЙ (35–55 лет): пиши как занятой взрослый человек — по делу, с жизненным опытом, минимумом подросткового сленга, нормальной пунктуацией.";
    }

    const traits = Array.isArray(target.traits) ? target.traits.join(", ") : String(target.traits || "");
    const marital = String(target.relationship || target.marital_status || target.family_status || "").trim();
    const career = String(target.career || target.job || "").trim();
    const likes = Array.isArray(target.likes || target.preferences) ? (target.likes || target.preferences).join(", ") : String(target.likes || target.preferences || "");
    const dislikes = Array.isArray(target.dislikes) ? target.dislikes.join(", ") : String(target.dislikes || "");
    const customPrompt = String(target.ai_prompt || "").trim();
    const worldLore = String(st.world_lore || "").trim();

    // Знакомства и шкала общения (Дружба / Романтика)
    const relDetails = [];
    if (sId !== null && sId !== undefined) {
        const rels = target.relationships || target.relations || {};
        let pairRel = null;
        if (Array.isArray(rels)) {
            pairRel = rels.find(r => r && String(r.target_id || r.id) === String(sId));
        } else if (rels && typeof rels === "object") {
            pairRel = rels[String(sId)] || rels[sId];
        }
        if (pairRel && typeof pairRel === "object") {
            const fr = pairRel.friendship ?? pairRel.friend;
            const rom = pairRel.romance ?? pairRel.love;
            const rLabel = pairRel.label || pairRel.status || pairRel.type || "";
            if (rLabel) relDetails.push(`статус: ${rLabel}`);
            if (fr !== undefined && fr !== null) relDetails.push(`шкала дружбы: ${fr}/100`);
            if (rom !== undefined && rom !== null) relDetails.push(`шкала романтики: ${rom}/100`);
        } else if (typeof pairRel === "string" && pairRel) {
            relDetails.push(pairRel);
        }
    }

    // Остальные заполненные поля анкеты сима
    const skipKeys = new Set(["id", "avatar", "photos", "blocked", "password", "login", "account_name", "username", "age", "traits", "ai_prompt", "relationships", "relations", "friends", "friend_requests_in", "friend_requests_out", "subscriptions", "sticker_packs", "contact_aliases"]);
    const extraFields = [];
    Object.entries(target).forEach(([k, v]) => {
        if (!skipKeys.has(k) && v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)) {
            extraFields.push(`${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`);
        }
    });

    const lenHint = {
        short: "Отвечай очень коротко: 3–10 слов, одна быстрая реплика.",
        medium: "Отвечай как в реальном мессенджере: 1–2 коротких разговорных предложения.",
        long: "Отвечай чуть развёрнутее: 2–3 живых предложения, но без воды и книжных монологов."
    }[st.reply_length || "medium"] || "Отвечай 1–2 коротких разговорных предложения.";

    const langRule = (st.lang === "en")
        ? "Отвечай строго на естественном живом английском языке."
        : "Отвечай строго на естественном живом русском языке.";

    const profileLines = [
        `Имя: ${tName}`,
        `Возрастная категория: ${rawAge || "Молодой взрослый"}`,
        traits ? `Черты характера: ${traits}` : "",
        marital ? `Семейное положение: ${marital}` : "",
        career ? `Карьера / занятие: ${career}` : "",
        likes ? `Нравится (предпочтения): ${likes}` : "",
        dislikes ? `Не нравится (антипатии): ${dislikes}` : "",
        relDetails.length ? `Отношения и шкала общения с собеседником (${sName}): ${relDetails.join(", ")}` : "",
        extraFields.length ? `Дополнительные данные анкеты: ${extraFields.join("; ")}` : "",
        customPrompt ? `Личные особенности (лор персонажа): ${customPrompt}` : "",
        chatLore ? `Сюжет вашей переписки с ${sName}: ${chatLore}` : "",
        worldLore ? `Общий сюжет города/мира: ${worldLore}` : ""
    ].filter(Boolean).join("\n");

    return `Ты — ${tName}, реальный человек в переписке (мессенджер), а не бот и не нейросеть.
ТВОЯ ПОЛНАЯ АНКЕТА ИЗ ИГРЫ (УЧИТЫВАЙ КАЖДУЮ ДЕТАЛЬ):
${profileLines}

Твой собеседник сейчас: ${sName}.
${ageStyle}
${lenHint} ${langRule}

ПРАВИЛА ЖИВОГО ОБЩЕНИЯ:
1. Реагируй строго исходя из своей шкалы дружбы/романтики, семейного положения, предпочтений и черт характера. Если дружба в минусе или вы бывшие в ссоре — не будь милым, отвечай холодно, колюче или с обидой. Если шкала романтики высокая — проявляй тепло, ревность или флирт (но помни про семейное положение!). Если собеседник затронул то, что тебе не нравится (антипатии) — скривься или поспорь.
2. Пиши так, как реальные люди переписываются в телефоне: без канцелярита, без театральных монологов, без повторения имени собеседника.
3. СТРОГО ЗАПРЕЩЕНО: писать «Привет! Как твои дела? Чем помочь?», «Я понимаю твои чувства», а также описывать действия в звёздочках (*вздыхает*, *улыбается*).

ЭТАЛОНЫ РЕАЛЬНОЙ ПЕРЕПИСКИ (бери за основу живую интонацию и ритм под свой возраст и ситуацию, но придумывай свои слова):
- [Подросток / Молодой, обычный чат]: «да я сам ток домой зашёл, голова вообще не варит. ты чего?»
- [Ссора между друзьями / низкая шкала дружбы]: «слушай, давай без этого щас. ты вчера сам слился, а теперь я крайний?»
- [Бывшие любовники / натянутые отношения]: «ого, вспомнил обо мне. спустя сколько, три недели? сильно»
- [Высокая романтика / флирт]: «ну допустим я свободен вечером. и что ты предлагаешь, а? )»
- [Холерик / раздражение]: «меня уже всё бесит с утра, лучше вообще меня не трогай сегодня»
- [Взрослый / семейный быт]: «Я только с работы вышел, голова кругом. Напомни вечером, сейчас вообще не до этого.»
- [Пожилой персонаж]: «Ох, ну что ты опять выдумываешь на ночь глядя. Зашёл бы лучше чаю попить, чем в телефоне сидеть.»
- [Ребёнок]: «а я сегодня пятёрку получил!! прикинь, даже сам не ожидал ахах»`;
}

async function sendChat() {
    const me = getMe();
    const inp = document.getElementById('chat-input'), txt = (inp?.value || '').trim();
    if (!me || !txt) return;
    const d = new Date(), ts = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

    if (activeGroupId) {
        const grp = (appState.group_chats || new Array()).find(g => g.id === activeGroupId);
        if (!grp) return;
        inp.value = '';
        grp.messages = grp.messages || new Array();
        grp.messages.push({ sender_id: me.id, sender_name: me.account_name, text: txt, time: ts });
        renderChat();
        const st = appState.settings || {};
        const peers = (appState.accounts || new Array()).filter(a => (grp.members || new Array()).includes(Number(a.id)) && Number(a.id) !== Number(me.id));
        if (!st.api_key || !peers.length) { await saveAndPushCloud(); return; }
        const responder = peers.at(Math.floor(Math.random() * peers.length));
        isSyncing = true;
        const typ = document.getElementById('typing-indicator');
        if (typ) typ.textContent = `✍️ ${getDisplayName(responder)} печатает...`;
        const hist = grp.messages.slice(-8).map(m => `${m.sender_name}: ${m.text}`).join('\n');
        const grpLore = `Групповой чат «${grp.title}». ${grp.lore || ''}`;
        const sys = buildRichPersonaPrompt(responder, me, st, grpLore);
        try {
            const res = await askAiDirect(st, new Array(
                { role: 'system', content: sys },
                { role: 'user', content: `Последние сообщения в беседе:\n${hist}\n\nОтветь от своего лица (1–2 живых предложения) на последнее сообщение от ${me.account_name}.` }
            ));
            const d2 = new Date(), ts2 = String(d2.getHours()).padStart(2, '0') + ':' + String(d2.getMinutes()).padStart(2, '0');
            if (res && res.ok && res.reply) {
                grp.messages.push({ sender_id: responder.id, sender_name: responder.account_name, text: res.reply, time: ts2 });
            }
        } catch (e) {}
        finally {
            isSyncing = false;
            if (typ) typ.textContent = '';
            renderChat();
            await saveAndPushCloud();
        }
        return;
    }

    const peer = (appState.accounts || new Array()).find(a => Number(a.id) === Number(activeChatUserId));
    if (!peer) return;
    inp.value = '';
    const ck = getDmKey(me.id, peer.id);
    appState.chats = appState.chats || {};
    appState.chats[ck] = appState.chats[ck] || new Array();
    appState.chats[ck].push({ sender: 'me', sender_id: me.id, text: txt, time: ts, date: 'Сегодня' });
    renderChat();
    const st = appState.settings || {};
    if (!st.api_key) {
        appState.chats[ck].push({ sender: 'them', sender_id: peer.id, text: '(Укажи API-ключ в разделе ⚙️ Ещё!)', time: ts });
        renderChat();
        await saveAndPushCloud();
        return;
    }
    isSyncing = true;
    const typ = document.getElementById('typing-indicator');
    if (typ) typ.textContent = `✍️ ${getDisplayName(peer)} печатает...`;
    const chatLore = (appState.chat_lores && appState.chat_lores[ck]) ? appState.chat_lores[ck] : '';
    const sys = buildRichPersonaPrompt(peer, me, st, chatLore);
    const msgs = new Array({ role: 'system', content: sys }).concat(
        appState.chats[ck].slice(-8).map(m => ({
            role: (m.sender_id ? Number(m.sender_id) === Number(me.id) : m.sender === 'me') ? 'user' : 'assistant',
            content: m.text || ''
        }))
    );
    try {
        const res = await askAiDirect(st, msgs);
        const d2 = new Date(), ts2 = String(d2.getHours()).padStart(2, '0') + ':' + String(d2.getMinutes()).padStart(2, '0');
        appState.chats[ck].push({
            sender: 'them',
            sender_id: peer.id,
            text: (res && res.ok && res.reply) ? res.reply : `(Ошибка ИИ: ${res?.error || 'проверь ключ'})`,
            time: ts2,
            date: 'Сегодня'
        });
    } catch (e) {
        appState.chats[ck].push({ sender: 'them', sender_id: peer.id, text: `(Ошибка соединения: ${e.message})`, time: ts });
    } finally {
        isSyncing = false;
        if (typ) typ.textContent = '';
        renderChat();
        await saveAndPushCloud();
    }
}
  
function toggleLayoutMode() {
  const isTab = document.body.classList.toggle('tablet-mode');
  localStorage.setItem('kivvi_layout_mode', isTab ? 'tablet' : 'mobile');
  const btn = document.getElementById('btn-layout-mode');
  if (btn) btn.textContent = isTab ? '📱' : '💻';
  const tag = document.querySelector('.brand-mobile-tag');
  if (tag) tag.textContent = isTab ? 'tablet' : 'mobile';
  showPush(isTab ? '💻 Включён режим Планшета' : '📱 Включён режим Телефона');
}

async function askAiDirect(st, messages) {
  const key = (st.api_key || '').trim();
  const prov = (st.provider || 'polza').toLowerCase();
  let endpoint = atob("aHR0cHM6Ly9hcGkucG9semEuYWkvYXBpL3YxL2NoYXQvY29tcGxldGlvbnM=");
  let model = "deepseek/deepseek-chat";
  if (prov === "openai") {
    endpoint = atob("aHR0cHM6Ly9hcGkub3BlbmFpLmNvbS92MS9jaGF0L2NvbXBsZXRpb25z");
    model = "gpt-4o-mini";
  } else if (prov === "deepseek") {
    endpoint = atob("aHR0cHM6Ly9hcGkuZGVlcHNlZWsuY29tL2NoYXQvY29tcGxldGlvbnM=");
    model = "deepseek-chat";
  }
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
    body: JSON.stringify({ model: model, messages: messages, max_tokens: 250 })
  }).then(x => x.json());
  if (r && r.error) return { ok: false, error: r.error.message || JSON.stringify(r.error) };
  const txt = r && r.choices && r.choices.at(0) && r.choices.at(0).message && r.choices.at(0).message.content;
  if (txt) return { ok: true, reply: txt.trim() };
  return { ok: false, error: "Пустой ответ от ИИ" };
}

async function generateCityNewsPost() {
  if (!appState || !Array.isArray(appState.accounts) || !appState.accounts.length) return;
  const me = getMe(), others = appState.accounts.filter(a => Number(a.id) !== Number(me && me.id));
  const pool = others.length ? others : appState.accounts, actor = pool.at(Math.floor(Math.random() * pool.length));
  const templates = new Array(
    { title: '🍹 Вечер в баре Сан-Мишуно', text: 'Кто сегодня вечером в караоке-бар «Уотерсайд»? Надо срочно обсудить последние сплетни города!' },
    { title: '🔮 Огни над Виллоу Крик', text: 'Только что видели загадочное свечение возле парка Магнолия Блоссом! Кто-нибудь ещё это заметил?' },
    { title: '💔 Драма в центре города', text: 'Кое-кто сегодня устроил настоящий скандал прямо в кофейне! Подробности только в личке 😉' },
    { title: '🎉 Срочный сбор на вечеринку!', text: 'Устраиваем спонтанную тусовку сегодня ночью! Пишите в чат, кто придёт!' }
  );
  const pick = templates.at(Math.floor(Math.random() * templates.length));
  let postTitle = pick.title, postText = pick.text;
  const st = appState.settings || {};
  if (st.api_key) {
    showPush(`✨ ${getDisplayName(actor)} пишет новость...`);
    try {
      const res = await askAiDirect(st, new Array({ role: 'user', content: `Ты персонаж The Sims 4: ${actor.account_name} (${actor.city || 'Виллоу Крик'}). Придумай короткий живой пост-сплетню или приглашение на тусовку в соцсеть города (2 предложения) от первого лица.` }));
      if (res && res.ok && res.reply) { postTitle = `✨ Новости от ${actor.first_name || actor.account_name}`; postText = res.reply; }
    } catch (e) {}
  }
  const maxId = (appState.posts || new Array()).reduce((m, p) => Math.max(m, Number(p.id) || 0), 100);
  appState.posts = appState.posts || new Array();
  appState.posts.unshift({ id: maxId + 1, author_id: actor.id, author_name: actor.account_name, username: actor.username, title: postTitle, text: postText, image: '', liked_by: new Array(), comments: new Array() });
  renderAll(); showPush(`📰 Новый пост от ${getDisplayName(actor)}!`); await saveAndPushCloud();
}
let activeGroupId = null;

function openNewGroupModal() {
  const me = getMe(); if (!me) return;
  document.getElementById('new-group-title').value = '';
  const box = document.getElementById('new-group-members'); box.innerHTML = '';
  (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id)).forEach(u => {
    const chk = el('input', { type: 'checkbox', value: u.id, style: 'width:18px;height:18px;' });
    box.appendChild(el('label', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(
      el('div', { style: 'display:flex;align-items:center;gap:8px;' }, new Array(renderMiniAva(u, 34), el('b', { text: getDisplayName(u) }))),
      chk
    )));
  });
  document.getElementById('modal-new-group').classList.add('show');
}

async function createGroupChat() {
  const me = getMe(); if (!me) return;
  const title = (document.getElementById('new-group-title')?.value || '').trim() || 'Общая беседа';
  const checked = Array.from(document.querySelectorAll('#new-group-members input[type="checkbox"]:checked')).map(c => Number(c.value));
  if (!checked.length) { showPush('Выбери хотя бы одного сима!'); return; }
  const uniqueMembers = Array.from(new Set(new Array(Number(me.id)).concat(checked)));
  appState.group_chats = appState.group_chats || new Array();
  const gid = 'grp_' + Date.now();
  appState.group_chats.unshift({ id: gid, title: title, lore: '', members: uniqueMembers, messages: new Array() });
  closeModals(); openGroupRoom(gid); showPush('✅ Беседа создана!'); await saveAndPushCloud();
}


function openGroupRoom(gid) {
  activeGroupId = gid; activeChatUserId = null;
  const isTab = document.body.classList.contains('tablet-mode');
  document.getElementById('chat-list-screen').style.display = isTab ? 'flex' : 'none';
  document.getElementById('chat-room-screen').style.display = 'flex';
  renderChat();
}
function openNewChatModal() {
  const me = getMe(); if (!me) return; const box = document.getElementById('new-chat-contacts-list'); box.innerHTML = '';
  (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id)).forEach(u => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => { closeModals(); openChatRoom(u.id); } }, new Array(el('div', { style: 'display:flex;align-items:center;gap:10px;' }, new Array(renderMiniAva(u, 40), el('b', { text: getDisplayName(u) }))), el('span', { className: 'pill-btn primary', style: 'padding:6px 12px;', text: 'Написать' })))));
  document.getElementById('modal-new-chat').classList.add('show');
}
function openChatLoreModal() {
  const me = getMe(); if (!me) return;
  if (activeGroupId) {
    const grp = (appState.group_chats || new Array()).find(g => g.id === activeGroupId);
    if (!grp) return;
    document.getElementById('chat-lore-input').value = grp.lore || '';
    document.getElementById('modal-chat-lore').classList.add('show');
    return;
  }
  if (!activeChatUserId) return;
  document.getElementById('chat-lore-input').value = (appState.chat_lores && appState.chat_lores[getDmKey(me.id, activeChatUserId)]) || '';
  document.getElementById('modal-chat-lore').classList.add('show');
}
async function saveChatLore() {
  const me = getMe(); if (!me) return;
  const val = document.getElementById('chat-lore-input').value;
  if (activeGroupId) {
    const grp = (appState.group_chats || new Array()).find(g => g.id === activeGroupId);
    if (grp) grp.lore = val;
    closeModals(); showPush('✅ Лор беседы сохранён!'); await saveAndPushCloud();
    return;
  }
  if (!activeChatUserId) return;
  appState.chat_lores = appState.chat_lores || {};
  appState.chat_lores[getDmKey(me.id, activeChatUserId)] = val;
  closeModals(); showPush('✅ Лор сохранён!'); await saveAndPushCloud();
}
function openStickerShop() {
  const me = getMe(); if (!me) return; if (typeof me.simoleons !== 'number') me.simoleons = 1000;
  const owned = me.sticker_packs || new Array('basic'); document.getElementById('shop-balance').textContent = me.simoleons + ' §';
  const list = document.getElementById('shop-packs-list'); list.innerHTML = '';
  STICKER_PACKS.forEach(p => list.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(el('div', {}, new Array(el('b', { text: p.name }), el('div', { style: 'font-size:18px;', text: p.items.slice(0,6).join(' ') }))), owned.includes(p.id) ? el('span', { style: 'color:#16a34a;font-weight:bold;', text: '✔ Куплено' }) : el('button', { className: 'pill-btn primary', style: 'padding:6px 12px;', text: `${p.price} §`, onClick: () => buyPack(p.id, p.price) })))));
  document.getElementById('modal-shop').classList.add('show');
}
async function buyPack(id, price) { const me = getMe(); if (!me || (me.simoleons || 1000) < price) return; me.simoleons -= price; me.sticker_packs = (me.sticker_packs || new Array('basic')).concat(id); openStickerShop(); showPush('🎉 Куплено!'); await saveAndPushCloud(); }
async function addSimoleons(a) { const me = getMe(); if (!me) return; me.simoleons = (me.simoleons || 1000) + a; openStickerShop(); showPush(`💰 +${a} §!`); await saveAndPushCloud(); }

function openPasswordBookModal() { if (!appState) { try { appState = JSON.parse(localStorage.getItem('kivvi_cached_cloud_state') || 'null'); } catch (e) {} } filterPasswordBook(); document.getElementById('modal-passwords').classList.add('show'); }
function filterPasswordBook() {
  const q = (document.getElementById('pwd-search-input')?.value || '').trim().toLowerCase();
  const accs = ((appState && appState.accounts) || new Array()).filter(a => !q || (a.account_name || '').toLowerCase().includes(q) || (a.username || '').toLowerCase().includes(q));
  const box = document.getElementById('modal-pwd-items'); if (!box) return; box.innerHTML = '';
  accs.forEach(a => box.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;', onClick: () => switchActiveSimById(a.id) }, new Array(el('div', { style: 'display:flex;align-items:center;gap:10px;' }, new Array(renderMiniAva(a, 40), el('div', {}, new Array(el('b', { text: a.account_name }), el('div', { style: 'font-size:12px;color:var(--text-muted);', text: `${a.login} • ${a.password}` }))))), el('button', { className: 'pill-btn primary', style: 'padding:6px 12px;', text: 'Выбрать' })))));
}
async function switchActiveSimById(id) {
  if (!appState) return; appState.current_user = Number(id); viewedProfileId = Number(id); activeChatUserId = null; closeModals();
  if (document.getElementById('screen-login').style.display !== 'none') enterWorkspace(); else renderAll();
  const me = getMe(); if (me) showPush(`👤 Сим: ${me.account_name}`); await saveAndPushCloud();
}
function renderSettings() {
  if (!appState) return; const s = appState.settings || {}, u = getCloudUser();
  document.getElementById('cloud-user-status').textContent = u ? `✅ Облако: ${u.email}` : 'Не подключено';
  const sel = document.getElementById('mobile-sim-switcher');
  if (sel && Array.isArray(appState.accounts)) { sel.innerHTML = ''; appState.accounts.forEach(a => { const o = el('option', { value: a.id, text: `${a.account_name} (${a.username})` }); if (Number(a.id) === Number(appState.current_user)) o.selected = true; sel.appendChild(o); }); }
  document.getElementById('set-provider').value = s.provider || 'deepseek'; document.getElementById('set-api-key').value = s.api_key || ''; document.getElementById('set-world-lore').value = s.world_lore || '';
  const me = getMe(); if (me) document.getElementById('set-sim-prompt').value = me.ai_prompt || '';
}
async function saveAllSettings() {
  if (!appState) return; appState.settings = appState.settings || {};
  appState.settings.provider = document.getElementById('set-provider').value; appState.settings.api_key = document.getElementById('set-api-key').value.trim(); appState.settings.world_lore = document.getElementById('set-world-lore').value.trim();
  const me = getMe(); if (me) me.ai_prompt = document.getElementById('set-sim-prompt').value.trim();
  showPush('✅ Настройки сохранены!'); await saveAndPushCloud();
}
function openSearchModal(v) { const i = document.getElementById('global-search-input'); if (i && typeof v === 'string') i.value = v; runGlobalSearch(); document.getElementById('modal-search').classList.add('show'); }
function runGlobalSearch() {
  const q = (document.getElementById('global-search-input')?.value || '').trim().toLowerCase(), box = document.getElementById('global-search-results'); if (!box || !appState) return; box.innerHTML = '';
  (appState.accounts || new Array()).filter(u => !q || getDisplayName(u).toLowerCase().includes(q) || (u.account_name || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q)).forEach(u => box.appendChild(el('div', { className: 'contact-item', onClick: () => { closeModals(); openSimProfile(u.id); } }, new Array(renderMiniAva(u, 40), el('b', { text: getDisplayName(u) })))));
}
function applyTheme(t, skip = false) {
  currentTheme = t || 'default'; localStorage.setItem('kivvi_theme', currentTheme);
  document.body.classList.remove('theme-default','theme-dark','theme-pink','theme-neon','theme-leopard'); document.body.classList.add('theme-' + currentTheme);
  if (!skip && appState) { const me = getMe(); if (me) me.theme = currentTheme; saveAndPushCloud(); }
}
function cycleTheme() { const o = new Array('default','pink','neon','leopard','dark'); applyTheme(o.at((o.indexOf(currentTheme) + 1) % o.length)); showPush('🎨 Тема изменена'); }
async function saveContactAlias() {
  const me = getMe(); if (!me || !renameTargetId) return;
  me.contact_aliases = me.contact_aliases || {};
  const val = (document.getElementById('rename-contact-input')?.value || '').trim();
  if (val) me.contact_aliases[String(renameTargetId)] = val;
  else delete me.contact_aliases[String(renameTargetId)];
  closeModals(); renderAll(); showPush(val ? `✅ Записан как «${val}»` : '✅ Имя сброшено'); await saveAndPushCloud();
}

async function createGroupChat() {
  const me = getMe(); if (!me) return;
  const title = (document.getElementById('new-group-title')?.value || '').trim() || 'Общая беседа';
  const checks = Array.from(document.querySelectorAll('#new-group-members input:checked')).map(c => Number(c.value));
  if (!checks.length) { showPush('Выбери хотя бы одного сима!'); return; }
  appState.group_chats = appState.group_chats || new Array();
  const gid = 'grp_' + Date.now();
  appState.group_chats.unshift({ id: gid, title: title, members: new Array(Number(me.id)).concat(checks), messages: new Array() });
  closeModals(); openGroupRoom(gid); await saveAndPushCloud();
}

function openGroupRoom(gid) {
  activeGroupId = gid; activeChatUserId = null;
  const isTab = document.body.classList.contains('tablet-mode');
  document.getElementById('chat-list-screen').style.display = isTab ? 'flex' : 'none';
  document.getElementById('chat-room-screen').style.display = 'flex';
  renderChat();
}
function toggleStickerDrawer() {
  const d = document.getElementById('chat-sticker-drawer');
  d.style.display = (d.style.display === 'none') ? 'block' : 'none';
  if (d.style.display === 'block') renderStickers();
}

function renderStickers() {
  const me = getMe(), owned = (me && me.sticker_packs) || new Array('basic'), packs = STICKER_PACKS.filter(p => owned.includes(p.id));
  const tabs = document.getElementById('sticker-pack-tabs'); tabs.innerHTML = '';
  packs.forEach(p => tabs.appendChild(el('button', { className: 'pill-btn' + (p.id === activeStickerPackId ? ' primary' : ''), style: 'padding:4px 10px;font-size:12px;', text: p.name, onClick: () => { activeStickerPackId = p.id; renderStickers(); } })));
  const cur = packs.find(p => p.id === activeStickerPackId) || STICKER_PACKS.at(0), grid = document.getElementById('sticker-grid'); grid.innerHTML = '';
  cur.items.forEach(s => grid.appendChild(el('div', { style: 'cursor:pointer;padding:4px;', text: s, onClick: () => { document.getElementById('chat-input').value += s; } })));
}

function openStickerShop() {
  const me = getMe(); if (!me) return; if (typeof me.simoleons !== 'number') me.simoleons = 1000;
  const owned = me.sticker_packs || new Array('basic'); document.getElementById('shop-balance').textContent = me.simoleons + ' §';
  const list = document.getElementById('shop-packs-list'); list.innerHTML = '';
  STICKER_PACKS.forEach(p => list.appendChild(el('div', { className: 'contact-item', style: 'justify-content:space-between;' }, new Array(el('div', {}, new Array(el('b', { text: p.name }), el('div', { style: 'font-size:18px;', text: p.items.slice(0,6).join(' ') }))), owned.includes(p.id) ? el('span', { style: 'color:#16a34a;font-weight:bold;', text: '✔ Куплено' }) : el('button', { className: 'pill-btn primary', style: 'padding:6px 12px;', text: `${p.price} §`, onClick: () => buyPack(p.id, p.price) })))));
  document.getElementById('modal-shop').classList.add('show');
}

async function buyPack(id, price) {
  const me = getMe(); if (!me || (me.simoleons || 1000) < price) return;
  me.simoleons -= price; me.sticker_packs = (me.sticker_packs || new Array('basic')).concat(id);
  openStickerShop(); showPush('🎉 Куплено!'); await saveAndPushCloud();
}

async function addSimoleons(a) {
  const me = getMe(); if (!me) return;
  me.simoleons = (me.simoleons || 1000) + a;
  openStickerShop(); showPush(`💰 +${a} §!`); await saveAndPushCloud();
}
function openChatRoom(id) {
  activeGroupId = null;
  activeChatUserId = Number(id);
  const isTab = document.body.classList.contains('tablet-mode');
  document.getElementById('chat-list-screen').style.display = isTab ? 'flex' : 'none';
  document.getElementById('chat-room-screen').style.display = 'flex';
  renderChat();
}

function renderChat() {
  const me = getMe(); if (!me) return;
  const chats = appState.chats || {};
  const groups = Array.isArray(appState.group_chats) ? appState.group_chats : new Array();
  const contacts = (appState.accounts || new Array()).filter(a => Number(a.id) !== Number(me.id) && (Number(a.id) === Number(activeChatUserId) || (Array.isArray(chats[getDmKey(me.id, a.id)]) && chats[getDmKey(me.id, a.id)].length > 0)));
  const cList = document.getElementById('chat-contact-list');
  if (cList) {
    cList.innerHTML = '';
    groups.forEach(g => {
      const last = (g.messages || new Array()).at(-1);
      cList.appendChild(el('div', {
        className: 'contact-item' + (g.id === activeGroupId ? ' active' : ''),
        onClick: () => openGroupRoom(g.id)
      }, new Array(
        (() => {
          const av = el('div', { className: 'mini-ava' });
          if (g.avatar) av.appendChild(el('img', { src: g.avatar })); else av.textContent = '👥';
          return av;
        })(),
        el('div', { style: 'flex:1;min-width:0;' }, new Array(
          el('div', { style: 'font-weight:bold;font-size:14px;', text: g.title || 'Беседа' }),
          el('div', { style: 'font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: last ? `${last.sender_name}: ${last.text}` : `Участников: ${(g.members || new Array()).length}` })
        ))
      )));
    });
    if (!contacts.length && !groups.length) {
      cList.appendChild(el('div', { style: 'text-align:center;color:var(--text-muted);padding:20px;', text: 'Пока нет чатов и бесед' }));
    }
    contacts.forEach(c => {
      const last = (chats[getDmKey(me.id, c.id)] || new Array()).at(-1);
      cList.appendChild(el('div', {
        className: 'contact-item' + (!activeGroupId && Number(c.id) === Number(activeChatUserId) ? ' active' : ''),
        onClick: () => openChatRoom(c.id)
      }, new Array(
        renderMiniAva(c, 42),
        el('div', { style: 'flex:1;min-width:0;' }, new Array(
          el('div', { style: 'font-weight:bold;font-size:14px;', text: getDisplayName(c) }),
          el('div', { style: 'font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: last ? last.text : c.username })
        ))
      )));
    });
  }
  const msgBox = document.getElementById('chat-messages'); if (!msgBox) return;
  if (activeGroupId) {
    const grp = groups.find(g => g.id === activeGroupId); if (!grp) return;
    document.getElementById('chat-target-name').textContent = '👥 ' + (grp.title || 'Беседа');
    document.getElementById('chat-target-user').textContent = `Участников: ${(grp.members || new Array()).length}`;
    msgBox.innerHTML = '';
    (grp.messages || new Array()).forEach(m => {
      const isMe = Number(m.sender_id) === Number(me.id);
      const kids = new Array();
      if (!isMe) kids.push(el('div', { style: 'font-size:11px;font-weight:bold;color:var(--sims-blue);margin-bottom:2px;', text: m.sender_name || 'Сим' }));
      kids.push(el('div', { text: m.text || '' }), el('div', { style: 'font-size:10px;opacity:0.65;text-align:right;margin-top:2px;', text: m.time || '' }));
      msgBox.appendChild(el('div', { className: 'msg-bubble ' + (isMe ? 'me' : 'them') }, kids));
    });
    msgBox.scrollTop = msgBox.scrollHeight;
    return;
  }
  const peer = (appState.accounts || new Array()).find(a => Number(a.id) === Number(activeChatUserId)); if (!peer) return;
  document.getElementById('chat-target-name').textContent = getDisplayName(peer);
  document.getElementById('chat-target-user').textContent = peer.username;
  msgBox.innerHTML = '';
  (chats[getDmKey(me.id, peer.id)] || new Array()).forEach(m => {
    const isMe = m.sender_id ? Number(m.sender_id) === Number(me.id) : m.sender === 'me';
    msgBox.appendChild(el('div', { className: 'msg-bubble ' + (isMe ? 'me' : 'them') }, new Array(el('div', { text: m.text || '' }), el('div', { style: 'font-size:10px;opacity:0.65;text-align:right;margin-top:2px;', text: m.time || '' }))));
  });
  msgBox.scrollTop = msgBox.scrollHeight;
}
function openChatInfoModal() {
  const me = getMe(); if (!me) return;
  const titleEl = document.getElementById('chat-info-title');
  const bodyEl = document.getElementById('chat-info-body');
  if (!titleEl || !bodyEl) return;
  bodyEl.innerHTML = '';

  if (activeGroupId) {
    const grp = (appState.group_chats || new Array()).find(g => g.id === activeGroupId);
    if (!grp) return;
    titleEl.textContent = '👥 ' + (grp.title || 'Беседа');
    const renameBtn = el('button', {
      className: 'pill-btn',
      style: 'width:100%;padding:7px;',
      text: '✏️ Переименовать беседу',
      onClick: async () => {
        const next = prompt('Новое название беседы:', grp.title);
        if (next && next.trim()) {
          grp.title = next.trim();
          closeModals(); renderChat(); await saveAndPushCloud();
        }
      }
    });
    bodyEl.appendChild(renameBtn);
    const avaFileInp = el('input', {
      type: 'file',
      accept: 'image/*',
      style: 'display:none;',
      onChange: ev => {
        const file = ev.target.files && ev.target.files.item(0);
        if (!file) return;
        const r = new FileReader();
        r.onload = e => {
          const img = new Image();
          img.onload = async () => {
            const c = document.createElement('canvas');
            c.width = 180; c.height = 180;
            const ctx = c.getContext('2d');
            const minSide = Math.min(img.width, img.height);
            ctx.drawImage(img, (img.width - minSide) / 2, (img.height - minSide) / 2, minSide, minSide, 0, 0, 180, 180);
            grp.avatar = c.toDataURL('image/jpeg', 0.82);
            closeModals(); renderChat(); showPush('🖼️ Аватарка беседы обновлена!'); await saveAndPushCloud();
          };
          img.src = e.target.result;
        };
        r.readAsDataURL(file);
      }
    });
    bodyEl.appendChild(el('label', { className: 'pill-btn primary', style: 'width:100%;padding:7px;' }, new Array('🖼️ Изменить аватарку беседы', avaFileInp)));    
    bodyEl.appendChild(el('div', { style: 'font-size:12px;font-weight:bold;color:var(--text-muted);margin-top:4px;', text: `Участники (${(grp.members || new Array()).length}):` }));
    const accs = appState.accounts || new Array();
    (grp.members || new Array()).forEach(mid => {
      const u = accs.find(a => Number(a.id) === Number(mid));
      if (u) {
        bodyEl.appendChild(el('div', {
          className: 'contact-item',
          onClick: () => { closeModals(); openSimProfile(u.id); }
        }, new Array(
          renderMiniAva(u, 36),
          el('div', {}, new Array(
            el('b', { text: getDisplayName(u) }),
            el('div', { style: 'font-size:11px;color:var(--sims-blue);', text: u.username })
          ))
        )));
      }
    });
    document.getElementById('modal-chat-info').classList.add('show');
    return;
  }

  const peer = (appState.accounts || new Array()).find(a => Number(a.id) === Number(activeChatUserId));
  if (!peer) return;
  titleEl.textContent = '👤 ' + getDisplayName(peer);
  bodyEl.appendChild(el('div', { className: 'contact-item', onClick: () => { closeModals(); openSimProfile(peer.id); } }, new Array(
    renderMiniAva(peer, 44),
    el('div', {}, new Array(
      el('b', { text: peer.account_name }),
      el('div', { style: 'font-size:12px;color:var(--sims-blue);', text: `${peer.username} • ${peer.city || 'Виллоу Крик'}` })
    ))
  )));
  bodyEl.appendChild(el('button', {
    className: 'pill-btn',
    style: 'width:100%;',
    text: '✏️ Записать контакт (переименовать)',
    onClick: () => { closeModals(); openRenameContactModal(); }
  }));
  document.getElementById('modal-chat-info').classList.add('show');
}

async function clearChatHistory() {
  const me = getMe(); if (!me) return;
  if (!confirm('Очистить всю историю сообщений в этом чате?')) return;
  if (activeGroupId) {
    const grp = (appState.group_chats || new Array()).find(g => g.id === activeGroupId);
    if (grp) grp.messages = new Array();
  } else if (activeChatUserId) {
    const ck = getDmKey(me.id, activeChatUserId);
    if (appState.chats) appState.chats[ck] = new Array();
  }
  renderChat();
  showPush('🧹 История очищена');
  await saveAndPushCloud();
}

async function deleteCurrentChat() {
  const me = getMe(); if (!me) return;
  if (!confirm('Удалить этот чат из списка?')) return;
  if (activeGroupId) {
    appState.group_chats = (appState.group_chats || new Array()).filter(g => g.id !== activeGroupId);
    activeGroupId = null;
  } else if (activeChatUserId) {
    const ck = getDmKey(me.id, activeChatUserId);
    if (appState.chats) delete appState.chats[ck];
    activeChatUserId = null;
  }
  closeChatRoom();
  showPush('🗑️ Чат удалён');
  await saveAndPushCloud();
}
window.addEventListener('DOMContentLoaded', () => {
  buildMobileUI(); applyTheme(currentTheme, true);
  if (localStorage.getItem('kivvi_layout_mode') === 'tablet') toggleLayoutMode();
  try { const c = localStorage.getItem('kivvi_cached_cloud_state'); if (c) appState = JSON.parse(c); } catch (e) {}
  if (getCloudUser() && appState && Array.isArray(appState.accounts) && appState.accounts.length > 0) { enterWorkspace(); forceCloudSync(true); }
  setInterval(() => { if (getCloudUser() && appState) forceCloudSync(true); }, 4000);
});
window.applyCloudState = function(newState) {
    if (!newState || !Array.isArray(newState.accounts)) return;
    const prevUser = appState ? appState.current_user : null;
    appState = newState;
    window.appState = newState;
    if (prevUser && appState.accounts.some(a => Number(a.id) === Number(prevUser))) {
        appState.current_user = prevUser;
    }

    // Переводим ключи переписок из формата ПК ("5_7") в формат мобильного getDmKey(5, 7)
    if (appState.chats && typeof getDmKey === 'function') {
        Object.keys(appState.chats).forEach(k => {
            const m = k.match(/^(\d+)_(\d+)$/);
            if (m) {
                const mobKey = getDmKey(Number(m[1]), Number(m[2]));
                if (mobKey && mobKey !== k) {
                    appState.chats[mobKey] = appState.chats[k];
                }
            }
        });
    }

    if (typeof renderAll === 'function') renderAll();
    if (typeof renderFeed === 'function') renderFeed();
    if (typeof renderChat === 'function') renderChat();
    if (typeof renderProfile === 'function') renderProfile();
    if (typeof renderFriends === 'function') renderFriends();
};
