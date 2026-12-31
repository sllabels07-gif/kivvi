(function () {
  const SB_URL = "https://" + "kivvi-sync.yucheisa90.workers.dev/rest/v1/kivvi_saves";
  const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhsZHBtd3NzZmV6d3F2c2xtb3l5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg2MzI1NDYsImV4cCI6MjExNDIwODU0Nn0.7F7x4Trnfn0wWvFAxHi25kn8xc1dHa1cc7k0bFR0408";

  const SB_HEADERS_GET = {
    "apikey": SB_KEY,
    "Authorization": "Bearer " + SB_KEY,
    "Content-Type": "application/json"
  };

  const SB_HEADERS_POST = {
    "apikey": SB_KEY,
    "Authorization": "Bearer " + SB_KEY,
    "Content-Type": "application/json",
    "Prefer": "resolution=merge-duplicates,return=minimal"
  };

  const origFetch = window.fetch.bind(window);
  let busy = false;

  function getSavedUserId() {
    try {
      const u = JSON.parse(localStorage.getItem("kivvi_cloud_user") || "null");
      return u && u.google_id ? String(u.google_id).trim() : "";
    } catch (e) {
      return "";
    }
  }

  // Сжатие картинок перед отправкой, чтобы облако не перегружалось
  function compressDataUrl(dataUrl, maxSide = 550, quality = 0.72) {
    return new Promise((resolve) => {
      if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/") || dataUrl.length < 75000) {
        return resolve(dataUrl);
      }
      const img = new Image();
      img.onload = () => {
        try {
          let w = img.width;
          let h = img.height;
          if (w > maxSide || h > maxSide) {
            if (w >= h) {
              h = Math.round((h * maxSide) / w);
              w = maxSide;
            } else {
              w = Math.round((w * maxSide) / h);
              h = maxSide;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL("image/jpeg", quality);
          resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
        } catch (e) {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  async function compressImagesInState(node) {
    if (!node) return node;
    if (typeof node === "string") {
      return (node.startsWith("data:image/") && node.length >= 75000)
        ? await compressDataUrl(node)
        : node;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        node[i] = await compressImagesInState(node[i]);
      }
      return node;
    }
    if (typeof node === "object") {
      for (const key of Object.keys(node)) {
        node[key] = await compressImagesInState(node[key]);
      }
    }
    return node;
  }

  // Надёжный запрос с автоповторами при сбоях сети
  async function fetchWithRetry(url, options, retries = 3) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await origFetch(url, {
          ...options,
          signal: controller.signal
        });
        clearTimeout(timer);
        if (res.ok || attempt === retries) return res;
      } catch (err) {
        clearTimeout(timer);
        if (attempt === retries) throw err;
      }
      await new Promise(r => setTimeout(r, 300));
    }
  }

  // Загрузка данных из облака
  async function sbLoad(uid) {
    const r = await fetchWithRetry(`${SB_URL}?user_id=eq.${encodeURIComponent(uid)}&select=user_id,data,updated_at`, {
      method: "GET",
      headers: SB_HEADERS_GET
    });
    if (!r || !r.ok) return null;
    const rows = await r.json();
    return Array.isArray(rows) && rows.length ? rows.at(0) : null;
  }

  // Отправка данных в облако
  async function sbSave(uid, stateObj) {
    const ts = Date.now();
    const rawClone = JSON.parse(JSON.stringify(stateObj || {}));
    const clean = await compressImagesInState(rawClone);
    clean.updated_at = ts;

    const bodyStr = JSON.stringify({ user_id: uid, data: clean, updated_at: ts });
    const r = await fetchWithRetry(`${SB_URL}?on_conflict=user_id`, {
      method: "POST",
      headers: SB_HEADERS_POST,
      body: bodyStr
    });

    if (!r || !r.ok) throw new Error("Сервер не ответил");
    localStorage.setItem("kivvi_sb_updated", String(ts));
    localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(clean));
    return ts;
  }

  // Ручная отправка в облако (кнопка «Отправить»)
  window.kivviCloudUpload = async function (btn) {
    if (busy) return;
    const uid = getSavedUserId();
    if (!uid) {
      alert("Сначала введи логин и пароль облака в Настройках!");
      return;
    }
    busy = true;
    const oldText = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "⏳..."; }

    try {
      let st = window.appState || (typeof appState !== "undefined" ? appState : null);
      if (window.pywebview && window.pywebview.api && typeof window.pywebview.api.get_state === "function") {
        const fresh = await window.pywebview.api.get_state();
        if (fresh && Array.isArray(fresh.accounts) && fresh.accounts.length > 0) {
          st = fresh;
          window.appState = fresh;
          if (typeof appState !== "undefined") appState = fresh;
        }
      }
      if (!st || !Array.isArray(st.accounts) || !st.accounts.length) {
        throw new Error("Нет данных для отправки");
      }
      await sbSave(uid, st);
      if (btn) btn.textContent = "✅ Отправлено";
      if (typeof showPush === "function") showPush("☁️ Сохранено в облако!");
    } catch (e) {
      if (btn) btn.textContent = "❌ Сбой сети";
      if (typeof showPush === "function") showPush("❌ Не удалось отправить, попробуй ещё раз");
    } finally {
      busy = false;
      if (btn) setTimeout(() => { btn.textContent = oldText; btn.disabled = false; }, 2000);
    }
  };

  // Ручная загрузка из облака (кнопка «Загрузить»)
  window.kivviCloudDownload = async function (btn) {
    if (busy) return;
    const uid = getSavedUserId();
    if (!uid) {
      alert("Сначала введи логин и пароль облака в Настройках!");
      return;
    }
    busy = true;
    const oldText = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "⏳..."; }

    try {
      const row = await sbLoad(uid);
      if (!row || !row.data || !Array.isArray(row.data.accounts) || !row.data.accounts.length) {
        throw new Error("В облаке пока пусто");
      }
      const cur = window.appState || (typeof appState !== "undefined" ? appState : null);
      const next = row.data;
      if (cur && cur.current_user && next.accounts.some(a => Number(a.id) === Number(cur.current_user))) {
        next.current_user = cur.current_user;
      }
      window.appState = next;
      if (typeof appState !== "undefined") appState = next;
      const strNext = JSON.stringify(next);
      localStorage.setItem("kivvi_sb_updated", String(row.updated_at || Date.now()));
      localStorage.setItem("kivvi_cached_cloud_state", strNext);
      localStorage.setItem("kivvi_state", strNext);
      localStorage.setItem("kivvi_data", strNext);
      sessionStorage.setItem("kivvi_just_downloaded", "1");
      if (window.pywebview || location.hostname === "127.0.0.1") {
        await origFetch("/api/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next)
        }).catch(() => {});
      }
      if (typeof renderAll === "function") renderAll();
      if (btn) btn.textContent = "✅ Загружено";
      if (typeof showPush === "function") showPush("📥 Данные загружены! Обновляю...");
      if (location.hostname.includes("github.io")) {
      sessionStorage.setItem("kivvi_just_downloaded", "1");
      if (location.hostname.includes("github.io")) {
        setTimeout(() => location.reload(), 600);
      }
      }
    } catch (e) {
      if (btn) btn.textContent = "❌ Ошибка";
      if (typeof showPush === "function") showPush("❌ " + (e.message || "Ошибка загрузки"));
    } finally {
      busy = false;
      if (btn) setTimeout(() => { btn.textContent = oldText; btn.disabled = false; }, 2000);
    }
  };

  // Перехват стандартных кнопок входа и синхронизации из Настроек
  window.fetch = async function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "";

    if (url.includes("/api/cloud/login")) {
      try {
        const body = init && init.body ? JSON.parse(init.body) : {};
        const uid = String(body.google_id || "").trim();

        // Если мы только что скачали свежие данные кнопкой «Загрузить» — отдаём их сразу из памяти!
        const justDownloaded = sessionStorage.getItem("kivvi_just_downloaded");
        if (justDownloaded === "1") {
          sessionStorage.removeItem("kivvi_just_downloaded");
          const cached = JSON.parse(localStorage.getItem("kivvi_cached_cloud_state") || "null");
          if (cached && Array.isArray(cached.accounts) && cached.accounts.length > 0) {
            return new Response(JSON.stringify({
              ok: true,
              updated_at: Number(cached.updated_at || Date.now()),
              data: cached
            }), { status: 200, headers: { "Content-Type": "application/json" } });
          }
        }

        const row = uid ? await sbLoad(uid) : null;
        return new Response(JSON.stringify({
          ok: true,
          updated_at: row ? Number(row.updated_at) : 0,
          data: row ? row.data : null
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      } catch (e) {
        return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500 });
      }
    }

    // На телефоне/планшете сохраняем локально в память, чтобы ничего не терялось без ПК
    if ((url.includes("127.0.0.1:8765/api/") || url.startsWith("/api/")) && location.hostname.includes("github.io")) {
      const st = window.appState || (typeof appState !== "undefined" ? appState : null);
      if (st) localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(st));
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }

    return origFetch(input, init);
  };

  // Резервное сохранение в файл
  window.downloadKivviBackup = function () {
    const st = window.appState || (typeof appState !== "undefined" ? appState : null);
    if (!st) return;
    const blob = new Blob([JSON.stringify(st, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.href = URL.createObjectURL(blob);
    a.download = "kivvi_backup_" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
  };
})();	
