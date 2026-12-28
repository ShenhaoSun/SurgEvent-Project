"""Select generation-stream attention weights on the unsharded network."""

def projection_shapes():
    """Return the expected 144 matrix names and shapes before sharding."""
    return {
        f"language_model.model.layers.{i}.self_attn.{key}_proj_moe_gen.weight":
        (rows, 4096)
        for i in range(36)
        for key, rows in (("q", 4096), ("k", 1024), ("v", 1024), ("o", 4096))
    }


def configure_adaptation(network):
    """Validate the full inventory before changing any requires_grad flags.

    Pass the base network with the language_model attribute, before wrapping
    it for distributed training. Returns the tensors to pass to the optimizer.
    """
    expected = projection_shapes()
    named = dict(network.named_parameters(remove_duplicate=False))
    for name, shape in expected.items():
        if name not in named or tuple(named[name].shape) != shape:
            raise ValueError(f"Expected {name} with shape {shape}")
    selected = [named[name] for name in expected]
    ids = {id(parameter) for parameter in selected}
    if len(ids) != len(expected) or any(
        name not in expected and id(param) in ids for name, param in named.items()
    ):
        raise ValueError("A selected projection has multiple parameter names")
    for name, param in named.items():
        param.requires_grad_(name in expected)
    return selected
