"""Package the local app, both license texts, and the unmodified SF2 as one HTML."""
from base64 import b64encode, b64decode
from hashlib import sha256
from html import escape
from urllib.parse import quote
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "local" / "KeyMidi-SF2.html"
BANK_HASH = "c5378b62028c920cb11e4803327983fee2f2cdff5dc89c708e39da417e51c854"


def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def inline(match):
    source = read(match.group(1).split("?", 1)[0])
    source = re.sub(r"(?m)^//# sourceMappingURL=.+$", "", source)
    return "<script>\n" + source.replace("</script", r"<\/script") + "\n</script>"


def build():
    data = (ROOT / "assets" / "TimGM6mb.sf2").read_bytes()
    if sha256(data).hexdigest() != BANK_HASH:
        raise ValueError("Unexpected SF2. Check the bundled file and its license.")
    embedded = '<script type="application/octet-stream" id="inlineBank">' + b64encode(data).decode("ascii") + "</script>"
    for name, file in [("bankLicense", "GPL-2.0.txt"), ("tonalLicense", "Tonal-LICENSE.txt")]:
        embedded += '\n<template id="' + name + '">' + escape(read("assets/" + file)) + "</template>"
    source = read("index.html")
    icon = quote(read("assets/keymidi.svg").strip())
    source = source.replace('href="assets/keymidi.svg"', f'href="data:image/svg+xml,{icon}"')
    source = re.sub(r'<link rel="stylesheet" href="((?:style|appearance)\.css)[^"]*">', lambda match: "<style>\n" + read(match.group(1)) + "\n</style>", source)
    source = re.sub(r'<script src="([^"]+)"></script>', inline, source)
    source = source.replace("<body>", "<body>\n" + embedded)
    # The bank and any future </script> inside code must survive HTML parsing.
    assert '<script src="' not in source and 'rel="stylesheet"' not in source
    payload = re.search(r'id="inlineBank">([^<]+)</script>', source)
    assert payload and b64decode(payload[1], validate=True) == data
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
