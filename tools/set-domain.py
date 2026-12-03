#!/usr/bin/env python3
"""Replace the placeholder domain in canonical/OG tags, sitemap and robots.txt.
Usage:  python3 tools/set-domain.py https://sketchly-yourname.web.app"""
import sys, pathlib
if len(sys.argv) != 2 or not sys.argv[1].startswith("http"):
    sys.exit("Usage: python3 tools/set-domain.py https://your-domain")
new = sys.argv[1].rstrip("/")
root = pathlib.Path(__file__).resolve().parent.parent
n = 0
for p in list(root.glob("*.html")) + [root / "sitemap.xml", root / "robots.txt"]:
    t = p.read_text(encoding="utf-8")
    if "https://YOUR-DOMAIN.example" in t:
        p.write_text(t.replace("https://YOUR-DOMAIN.example", new), encoding="utf-8"); n += 1
print(f"Updated {n} files to {new}")
