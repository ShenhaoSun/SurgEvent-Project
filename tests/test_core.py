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


if __name__ == "__main__":
    unittest.main()
