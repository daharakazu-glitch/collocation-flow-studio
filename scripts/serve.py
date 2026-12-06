#!/usr/bin/env python3
"""Resilient local HTTP server for Collocation Flow Studio (immune to BrokenPipeError across restarts)."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8768


class SafeHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        try:
            super().log_message(fmt, *args)
        except BrokenPipeError:
            pass


if __name__ == "__main__":
    handler = partial(SafeHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", PORT), handler)
    print(f"Serving Collocation Flow Studio at http://localhost:{PORT}/", flush=True)
    server.serve_forever()
