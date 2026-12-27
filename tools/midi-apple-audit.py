"""Compare external PPQ SMFs against macOS AudioToolbox after real editor changes.

Uses the installed compiler and frameworks. Only the disposable reader
executable goes to a temporary directory. Music stays in memory.
"""
import argparse
from base64 import b64decode
from collections import Counter
import json
from pathlib import Path
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
edit = runpy.run_path(str(ROOT / 'tools/midi-edit-audit.py'))
api = edit["api"]
BRIDGE = r"""
const fs=require("node:fs"),path=require("node:path"),dir=path.join(process.argv[1],"js");
global.Project=require(path.join(dir,"project"));
const M=global.Midi=require(path.join(dir,"midi"));
const X=require(path.join(dir,"midi-export"));
(async()=>{
  const bytes=Uint8Array.from(fs.readFileSync(0)),p=M.read(bytes.buffer,"Check").project;
  const job=X.prepare(p,{mode:"all",type:"1",mix:false,keepSysex:true,separateKeys:true});
  if(!job.view.allowed||job.view.stacked&&!job.view.stacked.active)throw Error("Manual review required");
  process.stdout.write(Buffer.from(await job.write().arrayBuffer()));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
"""


def run(command, data):
    job = subprocess.run(command, input=data, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    if job.returncode:
        raise ValueError(job.stderr.decode(errors="replace").strip()[:200])
    return job.stdout


def native(reader, data, ppq):
    """Read integer ticks from Apple's quarter-note time and duration."""
    notes, controls = Counter(), Counter()
    for line in run([reader, "read", "-"], data).splitlines():
        _, beat, kind, *values = line.split()
        at = round(float(beat) * ppq)
        if kind == b"N":
            notes[(at, *map(int, values[:4]), round(float(values[4]) * ppq))] += 1
        elif kind == b"C":
            controls[(at, *map(int, values))] += 1
    return notes, controls


def compare(reader, data, src):
    # MusicSequence does not expose a port on MIDINoteMessage. Verify
    # port-specific control and pedal ownership separately in the SMF.
    if src.unit != "quarter":
        raise ValueError("AudioToolbox comparison requires PPQ")
    paired = api["pair_events"](src.events)
    notes, controls = Counter(), Counter()
    d = src.division
    for (start, channel, key, velocity, end, release), n in paired["pairs"].items():
        ch = channel[1] if isinstance(channel, tuple) else channel
        notes[(int(start*d), ch, key, velocity, release, int((end-start)*d))] += n
    for e in src.events:
        if 0xa0 <= e.code < 0xf0:
            controls[(int(e.at*d), e.code, e.data[0], e.data[1] if len(e.data) > 1 else 0)] += 1
    before, baseline_cc = native(reader, data, d)
    out = run(["node", "-e", BRIDGE, str(ROOT)], data)
    written = api["decode"](out)
    if written.division != d or written.fmt != 1:
        raise ValueError("Unexpected time base or file layout")
    actual = api["pair_events"](written.events)
    for key, expected in paired.items():
        if actual[key] != expected:
            raise ValueError(f"Changed {key} during key separation")
    after, sent = native(reader, out, d)
    if after != notes or sent != controls:
        raise ValueError("AudioToolbox disagrees with the projected notes or channel messages")
    return dict(notes=sum(notes.values()), controls=sum(controls.values()),
                original_notes_missing=sum((notes-before).values()),
                original_notes_extra=sum((before-notes).values()),
                original_controls_match=baseline_cc == controls, split_matches=True)


SHELF = r"""
const fs=require('node:fs'),path=require('node:path'),root=process.argv[1];
const load=name=>require(path.join(root,"js",name));
global.Project=load("project");
const M=global.Midi=load("midi"),S=load("songbook");
const data=file=>JSON.parse(fs.readFileSync(path.join(root,"songs",file),"utf8"));
const {rows,errors}=S.manifest(data("index.json"));
if(errors.length||!rows.length)throw Error("Bad catalog");
const format=Number(process.argv[2]);
for(const row of rows){
  const input=/\.mid(i)?$/i.test(row.file)?
    Uint8Array.from(fs.readFileSync(path.join(root,"songs",row.file))).buffer:data(row.file);
  const {project}=S.decode(row,input);
  const bytes=M.write(project,format);
  process.stdout.write(row.id+" "+Buffer.from(bytes).toString("base64")+"\n");
}
"""


def library(as_zero):
    """Use the editor's type 0 writer directly, not the audit's merger."""
    data = run(["node", "-e", SHELF, str(ROOT), "0" if as_zero else "1"], b"")
    for line in data.splitlines():
        name, encoded = line.split(b" ", 1)
        yield name.decode(), b64decode(encoded, validate=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", type=Path, nargs="*")
    parser.add_argument("--library", action="store_true", help="Also verify all built-in project exports")
    parser.add_argument("--as-zero", action="store_true")
    args = parser.parse_args()
    if not args.files and not args.library:
        parser.error("provide a file, directory or --library")
    if sys.platform != "darwin":
        parser.error("This optional comparison requires macOS and the installed Apple SDK.")
    rows = []
    with TemporaryDirectory(prefix="keymidi-reader-") as tmp:
        reader = Path(tmp) / "reader"
        subprocess.run(["xcrun", "clang", "-Wall", "-Wextra", "-framework", "AudioToolbox",
                        "-framework", "CoreFoundation", ROOT / "tests/apple-midi.c", "-o", reader], check=True)
        if args.library:
            for name, raw in library(args.as_zero):
                try:
                    row = edit["check"](raw, ROOT, lambda data, src: compare(reader, data, src))
                    rows.append(dict(song=name, **row))
                except (OSError, ValueError, subprocess.SubprocessError) as exc:
                    rows.append(dict(song=name, error=str(exc)))
        for path in args.files:
            for f in sorted(path.iterdir()) if path.is_dir() else [path]:
                if not f.is_file() or f.suffix.lower() not in (".mid", ".midi"):
                    continue
                try:
                    raw = f.read_bytes()
                    if args.as_zero:
                        raw = api["merge_as_zero"](api["decode"](raw))
                    row = edit["check"](raw, ROOT, lambda data, src: compare(reader, data, src))
                    rows.append(dict(file=f.name, **row))
                except (OSError, ValueError, subprocess.SubprocessError) as exc:
                    rows.append(dict(file=f.name, error=str(exc)))
    print(json.dumps(rows, ensure_ascii=False, indent=2))
    return int(not rows or any("error" in row for row in rows))


if __name__ == "__main__":
    sys.exit(main())
