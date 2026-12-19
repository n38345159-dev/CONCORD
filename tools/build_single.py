#!/usr/bin/env python3
"""Build concord.html: index.html with web-backend.js and the Nostr library
inlined, so it works as one downloadable file. Run after changing the app:
    python3 tools/build_single.py
"""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text()
def inline(path):
    js = (root / path).read_text().replace('</script', '<\\/script')
    return '<script>\n' + js + '\n</script>'
for path in ['vendor/nostr.bundle.js', 'web-backend.js']:
    html, n = re.subn(r'<script src="' + re.escape(path) + r'(\?[^"]*)?"></script>', lambda m: inline(path), html)
    assert n == 1, path
html = html.replace('<html lang="en">', '<html lang="en" data-single-file="1">', 1)
(root / 'concord.html').write_text(html)
print('wrote concord.html', len(html) // 1024, 'KB')
