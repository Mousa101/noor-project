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
whisper-quantize ggml-whisper-base-ar-quran-f16.bin ggml-whisper-base-ar-quran-q8_0.bin q8_0             # whisper.cpp b5907
sha256sum ggml-whisper-base-ar-quran-q8_0.bin
```
2026-12-11: f16 has 245 tensors, **147,951,465 bytes** (the same size as whisper.cpp's own `ggml-base.bin`, as
expected for a fine-tuned base model).

**Shipped file: `ggml-whisper-base-ar-quran-q8_0.bin`, 81,768,585 bytes, SHA-256
`72194195f7d280adebec57acf2c6e01e209484322ec1cec21c275a3c0b1e3d77`.** The app checks this hash after download.

## What the converter does
The same as whisper.cpp's `models/convert-h5-to-ggml.py` (v1.9.6), with two differences:
- **No torch or transformers.** `pytorch_model.bin` is read with a restricted unpickler that only rebuilds plain
  tensor storages; anything else in the pickle is refused, so no code from the file runs.
- **Decoder context = `max_target_positions` (448).** whisper.cpp's script writes `max_length`, which is 1024 in
  this model's config and would not match its 448 positional embeddings.

## Checked so far (2026-12-11)
whisper.cpp `b5907` (`whisper-cli -l ar`) on everyayah.com per-ayah recordings, 16 kHz mono, 19 clips:
Husary 1:4, 2:1, 2:2, 2:3, 2:255, 19:1, 20:1, 36:1, 38:1, 42:2, 67:1, 67:2, 78:1, 112:1 and al-Muaiqly 2:255,
67:1, 67:2, 78:1, 112:1.
- Verbatim apart from 2:255 (both reciters): two words run together, one wrong letter, Husary with one extra word.
- The disconnected letters come out **as letters** (الم, كهيعص, يس, طه, عسق), not as their names.
- Uthmani spellings are no problem: the model writes ordinary spelling (مالك, الكتاب, الصلاة).
- **q8_0 gives exactly the f16 output on all 19 clips** at 55% of the size; q5_1 (59,707,625 bytes) adds one slip
  in 2:255. Hence q8_0.

The q8_0 transcripts are the fixture `mobile/src/features/tasmee/__tests__/fixtures/recitationTranscripts.json`
that the app's matcher is tested on (each accepted for its own ayah, every other ayah refused).

**Speed on the phone (2026-12-13, Helio G99):** see P2-T10 in `docs/IMPLEMENTATION_STATUS.md`. Use the app's `transcribeOptions`
(encoder limited to the audio, two threads, no fallback) and the patched `whisper.rn`: 0.5 s for a 6 s ayah instead of 4.7 s.

Still to check on the phone: ordinary voices and phone microphones.
