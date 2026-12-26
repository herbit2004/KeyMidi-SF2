"""Offline SMF 0/1 cross-check, independent of the editor's decoder.

Compare channel events at exact rational beats, ignoring how tracks are split.
This is a strict test, not a claim that every difference changes the sound.
No MIDI data is sent to a device, saved, executed or downloaded.
"""
import collections
import fractions
import pathlib
import struct
import sys


def need(condition, message="truncated or malformed MIDI data"):
    if not condition:
        raise ValueError(message)


def stream(data):
    pos = 0

    def take(length=1):
        nonlocal pos
        end = pos + length
        need(length >= 0 and end <= len(data))
        block = data[pos:end]
        pos = end
        return block

    def number():
        result = 0
        for _ in range(4):
            x = take()[0]
            result = result * 128 + (x & 127)
            if not x & 128:
                return result
        raise ValueError("invalid variable-length quantity")

    return take, number, lambda: pos < len(data)


def messages(chunk, division):
    take, number, more = stream(chunk)
    running = None
    tick = 0
    while more():
        tick += number()
        beat = fractions.Fraction(tick, division)
        head = take()[0]
        first = b""
        if head < 128:
            need(running, "missing running status")
            first, head = bytes([head]), running
        running = head if head < 240 else None
        if head == 255:
            code = take()[0]
            payload = take(number())
            if code in (81, 88, 89, 5, 6):
                yield beat, head, code, payload
            if code == 47:
                break
        elif head in (240, 247):
            yield beat, head, 0, take(number())
        else:
            need(head < 240, "not an SMF channel message")
            kind = head >> 4
            body = first + take((1 if kind in (12, 13) else 2) - len(first))
            need(all(v < 128 for v in body))
            if kind == 9 and not body[1]:
                kind = 8
            yield beat, kind, head & 15, body


def parse(filename):
    take, _, more = stream(pathlib.Path(filename).read_bytes())
    need(take(4) == b"MThd", "not a Standard MIDI File")
    header = take(int.from_bytes(take(4), "big"))
    need(len(header) >= 6)
    fmt, tracks, division = struct.unpack_from(">HHH", header)
    need(fmt in (0, 1) and 0 < division < 32768, "this comparison needs a PPQ format 0/1 file")
    result = collections.Counter()
    counts, velocities, channels = collections.Counter(), set(), set()
    track_count = 0
    while track_count < tracks and more():
        tag = take(4)
        chunk = take(int.from_bytes(take(4), "big"))
        if tag != b"MTrk":
            continue
        track_count += 1
        for item in messages(chunk, division):
            _, kind, ch, body = item
            if kind < 16:
                channels.add(ch)
            if kind == 9:
                velocities.add(body[1])
            counts[kind] += 1
            result[item] += 1
    need(track_count == tracks, "declared track count differs from SMF chunks")
    print(f"{pathlib.Path(filename).name} · SMF {fmt} · {division} PPQ · {tracks} tracks · "
          f"{len(channels)} channels · {counts[9]} on / {counts[8]} off · {len(velocities)} velocities · "
          f"{counts[11]} CC · {counts[12]} PC · {counts[14]} bend")
    return result


def main(paths):
    need(len(paths) >= 1, "usage: python3 tools/compare-midi.py original.mid [export.mid ...]")
    original = parse(paths[0])
    ok = True
    for path in paths[1:]:
        exported = parse(path)
        lost, added = original - exported, exported - original
        print("Missing", sum(lost.values()), "Extra", sum(added.values()))
        for label, delta in (("missing", lost), ("extra", added)):
            for (beat, kind, ch, data), count in list(delta.items())[:4]:
                print(label, f"{count}x beat={beat} status={kind} channel-or-type={ch} size={len(data)}")
        ok &= not lost and not added
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
