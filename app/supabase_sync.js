(function () {
  const SB_URL = atob("aHR0cHM6Ly94bGRwbXdzc2ZlendxdnNsbW95eS5zdXBhYmFzZS5jby9yZXN0L3YxL2tpdnZpX3NhdmVz");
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

  async function fetchWithRetry(url, options, retries = 3) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const res = await origFetch(url, options);
        if (res.ok || attempt === retries) return res;
      } catch (err) {
        if (attempt === retries) throw err;
      }
      await new Promise(r => setTimeout(r, 400 * attempt));
    }
  }

  async function sbLoad(uid) {
    const r = await fetchWithRetry(`${SB_URL}?user_id=eq.${encodeURIComponent(uid)}&select=user_id,data,updated_at`, {
      method: "GET",
      headers: SB_HEADERS_GET
    });
    if (!r || !r.ok) return null;
    const rows = await r.json();
    return Array.isArray(rows) && rows.length ? rows.at(0) : null;
  }

  async function sbSave(uid, stateObj) {
    if (saveInProgress) return lastKnownUpdated;
    saveInProgress = true;
    try {
      const ts = Date.now();
      const clean = JSON.parse(JSON.stringify(stateObj || {}));
      clean.updated_at = ts;
      const bodyStr = JSON.stringify({ user_id: uid, data: clean, updated_at: ts });

      const r = await fetchWithRetry(`${SB_URL}?on_conflict=user_id`, {
        method: "POST",
        headers: SB_HEADERS_POST,
        body: bodyStr
      });

      if (r && r.ok) {
        lastKnownUpdated = ts;
        localStorage.setItem("kivvi_sb_updated", String(ts));
      }
      return ts;
    } finally {
      saveInProgress = false;
    }
  }

  window.fetch = async function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    if (url.includes("/api/cloud/login")) {
      try {
        const body = init && init.body ? JSON.parse(init.body) : {};
        const uid = String(body.google_id || "").trim();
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

    return origFetch(input, init);
  };

  setInterval(async () => {
    if (sbBusy || saveInProgress) return;
    try {
      const u = JSON.parse(localStorage.getItem("kivvi_cloud_user") || "null");
      if (!u || !u.google_id) return;
      const active = document.activeElement;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT")) return;
      sbBusy = true;
      const row = await sbLoad(u.google_id);
      if (row && row.data && Array.isArray(row.data.accounts) && row.data.accounts.length > 0) {
        const srvTs = Number(row.updated_at || 0);
        if (srvTs > lastKnownUpdated) {
          const cur = window.appState || (typeof appState !== "undefined" ? appState : null);
          const next = row.data;
          if (cur && cur.current_user && next.accounts.some(a => Number(a.id) === Number(cur.current_user))) {
            next.current_user = cur.current_user;
          }
          window.appState = next;
          if (typeof appState !== "undefined") appState = next;
          lastKnownUpdated = srvTs;
          localStorage.setItem("kivvi_sb_updated", String(srvTs));
          localStorage.setItem("kivvi_cached_cloud_state", JSON.stringify(next));
          if (window.pywebview) {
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

  setTimeout(() => {
    if (window.pywebview && window.pywebview.api && typeof window.pywebview.api._post === "function") {
      const origPost = window.pywebview.api._post.bind(window.pywebview.api);
      window.pywebview.api._post = async function (path, payload) {
        const res = await origPost(path, payload);
        try {
          const u = JSON.parse(localStorage.getItem("kivvi_cloud_user") || "null");
          if (u && u.google_id && path !== "/api/get_state" && path !== "/api/save") {
            const fresh = await window.pywebview.api.get_state();
            if (fresh && Array.isArray(fresh.accounts) && fresh.accounts.length > 0) {
              window.appState = fresh;
              if (typeof appState !== "undefined") appState = fresh;
              await sbSave(u.google_id, fresh);
            }
          }
        } catch (e) {}
        return res;
      };
    }
  }, 1200);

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
        if (!parsed || !Array.isArray(parsed.accounts)) { alert("Неверный файл сохранения!"); return; }
        window.appState = parsed;
        if (typeof appState !== "undefined") appState = parsed;
        const u = JSON.parse(localStorage.getItem("kivvi_cloud_user") || "null");
        if (u && u.google_id) await sbSave(u.google_id, parsed);
        if (window.pywebview) {
          await origFetch("/api/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed) }).catch(() => {});
        }
        if (typeof renderAll === "function") renderAll();
        if (typeof showPush === "function") showPush("✅ Сохранение восстановлено!");
      } catch (err) { alert("Ошибка чтения файла"); }
    };
    r.readAsText(file);
  };
})();
