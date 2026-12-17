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
2. **Pick or Inspect an Editing Style Pack**
   - List styles: `node bin/ae-edit.mjs styles`
   - Inspect a style: `node bin/ae-edit.mjs style-show shortform-punchy`
   - Or resolve a project-specific binding: `node bin/ae-edit.mjs project-show example`
   - Always honor the active Style Pack's `palette`, `typography`, `motion`, `pacing`, `captions`, and `lowerThird` tokens so every edit in a project stays cohesive.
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
5. **Visual Feedback Loop**
   - Render a frame or multi-frame contact sheet and inspect the returned PNG with `read_file`:
     ```bash
     node bin/ae-edit.mjs preview frame
     node bin/ae-edit.mjs preview sheet '{"count":6}'
     ```
6. **Custom ExtendScript Rules**
   - When writing new custom scripts in `engine/custom-scripts/`, follow the vendored rules in `engine/ae-skills/rules/` (ES3 syntax, `var`, `matchName` properties, 1-based layer/item indices, single `app.beginUndoGroup` / `app.endUndoGroup`, and `readArgs()` / `writeResult()`).
