"""Local preview server for Chuanmen.

Same as `python -m http.server`, but tells the browser not to cache, so every edit shows up on refresh.
Also answers POST /api/read-room (room photo -> room plan with Claude), see read_room.py.
Usage:  python serve.py            (port 5175)
        python serve.py 5180       (another port)
"""
import http.server
import json
import os
import sys

import read_room


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        if self.path != "/api/read-room":
            return self.send_error(404)
        # JSON only: other websites open in this browser cannot send that here, so they cannot spend the AI budget
        if self.headers.get_content_type() != "application/json":
            return self.send_error(415)
        n = int(self.headers.get("Content-Length") or 0)
        if n > 3_000_000:
            status, out = 413, {"error": "bad_image"}
        else:
            try:
                status, out = read_room.handle(json.loads(self.rfile.read(n)))
            except ValueError:
                status, out = 400, {"error": "bad_request"}
        data = json.dumps(out).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5175
    print(f"Chuanmen: http://localhost:{port}/   (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), NoCacheHandler).serve_forever()
