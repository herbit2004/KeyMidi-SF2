"""Check real edits against independent SMF decoding. No music files are written."""
import argparse
from base64 import b64decode
from collections import Counter
from dataclasses import replace
import json
from pathlib import Path
import runpy
import subprocess
import sys

api = runpy.run_path(str(Path(__file__).with_name("midi-audit.py")))
decode = api["decode"]
BRIDGE = r"""
const fs=require('node:fs'),path=require('node:path'),dir=path.resolve(process.argv[1],'js');
const P=global.Project=require(path.join(dir,'project'));
const M=global.Midi=require(path.join(dir,'midi'));
const Session=require(path.join(dir,'session'));
const input=Uint8Array.from(fs.readFileSync(0)),requests=JSON.parse(process.argv[2]);
const p=M.read(input.buffer,'Audit').project;
const s=new Session({silence(){}},()=>{},()=>{},p);
const at=b=>Math.round((p.smf?.division?P.clock(p).seconds(b):b)*requests.scale);
for(const r of requests.edits){
  const rows=p.tracks.filter(t=>t.channel===(r.status&15)&&t.midiSource===r.track);
  const notes=r.status>>4===9,items=rows.flatMap(t=>notes?t.notes:t.events);
  const item=items.find(e=>{
    if(notes)return at(e.startTime)===r.tick&&e.midiNote===r.data[0]&&e.velocity===r.data[1];
    const [status,...bytes]=P.events.bytes(e,r.status&15);
    return at(e.beat)===r.tick&&status===r.status&&String(bytes)===String(r.data);
  });
  if(!item)throw Error('Editable message missing from its source track');
  item[notes?'velocity':'value']=r.value;
}
s.commit();
const save=object=>M.write(M.exchange(object).project,input[9]);
const edited=save(p);
s.history();
const restored=Buffer.from(save(s.p)).equals(input);
s.history(true);
const redo=Buffer.from(save(s.p)).equals(edited);
const disk=P.parse(JSON.parse(P.json(s.p)));
const reopen=Buffer.from(save(disk)).equals(edited);
const plan=M.exchange(disk),risk=M.overlaps(plan);
const result={restored,redo,reopen,edited:Buffer.from(edited).toString('base64')};
if(risk?.canIsolate){
  const next=M.isolate(plan,risk);
  if(M.overlaps(next))throw Error('Unresolved collision');
  result.spare=Buffer.from(M.write(next.project,0)).toString('base64');
  result.routes=risk.routes;
}
process.stdout.write(JSON.stringify(result));
"""


def check(raw, editor, inspect=None):
    src = decode(raw)
    expected, edits, selected = list(src.events), [], set()
    for i, event in enumerate(src.events):
        kind, data = event.code >> 4, event.data
        if kind == 9 and data[1]:
            old = data[1]
        elif kind == 11 and data[0] in (1, 7, 10, 11, 64, 74, 91, 93):
            old = data[1]
        elif kind == 14:
            old = data[0] + (data[1] << 7) - 8192
        else:
            continue
        cat = api["category"](event.code, data)
        if cat in selected:
            continue
        selected.add(cat)
        value = old + (1 if old < (8191 if kind == 14 else 127) else -1)
        new = bytes([(value + 8192) & 127, (value + 8192) >> 7]) if kind == 14 else bytes([data[0], value])
        expected[i] = replace(event, data=new)
        edits.append(dict(track=event.track, tick=int(event.at*src.scale), status=event.code,
                          data=list(data), value=value))
    if not edits:
        raise ValueError("no suitable note or controller")
    spec = json.dumps(dict(scale=float(src.scale), edits=edits))
    job = subprocess.run(["node", "-e", BRIDGE, str(editor), spec], input=raw,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    if job.returncode:
        lines = job.stderr.decode(errors="replace").splitlines()
        raise ValueError(next((s for s in lines if "Error:" in s), "Node test failed"))
    got = json.loads(job.stdout)
    for key in ("restored", "redo", "reopen"):
        if not got[key]:
            raise ValueError("byte comparison failed for " + key)
    edited = b64decode(got["edited"])
    written = decode(edited)
    if (written.fmt, written.division, written.tracks, written.extra) != (src.fmt, src.division, src.tracks, src.extra):
        raise ValueError("header, routing or extensions changed")
    if written.events != expected:
        count = sum(a != b for a, b in zip(written.events, expected)) + abs(len(written.events)-len(expected))
        raise ValueError(f"{count} unexpected message positions or values")
    if "spare" in got:
        converted = decode(b64decode(got["spare"]))
        # Normalize only the new channel numbers, after FIFO pairing. A channel
        # clone must still have identical attacks, release times and controllers.
        remap = {r["to"]: r["from"] for r in got["routes"]}
        source = api["pair_events"](expected)
        flat = api["pair_events"](converted.events)
        for key in ("pairs", "patch_at_attack", "control_at_attack", "pedal_at_release"):
            restored = Counter()
            for (at, ch, *rest), count in flat[key].items():
                restored[(at, remap.get(ch, ch), *rest)] += count
            if restored != source[key]:
                raise ValueError("isolated merge mismatch in " + key)
    result = dict(messages=len(expected), changes=sorted(selected), isolated=len(got.get("routes", [])))
    if inspect:
        result["source"] = inspect(raw, src)
        result["edited"] = inspect(edited, written)
        if "spare" in got:
            result["spare"] = inspect(b64decode(got["spare"]), converted)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", type=Path, nargs="+")
    parser.add_argument("--editor", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--as-zero", action="store_true")
    args = parser.parse_args()
    inputs = [x for path in args.files for x in (sorted(path.iterdir()) if path.is_dir() else [path])
              if x.is_file() and x.suffix.lower() in (".mid", ".midi")]
    rows = []
    for file in inputs:
        try:
            raw = file.read_bytes()
            if args.as_zero:
                raw = api["merge_as_zero"](decode(raw))
            rows.append(dict(file=file.name, **check(raw, args.editor)))
        except (OSError, ValueError, subprocess.SubprocessError) as exc:
            rows.append(dict(file=file.name, error=str(exc)))
    print(json.dumps(rows, ensure_ascii=False, indent=2))
    return int(not rows or any("error" in r for r in rows))


if __name__ == "__main__":
    sys.exit(main())
