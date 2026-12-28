"""Inspect a synthetic event and trace the decoder on a scalar state."""

import json
from math import prod
from pathlib import Path

from surgevent.adaptation import projection_shapes
from surgevent.refinement import decoder_pass


def main():
    example = Path(__file__).parent / "examples" / "caption.json"
    caption = json.loads(example.read_text(encoding="utf-8"))
    print(caption["context"])
    for action in caption["actions"]:
        print(action["time"], action["description"])
        print("  Interaction:", action["physical_description"]["interaction"])
        if "event_timing" in action:
            event = action["event_timing"]
            print("  Event:", event["event_type"], "at",
                  event["source_annotated_start_seconds"], "s from clip start")

    shapes = projection_shapes()
    print(f"{len(shapes)} projections, {sum(map(prod, shapes.values())):,} parameters")
    calls = []

    def block(index):
        def forward(x):
            calls.append(index)
            return x + 1
        return forward

    layers = [block(i) for i in range(1, 37)]
    for refine in (False, True):
        calls.clear()
        decoder_pass(0.0, layers, lambda a, b: (a + b) / 2, refine=refine)
        print(f"{len(calls)} layer calls:", *calls)


if __name__ == "__main__":
    main()
