"""In-memory SMF conversion audit. Print only counts, never names or MIDI bytes."""
import argparse
from base64 import b64decode
from collections import Counter, defaultdict
import json
from pathlib import Path
import runpy
import subprocess

api = runpy.run_path(str(Path(__file__).with_name("midi-audit.py")))
decode, pair_events, META = api["decode"], api["pair_events"], api["META"]

BRIDGE = r"""
const fs=require('node:fs'),path=require('node:path'),dir=path.resolve(process.argv[1],'js');
const P=global.Project=require(path.join(dir,'project')),M=require(path.join(dir,'midi'));
const bytes=Uint8Array.from(fs.readFileSync(0)),read=b=>M.read(b.buffer,'Audit').project;
const p=read(bytes),source=M.exchange(p),risk=M.overlaps(source);
if(risk&&!risk.canIsolate)throw Error('No safe channel allocation');
const plan=risk?M.isolate(source,risk):source;
if(M.overlaps(plan))throw Error('Pairing unresolved');
const flat=M.write(plan.project,0),copy=read(flat);
const disk=P.parse(JSON.parse(P.json(copy))),split=M.write(disk,1),again=M.write(read(split),0);
const names=new Map(),parts=plan.project.tracks.filter(t=>t.name?.trim()&&t.notes.length);
const bus=t=>(t.midiPort||0)*16+t.channel;
for(const t of parts){
  if(!names.has(bus(t)))names.set(bus(t),new Set());
  names.get(bus(t)).add(t.name);
}
const unique=parts.filter(t=>names.get(bus(t)).size===1);
const mismatch=q=>unique.filter(t=>!q.tracks.some(u=>u.notes.length&&bus(t)===bus(u)&&t.patch===u.patch&&t.name===u.name)).length;
const encode=data=>Buffer.from(data).toString('base64');
process.stdout.write(JSON.stringify({flat:encode(flat),again:encode(again),routes:risk?.routes||[],
  sourceExact:Buffer.from(M.write(source.project,bytes[9])).equals(bytes),
  projectExact:Buffer.from(M.write(disk,0)).equals(flat),parts:unique.length,
  changed:mismatch(copy),switched:mismatch(read(again))}));
"""


def labels(file):
    """Decode FF20 independently. Per-track prefixes end on channel voice."""
    prefix, names, instruments, sounding = {}, defaultdict(list), defaultdict(set), defaultdict(set)
    for e in file.events:
        if e.code < 240:
            prefix.pop(e.track, None)
            if e.normalized >> 4 == 9:
                sounding[e.track].add(e.code & 15)
        if e.code == META+32 and len(e.data) == 1:
            prefix[e.track] = e.data[0]
        if e.code == META+3:
            names[e.track].append(e.data)
        if e.code == META+4:
            instruments[prefix.get(e.track)].add(e.data)
    return names, instruments, sounding


def check(raw, editor):
    src = decode(raw)
    # This audit deliberately compares a single port. Separate ports can
    # repeat the same channel number and require explicit routing choices.
    buses = {e.data for e in src.events if e.code in (META+9, META+33)}
    if len(buses) > 1:
        raise ValueError("multi-port files require an explicit routing review")
    job = subprocess.run(["node", "-e", BRIDGE, str(editor)], input=raw, timeout=120,
                         stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if job.returncode:
        raise ValueError("editor projection failed")
    data = json.loads(job.stdout)
    flat, again = (decode(b64decode(data[k])) for k in ("flat", "again"))
    names, descriptions, sounding = labels(src)
    destinations = {(r["id"], r["from"]): r["to"] for r in data["routes"]}
    remap = {r["to"]: r["from"] for r in data["routes"]}
    expected = defaultdict(set)
    for tr, channels in sounding.items():
        if not tr or len(names[tr]) != 1 or not names[tr][0].strip():
            continue
        for ch in channels:
            expected[destinations.get((tr, ch), ch)].add(names[tr][0])
    raw_names = {ch: next(iter(values)) for ch, values in expected.items() if len(values) == 1}
    checks = Counter(files=1, source_byte_exact=int(data["sourceExact"]), project_byte_exact=int(data["projectExact"]),
                     spare_channels=len(remap), named_parts=data["parts"], changed_parts=data["changed"],
                     changed_after_switch=data["switched"], raw_channel_labels=len(raw_names))
    original = pair_events(src.events)
    for key, output in (("merged", flat), ("switched", again)):
        titles, labels_by_channel, _ = labels(output)
        checks[key+"_title_changes"] += int(titles[0] != names[0])
        checks[key+"_wrong_channel_labels"] += sum(
            value not in labels_by_channel[ch] for ch, value in raw_names.items())
        checks[key+"_lost_instrument_payloads"] += len(
            set().union(*descriptions.values()) - set().union(*labels_by_channel.values()))
        actual = pair_events(output.events, prefer_track=False)
        for field in ("pairs", "patch_at_attack", "control_at_attack", "pedal_at_release"):
            restored = Counter()
            for (at, bus, *tail), n in actual[field].items():
                if isinstance(bus, tuple):
                    port, ch = bus
                    bus = (port, remap.get(ch, ch))
                else:
                    bus = remap.get(bus, bus)
                restored[(at, bus, *tail)] += n
            checks[key+"_"+field+"_changes"] += int(restored != original[field])
    return checks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--editor", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    totals = Counter()
    for item in args.files:
        for path in sorted(item.iterdir()) if item.is_dir() else [item]:
            if not path.is_file() or path.suffix.lower() not in (".mid", ".midi"):
                continue
            try:
                totals.update(check(path.read_bytes(), args.editor))
            except (ValueError, OSError, subprocess.SubprocessError):
                totals["unverified_files"] += 1
    print(json.dumps(dict(sorted(totals.items())), indent=2))
    exact = totals["source_byte_exact"] == totals["project_byte_exact"] == totals["files"]
    allowed = ("files", "source_byte_exact", "project_byte_exact", "spare_channels", "named_parts", "raw_channel_labels")
    return int(not exact or not totals["files"] or any(v for k, v in totals.items() if k not in allowed))


if __name__ == "__main__":
    raise SystemExit(main())
