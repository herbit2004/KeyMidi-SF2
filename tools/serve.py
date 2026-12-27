"""Local development preview. Never exposes the workspace via external interfaces."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import os
import sys

class Static(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json", ".js": "text/javascript"}

    def log_request(self, code="-", size="-"):
        if int(code) >= 400:
            super().log_request(code, size)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

class Preview(ThreadingHTTPServer):
    request_queue_size = 64

if __name__ == "__main__":
    os.chdir(Path(__file__).resolve().parents[1])
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    with Preview(("127.0.0.1", port), Static) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
