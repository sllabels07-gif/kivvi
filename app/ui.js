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
    el('div', { style: 'font-size:11px;font-weight:bold;color:var(--sims-dark-blue);margin-bottom:3px;', text: '🔔 Kivvi Mobile' }),
    el('div', { id: 'push-text', style: 'font-weight:bold;' })
  ));

  const logoTop = el('img', { src: 'img/logo=2.png', className: 'logo-img', alt: 'Kivvi' });
  logoTop.onerror = () => { logoTop.style.display = 'none'; };

  const topBar = el('div', { className: 'top-bar' }, new Array(
    el('div', { className: 'brand-box', onClick: () => switchView('feed') }, new Array(
      logoTop,
      el('span', { className: 'brand-mobile-tag', text: 'mobile' })
    )),
    el('div', { className: 'top-utils' }, new Array(
      <button onclick="kivviCloudUpload(this)" title="Отправить в облако" style="height:24px; padding:0 8px; border-radius:12px; border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.14); color:#fff; font-size:10px; font-weight:bold; white-space:nowrap; cursor:pointer; display:inline-flex; align-items:center; gap:3px; margin-right:4px;">☁️ Отпр.</button>
      <button onclick="kivviCloudDownload(this)" title="Загрузить из облака" style="height:24px; padding:0 8px; border-radius:12px; border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.14); color:#fff; font-size:10px; font-weight:bold; white-space:nowrap; cursor:pointer; display:inline-flex; align-items:center; gap:3px; margin-right:6px;">📥 Загр.</button>
      el('div', { className: 'icon-circle', id: 'btn-layout-mode', title: 'Телефон / Планшет', text: '💻', onClick: toggleLayoutMode }),
      el('div', { className: 'icon-circle', title: 'Поиск', text: '🔍', onClick: () => openSearchModal('') }),
      el('div', { className: 'icon-circle', title: 'Обновить облако', text: '🔄', onClick: () => forceCloudSync(false) }),
      el('div', { className: 'icon-circle', title: 'Сменить тему', text: '🌗', onClick: cycleTheme }),
      el('div', { className: 'icon-circle', title: 'Магазин', text: '🛍️', onClick: openStickerShop })
    ))
  ));
  const logoLogin = el('img', { src: 'img/logo=2.png', style: 'height:58px;margin-bottom:8px;', alt: 'Kivvi' });
  logoLogin.onerror = () => { logoLogin.style.display = 'none'; };

  const loginScreen = el('div', { id: 'screen-login' }, new Array(
    el('div', { className: 'login-card' }, new Array(
      logoLogin,
      el('div', { style: 'margin-bottom:14px;' }, new Array(el('span', { className: 'pill-btn primary', style: 'cursor:default;font-size:12px;padding:5px 14px;', text: '☁️ Облако Kivvi 24/7' }))),
      el('p', { style: 'font-size:14px;color:var(--text-muted);margin-bottom:14px;', text: 'Введи ту же почту и пароль от облака, что и на ПК:' }),
      el('input', { type: 'text', id: 'cloud-email', className: 'inp-field', placeholder: 'Ваш Email' }),
      el('input', { type: 'password', id: 'cloud-pass', className: 'inp-field', placeholder: 'Пароль от облака' }),
      el('button', { type: 'button', className: 'pill-btn primary', style: 'width:100%;padding:13px;font-size:15px;', text: '☁️ Войти в облако', onClick: loginCloud }),
      el('div', { id: 'login-status', style: 'font-size:13px;color:var(--text-muted);margin-top:10px;' }),
      el('div', { style: 'margin-top:14px;padding-top:12px;border-top:1px dashed var(--sims-border);' }, new Array(
        el('button', { type: 'button', className: 'pill-btn', style: 'width:100%;', text: '🔑 Блокнот паролей', onClick: openPasswordBookModal })
      ))
    ))
  ));

  const feedPanel = el('div', { id: 'view-feed', className: 'view-panel active' }, new Array(
    el('div', { style: 'display:flex;justify-content:space-between;align-items:center;background:var(--card-bg);border:1.5px solid var(--sims-border);border-radius:14px;padding:10px 12px;' }, new Array(
      el('span', { style: 'font-size:14px;font-weight:bold;color:var(--sims-dark-blue);', text: '📰 Город онлайн' }),
      el('button', { className: 'pill-btn primary', style: 'padding:7px 12px;font-size:13px;', text: '✨ Новая сплетня', onClick: generateCityNewsPost })
    )),
    el('div', { id: 'feed-suggestions-wrap', className: 'card-box' }, new Array(
      el('div', { style: 'font-size:14px;font-weight:bold;color:var(--sims-dark-blue);', text: '👥 Возможные друзья' }),
      el('div', { id: 'feed-suggestions-list', style: 'display:flex;gap:10px;overflow-x:auto;padding-bottom:4px;' })
    )),
    el('div', { className: 'post-composer' }, new Array(
      el('input', { type: 'text', id: 'feed-post-title', placeholder: 'Заголовок записи...' }),
      el('textarea', { id: 'feed-post-text', placeholder: 'Что нового произошло?' }),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;' }, new Array(
        el('label', { className: 'pill-btn', style: 'padding:8px 12px;font-size:13px;' }, new Array('📷 Фото', el('input', { type: 'file', accept: 'image/*', style: 'display:none;', onChange: handlePostPhoto }))),
        el('span', { id: 'feed-photo-status', style: 'font-size:12px;color:var(--sims-blue);' }),
        el('button', { className: 'pill-btn primary', style: 'padding:8px 16px;', text: 'Опубликовать', onClick: () => publishPost('feed') })
      ))
    )),
    el('div', { style: 'display:grid;grid-template-columns:repeat(3, 1fr);gap:6px;' }, new Array(
      el('button', { className: 'pill-btn active', id: 'flt-all', text: 'Все', onClick: e => setFeedFilter('all', e.target) }),
      el('button', { className: 'pill-btn', id: 'flt-friends', text: 'Друзья', onClick: e => setFeedFilter('friends', e.target) }),
      el('button', { className: 'pill-btn', id: 'flt-subs', text: 'Подписки', onClick: e => setFeedFilter('subs', e.target) })
    )),
    el('div', { id: 'feed-posts-list', style: 'display:flex;flex-direction:column;gap:10px;' })
  ));
    const profilePanel = el('div', { id: 'view-profile', className: 'view-panel' }, new Array(
    el('div', { className: 'card-box' }, new Array(
      el('div', { className: 'profile-top' }, new Array(
        el('div', { className: 'photo-placeholder', id: 'prof-photo-box', text: 'Фото' }),
        el('div', { style: 'flex:1;min-width:0;' }, new Array(
          el('div', { id: 'prof-acc-name', style: 'font-size:18px;font-weight:800;', text: 'Сим' }),
          el('div', { id: 'prof-username', style: 'font-size:14px;color:var(--sims-blue);font-weight:700;margin-bottom:4px;', text: '@user' }),
          el('div', { id: 'prof-quote', style: 'font-size:13px;color:var(--text-muted);font-style:italic;', text: 'Цитата...' })
        ))
      )),
      el('button', { id: 'btn-edit-prof', className: 'pill-btn', style: 'width:100%;', text: '✏️ Редактировать профиль', onClick: openEditProfileModal }),
      el('div', { id: 'other-actions-row', style: 'display:none;grid-template-columns:1fr 1fr;gap:8px;' }, new Array(
        el('button', { className: 'pill-btn primary', text: '💬 Написать', onClick: startChatWithViewed }),
        el('button', { className: 'pill-btn', text: '✏️ Записать контакт', onClick: openRenameContactModal }),
        el('button', { id: 'btn-prof-friend', className: 'pill-btn', text: '➕ В друзья', onClick: () => toggleRelation('friend') }),
        el('button', { id: 'btn-prof-sub', className: 'pill-btn', text: '⭐ Подписка', onClick: () => toggleRelation('subscribe') }),
        el('button', { id: 'btn-prof-block', className: 'pill-btn', style: 'grid-column:span 2;color:#E53E3E;', text: '🚫 В чёрный список', onClick: () => toggleRelation('block') })
      )),
      el('div', { className: 'info-row' }, new Array(el('span', { text: 'Возраст:' }), el('span', { id: 'prof-age', text: '-' }))),
      el('div', { className: 'info-row' }, new Array(el('span', { text: 'Город:' }), el('span', { id: 'prof-city', text: '-' }))),
      el('div', { className: 'info-row' }, new Array(el('span', { text: 'Отношения:' }), el('span', { id: 'prof-rel', text: '-' }))),
      el('div', { className: 'info-row', style: 'flex-direction:column;gap:4px;' }, new Array(el('span', { style: 'font-weight:700;', text: 'О себе:' }), el('span', { id: 'prof-bio', style: 'color:var(--text-main);font-weight:400;', text: '...' }))),
      el('div', { style: 'font-size:14px;font-weight:800;margin-top:4px;', text: '👥 Друзья' }),
      el('div', { className: 'friends-grid', id: 'prof-friends-grid' })
    )),
    el('div', { id: 'my-post-composer', className: 'post-composer' }, new Array(
      el('input', { type: 'text', id: 'prof-post-title', placeholder: 'Заголовок записи на стене...' }),
      el('textarea', { id: 'prof-post-text', placeholder: 'Что нового произошло?' }),
      el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-top:8px;' }, new Array(
        el('label', { className: 'pill-btn', style: 'padding:8px 12px;font-size:13px;' }, new Array('📷 Фото', el('input', { type: 'file', accept: 'image/*', style: 'display:none;', onChange: handlePostPhoto }))),
        el('span', { id: 'prof-photo-status', style: 'font-size:12px;color:var(--sims-blue);' }),
        el('button', { className: 'pill-btn primary', style: 'padding:8px 16px;', text: 'Опубликовать', onClick: () => publishPost('prof') })
      ))
    )),
    el('div', { id: 'profile-posts-list', style: 'display:flex;flex-direction:column;gap:10px;' })
  ));

  const friendsPanel = el('div', { id: 'view-friends', className: 'view-panel' }, new Array(
    el('div', { style: 'display:grid;grid-template-columns:repeat(2, 1fr);gap:6px;' }, new Array(
      el('button', { className: 'pill-btn primary', id: 'ftab-friends', text: '👥 Мои друзья', onClick: () => setFriendsTab('friends') }),
      el('button', { className: 'pill-btn', id: 'ftab-requests', text: '📩 Заявки', onClick: () => setFriendsTab('requests') }),
      el('button', { className: 'pill-btn', id: 'ftab-sims', text: '🌐 Все симы', onClick: () => setFriendsTab('sims') }),
      el('button', { className: 'pill-btn', id: 'ftab-subs', text: '⭐ Подписки / ЧС', onClick: () => setFriendsTab('subs') })
    )),
    el('div', { id: 'friends-center-list', style: 'display:flex;flex-direction:column;gap:8px;' })
  ));

  const chatInput = el('input', { type: 'text', id: 'chat-input', placeholder: 'Написать сообщение...' });
  chatInput.addEventListener('keypress', e => { if (e.key === 'Enter') sendChat(); });

  const chatPanel = el('div', { id: 'view-chat', className: 'view-panel' }, new Array(
    el('div', { id: 'chat-list-screen', style: 'display:flex;flex-direction:column;gap:8px;' }, new Array(
      el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:6px;' }, new Array(
        el('button', { className: 'pill-btn primary', style: 'padding:10px 8px;font-size:13px;', text: '✉️ Личный чат', onClick: openNewChatModal }),
        el('button', { className: 'pill-btn', style: 'padding:10px 8px;font-size:13px;', text: '👥 Создать беседу', onClick: openNewGroupModal })
      )),
      el('div', { id: 'chat-contact-list', style: 'display:flex;flex-direction:column;gap:8px;' })
    )),
    el('div', { id: 'chat-room-screen', className: 'card-box', style: 'display:none;' }, new Array(
      el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1.5px solid var(--sims-border);padding-bottom:8px;' }, new Array(
        el('button', { className: 'pill-btn', style: 'padding:6px 10px;font-size:13px;', text: '← Назад', onClick: closeChatRoom }),
        el('div', { style: 'text-align:center;flex:1;min-width:0;' }, new Array(
          el('div', { id: 'chat-target-name', style: 'font-size:16px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;', text: 'Чат' }),
          el('div', { id: 'chat-target-user', style: 'font-size:12px;color:var(--sims-blue);' })
        )),
        el('button', { className: 'pill-btn', style: 'padding:6px 10px;font-size:13px;', title: 'Записать контакт', text: '✏️', onClick: openRenameContactModal })
      )),
      el('div', { style: 'display:grid;grid-template-columns:repeat(2, 1fr);gap:5px;' }, new Array(
        el('button', { className: 'pill-btn', style: 'padding:5px 8px;font-size:11.5px;', text: '📝 Лор переписки', onClick: openChatLoreModal }),
        el('button', { className: 'pill-btn', style: 'padding:5px 8px;font-size:11.5px;', text: 'ℹ️ Инфо / Участники', onClick: openChatInfoModal }),
        el('button', { className: 'pill-btn', style: 'padding:5px 8px;font-size:11.5px;', text: '🧹 Очистить историю', onClick: clearChatHistory }),
        el('button', { className: 'pill-btn', style: 'padding:5px 8px;font-size:11.5px;color:#dc2626;', text: '🗑️ Удалить чат', onClick: deleteCurrentChat })
      )),
      el('div', { className: 'chat-messages', id: 'chat-messages' }),
      el('div', { id: 'typing-indicator', style: 'font-size:13px;color:var(--sims-blue);text-align:center;min-height:18px;font-weight:700;' }),
      el('div', { id: 'chat-sticker-drawer', style: 'display:none;background:var(--inner-bg);border:1.5px solid var(--sims-border);border-radius:12px;padding:8px;' }, new Array(
        el('div', { id: 'sticker-pack-tabs', style: 'display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;' }),
        el('div', { id: 'sticker-grid', style: 'display:grid;grid-template-columns:repeat(6,1fr);gap:6px;text-align:center;font-size:24px;' })
      )),
      el('div', { className: 'post-composer', style: 'display:flex;gap:8px;align-items:center;' }, new Array(
        el('button', { className: 'pill-btn', style: 'padding:8px 10px;font-size:18px;', text: '😊', onClick: toggleStickerDrawer }),
        chatInput,
        el('button', { className: 'pill-btn primary', style: 'padding:10px 14px;', text: '➤', onClick: sendChat })
      ))
    ))
  ));

  const settingsPanel = el('div', { id: 'view-settings', className: 'view-panel' }, new Array(
    el('div', { className: 'card-box' }, new Array(
      el('div', { style: 'font-size:16px;font-weight:800;', text: '👤 Активный сим и пароли' }),
      el('select', { id: 'mobile-sim-switcher', className: 'inp-field', onChange: e => switchActiveSimById(e.target.value) }),
      el('button', { className: 'pill-btn', style: 'width:100%;', text: '🔑 Блокнот паролей', onClick: openPasswordBookModal })
    )),
    el('div', { className: 'card-box' }, new Array(
      el('div', { style: 'font-size:16px;font-weight:800;', text: '🧠 Настройка ИИ и Лор городка' }),
      el('select', { id: 'set-provider', className: 'inp-field' }, new Array(
        el('option', { value: 'deepseek', text: 'DeepSeek' }),
        el('option', { value: 'polza', text: 'Polza AI' }),
        el('option', { value: 'openai', text: 'OpenAI' })
      )),
      el('input', { type: 'password', id: 'set-api-key', className: 'inp-field', placeholder: 'API-ключ (sk-...)' }),
      el('textarea', { id: 'set-sim-prompt', className: 'inp-field', rows: '2', placeholder: 'Характер выбранного сима...' }),
      el('textarea', { id: 'set-world-lore', className: 'inp-field', rows: '2', placeholder: 'Общий лор городка / Сюжет...' }),
      el('button', { className: 'pill-btn primary', style: 'width:100%;', text: '💾 Сохранить настройки', onClick: saveAllSettings })
    )),
    el('div', { className: 'card-box' }, new Array(
      el('div', { style: 'font-size:16px;font-weight:800;', text: '🎨 Оформление и Облако' }),
      el('div', { style: 'display:flex;gap:6px;flex-wrap:wrap;' }, new Array(
        el('button', { className: 'pill-btn', text: '💎 Голубая', onClick: () => applyTheme('default') }),
        el('button', { className: 'pill-btn', text: '💖 Розовая', onClick: () => applyTheme('pink') }),
        el('button', { className: 'pill-btn', text: '🔮 Неон', onClick: () => applyTheme('neon') }),
        el('button', { className: 'pill-btn', text: '🐆 Леопард', onClick: () => applyTheme('leopard') }),
        el('button', { className: 'pill-btn', text: '🌑 Графит', onClick: () => applyTheme('dark') })
      )),
      el('div', { id: 'cloud-user-status', style: 'font-size:13px;color:var(--text-muted);margin-top:4px;', text: 'Облако подключено' }),
      el('button', { className: 'pill-btn', style: 'width:100%;', text: '🔄 Принудительно обновить с ПК', onClick: () => forceCloudSync(false) }),
      el('button', { className: 'pill-btn', style: 'width:100%;color:#dc2626;', text: 'Выйти из облака', onClick: logoutCloud })
    ))
  ));

  const bottomNav = el('nav', { className: 'bottom-nav' }, new Array(
    el('button', { className: 'nav-tab active', id: 'nav-feed', onClick: () => switchView('feed') }, new Array(el('span', { text: '🏠' }), el('span', { text: 'Лента' }))),
    el('button', { className: 'nav-tab', id: 'nav-friends', onClick: () => switchView('friends') }, new Array(el('span', { text: '👥' }), el('span', { id: 'nav-friends-lbl', text: 'Друзья' }))),
    el('button', { className: 'nav-tab', id: 'nav-chat', onClick: () => switchView('chat') }, new Array(el('span', { text: '💬' }), el('span', { text: 'Чаты' }))),
    el('button', { className: 'nav-tab', id: 'nav-profile', onClick: openMyProfile }, new Array(el('span', { text: '👤' }), el('span', { text: 'Профиль' }))),
    el('button', { className: 'nav-tab', id: 'nav-settings', onClick: () => switchView('settings') }, new Array(el('span', { text: '⚙️' }), el('span', { text: 'Ещё' })))
  ));

  const workspace = el('div', { id: 'main-workspace' }, new Array(feedPanel, profilePanel, friendsPanel, chatPanel, settingsPanel, bottomNav));

  root.appendChild(toast);
  root.appendChild(el('div', { className: 'app-shell' }, new Array(topBar, loginScreen, workspace)));
  root.appendChild(makeModal('modal-rename', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: '✏️ Записать контакт' }),
    el('p', { style: 'font-size:13px;color:var(--text-muted);margin-bottom:10px;text-align:center;', text: 'Как этот сим будет записан лично для тебя (например: Сестра, Парень, Босс)? Оставь пустым, чтобы вернуть обычное имя:' }),
    el('input', { type: 'text', id: 'rename-contact-input', className: 'inp-field', placeholder: 'Имя в твоей записной книжке...' }),
    el('div', { style: 'display:flex;gap:8px;' }, new Array(
      el('button', { className: 'pill-btn', style: 'flex:1;', text: 'Отмена', onClick: closeModals }),
      el('button', { className: 'pill-btn primary', style: 'flex:1;', text: 'Сохранить', onClick: saveContactAlias })
    ))
  )));
  root.appendChild(makeModal('modal-likes', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: '❤️ Кому понравилось' }),
    el('div', { id: 'modal-likes-list', style: 'display:flex;flex-direction:column;gap:6px;' }),
    el('button', { className: 'pill-btn', style: 'width:100%;margin-top:10px;', text: 'Закрыть', onClick: closeModals })
  )));
  root.appendChild(makeModal('modal-passwords', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: '🔑 Блокнот паролей' }),
    el('input', { type: 'text', id: 'pwd-search-input', className: 'inp-field', placeholder: 'Поиск по имени или @нику...', onInput: filterPasswordBook }),
    el('div', { id: 'modal-pwd-items', style: 'display:flex;flex-direction:column;gap:6px;' }),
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
    el('div', { id: 'new-chat-contacts-list', style: 'display:flex;flex-direction:column;gap:6px;' }),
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
    el('div', { id: 'shop-packs-list', style: 'display:flex;flex-direction:column;gap:6px;' }),
    el('div', { style: 'display:flex;gap:8px;margin-top:10px;' }, new Array(
      el('button', { className: 'pill-btn', style: 'flex:1;', text: '💰 +500 §', onClick: () => addSimoleons(500) }),
      el('button', { className: 'pill-btn primary', style: 'flex:1;', text: 'Готово', onClick: closeModals })
    ))
  )));
  root.appendChild(makeModal('modal-search', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: '🔍 Поиск по Kivvi' }),
    el('input', { type: 'text', id: 'global-search-input', className: 'inp-field', placeholder: 'Имя сима, @ник...', onInput: runGlobalSearch }),
    el('div', { id: 'global-search-results', style: 'display:flex;flex-direction:column;gap:6px;' }),
    el('button', { className: 'pill-btn', style: 'width:100%;margin-top:10px;', text: 'Закрыть', onClick: closeModals })
  )));
  root.appendChild(makeModal('modal-new-group', new Array(
    el('h3', { style: 'text-align:center;margin-bottom:8px;', text: '👥 Создать групповую беседу' }),
    el('input', { type: 'text', id: 'new-group-title', className: 'inp-field', placeholder: 'Название беседы (например: Тусовка в Сан-Мишуно)' }),
    el('div', { style: 'font-size:12px;color:var(--text-muted);margin-bottom:6px;', text: 'Выбери участников беседы:' }),
    el('div', { id: 'new-group-members', style: 'display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;margin-bottom:10px;' }),
    el('div', { style: 'display:flex;gap:8px;' }, new Array(
      el('button', { className: 'pill-btn', style: 'flex:1;', text: 'Отмена', onClick: closeModals }),
      el('button', { className: 'pill-btn primary', style: 'flex:1;', text: 'Создать', onClick: createGroupChat })
    ))
  )));  
  root.appendChild(makeModal('modal-chat-info', new Array(
    el('h3', { id: 'chat-info-title', style: 'text-align:center;margin-bottom:8px;', text: 'ℹ️ Информация о чате' }),
    el('div', { id: 'chat-info-body', style: 'display:flex;flex-direction:column;gap:8px;max-height:280px;overflow-y:auto;' }),
    el('button', { className: 'pill-btn', style: 'width:100%;margin-top:10px;', text: 'Закрыть', onClick: closeModals })
  )));  
}    
