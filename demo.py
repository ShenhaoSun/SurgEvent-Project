"""Trace the tissue-fold example and simulate layer calls on a scalar state."""

from pathlib import Path

from examples.prepare_input import read_caption
from surgevent.adaptation import projection_shapes
from surgevent.refinement import decoder_pass


def main():
    example = Path(__file__).parent / "examples" / "caption.json"
    caption = read_caption(example)
    print("Tissue fold | Illustrative reconstruction from the supplementary video")
    print(caption["context"])
    for action in caption["actions"]:
        print(action["time"], action["description"])
        print("  Interaction:", action["physical_description"]["interaction"])
        event = action.get("event_timing")
        if event:
            onset = event["source_annotated_start_seconds"]
            print(f"  Target: {event['event_type']} at {onset:.2f} s from clip start")
            for t in (onset - 0.5, onset, onset + 0.5):
                print(f"  Video time {t:.2f} s | TTE {onset - t:+.2f} s")

    shapes = projection_shapes()
    print(f"{len(shapes)} expected generation-stream projections (36 layers x Q/K/V/O)")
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
