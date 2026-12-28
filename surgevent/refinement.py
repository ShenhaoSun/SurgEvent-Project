"""Layer-wise Euler refinement for a single decoder pass.

Each layer callable must return the updated hidden state, including its residual.
Bind conditioning and the current diffusion time before calling decoder_pass.
"""

from collections.abc import Callable, Sequence
from typing import TypeVar

State = TypeVar("State")
REFINED_LAYERS = range(17, 21)  # One-based numbering, as in the paper.


def tensor_midpoint(previous, candidate):
    """Compute the Euler half-step in at least fp32, then restore the dtype."""
    import torch

    if previous.shape != candidate.shape or previous.dtype != candidate.dtype:
        raise ValueError("Layer changed the hidden-state layout")
    if not previous.is_floating_point():
        raise TypeError("Expected a floating-point hidden state")
    work = torch.float32 if previous.element_size() < 4 else previous.dtype
    a, b = previous.to(work), candidate.to(work)
    return (a + 0.5 * (b - a)).to(previous.dtype)


def decoder_pass(
    hidden: State,
    layers: Sequence[Callable[[State], State]],
    midpoint: Callable[[State, State], State] = tensor_midpoint,
    *,
    refine: bool = True,
) -> State:
    """Evaluate 36 blocks, reusing each of blocks 17–20 for two half-steps.

    For a packed state, supply a midpoint that blends the understanding and
    generation streams separately and preserves the packing metadata.
    The caller handles normalization and the outer UniPC update.
    """
    if len(layers) != 36:
        raise ValueError("Expected the 36 layers of the surgical backbone")
    for index, layer in enumerate(layers, start=1):
        if refine and index in REFINED_LAYERS:
            for _ in range(2):
                hidden = midpoint(hidden, layer(hidden))
        else:
            hidden = layer(hidden)
    return hidden
