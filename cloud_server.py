import os
import json
import time
import urllib.request
from http.server import HTTPServer, BaseHTTPRequestHandler

PORT = int(os.environ.get("PORT", 10000))
DB_FILE = "kivvi_cloud_db.json"

def load_db():
    if os.path.exists(DB_FILE):
        try:
            with open(DB_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"users": {}, "public_feed": []}

def save_db(db):
    with open(DB_FILE, "w", encoding="utf-8") as f:
        json.dump(db, f, ensure_ascii=False, indent=2)

class CloudHandler(BaseHTTPRequestHandler):
    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    def do_OPTIONS(self):
        self.send_response(200)
        self._send_cors()
        self.end_headers()

    def _json_response(self, payload, code=200):
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self._send_cors()
        self.end_headers()
        self.wfile.write(json.dumps(payload, ensure_ascii=False).encode("utf-8"))

    def do_GET(self):
        if self.path == "/" or self.path == "/health":
            self._json_response({"ok": True, "service": "Kivvi 2007 Cloud Server 24/7"})
        else:
            self._json_response({"ok": False, "error": "Not found"}, 404)

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        try:
            body = json.loads(raw)
        except Exception:
            body = {}

        db = load_db()

        # 1. Вход через Google и загрузка сохранения игрока
        if self.path == "/api/cloud/login":
            uid = str(body.get("google_id", "")).strip()
            email = str(body.get("email", "")).strip()
            name = str(body.get("name", "")).strip()
            if not uid:
                return self._json_response({"ok": False, "error": "No google_id"}, 400)
            user_rec = db["users"].setdefault(uid, {
                "email": email,
                "name": name,
                "updated_at": 0,
                "data": None
            })
            user_rec["email"] = email or user_rec.get("email", "")
            user_rec["name"] = name or user_rec.get("name", "")
            save_db(db)
            return self._json_response({
                "ok": True,
                "updated_at": user_rec.get("updated_at", 0),
                "data": user_rec.get("data")
            })

        # 2. Сохранение базы игрока (с ПК или с планшета)
        elif self.path == "/api/cloud/sync_push":
            uid = str(body.get("google_id", "")).strip()
            client_data = body.get("data")
            if not uid or not isinstance(client_data, dict):
                return self._json_response({"ok": False, "error": "Invalid payload"}, 400)
            ts = time.time()
            db["users"].setdefault(uid, {})["data"] = client_data
            db["users"][uid]["updated_at"] = ts
            save_db(db)
            return self._json_response({"ok": True, "updated_at": ts})

        # 3. Запрос к ИИ напрямую с планшета, когда домашний ПК выключен
        elif self.path == "/api/cloud/ai_chat":
            api_key = str(body.get("api_key", "")).strip()
            provider = str(body.get("provider", "polza")).strip().lower()
            messages = body.get("messages", [])
            if not api_key or not messages:
                return self._json_response({"ok": False, "error": "Missing key or messages"}, 400)

            if provider == "openai":
                url = base64.b64decode("aHR0cHM6Ly9hcGkub3BlbmFpLmNvbS92MS9jaGF0L2NvbXBsZXRpb25z").decode()
                model = "gpt-4o-mini"
            elif provider == "deepseek":
                url = base64.b64decode("aHR0cHM6Ly9hcGkuZGVlcHNlZWsuY29tL2NoYXQvY29tcGxldGlvbnM=").decode()
                model = "deepseek-chat"
            else:
                url = base64.b64decode("aHR0cHM6Ly9hcGkucG9semEuYWkvYXBpL3YxL2NoYXQvY29tcGxldGlvbnM=").decode()
                model = "deepseek/deepseek-chat"

            try:
                req_bytes = json.dumps({
                    "model": model,
                    "max_tokens": 250,
                    "messages": messages
                }).encode("utf-8")
                req = urllib.request.Request(
                    url,
                    data=req_bytes,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                        "User-Agent": "Mozilla/5.0"
                    }
                )
                with urllib.request.urlopen(req, timeout=25) as resp:
                    rj = json.loads(resp.read().decode("utf-8"))
                    reply = rj["choices"][0]["message"]["content"].strip()
                return self._json_response({"ok": True, "reply": reply})
            except Exception as e:
                return self._json_response({"ok": False, "error": str(e)}, 500)

if __name__ == "__main__":
    print(f"Kivvi Cloud Server running on port {PORT}")
    HTTPServer(("0.0.0.0", PORT), CloudHandler).serve_forever()
