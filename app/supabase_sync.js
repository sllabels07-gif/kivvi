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
  let lastKnownUpdated = Number(localStorage.getItem("kivvi_sb_updated") || 0);
  let sbBusy = false;
  let saveInProgress = false;
  let lastLocalChangeTs = 0;
  function smartMergeStates(localSt, remoteSt) {
    if (!localSt || !Array.isArray(localSt.accounts)) return remoteSt;
    if (!remoteSt || !Array.isArray(remoteSt.accounts)) return localSt;

    const merged = JSON.parse(JSON.stringify(remoteSt));
    merged.chats = merged.chats || {};
    const localChats = localSt.chats || {};

    // Объединяем все личные диалоги: сохраняем все сообщения и с ПК, и с телефона
    const allChatKeys = new Set([...Object.keys(merged.chats), ...Object.keys(localChats)]);
    allChatKeys.forEach(k => {
      const remArr = Array.isArray(merged.chats[k]) ? merged.chats[k] : [];
      const locArr = Array.isArray(localChats[k]) ? localChats[k] : [];
      if (!remArr.length && locArr.length) {
        merged.chats[k] = locArr;
      } else if (locArr.length > remArr.length) {
        // Берём более полную ветку и дописываем уникальные сообщения из другой
        const seen = new Set(locArr.map(m => `${m.sender_id}_${m.time}_${m.text}`));
        const combined = [...locArr];
        remArr.forEach(m => {
          const sig = `${m.sender_id}_${m.time}_${m.text}`;
          if (!seen.has(sig)) combined.push(m);
        });
        merged.chats[k] = combined;
      } else if (remArr.length) {
        const seen = new Set(remArr.map(m => `${m.sender_id}_${m.time}_${m.text}`));
        const combined = [...remArr];
        locArr.forEach(m => {
          const sig = `${m.sender_id}_${m.time}_${m.text}`;
          if (!seen.has(sig)) combined.push(m);
        });
        merged.chats[k] = combined;
      }
    });
    // Объединяем посты, чтобы не пропадали
    const postMap = new Map();
    (localSt.posts || []).forEach(p => postMap.set(Number(p.id), p));
    (merged.posts || []).forEach(p => postMap.set(Number(p.id), p));
    merged.posts = Array.from(postMap.values()).sort((a, b) => Number(b.id) - Number(a.id));

    return merged;
  }    
  let cloudSaveTimer = null;

  function getSavedUserId() {
    try {
      const u = JSON.parse(localStorage.getItem("kivvi_cloud_user") || "null");
      return u && u.google_id ? String(u.google_id).trim() : "";
    } catch (e) {
      return "";
    }
  }

  function scheduleCloudSave() {
    const uid = getSavedUserId();
    if (!uid) return;
    clearTimeout(cloudSaveTimer);
    cloudSaveTimer = setTimeout(() => {
      const st = window.appState || (typeof appState !== "undefined" ? appState : null);
      if (st && Array.isArray(st.accounts) && st.accounts.length > 0) {
        sbSave(uid, st);
      }
    }, 800);
  }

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
      if (node.startsWith("data:image/") && node.length >= 75000) {
        return await compressDataUrl(node);
      }
      return node;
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
  let activeLoadPromise = null;

  async function fetchWithRetry(url, options, retries = 8) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const res = await origFetch(url, options);
        if (res.ok || attempt === retries) return res;
      } catch (err) {
        console.warn("[Kivvi Sync] Сбой попытки " + attempt + ":", err);
        if (attempt === retries) throw err;
      }
      await new Promise(r => setTimeout(r, 500 + attempt * 250));
    }
  }

  async function sbLoad(uid) {
    if (activeLoadPromise) return activeLoadPromise;
    activeLoadPromise = (async () => {
      try {
        const r = await fetchWithRetry(`${SB_URL}?user_id=eq.${encodeURIComponent(uid)}&select=user_id,data,updated_at`, {
          method: "GET",
          headers: SB_HEADERS_GET
        });
        if (!r || !r.ok) {
          console.error("[Kivvi Sync] Ошибка загрузки из Supabase:", r ? r.status : "нет ответа");
          return null;
        }
        const rows = await r.json();
        return Array.isArray(rows) && rows.length ? rows.at(0) : null;
      } finally {
        activeLoadPromise = null;
      }
    })();
    return activeLoadPromise;
  }
  async function sbSave(uid, stateObj) {
    if (!uid || saveInProgress) return lastKnownUpdated;
    saveInProgress = true;
    try {
      const ts = Date.now();
      const rawClone = JSON.parse(JSON.stringify(stateObj || {}));
      const clean = await compressImagesInState(rawClone);
      clean.updated_at = ts;

      const bodyStr = JSON.stringify({ user_id: uid, data: clean, updated_at: ts });
      console.log(`[Kivvi Sync] Отправка в облако (${uid}), размер: ${Math.round(bodyStr.length / 1024)} КБ`);

      const r = await fetchWithRetry(`${SB_URL}?on_conflict=user_id`, {
        method: "POST",
        headers: SB_HEADERS_POST,
        body: bodyStr
      });

      if (r && r.ok) {
        lastKnownUpdated = ts;
        localStorage.setItem("kivvi_sb_updated", String(ts));
        localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(clean));
        console.log("[Kivvi Sync] ✅ Успешно сохранено в Supabase!");
      } else {
        const errText = r ? await r.text().catch(() => "") : "";
        console.error("[Kivvi Sync] ❌ Ошибка сохранения в Supabase:", r ? r.status : "нет ответа", errText);
      }
      return ts;
    } catch (err) {
      console.error("[Kivvi Sync] ❌ Сетевая ошибка при сохранении:", err);
      return lastKnownUpdated;
    } finally {
      saveInProgress = false;
    }
  }

  window.fetch = async function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "";

    // Перехват входа в облако
    if (url.includes("/api/cloud/login")) {
      try {
        const body = init && init.body ? JSON.parse(init.body) : {};
        const uid = String(body.google_id || "").trim();
        console.log("[Kivvi Sync] Вход в облако с ID:", uid);
        const row = uid ? await sbLoad(uid) : null;
        if (row && row.updated_at) {
          lastKnownUpdated = Number(row.updated_at);
          localStorage.setItem("kivvi_sb_updated", String(lastKnownUpdated));
        }
        return new Response(JSON.stringify({
          ok: true,
          updated_at: row ? Number(row.updated_at) : 0,
          data: row ? row.data : null
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      } catch (e) {
        return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500 });
      }
    }

    // Перехват принудительной отправки
    if (url.includes("/api/cloud/sync_push")) {
      try {
        const body = init && init.body ? JSON.parse(init.body) : {};
        const uid = String(body.google_id || "").trim();
        const ts = uid && body.data ? await sbSave(uid, body.data) : Date.now();
        return new Response(JSON.stringify({ ok: true, updated_at: ts }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      } catch (e) {
        return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 500 });
      }
    }

    // Перехват запросов к локальному ПК-серверу (127.0.0.1:8765)
    if (url.includes("127.0.0.1:8765/api/") || url.startsWith("/api/")) {
      try {
        const res = await origFetch(input, init);
        if (url.includes("/api/save") && init && init.body) {
          try {
            const uid = getSavedUserId();
            if (uid && (Date.now() - lastKnownUpdated > 3000)) {
              const parsed = typeof init.body === "string" ? JSON.parse(init.body) : null;
              if (parsed && Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
                sbSave(uid, parsed);
              }
            }
          } catch (e) {}
        }
        return res;
      } catch (err) {
        // Если ПК-сервер выключен (веб/планшет), сохраняем изменения напрямую в Supabase!
        if (!url.includes("check_ingame_talk") && !url.includes("get_state")) {
          scheduleCloudSave();
        }
        return new Response(JSON.stringify({ ok: true, offline_cloud: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" }
        });
      }
    }

    return origFetch(input, init);
  };

  setInterval(async () => {
    if (sbBusy || saveInProgress) return;
    try {
      const uid = getSavedUserId();
      if (!uid) return;
      const active = document.activeElement;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT")) return;
      sbBusy = true;
      const row = await sbLoad(uid);
      if (row && row.data && Array.isArray(row.data.accounts) && row.data.accounts.length > 0) {
        const srvTs = Number(row.updated_at || 0);
        if (srvTs > lastKnownUpdated) {
          console.log("[Kivvi Sync] ⬇️ Получены свежие данные из облака!");
          const cur = window.appState || (typeof appState !== "undefined" ? appState : null);
          const next = smartMergeStates(cur, row.data);
          if (cur && cur.current_user && next.accounts.some(a => Number(a.id) === Number(cur.current_user))) {
            next.current_user = cur.current_user;
          }
          if (cur && cur.current_user && next.accounts.some(a => Number(a.id) === Number(cur.current_user))) {
            next.current_user = cur.current_user;
          }
          window.appState = next;
          if (typeof appState !== "undefined") appState = next;
          lastKnownUpdated = srvTs;
          localStorage.setItem("kivvi_sb_updated", String(srvTs));
          localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(next));
          if (window.pywebview || location.hostname === "127.0.0.1") {
            await origFetch("/api/save", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(next)
            }).catch(() => {});
          }
          if (typeof renderAll === "function") renderAll();
        }
      }
    } catch (e) {}
    finally { sbBusy = false; }
  }, 4000);

  window.downloadKivviBackup = function () {
    const st = window.appState || (typeof appState !== "undefined" ? appState : null);
    if (!st) return;
    const blob = new Blob([JSON.stringify(st, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "kivvi_backup_" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
  };

  window.uploadKivviBackup = function (file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = async e => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || !Array.isArray(parsed.accounts)) {
          alert("Неверный файл сохранения!");
          return;
        }
        window.appState = parsed;
        if (typeof appState !== "undefined") appState = parsed;
        const uid = getSavedUserId();
        if (uid) await sbSave(uid, parsed);
        if (window.pywebview || location.hostname === "127.0.0.1") {
          await origFetch("/api/save", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(parsed)
          }).catch(() => {});
        }
        if (typeof renderAll === "function") renderAll();
        if (typeof showPush === "function") showPush("✅ Сохранение восстановлено!");
      } catch (err) {
        alert("Ошибка чтения файла");
      }
    };
    r.readAsText(file);
  };
})();
