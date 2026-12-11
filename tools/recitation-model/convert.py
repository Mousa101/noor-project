"""Converts the fetched Hugging Face checkpoint (fetch.py) into whisper.cpp's ggml format (f16), as
whisper.cpp's models/convert-h5-to-ggml.py does, with two differences:

- No torch or transformers. pytorch_model.bin is a zip of raw tensor storages plus a pickle; it is read with a
  restricted unpickler that only rebuilds plain tensors (anything else in the pickle is refused, so no code from
  the file runs).
- The decoder context is `max_target_positions` (448). whisper.cpp's script writes `max_length`, which is 1024 in
  this model's config and would not match its 448 positional embeddings.

    python -I tools/recitation-model/convert.py <fetched-folder> <output.bin>

Needs numpy.
"""
import json
import pickle
import struct
import sys
import zipfile
from collections import OrderedDict
from pathlib import Path

import numpy as np

STORAGE_DTYPES = {
    "FloatStorage": np.float32,
    "HalfStorage": np.float16,
    "DoubleStorage": np.float64,
    "LongStorage": np.int64,
    "IntStorage": np.int32,
}

# Hugging Face names → whisper.cpp names (from whisper.cpp's convert-h5-to-ggml.py).
CONV_MAP = {
    "self_attn.k_proj": "attn.key",
    "self_attn.q_proj": "attn.query",
    "self_attn.v_proj": "attn.value",
    "self_attn.out_proj": "attn.out",
    "self_attn_layer_norm": "attn_ln",
    "encoder_attn.q_proj": "cross_attn.query",
    "encoder_attn.v_proj": "cross_attn.value",
    "encoder_attn.out_proj": "cross_attn.out",
    "encoder_attn_layer_norm": "cross_attn_ln",
    "fc1": "mlp.0",
    "fc2": "mlp.2",
    "final_layer_norm": "mlp_ln",
    "encoder.layer_norm.bias": "encoder.ln_post.bias",
    "encoder.layer_norm.weight": "encoder.ln_post.weight",
    "encoder.embed_positions.weight": "encoder.positional_embedding",
    "decoder.layer_norm.bias": "decoder.ln.bias",
    "decoder.layer_norm.weight": "decoder.ln.weight",
    "decoder.embed_positions.weight": "decoder.positional_embedding",
    "decoder.embed_tokens.weight": "decoder.token_embedding.weight",
    "proj_out.weight": "decoder.proj.weight",
}


def rebuild_tensor(storage, offset, size, stride, *_rest):
    item = storage.itemsize
    view = np.lib.stride_tricks.as_strided(storage[offset:], shape=tuple(size), strides=tuple(s * item for s in stride))
    return np.array(view)


class _StorageType:
    def __init__(self, name):
        self.dtype = STORAGE_DTYPES[name]


def load_state_dict(path: Path) -> "OrderedDict[str, np.ndarray]":
    with zipfile.ZipFile(path) as z:
        pkl = next(n for n in z.namelist() if n.endswith("/data.pkl"))
        root = pkl[: -len("data.pkl")]

        class Restricted(pickle.Unpickler):
            def find_class(self, module, name):
                if (module, name) == ("collections", "OrderedDict"):
                    return OrderedDict
                if (module, name) == ("torch._utils", "_rebuild_tensor_v2"):
                    return rebuild_tensor
                if module == "torch" and name in STORAGE_DTYPES:
                    return _StorageType(name)
                raise pickle.UnpicklingError(f"refused {module}.{name}")

            def persistent_load(self, pid):
                kind, storage_type, key, _location, _numel = pid
                if kind != "storage" or not isinstance(storage_type, _StorageType):
                    raise pickle.UnpicklingError(f"unexpected persistent id {pid!r}")
                return np.frombuffer(z.read(f"{root}data/{key}"), dtype=storage_type.dtype)

        with z.open(pkl) as f:
            return Restricted(f).load()


def bytes_to_unicode():
    bs = list(range(ord("!"), ord("~") + 1)) + list(range(ord("¡"), ord("¬") + 1)) + list(range(ord("®"), ord("ÿ") + 1))
    cs = bs[:]
    n = 0
    for b in range(2**8):
        if b not in bs:
            bs.append(b)
            cs.append(2**8 + n)
            n += 1
    return dict(zip(bs, [chr(c) for c in cs]))


def ggml_name(hf: str) -> str:
    nn = hf.split(".")[1:]  # drop "model."
    if nn[1] == "layers":
        nn[1] = "blocks"
        inner = ".".join(nn[3:-1])
        if inner == "encoder_attn.k_proj":
            mapped = "attn.key" if nn[0] == "encoder" else "cross_attn.key"
        else:
            mapped = CONV_MAP[inner]
        return ".".join(nn[:3] + [mapped] + nn[-1:])
    name = ".".join(nn)
    return CONV_MAP.get(name, name)


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit("usage: convert.py <fetched-folder> <output.bin>")
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    hp = json.loads((src / "config.json").read_text(encoding="utf-8"))
    tokens = json.loads((src / "vocab.json").read_text(encoding="utf-8"))
    n_mels = hp["num_mel_bins"]
    with np.load(src / "mel_filters.npz") as f:
        filters = f[f"mel_{n_mels}"].astype(np.float32)
    state = load_state_dict(src / "pytorch_model.bin")

    with out.open("wb") as f:
        f.write(struct.pack("i", 0x67676D6C))  # "ggml"
        for v in (
            hp["vocab_size"],
            hp["max_source_positions"],
            hp["d_model"],
            hp["encoder_attention_heads"],
            hp["encoder_layers"],
            hp["max_target_positions"],
            hp["d_model"],
            hp["decoder_attention_heads"],
            hp["decoder_layers"],
            n_mels,
            1,  # f16
        ):
            f.write(struct.pack("i", v))
        f.write(struct.pack("ii", *filters.shape))
        filters.tofile(f)

        decoder = {v: k for k, v in bytes_to_unicode().items()}
        f.write(struct.pack("i", len(tokens)))
        for text, _ in sorted(tokens.items(), key=lambda kv: kv[1]):
            raw = bytes(decoder[c] for c in text)
            f.write(struct.pack("i", len(raw)))
            f.write(raw)

        written = 0
        for hf, tensor in state.items():
            if hf == "proj_out.weight":
                continue  # tied to the token embedding
            name = ggml_name(hf)
            data = np.squeeze(tensor).astype(np.float16)
            if name in ("encoder.conv1.bias", "encoder.conv2.bias"):
                data = data.reshape(data.shape[0], 1)
            n_dims = data.ndim
            ftype = 1
            if n_dims < 2 or name in ("encoder.conv1.bias", "encoder.conv2.bias", "encoder.positional_embedding", "decoder.positional_embedding"):
                data = data.astype(np.float32)
                ftype = 0
            encoded = name.encode("utf-8")
            f.write(struct.pack("iii", n_dims, len(encoded), ftype))
            for i in range(n_dims):
                f.write(struct.pack("i", data.shape[n_dims - 1 - i]))
            f.write(encoded)
            np.ascontiguousarray(data).tofile(f)
            written += 1
    print(f"wrote {written} tensors to {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
