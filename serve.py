# Development server for the invitation platform.
#
# Serves the landing page, the studio and the templates; keeps drafts and published
# invitations as JSON files under data/; and opens each published invitation at its
# own address: name.localhost:5180 (exactly how name.lovefinch.in will work once a
# wildcard DNS record points at the real server) or /name/ (for phones on the
# same Wi-Fi, which can't resolve .localhost names).
#
#   python serve.py 5180          this computer only
#   python serve.py 5180 --lan    phones on the same Wi-Fi can open the studio's QR code
import hashlib
import html
import http.server
import json
import mimetypes
import os
import re
import secrets
import socket
import sys
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
CATALOG = ROOT / "site" / "catalog.json"
NAME = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$")  # 3 to 40 characters
DRAFT_ID = re.compile(r"^[\w-]{4,32}$")
RESERVED = {"www", "app", "api", "admin", "mail", "studio", "help", "support", "blog", "static", "assets", "cdn", "dev", "test", "demo", "shop", "pay", "account", "privacy", "site", "shared", "data", "docs", "db", "art", "tools", "engagement-dawn", "engagement-royal", "wedding-gatefold"}
MAX_BODY = 200_000
TYPES = {".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".html": "text/html",
         ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg", ".m4a": "audio/mp4",
         ".ico": "image/x-icon", ".txt": "text/plain"}

# Sign-in, as on the hosted site (api/auth.js). Here a visitor can sign in with a Google
# account when GOOGLE_CLIENT_ID is set, or with any email when DEV_LOGIN=1 (this computer only).
GOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID", "").strip()
DEV_LOGIN = os.environ.get("DEV_LOGIN") == "1"
SIGN_IN = bool(GOOGLE_CLIENT_ID or DEV_LOGIN)

PORT = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 5180
LAN = "--lan" in sys.argv


def catalog():
    return json.loads(CATALOG.read_text("utf-8"))


def lan_ip():
    # Asks the OS which interface would reach the internet; nothing is sent.
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except OSError:
        return None


def now():
    return datetime.now(timezone.utc)


def read_record(folder, key):
    path = DATA / folder / f"{key}.json"
    try:
        return json.loads(path.read_text("utf-8"))
    except (OSError, ValueError):
        return None


def name_problem(name):
    if not NAME.match(name or ""):
        return "Use 3 to 40 small letters, numbers or hyphens, starting and ending with a letter or number."
    if name in RESERVED or (ROOT / name).exists() or name in {t["id"] for t in catalog()["templates"]}:
        return "That name is reserved. Try another."
    if (DATA / "sites" / f"{name}.json").exists():
        return "Someone already has that link. Try another."
    return None


def write_json(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False), "utf-8")
    tmp.replace(path)


def session_path(token):
    return DATA / "sessions" / (hashlib.sha256(token.encode()).hexdigest() + ".json")


def verify_google(credential):
    from urllib.parse import quote
    try:
        with urllib.request.urlopen("https://oauth2.googleapis.com/tokeninfo?id_token=" + quote(credential or "", safe=""), timeout=10) as r:
            info = json.loads(r.read())
    except (OSError, ValueError):
        return None
    if info.get("aud") != GOOGLE_CLIENT_ID or str(info.get("email_verified")).lower() != "true" or int(info.get("exp", 0)) < now().timestamp():
        return None
    return {"email": info["email"].lower(), "name": info.get("name", ""), "picture": info.get("picture", "")}


def couple_names(data):
    names = [c.get("name", "") if isinstance(c, dict) else str(c) for c in data.get("couple", [])]
    return " & ".join(n for n in names if n)


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "InviteDev/1.0"

    # --- responses -------------------------------------------------------------
    def send(self, status, body, ctype, extra=None):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def json(self, status, obj, extra=None):
        self.send(status, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8", extra)

    # --- who is signed in -------------------------------------------------------
    def user(self):
        m = re.search(r"(?:^|;\s*)lf_session=([\w-]+)", self.headers.get("Cookie", ""))
        try:
            rec = json.loads(session_path(m.group(1)).read_text("utf-8")) if m else None
        except (OSError, ValueError):
            rec = None
        return rec if rec and datetime.fromisoformat(rec["expiresAt"]) > now() else None

    def need_user(self):
        user = self.user()
        if not user:
            self.json(401, {"error": "Sign in with Google to continue."})
        return user

    def own_site(self, name, user):
        rec = read_record("sites", name) if NAME.match(name) else None
        if not rec or not user or rec.get("email") != user["email"]:
            self.json(404, {"error": "We couldn't find that invitation on your account."})
            return None
        return rec

    def send_file(self, path, rewrite=None):
        if not path.is_file():
            return self.not_found()
        ctype = TYPES.get(path.suffix.lower()) or mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/json", "image/svg+xml"):
            ctype += "; charset=utf-8"
        body = path.read_bytes()
        if rewrite:
            body = rewrite(body.decode("utf-8")).encode("utf-8")
        # Byte ranges, so phones (Safari in particular) will play the videos.
        rng = re.match(r"bytes=(\d*)-(\d*)$", self.headers.get("Range", ""))
        if rng and (rng.group(1) or rng.group(2)):
            size = len(body)
            start = int(rng.group(1)) if rng.group(1) else max(0, size - int(rng.group(2)))
            end = min(size - 1, int(rng.group(2))) if rng.group(1) and rng.group(2) else size - 1
            if start >= size:
                return self.send(416, b"", ctype, {"Content-Range": f"bytes */{size}"})
            return self.send(206, body[start:end + 1], ctype, {"Content-Range": f"bytes {start}-{end}/{size}", "Accept-Ranges": "bytes"})
        self.send(200, body, ctype, {"Accept-Ranges": "bytes"})

    def not_found(self):
        self.send(404, b"Not found", "text/plain; charset=utf-8")

    def notice(self, status, title, line, names=""):
        # Shown at a customer's address when there's nothing (or nothing any more) to open.
        brand = catalog()["brand"]
        body = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:opsz,wght@6..96,400&family=Jost:wght@300;400&display=swap" rel="stylesheet"><style>
body{{margin:0;min-height:100svh;display:grid;place-items:center;background:#f3eee6;color:#4a433c;font:300 17px/1.65 Jost,system-ui,sans-serif;text-align:center;padding:24px}}
h1{{font:400 clamp(34px,7vw,64px)/1.05 "Bodoni Moda",Didot,Georgia,serif;color:#141210;letter-spacing:-.02em;margin:0 0 18px}}
p{{margin:0 0 8px}} a{{color:#141210;text-underline-offset:5px}}</style></head>
<body><main><h1>{html.escape(title)}</h1><p>{html.escape(line)}</p>{f'<p>{html.escape(names)}</p>' if names else ''}
<p><a href="https://{html.escape(brand['domain'])}/">Make your own invitation with {html.escape(brand['name'])}</a></p></main></body></html>"""
        self.send(status, body.encode("utf-8"), "text/html; charset=utf-8")

    # --- routing ---------------------------------------------------------------
    def site_name(self):
        host = (self.headers.get("Host") or "").split(":")[0].lower()
        for base in ("localhost", catalog()["brand"]["domain"]):
            if host.endswith("." + base):
                sub = host[: -len(base) - 1]
                if sub and "." not in sub and sub != "www":
                    return sub
        return None

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        name = self.site_name()
        if name:
            return self.serve_site(name, path)
        m = re.match(r"^/i/([^/]+)(/.*)?$", path)
        if m:
            if m.group(2) is None:  # keep a trailing slash so the page's relative links resolve
                return self.send(301, b"", "text/plain", {"Location": f"/i/{m.group(1)}/"})
            return self.serve_site(m.group(1), m.group(2))
        m = re.match(r"^/([a-z0-9][a-z0-9-]{1,38}[a-z0-9])(/.*)?$", path)
        if m and m.group(1) not in RESERVED and not (ROOT / m.group(1)).exists():
            if m.group(2) is None:
                return self.send(301, b"", "text/plain", {"Location": f"/{m.group(1)}/"})
            return self.serve_site(m.group(1), m.group(2))
        if path == "/api/orders":
            return self.json(200, {"payments": False})  # no Razorpay on this computer
        if path == "/api/auth":
            user = self.user()
            return self.json(200, {"googleClientId": GOOGLE_CLIENT_ID, "devLogin": DEV_LOGIN, "user": {k: user[k] for k in ("email", "name", "picture")} if user else None})
        if path == "/api/my":
            user = self.need_user()
            if not user:
                return
            mine = []
            for f in sorted((DATA / "sites").glob("*.json")) if (DATA / "sites").exists() else []:
                rec = read_record("sites", f.stem)
                if rec and rec.get("email") == user["email"]:
                    mine.append({"name": rec["name"], "template": rec["template"], "plan": rec["plan"], "couple": couple_names(rec["data"]),
                                 "expiresAt": rec["expiresAt"], "live": f"https://{rec['name']}.{catalog()['brand']['domain']}/", "path": f"/{rec['name']}/"})
            return self.json(200, {"invitations": mine})
        m = re.match(r"^/api/my/([^/]+)$", path)
        if m:
            rec = self.own_site(m.group(1), self.need_user())
            return rec and self.json(200, {"name": rec["name"], "template": rec["template"], "data": rec["data"], "expiresAt": rec["expiresAt"]})
        if path == "/api/origin":
            ip = lan_ip() if LAN else None
            return self.json(200, {"lan": f"http://{ip}:{PORT}" if ip else None})
        m = re.match(r"^/api/drafts/([^/]+)$", path)
        if m:
            record = read_record("drafts", m.group(1)) if DRAFT_ID.match(m.group(1)) else None
            return self.json(200, record["data"]) if record else self.json(404, {"error": "This preview link has expired. Open the studio again."})
        m = re.match(r"^/api/names/([^/]+)$", path)
        if m:
            problem = name_problem(m.group(1))
            return self.json(200, {"available": not problem, "reason": problem})
        return self.serve_static(path)

    def serve_static(self, path):
        parts = [p for p in path.split("/") if p]
        if any(p.startswith(".") or p == ".." for p in parts) or (parts and parts[0] in ("data", "tools")) or path.endswith(".py"):
            return self.not_found()
        target = ROOT.joinpath(*parts)
        if target.is_dir():
            if not path.endswith("/"):
                return self.send(301, b"", "text/plain", {"Location": path + "/"})
            target = target / "index.html"
        self.send_file(target)

    def serve_site(self, name, rest):
        self._serving_invitation = True
        record = read_record("sites", name) if NAME.match(name) else None
        if not record:
            return self.notice(404, "No invitation here yet", "This link isn't taken. It could be yours.")
        if datetime.fromisoformat(record["expiresAt"]) < now():
            return self.notice(410, "This invitation has ended", "Thank you for celebrating with us.", couple_names(record["data"]))
        brand = catalog()["brand"]
        if rest == "/invite.json":
            data = {**record["data"], "brand": {"name": brand["domain"], "url": f"https://{brand['domain']}/"}}
            return self.json(200, data)
        folder = ROOT / record["template"]
        if rest.startswith("/shared/"):
            folder, rest = ROOT / "shared", rest[len("/shared"):]
        parts = [p for p in rest.split("/") if p]
        if any(p.startswith(".") or p == ".." for p in parts):
            return self.not_found()
        if not parts:
            return self.send_file(folder / "index.html", rewrite=lambda page: self.with_preview_tags(page, record))
        self.send_file(folder.joinpath(*parts))

    def end_headers(self):
        # invitations are private: shared by link, never listed by search engines
        if self.site_name() or self.path.startswith("/i/") or getattr(self, "_serving_invitation", False):
            self.send_header("X-Robots-Tag", "noindex, nofollow")
        super().end_headers()

    def with_preview_tags(self, page, record):
        # The title and description WhatsApp shows when the link is shared.
        names = html.escape(couple_names(record["data"]))
        line = html.escape(record["data"].get("headline") or "You are invited")
        page = re.sub(r"<title>.*?</title>", f"<title>{names}</title>", page, count=1)
        page = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + names, page, count=1)
        return re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + line, page, count=1)

    # --- writes ----------------------------------------------------------------
    def read_body(self):
        length = int(self.headers.get("Content-Length") or 0)
        if not 0 < length <= MAX_BODY:
            return None
        try:
            body = json.loads(self.rfile.read(length))
        except ValueError:
            return None
        return body if isinstance(body, dict) else None

    def do_PUT(self):
        path = urlsplit(self.path).path
        body = self.read_body()
        mine = re.match(r"^/api/my/([^/]+)$", path)
        if mine:
            # Changing an invitation you bought: only the Google account that bought it.
            user = self.need_user()
            rec = user and self.own_site(mine.group(1), user)
            if not rec:
                return
            if not body or not isinstance(body.get("data"), dict):
                return self.json(400, {"error": "Something in the details didn't come through. Reload and try again."})
            if datetime.fromisoformat(rec["expiresAt"]) < now():
                return self.json(410, {"error": "This invitation has ended, so it can no longer be changed."})
            rec.update(data=body["data"])
            write_json(DATA / "sites" / f"{rec['name']}.json", rec)
            return self.json(200, {"name": rec["name"]})
        # The studio keeps one draft per session and updates it as the customer
        # types, so the link behind the QR code stays the same.
        m = re.match(r"^/api/drafts/([^/]+)$", path)
        record = read_record("drafts", m.group(1)) if m and DRAFT_ID.match(m.group(1)) else None
        if not record or not body or body.get("key") != record.get("key") or not isinstance(body.get("data"), dict):
            return self.json(404, {"error": "That draft is gone. The studio will start a new one."})
        record.update(data=body["data"], updatedAt=now().isoformat())
        (DATA / "drafts" / f"{m.group(1)}.json").write_text(json.dumps(record, ensure_ascii=False), "utf-8")
        return self.json(200, {"id": m.group(1), "path": f"/{record['template']}/?draft={m.group(1)}"})

    def do_DELETE(self):
        if urlsplit(self.path).path == "/api/auth":
            m = re.search(r"(?:^|;\s*)lf_session=([\w-]+)", self.headers.get("Cookie", ""))
            if m:
                session_path(m.group(1)).unlink(missing_ok=True)
            return self.json(200, {"ok": True}, {"Set-Cookie": "lf_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"})
        self.not_found()

    def do_POST(self):
        path = urlsplit(self.path).path
        body = self.read_body()
        if path in ("/api/auth", "/api/auth/dev"):
            if path == "/api/auth":
                user = GOOGLE_CLIENT_ID and verify_google((body or {}).get("credential"))
            else:
                email = str((body or {}).get("email", "")).strip().lower()
                user = {"email": email, "name": email.split("@")[0], "picture": ""} if DEV_LOGIN and re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email) else None
            if not user:
                return self.json(401, {"error": "That sign-in didn't work. Try again."})
            token = secrets.token_urlsafe(32)
            write_json(session_path(token), {**user, "expiresAt": (now() + timedelta(days=30)).isoformat()})
            return self.json(200, {"user": user}, {"Set-Cookie": f"lf_session={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={30 * 86400}"})
        cat = catalog()
        templates = {t["id"] for t in cat["templates"] if t.get("ready")}
        if body is None or body.get("template") not in templates or not isinstance(body.get("data"), dict):
            return self.json(400, {"error": "Something in the details didn't come through. Reload the studio and try again."})
        stamp = now()
        if path == "/api/drafts":
            (DATA / "drafts").mkdir(parents=True, exist_ok=True)
            draft_id = secrets.token_urlsafe(6)
            secret = secrets.token_urlsafe(12)  # only the studio that made the draft can change it
            record = {"template": body["template"], "data": body["data"], "key": secret, "createdAt": stamp.isoformat()}
            (DATA / "drafts" / f"{draft_id}.json").write_text(json.dumps(record, ensure_ascii=False), "utf-8")
            return self.json(201, {"id": draft_id, "key": secret, "path": f"/{body['template']}/?draft={draft_id}"})
        if path == "/api/orders":
            # no Razorpay here: publishing stays free on this computer, as in early access
            return self.json(200, {"free": True})
        if path == "/api/invitations":
            user = self.need_user() if SIGN_IN else None
            if SIGN_IN and not user:
                return
            name = str(body.get("name", "")).lower()
            plan = next((p for p in cat["plans"] if p["id"] == body.get("plan")), None)
            problem = name_problem(name) or (None if plan else "Choose how long your link should stay live.")
            if problem:
                return self.json(409, {"error": problem})
            expires = stamp + timedelta(days=plan["days"])
            record = {"name": name, "template": body["template"], "plan": plan["id"], "data": body["data"],
                      "createdAt": stamp.isoformat(), "expiresAt": expires.isoformat(), "payment": "pending", "email": user["email"] if user else None}
            (DATA / "sites").mkdir(parents=True, exist_ok=True)
            try:
                with open(DATA / "sites" / f"{name}.json", "x", encoding="utf-8") as f:  # "x": two people can't take one name
                    json.dump(record, f, ensure_ascii=False)
            except FileExistsError:
                return self.json(409, {"error": "Someone took that link a moment ago. Try another."})
            return self.json(201, {"name": name, "expiresAt": record["expiresAt"], "path": f"/{name}/",
                                   "local": f"http://{name}.localhost:{PORT}/", "live": f"https://{name}.{cat['brand']['domain']}/"})
        self.not_found()


if __name__ == "__main__":
    host = "0.0.0.0" if LAN else "127.0.0.1"
    print(f"Landing page  http://localhost:{PORT}/")
    print(f"Studio        http://localhost:{PORT}/studio/")
    if LAN and lan_ip():
        print(f"On your phone http://{lan_ip()}:{PORT}/  (same Wi-Fi)")
    http.server.ThreadingHTTPServer((host, PORT), Handler).serve_forever()
