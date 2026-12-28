#!/usr/bin/env python3
"""Wrap a native caption JSON (or caption_json sidecar) as a Cosmos I2V input."""
import argparse
import json
import re
from pathlib import Path

FRAMES = 93
FPS = 16
CLIP_SECONDS = FRAMES / FPS
INTERVAL = re.compile(r'(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*(?:s|seconds?)')


def check_image(path):
    """Reject obvious non-images without requiring an imaging library."""
    with path.open('rb') as stream:
        header = stream.read(32)
    signatures = (b'\x89PNG\r\n\x1a\n', b'\xff\xd8\xff', b'BM', b'GIF87a',
                  b'GIF89a', b'II*\0', b'MM\0*')
    webp = header[:4] == b'RIFF' and header[8:12] == b'WEBP'
    if len(header) < 32 or not (header.startswith(signatures) or webp):
        raise ValueError('Expected a PNG, JPEG, WebP, BMP, GIF or TIFF image')
    try:
        from PIL import Image
    except ImportError:
        return
    with Image.open(path) as image:
        image.load()


def require_text(value, field):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f'{field} must be a non-empty string')


def read_interval(value, field):
    require_text(value, field)
    match = INTERVAL.fullmatch(value.strip())
    if not match:
        raise ValueError(f'{field} must be a range such as "1.25-3.0 seconds"')
    start, end = map(float, match.groups())
    if not 0 <= start < end <= CLIP_SECONDS:
        raise ValueError(f'{field} must satisfy 0 <= start < end <= {CLIP_SECONDS} s')
    return start, end


def read_caption(path):
    """Read the example schema, including captions wrapped in a sidecar."""
    caption = json.loads(path.read_text(encoding='utf-8-sig'))
    if isinstance(caption, dict) and 'caption_json' in caption:
        caption = caption['caption_json']
    if isinstance(caption, str):
        caption = json.loads(caption)
    if not isinstance(caption, dict):
        raise ValueError('Expected a JSON object for the caption')
    for field in ('background_setting', 'context', 'temporal_caption'):
        require_text(caption.get(field), field)
    for field in ('subjects', 'actions', 'segments'):
        items = caption.get(field)
        if not isinstance(items, list) or not items or not all(
                isinstance(item, dict) and item for item in items):
            raise ValueError(f'{field} must be a non-empty array of objects')
    previous_start = 0.0
    for index, action in enumerate(caption['actions']):
        key = f'actions[{index}]'
        start, end = read_interval(action.get('time'), f'{key}.time')
        if start < previous_start:
            raise ValueError(f'{key}.time must be in chronological order')
        previous_start = start
        require_text(action.get('description'), f'{key}.description')
        physical = action.get('physical_description')
        if not isinstance(physical, dict):
            raise ValueError(f'{key}.physical_description must be an object')
        require_text(physical.get('interaction'), f'{key}.physical_description.interaction')
        event = action.get('event_timing')
        if event is None:
            continue
        if not isinstance(event, dict):
            raise ValueError(f'{key}.event_timing must be an object')
        require_text(event.get('event_type'), f'{key}.event_timing.event_type')
        if event.get('time_reference') != 'seconds_from_clip_start':
            raise ValueError(f'{key}.event_timing.time_reference must be seconds_from_clip_start')
        onset = event.get('source_annotated_start_seconds')
        if type(onset) not in (float, int) or not 0 <= onset < CLIP_SECONDS:
            raise ValueError(f'{key} onset must be within the clip (0 to <{CLIP_SECONDS} s)')
        if not start <= onset <= end:
            raise ValueError(f'{key} onset must fall within the action interval')
    return caption


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image', type=Path, required=True)
    parser.add_argument('--caption', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--seed', type=int, default=2026102100)
    args = parser.parse_args()
    image = args.image.expanduser().resolve()
    try:
        check_image(image)
        caption = read_caption(args.caption.expanduser())
        prompt = json.dumps(caption, ensure_ascii=False, allow_nan=False)
    except (OSError, ValueError, SyntaxError) as error:
        parser.error(str(error))
    payload = dict(model_mode='image2video', resolution='480', aspect_ratio='16,9',
        fps=FPS, num_frames=FRAMES, num_steps=50, guidance=3.0, shift=5.0,
        name='surgevent_example', prompt=prompt,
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
