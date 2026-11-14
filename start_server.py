#!/usr/bin/env python3
"""Local-only static server. No package installation required. Python 3.9+."""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import json,os,sys,threading,webbrowser
ROOT=Path(__file__).resolve().parent
PORT=int(os.environ.get('PORT', '3000'))
# package.json is the single source of the version; nothing here hardcodes a release number.
try: APP_VERSION=str(json.loads((ROOT/'package.json').read_text(encoding='utf-8'))['version'])
except Exception: APP_VERSION='unknown'
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def list_directory(self,path):self.send_error(403,'Directory listing disabled')
    def end_headers(self):
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Cache-Control','no-cache')
        self.send_header('X-HSB-App',f'Oral-Exam-Studio-{APP_VERSION}')
        super().end_headers()
if __name__=='__main__':
    try: server=ThreadingHTTPServer(('127.0.0.1',PORT),Handler)
    except OSError as exc:
        print(f'Cannot start on localhost:{PORT}: {exc}\nClose the other process on this port. Do not silently switch ports: browser data is tied to the origin.')
        sys.exit(1)
    print(f'HSB3102E Oral Exam Studio\nOpen http://localhost:{PORT}/\nKeep this window open. Press Ctrl+C to stop.\nData remains in this browser; export a backup after the exam.',flush=True)
    if '--no-browser' not in sys.argv:threading.Timer(0.6,lambda:webbrowser.open(f'http://localhost:{PORT}/')).start()
    try:server.serve_forever()
    except KeyboardInterrupt:print('\nServer stopped. Remember your JSON backup.')
    finally:server.server_close()