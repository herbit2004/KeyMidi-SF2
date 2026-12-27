"""Build the offline allowlist from the released page, never by walking the checkout."""
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ASSETS = "js/offline-assets.js"
BANK = "assets/TimGM6mb.sf2"
ENSEMBLE = "assets/KeyMidi-Ensemble.sf2"
ENSEMBLE_HASH = "b6bacb862e1d0b69b5f82c8ff53d0a8d10d4dd71e3a6b7304d82d21e853ad54f"
BANK_HASH = "c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854"


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.version = None
        self.urls = []

    def handle_starttag(self, tag, attrs):
        row = dict(attrs)
        if tag == "meta" and row.get("name") == "version":
            self.version = row.get("content")
        if tag == "script" and row.get("src"):
            self.urls.append(row["src"])
        if tag == "link" and row.get("rel") in ("stylesheet", "manifest", "icon", "apple-touch-icon"):
            self.urls.append(row["href"])


def raw(name):
    path = ROOT / name
    if path.resolve() != path:
        raise ValueError("Offline assets must not be symlinks: " + name)
    return path.read_bytes()


def entry(url):
    source = raw(urlsplit(url).path)
    return [url, len(source), sha256(source).hexdigest()]


def songs():
    catalog = json.loads(raw("songs/index.json"))
    files = list(dict.fromkeys(row["file"] for row in catalog))
    for name in files:
        if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]*\.(?:json|midi?)", name) or name.lower() == "index.json":
            raise ValueError("Invalid score filename")
    return ["index.json"] + files


def assets():
    page = Page()
    page.feed(raw("index.html").decode("utf8"))
    if not re.fullmatch(r"\d+\.\d+\.\d+", page.version or ""):
        raise ValueError("Expected a semantic page version")
    metadata = ASSETS + "?v=" + page.version
    for url in page.urls:
        if re.fullmatch(r"(?:js/[A-Za-z0-9_-]+\.js|style\.css)\?v=" + re.escape(page.version), url):
            continue
        if url not in ("manifest.webmanifest", "assets/keymidi.svg", "assets/tonal.min.js", "assets/keymidi-180.png"):
            raise ValueError("Unexpected public URL or stale version: " + url)
    if metadata not in page.urls or "manifest.webmanifest" not in page.urls:
        raise ValueError("Missing PWA links")
    manifest = json.loads(raw("manifest.webmanifest"))
    if any(manifest[k] != "./" for k in ("id", "scope", "start_url")):
        raise ValueError("Keep the install scope relative to this project")
    icons = [item["src"] for item in manifest["icons"]]
    if not all(re.fullmatch(r"assets/keymidi-(?:\d+|maskable)\.png", icon) for icon in icons):
        raise ValueError("Unexpected application icon")
    shell = ["index.html"] + page.urls + icons + ["assets/GPL-2.0.txt", "assets/Tonal-LICENSE.txt", "assets/FluidR3-LICENSE.txt"]
    # The worker already has the map via importScripts and serves the exact
    # same canonical JS if offline. Excluding it breaks the circular hash.
    shell = [entry(url) for url in dict.fromkeys(shell) if url != metadata]
    data = [entry("songs/" + name) for name in songs()] + [entry(ENSEMBLE), entry(BANK)]
    if data[-1][2] != BANK_HASH or data[-2][2] != ENSEMBLE_HASH:
        raise ValueError("Unexpected SF2. Check the bundled file and its license.")
    return dict(version=page.version, metadata=metadata, shell=shell, data=data)


def generate(check=False):
    pack = assets()
    source = "const OfflineAssets=" + json.dumps(pack, separators=(",", ":")) + ";\n"
    # Older installed workers always serve their cached app at / and
    # /index.html, even for new deep links. A second *path* lets users
    # open the current build without closing a recording in another tab.
    for name, data in [(ASSETS, source.encode("utf8")), ("latest.html", raw("index.html"))]:
        target = ROOT / name
        if target.exists() and target.read_bytes() == data:
            continue
        if check:
            raise SystemExit(f"{name} is stale. Run python3 tools/pwa.py.")
        temp = target.with_suffix(".tmp")
        temp.write_bytes(data)
        temp.replace(target)
    return pack


if __name__ == "__main__":
    result = generate(check="--check" in sys.argv)
    print("KeyMidi", result["version"], len(result["shell"]), "shell assets,", len(songs())-1, "songs and two SoundFonts")
