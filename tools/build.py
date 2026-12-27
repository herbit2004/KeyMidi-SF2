"""Package the local app, its license texts, projects and SoundFonts as one HTML."""
from base64 import b64encode, b64decode
from pwa import generate, songs, BANK, ENSEMBLE
from html import escape
from urllib.parse import quote
from pathlib import Path
import re
import json

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "local" / "KeyMidi-SF2.html"


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def inline(match):
    source = read(match.group(1).split("?", 1)[0])
    source = re.sub(r"(?m)^//# sourceMappingURL=.+$", "", source)
    path = escape(match.group(1).split("?", 1)[0])
    return f'<script data-km-source="{path}">\n' + source.replace("</script", r"<\/script") + "\n</script>"


def build():
    generate()
    embedded = ""
    banks = {"inlineBank": BANK, "inlineEnsemble": ENSEMBLE}
    for tag, path in banks.items():
        data = (ROOT / path).read_bytes()
        embedded += f'<script type="application/octet-stream" id="{tag}">' + b64encode(data).decode("ascii") + "</script>"
    for name, file in [("bankLicense", "GPL-2.0.txt"), ("tonalLicense", "Tonal-LICENSE.txt"),
                       ("ensembleLicense", "FluidR3-LICENSE.txt")]:
        embedded += '\n<template id="' + name + '">' + escape(read("assets/" + file)) + "</template>"
    # Embed a snapshot of the same data-only shelf as Pages. Parse only
    # the chosen song on startup. Escape markup so titles cannot close tags.
    for name in songs():
        data_path = "songs/" + name
        if name.lower().endswith(".json"):
            kind = "application/json"
            payload = read(data_path).replace("<", r"\u003c")
            json.loads(payload)
        else:
            kind = "audio/midi"
            payload = b64encode((ROOT / data_path).read_bytes()).decode("ascii")
        embedded += f'\n<script type="{kind}" id="score-{name}">{payload}</script>'
    source = read("index.html")
    source = re.sub(r'<link rel="(?:manifest|apple-touch-icon)"[^>]*>\s*', "", source)
    icon = quote(read("assets/keymidi.svg").strip())
    source = source.replace('href="assets/keymidi.svg"', f'href="data:image/svg+xml,{icon}"')
    source = re.sub(r'<link rel="stylesheet" href="style\.css[^"]*">', lambda _: "<style>\n" + read("style.css") + "\n</style>", source)
    source = re.sub(r'<script src="([^"]+)"></script>', inline, source)
    source = source.replace("<body>", "<body>\n" + embedded)
    # The bank and any future </script> inside code must survive HTML parsing.
    assert '<script src="' not in source and 'rel="stylesheet"' not in source
    for tag, path in banks.items():
        payload = re.search(f'id="{tag}">([^<]+)</script>', source)
        assert payload and b64decode(payload[1], validate=True) == (ROOT / path).read_bytes()
    OUT.parent.mkdir(exist_ok=True)
    temp = OUT.with_suffix(".tmp")
    temp.write_text(source, encoding="utf-8")
    temp.replace(OUT)
    # Optional local launch path. A plain source checkout can still open a
    # SoundFont through the file picker if there is no generated bundle.
    (OUT.parent / "open.js").write_text("location.replace('local/KeyMidi-SF2.html');\n", encoding="utf-8")
    print(f"{OUT} ({OUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build()
