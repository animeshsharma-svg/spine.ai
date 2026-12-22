# PUT SCREENSHOTS INSIDE GOOGLE SHEET CELLS: serves one folder of pictures on 127.0.0.1 with the headers a browser page
# needs to fetch them (CORS + private network), so the Google Sheets page open in the in-app browser can load each picture
# and place it in a cell. Read-only; stop it when done.
#   python3 picture-server.py <folder> <port>      → http://127.0.0.1:<port>/<file>.png
import http.server, sys
ROOT, PORT = sys.argv[1], int(sys.argv[2])
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Allow-Headers", "*"); self.send_header("Cache-Control", "no-store"); super().end_headers()
    def do_OPTIONS(self): self.send_response(204); self.end_headers()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
