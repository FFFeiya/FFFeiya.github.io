# Radio music — notes

## 1. Licence findings (read 2026-11-28; quotes, not legal advice)
- **Commercial use of generated audio is stated as allowed, but only in the model card**: "You can strictly use the generated music for **commercial purposes**." Card metadata: `license: mit`; card text: "**License:** [MIT]".
- **The weights repository (huggingface.co/ACE-Step/Ace-Step1.5, revision 19671f406d60) has no LICENSE file**, confirmed from its file list. The MIT claim for the weights rests on the card.
- Code repository (github.com/ace-step/ACE-Step-1.5, commit ca1e85fe9430) does have LICENSE: "MIT License / Copyright (c) 2026 ACEStep".
- Training data ("Licensed Data", "Royalty-Free / No-Copyright Data", "Synthetic Data") is the publisher's own statement; I could not verify it.
- The code README also says: "verify the originality of generated works, clearly disclose AI involvement, and obtain appropriate permissions when adapting protected styles or materials". **Open decision for the developer**: the project rule is no AI attribution in files, and this request pulls the other way. Decide before any public release.
- Bundled parts: `Qwen3-Embedding-0.6B` (text encoder) is tagged apache-2.0 on Qwen's own repository; it ships here without a licence text. `vae/` is an AutoencoderOobleck; ACE-Step's separate VAE repository is tagged MIT. `third_parts/nano-vllm` (MIT, Copyright 2025 Xingkai Yu) is in the code archive and was not used.
- Licence texts and the card as read: `_music_env/licences/`.

## 2. What was downloaded (about 10.2 GB of the 12 GB allowed)
- Python packages, 3.62 GB from download.pytorch.org and pypi.org (torch 2.8.0+cu128, torchaudio, torchvision, transformers 4.57.6, diffusers 0.39.0, librosa, soundfile, pyloudnorm ...): log in `_music_env/licences/pip_install.log`. pytorch-wavelets 1.3.0 and PyWavelets 1.10.0 were added afterwards and are not in that log.
- Weights, 6.37 GB, huggingface.co/ACE-Step/Ace-Step1.5 (official), into `_music_env/models`:

| file | bytes | SHA-256 |
|---|---|---|
| acestep-v15-turbo/model.safetensors | 4,787,825,604 | 3f6e0797fad420a39bd33979eb6e840e30989e34a3794e843d23b60ec6e422d7 |
| Qwen3-Embedding-0.6B/model.safetensors | 1,191,586,416 | 0437e45c94563b09e13cb7a64478fc406947a93cb34a7e05870fc8dcd48e23fd |
| vae/diffusion_pytorch_model.safetensors | 337,431,388 | da17edb604c40deaf09e9b24974e590d1ca83a374070e5d0884cfa4bed9a99b0 |
| acestep-v15-turbo/silence_latent.pt | 3,841,215 | a778e9dd942f5e8b2c09c55370782d318834432b03dabbcdf70e6ed49ad6358b |

- All four match the hashes published by the host.
- Code archive: 8,436,040 bytes, SHA-256 86264351cddeee9a7575e726f69c619927ea6bd718b35e166e695314bbcfad7f.
- At most 0.2 GB more for a speed test after a stalled transfer. Nothing was installed system-wide.
- The planner language model (1.3 or 3.7 GB) was **not** downloaded, to stay under 12 GB. All music is DiT-only; composition is probably weaker than the publisher's own examples, which use the planner. Adding the 0.6B planner would bring the total to about 11.7 GB (untested).

## 3. How to run
From `_music_env`: `venv\Scripts\python.exe scripts\gen.py <jobs.json> <out dir>`. It works offline and disables the code's built-in auto-download (which would fetch the planner).
- `mkjobs.py`, `mkjobs2.py`: prompts and seeds. `cands.py`, `rank.py`: loop measurements. `ends.py`, `segs.py`: piano endings and ident cuts. `finalize.py`: cut, loop, loudness, export, music.json.
- Settings: turbo DiT, 8 steps, shift 3.0, bfloat16, 48 kHz output (resampled to 44.1 kHz). Prompts, seeds and cut offsets are in `music.json`.
- Time: 0.8–3.6 s per item (about 2 s for a 100 s track), peak 6.4 GB video memory, model load about 20 s.

## 4. How files were chosen
- 210 candidates were generated (66, then 144 more). Loops: ranked by tempo stability (16 s windows), similarity of the music around the loop point, level difference and timing offset at the seam. **Nothing was played or heard.** A track that ranks well here can still sound wrong.
- Loops: length is a whole number of bars at the measured tempo; the last 30 ms crossfades into the audio just before the loop start. loop_start is 0 and loop_end is the file end; OGG files decode to exactly the same sample count as the master.
- Pianos: chosen among candidates whose last note decays without a sudden drop, 15–25 s; 1 s fade on the tail.
- Idents: 2.95–3.47 s cuts from 20 s generations; start on a strong onset after a dip, end in a quiet spot, with a 0.35 s fade.
- All files: −15.93 to −16.01 LUFS, true peak at or below −1.28 dBFS, measured on the decoded OGG.

## 5. What is wrong or unverified
**Vocals were not ruled out.** No vocal detector was downloaded (one model was allowed) and nothing was heard. `glide_voiced` in music.json (share of pitched frames whose pitch slides, share of pitched frames) is a weak hint that flute, vibrato and bent notes also trigger; it was not used to reject anything. Please check for voices first.

**Style is unverified.** No measurement shows that the instruments, mood or "cheap lift music" quality match the prompts.

**The downbeat is estimated.** Loops are whole bars long, so they cannot drop a beat, but the cut may start on beat 2, 3 or 4. Estimate margin over the second-best choice: lounge_1 1.39, busy_2 1.21, busy_1 1.19, lounge_2 1.13, lounge_3 1.11 (the last two are the least certain).

| file | measured BPM (requested) | tempo spread, 16 s windows | loop similarity (1 = same) | seam: first 1 s vs last 1 s | notes |
|---|---|---|---|---|---|
| lounge_1 | 105.0 (104) | 0.34 | 0.64 | +1.4 dB | widest tempo spread |
| lounge_2 | 98.0 (98) | 0.17 | 0.67 | +1.8 dB | |
| lounge_3 | 112.0 (112) | 0.12 | 0.74 | −3.3 dB | level step at the seam is the largest; downbeat least certain |
| busy_1 | 124.0 (124) | 0.11 | 0.79 | −0.3 dB | only 61.9 s |
| busy_2 | 132.0 (132) | 0.07 | 0.55 | +1.2 dB | lowest similarity: melody or chords most likely to jump at the loop |

- No click at any seam by measurement: sample step at the wrap ≤ 0.007 against a 99.9th percentile of 0.12–0.20 elsewhere. Similarity of 0.55–0.79 means the music on the two sides is alike but not the same; a listener may notice the repeat.
- Level jumps at the wrap over 50 ms (up to 22 dB, busy_1) are within the range of that track's own bar-to-bar jumps (its max is 35 dB), because drum hits dominate.
- Loudness at −16 LUFS is loud for "quiet piano"; play the pianos well below the radio. The limiter took 2.5–3.4 dB off piano peaks, 2.4 dB off ident_4, 0.4 dB off lounge_1 and 0 elsewhere.
- Loudness of 3 s idents is less reliable than of the long tracks. Piano and ident BPM in music.json are the requested values, not verified.
- piano_2 has the highest glide hint (0.39) of the kept pianos. Noise floor of the pianos is about 45–50 dB below the peak.
- The model does not make a 2–4 s piece on its own; idents are excerpts and may sound like excerpts.

## 6. Rejected candidates (reasons measured; all in `_music_env/cand`, `cand2`, `*.an`)
- Tempo drift: busy_1_s105 (window BPM 121–133), lounge_1_s103 (97–114), lounge_1_s105.
- Seam unlike the start: lounge_3_s106 (−0.10), lounge_2_s106 (0.05), busy_2_s106 (0.21), lounge_1_s106 (0.24).
- Level step at the seam: busy_1_s106 (8.8 dB), lounge_3_s113 (7.5 dB, similarity 0.92), lounge_3_s115 (4.7 dB, similarity 0.91), lounge_1_s109 (6.9 dB).
- Close seconds: busy_1_s104 (steadier, less similar), busy_1_s120 (similarity 0.83, tempo spread 0.40), lounge_3_s122, lounge_2_s116, lounge_1_s118 (steadiest lounge_1, level step 3.2 dB).
- Pianos that failed the decay filter, and idents without a clean 2–4 s cut, are listed by `segs.py` (run from `_music_env`).

## 7. Handoff
Done: all 12 files, masters, music.json, notes. Left: a listening pass (vocals, style, downbeat feel, seam), choosing lounge/busy seeds again if a track is wrong (regenerating one is about 2 s), the licence decision in section 1. Key paths: `music/`, `_music_env/scripts/`, `_music_env/cand*`. Nothing committed or pushed.
