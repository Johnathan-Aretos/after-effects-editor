---
name: after-effects-editor
description: >
  Drive Adobe After Effects via the after-effects-editor engine: inspect open
  comps, apply reusable Editing Style Packs (shortform-punchy, saas-clean,
  editorial-doc, or project configs), run high-level motion recipes, execute any
  of the 66 vendored adobe-agent-skills scripts, and visually inspect rendered
  frames and contact sheets.
---

# After Effects Editor Engine

Use this skill whenever the user asks to edit, style, animate, inspect, or render in Adobe After Effects from this workspace.

## Prerequisites
- Adobe After Effects must be open on macOS (or Windows).
- In AE: **Settings → Scripting & Expressions → Allow Scripts to Write Files and Access Network**.

## Core Workflow

1. **Check Connection & State**
   ```bash
   node bin/ae-edit.mjs doctor
   node bin/ae-edit.mjs state
   ```
2. **Pick or Inspect an Editing Style Pack & Typography Rules**
   - List styles: `node bin/ae-edit.mjs styles`
   - Inspect a style: `node bin/ae-edit.mjs style-show wellness-editorial-bold-italic`
   - Consult `docs/typography-playbook.md` and `styles/typography-catalog.json` before placing text: follow the `1080x1920` cross-platform safe box (`yPct 14%–73%`, eye-level lockup sweet spot `35%–41%`), mobile minimum font sizes (`56–64px` Bold titles, `44–52px` Italic/subtitles), and per-word `pro-text` presets (`apple-word-blur`, `apple-mask-reveal`, `kinetic-word-pop`, `editorial-char-glide`).
   - Always honor the active Style Pack's `palette`, `typography`, `motion`, `pacing`, `boundaries`, `musicSync`, and `storyArc` tokens so every edit in a project stays cohesive.
3. **Preview Before Mutating (`dryRun` first)**
   - Recipes default to dry-run; pass `--apply` only after confirming the plan:
     ```bash
     node bin/ae-edit.mjs recipe style-rig --style shortform-punchy
     node bin/ae-edit.mjs recipe style-rig --style shortform-punchy --apply
     node bin/ae-edit.mjs recipe lower-third --style shortform-punchy --params '{"title":"Alex Chen","subtitle":"Creative Director"}' --apply
     node bin/ae-edit.mjs recipe title-card --style saas-clean --params '{"headline":"Launch Day","subtitle":"Meet v2.0"}' --apply
     node bin/ae-edit.mjs recipe animate-text --style shortform-punchy --apply
     ```
4. **Use the 66 Built-in AE Scripts Directly**
   - List all scripts: `node bin/ae-edit.mjs scripts`
   - Run any script: `node bin/ae-edit.mjs run comp-detail '{"compact":true,"limit":25}'`
   - Batch edits: `node bin/ae-edit.mjs batch '{"target":{"type":"text"},"actions":[{"op":"animate-in","duration":0.3,"offsetY":60,"ease":"snappy"}],"dryRun":true}'`
5. **Visual Review & Human Feedback Loop (CRITICAL)**
   - **Before cutting any raw clip:** Never guess `srcIn`/`srcOut` from a sparse thumbnail! Run `node bin/ae-edit.mjs index-clip <video.mp4>` to generate a dense **2-second grid** and inspect it with `read_file` so setup/fidgeting/rolling frames are skipped cleanly.
   - **Lint every EDL before building:** `node bin/ae-edit.mjs lint-edl projects/<name>.edl.json --style <styleId>` (catches black gaps, speed/zoom boundary violations, and missing audio).
   - **Pick up frame-accurate human comments from AE Timeline Markers:** When the user leaves markers in After Effects (`*` or `Layer → Markers → Add Marker`) on anything that feels off, run:
     ```bash
     node bin/ae-edit.mjs review-notes
     ```
     This returns every marker's exact timestamp, comment, active video/text layers, and exact source file timecode (`sourceTimeAtMarker`) so you can fix clips directly with `node bin/ae-edit.mjs run retime-layer '{...}'` or `motion-composer` / `swap-theme`.
   - **Visual check:** Render a frame or contact sheet and inspect with `read_file`:
     ```bash
     node bin/ae-edit.mjs preview frame
     node bin/ae-edit.mjs preview sheet '{"count":6}'
     ```
6. **Custom ExtendScript Rules**
   - When writing new custom scripts in `engine/custom-scripts/`, follow the vendored rules in `engine/ae-skills/rules/` (ES3 syntax, `var`, `matchName` properties, 1-based layer/item indices, single `app.beginUndoGroup` / `app.endUndoGroup`, and `readArgs()` / `writeResult()`).
