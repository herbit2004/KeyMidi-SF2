"""Offline Standard MIDI File event audit. Python standard library, Node for --editor.

Decode both streams independently of the editor. No note data is written to
disk or included in reports. See docs/midi-audit.md for comparison scopes.
"""
from __future__ import annotations

import argparse
from base64 import b64decode
from collections import Counter, defaultdict, deque
from dataclasses import dataclass
from fractions import Fraction
import json
from pathlib import Path
import struct
import subprocess
import sys


def need(ok, why="truncated SMF"):
    if not ok:
        raise ValueError(why)


class Reader:
    def __init__(self, data):
        self.data, self.pos = data, 0

    def more(self):
        return self.pos < len(self.data)

    def read(self, n):
        stop = self.pos + n
        need(0 <= n and stop <= len(self.data))
        self.pos = stop
        return self.data[stop-n:stop]

    def byte(self):
        return self.read(1)[0]

    def chunk(self):
        tag, size = struct.unpack(">4sI", self.read(8))
        return tag, self.read(size)

    def vlq(self):
        val = 0
        for _ in range(4):
            b = self.byte()
            val = (val << 7) | (b & 127)
            if not b & 128:
                return val
        raise ValueError("SMF variable-length quantity exceeds 4 bytes")


# Meta codes are placed above all possible status bytes.
META, EOT, TEMPO, METER, KEY = 0x100, 0x12F, 0x151, 0x158, 0x159
META_NAMES = {
    0: "sequence", 1: "text", 2: "copyright", 3: "track-name", 4: "instrument",
    5: "lyrics", 6: "marker", 7: "cue", 8: "program-name", 9: "device-name",
    0x20: "channel-prefix", 0x21: "port", 0x2F: "end", 0x51: "tempo",
    0x54: "SMPTE-offset", 0x58: "meter", 0x59: "key", 0x7F: "sequencer",
}
CHANNEL = {8: "off", 9: "on", 10: "poly-pressure", 11: "cc",
           12: "program", 13: "channel-pressure", 14: "bend"}


def category(code, data):
    if code >= META:
        m = code - META
        return f"FF{m:02X}." + META_NAMES.get(m, "unknown")
    if code >= 240:
        return f"{code:02X}.system-exclusive"
    if code >> 4 == 11:
        return f"cc{data[0]}"
    if code >> 4 == 9 and not data[1]:
        return "zero-on"
    return CHANNEL[code >> 4]


@dataclass(frozen=True)
class Event:
    at: Fraction
    track: int
    code: int
    data: bytes

    @property
    def normalized(self):
        return self.code-16 if self.code >> 4 == 9 and not self.data[1] else self.code

    @property
    def canonical(self):
        return self.at, self.normalized, self.data


@dataclass
class File:
    fmt: int
    tracks: int
    division: int
    events: list[Event]
    extra: tuple
    unit: str
    scale: Fraction

    def summary(self):
        counts = Counter(category(e.code, e.data) for e in self.events)
        return dict(format=self.fmt, tracks=self.tracks, division=self.division,
                    unit=self.unit, end=str(self.events[-1].at), messages=len(self.events),
                    channels=len({e.code & 15 for e in self.events if e.code < 240}),
                    inventory=dict(sorted(counts.items())))


def decode(raw):
    reader = Reader(raw)
    tag, head = reader.chunk()
    need(tag == b"MThd" and len(head) >= 6, "missing SMF header")
    fmt, ntracks, division = struct.unpack_from(">HHH", head)
    need(fmt in (0, 1) and ntracks and (fmt or ntracks == 1), "expected SMF 0 or 1")
    need(division, "zero division")
    if division & 0x8000:
        rate, sub = 256 - (division >> 8), division & 255
        need(rate in (24, 25, 29, 30) and sub, "invalid SMPTE division")
        scale, unit = sub * (Fraction(30000, 1001) if rate == 29 else Fraction(rate)), "second"
    else:
        scale, unit = Fraction(division), "quarter"
    times = {}
    events, extra, track = [], [], 0
    if len(head) > 6:
        extra.append((0, tag, head[6:]))
    while reader.more():
        tag, chunk = reader.chunk()
        if tag != b"MTrk":
            extra.append((track, tag, chunk))
            continue
        r, tick, running, ended = Reader(chunk), 0, None, False
        while r.more():
            tick += r.vlq()
            if tick not in times:
                times[tick] = tick / scale
            code, lead = r.byte(), b""
            if code < 128:
                need(running is not None, f"track {track+1} has no running status")
                code, lead = running, bytes([code])
            running = code if code < 240 else None
            if code < 240:
                size = 1 if code >> 4 in (12, 13) else 2
                payload = lead + r.read(size-len(lead))
                need(max(payload) < 128, "invalid channel data byte")
            elif code == 255:
                code = META + r.byte()
                payload = r.read(r.vlq())
                if code == EOT:
                    need(not payload and not r.more(), "invalid or nonfinal End of Track")
                    ended = True
                if code == TEMPO:
                    need(len(payload) == 3 and any(payload), "invalid tempo")
            elif code in (240, 247):
                payload = r.read(r.vlq())
            else:
                raise ValueError(f"unexpected status {code:02X}")
            events.append(Event(times[tick], track, code, payload))
        need(ended, f"track {track+1} has no End of Track")
        track += 1
    need(track == ntracks, f"declared {ntracks} tracks but found {track}")
    # Stable ordering across equal ticks uses the original chunk and event order.
    events.sort(key=lambda e: e.at)
    return File(fmt, ntracks, division, events, tuple(extra), unit, scale)


def vlq(value):
    need(0 <= value <= 0x0FFFFFFF, "delta outside SMF range")
    out = [value & 127]
    while value > 127:
        value >>= 7
        out.append(128 | (value & 127))
    return bytes(reversed(out))


def merge_as_zero(smf):
    """Build a type 0 *input* in memory with no editor code or event rewriting."""
    data = bytearray()
    last = 0
    for e in smf.events:
        if e.code == EOT:
            continue
        tick = int(e.at * smf.scale)
        data.extend(vlq(tick-last))
        last = tick
        if e.code >= META:
            data.extend((255, e.code-META))
        else:
            data.append(e.code)
        if e.code >= 240:
            data.extend(vlq(len(e.data)))
        data.extend(e.data)
    data.extend(vlq(int(smf.events[-1].at*smf.scale)-last))
    data.extend(b"\xff\x2f\x00")
    return struct.pack(">4sIHHH4sI", b"MThd", 6, 0, 1, smf.division,
                       b"MTrk", len(data)) + data


def delta(a, b):
    removed, added = a-b, b-a
    if not removed and not added:
        return None
    out = dict(missing=sum(removed.values()), added=sum(added.values()))
    for k, values in (("missing", removed), ("added", added)):
        if values:
            out["first_"+k] = str(min(x[0] for x in values))
    return out


def by_kind(a, b):
    changes = {}
    for sign, items in (("missing", a-b), ("added", b-a)):
        for (at, code, data), n in items.items():
            detail = changes.setdefault(category(code, data), dict(missing=0, added=0))
            detail[sign] += n
            key = "first_"+sign
            detail[key] = min(at, detail.get(key, at))
    return {k: {label: str(v) if isinstance(v, Fraction) else v for label, v in d.items()}
            for k, d in sorted(changes.items())}


def common_order(a, b):
    """Count changed tie groups over common occurrences only. Insertions are separate."""
    count, first = 0, None
    for key, left in a.items():
        right = b.get(key)
        if not right or left == right:
            continue
        def retained(seq, allowance):
            for x in seq:
                if allowance[x]:
                    allowance[x] -= 1
                    yield x
        if list(retained(left, Counter(right))) != list(retained(right, Counter(left))):
            count += 1
            if first is None:
                first = key
    if count:
        return {"groups": count, "first": str(first[0]),
                **({"channel": first[1]+1} if len(first) > 1 else {})}


# Explicitly call only the local, trusted SMF read/project/write boundary.
# Base64 separates binary results from metadata. Everything stays in pipes.
BRIDGE = r"""
const path=require('node:path'),fs=require('node:fs');
const dir=path.resolve(process.argv[1],'js');
global.Project=require(path.join(dir,'project.js'));
global.Midi=require(path.join(dir,'midi.js'));
const original=Uint8Array.from(fs.readFileSync(0));
const result=[];
for (const via of process.argv[2].split(',')) {
  const input=Midi.read(original.buffer,'Audit');
  const p=via==='json'?Project.parse(JSON.parse(Project.json(input.project))):input.project;
  for(const f of process.argv[3].split(',').map(Number)) {
    try {
      const plan=Midi.exchange(p,{mix:false,audible:false});
      const bytes=Midi.write(plan.project,f);
      result.push({via,format:f,warnings:[...input.warnings,...plan.warnings],data:Buffer.from(bytes).toString('base64')});
    } catch(e) {
      result.push({via,format:f,error:e.message});
    }
  }
}
process.stdout.write(JSON.stringify(result));
"""


def export(raw, editor, via="direct", formats="0,1"):
    job = subprocess.run(["node", "-e", BRIDGE, str(editor), via, formats],
                         input=raw, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=90)
    if job.returncode:
        message = job.stderr.decode(errors="replace").splitlines()
        raise ValueError(next((x for x in message if "Error:" in x), "Node export failed"))
    for row in json.loads(job.stdout):
        data = b64decode(row.pop("data")) if "data" in row else None
        yield row, data



def map_changes(events, code, initial):
    """Resolve coincident values in file order, dropping redundant assignments."""
    assignments = {}
    for e in events:
        if e.code == code:
            assignments[e.at] = e.data
    out, value = Counter(), initial
    for at, new in assignments.items():
        if new != value:
            out[(at, new)] += 1
        value = new
    return out


def seconds(smf):
    end = smf.events[-1].at
    if smf.unit == "second":
        return end
    prev, total, tempo = 0, 0, 500000
    for e in smf.events:
        if e.code == TEMPO:
            total += (e.at-prev) * tempo
            prev, tempo = e.at, int.from_bytes(e.data, "big")
    return (total+(end-prev)*tempo) / 1000000


class State:
    """Diagnostic state, initialized to GM Bank 0/Program 0, no device involved."""
    def __init__(self):
        self.msb = self.lsb = self.bank = self.program = 0
        self.bend, self.pressure = 8192, 0
        self.cc, self.poly = {}, {}
        self.cache = None

    def control(self, kind, payload):
        self.cache = None
        if kind == 10:
            self.poly[payload[0]] = payload[1]
        elif kind == 11:
            number, value = payload
            if number == 0:
                self.msb = value
            elif number == 32:
                self.lsb = value
            elif number == 121:
                self.cc = {k: v for k, v in self.cc.items()
                           if k in (7, 39, 10, 42) or 70 <= k <= 79 or 91 <= k <= 95}
                self.bend, self.pressure, self.poly = 8192, 0, {}
            elif number < 120:
                self.cc[number] = value
        elif kind == 12:
            self.program = payload[0]
            self.bank = self.msb*128+self.lsb
        elif kind == 13:
            self.pressure = payload[0]
        elif kind == 14:
            self.bend = payload[0]+payload[1]*128

    def controls(self, key):
        if self.cache is None:
            self.cache = self.bend, self.pressure, tuple(sorted(self.cc.items()))
        return self.cache, self.poly.get(key, 0)


def routes(events):
    """Read device and prefix state on each MTrk, including silent control tracks."""
    ports, prefixes = {}, {}
    for e in events:
        if e.code == META+0x21 and e.data:
            ports[e.track] = e.data[0]
        elif e.code == META+9 and len(e.data) <= 1024:
            ports[e.track] = e.data or 0
        elif e.code == META+0x20 and e.data and e.data[0] < 16:
            prefixes[e.track] = e.data[0]
        elif e.code < 240:
            prefixes.pop(e.track, None)
        yield e, ports.get(e.track, 0), prefixes.get(e.track)


def destinations(smf):
    """Compare effective routes, not merely the counts of routing commands."""
    channel, associated, labels, titles = Counter(), Counter(), Counter(), Counter()
    track_labels, active, used = [], defaultdict(set), defaultdict(set)
    packet_position, packets = Counter(), Counter()
    for e, port, prefix in routes(smf.events):
        # A device reset after the attack is different from the same reset
        # before it. Track packet order and which side of the packet each
        # voice message occupied. Ignore unrelated ports and other ticks.
        if e.code in (240, 247):
            packets[e.at, port] += 1
            packet_position[e.canonical+(port, prefix, packets[e.at, port])] += 1
        elif e.code < 240 and packets[e.at, port]:
            packet_position[e.canonical+(port, None, packets[e.at, port])] += 1
        if e.code < 240:
            # Default-port messages are covered by the channel comparison.
            if port:
                channel[e.canonical+(port,)] += 1
            used[e.track].add((port, e.code & 15))
            if e.normalized >> 4 == 9:
                active[e.track].add((port, e.code & 15))
        elif e.code == META+3:
            if e.track == 0 and not titles:
                titles[e.at, port, prefix, e.data] += 1
            else:
                track_labels.append((e, port, prefix))
        elif e.code == META+4:
            labels[e.at, port, prefix, e.data] += 1
        elif e.code not in (EOT, META+9, META+0x20, META+0x21) and (port or prefix is not None):
            associated[e.canonical+(port, prefix)] += 1
    # Type 0 can carry each part's name in FF04. Only infer a destination
    # for a part name with one sounding port/channel, or a single route
    # on a controller-only track. Include late labels and their raw bytes.
    # A name on track 0 is never implicitly tied to a playing channel.
    for e, port, prefix in track_labels:
        channels = active[e.track] or used[e.track]
        if prefix is None and e.track and len(channels) == 1:
            port, prefix = next(iter(channels))
        labels[e.at, port, prefix, e.data] += 1
    return dict(channel_destinations=channel, data_destinations=associated, part_labels=labels,
                sequence_names=titles, packet_order=packet_position)


def pair_events(events, prefer_track=True):
    """Compare attacks/releases as linked pairs as well as independent messages."""
    values = {k: Counter() for k in (
        "attacks", "releases", "pairs", "patch_at_attack", "control_at_attack",
        "pedal_at_release", "unmatched_off", "unterminated", "zero_length",
    )}
    down = defaultdict(lambda: defaultdict(deque))
    channels = defaultdict(State)
    for e, port, _ in routes(events):
        if e.code >= 240:
            continue
        kind, ch = e.normalized >> 4, e.code & 15
        if port:
            ch = port, ch
        state, keys, coord = channels[ch], down[ch], e.at
        if kind == 9:
            k, velocity = e.data
            identity = coord, ch, k, velocity
            values["attacks"][identity] += 1
            values["patch_at_attack"][identity+(state.bank, state.program)] += 1
            values["control_at_attack"][identity+state.controls(k)] += 1
            keys[k].append(e)
            continue
        if kind == 8:
            k, release = e.data
            values["releases"][(coord, ch, k, release)] += 1
            queue = keys.get(k)
            if not queue:
                values["unmatched_off"][(coord, ch, k, release)] += 1
                continue
            if prefer_track and len(queue) > 1 and queue[0].track != e.track:
                index = next((i for i, n in enumerate(queue) if n.track == e.track), 0)
                start = queue[index]
                del queue[index]
            else:
                start = queue.popleft()
            if not queue:
                del keys[k]
            released = [(k, start)]
        else:
            state.control(kind, e.data)
            if kind != 11 or e.data[0] not in (120, 123, 124, 125, 126, 127):
                continue
            released = [(k, n) for k, held in keys.items() for n in held]
            keys.clear()
            release = 0
        for key, start in released:
            identity = start.at, ch, key, start.data[1]
            values["pairs"][identity+(coord, release)] += 1
            if start.at == coord:
                values["zero_length"][identity+(release,)] += 1
            values["pedal_at_release"][(coord, ch, key, release,
                                         state.cc.get(64, 0), state.cc.get(66, 0))] += 1
    for ch, keys in down.items():
        for key, held in keys.items():
            for start in held:
                values["unterminated"][(start.at, ch, key, start.data[1])] += 1
    return values


class Profile:
    def __init__(self, smf):
        self.file = smf
        self.seconds = seconds(smf)
        self.raw, self.events, self.channel = Counter(), Counter(), Counter()
        self.orders = {name: defaultdict(list) for name in
                       ("raw", "all", "channels", "per_channel", "per_key", "controls")}
        tracks = defaultdict(set)
        devices = any(e.code in (META+9, META+0x21) for e in smf.events)
        if devices:
            self.orders["per_device"] = defaultdict(list)
        for e, port, _ in routes(smf.events):
            at, code, data = e.canonical
            self.raw[(at, e.code, data)] += 1
            self.events[e.canonical] += 1
            self.orders["raw"][(at,)].append((e.code, data))
            self.orders["all"][(at,)].append((code, data))
            if code < 240:
                self.channel[e.canonical] += 1
                ch = code & 15
                tracks[ch].add(e.track)
                self.orders["channels"][(at,)].append((code, data))
                self.orders["per_channel"][(at, ch)].append((code, data))
                if devices:
                    self.orders["per_device"][(at, ch, port)].append((code, data))
                if code >> 4 in (8, 9):
                    self.orders["per_key"][(at, ch, data[0])].append((code, data))
                else:
                    self.orders["controls"][(at, ch)].append((code, data))
        self.checks = pair_events(smf.events)
        self.checks.update(destinations(smf))
        self.checks["fifo_pairs"] = (pair_events(smf.events, False)["pairs"]
                                     if any(len(t) > 1 for t in tracks.values())
                                     else self.checks["pairs"])
        # Maps use the conventional initial tempo, meter, and key.
        self.checks["tempo_map"] = map_changes(smf.events, TEMPO, b"\x07\xa1\x20")
        self.checks["meter_map"] = map_changes(smf.events, METER, b"\x04\x02\x18\x08")
        self.checks["key_map"] = map_changes(smf.events, KEY, b"\x00\x00")
        self.summary = smf.summary()
        self.summary["seconds"] = round(float(self.seconds), 8)
        self.summary["end_tick"] = int(smf.events[-1].at * smf.scale)
        for k in ("pairs", "zero_length", "unmatched_off", "unterminated"):
            self.summary[k] = sum(self.checks[k].values())


def assess(a, b, byte_equal=False):
    src, dst = a.file, b.file
    need(src.unit == dst.unit, "cannot equate PPQ beats to SMPTE seconds directly")
    raw, canonical = by_kind(a.raw, b.raw), by_kind(a.events, b.events)
    checks = {k: change for k in a.checks if (change := delta(a.checks[k], b.checks[k]))}
    ties = {k: change for k in a.orders if k in b.orders
            and (change := common_order(a.orders[k], b.orders[k]))}
    shape = [k for k in ("fmt", "tracks", "division", "extra") if getattr(src, k) != getattr(dst, k)]
    if src.events != dst.events:
        shape.append("layout-or-events")
    time_delta = b.seconds-a.seconds
    if src.events[-1].at != dst.events[-1].at:
        checks["song_end"] = dict(before=str(src.events[-1].at), after=str(dst.events[-1].at),
                                  seconds_delta=round(float(time_delta), 9))
    removed, added = a.channel-b.channel, b.channel-a.channel
    initial = Counter()
    for (at, code, data), n in added.items():
        if at == 0 and (code >> 4 == 12 or code >> 4 == 11 and data[0] in (0, 32)):
            initial[category(code, data)] += n
    risks = []
    if initial:
        risks.append("added-initial-bank-or-program")
    if "channel_destinations" in checks or "data_destinations" in checks:
        risks.append("changed-message-destination")
    if "packet_order" in checks:
        risks.append("system-packet-order-or-data")
    if "sequence_names" in checks:
        risks.append("sequence-name")
    if "part_labels" in checks:
        if src.fmt == 0 and dst.fmt == 1 and not checks["part_labels"]["missing"]:
            risks.append("additional-part-labels")
        else:
            risks.append("part-labels")
    if any(k.startswith(("F0.", "F7.", "FF09.", "FF20.", "FF21.", "FF54.", "FF7F.")) for k in canonical):
        risks.append("device-or-routing-data")
        if src.fmt == 1 and dst.fmt == 0 and "FF20.channel-prefix" in canonical and not (
                checks.keys() & {"channel_destinations", "data_destinations", "part_labels", "sequence_names", "packet_order"}
                or canonical.keys() - {"FF20.channel-prefix", "FF03.track-name", "FF04.instrument", "FF2F.end"}
                or a.channel != b.channel or "per_channel" in ties or "per_device" in ties):
            risks.append("part-labels-and-routes-match")
    if "per_device" in ties:
        risks.append("same-device-order")
    if "per_channel" in ties:
        risks.append("same-channel-order")
    if "controls" in ties:
        risks.append("control-order")
    if "per_key" in ties:
        risks.append("retrigger-order")
    if "channels" in ties and "per_channel" not in ties:
        risks.append("independent-channel-order")
    if "unmatched_off" in checks or "unterminated" in checks:
        risks.append("unpaired-events")
    # MIDI mode changes and unmodelled controls are never silently waived.
    for changes in (removed, added):
        if any(code >> 4 >= 10 and not (changes is added and at == 0 and
                (code >> 4 == 12 or code >> 4 == 11 and data[0] in (0, 32)))
               for at, code, data in changes):
            risks.append("changed-channel-controls")
            break
    if "zero-on" in raw:
        risks.append("zero-velocity-encoding")
    if "fifo_pairs" not in checks and "pairs" in checks and src.tracks != dst.tracks:
        risks.append("track-identity-lost")
    music = any(k in checks for k in ("attacks", "pairs", "patch_at_attack", "tempo_map",
                "meter_map", "control_at_attack", "pedal_at_release", "song_end"))
    performance = music or any(k in risks for k in ("retrigger-order", "control-order",
                         "changed-channel-controls", "device-or-routing-data", "changed-message-destination",
                         "system-packet-order-or-data", "same-device-order", "unpaired-events"))
    flags = dict(bytes=byte_equal, tracks=not shape, events=not raw and not ties and "changed-message-destination" not in risks,
                 channel=not removed and not added and "per_channel" not in ties,
                 performance=not performance,
                 notes=not any(k in checks for k in ("attacks", "pairs", "unterminated")), report=True)
    return dict(equal=flags, shape=shape, events=raw, normalized=canonical, checks=checks,
                reordered=ties, initialization=dict(initial), review=risks)



def scan(paths, args):
    for path in paths:
        try:
            raw = path.read_bytes()
            smf = decode(raw)
            if args.as_zero:
                raw = merge_as_zero(smf)
                smf = decode(raw)
            original = Profile(smf)
            if args.editor:
                outputs = export(raw, args.editor,
                                 "direct,json" if args.via == "both" else args.via,
                                 "0,1" if args.format == "both" else args.format)
            else:
                outputs = (({"via": "file", "target": p.name}, p.read_bytes())
                           for p in args.compare)
            cache, direct = {}, {}
            for detail, data in outputs:
                base = dict(file=path.name, as_zero=args.as_zero, **detail)
                if data is None:
                    yield base
                    continue
                if data not in cache:
                    actual = Profile(decode(data))
                    check = assess(original, actual, data == raw)
                    cache[data] = {"input": original.summary, "output": actual.summary, **check}
                    del actual
                if detail.get("via") == "direct":
                    direct[detail["format"]] = data
                if detail.get("via") == "json" and detail["format"] in direct:
                    base["same_bytes_as_direct"] = data == direct[detail["format"]]
                yield {**base, **cache[data]}
        except (OSError, ValueError, subprocess.SubprocessError) as exc:
            yield dict(file=path.name, error=str(exc))


def display(row, detailed):
    if "error" in row:
        print(row["file"], "ERROR", row["error"])
        return
    a, b = row["input"], row["output"]
    label = f"{row['file']} [{row['via']} {a['format']}→{b['format']}]"
    events = " ".join(f"{k}(-{v['missing']} +{v['added']})" for k, v in row["events"].items())
    diffs = []
    for name, change in row["checks"].items():
        if name == "song_end":
            diffs.append(f"{name} {change['before']}→{change['after']} ({change['seconds_delta']:+.6f}s)")
        else:
            first = change.get("first_missing") or change.get("first_added")
            diffs.append(f"{name}(-{change['missing']} +{change['added']} @ {first})")
    ties = ", ".join(f"{kind}={v['groups']}" for kind, v in row["reordered"].items())
    equality = [k for k, v in row["equal"].items() if not v]
    print(label, "differing scopes", ", ".join(equality) if equality else "none")
    if events:
        print("  Event deltas", events)
    if ties:
        print("  Reordered common groups", ties)
    if diffs:
        print("  Checks", ", ".join(diffs))
    if row["review"]:
        print("  Review", ", ".join(row["review"]))
    if row.get("same_bytes_as_direct") is False:
        print("  Project JSON reopened export differs from direct export bytes")
    if detailed:
        for name in ("input", "output", "shape", "warnings", "events", "normalized", "reordered"):
            print(" ", name, json.dumps(row.get(name), ensure_ascii=False))


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inputs", type=Path, nargs="+", help="SMF files or folders of .mid/.midi files")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--editor", type=Path, help="trusted local editor root (contains js/midi.js)")
    mode.add_argument("--compare", action="append", type=Path, help="compare one input to this SMF, repeatable")
    parser.add_argument("--format", choices=("0", "1", "both"), default="both", help="editor output format")
    parser.add_argument("--via", choices=("direct", "json", "both"), default="direct",
                        help="include a project JSON save/reopen before export")
    parser.add_argument("--as-zero", action="store_true", help="independently merge the input to format 0 first")
    parser.add_argument("--require", choices=("bytes", "tracks", "events", "channel",
                        "notes", "performance", "report"), default="events",
                        help="return 1 for differences at this scope (default: events)")
    parser.add_argument("--json", action="store_true", help="structured report to stdout, excluding payloads")
    parser.add_argument("--details", action="store_true", help="show full inventories, warnings and first positions")
    args = parser.parse_args(argv)
    files = []
    for path in args.inputs:
        if path.is_dir():
            files.extend(sorted(p for p in path.iterdir() if p.is_file()
                                and p.suffix.lower() in (".mid", ".midi")))
        else:
            files.append(path)
    if not files or args.compare and len(files) != 1:
        parser.error("provide one input for --compare or at least one SMF for --editor")
    if args.compare and (args.format != "both" or args.via != "direct"):
        parser.error("--format and --via need --editor")
    report = list(scan(files, args))
    failed = [r for r in report if "error" in r]
    changed = [r for r in report if "equal" in r and not r["equal"][args.require]]
    totals = dict(inputs=len(files), comparisons=len(report), require=args.require,
                  differing=len(changed), errors=len(failed),
                  json_byte_changes=sum(r.get("same_bytes_as_direct") is False for r in report))
    totals["deltas_by_scope"] = {k: sum(not r["equal"][k] for r in report if "equal" in r)
                                 for k in ("bytes", "tracks", "events", "channel", "performance", "notes")}
    if args.json:
        print(json.dumps(dict(summary=totals, results=report), ensure_ascii=False))
    else:
        for row in report:
            display(row, args.details)
        print("Summary", " ".join(f"{k}={v}" for k, v in totals.items()))
    return 2 if failed else 1 if changed else 0


if __name__ == "__main__":
    sys.exit(main())
