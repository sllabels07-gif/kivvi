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
    el('div', { className: 'brand-box', onClick: () => switchView('feed') }, new Array(logoTop, el('span', { className: 'brand-mobile-tag', text: 'mobile' }))),
    el('div', {}, new Array(
      el('div', { className: 'top-utils' }, new Array(
        el('div', { className: 'icon-circle', text: '🌗', onClick: cycleTheme }),
        el('div', { className: 'icon-circle', text: '🛍️', onClick: openStickerShop }),
        el('div', { className: 'icon-circle', text: '⚙️', onClick: () => switchView('settings') }),
        el('span', { style: 'cursor:pointer;', text: 'Help', onClick: () => switchView('settings') }), ' / ',
        el('span', { style: 'cursor:pointer;', text: 'Sign Out', onClick: logoutCloud })
      )),
      el('div', { className: 'search-box', onClick: () => openSearchModal('') }, new Array(
        el('input', { type: 'text', id: 'top-search-input', placeholder: 'Поиск...', readonly: 'true' }),
        el('span', { style: 'font-size:10px;color:var(--sims-blue);font-weight:bold;', text: 'Search' })
      ))
    ))
  ));

  const logoLogin = el('img', { src: 'img/logo=2.png', style: 'height:56px;margin-bottom:6px;', alt: 'Kivvi' });
  logoLogin.onerror = () => { logoLogin.style.display = 'none'; };

  const loginScreen = el('div', { id: 'screen-login' }, new Array(
    el('div', { className: 'login-card' }, new Array(
      logoLogin,
      el('div', { style: 'margin-bottom:14px;' }, new Array(el('span', { className: 'pill-btn primary', style: 'cursor:default;font-size:11px;padding:3px 12px;', text: '☁️ Облако Kivvi 24/7 • Mobile' }))),
      el('p', { style: 'font-size:12px;color:var(--text-muted);margin-bottom:12px;', text: 'Введи почту и пароль от облака с ПК, чтобы загрузить своих симов:' }),
      el('input', { type: 'text', id: 'cloud-email', className: 'inp-field', placeholder: 'Ваш Email (например, player@mail.ru)' }),
      el('input', { type: 'password', id: 'cloud-pass', className: 'inp-field', placeholder: 'Пароль от облака' }),
      el('button', { type: 'button', className: 'pill-btn primary', style: 'width:100%;padding:10px;font-size:13px;', text: '☁️ Загрузить моих симов из облака', onClick: loginCloud }),
      el('div', { id: 'login-status', style: 'font-size:11px;color:var(--text-muted);margin-top:8px;' }),
      el('div', { style: 'margin-top:14px;padding-top:10px;border-top:1px dashed var(--sims-border);' }, new Array(
        el('button', { type: 'button', className: 'pill-btn', text: '🔑 Блокнот паролей', onClick: openPasswordBookModal })
      ))
    ))
  ));

  const sidebar = el('aside', { className: 'left-sidebar' }, new Array(
    el('button', { className: 'pill-btn primary', text: 'Лента / Главная', onClick: () => switchView('feed') }),
    el('button', { className: 'pill-btn', text: 'Мой профиль', onClick: openMyProfile }),
    el('button', { className: 'pill-btn', text: 'Мои друзья', onClick: () => { setFriendsTab('friends'); switchView('friends'); } }),
    el('button', { className: 'pill-btn', text: 'Мои чаты', onClick: () => switchView('chat') }),
    el('button', { className: 'pill-btn', text: 'Мои подписчики', onClick: () => { setFriendsTab('followers'); switchView('friends'); } }),
    el('button', { className: 'pill-btn', text: 'Заблокированные', onClick: () => { setFriendsTab('blocked'); switchView('friends'); } })
  ));

  const feedPanel = el('div', { id: 'view-feed', className: 'view-panel active' }, new Array(
    el('div', { className: 'card-box', style: 'flex:1;' }, new Array(
      el('div', { className: 'post-composer' }, new Array(
        el('input', { type: 'text', id: 'feed-post-title', placeholder: 'Заголовок поста:' }),
        el('textarea', { id: 'feed-post-text', placeholder: 'Что нового произошло в городе?' }),
        el('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-top:6px;' }, new Array(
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
        el('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:6px;' }, new Array(
          el('div', { className: 'photo-placeholder', id: 'prof-photo-box', text: 'Фото' }),
          el('div', { id: 'other-actions-row', style: 'display:none;flex-direction:column;gap:4px;width:100%;' }, new Array(
            el('button', { className: 'pill-btn primary', style: 'padding:4px 8px;font-size:10px;', text: '💬 Написать', onClick: startChatWithViewed }),
            el('button', { className: 'pill-btn', style: 'padding:4px 8px;font-size:10px;', text: '👥 Дружба', onClick: () => toggleRelation('friend') }),
            el('button', { className: 'pill-btn', style: 'padding:4px 8px;font-size:10px;', text: '⭐ Подписка', onClick: () => toggleRelation('subscribe') })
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
