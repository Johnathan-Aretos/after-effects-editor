# Media analysis for editing agents

Use the shared tools through `node bin/ae-edit.mjs analysis-tools` or MCP `ae_list_analysis_tools`. Every style returned by `style-show` or `ae_get_style` includes its suggested and conditional analysis modes. The tools read local media and return JSON. Stems and OTIO create new output artifacts. Install uv, FFmpeg and FFprobe. uv resolves Python packages in isolated environments. Model downloads happen when first needed. No new npm packages are required.

## Decide which tools to use

| Editing need | Command mode | Use |
|---|---|---|
| Beat-driven recipes, crafts, workout, short-form montage | rhythm | Analyze the intended music. Use neural beats/downbeats and nearby onsets. Run onset-only on camera audio to find impacts. |
| Chops, pours, craft movements, sports | motion | OpenCV optical flow scores sampled frames. Use step 1 around precise actions. Inspect actual footage. |
| Hands preparing ingredients, demonstrating a product | hands | MediaPipe supplies wrist and index-tip positions in normalized image coordinates. Compare trajectories with motion and audio; occluded tools/hands can cause misses. |
| Analyze a reference reel, essay or existing edit | scenes | PySceneDetect proposes hard cuts and scene ranges. Similar shots may merge. Measure pace from confirmed cuts. |
| Interviews, tutorials, product narration | transcribe | Whisper proposes words and source timestamps. Check proper names, speech presence and captions. For ASMR use only when speech is actually present. |
| Music-led sound design, social reels | stems | Demucs separates estimated drums, bass, vocals and other instruments. Preserve the original and audition each stem, especially for ASMR. |
| Moving cuts to another editor or archiving | otio | Export cuts, time ranges, file references, linear speed effects and timing markers. Check adapter and NLE support, particularly retimes. |
| Every finished edit | qc | FFprobe/FFmpeg report format, black intervals, freeze starts, integrated LUFS and true peak. Inspect the measured result with the creative brief. |

## Commands

```bash
node bin/ae-edit.mjs analyze rhythm music.wav --neural
node bin/ae-edit.mjs analyze rhythm camera.mp4 --onsets-only
node bin/ae-edit.mjs analyze motion camera.mp4 --step 1
node bin/ae-edit.mjs analyze hands camera.mp4 --step 3
node bin/ae-edit.mjs analyze scenes reference.mp4
node bin/ae-edit.mjs analyze transcribe narration.mp4
node bin/ae-edit.mjs analyze stems music.wav --output /path/to/new-stems
node bin/ae-edit.mjs analyze otio projects/edit.edl.json --output /path/to/edit.otio
node bin/ae-edit.mjs analyze qc final.mp4
```

MCP `ae_analyze_media` accepts `mode`, `source`, optional `step`, `neural`, `onsetsOnly`, and `output`. The existing `analyze-rhythm` alias continues to work. The motion step controls how many source frames elapse between samples. A step of one is recommended for frame-adjacent action checks. The output path is used only for OTIO and stems and must be new.

## Composition and verification

For juice-rhythm use the actual music and footage to propose transition and action cues. Compare the onset and motion results to the individual pictures. Place confirmed events in EDL musicSync and run the style lint. The tools supply observations, not recipe semantics or final timing judgments. QC results flag potential defects and report levels without normalizing or changing the export.

For OTIO the source EDL is authoritative for exact source in/out, sound mix, motion and titles. Linear retimes and references travel as timeline data. The original music is a reference track, not the baked ASMR mix. Text becomes markers; the OTIO export does not recreate native titles, grades or audio processing. Use the existing Premiere handoff for full editorial and visual fidelity.

## Upstream projects

- [Librosa](https://github.com/librosa/librosa) (ISC), [Beat This!](https://github.com/CPJKU/beat_this) (MIT code and weights).
- [OpenCV](https://github.com/opencv/opencv) (Apache 2.0), [MediaPipe](https://github.com/google-ai-edge/mediapipe) (Apache 2.0 code). The Hand Landmarker task model is fetched from Google's official model release on first use.
- [PySceneDetect](https://github.com/Breakthrough/PySceneDetect) (BSD 3-Clause).
- [FFmpeg](https://ffmpeg.org/legal.html) (license depends on build configuration).
- [Demucs](https://github.com/facebookresearch/demucs) (MIT code, original repository archived; isolated compatibility versions pinned). Uses the published htdemucs checkpoint.
- [Whisper](https://github.com/openai/whisper) (MIT code and weights).
- [OpenTimelineIO](https://github.com/AcademySoftwareFoundation/OpenTimelineIO) (Apache 2.0).

## Beetroot Rhythm v3 trial

Tested with the 44.378-second export, original soundtrack and ginger source clip. See the existing juice-rhythm example for the annotated cues.

| Mode | Observed result |
|---|---|
| rhythm | 105.26 BPM, 78 neural beats, 20 downbeats, exact 36.62 s drop candidate. |
| motion | 510 source frames sampled at 29.97 fps. Motion falls sharply after the ginger strike; in the spout footage its score rises through source frames 172–174 as liquid starts to escape. Other movements also produce large peaks. |
| hands | Detected a hand in 241 of 510 frames, including the strike frames around 6.604 s. |
| scenes | 11 of 15 reference cuts detected, all aligned to the cut frames. Four similar-looking transitions missed. |
| transcribe | No speech segments in the instrumental/ASMR export; a separate synthesized recipe sentence was transcribed correctly with eight word timestamps. |
| stems | Four full-duration stereo WAV stems at 44.1 kHz. Audition before substituting any music. |
| otio | Read back the timeline with 16 cuts, 32 markers and 1,330 timeline frames. |
| qc | 44.378 seconds, no reported black or freeze intervals, -20.4 integrated LUFS and -0.9 dBTP. |

The trial establishes a working integration on the existing footage. The detectors need evaluation on additional styles and different media conditions.
