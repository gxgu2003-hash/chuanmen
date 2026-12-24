"""Local preview server for Chuanmen.

Same as `python -m http.server`, but tells the browser not to cache, so every edit shows up on refresh.
Usage:  python serve.py            (port 5175)
        python serve.py 5180       (another port)
"""
import http.server
import os
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5175
    print(f"Chuanmen: http://localhost:{port}/   (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), NoCacheHandler).serve_forever()
