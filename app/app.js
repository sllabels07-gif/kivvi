const I18N = {
    ru: {
        nav_feed: 'Лента', nav_sims: 'Симы', nav_search: 'Поиск', nav_events: 'Мероприятия', nav_settings: 'Настройки',
        menu_profile: 'Мой профиль', menu_friends: 'Мои друзья', menu_chats: 'Мои чаты',
        menu_subs: 'Мои подписчики', menu_blocked: 'Заблокированные', menu_export: 'Выгрузить на сайт',
        lbl_lang: 'Язык интерфейса / Language:'
    },
    en: {
        nav_feed: 'Feed', nav_sims: 'Sims', nav_search: 'Search', nav_events: 'Events', nav_settings: 'Settings',
        menu_profile: 'My Profile', menu_friends: 'My Friends', menu_chats: 'My Chats',
        menu_subs: 'Followers', menu_blocked: 'Blocked', menu_export: 'Export to Web',
        lbl_lang: 'Interface Language:'
    }
};

function applyLanguage(lang) {
    const dict = I18N[lang] || I18N.ru;
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (dict[key]) el.innerText = dict[key];
    });
}

async function changeAppLang(lang) {
    applyLanguage(lang);
    await pywebview.api.save_settings({ lang: lang });
    showPush(lang === 'en' ? 'Language switched to English!' : 'Язык переключён на русский!');
}
const pywebview = {
    api: {
        _post: async (path, body) => {
            const r = await fetch(path, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(body || {})
            });
            return await r.json();
        },
        get_state: () => pywebview.api._post('/api/get_state'),
        login: (login, password) => pywebview.api._post('/api/login', {login, password}),
        register: (login, password, name, username, is_fake) => pywebview.api._post('/api/register', {login, password, name, username, is_fake}),
        logout: () => pywebview.api._post('/api/logout'),
        update_profile: (d) => pywebview.api._post('/api/update_profile', d),
        relation: (target_id, action) => pywebview.api._post('/api/relation', {target_id, action}),
        create_post: (title, text) => pywebview.api._post('/api/create_post', {title, text}),
        toggle_like: (post_id) => pywebview.api._post('/api/toggle_like', {post_id}),
        repost_to_chat: (target_id, post_id) => pywebview.api._post('/api/repost_to_chat', {target_id, post_id}),
        add_comment: (post_id, text) => pywebview.api._post('/api/add_comment', {post_id, text}),
		delete_account: (d) => pywebview.api._post('/api/delete_account', d),
        clear_data: (d) => pywebview.api._post('/api/clear_data', d),
        save_settings: (d) => pywebview.api._post('/api/save_settings', d),
        send_chat_message: (target_id, text, time, date) => pywebview.api._post('/api/chat', {target_id, text, time, date}),
        close_app: () => window.close()
    }
};

let appState = null;
let viewedProfileId = null;
let activeChatUserId = null;
let openedChatIds = [];
let activeGroupId = null
let skipAutoSelectChat = false;
let feedFilter = 'all';
let repostPostId = null;
let selectedRepostTarget = null;
let pushTimer = null;
function renderMiniAva(u, size) {
    const s = size ? 'width:' + size + 'px;height:' + size + 'px;' : '';
    const v = getContactView(u);
    if (v.avatar) {
        return '<div class="mini-ava" style="' + s + 'overflow:hidden;padding:0;"><img src="' + v.avatar + '" style="width:100%;height:100%;object-fit:cover;"></div>';
    }
    const letter = v.name ? v.name.charAt(0) : '?';
    return '<div class="mini-ava" style="' + s + '">' + letter + '</div>';
}

function getContactView(u) {
    if (!u) return { name: 'Неизвестно', avatar: '' };
    const me = appState ? appState.accounts.find(a => a.id === appState.current_user) : null;
    const custom = (me && me.custom_contacts) ? me.custom_contacts[String(u.id)] : null;
    return {
        name: (custom && custom.alias) ? custom.alias : u.account_name,
        avatar: (custom && custom.avatar) ? custom.avatar : u.avatar
    };
}

window.addEventListener('DOMContentLoaded', async () => {
    appState = await pywebview.api.get_state();
    if (appState && appState.current_user) enterWorkspace();
});

function showPush(text) {
    const el = document.getElementById('push-toast');
    document.getElementById('push-text').innerText = text;
    el.classList.add('show');
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => el.classList.remove('show'), 4000);
}
function closePush() { document.getElementById('push-toast').classList.remove('show'); }

function toggleRegForm(s) {
    document.getElementById('login-form').style.display = s ? 'none' : 'block';
    document.getElementById('reg-form').style.display = s ? 'block' : 'none';
}

async function doLogin() {
    const res = await pywebview.api.login(document.getElementById('login-input').value, document.getElementById('pass-input').value);
    if (res.ok) { appState = await pywebview.api.get_state(); enterWorkspace(); }
    else document.getElementById('login-error').innerText = res.error;
}

async function quickLogin(l, p) {
    closeModals();
    const res = await pywebview.api.login(l, p);
    if (res.ok) { appState = await pywebview.api.get_state(); enterWorkspace(); }
}

async function doRegister() {
    const res = await pywebview.api._post('/api/register', {
        login: document.getElementById('reg-login').value,
        password: document.getElementById('reg-pass').value,
        name: document.getElementById('reg-name').value,
        username: document.getElementById('reg-user').value,
        is_fake: document.getElementById('reg-fake').checked,
        avatar: regAvatarUrl
    });
    if (res.ok) {
        regAvatarUrl = '';
        document.getElementById('reg-photo-status').innerText = '';
        appState = await pywebview.api.get_state();
        toggleRegForm(false);
        enterWorkspace();
    } else {
        alert(res.error);
    }
}

async function doLogout() {
	openedChatIds = [];
    await pywebview.api.logout();
    document.getElementById('main-workspace').style.display = 'none';
    document.getElementById('screen-login').style.display = 'flex';
}

async function enterWorkspace() {
    document.getElementById('screen-login').style.display = 'none';
    document.getElementById('main-workspace').style.display = 'flex';
    viewedProfileId = appState.current_user;
    openedChatIds = [];
    activeChatUserId = null;
    activeGroupId = null;
    await loadCustomThemes();
    const me = appState.accounts.find(a => a.id === appState.current_user);
    applyTheme((me && me.theme) ? me.theme : 'default', true);
    updatePinButtonUI();
    window._settingsInitialized = false;
    renderAll();
    switchView('profile');
}

window.addEventListener('focus', async () => {
    const fresh = await pywebview.api.get_state();
    if (fresh && fresh.current_user && (!appState || fresh.current_user !== appState.current_user)) {
        appState = fresh;
        enterWorkspace();
        const me = appState.accounts.find(a => a.id === appState.current_user);
        if (me) showPush('Активный сим: ' + me.account_name);
    }
});

function switchView(v) {
    document.querySelectorAll('.view-panel').forEach(el => el.classList.remove('active'));
    document.getElementById('view-' + v).classList.add('active');
    renderAll();
    const navTitle = document.getElementById('left-nav-title');
    if (navTitle) {
        const isEn = (appState.settings?.lang === 'en');
        const map = {
            feed: isEn ? 'Feed' : 'Лента',
            sims: isEn ? 'Sims' : 'Симы',
            friends: isEn ? 'Friends' : 'Мои друзья',
            profile: isEn ? (viewedProfileId === appState.current_user ? 'My Profile' : 'Profile') : (viewedProfileId === appState.current_user ? 'Мой профиль' : 'Профиль'),
            chat: isEn ? 'Chats' : 'Чаты',
            settings: isEn ? 'Settings' : 'Настройки'
        };
        navTitle.innerText = map[v] || (isEn ? 'Menu' : 'Навигация');
    }
}

function openMyProfile() { viewedProfileId = appState.current_user; switchView('profile'); }
function openSimProfile(id) { viewedProfileId = id; switchView('profile'); }

function renderAll() {
    if (!appState) return;
    renderFeed();
    renderProfile();
    renderSimsList();
    renderChat();
    renderSettings();
    renderFriendsPage();
}

function setFeedFilter(f, btn) {
    feedFilter = f;
    btn.parentElement.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderFeed();
}

function renderPostCard(p) {
    const likesArr = p.liked_by || new Array();
    const me = appState.accounts.find(a => a.id === appState.current_user);
    const comms = (p.comments || new Array()).map((c, idx) => {
        const canDelComm = (p.author_id === appState.current_user) ||
                           (c.author_id === appState.current_user) ||
                           (me && c.author === me.account_name);
        const delCommBtn = canDelComm
            ? '<span style="float:right;color:#E53E3E;cursor:pointer;font-weight:bold;padding-left:6px;" title="Удалить комментарий" onclick="deleteComment(' + p.id + ',' + idx + ')">✕</span>'
            : '';
        return '<div class="comment-item">' + delCommBtn + '<b>' + c.author + ':</b> ' + c.text + '</div>';
    }).join('');
    const author = appState.accounts.find(a => a.id === p.author_id);
    const imgHtml = p.image
        ? '<img src="' + p.image + '" style="width:100%;max-height:180px;object-fit:cover;border-radius:7px;margin-top:5px;">'
        : '';
    const isMyPost = p.author_id === appState.current_user;
    const delBtn = isMyPost
        ? '<button class="pill-btn" style="margin-left:auto;padding:2px 7px;font-size:10px;color:#E53E3E;" title="Удалить пост" onclick="event.stopPropagation();deletePost(' + p.id + ')">🗑️</button>'
        : '';
    return '<div class="post-card">' +
        '<div class="post-author" style="cursor:pointer;" onclick="openSimProfile(' + p.author_id + ')">' +
        renderMiniAva(author) +
        '<div><div style="font-weight:bold;font-size:12px;">' + p.author_name + '</div>' +
        '<div class="username-tag" style="font-size:10px;">' + p.username + '</div></div>' +
        delBtn + '</div>' +
        '<div style="font-weight:bold;font-size:11px;color:var(--sims-dark-blue);margin-bottom:3px;">' + p.title + '</div>' +
        '<div class="post-body">' + p.text + '</div>' +
        imgHtml +
        comms +
        '<div class="post-actions">' +
        '<img src="img/icon_like.png" class="glossy-icon" style="width:18px;height:18px;" onclick="toggleLike(' + p.id + ')">' +
        '<span style="color:var(--sims-blue);font-weight:bold;font-size:11px;cursor:pointer;" onclick="openLikesModal(' + p.id + ')">' + likesArr.length + '</span>' +
        '<img src="img/icon_repost.png" class="glossy-icon" style="width:18px;height:18px;" onclick="openRepostModal(' + p.id + ')">' +
        '<input type="text" id="comm-in-' + p.id + '" placeholder="Написать комментарий...">' +
        '<button class="pill-btn primary" style="padding:2px 9px;font-size:10px;" onclick="submitComment(' + p.id + ')">ОПУБЛИКОВАТЬ</button>' +
        '</div></div>';
}

function deletePost(id) {
    askConfirmDelete('Вы точно хотите удалить этот пост?', async () => {
        const res = await pywebview.api._post('/api/delete_post', { post_id: id });
        if (res.ok) {
            appState = await pywebview.api.get_state();
            renderAll();
            showPush('Пост удалён!');
        } else {
            alert(res.error || 'Не удалось удалить пост');
        }
    });
}

function deleteComment(postId, commentIndex) {
    askConfirmDelete('Удалить этот комментарий?', async () => {
        const res = await pywebview.api._post('/api/delete_comment', {
            post_id: postId,
            comment_index: commentIndex
        });
        if (res.ok) {
            appState = await pywebview.api.get_state();
            renderAll();
            showPush('Комментарий удалён!');
        }
    });
}

function renderFeed() {
    const me = appState.accounts.find(a => a.id === appState.current_user);
    let posts = appState.posts;
    if (feedFilter === 'friends' && me) posts = posts.filter(p => p.author_id === me.id || (me.friends || new Array()).includes(p.author_id));
    if (feedFilter === 'subs' && me) posts = posts.filter(p => p.author_id === me.id || (me.subscriptions || new Array()).includes(p.author_id));
    document.getElementById('feed-posts-list').innerHTML = posts.map(renderPostCard).join('');

    const others = appState.accounts.filter(a => a.id !== appState.current_user);
    document.getElementById('suggested-friends').innerHTML = others.map(a =>
        '<div class="contact-item" style="flex-direction:column;align-items:flex-start;">' +
        '<div style="display:flex;align-items:center;gap:6px;cursor:pointer;" onclick="openSimProfile(' + a.id + ')">' +
        renderMiniAva(a) +
        '<div><div style="font-weight:bold;font-size:11px;">' + a.account_name + '</div>' +
        '<div class="username-tag" style="font-size:10px;">' + a.username + '</div></div></div>' +
        '<div class="icon-actions-row" style="margin-top:4px;width:100%;">' +
        '<img src="img/icon_friends.png" class="glossy-icon" style="width:18px;height:18px;" onclick="quickRel(' + a.id + ',\'friend\')">' +
        '<img src="img/icon_subscribe.png" class="glossy-icon" style="width:18px;height:18px;" onclick="quickRel(' + a.id + ',\'subscribe\')">' +
        '<img src="img/icon_message.png" class="glossy-icon" style="width:18px;height:18px;" onclick="activeChatUserId=' + a.id + ';switchView(\'chat\')">' +
        '<img src="img/icon_block.png" class="glossy-icon" style="width:18px;height:18px;" onclick="quickRel(' + a.id + ',\'block\')">' +
        '</div></div>'
    ).join('');
    renderFeedSidebar();
}

function renderFeedSidebar() {
    const evBox = document.getElementById('feed-events-list');
    if (evBox) {
        const events = appState.game_events || [];
        if (events.length > 0) {
            evBox.innerHTML = events.map((ev, idx) =>
                `<div style="border-bottom:1px solid #eef6fb; padding-bottom:5px;">
                    <div style="font-weight:bold; color:#1b6ca8;">${ev.icon || '🎉'} ${ev.title}</div>
                    <div style="font-size:10px; color:var(--text-muted);">${ev.place || 'Городское событие'} • ${ev.time || 'Скоро'}</div>
                    ${ev.zone_id ? `<button class="pill-btn primary" style="margin-top:4px; padding:2px 8px; font-size:10px; width:100%;" onclick="travelToGameEvent(${idx})">Перейти →</button>` : ''}
                </div>`
            ).join('');
        } else {
            evBox.innerHTML = '<div style="color:var(--text-muted); font-size:11px;">Сейчас в городке тихо — зайди в игру, чтобы подтянуть фестивали!</div>';
        }
    }

    const topBox = document.getElementById('feed-top-users');
    if (topBox) {
        const counts = {};
        (appState.posts || []).forEach(p => {
            counts[p.author_id] = (counts[p.author_id] || 0) + 1;
        });
        const ranked = (appState.accounts || [])
            .map(a => ({ acc: a, cnt: counts[a.id] || 0 }))
            .filter(x => x.cnt > 0)
            .sort((a, b) => b.cnt - a.cnt)
            .slice(0, 5);

        if (ranked.length > 0) {
            topBox.innerHTML = ranked.map((item, i) =>
                `<div onclick="openSimProfile(${item.acc.id})" style="cursor:pointer; display:flex; justify-content:space-between; align-items:center; padding:2px 0;">
                    <span><b>${i + 1}.</b> ${item.acc.account_name} ${i === 0 ? '👑' : '⭐'}</span>
                    <span class="username-tag">${item.cnt} п.</span>
                </div>`
            ).join('');
        } else {
            topBox.innerHTML = '<div style="color:var(--text-muted); font-size:11px;">Пока нет постов для рейтинга</div>';
        }
    }
}

async function travelToGameEvent(idx) {
    const ev = (appState.game_events || [])[idx];
    if (!ev) return;
    if (!confirm(`Вы действительно хотите отправиться на мероприятие «${ev.title}» (${ev.place || 'участок события'})?`)) return;
    const res = await pywebview.api._post('/api/travel_event', { zone_id: ev.zone_id, title: ev.title });
    if (res && res.ok) {
        showPush(`Команда отправлена в The Sims 4! Переходим на «${ev.title}»...`);
    }
}

function renderProfile() {
    const u = appState.accounts.find(a => Number(a.id) === Number(viewedProfileId)) || appState.accounts.at(0);
    const isMe = Number(u.id) === Number(appState.current_user);
    document.getElementById('prof-acc-name').innerText = u.account_name;
    document.getElementById('prof-username').innerText = u.username;
    document.getElementById('prof-quote').innerText = u.quote;
    const pParts = (u.account_name || '').trim().split(/\s+/);
    document.getElementById('prof-fname').innerText = u.first_name || pParts[0] || '-';
    document.getElementById('prof-lname').innerText = u.last_name || pParts.slice(1).join(' ') || '-';

    const traitsBox = document.getElementById('prof-traits-box');
    if (traitsBox) {
        const uTraits = Array.isArray(u.traits) ? u.traits : [];
        if (uTraits.length > 0) {
            traitsBox.innerHTML = uTraits.map(tName => {
                const found = SIMS4_TRAITS.find(x => x.name === tName);
                const ico = found ? found.icon : '✨';
                return `<div class="trait-box" title="${tName}">${ico}</div>`;
            }).join('');
        } else {
            traitsBox.innerHTML = '<div class="trait-box">🎲</div><div class="trait-box">🎲</div><div class="trait-box">🎲</div>';
        }
    }
    document.getElementById('prof-age').innerText = u.age;
    document.getElementById('prof-city').innerText = u.city;
    document.getElementById('prof-rel').innerText = u.relationship;
    document.getElementById('prof-bio').innerText = u.bio;
    const pBox = document.getElementById('prof-photo-box');
    pBox.innerHTML = u.avatar ? '<img src="' + u.avatar + '" style="width:100%;height:100%;object-fit:cover;">' : 'Ваше фото';

    const setDisp = (id, val) => { const el = document.getElementById(id); if (el) el.style.display = val; };
    setDisp('btn-edit-prof', isMe ? 'inline-block' : 'none');
    setDisp('my-stats-row', isMe ? 'flex' : 'none');
    setDisp('other-actions-row', isMe ? 'none' : 'grid');
    setDisp('btn-alias-prof', isMe ? 'none' : 'inline-block');
    setDisp('my-post-composer', isMe ? 'block' : 'none');

    const otherRow = document.getElementById('other-actions-row');
    if (otherRow && !isMe) {
        const me = appState.accounts.find(a => Number(a.id) === Number(appState.current_user)) || {};
        const isFriend = (me.friends || []).includes(u.id);
        const isSent = (me.sent_requests || []).includes(u.id);
        const isIncoming = (me.friend_requests || []).includes(u.id);
        const isSub = (me.subscriptions || []).includes(u.id);
        const isBlocked = (me.blocked || []).includes(u.id);

        let friendBtns = '';
        if (isFriend) {
            friendBtns = `<button class="pill-btn" onclick="quickRel(${u.id}, 'friend')" title="Удалить из друзей">В друзьях</button>`;
        } else if (isIncoming) {
            friendBtns = `
                <button class="pill-btn primary" onclick="quickRel(${u.id}, 'accept_friend')">Принять</button>
                <button class="pill-btn" onclick="quickRel(${u.id}, 'decline_friend')">Отклонить</button>`;
        } else if (isSent) {
            friendBtns = `<button class="pill-btn" onclick="quickRel(${u.id}, 'friend')" title="Нажмите, чтобы отменить заявку">Заявка отправлена</button>`;
        } else {
            friendBtns = `<button class="pill-btn primary" onclick="quickRel(${u.id}, 'friend')">В друзья</button>`;
        }

        otherRow.innerHTML = `
            ${friendBtns}
            <button class="pill-btn" onclick="quickRel(${u.id}, 'subscribe')">${isSub ? 'Подписан(а)' : 'Подписаться'}</button>
            <button class="pill-btn" onclick="activeChatUserId=${u.id}; switchView('chat')">Написать</button>
            <button class="pill-btn" onclick="quickRel(${u.id}, 'block')">${isBlocked ? 'Разблок.' : 'ЧС'}</button>
            <button class="pill-btn" style="grid-column: span 2;" onclick="inviteSimToParty(${u.id})">🎉 Позвать на тусовку</button>
        `;
    }

    document.getElementById('stat-friends-cnt').innerText = (u.friends || []).length;
    document.getElementById('stat-subs-cnt').innerText = (u.subscriptions || []).length;

    const friends = appState.accounts.filter(a => (u.friends || []).includes(a.id));
    document.getElementById('prof-friends-grid').innerHTML = friends.length
        ? friends.map(f => {
            const avaHtml = f.avatar
                ? `<img src="${f.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`
                : f.account_name.charAt(0);
            return `<div class="friend-tile" onclick="openSimProfile(${f.id})"><div class="mini-ava" style="margin:0 auto 3px;overflow:hidden;">${avaHtml}</div>${f.first_name || f.account_name.split(' ')[0]}</div>`;
        }).join('')
        : '<div style="grid-column:span 3;text-align:center;font-size:10px;color:var(--text-muted);">Пока нет друзей</div>';

    const up = appState.posts.filter(p => {
        if (Number(p.author_id) !== Number(u.id)) return false;
        if (p.author_name && p.author_name !== u.account_name) return false;
        return true;
    });
    document.getElementById('profile-posts-list').innerHTML = up.length
        ? up.map(renderPostCard).join('')
        : '<div style="text-align:center;color:var(--text-muted);font-size:11px;margin-top:15px;">Пока нет записей</div>';
}

function renderSimsList() {
    document.getElementById('all-sims-list').innerHTML = appState.accounts.map(a => {
        const avaHtml = a.avatar
            ? `<img src="${a.avatar}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`
            : a.account_name.charAt(0);
        return `<div class="friend-tile" style="padding:10px;" onclick="openSimProfile(${a.id})">
            <div class="mini-ava" style="margin:0 auto 4px;width:36px;height:36px;overflow:hidden;">${avaHtml}</div>
            <div style="font-size:12px;">${a.account_name}</div>
            <div class="username-tag" style="font-size:10px;">${a.username}</div>
        </div>`;
    }).join('');
}
let currentFriendsTab = 'friends';

function setFriendsTab(tab) {
    currentFriendsTab = tab;
    ['friends', 'followers', 'subs', 'blocked'].forEach(t => {
        const btn = document.getElementById('ftab-' + t);
        if (btn) btn.className = (t === tab) ? 'pill-btn primary' : 'pill-btn';
    });
    renderFriendsPage();
}

function renderFriendsPage() {
    const box = document.getElementById('friends-center-list');
    if (!box || !appState || !appState.accounts) return;
    const me = appState.accounts.find(a => a.id === appState.current_user);
    if (!me) return;

    const friendsIds = me.friends || [];
    const subsIds = me.subscriptions || [];
    const blockedIds = me.blocked || [];
    const followersIds = appState.accounts
        .filter(a => a.id !== me.id && (a.subscriptions || []).includes(me.id))
        .map(a => a.id);
    const inReqIds = me.friend_requests || [];
    const outReqIds = me.sent_requests || [];

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    setTxt('fcnt-friends', friendsIds.length);
    setTxt('fcnt-followers', followersIds.length);
    setTxt('fcnt-subs', subsIds.length);
    setTxt('fcnt-blocked', blockedIds.length);
    setTxt('fcnt-in', inReqIds.length);
    setTxt('fcnt-out', outReqIds.length);

    const titles = {
        friends: '👥 Мои друзья',
        followers: '🔔 Мои подписчики',
        subs: '⭐ На кого я подписан(а)',
        blocked: '🚫 Чёрный список'
    };
    setTxt('friends-center-title', titles[currentFriendsTab] || 'Связи');

    let targetIds = friendsIds;
    if (currentFriendsTab === 'followers') targetIds = followersIds;
    if (currentFriendsTab === 'subs') targetIds = subsIds;
    if (currentFriendsTab === 'blocked') targetIds = blockedIds;

    const listUsers = appState.accounts.filter(a => targetIds.includes(a.id));
    if (listUsers.length === 0) {
        box.innerHTML = '<div style="text-align:center; color:var(--text-muted); padding:20px; font-size:12px;">В этом разделе пока никого нет</div>';
    } else {
        box.innerHTML = listUsers.map(u => {
            let actionBtn = `<button class="pill-btn" onclick="quickRel(${u.id}, 'friend')">Удалить из друзей</button>`;
            if (currentFriendsTab === 'followers') {
                const isFr = friendsIds.includes(u.id);
                actionBtn = isFr
                    ? `<button class="pill-btn" onclick="openSimProfile(${u.id})">Профиль</button>`
                    : `<button class="pill-btn primary" onclick="quickRel(${u.id}, 'friend')">➕ В друзья</button>`;
            } else if (currentFriendsTab === 'subs') {
                actionBtn = `<button class="pill-btn" onclick="quickRel(${u.id}, 'subscribe')">Отписаться</button>`;
            } else if (currentFriendsTab === 'blocked') {
                actionBtn = `<button class="pill-btn primary" onclick="quickRel(${u.id}, 'block')">🔓 Разблокировать</button>`;
            }

            return `<div class="contact-item" style="justify-content:space-between; align-items:center; padding:6px 8px;">
                <div style="display:flex; align-items:center; gap:8px; cursor:pointer;" onclick="openSimProfile(${u.id})">
                    ${renderMiniAva(u)}
                    <div>
                        <div style="font-weight:bold; font-size:12px;">${u.account_name}</div>
                        <div class="username-tag" style="font-size:10px;">${u.username} • ${u.city || ''}</div>
                    </div>
                </div>
                <div style="display:flex; gap:5px;">
                    ${currentFriendsTab !== 'blocked' ? `<button class="pill-btn" onclick="activeChatUserId=${u.id}; switchView('chat')">💬 Написать</button>` : ''}
                    ${actionBtn}
                </div>
            </div>`;
        }).join('');
    }

    // Правая колонка: Входящие заявки
    const inBox = document.getElementById('friends-incoming-list');
    if (inBox) {
        const inUsers = appState.accounts.filter(a => inReqIds.includes(a.id));
        inBox.innerHTML = inUsers.length ? inUsers.map(u => `
            <div style="background:#fff; border:1px solid #cce7f7; border-radius:8px; padding:6px;">
                <div style="display:flex; align-items:center; gap:6px; cursor:pointer; margin-bottom:5px;" onclick="openSimProfile(${u.id})">
                    ${renderMiniAva(u)}
                    <div><b>${u.account_name}</b><div class="username-tag" style="font-size:10px;">${u.username}</div></div>
                </div>
                <div style="display:flex; gap:4px;">
                    <button class="pill-btn primary" style="flex:1; padding:2px 6px; font-size:10px;" onclick="quickRel(${u.id}, 'accept_friend')">✔ Принять</button>
                    <button class="pill-btn" style="flex:1; padding:2px 6px; font-size:10px;" onclick="quickRel(${u.id}, 'decline_friend')">✖ Отклонить</button>
                </div>
            </div>
        `).join('') : '<div style="color:var(--text-muted); font-size:11px;">Новых заявок нет</div>';
    }

    // Правая колонка: Исходящие заявки
    const outBox = document.getElementById('friends-outgoing-list');
    if (outBox) {
        const outUsers = appState.accounts.filter(a => outReqIds.includes(a.id));
        outBox.innerHTML = outUsers.length ? outUsers.map(u => `
            <div style="background:#fff; border:1px solid #e2eef5; border-radius:8px; padding:6px; display:flex; justify-content:space-between; align-items:center;">
                <span style="cursor:pointer; font-weight:bold;" onclick="openSimProfile(${u.id})">${u.account_name}</span>
                <button class="pill-btn" style="padding:2px 6px; font-size:10px;" onclick="quickRel(${u.id}, 'friend')">Отменить</button>
            </div>
        `).join('') : '<div style="color:var(--text-muted); font-size:11px;">Нет отправленных заявок</div>';
    }
}
async function publishPost() {
    const res = await pywebview.api._post('/api/create_post', {
        title: document.getElementById('new-post-title').value,
        text: document.getElementById('new-post-text').value,
        image: attachedPostPhoto
    });
    if (res.ok) {
        appState = await pywebview.api.get_state();
        attachedPostPhoto = '';
        document.getElementById('post-photo-preview').innerText = '';
        document.getElementById('new-post-title').value = '';
        document.getElementById('new-post-text').value = '';
        renderAll();
        showPush('Запись опубликована!');
    }
}

async function submitComment(postId) {
    const inputs = document.querySelectorAll('[id="comm-in-' + postId + '"]');
    let activeInput = null;
    let txt = '';
    inputs.forEach(el => {
        if (el.value && el.value.trim()) {
            activeInput = el;
            txt = el.value.trim();
        }
    });
    if (!txt) return;
    const res = await pywebview.api._post('/api/add_comment', { post_id: postId, text: txt });
    if (res && res.ok) {
        if (activeInput) activeInput.value = '';
        appState = await pywebview.api.get_state();
        renderAll();
    }
}

async function toggleLike(id) {
    const res = await pywebview.api.toggle_like(id);
    if (res.ok) { appState = await pywebview.api.get_state(); renderAll(); }
}

function openLikesModal(id) {
    const p = appState.posts.find(x => x.id === id);
    const ids = p ? (p.liked_by || new Array()) : new Array();
    const users = appState.accounts.filter(a => ids.includes(a.id));
    document.getElementById('likes-list-box').innerHTML = users.length
        ? users.map(u => '<div class="contact-item" onclick="closeModals();openSimProfile(' + u.id + ')"><div class="mini-ava">' + u.account_name.charAt(0) + '</div><div><b>' + u.account_name + '</b><div class="username-tag" style="font-size:10px;">' + u.username + '</div></div></div>').join('')
        : '<div style="text-align:center;font-size:11px;color:var(--text-muted);padding:10px;">Пока никто не лайкнул</div>';
    document.getElementById('modal-likes').classList.add('show');
}

function openRepostModal(id) {
    repostPostId = id;
    const others = appState.accounts.filter(a => a.id !== appState.current_user);
    if (!others.some(u => u.id === selectedRepostTarget)) {
        selectedRepostTarget = others.length ? others[0].id : null;
    }
    renderRepostTargets();
    document.getElementById('modal-repost').classList.add('show');
}

function renderRepostTargets() {
    const others = appState.accounts.filter(a => a.id !== appState.current_user);
    document.getElementById('repost-targets-box').innerHTML = others.map(u => {
        const v = getContactView(u);
        const isSel = u.id === selectedRepostTarget;
        const st = isSel ? 'border: 2px solid #2889C8 !important; background: rgba(40,137,200,0.15) !important;' : '';
        return '<div class="contact-item ' + (isSel ? 'active' : '') + '" style="' + st + '" onclick="selectedRepostTarget=' + u.id + ';renderRepostTargets();">' +
            renderMiniAva(u) +
            '<div><b>' + v.name + '</b><div class="username-tag" style="font-size:10px;">' + u.username + '</div></div></div>';
    }).join('');
}

async function confirmRepost() {
    if (!repostPostId || !selectedRepostTarget) return;
    const res = await pywebview.api.repost_to_chat(selectedRepostTarget, repostPostId);
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        closeModals();
        renderAll();
        showPush('Пост отправлен в личные сообщения!');
    }
}

async function toggleRelation(act) {
    const res = await pywebview.api.relation(viewedProfileId, act);
    if (res.ok) { appState = await pywebview.api.get_state(); renderAll(); showPush(res.msg); }
}
async function quickRel(tid, act) {
    const res = await pywebview.api.relation(tid, act);
    if (res.ok) { appState = await pywebview.api.get_state(); renderAll(); showPush(res.msg); }
}
function startChatWithViewed() { activeChatUserId = viewedProfileId; switchView('chat'); }
function blockCurrentChatUser() { if (activeChatUserId) quickRel(activeChatUserId, 'block'); }

function openUserListModal(type) {
    const me = appState.accounts.find(a => a.id === appState.current_user);
    const titles = { friends: 'Мои друзья и заявки', subscriptions: 'Мои подписки', followers: 'Мои подписчики', blocked: 'Заблокированные' };
    document.getElementById('userlist-title').innerText = titles[type] || 'Список';
    const box = document.getElementById('userlist-items');
    let html = '';

    if (type === 'friends' && me) {
        const reqIds = me.friend_requests || [];
        const reqUsers = appState.accounts.filter(a => reqIds.includes(a.id));
        if (reqUsers.length > 0) {
            html += '<div style="font-size:12px; font-weight:bold; color:#1b6ca8; margin-bottom:6px;">📩 Входящие заявки в друзья (' + reqUsers.length + '):</div>';
            html += reqUsers.map(u =>
                '<div class="contact-item" style="display:flex; justify-content:space-between; align-items:center; background:rgba(43,140,190,0.08); border-radius:8px; margin-bottom:5px; padding:6px 8px;">' +
                '<div onclick="closeModals();openSimProfile(' + u.id + ')" style="cursor:pointer;"><b>' + u.account_name + '</b> <span class="username-tag">' + u.username + '</span></div>' +
                '<div style="display:flex; gap:4px;">' +
                '<button class="pill-btn primary" style="padding:2px 8px; font-size:11px;" onclick="quickRel(' + u.id + ', \'accept_friend\')">✔ Принять</button>' +
                '<button class="pill-btn" style="padding:2px 7px; font-size:11px;" onclick="quickRel(' + u.id + ', \'decline_friend\')">✖</button>' +
                '</div></div>'
            ).join('') + '<hr style="border:0; border-top:1px solid #d5e7f2; margin:8px 0;">';
        }
    }

    const ids = me ? (me[type] || []) : [];
    const list = appState.accounts.filter(a => ids.includes(a.id));
    if (list.length > 0) {
        html += list.map(u =>
            '<div class="contact-item" onclick="closeModals();openSimProfile(' + u.id + ')">' +
            '<div class="mini-ava">' + u.account_name.charAt(0) + '</div>' +
            '<div><b>' + u.account_name + '</b><div class="username-tag" style="display:block">' + u.username + '</div></div></div>'
        ).join('');
    } else if (!html) {
        html = '<div style="text-align:center;font-size:12px;color:var(--text-muted);padding:10px;">Список пока пуст</div>';
    }

    box.innerHTML = html;
    document.getElementById('modal-userlist').classList.add('show');
}

const SIMS4_TRAITS = [
    // Базовая игра — Эмоциональные и ментальные
    { icon: '💘', name: 'Романтик' },
    { icon: '😄', name: 'Весёлый(ая)' },
    { icon: '🧠', name: 'Гений' },
    { icon: '🎨', name: 'Творец' },
    { icon: '🔥', name: 'Холерик' },
    { icon: '🌧️', name: 'Угрюмый(ая)' },
    { icon: '😎', name: 'Самоуверенный(ая)' },
    { icon: '🤪', name: 'Безумный(ая)' },
    { icon: '🎭', name: 'Непостоянный(ая)' },
    { icon: '📚', name: 'Книжный червь' },
    { icon: '💻', name: 'Гик' },
    { icon: '🎵', name: 'Меломан' },
    { icon: '🖼️', name: 'Искусствовед' },
    { icon: '✨', name: 'Перфекционист' },
    { icon: '🎯', name: 'Карьерист' },
    { icon: '💤', name: 'Лежебока' },
    { icon: '🏃', name: 'Активный(ая)' },
    { icon: '🧹', name: 'Чистюля' },
    { icon: '🗑️', name: 'Неряха' },
    { icon: '🍔', name: 'Обжора' },
    { icon: '💎', name: 'Практичный(ая)' },
    { icon: '🌿', name: 'Любит природу' },
    { icon: '🤡', name: 'Растяпа' },
    { icon: '🤨', name: 'Скептик' },
    // Базовая игра — Социальные
    { icon: '😇', name: 'Добрый(ая)' },
    { icon: '😈', name: 'Злой(ая)' },
    { icon: '👊', name: 'Задира' },
    { icon: '🐺', name: 'Одиночка' },
    { icon: '🗣️', name: 'Дружелюбный(ая)' },
    { icon: '🏡', name: 'Семьянин' },
    { icon: '👶', name: 'Детоненавистник' },
    { icon: '🤝', name: 'Душа компании' },
    { icon: '💔', name: 'Против детей' },
    { icon: '🐍', name: 'Ревнивый(ая)' },
    { icon: '👑', name: 'Клептоман' },
    { icon: '🥂', name: 'Инсайдер' },
    // Дополнения (Жизнь и смерть, Стрелы купидона, Сдаётся, Конное ранчо, Жизненный путь и др.)
    { icon: '🖤', name: 'Макабр (Жизнь и смерть)' },
    { icon: '👻', name: 'Загробный энтузиаст' },
    { icon: '🥀', name: 'Преследуемый(ая)' },
    { icon: '💌', name: 'Влюбчивый(ая)' },
    { icon: '🥀', name: 'Осторожный(ая) в любви' },
    { icon: '🌶️', name: 'Любопытный(ая)' },
    { icon: '🏘️', name: 'Душа общины' },
    { icon: '🗝️', name: 'Любитель(ница) тайн' },
    { icon: '🐎', name: 'Любитель(ница) лошадей' },
    { icon: '🤠', name: 'Дитя ранчо' },
    { icon: '🐕', name: 'Любитель(ница) собак' },
    { icon: '🐈', name: 'Любитель(ница) кошек' },
    { icon: '🦊', name: 'Любитель(ница) животных' },
    { icon: '🌱', name: 'Экоэнтузиаст' },
    { icon: '♻️', name: 'Фриган' },
    { icon: '🛠️', name: 'Умелец' },
    { icon: '🏔️', name: 'Искатель(ница) приключений' },
    { icon: '🙇', name: 'Почтительный(ая)' },
    { icon: '🌊', name: 'Дитя океана' },
    { icon: '🏝️', name: 'Дитя острова' },
    { icon: '🌟', name: 'Эгоцентричный(ая)' },
    { icon: '🥦', name: 'Вегетарианец' },
    { icon: '🥛', name: 'Непереносимость лактозы' },
    { icon: '😨', name: 'Параноик' },
    { icon: '🎒', name: 'Заводила (Старшая школа)' },
    { icon: '😳', name: 'Стеснительный(ая)' },
    { icon: '🥳', name: 'Тусовщик' },
    { icon: '🧛', name: 'Вампир / Оккультист' },
    { icon: '🪄', name: 'Чародей' },
    { icon: '🐺', name: 'Оборотень' }
];
let selectedEditTraits = [];

function renderEditTraitsPicker() {
    const box = document.getElementById('edit-traits-box');
    if (!box) return;
    const q = (document.getElementById('trait-search-input')?.value || '').trim().toLowerCase();
    const filtered = q ? SIMS4_TRAITS.filter(t => t.name.toLowerCase().includes(q)) : SIMS4_TRAITS;
    box.innerHTML = filtered.map(tr => {
        const active = selectedEditTraits.includes(tr.name);
        return `<button type="button" class="pill-btn ${active ? 'primary selected' : ''}" style="font-size:11px; padding:3px 7px; ${active ? 'background:var(--accent, #2b8cbe) !important; color:#fff !important; border:2px solid #222 !important; font-weight:bold;' : ''}" onclick="toggleEditTrait('${tr.name}')">${active ? '✔ ' : ''}${tr.icon} ${tr.name}</button>`;
    }).join('');
}

function toggleEditTrait(traitName) {
    if (selectedEditTraits.includes(traitName)) {
        selectedEditTraits = selectedEditTraits.filter(t => t !== traitName);
    } else {
        if (selectedEditTraits.length >= 3) {
            showPush('Можно выбрать максимум 3 черты характера!');
            return;
        }
        selectedEditTraits.push(traitName);
    }
    renderEditTraitsPicker();
}

function openEditProfileModal() {
    const me = appState.accounts.find(u => u.id === appState.current_user);
    if (!me) return;
    const elLog = document.getElementById('edit-login');
    if (elLog) elLog.value = me.login || '';
    const parts = (me.account_name || '').trim().split(/\s+/);
    document.getElementById('edit-first-name').value = me.first_name || parts[0] || '';	
    document.getElementById('edit-last-name').value = me.last_name || parts.slice(1).join(' ') || '';
    document.getElementById('edit-quote').value = me.quote || '';
    document.getElementById('edit-city').value = me.city || '';
	const elUn = document.getElementById('edit-username');
	if (elUn) elUn.value = me.username || '';
    document.getElementById('edit-rel').value = me.relationship || '';
    document.getElementById('edit-bio').value = me.bio || '';
    const sIn = document.getElementById('trait-search-input');
    if (sIn) sIn.value = '';
    selectedEditTraits = Array.isArray(me.traits) ? [...me.traits] : [];
    renderEditTraitsPicker();
    document.getElementById('modal-edit-prof').classList.add('show');
}

async function saveProfileEdit() {
    const fn = document.getElementById('edit-first-name').value.trim();
    const ln = document.getElementById('edit-last-name').value.trim();
    const res = await pywebview.api.update_profile({
		login: document.getElementById('edit-login')?.value.trim() || '',
        first_name: fn,
        last_name: ln,
        username: document.getElementById('edit-username')?.value.trim() || '',
        account_name: (fn + ' ' + ln).trim(),
        quote: document.getElementById('edit-quote').value,
        city: document.getElementById('edit-city').value,
        relationship: document.getElementById('edit-rel').value,
        bio: document.getElementById('edit-bio').value,
        traits: selectedEditTraits
    });
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        closeModals();
        renderAll();
        showPush('Профиль и черты характера обновлены!');
    } else if (res && res.error) {
        showPush(res.error);
    }
}

function getDmKey(uid1, uid2) {
    const a = Number(uid1), b = Number(uid2);
    return Math.min(a, b) + '_' + Math.max(a, b);
}

function renderChat() {
    const myChats = appState.chats || {};
    if (activeChatUserId && !openedChatIds.includes(activeChatUserId)) {
        openedChatIds.push(activeChatUserId);
    }
    const contacts = appState.accounts.filter(a => {
        if (a.id === appState.current_user) return false;
        if (openedChatIds.includes(a.id)) return true;
        const key = getDmKey(appState.current_user, a.id);
        return Array.isArray(myChats[key]) && myChats[key].length > 0;
    });
    const groups = appState.group_chats || new Array();
    if (!activeChatUserId && !activeGroupId && !skipAutoSelectChat) {
        if (contacts.length) activeChatUserId = contacts.at(0).id;
        else if (groups.length) activeGroupId = groups.at(0).id;
    }

    const grpHtml = groups.map(g =>
        '<div class="contact-item ' + (g.id === activeGroupId ? 'active' : '') + '" onclick="activeGroupId=\'' + g.id + '\';activeChatUserId=null;renderChat();">' +
        '<div class="mini-ava" style="background:#D0E9FA;">👥</div>' +
        '<div><div style="font-weight:bold;font-size:11px;">' + g.title + '</div><div class="username-tag" style="font-size:9px;">Беседа (' + g.members.length + ')</div></div></div>'
    ).join('');

    const cntHtml = contacts.map(c => {
        const v = getContactView(c);
        const isAct = (c.id === activeChatUserId && !activeGroupId);
        const actStyle = isAct ? 'border: 2px solid #2889C8 !important; background: rgba(40, 137, 200, 0.15) !important; box-shadow: 0 2px 6px rgba(40,137,200,0.2);' : '';
        return '<div class="contact-item ' + (isAct ? 'active' : '') + '" style="' + actStyle + '" onclick="activeChatUserId=' + c.id + ';activeGroupId=null;renderChat();">' +
            renderMiniAva(c) +
            '<div><div style="font-weight:bold;font-size:11px;">' + v.name + '</div><div class="username-tag" style="font-size:10px;">' + c.username + '</div></div></div>';
    }).join('');

    document.getElementById('chat-contact-list').innerHTML = grpHtml + cntHtml;
    const box = document.getElementById('chat-messages');

    if (activeGroupId) {
        const blkBtn = document.getElementById('btn-chat-block');
        if (blkBtn) blkBtn.style.display = 'none';
        const cBox = document.querySelector('#view-chat .post-composer');
        const bBan = document.getElementById('chat-block-banner');
        if (cBox) cBox.style.display = 'block';
        if (bBan) bBan.style.display = 'none';
        const g = groups.find(x => x.id === activeGroupId);
        if (!g) return;
        document.getElementById('chat-target-name').innerText = g.title;
        const uSpan = document.getElementById('chat-target-user');
        uSpan.innerText = '(' + g.members.length + ' уч.)';
        uSpan.style.textDecoration = 'underline';
        document.getElementById('chat-alias-bar').style.display = 'none';
        box.innerHTML = (g.messages || new Array()).map(m => {
            const isMe = m.sender_id === appState.current_user;
            const sObj = appState.accounts.find(a => a.id === m.sender_id);
            const sv = sObj ? getContactView(sObj) : { name: m.sender_name || 'Сим', avatar: '' };
            const bubble = '<div class="msg-bubble ' + (isMe ? 'me' : 'them') + '">' +
                (!isMe ? '<div style="font-size:10px;font-weight:bold;color:var(--sims-dark-blue);margin-bottom:2px;">' + sv.name + '</div>' : '') +
                (m.text ? '<div>' + m.text + '</div>' : '') +
                (m.image ? '<img src="' + m.image + '" style="max-width:180px;border-radius:8px;margin-top:4px;display:block;">' : '') +
                '<div class="msg-time">' + m.time + '</div></div>';
            if (isMe) return bubble;
            return '<div style="display:flex;align-items:flex-end;gap:6px;align-self:flex-start;max-width:85%;">' +
                renderMiniAva(sObj, 26) + bubble + '</div>';
        }).join('');
        box.scrollTop = box.scrollHeight;
        return;
    }

    const t = appState.accounts.find(a => a.id === activeChatUserId);
    if (!t) {
        document.getElementById('chat-target-name').innerText = 'Нет активных диалогов';
        document.getElementById('chat-target-user').innerText = '';
        document.getElementById('chat-alias-bar').style.display = 'none';
        box.innerHTML = '<div style="text-align:center;color:var(--text-muted);font-size:11px;margin-top:30px;">У этого сима пока нет переписок.<br>Нажми ✉️ сверху, чтобы выбрать контакт и начать чат!</div>';
        return;
    }

    const blkBtn = document.getElementById('btn-chat-block');
    if (blkBtn) blkBtn.style.display = 'inline-block';
    const tv = getContactView(t);
    const tNameEl = document.getElementById('chat-target-name');
    tNameEl.innerText = tv.name;
    tNameEl.style.fontSize = '13px';
    document.getElementById('chat-target-user').innerText = t.username;
    document.getElementById('chat-alias-bar').style.display = 'block';
    const me = appState.accounts.find(a => a.id === appState.current_user);
    const iBlockedHim = (me && me.blocked) ? me.blocked.includes(t.id) : false;
    const heBlockedMe = (t && t.blocked) ? t.blocked.includes(appState.current_user) : false;
    const composer = document.querySelector('#view-chat .post-composer');
    let lockBanner = document.getElementById('chat-block-banner');
    if (!lockBanner && composer) {
        lockBanner = document.createElement('div');
        lockBanner.id = 'chat-block-banner';
        lockBanner.style.cssText = 'text-align:center;padding:10px;font-size:11px;font-weight:bold;color:#B83280;background:#FFF5F7;border:1px solid #FBB6CE;border-radius:10px;margin-top:6px;';
        composer.parentNode.insertBefore(lockBanner, composer);
    }
    if (iBlockedHim || heBlockedMe) {
        if (composer) composer.style.display = 'none';
        if (lockBanner) {
            lockBanner.style.display = 'block';
            lockBanner.innerText = heBlockedMe
                ? '🚫 Вы не можете отправлять сообщения этому пользователю, так как он добавил вас в чёрный список.'
                : '🚫 Вы добавили этого пользователя в чёрный список. Разблокируйте его, чтобы снова писать.';
        }
    } else {
        if (composer) composer.style.display = 'block';
        if (lockBanner) lockBanner.style.display = 'none';
    }
		const k1 = getDmKey(appState.current_user, t.id);
		const k2 = appState.current_user + '_' + t.id;
		const k3 = t.id + '_' + appState.current_user;
		const msgs = (appState.chats && (appState.chats[k1] || appState.chats[k2] || appState.chats[k3])) || new Array();
    box.innerHTML = msgs.map(m => {
        const side = m.sender_id ? (m.sender_id === appState.current_user ? 'me' : 'them') : m.sender;
        const bubble = '<div class="msg-bubble ' + side + '">' +
            (side === 'them' ? '<div style="font-size:10px;font-weight:bold;color:var(--sims-dark-blue);margin-bottom:2px;">' + tv.name + '</div>' : '') +
            (m.text ? '<div>' + m.text + '</div>' : '') +
            (m.image ? '<img src="' + m.image + '" style="max-width:180px;border-radius:8px;margin-top:4px;display:block;">' : '') +
            '<div class="msg-time">' + m.time + ' ' + (side === 'me' ? 'Доставлено' : '') + '</div></div>';
        if (side === 'me') return bubble;
        return '<div style="display:flex;align-items:flex-end;gap:6px;align-self:flex-start;max-width:85%;">' +
            renderMiniAva(t, 26) + bubble + '</div>';
    }).join('');
    box.scrollTop = box.scrollHeight;
}

async function sendChat() {
    const inp = document.getElementById('chat-input');
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';
    const d = new Date();
    const ts = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    document.getElementById('chat-messages').innerHTML += '<div class="msg-bubble me">' + txt + '<div class="msg-time">' + ts + '</div></div>';
    document.getElementById('typing-indicator').innerText = 'печатает....';
    try {
        if (activeGroupId) {
            const res = await pywebview.api._post('/api/group_chat_send', { gid: activeGroupId, text: txt, time: ts });
            if (res && res.ok) { appState = await pywebview.api.get_state(); renderChat(); }
        } else if (activeChatUserId) {
            const res = await pywebview.api.send_chat_message(activeChatUserId, txt, ts, 'Сегодня');
            if (res && res.ok) { appState = await pywebview.api.get_state(); renderChat(); }
        }
    } finally {
        document.getElementById('typing-indicator').innerText = '';
    }
}

function switchSettingsTab(tab) {
    ['ai', 'accounts', 'theme'].forEach(t => document.getElementById('set-tab-' + t).style.display = (t === tab) ? 'block' : 'none');
}

function renderSettings() {
    if (!appState || !appState.settings) return;
    const s = appState.settings || {};

    // Заполняем список симов в Настройках
    const simSel = document.getElementById('set-sim-select');
    if (simSel && appState.accounts) {
        const prevVal = simSel.value;
        simSel.innerHTML = '';
        appState.accounts.forEach(acc => {
            const opt = document.createElement('option');
            opt.value = acc.id;
            opt.textContent = `${acc.account_name} (${acc.username})`;
            simSel.appendChild(opt);
        });
        if (prevVal && appState.accounts.some(a => String(a.id) === String(prevVal))) {
            simSel.value = prevVal;
        } else if (appState.current_user) {
            simSel.value = appState.current_user;
        }
        loadSimPromptToBox();
    }

    if (window._settingsInitialized) return;
    window._settingsInitialized = true;

    document.getElementById('set-provider').value = s.provider || 'deepseek';
    document.getElementById('set-api-key').value = s.api_key || '';
    document.getElementById('set-length').value = s.reply_length || 'medium';
    const elSite = document.getElementById('set-site-key');
    if (elSite) elSite.value = s.site_key || '';
    const elAuto = document.getElementById('set-npc-autoposts');
    if (elAuto) elAuto.checked = (s.npc_autoposts !== false);
    const elFreq = document.getElementById('set-npc-freq');
    if (elFreq && s.npc_freq) elFreq.value = s.npc_freq;
    const elScr = document.getElementById('set-use-screenshots');
    if (elScr) elScr.checked = (s.use_screenshots !== false);
    const elLang = document.getElementById('set-lang');
    if (elLang) elLang.value = s.lang || 'ru';
    const elWorldLore = document.getElementById('set-world-lore');
    if (elWorldLore) elWorldLore.value = s.world_lore || '';
    applyLanguage(s.lang || 'ru');
}

function loadSimPromptToBox() {
    const simSel = document.getElementById('set-sim-select');
    const promptBox = document.getElementById('set-sim-prompt');
    if (!simSel || !promptBox || !appState || !appState.accounts) return;
    const sim = appState.accounts.find(a => String(a.id) === String(simSel.value));
    promptBox.value = sim ? (sim.ai_prompt || '') : '';
}

async function saveAllSettings() {
    const res = await pywebview.api.save_settings({
        provider: document.getElementById('set-provider').value,
        api_key: document.getElementById('set-api-key').value,
        reply_length: document.getElementById('set-length').value,
        npc_autoposts: document.getElementById('set-npc-autoposts').checked,
        npc_freq: document.getElementById('set-npc-freq').value,
        use_screenshots: document.getElementById('set-use-screenshots').checked,
        site_key: document.getElementById('set-site-key').value,
        sim_id: document.getElementById('set-sim-select').value,
        sim_prompt: document.getElementById('set-sim-prompt').value,
        world_lore: document.getElementById('set-world-lore')?.value || '',
        lang: document.getElementById('set-lang')?.value || 'ru',
    });
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        window._settingsInitialized = false;
        renderSettings();
        showPush('Настройки сохранены!');
    }
}
function simulateUpload() {
    document.getElementById('modal-upload').classList.add('show');
    setTimeout(() => { closeModals(); showPush('Профиль выгружен на сайт!'); }, 1600);
}
function askExit() { document.getElementById('modal-exit').classList.add('show'); }
function askConfirmDelete(titleText, onYesCallback) {
    document.getElementById('confirm-del-title').innerText = titleText || 'Вы точно хотите удалить?';
    const yesBtn = document.getElementById('btn-confirm-del-yes');
    yesBtn.onclick = function() {
        closeModals();
        onYesCallback();
    };
    document.getElementById('modal-confirm-del').classList.add('show');
}
function handleChatAction(action) {
    if (!activeChatUserId && !activeGroupId) return;
    const title = action === 'delete'
        ? (activeGroupId ? 'Вы точно хотите удалить эту беседу?' : 'Вы точно хотите удалить диалог?')
        : 'Очистить всю историю сообщений?';

    askConfirmDelete(title, async () => {
        const isGrp = Boolean(activeGroupId);
        const targetId = isGrp ? activeGroupId : activeChatUserId;
        const payload = isGrp
            ? { type: 'group', gid: targetId, action: action }
            : { type: 'dm', target_id: targetId, action: action };

        const res = await pywebview.api._post('/api/delete_chat', payload);
        if (res && res.ok) {
            if (action === 'delete') {
                if (!isGrp) {
                    openedChatIds = openedChatIds.filter(id => Number(id) !== Number(targetId));
                    if (appState.chats) {
                        delete appState.chats[getDmKey(appState.current_user, targetId)];
                        delete appState.chats[appState.current_user + '_' + targetId];
                        delete appState.chats[targetId + '_' + appState.current_user];
                    }
                } else if (appState.group_chats) {
                    appState.group_chats = appState.group_chats.filter(g => g.id !== targetId);
                }
                activeGroupId = null;
                activeChatUserId = null;
                skipAutoSelectChat = true;
                document.getElementById('chat-messages').innerHTML = '';
                document.getElementById('chat-target-name').innerText = 'Выберите чат';
                document.getElementById('chat-target-user').innerText = '';
                document.getElementById('chat-alias-bar').style.display = 'none';
            }
            appState = await pywebview.api.get_state();
            renderChat();
            skipAutoSelectChat = false;
            showPush(action === 'delete' ? 'Диалог удалён!' : 'История чата очищена!');
        }
    });
}
async function openPasswordBookModal() {
    if (!appState || !appState.accounts) {
        appState = await pywebview.api.get_state();
    }
    const searchEl = document.getElementById('pwd-search-input');
    if (searchEl) searchEl.value = '';
    filterPasswordBook();
    document.getElementById('modal-passwords').classList.add('show');
    if (searchEl) setTimeout(() => searchEl.focus(), 50);
}

function filterPasswordBook() {
    const list = document.getElementById('modal-pwd-items');
    if (!list) return;
    const q = (document.getElementById('pwd-search-input')?.value || '').trim().toLowerCase();
    const allAccs = (appState && appState.accounts) ? appState.accounts : [];
    const accs = q ? allAccs.filter(a =>
        (a.account_name || '').toLowerCase().includes(q) ||
        (a.username || '').toLowerCase().includes(q) ||
        (a.login || '').toLowerCase().includes(q)
    ) : allAccs;

    if (!accs.length) {
        list.innerHTML = '<div style="text-align:center; color:#718096; padding:12px; font-size:12px;">Никого не найдено</div>';
        return;
    }

    list.innerHTML = accs.map(a => {
        const safeName = (a.account_name || '').replace(/'/g, '');
        return `<div class="contact-item" style="justify-content:space-between; align-items:center;" onclick="fillLoginFromBook('${a.login}', '${a.password}')">
            <div>
                <div><b>${a.account_name}</b> <span class="username-tag" style="font-size:10px;">${a.username}</span></div>
                <div style="font-size:10px; color:#4A5568;">Логин: <b>${a.login}</b> • Пароль: <b>${a.password}</b></div>
            </div>
            <div style="display:flex; gap:4px; align-items:center;">
                <button type="button" class="pill-btn primary" style="padding:2px 8px; font-size:10px;">Выбрать</button>
                <button type="button" class="pill-btn" style="padding:2px 6px; font-size:10px; color:#c62828; font-weight:bold;" title="Удалить аккаунт" onclick="event.stopPropagation(); deleteSimAccount(${a.id}, '${safeName}')">✖</button>
            </div>
        </div>`;
    }).join('');
}

function fillLoginFromBook(l, p) {
    document.getElementById('login-input').value = l;
    document.getElementById('pass-input').value = p;
    closeModals();
}

function closeModals() { document.querySelectorAll('.modal-overlay').forEach(m => m.classList.remove('show')); }
let photoPickerMode = 'post';
let attachedPostPhoto = '';
let regAvatarUrl = '';

function openPhotoPicker(mode) {
    const me = appState ? appState.accounts.find(a => a.id === appState.current_user) : null;
    if (mode === 'avatar' && viewedProfileId !== appState.current_user) return;
    photoPickerMode = mode;
    const gal = (me && me.gallery) ? me.gallery : new Array();
    document.getElementById('sim-gallery-grid').innerHTML = gal.length
        ? gal.map(url => '<img src="' + url + '" style="width:100%;height:70px;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid #89BCE0;" onclick="pickFromGallery(\'' + url + '\')">').join('')
        : '<div style="grid-column:span 3;font-size:10px;color:var(--text-muted);padding:12px;">В галерее пока пусто. Загрузи первый скриншот с компьютера!</div>';
    document.getElementById('modal-photo-picker').classList.add('show');
}

let editorImg = null;
let editorX = 0, editorY = 0, editorDragging = false, dragStartX = 0, dragStartY = 0;
let editorFilter = 'none';

function handleFileUpload(e) {
    const file = e.target.files.item(0);
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(ev) {
        editorImg = new Image();
        editorImg.onload = function() {
            const canvas = document.getElementById('editor-canvas');
            canvas.width = (photoPickerMode === 'post') ? 280 : 210;
            canvas.height = (photoPickerMode === 'post') ? 180 : 210;
            editorX = 0;
            editorY = 0;
            editorFilter = 'none';
            document.getElementById('editor-zoom').value = 1;
            closeModals();
            document.getElementById('modal-photo-editor').classList.add('show');
            drawEditorCanvas();
        };
        editorImg.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
}

function setEditorFilter(f, btn) {
    editorFilter = f;
    btn.parentElement.querySelectorAll('.pill-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    drawEditorCanvas();
}

function drawEditorCanvas() {
    if (!editorImg) return;
    const canvas = document.getElementById('editor-canvas');
    const ctx = canvas.getContext('2d');
    const zoom = parseFloat(document.getElementById('editor-zoom').value);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.filter = editorFilter;
    const scale = Math.max(canvas.width / editorImg.width, canvas.height / editorImg.height) * zoom;
    const w = editorImg.width * scale;
    const h = editorImg.height * scale;
    const x = (canvas.width - w) / 2 + editorX;
    const y = (canvas.height - h) / 2 + editorY;
    ctx.drawImage(editorImg, x, y, w, h);
    ctx.restore();
}

window.addEventListener('DOMContentLoaded', () => {
    const c = document.getElementById('editor-canvas');
    if (!c) return;
    c.onmousedown = (e) => {
        editorDragging = true;
        dragStartX = e.clientX - editorX;
        dragStartY = e.clientY - editorY;
    };
    window.onmousemove = (e) => {
        if (!editorDragging) return;
        editorX = e.clientX - dragStartX;
        editorY = e.clientY - dragStartY;
        drawEditorCanvas();
    };
    window.onmouseup = () => {
        editorDragging = false;
    };
});

async function applyEditedPhoto() {
    const canvas = document.getElementById('editor-canvas');
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    const res = await pywebview.api._post('/api/upload_photo', {
        image_data: dataUrl,
        target_type: photoPickerMode
    });
    if (res.ok) {
        appState = await pywebview.api.get_state();
        closeModals();
        if (photoPickerMode === 'post') {
            attachedPostPhoto = res.url;
            document.getElementById('post-photo-preview').innerText = '📎 Прикреплено фото: ' + res.url;
        } else if (photoPickerMode === 'register') {
            regAvatarUrl = res.url;
            document.getElementById('reg-photo-status').innerText = '✅ Фото выбрано!';
        } else if (photoPickerMode === 'alias') {
            aliasAvatarTemp = res.url;
            document.getElementById('alias-photo-status').innerText = '✅ Личное фото выбрано!';
            document.getElementById('modal-alias').classList.add('show');
        } else if (photoPickerMode === 'chat') {
            sendChatPhoto(res.url);
        }
        renderAll();
        showPush('Фото обработано и сохранено!');
    }
}

async function pickFromGallery(url) {
    if (photoPickerMode === 'avatar') {
        const res = await pywebview.api._post('/api/set_avatar', { url: url });
        if (res.ok) { appState = await pywebview.api.get_state(); closeModals(); renderAll(); showPush('Аватарка обновлена!'); }
    } else if (photoPickerMode === 'register') {
        regAvatarUrl = url;
        document.getElementById('reg-photo-status').innerText = '✅ Фото выбрано!';
        closeModals();
    } else if (photoPickerMode === 'alias') {
        aliasAvatarTemp = url;
        document.getElementById('alias-photo-status').innerText = '✅ Личное фото выбрано!';
        closeModals();
        document.getElementById('modal-alias').classList.add('show');
    } else if (photoPickerMode === 'chat') {
        closeModals();
        sendChatPhoto(url);
    } else {
        attachedPostPhoto = url;
        document.getElementById('post-photo-preview').innerText = '📎 Прикреплено фото из галереи';
        closeModals();
    }
}

let aliasTargetId = null;
let aliasAvatarTemp = '';

function openAliasModal(tid) {
    if (!tid) return;
    aliasTargetId = tid;
    const me = appState.accounts.find(a => a.id === appState.current_user);
    const cur = (me && me.custom_contacts) ? me.custom_contacts[String(tid)] : null;
    document.getElementById('alias-name-input').value = cur ? (cur.alias || '') : '';
    aliasAvatarTemp = cur ? (cur.avatar || '') : '';
    document.getElementById('alias-photo-status').innerText = aliasAvatarTemp ? '✅ Личное фото установлено' : '';
    document.getElementById('modal-alias').classList.add('show');
}

async function saveAlias() {
    const res = await pywebview.api._post('/api/set_custom_contact', {
        target_id: aliasTargetId,
        alias: document.getElementById('alias-name-input').value,
        avatar: aliasAvatarTemp
    });
    if (res.ok) { appState = await pywebview.api.get_state(); closeModals(); renderAll(); showPush('Контакт сохранён!'); }
}

async function resetAlias() {
    const res = await pywebview.api._post('/api/set_custom_contact', { target_id: aliasTargetId, alias: '', avatar: '' });
    if (res.ok) { appState = await pywebview.api.get_state(); closeModals(); renderAll(); showPush('Контакт сброшен до официального'); }
}

async function resetAlias() {
    const res = await pywebview.api._post('/api/set_custom_contact', { target_id: aliasTargetId, alias: '', avatar: '' });
    if (res.ok) { appState = await pywebview.api.get_state(); closeModals(); renderAll(); showPush('Контакт сброшен до официального'); }
}

function openCreateGroupModal() {
    const others = appState.accounts.filter(a => a.id !== appState.current_user);
    document.getElementById('group-title-input').value = '';
    document.getElementById('group-members-list').innerHTML = others.map(a =>
        '<label style="display:flex;align-items:center;gap:6px;padding:4px;font-size:11px;cursor:pointer;">' +
        '<input type="checkbox" class="grp-chk" value="' + a.id + '" checked> ' + a.account_name + ' (' + a.username + ')</label>'
    ).join('');
    document.getElementById('modal-group').classList.add('show');
}

async function confirmCreateGroup() {
    const chks = Array.from(document.querySelectorAll('.grp-chk:checked')).map(el => parseInt(el.value));
    const titleVal = document.getElementById('group-title-input').value.trim() || 'Общая беседа';
    const res = await pywebview.api._post('/api/create_group', {
        title: titleVal,
        members: chks
    });
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        activeGroupId = res.gid;
        activeChatUserId = null;
        closeModals();
        renderChat();
        showPush('Групповой чат создан!');
    }
}

async function sendChatPhoto(url) {
    if (!activeChatUserId && !activeGroupId) return;
    const d = new Date();
    const ts = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    if (activeGroupId) {
        const res = await pywebview.api._post('/api/group_chat_send', { gid: activeGroupId, text: '', image: url, time: ts });
        if (res && res.ok) { appState = await pywebview.api.get_state(); renderChat(); }
    } else {
        document.getElementById('typing-indicator').innerText = 'печатает....';
        try {
            const res = await pywebview.api._post('/api/chat', { target_id: activeChatUserId, text: '', image: url, time: ts, date: 'Сегодня' });
            if (res && res.ok) { appState = await pywebview.api.get_state(); renderChat(); }
        } finally {
            document.getElementById('typing-indicator').innerText = '';
        }
    }
}

async function sendChatVideo() {
    if (!activeChatUserId && !activeGroupId) return;
    const d = new Date();
    const ts = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const vidText = '🎬 [Видеоклип из The Sims 4]';
    if (activeGroupId) {
        const res = await pywebview.api._post('/api/group_chat_send', { gid: activeGroupId, text: vidText, time: ts });
        if (res && res.ok) { appState = await pywebview.api.get_state(); renderChat(); }
    } else {
        document.getElementById('typing-indicator').innerText = 'печатает....';
        try {
            const res = await pywebview.api.send_chat_message(activeChatUserId, vidText, ts, 'Сегодня');
            if (res && res.ok) { appState = await pywebview.api.get_state(); renderChat(); }
        } finally {
            document.getElementById('typing-indicator').innerText = '';
        }
    }
}

function openGroupInfoModal() {
    if (!activeGroupId) return;
    const g = (appState.group_chats || new Array()).find(x => x.id === activeGroupId);
    if (!g) return;
    document.getElementById('userlist-title').innerText = 'Участники: ' + g.title;
    const members = appState.accounts.filter(a => g.members.includes(a.id));
    document.getElementById('userlist-items').innerHTML = members.map(u => {
        const v = getContactView(u);
        return '<div class="contact-item" style="justify-content:space-between;" onclick="closeModals();openSimProfile(' + u.id + ')">' +
            '<div style="display:flex;align-items:center;gap:7px;">' + renderMiniAva(u) +
            '<div><b>' + v.name + '</b><div class="username-tag" style="font-size:10px;">' + u.username + '</div></div></div>' +
            '<span style="font-size:10px;color:#38A169;font-weight:bold;">● online</span></div>';
    }).join('');
    document.getElementById('modal-userlist').classList.add('show');
}
function openSearchModal(initVal) {
    const inp = document.getElementById('global-search-input');
    if (inp && typeof initVal === 'string') inp.value = initVal;
    runGlobalSearch();
    document.getElementById('modal-search').classList.add('show');
    if (inp) inp.focus();
}

function runGlobalSearch() {
    const q = (document.getElementById('global-search-input').value || '').trim().toLowerCase();
    const box = document.getElementById('global-search-results');
    if (!box || !appState) return;

    const users = appState.accounts.filter(u => {
        const v = getContactView(u);
        return !q || v.name.toLowerCase().includes(q) || u.account_name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q) || (u.city || '').toLowerCase().includes(q);
    });

    const posts = q ? (appState.posts || new Array()).filter(p => (p.text || '').toLowerCase().includes(q)) : new Array();

    let html = '<div style="font-size:10px;font-weight:bold;color:var(--sims-dark-blue);margin:4px 0;">Персонажи (' + users.length + '):</div>';
    html += users.map(u => {
        const v = getContactView(u);
        return '<div class="contact-item" style="justify-content:space-between;" onclick="closeModals();openSimProfile(' + u.id + ')">' +
            '<div style="display:flex;align-items:center;gap:7px;">' + renderMiniAva(u) +
            '<div><b>' + v.name + '</b> <span class="username-tag" style="font-size:10px;">' + u.username + '</span>' +
            '<div style="font-size:10px;color:#4A5568;">' + (u.city || 'Виллоу Крик') + '</div></div></div>' +
            '<span style="font-size:10px;color:var(--sims-blue);">Профиль →</span></div>';
    }).join('');

    if (posts.length > 0) {
        html += '<div style="font-size:10px;font-weight:bold;color:var(--sims-dark-blue);margin:8px 0 4px;">Записи в ленте (' + posts.length + '):</div>';
        html += posts.map(p => {
            const author = appState.accounts.find(a => a.id === p.author_id);
            const aName = author ? getContactView(author).name : 'Сим';
            return '<div class="contact-item" style="flex-direction:column;align-items:flex-start;" onclick="closeModals();switchTab(\'feed\')">' +
                '<div style="font-size:10px;font-weight:bold;color:var(--sims-dark-blue);">' + aName + ' • ' + (p.time || '') + '</div>' +
                '<div style="font-size:11px;margin-top:2px;">' + p.text + '</div></div>';
        }).join('');
    }
    box.innerHTML = html || '<div style="text-align:center;color:#718096;font-size:11px;padding:12px;">Ничего не найдено</div>';
}
const STICKER_PACKS = [
    { id: 'basic', name: 'Базовый Sims 2007', price: 0, items: ['😀', '😂', '😍', '😎', '😭', '😡', '👍', '❤️', '🔥', '🎉', '💎', '👻'] },
    { id: 'plumbob', name: 'Настроения Пламбоба', price: 150, items: ['💚', '💛', '🧡', '❤️', '💜', '💙', '✨', '⚡', '💫', '🍀', '🌟', '👑'] },
    { id: 'vampire', name: 'Тайны Форготн Холлоу', price: 200, items: ['🧛', '🦇', '⚰️', '🕯️', '🌙', '🩸', '🥀', '🕷️', '🔮', '🐺', '💀', '🏰'] },
    { id: 'party', name: 'Тусовка в Сан-Мишуно', price: 250, items: ['🍸', '🥂', '🍕', '🎤', '🎧', '💃', '🕺', '📸', '🌆', '🚕', '🛍️', '💅'] }
];

let currentTheme = localStorage.getItem('kivvi_theme') || 'default';
let activeStickerPackId = 'basic';

const THEME_LIST = [
    { id: 'default', name: 'Базовая (Sims 4)', img: '', fallback: 'linear-gradient(135deg, #6dc4f7 0%, #2486cf 100%)' },
    { id: 'neon', name: 'Ночной неон 2007', img: '', fallback: 'radial-gradient(circle at top, #3b1d5e 0%, #140924 100%)' },
    { id: 'pink', name: 'Розовый гламур 2007', img: '', fallback: 'linear-gradient(135deg, #fce7f3 0%, #f472b6 100%)' },
    { id: 'leopard', name: 'Леопард-рок 2007', img: '', fallback: 'linear-gradient(135deg, #4a1525 0%, #1f0810 100%)' }
];

function renderThemeCards() {
    const box = document.getElementById('settings-theme-cards');
    if (!box) return;
    box.innerHTML = THEME_LIST.map(t => {
        const isSel = currentTheme === t.id;
        return '<div class="theme-card ' + (isSel ? 'selected' : '') + '" onclick="applyTheme(\'' + t.id + '\')">' +
            '<div class="theme-check">' + (isSel ? '✓' : '') + '</div>' +
            '<div class="theme-preview-box" style="background:' + t.fallback + ';">' +
            '<img src="' + t.img + '" onerror="this.style.display=\'none\'">' +
            '</div>' +
            '<div class="pill-btn ' + (isSel ? 'primary' : '') + '" style="font-size:10px; padding:2px 8px;">' + t.name + '</div>' +
            '</div>';
    }).join('');
}

function applyTheme(t) {
    currentTheme = t;
    localStorage.setItem('kivvi_theme', t);
    document.body.classList.remove('theme-dark', 'theme-pink');
    if (t !== 'default') document.body.classList.add('theme-' + t);
    renderThemeCards();
}

function cycleTheme() {
    const order = ['default', 'dark', 'pink'];
    const next = order[(order.indexOf(currentTheme) + 1) % order.length];
    applyTheme(next);
    const item = THEME_LIST.find(x => x.id === next);
    if (item) showPush('Тема: ' + item.name);
}

async function toggleAlwaysOnTop() {
    const res = await pywebview.api._post('/api/toggle_topmost', {});
    if (res && res.ok) {
        if (appState && appState.settings) appState.settings.always_on_top = res.always_on_top;
        updatePinButtonUI();
        showPush(res.always_on_top ? '📌 Окно закреплено поверх всех окон!' : 'Окно откреплено (обычный режим)');
    }
}

function updatePinButtonUI() {
    const btn = document.getElementById('btn-pin-top');
    if (!btn || !appState || !appState.settings) return;
    const pinned = appState.settings.always_on_top !== false;
    btn.style.background = pinned ? '#CBE5F6' : '#FFF';
    btn.style.borderColor = pinned ? '#2889C8' : 'var(--sims-border)';
}

applyTheme(currentTheme);

function openStickerShop() {
    if (!appState || !appState.current_user) return;
    const me = appState.accounts.find(a => a.id === appState.current_user);
    const bal = (me && typeof me.simoleons === 'number') ? me.simoleons : 1000;
    const owned = (me && me.sticker_packs) ? me.sticker_packs : ['basic'];
    document.getElementById('shop-balance').innerText = bal + ' §';

    document.getElementById('shop-packs-list').innerHTML = STICKER_PACKS.map(p => {
        const isOwned = owned.includes(p.id);
        return '<div class="contact-item" style="justify-content:space-between; align-items:center;">' +
            '<div><b>' + p.name + '</b>' +
            '<div style="font-size:14px; margin-top:2px;">' + p.items.slice(0, 6).join(' ') + '</div></div>' +
            (isOwned
                ? '<span style="font-size:10px; color:#38A169; font-weight:bold;">✔ Куплено</span>'
                : '<button class="pill-btn primary" style="padding:3px 9px; font-size:10px;" onclick="buyStickerPack(\'' + p.id + '\',' + p.price + ')">Купить за ' + p.price + ' §</button>') +
            '</div>';
    }).join('');
    document.getElementById('modal-shop').classList.add('show');
}

async function addSimoleons(amount) {
    const res = await pywebview.api._post('/api/add_simoleons', { amount: amount });
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        openStickerShop();
        showPush('Баланс пополнен: +' + amount + ' § (Motherlode!)');
    }
}

async function buyStickerPack(packId, price) {
    const res = await pywebview.api._post('/api/buy_stickers', { pack_id: packId, price: price });
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        openStickerShop();
        renderStickerDrawer();
        showPush('Стикерпак куплен!');
    } else if (res && res.error) {
        alert(res.error);
    }
}

function toggleStickerDrawer() {
    const dr = document.getElementById('chat-sticker-drawer');
    if (!dr) return;
    if (dr.style.display === 'none') {
        dr.style.display = 'block';
        renderStickerDrawer();
    } else {
        dr.style.display = 'none';
    }
}

function renderStickerDrawer() {
    if (!appState) return;
    const me = appState.accounts.find(a => a.id === appState.current_user);
    const owned = (me && me.sticker_packs) ? me.sticker_packs : ['basic'];
    const availPacks = STICKER_PACKS.filter(p => owned.includes(p.id));
    if (!availPacks.find(p => p.id === activeStickerPackId)) activeStickerPackId = 'basic';

    const tabs = document.getElementById('sticker-pack-tabs');
    if (tabs) {
        tabs.innerHTML = availPacks.map(p =>
            '<button class="pill-btn ' + (p.id === activeStickerPackId ? 'primary' : '') + '" style="padding:2px 6px; font-size:9px;" onclick="activeStickerPackId=\'' + p.id + '\';renderStickerDrawer()">' + p.name + '</button>'
        ).join('') + '<button class="pill-btn" style="padding:2px 6px; font-size:9px;" onclick="openStickerShop()">+ Магазин</button>';
    }

    const pack = availPacks.find(p => p.id === activeStickerPackId) || STICKER_PACKS[0];
    const grid = document.getElementById('sticker-grid');
    if (grid) {
        grid.innerHTML = pack.items.map(s =>
            '<div style="font-size:22px; text-align:center; cursor:pointer; padding:3px; border-radius:6px;" onmouseover="this.style.background=\'rgba(0,0,0,0.06)\'" onmouseout="this.style.background=\'transparent\'" onclick="sendChatSticker(\'' + s + '\')">' + s + '</div>'
        ).join('');
    }
}

async function sendChatSticker(sticker) {
    const inp = document.getElementById('chat-input');
    if (inp) {
        inp.value = (inp.value ? inp.value + ' ' : '') + sticker;
        inp.focus();
    }
}
let customThemes = [];
let tempCustomBgData = '';

async function loadCustomThemes() {
    const res = await pywebview.api._post('/api/get_themes', {});
    if (res && res.ok) {
        customThemes = res.themes || [];
        renderThemeCards();
        if (currentTheme && currentTheme.startsWith('custom_')) {
            applyTheme(currentTheme);
        }
    }
}

let tempCustomPattern = 'none';

const THEME_PATTERNS = {
    none: null,
    sparkles: {
        img: 'radial-gradient(circle, rgba(255,255,255,0.85) 1.5px, transparent 2px), radial-gradient(circle, rgba(255,255,255,0.55) 1px, transparent 1.5px)',
        size: '36px 36px',
        pos: '0 0, 18px 18px'
    },
    hearts: {
        img: 'radial-gradient(circle at 12px 12px, rgba(255,105,180,0.45) 5px, transparent 6px), radial-gradient(circle at 20px 12px, rgba(255,105,180,0.45) 5px, transparent 6px), radial-gradient(circle at 16px 17px, rgba(255,105,180,0.45) 5.5px, transparent 6.5px)',
        size: '44px 44px',
        pos: '0 0, 0 0, 0 0'
    },
    stars: {
        img: 'radial-gradient(circle, rgba(240,171,252,0.7) 2px, transparent 3px), radial-gradient(circle, rgba(232,121,249,0.5) 1.5px, transparent 2.5px)',
        size: '48px 48px',
        pos: '10px 10px, 32px 28px'
    },
    leopard: {
        img: 'radial-gradient(ellipse 10px 7px at 16px 16px, #d97794 45%, #14040a 48%, #14040a 78%, transparent 82%), radial-gradient(ellipse 12px 8px at 44px 38px, #d97794 45%, #14040a 48%, #14040a 78%, transparent 82%), radial-gradient(circle at 46px 14px, #14040a 4px, transparent 5px), radial-gradient(circle at 14px 44px, #14040a 4.5px, transparent 5.5px)',
        size: '60px 56px',
        pos: '0 0, 0 0, 0 0, 0 0'
    },
    pixels: {
        img: 'linear-gradient(45deg, rgba(255,255,255,0.12) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,0.12) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,0.12) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,0.12) 75%)',
        size: '24px 24px',
        pos: '0 0, 0 12px, 12px -12px, -12px 0'
    }
};

const BUILTIN_THEME_CONFIGS = {
    neon: {
        bg_color: '#18092c',
        pattern: 'stars',
        card_bg: '#261242',
        accent: '#e879f9',
        text: '#fae8ff',
        opacity: 0.85
    },
    leopard: {
        bg_color: '#421323',
        pattern: 'leopard',
        card_bg: '#290a15',
        accent: '#f472b6',
        text: '#fce7f3',
        opacity: 0.86
    }
};

function setCustomPattern(pat, btnEl) {
    tempCustomPattern = pat || 'none';
    ['none', 'sparkles', 'hearts', 'stars', 'leopard', 'pixels'].forEach(k => {
        const b = document.getElementById('pat-btn-' + k);
        if (b) b.classList.remove('active', 'primary');
    });
    if (btnEl) btnEl.classList.add('active', 'primary');
    livePreviewCustomTheme();
}

function clearCustomBgFile() {
    tempCustomBgData = '';
    const inp = document.getElementById('cust-theme-bgfile');
    if (inp) inp.value = '';
    livePreviewCustomTheme();
}

function previewCustomBg(ev) {
    const file = ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        tempCustomBgData = e.target.result;
        livePreviewCustomTheme();
    };
    reader.readAsDataURL(file);
}

function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== '#') return 'rgba(255,255,255,' + alpha + ')';
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
}

function injectCustomThemeCss(tObj) {
    let st = document.getElementById('dynamic-custom-theme-style');
    if (!st) {
        st = document.createElement('style');
        st.id = 'dynamic-custom-theme-style';
        document.head.appendChild(st);
    }
    if (!tObj) { st.innerHTML = ''; return; }

    const op = typeof tObj.opacity === 'number' ? tObj.opacity : 0.88;
    const cardRgba = hexToRgba(tObj.card_bg || '#FFFFFF', op);
    const innerRgba = hexToRgba(tObj.card_bg || '#FFFFFF', Math.min(1, op + 0.08));
    const shellRgba = hexToRgba(tObj.bg_color || '#18092c', Math.max(0.25, op - 0.25));
    const acc = tObj.accent || '#2B6CB0';
    const txt = tObj.text || '#1A202C';
    const bgColor = tObj.bg_color || '#BEE3F8';
    const patObj = tObj.pattern && THEME_PATTERNS[tObj.pattern] ? THEME_PATTERNS[tObj.pattern] : null;
    let bodyBgCss = 'background-color: ' + bgColor + ' !important; background-image: none !important;';
    if (tObj.bg_image) {
        bodyBgCss = 'background-color: ' + bgColor + ' !important; background-image: url("' + tObj.bg_image + '") !important; background-size: cover !important; background-position: center !important; background-attachment: fixed !important;';
    } else if (patObj) {
        bodyBgCss = 'background-color: ' + bgColor + ' !important; background-image: ' + patObj.img + ' !important; background-size: ' + patObj.size + ' !important; background-position: ' + patObj.pos + ' !important; background-repeat: repeat !important;';
    }
    st.innerHTML =
        'body.theme-custom { ' + bodyBgCss + ' color: ' + txt + ' !important; }' +
        'body.theme-custom .app-shell { background: ' + shellRgba + ' !important; border: 2px solid ' + acc + ' !important; box-shadow: 0 0 26px ' + hexToRgba(acc, 0.55) + ' !important; }' +
        'body.theme-custom .top-bar, body.theme-custom .bottom-bar { background: ' + innerRgba + ' !important; border: 1.5px solid ' + acc + ' !important; color: ' + txt + ' !important; }' +
        'body.theme-custom .card-box, body.theme-custom .modal-box, body.theme-custom .post-card, body.theme-custom .login-card, body.theme-custom .settings-group, body.theme-custom #chat-sticker-drawer { background: ' + cardRgba + ' !important; border: 1.5px solid ' + acc + ' !important; color: ' + txt + ' !important; box-shadow: 0 0 12px ' + hexToRgba(acc, 0.25) + ' !important; }' +
        'body.theme-custom .profile-header-box, body.theme-custom .info-row, body.theme-custom .bio-box, body.theme-custom .post-body, body.theme-custom .post-composer, body.theme-custom .contact-item, body.theme-custom .friend-tile, body.theme-custom .quote-bar, body.theme-custom .comment-item, body.theme-custom #feed-events-list, body.theme-custom #feed-top-users { background: ' + innerRgba + ' !important; border: 1px solid ' + acc + ' !important; color: ' + txt + ' !important; }' +
        'body.theme-custom .pill-btn, body.theme-custom .icon-circle, body.theme-custom .search-box, body.theme-custom .stat-chip, body.theme-custom .page-badge { background: ' + innerRgba + ' !important; border: 1.5px solid ' + acc + ' !important; color: ' + txt + ' !important; }' +
        'body.theme-custom .pill-btn.primary, body.theme-custom .pill-btn.active { background: ' + acc + ' !important; border-color: ' + acc + ' !important; color: #FFFFFF !important; box-shadow: 0 0 10px ' + hexToRgba(acc, 0.6) + ' !important; }' +
        'body.theme-custom input, body.theme-custom textarea, body.theme-custom select { background: ' + innerRgba + ' !important; border: 1px solid ' + acc + ' !important; color: ' + txt + ' !important; }' +
        'body.theme-custom b, body.theme-custom h2, body.theme-custom h3, body.theme-custom label, body.theme-custom .username-tag, body.theme-custom .info-row span:last-child { color: ' + acc + ' !important; }' +
        'body.theme-custom .msg-bubble.them { background: ' + innerRgba + ' !important; border: 1px solid ' + acc + ' !important; color: ' + txt + ' !important; }' +
        'body.theme-custom .msg-bubble.me { background: ' + acc + ' !important; color: #FFFFFF !important; }';
}

function livePreviewCustomTheme() {
    const obj = {
        bg_image: tempCustomBgData,
        pattern: tempCustomPattern,
        bg_color: document.getElementById('cust-c-bg').value,
        card_bg: document.getElementById('cust-c-card').value,
        accent: document.getElementById('cust-c-acc').value,
        text: document.getElementById('cust-c-txt').value,
        opacity: parseInt(document.getElementById('cust-c-op').value, 10) / 100
    };
    document.body.classList.remove('theme-default', 'theme-dark', 'theme-pink');
    document.body.classList.add('theme-custom');
    injectCustomThemeCss(obj);
}

async function saveCustomTheme() {
    const name = (document.getElementById('cust-theme-name').value || '').trim() || 'Моя тема 2007';
    const payload = {
        name: name,
        bg_image: tempCustomBgData,
        pattern: tempCustomPattern,
        bg_color: document.getElementById('cust-c-bg').value,
        card_bg: document.getElementById('cust-c-card').value,
        accent: document.getElementById('cust-c-acc').value,
        text: document.getElementById('cust-c-txt').value,
        opacity: parseInt(document.getElementById('cust-c-op').value, 10) / 100
    };
    const res = await pywebview.api._post('/api/save_theme', payload);
    if (res && res.ok && res.theme) {
        customThemes = customThemes.filter(x => x.id !== res.theme.id);
        customThemes.push(res.theme);
        applyTheme(res.theme.id, false);
        showPush('Тема «' + name + '» сохранена и добавлена во вкладку «Темы»!');
    } else {
        alert('Не удалось сохранить тему');
    }
}

function exportCustomThemeFile() {
    const name = (document.getElementById('cust-theme-name').value || '').trim() || 'kivvi_theme_2007';
    const payload = {
        name: name,
        bg_image: tempCustomBgData,
        pattern: tempCustomPattern,
        bg_color: document.getElementById('cust-c-bg').value,
        card_bg: document.getElementById('cust-c-card').value,
        accent: document.getElementById('cust-c-acc').value,
        text: document.getElementById('cust-c-txt').value,
        opacity: parseInt(document.getElementById('cust-c-op').value, 10) / 100
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name.replace(/\s+/g, '_') + '.kivvitheme';
    a.click();
}

renderThemeCards = function() {
    const box = document.getElementById('settings-theme-cards');
    if (!box) return;
    customThemes.forEach((c, idx) => {
        if (!c.id) c.id = 'custom_file_' + idx;
    });
    const all = THEME_LIST.concat(customThemes.map(c => ({
        id: c.id,
        name: c.name || c.file || 'Кастомная тема',
        img: c.bg_image || '',
        pattern: c.pattern || 'none',
        fallback: c.bg_color || '#BEE3F8'
    })));
    box.innerHTML = all.map(t => {
        const isSel = currentTheme === t.id;
        let previewStyle = 'background:' + t.fallback + ';';
        if (!t.img && t.pattern && THEME_PATTERNS[t.pattern]) {
            const patObj = THEME_PATTERNS[t.pattern];
            previewStyle = 'background-color:' + t.fallback + '; background-image:' + patObj.img + '; background-size:' + patObj.size + '; background-position:' + patObj.pos + '; background-repeat:repeat;';
        } else if (!t.img && BUILTIN_THEME_CONFIGS[t.id] && THEME_PATTERNS[BUILTIN_THEME_CONFIGS[t.id].pattern]) {
            const cfg = BUILTIN_THEME_CONFIGS[t.id];
            const patObj = THEME_PATTERNS[cfg.pattern];
            previewStyle = 'background-color:' + cfg.bg_color + '; background-image:' + patObj.img + '; background-size:' + patObj.size + '; background-position:' + patObj.pos + '; background-repeat:repeat;';
        }
        return '<div class="theme-card ' + (isSel ? 'selected' : '') + '" onclick="applyTheme(\'' + t.id + '\')">' +
            '<div class="theme-check">' + (isSel ? '✓' : '') + '</div>' +
            '<div class="theme-preview-box" style="' + previewStyle + '">' +
            (t.img ? '<img src="' + t.img + '" onerror="this.style.display=\'none\'">' : '') +
            '</div>' +
            '<div class="pill-btn ' + (isSel ? 'primary' : '') + '" style="font-size:10px; padding:2px 8px;">' + (isSel ? '✓ ' : '') + t.name + '</div>' +
            '</div>';
    }).join('');
};

applyTheme = function(t, skipSave) {
    currentTheme = t || 'default';
    document.body.classList.remove('theme-default', 'theme-dark', 'theme-pink', 'theme-custom');

    if (BUILTIN_THEME_CONFIGS[currentTheme]) {
        document.body.classList.add('theme-custom');
        injectCustomThemeCss(BUILTIN_THEME_CONFIGS[currentTheme]);
    } else if (currentTheme && currentTheme.startsWith('custom_')) {
        const cObj = customThemes.find(x => x.id === currentTheme);
        if (cObj) {
            document.body.classList.add('theme-custom');
            injectCustomThemeCss(cObj);
        } else {
            document.body.classList.add('theme-default');
            injectCustomThemeCss(null);
        }
    } else {
        injectCustomThemeCss(null);
        document.body.classList.add('theme-' + currentTheme);
    }

    renderThemeCards();
    if (!skipSave && appState && appState.current_user) {
        const me = appState.accounts.find(a => a.id === appState.current_user);
        if (me) me.theme = currentTheme;
        pywebview.api._post('/api/set_user_theme', { theme: currentTheme });
    }
};

loadCustomThemes();
if (!window._origSwitchSettingsTab) {
    window._origSwitchSettingsTab = switchSettingsTab;
}
switchSettingsTab = function(tab) {
    const cTab = document.getElementById('set-tab-custom');
    const aTab = document.getElementById('set-tab-about');
    if (cTab) cTab.style.display = 'none';
    if (aTab) aTab.style.display = 'none';
    window._origSwitchSettingsTab(tab);
    if (tab === 'custom' && cTab) cTab.style.display = 'block';
    if (tab === 'about' && aTab) aTab.style.display = 'block';
    if (tab === 'theme') {
        loadCustomThemes().then(() => renderThemeCards());
    }
};
function openNewChatModal() {
    const me = appState.accounts.find(a => a.id === appState.current_user);
    if (!me) return;
    const friendIds = new Set([...(me.friends || []), ...(me.subscriptions || [])]);
    // Показываем в первую очередь друзей и подписки; если их пока нет — всех симов кроме себя
    let list = appState.accounts.filter(a => a.id !== me.id && friendIds.has(a.id));
    if (!list.length) {
        list = appState.accounts.filter(a => a.id !== me.id);
    }
    const box = document.getElementById('new-chat-contacts-list');
    box.innerHTML = list.length
        ? list.map(u => {
            const v = getContactView(u);
            return '<div class="contact-item" style="justify-content:space-between;" onclick="startChatFromContacts(' + u.id + ')">' +
                '<div style="display:flex;align-items:center;gap:7px;">' + renderMiniAva(u) +
                '<div><b>' + v.name + '</b><div class="username-tag" style="font-size:10px;">' + u.username + ' • ' + (u.city || 'Виллоу Крик') + '</div></div></div>' +
                '<span class="pill-btn primary" style="padding:2px 8px;font-size:10px;">Написать</span></div>';
        }).join('')
        : '<div style="text-align:center;font-size:11px;color:var(--text-muted);padding:12px;">У вас пока нет добавленных контактов</div>';
    document.getElementById('modal-new-chat').classList.add('show');
}

function startChatFromContacts(uid) {
    closeModals();
    activeGroupId = null;
    activeChatUserId = uid;
    if (!openedChatIds.includes(uid)) openedChatIds.push(uid);
    renderChat();
}

function openChatContextModal() {
    if (!activeChatUserId) return;
    const t = appState.accounts.find(a => a.id === activeChatUserId);
    if (!t) return;
    const tv = getContactView(t);
    document.getElementById('chat-lore-sim-card').innerHTML =
        '<b>' + tv.name + '</b> (' + t.username + ')<br>' +
        '🎂 Возраст: <b>' + (t.age || 'Не указан') + '</b> • 🏡 Город: <b>' + (t.city || 'Не указан') + '</b><br>' +
        '💍 Отношения: <b>' + (t.relationship || 'Не указано') + '</b><br>' +
        '📖 О себе: <i>' + (t.bio || 'Нет описания') + '</i>';

    const k1 = getDmKey(appState.current_user, t.id);
    const k2 = appState.current_user + '_' + t.id;
    const k3 = t.id + '_' + appState.current_user;
    const lores = appState.chat_lores || {};
    const curLore = lores[k1] || lores[k2] || lores[k3] || '';
    document.getElementById('chat-lore-input').value = curLore;
    document.getElementById('modal-chat-lore').classList.add('show');
}

async function saveChatLore() {
    if (!activeChatUserId) return;
    const loreText = document.getElementById('chat-lore-input').value;
    const res = await pywebview.api._post('/api/save_chat_lore', {
        target_id: activeChatUserId,
        lore: loreText
    });
    if (res && res.ok) {
        const ck = getDmKey(appState.current_user, activeChatUserId);
        if (!appState.chat_lores) appState.chat_lores = {};
        appState.chat_lores[ck] = loreText;
        closeModals();
        showPush('Лор и контекст чата сохранены!');
    } else {
        alert('Сервер не сохранил лор — проверь, перезапущен ли kivvi_app.py');
    }
}
function renderSettingsAccounts() {
    const box = document.getElementById('settings-accounts-list');
    if (!box || !appState || !appState.accounts) return;
    box.innerHTML = appState.accounts.map(a => {
        const isCurrent = Number(a.id) === Number(appState.current_user);
        return `<div style="display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #d5e8f5; border-radius:8px; padding:4px 8px; font-size:11px;">
            <span><b>${a.account_name}</b> <span class="username-tag">${a.username}</span> ${isCurrent ? '(текущий)' : ''}</span>
            <button type="button" class="pill-btn" style="padding:2px 7px; font-size:10px; color:#c62828;" onclick="deleteSimAccount(${a.id}, '${a.account_name.replace(/'/g, '')}')">✖ Удалить</button>
        </div>`;
    }).join('');
}

async function deleteSimAccount(accId, accName) {
    if (!confirm(`Удалить аккаунт «${accName}» и все его посты навсегда?`)) return;
    const res = await pywebview.api.delete_account({ account_id: accId });
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        openPasswordBookModal();
        if (typeof renderAll === 'function') renderAll();
        showPush(`Аккаунт «${accName}» удалён!`);
    } else if (res && res.error) {
        showPush(res.error);
    }
}
async function clearTestData(mode) {
    const msg = mode === 'posts' ? 'Очистить всю ленту постов, лайков и комментариев?' : 'Очистить всю историю переписок в чатах?';
    if (!confirm(msg)) return;
    const res = await pywebview.api.clear_data({ mode });
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        renderAll();
        showPush(mode === 'posts' ? 'Лента постов полностью очищена!' : 'Все чаты очищены!');
    }
}
async function randomizeProfile2007() {
    const me = appState.accounts.find(a => a.id === appState.current_user);
    if (!me) return;
    const res = await fetch('/api/gen_profile_2007', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
            name: me.account_name,
            gender: me.gender || 'female',
            age: me.age || 'Молодой',
            traits: me.traits || []
        })
    }).then(r => r.json());
    if (res && res.ok && res.profile) {
        const uEl = document.getElementById('edit-username');
        const qEl = document.getElementById('edit-quote');
        const bEl = document.getElementById('edit-bio');
        if (uEl) uEl.value = res.profile.username;
        if (qEl) qEl.value = res.profile.quote;
        if (bEl) bEl.value = res.profile.bio;
        showPush('Образ 2007 года подобран! Не забудь сохранить.');
    }
}
async function inviteSimToParty(targetId) {
    const tid = targetId || viewedProfileId;
    if (!tid) return;
    const res = await fetch('/api/invite_party', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ target_id: tid })
    }).then(r => r.json());
    if (res && res.ok) {
        showPush('🎉 Приглашение отправлено! Сим скоро придёт на твой участок в Sims 4.');
    }
}
function playSimosStartupChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const notes = [523.25, 659.25, 783.99, 1046.50]; // C5 - E5 - G5 - C6
        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.11);
            gain.gain.setValueAtTime(0.05, ctx.currentTime + idx * 0.11);
            gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.11 + 0.55);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + idx * 0.11);
            osc.stop(ctx.currentTime + idx * 0.11 + 0.6);
        });
        setTimeout(() => { try { ctx.close(); } catch (e) {} }, 1200);		
    } catch (e) {}
}

function minimizeKivviWindow() {
    const win = document.getElementById('kivvi-main-window');
    const tab = document.getElementById('simos-task-kivvi');
    if (win) win.classList.add('minimized');
    if (tab) tab.classList.remove('active');
}

function restoreKivviWindow() {
    const win = document.getElementById('kivvi-main-window');
    const tab = document.getElementById('simos-task-kivvi');
    if (win) win.classList.remove('minimized');
    if (tab) tab.classList.add('active');
}

function toggleKivviWindow() {
    const win = document.getElementById('kivvi-main-window');
    if (!win) return;
    if (win.classList.contains('minimized')) restoreKivviWindow();
    else minimizeKivviWindow();
}

function updateSimosClock() {
    const el = document.getElementById('simos-clock');
    if (!el) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    el.innerText = hh + ':' + mm;
}

window.addEventListener('DOMContentLoaded', () => {
    updateSimosClock();
    setInterval(updateSimosClock, 15000);
    setTimeout(() => {
        const boot = document.getElementById('simos-boot-screen');
        if (boot) boot.classList.add('hidden');
        playSimosStartupChime();
    }, 1350);
});
let kivviSoundEnabled = localStorage.getItem('kivvi_sound') !== 'off';

function toggleKivviSound() {
    kivviSoundEnabled = !kivviSoundEnabled;
    localStorage.setItem('kivvi_sound', kivviSoundEnabled ? 'on' : 'off');
    const btn = document.getElementById('simos-sound-btn');
    if (btn) btn.innerText = kivviSoundEnabled ? '🔊' : '🔇';
    if (kivviSoundEnabled) playKivviSound('click');
    showPush(kivviSoundEnabled ? '🔊 Ретро-звуки Kivvi 2007 включены' : '🔇 Звуки отключены');
}

function playKivviSound(type) {
    if (!kivviSoundEnabled) return;
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;

        const finishCtx = (delayMs) => {
            setTimeout(() => { try { ctx.close(); } catch (e) {} }, delayMs);
        };

        if (type === 'icq') {
            [587.33, 440.00].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.13);
                gain.gain.setValueAtTime(0.0001, now + idx * 0.13);
                gain.gain.linearRampToValueAtTime(0.06, now + idx * 0.13 + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.12);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + idx * 0.13);
                osc.stop(now + idx * 0.13 + 0.13);
            });
            finishCtx(450);
        } else if (type === 'send') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.1);
            finishCtx(250);
        } else if (type === 'like') {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, now);
            osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.07);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(0.04, now + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.15);
            finishCtx(300);
        } else {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(660, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(0.02, now + 0.005);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.035);
            finishCtx(150);
        }
    } catch (e) {}
}

// Автоматически озвучиваем клики по кнопкам, лайки и всплывающие уведомления
document.addEventListener('click', (e) => {
    const btn = e.target.closest('.pill-btn, .simos-desk-icon, .simos-start-btn, .simos-win-btn');
    if (btn) {
        if (btn.innerText && btn.innerText.includes('❤')) {
            playKivviSound('like');
            btn.classList.remove('like-pop-anim');
            void btn.offsetWidth;
            btn.classList.add('like-pop-anim');
        } else {
            playKivviSound('click');
        }
    }
});

if (typeof showPush === 'function' && !window._origShowPushSound) {
    window._origShowPushSound = showPush;
    showPush = function(msg) {
        playKivviSound('icq');
        return window._origShowPushSound(msg);
    };
}

window.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('simos-sound-btn');
    if (btn) btn.innerText = kivviSoundEnabled ? '🔊' : '🔇';
});
if (typeof pywebview !== 'undefined' && pywebview.api && !window._origKivviPost) {
    window._origKivviPost = pywebview.api._post;
    pywebview.api._post = async function(path, body) {
        if (path === '/api/chat' || path === '/api/group_chat_send') {
            playKivviSound('send');
            const ti = document.getElementById('typing-indicator');
            if (ti && path === '/api/chat') {
                const targetSim = (appState && appState.accounts)
                    ? appState.accounts.find(a => Number(a.id) === Number(body && body.target_id))
                    : null;
                const sName = targetSim ? targetSim.account_name : 'Собеседник';
                ti.innerHTML = `<div class="kivvi-typing-indicator">✍️ <b>${sName}</b> печатает <span class="dot"></span><span class="dot"></span><span class="dot"></span></div>`;
            }
            try {
                const res = await window._origKivviPost(path, body);
                if (path === '/api/chat' && res && res.ok) {
                    playKivviSound('icq');
                }
                return res;
            } finally {
                const tiEnd = document.getElementById('typing-indicator');
                if (tiEnd) tiEnd.innerHTML = '';
            }
        }
        return await window._origKivviPost(path, body);
    };
}
document.addEventListener('pointerdown', function _unlockKivviAudio() {
    if (window._kivviAudioCtx && window._kivviAudioCtx.state === 'suspended') {
        window._kivviAudioCtx.resume();
    }
    document.removeEventListener('pointerdown', _unlockKivviAudio);
}, { once: true });
async function resetKivviDatabase(mode) {
    const msg = mode === 'full_reset'
        ? 'Удалить ВСЕ тестовые аккаунты, посты и переписки, вернув базу в чистое стартовое состояние?'
        : 'Очистить всю ленту постов и все переписки (аккаунты и настройки сохранятся)?';
    if (!confirm(msg)) return;
    const res = await pywebview.api.clear_data({ mode: mode });
    if (res && res.ok) {
        appState = await pywebview.api.get_state();
        if (mode === 'full_reset') {
            doLogout();
        } else {
            renderAll();
        }
        showPush('База данных успешно очищена!');
    }
}
let currentIngameTalk = null;

function openIngameTalkModal(reqData) {
    if (!reqData || !reqData.target) return;
    currentIngameTalk = reqData;
    restoreKivviWindow();
    const isMind = reqData.mode === 'mind';
    const targetAcc = (appState && appState.accounts)
        ? appState.accounts.find(a => (a.account_name || '').toLowerCase() === reqData.target.toLowerCase())
        : null;

    document.getElementById('ingame-talk-target-name').innerText = reqData.target;
    document.getElementById('ingame-talk-speaker-label').innerText = isMind
        ? '💭 Прямой вопрос от Игрока (Демиурга)'
        : ('От лица: ' + (reqData.speaker || 'Ваш сим'));
    const avaBox = document.getElementById('ingame-talk-ava');
    if (avaBox) {
        avaBox.innerHTML = (targetAcc && targetAcc.avatar)
            ? `<img src="${targetAcc.avatar}" style="width:100%;height:100%;object-fit:cover;">`
            : (isMind ? '💭' : '💬');
    }
    const inp = document.getElementById('ingame-talk-input');
    const st = document.getElementById('ingame-talk-status');
    if (st) st.innerText = '';
    if (inp) {
        inp.value = '';
        inp.placeholder = isMind
            ? 'Спроси у сима напрямую, о чём он думает, кого любит или чего хочет...'
            : 'Напишите фразу и нажмите Enter...';
    }
    document.getElementById('modal-ingame-talk').classList.add('show');
    playKivviSound('icq');
    if (inp) setTimeout(() => inp.focus(), 60);
}

async function submitIngameTalk(quickPreset) {
    if (!currentIngameTalk) return;
    const inp = document.getElementById('ingame-talk-input');
    const st = document.getElementById('ingame-talk-status');
    const phrase = (quickPreset || (inp ? inp.value : '')).trim();
    if (!phrase) return;

    playKivviSound('send');
    const isMind = currentIngameTalk.mode === 'mind';
    if (st) {
        st.innerText = isMind
            ? `💭 Прислушиваемся к мыслям ${currentIngameTalk.target}...`
            : `✍️ ${currentIngameTalk.target} слушает и отвечает...`;
    }

    const res = await pywebview.api._post('/api/ingame_talk', {
        mode: currentIngameTalk.mode || 'talk',
        speaker: currentIngameTalk.speaker,
        target: currentIngameTalk.target,
        text: phrase
    });

    if (res && res.ok) {
        playKivviSound('icq');
        closeModals();
        const prefix = isMind ? '💭 Мысли' : '💬';
        showPush(`${prefix} ${currentIngameTalk.target}: «${res.reply}»`);
    } else {
        if (st) st.innerText = 'Ошибка связи с ИИ';
    }
}

setInterval(async () => {
    try {
        const res = await pywebview.api._post('/api/check_ingame_talk', {});
        if (res && res.ok && res.talk) {
            openIngameTalkModal(res.talk);
        }
    } catch (e) {}
}, 1800);
// =========================================================
// === ОБЛАКО KIVVI 24/7 (СИНХРОНИЗАЦИЯ С ПЛАНШЕТОМ И ПК) ===
// =========================================================
const KIVVI_CLOUD_URL = atob("aHR0cHM6Ly9raXZ2aS10azl6Lm9ucmVuZGVyLmNvbQ==");

function getCloudUser() {
    try {
        return JSON.parse(localStorage.getItem("kivvi_cloud_user") || "null");
    } catch (e) {
        return null;
    }
}

function updateCloudAuthUI() {
    const u = getCloudUser();
    const st = document.getElementById("cloud-user-status");
    const outBtn = document.getElementById("cloud-logout-btn");
    const inputs = document.getElementById("cloud-login-inputs");
    if (st) {
        st.innerHTML = u
            ? `✅ Подключено к облаку: <b>${u.email}</b>`
            : "Не подключено (локальный режим)";
    }
    if (outBtn) outBtn.style.display = u ? "inline-block" : "none";
    if (inputs) inputs.style.display = u ? "none" : "flex";
}

async function loginCloudAccount() {
    const emailEl = document.getElementById("cloud-email-input");
    const passEl = document.getElementById("cloud-pass-input");
    const email = (emailEl ? emailEl.value : "").trim().toLowerCase();
    const pass = (passEl ? passEl.value : "").trim();
    if (!email || !pass) {
        if (typeof showPush === "function") showPush("⚠️ Введите Email/Ник и пароль для облака!");
        return;
    }
    const uid = btoa(unescape(encodeURIComponent(email + "::" + pass)));
    const cloudUser = { google_id: uid, email: email, name: email.split("@")[0] };
    localStorage.setItem("kivvi_cloud_user", JSON.stringify(cloudUser));
    updateCloudAuthUI();
    if (typeof showPush === "function") showPush("⏳ Подключение к облаку Kivvi 24/7...");
    await forceCloudSync(true);
}

function openCloudQuickLogin() {
    const email = prompt("Введите ваш Email или Ник от облака Kivvi:");
    if (!email) return;
    const pass = prompt("Введите ваш пароль от облака Kivvi:");
    if (!pass) return;
    const cleanEmail = email.trim().toLowerCase();
    const uid = btoa(unescape(encodeURIComponent(cleanEmail + "::" + pass.trim())));
    localStorage.setItem("kivvi_cloud_user", JSON.stringify({
        google_id: uid,
        email: cleanEmail,
        name: cleanEmail.split("@")[0]
    }));
    forceCloudSync(true);
}

function logoutCloudGoogle() {
    localStorage.removeItem("kivvi_cloud_user");
    updateCloudAuthUI();
    if (typeof showPush === "function") showPush("☁️ Вы вышли из облачного аккаунта");
}

async function forceCloudSync(isInitialLogin = false) {
    const u = getCloudUser();
    if (!u || !u.google_id) {
        if (typeof showPush === "function") showPush("⚠️ Сначала войдите в облако в Настройках!");
        return;
    }
    const st = document.getElementById("cloud-user-status");
    if (st) st.innerHTML = `⏳ Связь с облаком (${u.email})...`;

    try {
        const loginRes = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(u)
        }).then(r => r.json());

        const isLocalServer = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";

        if (isLocalServer && typeof appState !== "undefined" && appState && appState.accounts && appState.accounts.length > 0) {
            await fetch(`${KIVVI_CLOUD_URL}/api/cloud/sync_push`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ google_id: u.google_id, data: appState })
            });
            if (typeof showPush === "function") showPush("☁️ Ваши симы и чаты выгружены в облако 24/7!");
        } else if (loginRes && loginRes.ok && loginRes.data) {
            window.appState = loginRes.data;
            localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(loginRes.data));
            if (typeof renderAll === "function") renderAll();
            if (typeof showPush === "function") showPush("☁️ Сохранение из облака успешно загружено!");
        } else if (isInitialLogin && typeof appState !== "undefined" && appState) {
            await fetch(`${KIVVI_CLOUD_URL}/api/cloud/sync_push`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ google_id: u.google_id, data: appState })
            });
            if (typeof showPush === "function") showPush("☁️ Профиль создан в облаке!");
        }
        updateCloudAuthUI();
    } catch (e) {
        if (st) st.innerHTML = `⚠️ Облако просыпается, нажмите «Синхронизировать» через 30 сек`;
    }
}

window.addEventListener("load", () => {
    updateCloudAuthUI();
    setInterval(() => {
        if (getCloudUser()) forceCloudSync(false);
    }, 90000);
});
// === АВТОНОМНАЯ РАБОТА НА ПЛАНШЕТЕ И СИНХРОНИЗАЦИЯ С ПК ===
(function initAutonomousTabletCloud() {
    const isRemoteWeb = window.location.hostname !== "127.0.0.1" && window.location.hostname !== "localhost";

    // 1. При открытии на планшете сразу подгружаем сохранение из кэша и облака
    if (isRemoteWeb) {
        try {
            const cached = localStorage.getItem("kivvi_cached_cloud_state");
            if (cached) window.appState = JSON.parse(cached);
        } catch (e) {}
        window.addEventListener("load", () => {
            if (getCloudUser()) {
                forceCloudSync(true);
            } else {
                setTimeout(openCloudQuickLogin, 500);
            }
        });
    }

    // 2. Перехватчик запросов: если домашний ПК выключен, планшет общается с ИИ через облако Render
    const origFetch = window.fetch.bind(window);
    window.fetch = async function(input, init) {
        const url = typeof input === "string" ? input : (input && input.url ? input.url : "");
        if (isRemoteWeb && url.startsWith("/api/")) {
            let body = {};
            try { body = init && init.body ? JSON.parse(init.body) : {}; } catch (e) {}

            // Ответ ИИ в чате на планшете без включённого ПК
            if (url === "/api/chat" && window.appState && window.appState.settings) {
                const st = window.appState.settings;
                const sysPrompt = `Ты персонаж из The Sims 4 (${body.target_name || "Сим"}). Отвечай кратко, живо и в характере персонажа.`;
                const aiRes = await origFetch(`${KIVVI_CLOUD_URL}/api/cloud/ai_chat`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        api_key: st.api_key || "",
                        provider: st.provider || "deepseek",
                        messages: [
                            { role: "system", content: sysPrompt },
                            { role: "user", content: body.message || "Привет!" }
                        ]
                    })
                });
                return aiRes;
            }

            // Сохранение любых изменений (новых сообщений, постов) прямо в облако
            if (url === "/api/save" || url === "/api/state") {
                const u = getCloudUser();
                if (u && window.appState) {
                    localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(window.appState));
                    await origFetch(`${KIVVI_CLOUD_URL}/api/cloud/sync_push`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ google_id: u.google_id, data: window.appState })
                    });
                }
                return new Response(JSON.stringify({ ok: true, state: window.appState }), {
                    status: 200,
                    headers: { "Content-Type": "application/json" }
                });
            }
        }
        return origFetch(input, init);
    };
})();
// === ПОДДЕРЖКА КНОПОК И АВТО-ВХОД ИЗ ОБЛАКА НА ПЛАНШЕТЕ ===
if (typeof window.pywebview === "undefined") {
    window.pywebview = {
        api: {
            close_app: function() { if (typeof showPush === "function") showPush("Просто сверните приложение на планшете"); },
            get_state: async function() { return (typeof appState !== "undefined" ? appState : window.appState) || null; },
            save_state: async function(st) {
                if (typeof appState !== "undefined") appState = st;
                window.appState = st;
                localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(st));
                return { ok: true };
            },
            _post: async function(url, data) {
                const st = (typeof appState !== "undefined" ? appState : window.appState) || {};
                if (url === "/api/login" && data && Array.isArray(st.accounts)) {
                    const found = st.accounts.find(a => a.login === data.login && (!data.pass || a.pass === data.pass));
                    if (found) return { ok: true, user: found, state: st };
                    return { ok: false, error: "Неверный логин или пароль" };
                }
                return { ok: true, state: st };
            }
        }
    };
}

function applyCloudStateAndEnter(cloudData) {
    if (!cloudData) return;
    if (typeof appState !== "undefined") appState = cloudData;
    window.appState = cloudData;
    localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(cloudData));

    if (Array.isArray(cloudData.accounts) && cloudData.accounts.length > 0) {
        const mainAcc = cloudData.accounts.find(a => !a.is_fake) || cloudData.accounts[0];
        if (typeof currentUser !== "undefined") currentUser = mainAcc;
        window.currentUser = mainAcc;

        const loginScr = document.getElementById("screen-login");
        const mainWs = document.getElementById("main-workspace");
        if (loginScr) loginScr.setAttribute("style", "display: none !important;");
        if (mainWs) mainWs.setAttribute("style", "display: flex !important;");
    }
    if (typeof renderAll === "function") renderAll();
    if (typeof switchView === "function") switchView("feed");
}

async function loginCloudFromScreen() {
    const email = (document.getElementById("quick-cloud-email")?.value || "").trim().toLowerCase();
    const pass = (document.getElementById("quick-cloud-pass")?.value || "").trim();
    if (!email || !pass) {
        if (typeof showPush === "function") showPush("⚠️ Введите почту и пароль от облака!");
        return;
    }
    const uid = btoa(unescape(encodeURIComponent(email + "::" + pass)));
    const u = { google_id: uid, email: email, name: email.split("@")[0] };
    localStorage.setItem("kivvi_cloud_user", JSON.stringify(u));

    if (typeof showPush === "function") showPush("⏳ Подключаемся к облаку...");

    try {
        const res = await fetch(`${KIVVI_CLOUD_URL}/api/cloud/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(u)
        }).then(r => r.json());

        if (res && res.ok && res.data && Array.isArray(res.data.accounts) && res.data.accounts.length > 0) {
            applyCloudStateAndEnter(res.data);
            if (typeof showPush === "function") showPush(`✅ Вход выполнен! Загружено симов: ${res.data.accounts.length}`);
        } else {
            if (typeof showPush === "function") showPush("⚠️ В облаке пусто! Нажмите «Синхронизировать» на ПК.");
        }
    } catch (e) {
        if (typeof showPush === "function") showPush("⏳ Сервер просыпается — нажмите кнопку ещё раз через 15 секунд!");
    }
}
