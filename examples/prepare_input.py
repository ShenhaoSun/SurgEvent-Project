#!/usr/bin/env python3
"""Wrap a native caption JSON (or caption_json sidecar) as a Cosmos I2V input."""
import argparse
import json
from pathlib import Path

REQUIRED = {'subjects', 'background_setting', 'context', 'actions', 'segments', 'temporal_caption'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image', type=Path, required=True)
    parser.add_argument('--caption', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--seed', type=int, default=2026102100)
    args = parser.parse_args()
    image = args.image.expanduser().resolve()
    if not image.is_file():
        parser.error('Reference image does not exist')
    caption = json.loads(args.caption.read_text(encoding='utf-8'))
    if isinstance(caption, dict) and 'caption_json' in caption:
        caption = caption['caption_json']
    if isinstance(caption, str):
        caption = json.loads(caption)
    if not isinstance(caption, dict) or not REQUIRED.issubset(caption):
        parser.error('Caption must contain the six native subjects/background/context/actions/segments/temporal_caption fields')
    payload = dict(model_mode='image2video', resolution='480', aspect_ratio='16,9',
        fps=16, num_frames=93, num_steps=50, guidance=3.0, shift=5.0,
        name='surgevent_example', prompt=json.dumps(caption, ensure_ascii=False),
        seed=args.seed, vision_path=str(image))
    output = args.output.expanduser().resolve()
    if output == image or output == args.caption.resolve():
        parser.error('Output must be separate from the source image and caption')
    if output.exists():
        parser.error('Output exists; select a new filename')
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open('x', encoding='utf-8') as stream:
        json.dump(payload, stream, ensure_ascii=False, indent=2)
        stream.write('\n')
    print('Prepared Cosmos I2V input: ' + str(output))


if __name__ == '__main__':
    main()
