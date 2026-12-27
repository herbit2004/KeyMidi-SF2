"""Stamp source URLs to keep a deployed HTML file and its scripts in sync."""
from pathlib import Path
import re
import sys
from pwa import generate

version = sys.argv[1]
if not re.fullmatch(r"\d+\.\d+\.\d+", version):
    raise SystemExit("Expected a semantic version")
path = Path(__file__).resolve().parents[1] / "index.html"
src = path.read_text(encoding="utf8")
src = re.sub(r'(<meta name="version" content=")[^"]+', lambda m: m[1]+version, src)
src = re.sub(r'title="KeyMidi SF2 [\d.]+"', 'title="KeyMidi SF2 '+version+'"', src)
src = re.sub(r'((?:href="style\.css|src="js/[^"]+?\.js))(?:\?[^"]*)?"', lambda m: m[1]+'?v='+version+'"', src)
path.write_text(src, encoding="utf8")
generate()
