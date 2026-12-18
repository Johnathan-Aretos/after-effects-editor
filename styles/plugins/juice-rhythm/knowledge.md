# Juice Rhythm — editorial workflow

## Juicing videos

For recipe and ASMR juice edits, use the juicing section of `docs/typography-playbook.md` and `juicing` in `styles/typography-catalog.json` ahead of the general size and motion examples below. Select `juice-rhythm` for this workflow.

- Set quantities and ingredient names in Plus Jakarta Sans Bold. Reserve Playfair Display SemiBold Italic for a short opening accent. Verify PostScript names against AE’s non-substitute fonts and inspect the rendered glyphs. On this Mac AE uses `PlayfairDisplayItalic-SemiBoldItalic`. Older EDLs may request a substitute even when the layer reports the requested string.
- Use one brief label per ingredient. Preserve recipe quantities, avoid invented benefits, and leave the extraction and main pour clear. Keep spoken captions when needed.
- Check actual text bounds with `sourceRectAtTime` transformed into comp coordinates. Review the entrance, hold and exit over moving footage at phone size. Shorten copy before shrinking. Move labels clear of hands, logos and glass rims. Verify the export with platform overlays when available.

## Full music pass for juicing edits

Before choosing cuts, listen to the entire music bed and map the actual attacks, downbeats, fills and subdivisions. Lock the spout first. Work backward through the build, then forward through the pour. Use the source waveform and adjacent frames to identify knife contact rather than the start of the swing. Mark every distinct strike in a run. Preserve natural motion and move camera sound with the blade.

Use `projects/beetroot-juice-rhythm.edl.json` as the full example. Record every transition after the opener in `musicSync.cuts` keyed by unique clip name with the target music time in seconds. Record each contact in `musicSync.chops` with clipName, sourceActionSec and beatSec. Name chopping shots with Chop, Halve, Coins, Wedges or Slice so the coverage check recognizes them. Retarget ingredient labels when cuts change. Re-render the stereo mix and transparent titles.

Lint before building. After export, compare actual cut frames to the cue sheet, match each contact to the raw frames within one frame and verify the opening again. Listen through at normal speed. Cue math cannot detect a mislabeled transient, dropped strike within a run, or import rounding. Review each ingredient and the full build before delivery.

## Juicer opening and music drop

For music-backed juicing edits, anchor the main drop to the first frame juice escapes the opening spout. The hand reaching and the cut into the shot are lead-in. Keep about half a second of anticipation when footage allows.

1. Listen through the build and mark the first attack of the drop on the waveform. Record its sequence time after any music trims or offsets. Step through adjacent source frames to find the release.
2. Store EDL `musicSync` with `clipName`, `action`, `sourceActionSec` (raw file seconds) and `musicDropSec` (timeline seconds). See `projects/beetroot-juice-sync.edl.json`. Target the nearest frame. Slip picture and production sound together, preserving the music and surrounding cuts when possible. Rebuild baked mixes.
3. Run lint-edl again after every trim, retime or music change. Resolve missing-cue warnings before delivery. The check allows one frame and assumes constant speed. Re-measure speed ramps manually.
4. Mark the release in the sequence and verify the exported audio attack against adjacent frames. Review the build and release together at normal speed. Keep the main release clear of overlays.

## Portable fonts and Premiere handoff

Read `assets/juice-fonts/manifest.json` for bundled faces, recommended uses and verified AE PostScript names. Keep Plus Jakarta Sans Bold and Playfair Display SemiBold Italic as the default pair. Choose at most one alternate per role. On another machine install missing TTFs from the kit, keep each OFL.txt with its family, and recheck substitutions in Adobe.

## Reference edit

Use `projects/beetroot-juice-rhythm.edl.json` as a worked example of the beat map, ingredient overlays and payoff. Its times and source paths belong to that particular shoot. Measure the next shoot and music track independently.

## Assets

Use the bundled font manifest for approved faces. For optional purchased assets, consult the local asset inventory described in `styles/plugins/README.md`. Keep the source, installed version and permitted uses with each asset. Prefer the built-in workflow when it meets the brief.

## Audio analysis tools

Use the optional local rhythm analyzer before constructing the cue sheet. It requires uv and FFmpeg, and installs its Python dependencies into an isolated environment.

```bash
node bin/ae-edit.mjs analyze-rhythm "/path/to/music.wav" --neural
node bin/ae-edit.mjs analyze-rhythm "/path/to/chopping.MP4" --onsets-only
```

Use Beat This! beats, half-beats and downbeats as candidate musical anchors. Use Librosa onsets for nearby percussion attacks and knife sounds. Source timestamps are relative to the input file; subtract the music in-point and add its placement when editing a trimmed track. Check the waveform and adjacent picture frames before entering any cue in the EDL. The highest onset may be a hand movement, a musical fill or an unrelated sound.

On the Beetroot Rhythm v3 track, the neural beat and half-beat grid fell within one 29.97 fps frame of 21 of 24 selected timeline cues, including the drop. Librosa onsets fell within one frame of 20 of 24 cues. Librosa also recovered all eight annotated knife sounds within 36 ms. These figures compare nearby detections to existing editorial cues on one edit. They do not measure false positives or guarantee frame accuracy on new material.

Libraries and licenses: [Librosa (ISC)](https://github.com/librosa/librosa/blob/main/LICENSE.md) and [Beat This! (MIT code and published weights)](https://github.com/CPJKU/beat_this#license). Beat This! uses an optional model download. The EDL checks and picture/audio review remain the final timing verification.

## Sound and Rhythm v4.1

Use `projects/beetroot-juice-sound-design.edl.json` as the worked sound-design example. Use the motion, hand and camera-transient analyses to choose source ranges for physical events; preserve the spout cue and confirm the imported Premiere timings. Add convincing natural camera sound before adding manufactured effects. Keep a short attack and recovery around each prominent knife strike, let the drums and bass recede during the last buildup, then restore the music on the measured drop. Use source audio at natural pitch for isolated hopper, peel and mechanism impacts. Retain the quiet liquid and motor texture where it supports the footage.

If music separation is helpful, use `node bin/ae-edit.mjs analyze stems <music> --output <new-directory>` and retain the original music. The mix renderer uses the original music plus localized subtraction of the separated drums and bass to create space. Generate editable music and Foley tracks with:

```bash
uv run --script engine/analysis/mix-foley.py <edl.json> <stems-directory> <new-mix-directory> --readback <premiere-sequence-info.json>
```

The readback is the JSON returned by `premiere-call get_full_sequence_info` for the actual imported sequence. Confirm source and timeline ranges and use an explicit Premiere-only `premiereSlipFrames` correction if XML rounds a retime. Review the resulting waveforms, motion, picture frames, source audio, stems and final loudness. Treat the example's gain settings and -16.5 LUFS mix goal as creative starting points. Use separate tracks to make further balancing possible in Premiere. Check the exported file again with QC and beat analysis.
