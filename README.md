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
  <sub><strong><a href="https://shenhaosun.github.io/SurgEvent-Project/">Project&nbsp;Page</a></strong>&nbsp;│&nbsp;Paper&nbsp;(soon) │ <strong><a href="#video">Video</a>&nbsp;│&nbsp;<a href="#citation">Citation</a></strong></sub>
</p>

**SurgEvent** generates a surgical video from a reference frame and a structured event description.

- **Event conditioning** ties the requested onset to an instrument action and its effect on tissue.
- **Looped refinement** reuses four transformer layers at inference without adding trainable parameters.

This repository includes a generated clip, an input preparation script and a CPU walkthrough of the method. The training pipeline, model weights and end-to-end video inference runtime are not included.

## Video

<p align="center">
  <img src="assets/tissue-fold.gif" width="540" alt="Generated laparoscopic sequence in which one instrument holds a tissue fold while the other withdraws">
</p>

Watch the slit as the right instrument withdraws and the left instrument holds the tissue fold. The requested bleeding onset is **1.84 s** from the start of the clip. This GIF is a resampled excerpt from the supplementary video.

## Method

![SurgEvent conditions a video Transformer on the first frame and structured events with timing, refines layers 17–20, then uses UniPC and a VAE to generate video.](assets/method_overview.png)

*The paper’s architecture diagram shows how event timing enters the text condition and how each selected layer reuses its weights. Frame thumbnails are schematic.*

### 1. Hierarchical event representation

The scene identifies the instruments and tissue. Each action groups a time interval, instrument behavior and physical interaction with an optional event type and onset. In the clip above, the bleeding event belongs to the withdrawal of the right instrument.

The second action in `examples/caption.json` illustrates this association. We reconstructed the description and estimated the action boundaries from the supplementary video for this walkthrough. The **1.84 s target** comes directly from the on-screen annotation.

```json
{
  "time": "1.25-3.0 seconds",
  "description": "The right instrument withdraws from the slit.",
  "physical_description": {
    "interaction": "The right tip leaves the slit margin while the left instrument holds the fold."
  },
  "event_timing": {
    "event_type": "Bleeding",
    "time_reference": "seconds_from_clip_start",
    "source_annotated_start_seconds": 1.84
  }
}
```

**Time-to-Event (TTE)** expresses how far video time $t$ is from the target onset $\tau_j$ of the event linked to action $j$. Both times are measured in seconds from the start of the clip.

$$\Delta_j(t) = \tau_j - t$$

At 1.34 s, the target is 0.50 s away. At 1.84 s, TTE is zero. At 2.34 s, it is −0.50 s. These values describe the requested timing, independent of when bleeding becomes visible in the generated video.

`examples/prepare_input.py` packages the full description, including the target onset, as a prompt for the backbone’s native text interface. The CPU walkthrough calculates TTE for illustration.

### 2. Backbone adaptation

SurgEvent adapts Cosmos-H-Surgical v0.3.1 using masked flow matching on paired clips and descriptions. `surgevent/adaptation.py` selects the generation-stream query, key, value and output projections in all 36 Transformer layers. The Surgical LoRA and all other weights stay frozen. Training uses one evaluation per layer.

### 3. Looped Transformer refinement

`surgevent/refinement.py` applies two Euler half-steps to each of layers 17–20 at inference. For a complete layer $B_k$ and hidden state $h$, the update is

$$h^{(r+1)} = \tfrac{1}{2}h^{(r)} + \tfrac{1}{2}B_k(h^{(r)}), \quad r = 0,1.$$

The second evaluation reuses the same weights on the intermediate state. Conditioning and diffusion time stay fixed. Each backbone pass takes **40 layer calls instead of 36**. The outer sampler still runs 50 UniPC steps with guidance 3.0 and shift 5.0. The frozen VAE decodes 93 frames at 16 FPS and 832 × 480 resolution.

## Quick start

### Trace the method on CPU

Use Python 3.10 or newer. The walkthrough runs with the standard library and prints a trace of the decoder using scalar operations in place of transformer layers.

```bash
git clone https://github.com/ShenhaoSun/SurgEvent-Project.git
cd SurgEvent-Project
python demo.py
python -m unittest discover -s tests -v
```

Look for the **1.84 s** target, signed TTE values, **144 projection matrices** (36 layers × 4 projections) and **36 → 40 layer calls**. The walkthrough uses expected projection shapes without loading a checkpoint. With PyTorch installed, the tests also check tensor precision and parameter freezing.

### Prepare a model input

Place your reference image at `frame.png` in the repository root, or replace that path below. This command writes a JSON file.

```bash
python examples/prepare_input.py --image frame.png --caption examples/caption.json --output input.json
```

The script checks the image header and, when Pillow is installed, decodes the image. Use chronological action intervals in seconds, such as `1.25-3.0 seconds`, and describe the physical interaction for each action. For this example format, an event onset must fall within its action and use `seconds_from_clip_start`. The output includes your local image path.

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
