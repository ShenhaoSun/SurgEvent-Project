<p align="center">
  <img src="assets/surgevent.png" width="820" alt="SurgEvent — Surgical Video Generation via Hierarchical Event Representations and Looped Refinement">
</p>
<p align="center">
  Shenhao Sun<sup>1,*</sup> · Bohan Li<sup>2,*</sup> · Yasheng SUN<sup>3,*</sup> · Pengfei Guo<sup>4</sup><br>
  Xiaozhen Wang<sup>5</sup> · Mai Rongyun<sup>6</sup> · Daguang Xu<sup>4,✉</sup> · Yueming Jin<sup>1,✉</sup>
</p>
<p align="center">
  <sub><sup>1</sup> National University of Singapore &nbsp; · &nbsp; <sup>2</sup> Shanghai Jiao Tong University &nbsp; · &nbsp; <sup>3</sup> Institute of Science Tokyo</sub><br>
  <sub><sup>4</sup> NVIDIA &nbsp; · &nbsp; <sup>5</sup> Southern Medical University &nbsp; · &nbsp; <sup>6</sup> Guangxi Medical University</sub><br>
  <sub><sup>*</sup> Equal contribution &nbsp; · &nbsp; <sup>✉</sup> Corresponding authors</sub>
</p>
<p align="center">
  <a href="#generated-example">Generated example</a> &nbsp; · &nbsp;
  <a href="#method">Method</a> &nbsp; · &nbsp;
  <a href="#run-the-demo">Run the demo</a> &nbsp; · &nbsp;
  <a href="examples/caption.json">Example JSON</a>
</p>

**SurgEvent** generates a surgical video continuation from a reference frame and a description of how instruments interact with tissue. An event such as bleeding is tied to a specific action and a requested onset time.

## Generated example

<p align="center">
  <img src="assets/tissue-fold.gif" width="540" alt="Generated laparoscopic sequence in which one instrument holds a tissue fold while the other withdraws">
</p>

The left instrument holds a tissue fold while the right tip withdraws. Watch the slit at the contact site as the tip moves away. The prompt requests bleeding at **1.84 seconds**. This is the target time supplied to the model. The animation is a resampled excerpt from the project demonstration.

## Method

![SurgEvent architecture from a reference frame and structured description to a generated clip](assets/method_overview.svg)

### 1. Describe an interaction

The scene identifies the instruments and tissue. Each action has a time interval, a physical interaction and, when relevant, an event. The onset is measured from the start of the clip.

The following excerpt comes from a separate [synthetic example](examples/caption.json) for testing the input format.

```json
{
  "event_timing": {
    "event_type": "Bleeding",
    "time_reference": "seconds_from_clip_start",
    "source_annotated_start_seconds": 2.0
  }
}
```

[Input preparation](examples/prepare_input.py) serializes the full description for the backbone’s text interface and pairs it with the reference image.

### 2. Adapt the surgical backbone

[Projection selection](surgevent/adaptation.py) identifies the generation-stream query, key, value and output matrices in all 36 transformer layers of [Cosmos-H-Surgical](https://github.com/NVIDIA-Medtech/Cosmos-H-Surgical). The remaining parameters, including the original surgical LoRA, stay frozen.

### 3. Refine the hidden state at inference

[Looped refinement](surgevent/refinement.py) reuses each of layers 17–20 twice. For a layer $L$ and hidden state $h$, each half-step computes

$$h \leftarrow h + \tfrac{1}{2}\big(L(h) - h\big).$$

The second evaluation uses the updated state. The conditioning and diffusion timestep stay fixed. This changes the number of layer calls per decoder pass from 36 to 40 while leaving the outer UniPC schedule unchanged.

## Run the demo

Use Python 3.10 or newer. The walkthrough uses the standard library and runs on CPU.

```bash
git clone https://github.com/ShenhaoSun/SurgEvent-Project.git
cd SurgEvent-Project
python demo.py
python -m unittest discover -s tests -v
```

The demo reads the synthetic caption, counts the selected projections and traces the two execution schedules with scalar stand-ins for transformer layers. If PyTorch is installed, the tests also check tensor precision and parameter freezing.

To prepare an input file with your own reference image, run the following command from the repository root.

```bash
python examples/prepare_input.py --image frame.png --caption examples/caption.json --output input.json
```

The resulting JSON includes the local image path. Keep it local if the path contains sensitive information.

## Scope

This repository illustrates the method with standalone components and a generated example. End-to-end video generation requires a compatible backbone, model weights and inference runtime. Training data, checkpoints and benchmark reproduction are outside the scope of this release. The example is for research demonstration only.
