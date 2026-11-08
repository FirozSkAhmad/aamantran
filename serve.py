# Development server for the invitation platform.
#
# Serves the landing page, the studio and the templates; keeps drafts and published
# invitations as JSON files under data/; and opens each published invitation at its
# own address: name.localhost:5180 (exactly how name.yourdomain.in will work once a
# wildcard DNS record points at the real server) or /i/name/ (for phones on the
# same Wi-Fi, which can't resolve .localhost names).
#
#   python serve.py 5180          this computer only
#   python serve.py 5180 --lan    phones on the same Wi-Fi can open the studio's QR code
import html
import http.server
import json
import mimetypes
import os
import re
import secrets
import socket
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
CATALOG = ROOT / "site" / "catalog.json"
NAME = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$")  # 3 to 40 characters
DRAFT_ID = re.compile(r"^[\w-]{4,32}$")
RESERVED = {"www", "app", "api", "admin", "mail", "studio", "help", "support", "blog", "static", "assets", "cdn", "dev", "test", "demo", "shop", "pay"}
MAX_BODY = 200_000
TYPES = {".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".html": "text/html",
         ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg", ".m4a": "audio/mp4",
         ".ico": "image/x-icon", ".txt": "text/plain"}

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
    if name in RESERVED:
        return "That name is reserved. Try another."
    if (DATA / "sites" / f"{name}.json").exists():
        return "Someone already has that link. Try another."
    return None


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

    def json(self, status, obj):
        self.send(status, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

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
        if path == "/api/orders":
            return self.json(200, {"payments": False})  # no Razorpay on this computer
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
        if self.site_name() or self.path.startswith("/i/"):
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
        # The studio keeps one draft per session and updates it as the customer
        # types, so the link behind the QR code stays the same.
        m = re.match(r"^/api/drafts/([^/]+)$", urlsplit(self.path).path)
        body = self.read_body()
        record = read_record("drafts", m.group(1)) if m and DRAFT_ID.match(m.group(1)) else None
        if not record or not body or body.get("key") != record.get("key") or not isinstance(body.get("data"), dict):
            return self.json(404, {"error": "That draft is gone. The studio will start a new one."})
        record.update(data=body["data"], updatedAt=now().isoformat())
        (DATA / "drafts" / f"{m.group(1)}.json").write_text(json.dumps(record, ensure_ascii=False), "utf-8")
        return self.json(200, {"id": m.group(1), "path": f"/{record['template']}/?draft={m.group(1)}"})

    def do_POST(self):
        path = urlsplit(self.path).path
        body = self.read_body()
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
            name = str(body.get("name", "")).lower()
            plan = next((p for p in cat["plans"] if p["id"] == body.get("plan")), None)
            problem = name_problem(name) or (None if plan else "Choose how long your link should stay live.")
            if problem:
                return self.json(409, {"error": problem})
            expires = stamp + timedelta(days=plan["days"])
            record = {"name": name, "template": body["template"], "plan": plan["id"], "data": body["data"],
                      "createdAt": stamp.isoformat(), "expiresAt": expires.isoformat(), "payment": "pending"}
            (DATA / "sites").mkdir(parents=True, exist_ok=True)
            try:
                with open(DATA / "sites" / f"{name}.json", "x", encoding="utf-8") as f:  # "x": two people can't take one name
                    json.dump(record, f, ensure_ascii=False)
            except FileExistsError:
                return self.json(409, {"error": "Someone took that link a moment ago. Try another."})
            return self.json(201, {"name": name, "expiresAt": record["expiresAt"], "path": f"/i/{name}/",
                                   "local": f"http://{name}.localhost:{PORT}/", "live": f"https://{name}.{cat['brand']['domain']}/"})
        self.not_found()


if __name__ == "__main__":
    host = "0.0.0.0" if LAN else "127.0.0.1"
    print(f"Landing page  http://localhost:{PORT}/")
    print(f"Studio        http://localhost:{PORT}/studio/")
    if LAN and lan_ip():
        print(f"On your phone http://{lan_ip()}:{PORT}/  (same Wi-Fi)")
    http.server.ThreadingHTTPServer((host, PORT), Handler).serve_forever()
