"""Regenerate Cloudflare Pages script hashes after changing inline page scripts."""
import base64
import hashlib
from html.parser import HTMLParser
from pathlib import Path
import sys

root = Path(__file__).resolve().parent
# Inline homepage styles so partial stylesheet loads cannot break the layout.

import re

home = root / "index.html"
html = home.read_text(encoding="utf-8")
preview = base64.b64encode((root / "images/fresh-preview.webp").read_bytes()).decode()
for name in ("site", "ramjicart", "fresh"):
    css = (root / "css" / (name + ".css")).read_text(encoding="utf-8").rstrip()
    css = css.replace("../images/", "images/")
    if name == "fresh":
        css = '#fresh {--food-preview:url("data:image/webp;base64,' + preview + '")}\n' + css
    block = f'<style data-home-css="{name}">\n{css}\n</style>'
    pattern = rf'<style data-home-css="{name}">.*?</style>|<link rel="stylesheet" href="css/{name}\.css">'
    html, count = re.subn(pattern, lambda match: block, html, flags=re.S)
    if count != 1:
        raise ValueError("Missing or repeated homepage CSS block " + name)
if html != home.read_text(encoding="utf-8"):
    if "--check" in sys.argv:
        raise SystemExit("Run python build_headers.py to sync homepage CSS")
    home.write_text(html, encoding="utf-8", newline="\n")

hashes = set()


class Scripts(HTMLParser):
    inline = False

    def handle_starttag(self, tag, attrs):
        if any(name.startswith("on") for name, value in attrs):
            raise ValueError("Use addEventListener instead of inline event handlers")
        if tag == "script":
            attributes = dict(attrs)
            self.inline = "src" not in attributes and attributes.get("type") != "application/ld+json"

    def handle_endtag(self, tag):
        if tag == "script":
            self.inline = False

    def handle_data(self, data):
        if self.inline:
            digest = hashlib.sha256(data.encode()).digest()
            hashes.add("'sha256-" + base64.b64encode(digest).decode() + "'")


for page in root.glob("*.html"):
    parser = Scripts()
    parser.feed(page.read_text(encoding="utf-8"))
    parser.close()

policy = (
    "  Content-Security-Policy: default-src 'self'; base-uri 'none'; object-src 'none'; "
    "frame-ancestors 'none'; script-src 'self' https://www.gstatic.com https://apis.google.com "
    "https://www.googletagmanager.com https://sdk.cashfree.com https://pagead2.googlesyndication.com "
    + " ".join(sorted(hashes)) +
    "; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; "
    "img-src 'self' data: blob: https:; connect-src 'self' https:; worker-src 'self' blob:; "
    "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://*.cashfree.com "
    "https://*.doubleclick.net https://*.googlesyndication.com https://www.google.com; media-src 'self' blob: data:"
)
if len(policy) >= 2000:
    raise ValueError("Split out additional inline scripts before rebuilding headers")
file = root / "_headers"
lines = file.read_text(encoding="utf-8").splitlines()
lines = [line for line in lines if not line.startswith("  Content-Security-Policy:")]
lines.insert(lines.index("/*") + 1, policy)
output = "\n".join(lines) + "\n"
if "--check" in sys.argv:
    if file.read_text(encoding="utf-8") != output:
        raise SystemExit("Run python build_headers.py to update the script hashes")
else:
    file.write_text(output, encoding="utf-8", newline="\n")
print(len(hashes), "inline script hashes checked")
