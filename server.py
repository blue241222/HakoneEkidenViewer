#!/usr/bin/env python3
"""
箱根駅伝 観戦セカンドスクリーン用 開発・プレビューサーバー
- 静的ファイル配信に加え、国土地理院タイル（淡色地図・航空写真）を
  同一オリジン (/tiles/gsi_pale/..., /tiles/gsi_photo/...) でキャッシュ中継し、
  プレビュー環境・スマホ環境でも確実に国土地理院地図が表示されるようにする。
"""
import http.server
import os
import re
import socketserver
import urllib.request
import urllib.error

PORT = 8765
TILE_PATTERNS = {
    "gsi_pale": (
        re.compile(r"^/tiles/gsi_pale/(\d+)/(\d+)/(\d+)\.png$"),
        "https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png",
        "image/png",
    ),
    "gsi_photo": (
        re.compile(r"^/tiles/gsi_photo/(\d+)/(\d+)/(\d+)\.jpg$"),
        "https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg",
        "image/jpeg",
    ),
    "osm": (
        re.compile(r"^/tiles/osm/(\d+)/(\d+)/(\d+)\.png$"),
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
        "image/png",
    ),
}
TILE_CACHE = {}


class HakoneHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        path_only = self.path.split("?", 1)[0]

        for key, (pattern, url_tpl, content_type) in TILE_PATTERNS.items():
            m = pattern.match(path_only)
            if m:
                z, x, y = m.groups()
                cache_key = f"{key}/{z}/{x}/{y}"
                data = TILE_CACHE.get(cache_key)
                if data is None:
                    target_url = url_tpl.format(z=z, x=x, y=y)
                    req = urllib.request.Request(
                        target_url,
                        headers={"User-Agent": "HakoneEkidenViewer/1.0"},
                    )
                    try:
                        with urllib.request.urlopen(req, timeout=8) as resp:
                            data = resp.read()
                            if len(TILE_CACHE) < 600:
                                TILE_CACHE[cache_key] = data
                    except Exception:
                        self.send_response(404)
                        self.end_headers()
                        return

                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "public, max-age=86400")
                self.end_headers()
                self.wfile.write(data)
                return

        super().do_GET()

    def log_message(self, format, *args):
        # 静音ログ
        pass


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    with ThreadingHTTPServer(("127.0.0.1", PORT), HakoneHandler) as httpd:
        print(f"Serving Hakone Ekiden Viewer with GSI tile proxy on http://127.0.0.1:{PORT}", flush=True)
        httpd.serve_forever()
