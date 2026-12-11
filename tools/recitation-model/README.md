# tools/recitation-model

Builds the on-device recitation model for Tasmee' voice reveal (ADR-040): `tarteel-ai/whisper-base-ar-quran`
(Apache-2.0) converted to whisper.cpp's ggml format, which `whisper.rn` runs on the phone. The app downloads the
file on first use and checks its SHA-256; audio never leaves the device.

**Sources** (`sources.json`, every file pinned and checked by SHA-256)
- Hugging Face `tarteel-ai/whisper-base-ar-quran` at revision `fa07a8388b0a3969473357a48146320dd8cfbd36`:
  `config.json`, `vocab.json`, `added_tokens.json`, `pytorch_model.bin` (290 MB; SHA-256 as published by
  Hugging Face's LFS pointer). Licence Apache-2.0: ship the licence and a notice of the conversion with the model.
- `openai/whisper` `mel_filters.npz` at commit `c5d42560760a05584c1c79546a098287e5a771eb` (MIT).

## Rebuild
Use a new, empty folder for every download. Nothing here is committed: the model is a build artefact.
```bash
python -I tools/recitation-model/fetch.py /path/to/new-empty-folder      # standard library only
python tools/recitation-model/convert.py /path/to/new-empty-folder ggml-whisper-base-ar-quran-f16.bin   # needs numpy
sha256sum ggml-whisper-base-ar-quran-f16.bin
```
2026-12-11: 245 tensors, f16, **147,951,465 bytes** (the same size as whisper.cpp's own `ggml-base.bin`, as
expected for a fine-tuned base model).

## What the converter does
The same as whisper.cpp's `models/convert-h5-to-ggml.py` (v1.9.6), with two differences:
- **No torch or transformers.** `pytorch_model.bin` is read with a restricted unpickler that only rebuilds plain
  tensor storages; anything else in the pickle is refused, so no code from the file runs.
- **Decoder context = `max_target_positions` (448).** whisper.cpp's script writes `max_length`, which is 1024 in
  this model's config and would not match its 448 positional embeddings.

## Checked so far
Transcribed with whisper.cpp `b5907` (`whisper-cli -l ar`) on everyayah.com per-ayah recordings (Husary and
al-Muaiqly), 16 kHz mono: 67:1, 67:2, 78:1, 112:1 verbatim; 2:255 with three slips (two words run
together, one wrong letter, one extra word at the end). Those transcripts are the fixture
`mobile/src/features/tasmee/__tests__/fixtures/recitationTranscripts.json` that the app's matcher is tested on.

Still to check: the disconnected letters (الٓمٓ, كٓهيعٓصٓ, يسٓ, طه: does the model write letters or names?), more
reciters and ordinary voices, a quantized model (smaller download, faster on the phone) against the f16 one.
