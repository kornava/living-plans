#!/usr/bin/env python3
"""Living Plans — tiny HTTP server (stdlib only).

Serves the single-file app and the JSON API (plans, sessions, Challenger, drafts).
Listens on 127.0.0.1 and the Tailscale address of this box. No auth: tailnet-only.
"""
from __future__ import annotations

import json
import os
import sys
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lp_core as core  # noqa: E402

APP_INDEX = HERE.parent / "app" / "index.html"
HOSTS = [h.strip() for h in os.environ.get("LP_HOSTS", "127.0.0.1,100.127.94.46").split(",") if h.strip()]
PORT = int(os.environ.get("LP_PORT", "8790"))
MAX_BODY = 4 * 1024 * 1024

ALLOWED_ORIGIN_PREFIXES = (
    "https://kornava.github.io",
    "http://100.127.94.46",
    "http://127.0.0.1",
    "http://localhost",
)


def _origin_ok(origin: str) -> bool:
    return bool(origin) and any(origin == p or origin.startswith(p + ":") or origin.startswith(p + "/") for p in ALLOWED_ORIGIN_PREFIXES)


class Handler(BaseHTTPRequestHandler):
    server_version = "LivingPlans/" + core.APP_VERSION
    protocol_version = "HTTP/1.1"

    # silence per-request logging (keeps journal small)
    def log_message(self, fmt, *args):
        if os.environ.get("LP_VERBOSE"):
            sys.stderr.write("[lp] " + (fmt % args) + "\n")

    def _cors(self):
        origin = self.headers.get("Origin", "")
        if _origin_ok(origin):
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")

    def _send(self, code, body: bytes, ctype="application/json; charset=utf-8"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._cors()
        self.end_headers()
        try:
            self.wfile.write(body)
        except Exception:
            pass

    def _json(self, code, obj):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"))

    def _read_json(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except Exception:
            n = 0
        if n <= 0:
            return {}
        if n > MAX_BODY:
            raise ValueError("body too large")
        raw = self.rfile.read(n)
        if not raw:
            return {}
        return json.loads(raw.decode("utf-8", "replace"))

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        path = urlparse(self.path).path
        try:
            if path in ("/", "/index.html", "/app"):
                if APP_INDEX.exists():
                    self._send(200, APP_INDEX.read_bytes(), "text/html; charset=utf-8")
                else:
                    self._send(503, b"Living Plans app is not built yet (app/index.html missing).", "text/plain; charset=utf-8")
                return
            if path == "/favicon.ico":
                self._send(204, b"", "image/x-icon")
                return
            if path == "/api/health":
                self._json(200, core.health())
                return
            if path == "/api/plans":
                self._json(200, {"ok": True, "plans": core.list_plans()})
                return
            self._json(404, {"ok": False, "error": "not found"})
        except Exception as e:
            self._json(500, {"ok": False, "error": str(e)[:200]})

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            body = self._read_json()
        except Exception as e:
            self._json(400, {"ok": False, "error": "bad json: " + str(e)[:120]})
            return
        try:
            if path == "/api/plans":
                if isinstance(body.get("plans"), list):
                    for pl in body["plans"]:
                        core.upsert_plan(pl)
                    self._json(200, {"ok": True, "count": len(body["plans"])})
                else:
                    pl = body.get("plan") if isinstance(body.get("plan"), dict) else body
                    core.upsert_plan(pl)
                    self._json(200, {"ok": True, "id": pl.get("id")})
                return
            if path == "/api/plans/delete":
                core.delete_plan(body.get("id"))
                self._json(200, {"ok": True})
                return
            if path == "/api/plans/recheck":
                pid = body.get("id")
                focus = body.get("focus") if isinstance(body.get("focus"), dict) else None
                plan, added, ai_error = core.recheck_plan(pid, model=body.get("model"), focus=focus)
                self._json(200, {"ok": True, "plan": plan, "added": added, "aiError": ai_error})
                return
            if path == "/api/plans/change":
                plan, added, ai_error = core.review_change(body.get("id"), body.get("summary") or "", model=body.get("model"))
                self._json(200, {"ok": True, "plan": plan, "added": added, "aiError": ai_error})
                return
            if path == "/api/ai/continue":
                sug = core.suggest_continue(body.get("id"), body.get("focus") if isinstance(body.get("focus"), dict) else None, body.get("mode") or "serial")
                self._json(200, {"ok": True, "suggestions": sug})
                return
            if path == "/api/sessions/list":
                self._json(200, {"ok": True, "sessions": core.list_sessions(body.get("query") or "", body.get("limit") or 60)})
                return
            if path == "/api/sessions/candidates":
                self._json(200, core.candidates(body.get("query") or "", bool(body.get("refresh"))))
                return
            if path == "/api/sessions/scan":
                import time as _t
                t0 = _t.time()
                res = core.scan_sessions(bool(body.get("refresh")), body.get("query") or "")
                res["durationMs"] = int((_t.time() - t0) * 1000)
                self._json(200, res)
                return
            if path == "/api/ai/draft":
                pl = core.draft_from_sessions(body.get("sessionIds") or [], body.get("language") or "English", body.get("length") or "short")
                self._json(200, {"ok": True, "plan": pl})
                return
            if path == "/api/ai/draft-text":
                pl = core.draft_from_text(body.get("text") or "", body.get("language") or "English", body.get("length") or "short")
                self._json(200, {"ok": True, "plan": pl})
                return
            if path == "/api/ai/test":
                self._json(200, core.test_key())
                return
            self._json(404, {"ok": False, "error": "not found"})
        except KeyError as e:
            self._json(404, {"ok": False, "error": str(e).strip("'")})
        except Exception as e:
            if os.environ.get("LP_VERBOSE"):
                traceback.print_exc()
            self._json(500, {"ok": False, "error": str(e)[:240]})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    core.init_db()
    servers = []
    for host in HOSTS:
        try:
            srv = Server((host, PORT), Handler)
            servers.append(srv)
            print(f"[lp] listening on http://{host}:{PORT}", flush=True)
        except OSError as e:
            print(f"[lp] could not bind {host}:{PORT} — {e}", flush=True)
    if not servers:
        sys.exit(1)
    print(f"[lp] profile={core.PROFILE_DIR} data={core.DATA_DIR} ai={'on' if core.has_key() else 'off'} version={core.APP_VERSION}", flush=True)
    for srv in servers[:-1]:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        servers[-1].serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        for srv in servers:
            try:
                srv.server_close()
            except Exception:
                pass


if __name__ == "__main__":
    main()
