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

function buildMobileUI() {
  const root = document.getElementById('kivvi-root');
  if (!root) return;
  root.innerHTML = [
    '<div id="push-toast" class="push-toast"><div style="font-size:10px;font-weight:bold;color:var(--sims-dark-blue);margin-bottom:4px;">🔔 Уведомление Kivvi</div><div id="push-text" style="font-size:13px;font-weight:bold;"></div></div>',
    '<div class="app-shell">',
      '<div class="top-bar">',
        '<div class="brand-box" onclick="switchView(\'feed\')"><img src="img/logo=2.png" class="logo-img" alt="Kivvi" onerror="this.style.display=\'none\'"><span class="brand-mobile-tag">mobile</span></div>',
        '<div>',
          '<div class="top-utils">',
            '<div class="icon-circle" title="Тема" onclick="cycleTheme()">🌗</div>',
            '<div class="icon-circle" title="Магазин" onclick="openStickerShop()">🛍️</div>',
            '<div class="icon-circle" title="Настройки" onclick="switchView(\'settings\')">⚙️</div>',
            '<span style="cursor:pointer;" onclick="switchView(\'settings\')">Help</span> / <span style="cursor:pointer;" onclick="logoutCloud()">Sign Out</span>',
          '</div>',
          '<div class="search-box" onclick="openSearchModal()"><input type="text" id="top-search-input" placeholder="Поиск..." readonly><span style="font-size:10px;color:var(--sims-blue);font-weight:bold;">Search</span></div>',
        '</div>',
      '</div>',

      '<div id="screen-login">',
        '<div class="login-card">',
          '<img src="img/logo=2.png" style="height:56px;margin-bottom:6px;" alt="Kivvi" onerror="this.style.display=\'none\'">',
          '<div style="margin-bottom:14px;"><span class="pill-btn primary" style="cursor:default;font-size:11px;padding:3px 12px;">☁️ Облако Kivvi 24/7 • Mobile</span></div>',
          '<p style="font-size:12px;color:var(--text-muted);margin-bottom:12px;">Введи почту и пароль от облака с ПК, чтобы загрузить своих симов:</p>',
          '<input type="text" id="cloud-email" class="inp-field" placeholder="Ваш Email (например, player@mail.ru)">',
          '<input type="password" id="cloud-pass" class="inp-field" placeholder="Пароль от облака">',
          '<button type="button" class="pill-btn primary" style="width:100%;padding:10px;font-size:13px;" onclick="loginCloud()">☁️ Загрузить моих симов из облака</button>',
          '<div id="login-status" style="font-size:11px;color:var(--text-muted);margin-top:8px;"></div>',
          '<div style="margin-top:14px;padding-top:10px;border-top:1px dashed var(--sims-border);"><button type="button" class="pill-btn" onclick="openPasswordBookModal()">🔑 Блокнот паролей</button></div>',
        '</div>',
      '</div>',

      '<div id="main-workspace">',
        '<div class="workspace-body">',
          '<aside class="left-sidebar">',
            '<button class="pill-btn primary" onclick="switchView(\'feed\')">Лента / Главная</button>',
            '<button class="pill-btn" onclick="openMyProfile()">Мой профиль</button>',
            '<button class="pill-btn" onclick="setFriendsTab(\'friends\');switchView(\'friends\')">Мои друзья</button>',
            '<button class="pill-btn" onclick="switchView(\'chat\')">Мои чаты</button>',
            '<button class="pill-btn" onclick="setFriendsTab(\'followers\');switchView(\'friends\')">Мои подписчики</button>',
            '<button class="pill-btn" onclick="setFriendsTab(\'blocked\');switchView(\'friends\')">Заблокированные</button>',
          '</aside>',

          '<div id="view-feed" class="view-panel active">',
            '<div class="card-box" style="flex:1;">',
              '<div class="post-composer">',
                '<input type="text" id="feed-post-title" placeholder="Заголовок поста:">',
                '<textarea id="feed-post-text" placeholder="Что нового произошло в городе?"></textarea>',
                '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">',
                  '<label class="pill-btn" style="padding:4px 10px;font-size:11px;">📷 Фото<input type="file" accept="image/*" style="display:none;" onchange="handlePostPhoto(event)"></label>',
                  '<span id="feed-photo-status" style="font-size:10px;color:var(--sims-blue);"></span>',
                  '<button class="pill-btn primary" onclick="publishPost(\'feed\')">ОПУБЛИКОВАТЬ</button>',
                '</div>',
              '</div>',
              '<div style="display:flex;justify-content:center;gap:6px;">',
                '<button class="pill-btn active" id="flt-all" onclick="setFeedFilter(\'all\',this)">Все</button>',
                '<button class="pill-btn" id="flt-friends" onclick="setFeedFilter(\'friends\',this)">Друзья</button>',
                '<button class="pill-btn" id="flt-subs" onclick="setFeedFilter(\'subs\',this)">Подписки</button>',
              '</div>',
              '<div id="feed-posts-list"></div>',
            '</div>',
          '</div>',

          '<div id="view-profile" class="view-panel">',
            '<div class="card-box profile-left">',
              '<div class="profile-header-box">',
                '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">',
                  '<div><b id="prof-acc-name" style="font-size:14px;">Сим</b> <span id="prof-username" style="color:var(--sims-blue);font-size:12px;">@user</span></div>',
                  '<button id="btn-edit-prof" class="pill-btn" style="padding:3px 9px;font-size:10px;" onclick="openEditProfileModal()">Редактировать</button>',
                '</div>',
                '<div id="prof-quote" style="font-size:11px;color:var(--text-muted);font-style:italic;margin-top:4px;">Цитата...</div>',
              '</div>',
              '<div class="profile-mid">',
                '<div style="display:flex;flex-direction:column;align-items:center;gap:6px;">',
                  '<div class="photo-placeholder" id="prof-photo-box">Фото</div>',
                  '<div id="other-actions-row" style="display:none;flex-direction:column;gap:4px;width:100%;">',
                    '<button class="pill-btn primary" style="padding:4px 8px;font-size:10px;" onclick="startChatWithViewed()">💬 Написать</button>',
                    '<button class="pill-btn" style="padding:4px 8px;font-size:10px;" onclick="toggleRelation(\'friend\')">👥 Дружба</button>',
                    '<button class="pill-btn" style="padding:4px 8px;font-size:10px;" onclick="toggleRelation(\'subscribe\')">⭐ Подписка</button>',
                  '</div>',
                '</div>',
                '<div class="info-table">',
                  '<div class="info-row"><span>Имя:</span><span id="prof-fname">-</span></div>',
                  '<div class="info-row"><span>Фамилия:</span><span id="prof-lname">-</span></div>',
                  '<div class="info-row"><span>Возраст:</span><span id="prof-age">-</span></div>',
                  '<div class="info-row"><span>Город:</span><span id="prof-city">-</span></div>',
                  '<div class="info-row"><span>Статус:</span><span style="color:#16a34a;">online</span></div>',
                  '<div style="text-align:center;font-size:10px;color:var(--text-muted);">Черты характера</div>',
                  '<div class="traits-row" id="prof-traits-box"></div>',
                  '<div class="info-row"><span>Отношения:</span><span id="prof-rel">-</span></div>',
                '</div>',
              '</div>',
              '<div class="bio-box"><b>О себе:</b> <span id="prof-bio">...</span></div>',
              '<div class="pill-btn" style="width:120px;margin:0 auto;cursor:default;">Друзья</div>',
              '<div class="friends-grid" id="prof-friends-grid"></div>',
            '</div>',
            '<div class="card-box profile-right">',
              '<div id="my-post-composer" class="post-composer">',
                '<input type="text" id="prof-post-title" placeholder="Заголовок поста:">',
