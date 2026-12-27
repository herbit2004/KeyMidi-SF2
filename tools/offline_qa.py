"""Disposable loopback-only browser check. An isolated port and path keep the real editor untouched."""
from collections import Counter
from urllib.parse import urlsplit
import json
import os
import sys

from pwa import ROOT, generate
from serve import Preview, Static

PREFIX = "/keymidi-offline-qa/"
PACK = generate(check=True)
PUBLIC = {urlsplit(item[0]).path for item in PACK["shell"] + PACK["data"]}
PUBLIC.update({"sw.js", "js/offline-assets.js", "js/offline-store.js", "latest.html"})


class QA(Static):
    def log_request(self, code="-", size="-"):
        pass

    def do_POST(self):
        if (self.path != PREFIX + "tests/link" or self.headers.get("Origin") != self.server.origin
                or self.headers.get("Host") != self.server.origin[7:]
                or self.headers.get("X-KeyMidi-QA") not in ("off", "on", "stats")):
            self.send_error(404)
            return
        mode = self.headers["X-KeyMidi-QA"]
        if mode != "stats":
            self.server.blocked = mode == "off"
        data = json.dumps(dict(blocked=self.server.blocked, sent=dict(self.server.sent),
                               missed=dict(self.server.missed))).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_head(self):
        path = urlsplit(self.path).path
        if not path.startswith(PREFIX) or self.headers.get("Host") != self.server.origin[7:]:
            self.send_error(404)
            return
        file = path[len(PREFIX):] or "index.html"
        if file not in PUBLIC and file != "tests/offline.html":
            self.send_error(404)
            return
        if self.server.blocked and file != "tests/offline.html":
            self.server.missed[file] += 1
            self.send_error(503)
            return
        self.server.sent[file] += 1
        self.path = "/" + file
        return super().send_head()


if __name__ == "__main__":
    os.chdir(ROOT)
    with Preview(("127.0.0.1", 0), QA) as server:
        server.blocked = False
        server.origin = f"http://127.0.0.1:{server.server_port}"
        server.sent, server.missed = Counter(), Counter()
        print(server.origin + PREFIX + "tests/offline.html", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
