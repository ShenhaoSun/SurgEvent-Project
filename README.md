<p align="center">
  <img src="assets/surgevent.png" width="700" alt="SurgEvent — Surgical Video Generation via Hierarchical Event Representations and Looped Refinement">
</p>
<p align="center">
  <strong>Shenhao&nbsp;Sun<sup>1,&#42;</sup>&nbsp;&nbsp;Bohan&nbsp;Li<sup>2,&#42;</sup></strong>
  &ensp; <strong>Yasheng&nbsp;SUN<sup>3,&#42;</sup>&nbsp;&nbsp;Pengfei&nbsp;Guo<sup>4</sup></strong><br>
  <strong>Xiaozhen&nbsp;Wang<sup>5</sup>&nbsp;&nbsp;Mai&nbsp;Rongyun<sup>6</sup></strong>
  &ensp; <strong>Daguang&nbsp;Xu<sup>4,✉︎</sup>&nbsp;&nbsp;Yueming&nbsp;Jin<sup>1,✉︎</sup></strong>
</p>
<p align="center">
  <sub><sup>1</sup>National&nbsp;University&nbsp;of&nbsp;Singapore &nbsp; <sup>2</sup>Shanghai&nbsp;Jiao&nbsp;Tong&nbsp;University &nbsp; <sup>3</sup>Institute&nbsp;of&nbsp;Science&nbsp;Tokyo</sub><br>
  <sub><sup>4</sup>NVIDIA &nbsp; <sup>5</sup>Southern&nbsp;Medical&nbsp;University &nbsp; <sup>6</sup>Guangxi&nbsp;Medical&nbsp;University</sub><br>
  <sub><sup>&#42;</sup>&nbsp;Equal&nbsp;contribution · <sup>✉︎</sup>&nbsp;Corresponding&nbsp;authors</sub>
</p>
<p align="center">
  <sub>Project&nbsp;Page&nbsp;(soon)&nbsp;│&nbsp;Paper&nbsp;(soon) │ <strong><a href="#video">Video</a>&nbsp;│&nbsp;<a href="#citation">Citation</a></strong></sub>
</p>

**SurgEvent** generates a surgical video from a reference frame and a structured event description.

- **Event conditioning** ties the requested onset to an instrument action and its effect on tissue.
- **Looped refinement** reuses four transformer layers at inference without adding trainable parameters.

This repository includes a generated example and a CPU walkthrough. Generating new videos requires separate model weights and an inference runtime.

## Video

<p align="center">
  <img src="assets/tissue-fold.gif" width="540" alt="Generated laparoscopic sequence in which one instrument holds a tissue fold while the other withdraws">
</p>

The prompt requests bleeding at **1.84 s**. Watch the slit as the right tip withdraws and the left instrument holds the fold. This GIF is a resampled excerpt from the generated video.

## Method

![SurgEvent architecture from a reference frame and structured description to a generated clip](assets/method_overview.svg)

### 1. Link an event to an action

In a **separate synthetic example**, a grasper maintains traction on a tissue fold. The second action in `examples/caption.json` ties bleeding to that contact site and sets the onset to **2.0 s** from the start of the clip.

```json
{
  "time": "2.0-5.75 seconds",
  "description": "The grasper holds the fold under tension.",
  "physical_description": {
    "interaction": "The jaws stretch the fold as blood spreads at the contact site."
  },
  "event_timing": {
    "event_type": "Bleeding",
    "time_reference": "seconds_from_clip_start",
    "source_annotated_start_seconds": 2.0
  }
}
```

The full JSON also describes the scene, instruments and preceding action. `examples/prepare_input.py` pairs this description with a reference frame for the backbone’s text interface.

### 2. Adapt the surgical backbone

`surgevent/adaptation.py` selects the generation-stream query, key, value and output matrices in all 36 transformer layers of Cosmos-H-Surgical. The remaining parameters, including the original surgical LoRA, stay frozen.

### 3. Refine the hidden state at inference

`surgevent/refinement.py` evaluates each of layers 17–20 twice. For a layer $L$ and hidden state $h$, each half-step computes

$$h \leftarrow h + \tfrac{1}{2}\big(L(h) - h\big).$$

The second evaluation uses the updated state. The conditioning and diffusion timestep stay fixed. This changes the number of layer calls per decoder pass from 36 to 40 while leaving the outer UniPC schedule unchanged.

## Quick start

### Trace the method on CPU

Use Python 3.10 or newer. The walkthrough runs with the standard library and prints a trace of the decoder using scalar operations in place of transformer layers.

```bash
git clone https://github.com/ShenhaoSun/SurgEvent-Project.git
cd SurgEvent-Project
python demo.py
python -m unittest discover -s tests -v
```

Look for **144 projection matrices** and **36 → 40 layer calls**. In the second trace, each of layers 17–20 appears twice. With PyTorch installed, the tests also check tensor precision and parameter freezing.

### Prepare a model input

Place your reference image at `frame.png` in the repository root, or replace that path below. This command writes a JSON file.

```bash
python examples/prepare_input.py --image frame.png --caption examples/caption.json --output input.json
```

The script checks the image header and caption structure. If Pillow is installed, it also decodes the image. The output includes your local image path.

## Citation

To cite the SurgEvent code and demonstration, use the following BibTeX entry.

```bibtex
@misc{sun2026surgevent,
  title        = {{SurgEvent}: Surgical Video Generation via Hierarchical
                  Event Representations and Looped Refinement},
  author       = {Shenhao Sun and Bohan Li and Yasheng SUN and Pengfei Guo and
                  Xiaozhen Wang and Mai Rongyun and Daguang Xu and Yueming Jin},
  year         = {2026},
  howpublished = {GitHub repository},
  url          = {https://github.com/ShenhaoSun/SurgEvent-Project}
}
```
