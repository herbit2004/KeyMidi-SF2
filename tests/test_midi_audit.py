"""Run with python3 -B tests/test_midi_audit.py. All SMFs are transient fixtures."""
from fractions import Fraction
from pathlib import Path
import json
import runpy
import struct
import unittest

ROOT = Path(__file__).resolve().parents[1]
api = runpy.run_path(str(ROOT / "tools" / "midi-audit.py"))
decode, profile = api["decode"], api["Profile"]
assess, merge_zero = api["assess"], api["merge_as_zero"]


def chunk(tag, data):
    return struct.pack(">4sI", tag, len(data)) + data


def track(*rows, tail=0):
    data = b"".join(api["vlq"](delta)+bytes(payload) for delta, *payload in rows)
    return chunk(b"MTrk", data+api["vlq"](tail)+b"\xff\x2f\x00")


def smf(*tracks, ppq=96, fmt=None):
    if fmt is None:
        fmt = int(len(tracks) > 1)
    return chunk(b"MThd", struct.pack(">HHH", fmt, len(tracks), ppq))+b"".join(tracks)


def compare(src, dst):
    return assess(profile(decode(src)), profile(decode(dst)), src == dst)


ON = (0, 0x90, 60, 91)
OFF = (96, 0x80, 60, 55)
PC = (0, 0xC0, 1)


class EventAudit(unittest.TestCase):
    def test_running_status_is_an_encoding_choice(self):
        a = smf(track(ON, (96, 60, 0)))
        b = smf(track(ON, (96, 0x90, 60, 0)))
        self.assertTrue(all(compare(a, a)["equal"].values()))
        self.assertEqual([name for name, yes in compare(a, b)["equal"].items() if not yes], ["bytes"])

    def test_zero_on_encoding_is_reported_separately(self):
        a = smf(track(ON, (96, 60, 0)))
        b = smf(track(ON, (96, 0x80, 60, 0)))
        r = compare(a, b)
        self.assertFalse(r["equal"]["events"])
        self.assertEqual(r["normalized"], {})
        self.assertTrue(r["equal"]["channel"])
        self.assertIn("zero-velocity-encoding", r["review"])

    def test_both_velocities_and_channel_are_part_of_a_pair(self):
        src = smf(track(ON, OFF))
        for row in [track((0, 144, 60, 99), OFF), track(ON, (96, 128, 60, 3)),
                    track((0, 145, 60, 91), (96, 129, 60, 55)), track(ON, (95, 128, 60, 55))]:
            self.assertFalse(compare(src, smf(row))["equal"]["notes"])

    def test_exact_rational_positions(self):
        a = smf(track(ON, (1, 128, 60, 55)), ppq=3)
        b = smf(track(ON, (640, 128, 60, 55)), ppq=1920)
        check = compare(a, b)
        self.assertTrue(check["equal"]["events"])
        self.assertFalse(check["equal"]["tracks"])
        self.assertEqual(profile(decode(a)).seconds, Fraction(1, 6))

    def test_smpte_drop_frame_and_offset(self):
        stamp = (0, 255, 84, 5, 0, 0, 0, 1, 0)
        a = smf(track(stamp, ON, (2400, 128, 60, 55)), ppq=0xE350)
        b = smf(track(ON, (1200, 128, 60, 55)), ppq=0xE328)
        self.assertEqual(profile(decode(a)).seconds, Fraction(1001, 1000))
        self.assertIn("FF54.SMPTE-offset", compare(a, b)["events"])
        self.assertTrue(compare(a, b)["equal"]["notes"])

    def test_same_tick_program_order_changes_the_attack(self):
        a = smf(track(PC, ON, OFF))
        b = smf(track(ON, PC, OFF))
        r = compare(a, b)
        self.assertFalse(r["events"])
        self.assertIn("patch_at_attack", r["checks"])
        self.assertIn("per_channel", r["reordered"])
        self.assertFalse(r["equal"]["performance"])

    def test_pending_bank_requires_a_program_message(self):
        bank = (0, 176, 32, 5)
        a = smf(track(PC, bank, ON, OFF))
        b = smf(track(bank, PC, ON, OFF))
        self.assertIn("patch_at_attack", compare(a, b)["checks"])
        self.assertIn("control-order", compare(a, b)["review"])
        self.assertNotIn("patch_at_attack", compare(a, smf(track(PC, ON, OFF)))["checks"])

    def test_controller_bend_pressure_and_pedal_edges(self):
        for control in [(0, 176, 11, 100), (0, 224, 1, 64), (0, 208, 77), (0, 160, 60, 5)]:
            r = compare(smf(track(control, ON, OFF)), smf(track(ON, control, OFF)))
            self.assertIn("control_at_attack", r["checks"])
        a = smf(track(ON, OFF, (0, 176, 64, 127)))
        b = smf(track(ON, (96, 176, 64, 127), (0, 128, 60, 55)))
        self.assertIn("pedal_at_release", compare(a, b)["checks"])

    def test_channel_mode_key_lifts_and_reset_preservation(self):
        for number in range(120, 128):
            mode = (96, 176, number, 3 if number == 126 else 0)
            data = smf(track(ON, tail=288), track(mode, tail=192))
            result = profile(decode(data)).checks
            self.assertFalse(result["releases"])
            if number in (121, 122):
                self.assertTrue(result["unterminated"])
                continue
            self.assertFalse(result["unterminated"])
            self.assertEqual(result["pairs"], {(0, 0, 60, 91, 1, 0): 1})
        for k in (7, 10, 39, 42, 70, 74, 79, 91, 93, 95, 11, 64, 66):
            a = smf(track((0, 176, k, 87), (0, 176, 121, 0), ON, OFF))
            b = smf(track((0, 176, 121, 0), ON, OFF))
            self.assertEqual("control_at_attack" in compare(a, b)["checks"], k not in (11, 64, 66))

    def test_mode_message_is_limited_to_its_own_port(self):
        for port in ((0, 255, 33, 1, 3), (0, 255, 9, 1, 65)):
            src = smf(track(ON, tail=288), track((96, 176, 126, 2)),
                      track(port, ON, (192, 128, 60, 49)))
            result = profile(decode(src)).checks
            self.assertEqual(len(result["pairs"]), 2)
            self.assertFalse(result["unmatched_off"])
            self.assertFalse(result["unterminated"])

    def test_repeated_release_and_zero_length_are_distinguished(self):
        a = smf(track(ON, (0, 128, 60, 1), (0, 128, 60, 2)))
        b = smf(track(ON, (1, 128, 60, 1)))
        r = compare(a, b)
        for kind in ("zero_length", "unmatched_off", "pairs", "releases"):
            self.assertIn(kind, r["checks"])

    def test_merge_changes_track_priority_but_not_fifo(self):
        a = smf(track(ON, OFF), track((1, 144, 60, 33), (12, 128, 60, 84)))
        b = merge_zero(decode(a))
        r = compare(a, b)
        self.assertEqual(r["checks"]["pairs"]["missing"], 2)
        self.assertNotIn("fifo_pairs", r["checks"])
        self.assertTrue(r["equal"]["channel"])
        self.assertIn("track-identity-lost", r["review"])

    def test_opaque_meta_and_sysex_are_compared_without_disclosing_data(self):
        events = [(0, 255, typ, 4, *b"ZZZZ") for typ in (1, 2, 3, 4, 5, 6, 7, 8, 9, 32, 33, 96, 127)]
        events += [(0, 240, 2, 125, 247), (0, 247, 1, 3)]
        r = compare(smf(track(*events, ON, OFF)), smf(track(ON, OFF)))
        self.assertEqual(len(r["events"]), len(events))
        self.assertNotIn("ZZZZ", json.dumps(r))
        self.assertIn("FF60.unknown", r["events"])
        self.assertIn("device-or-routing-data", r["review"])

    def test_redundant_tempo_differs_from_changed_tempo_and_shortened_tail(self):
        tempo = (0, 255, 81, 3, 7, 161, 32)
        base = smf(track(ON, OFF))
        explicit = smf(track(tempo, tempo, ON, OFF))
        self.assertEqual(compare(base, explicit)["checks"], {})
        altered = smf(track((0, 255, 81, 3, 6, 1, 1), ON, OFF, tail=12))
        checks = compare(explicit, altered)["checks"]
        self.assertIn("song_end", checks)
        self.assertIn("tempo_map", checks)

    def test_port_assignments_on_tracks_with_no_notes(self):
        for route in ((0, 255, 33, 1, 2), (0, 255, 9, 4, *b"Test")):
            for msg in ((24, 176, 11, 22), (24, 224, 0, 65), (24, 192, 3)):
                # Same raw events, same tick order, different destinations.
                a = smf(track(route, msg, tail=72), track(tail=96))
                b = smf(track(route, tail=96), track(msg, tail=72))
                r = compare(a, b)
                self.assertTrue(r["equal"]["channel"])
                self.assertFalse(r["equal"]["performance"])
                self.assertFalse(r["equal"]["events"])
                self.assertIn("channel_destinations", r["checks"])
                self.assertIn("changed-message-destination", r["review"])
                self.assertNotIn("Test", json.dumps(r))

    def test_channel_prefix_does_not_leak_across_tracks_or_survive_voice(self):
        prefix = (0, 255, 32, 1, 4)
        for msg in ((12, 255, 5, 1, 65), (12, 255, 127, 2, 65, 66), (12, 240, 2, 125, 247)):
            a = smf(track(prefix, msg, tail=84), track(tail=96))
            b = smf(track(prefix, tail=96), track(msg, tail=84))
            r = compare(a, b)
            self.assertIn("data_destinations", r["checks"])
            self.assertFalse(r["equal"]["performance"])
            before = smf(track(prefix, PC, msg, tail=84), track(tail=96))
            after = smf(track(prefix, PC, tail=96), track(msg, tail=84))
            self.assertTrue(compare(before, after)["equal"]["performance"])

    def test_channel_label_merge_is_explained_but_keeps_strict_prefix_warning(self):
        title = (0, 255, 3, 2, 66, 66)
        name = (0, 255, 3, 2, 67, 68)
        label = (0, 255, 4, 2, 67, 68)
        src = smf(track(title), track(name, ON, OFF))
        for target in (0, 1):
            dst = smf(track(title, (0, 255, 32, 1, target), label, ON, OFF))
            r = compare(src, dst)
            self.assertIn("device-or-routing-data", r["review"])
            self.assertFalse(r["equal"]["performance"])
            self.assertEqual("part-labels-and-routes-match" in r["review"], target == 0)
            self.assertEqual("part_labels" in r["checks"], target != 0)

    def test_same_messages_and_tick_order_but_different_order_on_one_device(self):
        a, b = (0, 176, 7, 32), (0, 176, 7, 99)
        dev = (0, 255, 33, 1, 1)
        # Both flattened streams read A B A. Device 2 sees A B vs B A.
        src = smf(track(dev, a, b), track(a))
        dst = smf(track(a), track(dev, b, a))
        result = compare(src, dst)
        self.assertTrue(result["equal"]["channel"])
        self.assertNotIn("channel_destinations", result["checks"])
        self.assertEqual(result["reordered"]["per_device"]["groups"], 1)
        self.assertFalse(result["equal"]["performance"])

    def test_packet_before_or_after_an_attack_even_when_counts_are_equal(self):
        packet = (0, 240, 2, 125, 247)
        src, dst = smf(track(packet, ON, OFF)), smf(track(ON, packet, OFF))
        r = compare(src, dst)
        self.assertTrue(r["equal"]["channel"])
        self.assertIn("packet_order", r["checks"])
        self.assertFalse(r["equal"]["performance"])
        other = (0, 255, 33, 1, 1)
        a = smf(track(other, packet), track(ON, OFF))
        b = smf(track(ON, OFF), track(other, packet))
        self.assertNotIn("packet_order", compare(a, b)["checks"])

    def test_names_on_late_and_controls_only_tracks_are_retained(self):
        name = (0, 255, 3, 1, 65)
        sec = (48, 255, 3, 1, 66)
        cc = (0, 178, 10, 64)
        src = smf(track(), track(name, cc), track(sec))
        flat = smf(track((0, 255, 32, 1, 2), (0, 255, 4, 1, 65), cc, (48, 255, 4, 1, 66)))
        r = compare(src, flat)
        self.assertIn("part-labels-and-routes-match", r["review"])
        self.assertNotIn("part_labels", r["checks"])

    def test_bad_lengths_no_running_status_no_eot_and_invalid_division_fail(self):
        for bad in (b"", smf(track(ON, OFF))[:-1], smf(track((0, 60, 55))),
                    smf(chunk(b"MTrk", b"\x00\x90\x3c\x40")), smf(track(), ppq=0),
                    smf(track(), fmt=2), smf(track(), track(), fmt=0)):
            with self.assertRaises(ValueError):
                decode(bad)

    def test_audit_edits_velocity_cc_and_bend_and_checks_undo_and_spare_channel(self):
        exercise = runpy.run_path(str(ROOT / "tools" / "midi-edit-audit.py"))["check"]
        data = smf(track(PC, ON, OFF), track((0, 176, 11, 88), (6, 144, 60, 81),
                                            (8, 224, 1, 80), (12, 144, 60, 0)))
        result = exercise(data, ROOT)
        self.assertEqual(result["changes"], ["bend", "cc11", "on"])
        self.assertEqual(result["isolated"], 1)

    def test_real_editor_bridge_outputs_both_formats_and_paths_in_memory(self):
        raw = smf(track(PC, ON, OFF))
        rows = list(api["export"](raw, ROOT, "direct,json", "0,1"))
        self.assertEqual(len(rows), 4)
        for info, data in rows:
            self.assertEqual(info["format"], decode(data).fmt)
            self.assertTrue(compare(raw, data)["equal"]["notes"])
        self.assertEqual([b for _, b in rows[:2]], [b for _, b in rows[2:]])


if __name__ == "__main__":
    unittest.main()
