import json
import subprocess
import sys
import tempfile
import unittest
from math import prod
from pathlib import Path

from surgevent.adaptation import configure_adaptation, projection_shapes
from surgevent.refinement import decoder_pass, tensor_midpoint

ROOT = Path(__file__).resolve().parents[1]


class CoreTests(unittest.TestCase):
    def test_schedule_and_updated_state(self):
        calls = []

        def block(i):
            def forward(x):
                calls.append(i)
                return 3 * x if i == 17 else x
            return forward

        layers = [block(i) for i in range(1, 37)]
        self.assertEqual(decoder_pass(1, layers, refine=False), 3)
        self.assertEqual(calls, list(range(1, 37)))
        calls.clear()
        result = decoder_pass(1, layers, lambda a, b: (a + b) / 2)
        self.assertEqual(result, 4)
        self.assertEqual(calls, [*range(1, 17), 17, 17, 18, 18, 19, 19,
                                 20, 20, *range(21, 37)])

    def test_inventory(self):
        shapes = projection_shapes()
        self.assertEqual(len(shapes), 144)
        self.assertEqual(sum(map(prod, shapes.values())), 1_509_949_440)

    def test_caption(self):
        caption = ROOT / "examples" / "caption.json"
        with tempfile.TemporaryDirectory() as directory:
            out = Path(directory) / "input.json"
            subprocess.run([sys.executable, str(ROOT / "examples" / "prepare_input.py"),
                            "--image", str(ROOT / "assets" / "surgevent.png"),
                            "--caption", str(caption), "--output", str(out)],
                           check=True, capture_output=True)
            data = json.loads(out.read_text(encoding="utf-8"))
            self.assertEqual(json.loads(data["prompt"]),
                             json.loads(caption.read_text(encoding="utf-8")))
            self.assertEqual((data["num_frames"], data["fps"]), (93, 16))
            self.assertEqual((data["num_steps"], data["guidance"], data["shift"]),
                             (50, 3.0, 5.0))

    def test_cpu_walkthrough(self):
        result = subprocess.run([sys.executable, "-S", str(ROOT / "demo.py")],
                                capture_output=True, text=True, check=True)
        for t, delta in (("1.34", "+0.50"), ("1.84", "+0.00"), ("2.34", "-0.50")):
            self.assertIn(f"Video time {t} s | TTE {delta} s", result.stdout)

    def test_tensor_and_freezing(self):
        try:
            import torch
        except ImportError:
            self.skipTest("Optional PyTorch integration test")
        a = torch.tensor([2.0], dtype=torch.bfloat16)
        result = tensor_midpoint(a, a * 3)
        self.assertEqual(result.dtype, a.dtype)
        self.assertEqual(result.item(), 4)
        # Shape-only tensors avoid allocating the actual weights.
        params = {k: torch.nn.Parameter(torch.empty(v, device="meta"))
                  for k, v in projection_shapes().items()}
        params["frozen"] = torch.nn.Parameter(torch.zeros(1))

        class Network:
            def named_parameters(self, remove_duplicate):
                return params.items()

        selected = configure_adaptation(Network())
        self.assertEqual(len(selected), 144)
        self.assertFalse(params["frozen"].requires_grad)
        self.assertTrue(all(p.requires_grad for p in selected))
        params["alias"] = selected[0]
        with self.assertRaises(ValueError):
            configure_adaptation(Network())


class InputTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.caption = json.loads((ROOT / "examples/caption.json").read_text(encoding="utf-8"))
        self.source = Path(directory.name) / "caption.json"
        self.output = self.source.with_name("input.json")

    def prepare(self, caption, image=ROOT / "assets/surgevent.png"):
        self.source.write_text(json.dumps(caption), encoding="utf-8")
        return subprocess.run(
            [sys.executable, str(ROOT / "examples/prepare_input.py"), "--image", str(image),
             "--caption", str(self.source), "--output", str(self.output)],
            capture_output=True, text=True,
        )

    def check_rejected(self, result, message):
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn(message, result.stderr)
        self.assertNotIn("Traceback", result.stderr)
        self.assertFalse(self.output.exists())

    def test_text_disguised_as_image(self):
        image = self.source.with_name("frame.png")
        image.write_bytes((ROOT / "README.md").read_bytes())
        self.check_rejected(self.prepare(self.caption, image), "image")

    def test_missing_actions(self):
        for invalid in (None, [], [{}], "invalid"):
            with self.subTest(actions=invalid):
                self.check_rejected(self.prepare(dict(self.caption, actions=invalid)), "actions")

    def test_invalid_event_time(self):
        for invalid in (True, -1, 93 / 16, "2.0", None):
            with self.subTest(onset=invalid):
                event = self.caption["actions"][1]["event_timing"]
                event["source_annotated_start_seconds"] = invalid
                self.check_rejected(self.prepare(self.caption), "onset")

    def test_missing_interaction(self):
        action = self.caption["actions"][0]
        del action["physical_description"]
        self.check_rejected(self.prepare(self.caption), "physical_description")
        for physical in (None, {}, {"interaction": " "}):
            with self.subTest(physical=physical):
                action["physical_description"] = physical
                self.check_rejected(self.prepare(self.caption), "physical_description")

    def test_clip_relative_time_required(self):
        event = self.caption["actions"][1]["event_timing"]
        del event["time_reference"]
        self.check_rejected(self.prepare(self.caption), "time_reference")
        event["time_reference"] = "seconds_from_action_start"
        self.check_rejected(self.prepare(self.caption), "time_reference")

    def test_invalid_action_interval(self):
        for interval in ("not a time", "-1-2 seconds", "2-2 seconds", "3-1 seconds",
                         "1-6 seconds", "1-2 minutes"):
            with self.subTest(interval=interval):
                self.caption["actions"][1]["time"] = interval
                self.check_rejected(self.prepare(self.caption), "actions[1].time")

    def test_out_of_order_actions(self):
        self.caption["actions"].reverse()
        self.check_rejected(self.prepare(self.caption), "chronological")

    def test_event_outside_action(self):
        for onset in (1.0, 3.5):
            with self.subTest(onset=onset):
                event = self.caption["actions"][1]["event_timing"]
                event["source_annotated_start_seconds"] = onset
                self.check_rejected(self.prepare(self.caption), "within the action")

    def test_sidecar_and_overwrite_protection(self):
        result = self.prepare({"caption_json": json.dumps(self.caption)})
        self.assertEqual(result.returncode, 0, result.stderr)
        saved = self.output.read_text(encoding="utf-8")
        self.assertEqual(json.loads(json.loads(saved)["prompt"]), self.caption)
        self.assertIn("Output exists", self.prepare(self.caption).stderr)
        self.assertEqual(self.output.read_text(encoding="utf-8"), saved)

    def test_readme_action_matches_example(self):
        snippet = (ROOT / "README.md").read_text(encoding="utf-8").split("```json")[1].split("```")[0]
        self.assertEqual(json.loads(snippet), self.caption["actions"][1])


if __name__ == "__main__":
    unittest.main()
