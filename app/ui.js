function el(tag, attrs, children) {
  const node = document.createElement(tag);
  if (attrs) {
    Object.keys(attrs).forEach(k => {
      if (k === 'className') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k === 'style') node.style.cssText = attrs[k];
      else if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      else node.setAttribute(k, attrs[k]);
    });
  }
  (Array.isArray(children) ? children : new Array()).forEach(c => {
    if (typeof c === 'string') node.appendChild(document.createTextNode(c));
    else if (c) node.appendChild(c);
  });
  return node;
}

function makeModal(id, content) {
  const ov = el('div', { id: id, className: 'modal-overlay' }, new Array(el('div', { className: 'modal-box' }, content)));
  ov.addEventListener('click', e => { if (e.target === ov) closeModals(); });
  return ov;
}

function buildMobileUI() {
  const root = document.getElementById('kivvi-root');
  if (!root) return;
  root.innerHTML = '';

  const toast = el('div', { id: 'push-toast', className: 'push-toast' }, new Array(
    el('div', { style: 'font-size:10px;font-weight:bold;color:var(--sims-dark-blue);margin-bottom:4px;', text: '🔔 Уведомление Kivvi' }),
    el('div', { id: 'push-text', style: 'font-size:13px;font-weight:bold;' })
  ));

  const logoTop = el('img', { src: 'img/logo=2.png', className: 'logo-img', alt: 'Kivvi' });
  logoTop.onerror = () => { logoTop.style.display = 'none'; };

  const topBar = el('div', { className: 'top-bar' }, new Array(
    el('div', { className: 'brand-box' }, new Array(
      logoTop,
      el('span', { className: 'brand-mobile-tag', text: 'tablet' }),
      el('button', { className: 'pill-btn', style: 'padding:3px 10px;font-size:11px;', text: 'Лента', onClick: () => switchView('feed') }),
      el('button', { className: 'pill-btn', style: 'padding:3px 10px;font-size:11px;', text: 'Симы', onClick: () => switchView('sims') }),
      el('button', { className: 'pill-btn', style: 'padding:3px 10px;font-size:11px;', text: 'Мой профиль', onClick: openMyProfile }),
      el('button', { className: 'pill-btn', style: 'padding:3px 10px;font-size:11px;', text: 'Чаты', onClick: () => switchView('chat') })
    )),
    el('div', {}, new Array(
      el('div', { className: 'top-utils' }, new Array(
        el('div', { className: 'icon-circle', title: 'Обновить облако', text: '🔄', onClick: () => forceCloudSync(false) }),
        el('div', { className: 'icon-circle', title: 'Тема', text: '🌗', onClick: cycleTheme }),
        el('div', { className: 'icon-circle', title: 'Магазин', text: '🛍️', onClick: openStickerShop }),
        el('div', { className: 'icon-circle', title: 'Настройки', text: '⚙️', onClick: () => switchView('settings') }),
        el('span', { style: 'cursor:pointer;', text: 'Help', onClick: () => switchView('settings') }), ' / ',
        el('span', { style: 'cursor:pointer;', text: 'Sign Out', onClick: logoutCloud })
      )),
      el('div', { className: 'search-box', onClick: () => openSearchModal('') }, new Array(
        el('input', { type: 'text', id: 'top-search-input', placeholder: 'Поиск...', readonly: 'true' }),
        el('span', { style: 'font-size:10px;color:var(--sims-blue);font-weight:bold;', text: 'Search' })
      ))
    ))
  ));

  const logoLogin = el('img', { src: 'img/logo=2.png', style: 'height:54px;margin-bottom:6px;', alt: 'Kivvi' });
  logoLogin.onerror = () => { logoLogin.style.display = 'none'; };

  const loginScreen = el('div', { id: 'screen-login' }, new Array(
    el('div', { className: 'login-card' }, new Array(
      logoLogin,
      el('div', { style: 'margin-bottom:12px;' }, new Array(el('span', { className: 'pill-btn primary', style: 'cursor:default;font-size:11px;padding:3px 12px;', text: '☁️ Облако Kivvi 24/7 • Tablet' }))),
      el('p', { style: 'font-size:12px;color:var(--text-muted);margin-bottom:10px;', text: 'Введи почту и пароль от облака с ПК, чтобы загрузить своих симов:' }),
      el('input', { type: 'text', id: 'cloud-email', className: 'inp-field', placeholder: 'Ваш Email (например, player@mail.ru)' }),
      el('input', { type: 'password', id: 'cloud-pass', className: 'inp-field', placeholder: 'Пароль от облака' }),
      el('button', { type: 'button', className: 'pill-btn primary', style: 'width:100%;padding:9px;font-size:13px;', text: '☁️ Загрузить моих симов из облака', onClick: loginCloud }),
      el('div', { id: 'login-status', style: 'font-size:11px;color:var(--text-muted);margin-top:8px;' }),
      el('div', { style: 'margin-top:12px;padding-top:10px;border-top:1px dashed var(--sims-border);' }, new Array(
        el('button', { type: 'button', className: 'pill-btn', text: '🔑 Блокнот паролей', onClick: openPasswordBookModal })
      ))
    ))
  ));

  const sidebar = el('aside', { className: 'left-sidebar' }, new Array(
    el('button', { className: 'pill-btn primary', text: 'Лента / Главная', onClick: () => switchView('feed') }),
    el('button', { className: 'pill-btn', text: 'Мой профиль', onClick: openMyProfile }),
    el('button', { className: 'pill-btn', id: 'nav-friends-btn', text: 'Мои друзья', onClick: () => { setFriendsTab('friends'); switchView('friends'); } }),
    el('button', { className: 'pill-btn', text: 'Мои чаты', onClick: () => switchView('chat') }),
    el('button', { className: 'pill-btn', text: 'Мои подписчики', onClick: () => { setFriendsTab('followers'); switchView('friends'); } }),
    el('button', { className: 'pill-btn', text: 'Заблокированные', onClick: () => { setFriendsTab('blocked'); switchView('friends'); } })
  ));

  const feedPanel = el('div', { id: 'view-feed', className: 'view-panel active' }, new Array(
    el('div', { className: 'card-box', style: 'flex:1;' }, new Array(
      el('div', { id: 'feed-suggestions-wrap', style: 'background:var(--inner-bg);border:1px solid var(--sims-border);border-radius:10px;padding:8px;' }, new Array(
        el('div', { style: 'font-size:11px;font-weight:bold;color:var(--sims-dark-blue);margin-bottom:6px;', text: '👥 Возможные друзья' }),
        el('div', { id: 'feed-suggestions-list', style: 'display:flex;gap:8px;overflow-x:auto;padding-bottom:2px;' })
      )),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;background:var(--inner-bg);border:1px solid var(--sims-border);border-radius:10px;padding:7px 10px;' }, new Array(
        el('span', { style: 'font-size:11.5px;font-weight:bold;color:var(--sims-dark-blue);', text: '📰 Жизнь городка онлайн' }),
        el('button', { className: 'pill-btn primary', style: 'padding:4px 10px;font-size:11px;', text: '✨ Новая сплетня / событие', onClick: generateCityNewsPost })
      )),      
      el('div', { className: 'post-composer' }, new Array(
        el('input', { type: 'text', id: 'feed-post-title', placeholder: 'Заголовок поста:' }),
        el('textarea', { id: 'feed-post-text', placeholder: 'Что нового произошло в городе?' }),
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-top:5px;' }, new Array(
          el('label', { className: 'pill-btn', style: 'padding:4px 10px;font-size:11px;' }, new Array('📷 Фото', el('input', { type: 'file', accept: 'image/*', style: 'display:none;', onChange: handlePostPhoto }))),
          el('span', { id: 'feed-photo-status', style: 'font-size:10px;color:var(--sims-blue);' }),
          el('button', { className: 'pill-btn primary', text: 'ОПУБЛИКОВАТЬ', onClick: () => publishPost('feed') })
        ))
      )),
      el('div', { style: 'display:flex;justify-content:center;gap:6px;' }, new Array(
        el('button', { className: 'pill-btn active', id: 'flt-all', text: 'Все', onClick: e => setFeedFilter('all', e.target) }),
        el('button', { className: 'pill-btn', id: 'flt-friends', text: 'Друзья', onClick: e => setFeedFilter('friends', e.target) }),
        el('button', { className: 'pill-btn', id: 'flt-subs', text: 'Подписки', onClick: e => setFeedFilter('subs', e.target) })
      )),
      el('div', { id: 'feed-posts-list' })
    ))
  ));
    const profilePanel = el('div', { id: 'view-profile', className: 'view-panel' }, new Array(
    el('div', { className: 'card-box profile-left' }, new Array(
      el('div', { className: 'profile-header-box' }, new Array(
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:6px;' }, new Array(
          el('div', {}, new Array(el('b', { id: 'prof-acc-name', style: 'font-size:14px;', text: 'Сим' }), ' ', el('span', { id: 'prof-username', style: 'color:var(--sims-blue);font-size:12px;', text: '@user' }))),
          el('button', { id: 'btn-edit-prof', className: 'pill-btn', style: 'padding:3px 9px;font-size:10px;', text: 'Редактировать', onClick: openEditProfileModal })
        )),
        el('div', { id: 'prof-quote', style: 'font-size:11px;color:var(--text-muted);font-style:italic;margin-top:4px;', text: 'Цитата...' })
      )),
      el('div', { className: 'profile-mid' }, new Array(
        el('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:5px;' }, new Array(
          el('div', { className: 'photo-placeholder', id: 'prof-photo-box', text: 'Фото' }),
          el('div', { id: 'other-actions-row', style: 'display:none;flex-direction:column;gap:4px;width:100%;' }, new Array(
            el('button', { className: 'pill-btn primary', style: 'padding:4px 8px;font-size:10px;', text: '💬 Написать', onClick: startChatWithViewed }),
            el('button', { id: 'btn-prof-friend', className: 'pill-btn', style: 'padding:4px 8px;font-size:10px;', text: '➕ В друзья', onClick: () => toggleRelation('friend') }),
            el('button', { id: 'btn-prof-sub', className: 'pill-btn', style: 'padding:4px 8px;font-size:10px;', text: '⭐ Подписка', onClick: () => toggleRelation('subscribe') }),
            el('button', { id: 'btn-prof-block', className: 'pill-btn', style: 'padding:4px 8px;font-size:10px;color:#E53E3E;', text: '🚫 В ЧС', onClick: () => toggleRelation('block') })
          ))
        )),
        el('div', { className: 'info-table' }, new Array(
          el('div', { className: 'info-row' }, new Array(el('span', { text: 'Имя:' }), el('span', { id: 'prof-fname', text: '-' }))),
          el('div', { className: 'info-row' }, new Array(el('span', { text: 'Фамилия:' }), el('span', { id: 'prof-lname', text: '-' }))),
          el('div', { className: 'info-row' }, new Array(el('span', { text: 'Возраст:' }), el('span', { id: 'prof-age', text: '-' }))),
          el('div', { className: 'info-row' }, new Array(el('span', { text: 'Город:' }), el('span', { id: 'prof-city', text: '-' }))),
          el('div', { className: 'info-row' }, new Array(el('span', { text: 'Статус:' }), el('span', { style: 'color:#16a34a;', text: 'online' }))),
          el('div', { style: 'text-align:center;font-size:10px;color:var(--text-muted);', text: 'Черты характера' }),
          el('div', { className: 'traits-row', id: 'prof-traits-box' }),
          el('div', { className: 'info-row' }, new Array(el('span', { text: 'Отношения:' }), el('span', { id: 'prof-rel', text: '-' })))
        ))
      )),
      el('div', { className: 'bio-box' }, new Array(el('b', { text: 'О себе: ' }), el('span', { id: 'prof-bio', text: '...' }))),
      el('div', { className: 'pill-btn', style: 'width:120px;margin:0 auto;cursor:default;', text: 'Друзья' }),
      el('div', { className: 'friends-grid', id: 'prof-friends-grid' })
    )),
    el('div', { className: 'card-box profile-right' }, new Array(
      el('div', { id: 'my-post-composer', className: 'post-composer' }, new Array(
        el('input', { type: 'text', id: 'prof-post-title', placeholder: 'Заголовок поста:' }),
        el('textarea', { id: 'prof-post-text', placeholder: 'Что нового произошло в игре?' }),
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-top:5px;' }, new Array(
          el('label', { className: 'pill-btn', style: 'padding:4px 10px;font-size:11px;' }, new Array('📷 Фото', el('input', { type: 'file', accept: 'image/*', style: 'display:none;', onChange: handlePostPhoto }))),
          el('span', { id: 'prof-photo-status', style: 'font-size:10px;color:var(--sims-blue);' }),
          el('button', { className: 'pill-btn primary', text: 'ОПУБЛИКОВАТЬ', onClick: () => publishPost('prof') })
        ))
      )),
      el('div', { className: 'pill-btn', style: 'width:110px;margin:0 auto;cursor:default;', text: 'Посты' }),
      el('div', { id: 'profile-posts-list' })
    ))
  ));

  const simsPanel = el('div', { id: 'view-sims', className: 'view-panel' }, new Array(
    el('div', { className: 'card-box', style: 'flex:1;' }, new Array(
      el('div', { className: 'pill-btn', style: 'width:200px;margin:0 auto;cursor:default;', text: 'Все симы в Kivvi' }),
      el('div', { id: 'all-sims-list', className: 'friends-grid', style: 'grid-template-columns:repeat(4, 1fr);' })
    ))
  ));

  const friendsPanel = el('div', { id: 'view-friends', className: 'view-panel' }, new Array(
    el('div', { className: 'card-box', style: 'width:195px;flex-shrink:0;' }, new Array(
      el('div', { className: 'pill-btn', style: 'width:100%;cursor:default;', text: '👥 Связи' }),
      el('button', { className: 'pill-btn primary', id: 'ftab-friends', text: 'Мои друзья', onClick: () => setFriendsTab('friends') }),
      el('button', { className: 'pill-btn', id: 'ftab-followers', text: 'Подписчики', onClick: () => setFriendsTab('followers') }),
      el('button', { className: 'pill-btn', id: 'ftab-subs', text: 'Мои подписки', onClick: () => setFriendsTab('subs') }),
      el('button', { className: 'pill-btn', id: 'ftab-blocked', text: 'Чёрный список', onClick: () => setFriendsTab('blocked') })
    )),
    el('div', { className: 'card-box', style: 'flex:1;' }, new Array(
      el('div', { className: 'pill-btn', id: 'friends-center-title', style: 'width:170px;cursor:default;', text: 'Мои друзья' }),
      el('div', { id: 'friends-center-list' })
    )),
    el('div', { className: 'card-box', style: 'width:255px;flex-shrink:0;' }, new Array(
      el('div', { className: 'pill-btn primary', id: 'req-in-title', style: 'width:100%;cursor:default;', text: '📩 Входящие заявки (0)' }),
      el('div', { id: 'friends-in-requests' }),
      el('div', { className: 'pill-btn', id: 'req-out-title', style: 'width:100%;cursor:default;margin-top:6px;', text: '⏳ Отправленные (0)' }),
      el('div', { id: 'friends-out-requests' })
    ))
  ));

  const chatInput = el('input', { type: 'text', id: 'chat-input', placeholder: 'Написать сообщение...' });
  chatInput.addEventListener('keypress', e => { if (e.key === 'Enter') sendChat(); });

  const chatPanel = el('div', { id: 'view-chat', className: 'view-panel' }, new Array(
    el('div', { className: 'card-box chat-contacts' }, new Array(
      el('div', { style: 'display:flex;flex-direction:column;gap:5px;' }, new Array(
        el('div', { className: 'pill-btn', style: 'width:100%;cursor:default;', text: '💬 Мои чаты' }),
        el('button', { className: 'pill-btn primary', style: 'width:100%;padding:5px 8px;font-size:11px;', text: '➕ Записать контакт', onClick: openNewChatModal })
      )),
      el('div', { id: 'chat-contact-list' })
    )),
    el('div', { className: 'card-box chat-window' }, new Array(
      el('div', { style: 'text-align:center;border-bottom:1px solid var(--sims-border);padding-bottom:5px;' }, new Array(
        el('b', { id: 'chat-target-name', style: 'font-size:13px;', text: 'Выберите чат' }), ' ',
        el('span', { id: 'chat-target-user', style: 'font-size:11px;color:var(--sims-blue);' }),
        el('div', { id: 'chat-lore-btn-wrap', style: 'margin-top:4px;display:none;' }, new Array(
          el('button', { className: 'pill-btn primary', style: 'padding:3px 10px;font-size:10px;', text: '📝 Лор и сюжет чата', onClick: openChatLoreModal })
        ))
      )),
      el('div', { className: 'chat-messages', id: 'chat-messages' }),
      el('div', { id: 'typing-indicator', style: 'font-size:11px;color:var(--sims-blue);text-align:center;height:15px;' }),
      el('div', { id: 'chat-sticker-drawer', style: 'display:none;background:var(--inner-bg);border:1px solid var(--sims-border);border-radius:10px;padding:6px;' }, new Array(
        el('div', { id: 'sticker-pack-tabs', style: 'display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px;' }),
        el('div', { id: 'sticker-grid', style: 'display:grid;grid-template-columns:repeat(6,1fr);gap:4px;text-align:center;font-size:20px;' })
      )),
      el('div', { className: 'post-composer', style: 'display:flex;gap:6px;align-items:center;' }, new Array(
        el('button', { className: 'pill-btn', style: 'padding:5px 8px;', text: '😊', onClick: toggleStickerDrawer }),
        chatInput,
        el('button', { className: 'pill-btn primary', text: 'ОТПРАВИТЬ', onClick: sendChat })
      ))
    ))
  ));

  const settingsPanel = el('div', { id: 'view-settings', className: 'view-panel' }, new Array(
    el('div', { className: 'card-box', style: 'flex:1;' }, new Array(
      el('div', { className: 'pill-btn', style: 'width:200px;margin:0 auto;cursor:default;', text: 'Настройки Kivvi Tablet' }),
      el('div', { style: 'background:var(--inner-bg);border:1px solid var(--sims-border);border-radius:12px;padding:10px;' }, new Array(
        el('div', { style: 'font-weight:bold;font-size:12px;margin-bottom:6px;', text: '👤 Активный сим и Блокнот паролей' }),
        el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, new Array(
          el('select', { id: 'mobile-sim-switcher', className: 'inp-field', style: 'flex:1;margin:0;', onChange: e => switchActiveSimById(e.target.value) }),
          el('button', { className: 'pill-btn', text: '🔑 Блокнот паролей', onClick: openPasswordBookModal })
        ))
      )),
      el('div', { style: 'background:var(--inner-bg);border:1px solid var(--sims-border);border-radius:12px;padding:10px;' }, new Array(
        el('div', { style: 'font-weight:bold;font-size:12px;margin-bottom:6px;', text: '🎨 Темы оформления 2007' }),
        el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, new Array(
          el('button', { className: 'pill-btn', text: '💎 Голубая 2007', onClick: () => applyTheme('default') }),
          el('button', { className: 'pill-btn', text: '💖 Розовая', onClick: () => applyTheme('pink') }),
          el('button', { className: 'pill-btn', text: '🔮 Неон 2007', onClick: () => applyTheme('neon') }),
          el('button', { className: 'pill-btn', text: '🐆 Леопард', onClick: () => applyTheme('leopard') }),
          el('button', { className: 'pill-btn', text: '🌑 Графит', onClick: () => applyTheme('dark') })
        ))
      )),
      el('div', { style: 'background:var(--inner-bg);border:1px solid var(--sims-border);border-radius:12px;padding:10px;' }, new Array(
        el('div', { style: 'font-weight:bold;font-size:12px;margin-bottom:6px;', text: '🧠 Настройка ИИ и Лор городка' }),
        el('select', { id: 'set-provider', className: 'inp-field' }, new Array(
          el('option', { value: 'deepseek', text: 'DeepSeek' }),
          el('option', { value: 'polza', text: 'Polza AI' }),
          el('option', { value: 'openai', text: 'OpenAI' })
        )),
        el('input', { type: 'password', id: 'set-api-key', className: 'inp-field', placeholder: 'API-ключ (sk-...)' }),
        el('textarea', { id: 'set-sim-prompt', className: 'inp-field', rows: '2', placeholder: 'Характер выбранного сима...' }),
        el('textarea', { id: 'set-world-lore', className: 'inp-field', rows: '2', placeholder: 'Общий лор городка / Сюжет...' }),
        el('button', { className: 'pill-btn primary', style: 'width:100%;', text: 'Сохранить настройки', onClick: saveAllSettings })
      )),
      el('div', { style: 'background:var(--inner-bg);border:1px solid var(--sims-border);border-radius:12px;padding:10px;text-align:center;' }, new Array(
        el('div', { id: 'cloud-user-status', style: 'font-size:12px;margin-bottom:8px;', text: 'Облако подключено' }),
        el('div', { style: 'display:flex;gap:8px;justify-content:center;flex-wrap:wrap;' }, new Array(
          el('button', { className: 'pill-btn', text: '🔄 Синхронизировать с ПК', onClick: () => forceCloudSync(false) }),
          el('button', { className: 'pill-btn', style: 'color:#dc2626;', text: 'Выйти из облака', onClick: logoutCloud })
        ))
      ))
    ))
  ));

  const bottomBar = el('div', { className: 'bottom-bar' }, new Array(
    el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, new Array(
      el('button', { className: 'pill-btn', style: 'padding:4px 12px;', text: 'Лента', onClick: () => switchView('feed') }),
      el('button', { className: 'pill-btn', style: 'padding:4px 12px;', text: 'Симы', onClick: () => switchView('sims') }),
      el('button', { className: 'pill-btn', style: 'padding:4px 12px;', text: 'Профиль', onClick: openMyProfile }),
      el('button', { className: 'pill-btn', style: 'padding:4px 12px;', text: 'Чаты', onClick: () => switchView('chat') }),
      el('button', { className: 'pill-btn', style: 'padding:4px 12px;', text: 'Связи', onClick: () => { setFriendsTab('friends'); switchView('friends'); } })
    )),
    el('span', { style: 'font-size:11px;color:#FFFFFF;font-weight:bold;', text: '© Kivvi Sims 4' })
  ));

  const workspace = el('div', { id: 'main-workspace' }, new Array(
    el('div', { className: 'workspace-body' }, new Array(sidebar, feedPanel, profilePanel, simsPanel, friendsPanel, chatPanel, settingsPanel)),
    bottomBar
  ));

  root.appendChild(toast);
  root.appendChild(el('div', { className: 'app-shell' }, new Array(topBar, loginScreen, workspace)));
  root.appendChild(makeModal('modal-likes', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: '❤️ Кому понравилась запись' }),
    el('div', { id: 'modal-likes-list', style: 'max-height:260px;overflow-y:auto;' }),
    el('button', { className: 'pill-btn', style: 'width:100%;margin-top:10px;', text: 'Закрыть', onClick: closeModals })
  )));
  root.appendChild(makeModal('modal-passwords', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: '🔑 Блокнот паролей' }),
    el('input', { type: 'text', id: 'pwd-search-input', className: 'inp-field', placeholder: 'Поиск по имени или @нику...', onInput: filterPasswordBook }),
    el('div', { id: 'modal-pwd-items', style: 'max-height:260px;overflow-y:auto;' }),
    el('button', { className: 'pill-btn', style: 'width:100%;margin-top:10px;', text: 'Закрыть', onClick: closeModals })
  )));
  root.appendChild(makeModal('modal-edit-prof', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: 'Редактировать профиль' }),
    el('input', { type: 'text', id: 'edit-first-name', className: 'inp-field', placeholder: 'Имя' }),
    el('input', { type: 'text', id: 'edit-last-name', className: 'inp-field', placeholder: 'Фамилия' }),
    el('input', { type: 'text', id: 'edit-username', className: 'inp-field', placeholder: '@nickname' }),
    el('input', { type: 'text', id: 'edit-quote', className: 'inp-field', placeholder: 'Цитата' }),
    el('input', { type: 'text', id: 'edit-city', className: 'inp-field', placeholder: 'Город' }),
    el('input', { type: 'text', id: 'edit-rel', className: 'inp-field', placeholder: 'Отношения' }),
    el('textarea', { id: 'edit-bio', className: 'inp-field', rows: '2', placeholder: 'О себе' }),
    el('div', { style: 'display:flex;gap:8px;' }, new Array(
      el('button', { className: 'pill-btn', style: 'flex:1;', text: 'Отмена', onClick: closeModals }),
      el('button', { className: 'pill-btn primary', style: 'flex:1;', text: 'Сохранить', onClick: saveProfileEdit })
    ))
  )));
  root.appendChild(makeModal('modal-new-chat', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: 'Написать симу' }),
    el('div', { id: 'new-chat-contacts-list', style: 'max-height:260px;overflow-y:auto;' }),
    el('button', { className: 'pill-btn', style: 'width:100%;margin-top:10px;', text: 'Закрыть', onClick: closeModals })
  )));
  root.appendChild(makeModal('modal-chat-lore', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:6px;', text: '📝 Лор и сюжет чата' }),
    el('textarea', { id: 'chat-lore-input', className: 'inp-field', rows: '4', placeholder: 'Контекст отношений для ИИ в этой переписке...' }),
    el('div', { style: 'display:flex;gap:8px;' }, new Array(
      el('button', { className: 'pill-btn', style: 'flex:1;', text: 'Отмена', onClick: closeModals }),
      el('button', { className: 'pill-btn primary', style: 'flex:1;', text: 'Сохранить', onClick: saveChatLore })
    ))
  )));
  root.appendChild(makeModal('modal-shop', new Array(
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;' }, new Array(
      el('h3', { text: '🛍️ Магазин стикеров' }),
      el('span', { id: 'shop-balance', style: 'font-weight:bold;color:#16a34a;', text: '1000 §' })
    )),
    el('div', { id: 'shop-packs-list', style: 'max-height:240px;overflow-y:auto;' }),
    el('div', { style: 'display:flex;gap:8px;margin-top:10px;' }, new Array(
      el('button', { className: 'pill-btn', style: 'flex:1;', text: '💰 +500 §', onClick: () => addSimoleons(500) }),
      el('button', { className: 'pill-btn primary', style: 'flex:1;', text: 'Готово', onClick: closeModals })
    ))
  )));
  root.appendChild(makeModal('modal-search', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: '🔍 Поиск по Kivvi' }),
    el('input', { type: 'text', id: 'global-search-input', className: 'inp-field', placeholder: 'Имя сима, @ник...', onInput: runGlobalSearch }),
    el('div', { id: 'global-search-results', style: 'max-height:260px;overflow-y:auto;' }),
    el('button', { className: 'pill-btn', style: 'width:100%;margin-top:10px;', text: 'Закрыть', onClick: closeModals })
  )));
}
