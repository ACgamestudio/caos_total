#!/usr/bin/env python3
"""Gera caos-total-single.html (tudo embutido em um unico arquivo) a partir dos arquivos do projeto."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'style.css').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '\n</style>')
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', '')
icon = (root / 'icon.svg').read_text(encoding='utf-8').replace('\n', '')
import urllib.parse
html = html.replace('href="icon.svg"', 'href="data:image/svg+xml,' + urllib.parse.quote(icon) + '"')
def inline(m):
    src = m.group(1)
    js = (root / src).read_text(encoding='utf-8').replace('</script', '<\\/script')
    return '<script>\n' + js + '\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', inline, html)
(root / 'caos-total-single.html').write_text(html, encoding='utf-8')
print('ok', len(html) // 1024, 'KB')
