# after-effects-editor

An AI-powered **Adobe After Effects editing engine** combining:
- **Live AE Bridge** — built on [`aedev-tools/adobe-agent-skills`](https://github.com/aedev-tools/adobe-agent-skills) (Apache 2.0, 66 battle-tested `.jsx` scripts + macOS JXA / Windows runner).
- **Editing Style Packs (`styles/`)** — reusable visual, typographic, color, motion, and pacing bibles so every edit for a client, channel, or vibe stays consistent.
- **High-Level Recipes (`engine/recipe-compiler.mjs` + `engine/custom-scripts/`)** — compile a Style Pack + content into validated, single-undo-group AE builds (`style-rig`, `lower-third`, `title-card`, `animate-text`, `text-pills`, `responsive-reframe`).
- **Local MCP Server (`bin/ae-mcp.mjs`) + CLI (`bin/ae-edit.mjs`) + Workspace Skill (`.agent/skills/after-effects-editor/SKILL.md`)** — zero external npm dependencies (Node 22+).

---

## Quickstart

1. Open **Adobe After Effects** and enable:
   **Settings → Scripting & Expressions → Allow Scripts to Write Files and Access Network**
2. Verify the live bridge:
   ```bash
   npm run doctor
   ```
3. Explore Style Packs & recipes:
   ```bash
   node bin/ae-edit.mjs styles
   node bin/ae-edit.mjs recipes
   ```
4. Try a dry-run recipe, then apply:
   ```bash
   node bin/ae-edit.mjs recipe style-rig --style shortform-punchy
   node bin/ae-edit.mjs recipe style-rig --style shortform-punchy --apply
   node bin/ae-edit.mjs recipe title-card --style shortform-punchy --params '{"headline":"Wait for it...","subtitle":"3 editing tricks"}' --apply
   ```
5. Visually inspect the result:
   ```bash
   node bin/ae-edit.mjs preview sheet '{"count":6}'
   ```

---

## Style plugins

Style plugins bundle visual settings, editing knowledge, validation requirements, fonts and worked examples. The first plugin, `juice-rhythm`, captures the Beetroot Rhythm v3 workflow.

```bash
node bin/ae-edit.mjs styles
node bin/ae-edit.mjs style-show juice-rhythm
node bin/ae-edit.mjs project-show beetroot-juice
node bin/ae-edit.mjs lint-edl projects/beetroot-juice-rhythm.edl.json --style juice-rhythm
# Optional audio analysis (uv and FFmpeg required)
node bin/ae-edit.mjs analyze-rhythm /path/to/music.wav --neural
node bin/ae-edit.mjs recipe title-card --style juice-rhythm
```

The agent can also call `ae_list_styles` and `ae_get_style` through MCP. The style details include the selected plugin's playbook and asset inventory. See [style plugin authoring and private asset guidance](styles/plugins/README.md).

## Media analysis

Use `node bin/ae-edit.mjs analysis-tools` or MCP `ae_list_analysis_tools` to discover local open-source media tools. The [media analysis playbook](docs/media-analysis.md) explains commands, compatible editing styles, and the Beetroot trial. All tools are optional and use isolated Python environments via uv.

## Portable media and the Juice Rhythm example

The repository includes editorial decisions, typography assets, style knowledge and analysis tools. Original camera files, music rights, private purchased assets, Adobe projects and rendered media stay in the local project folder. The Beetroot reference EDLs use relative media references under `projects/media/beetroot-juice/`.

On another machine, copy the project media folder, including `beetroot_music.wav`, and relink before rendering:

```bash
mkdir -p .ae-index
node bin/ae-edit.mjs relink-edl projects/beetroot-juice-sound-design.edl.json .ae-index/juice-local.edl.json --media-dir "/path/to/Media"
node bin/ae-edit.mjs lint-edl .ae-index/juice-local.edl.json --style juice-rhythm
node bin/ae-edit.mjs run build-montage @.ae-index/juice-local.edl.json
```

Use `--audio-dir` if the original music is in a separate folder. MCP clients can call `ae_relink_edl` with the same paths. The relinker verifies every file and creates a new edit document. Install the bundled SIL OFL fonts from `assets/juice-fonts` when needed, and confirm Adobe's font names. See [media analysis](docs/media-analysis.md) and the [Juice Rhythm playbook](styles/plugins/juice-rhythm/knowledge.md) for rebuilding the music and Foley mix and exporting to Premiere.

## Starter Style Packs

| Style ID | Format | Vibe | Default Ease |
| --- | --- | --- | --- |
| `shortform-punchy` | `1080x1920 @ 30fps` | High-retention Reels / TikTok / Shorts, kinetic pops, bold yellow accent | `snappy` (0.25s, 2f stagger) |
| `saas-clean` | `1920x1080 @ 60fps` | Clean product launch & UI motion, crisp cards, blue accent | `smooth` (0.55s, 4f stagger) |
| `editorial-doc` | `1920x1080 @ 24fps` | Restrained YouTube essay / documentary, warm tones, serif headlines | `smooth` (0.75s, 5f stagger) |
| `recipe-reel-clean` | `1080x1920 @ 29.97fps` | Warm organic recipe reel with music-sync & creation story-arc boundaries | `smooth` (`blur-fade`) |
| `apple-asmr-editorial` | `1080x1920 @ 29.97fps` | Clean Apple-inspired ASMR craft + restrained educational micro-typography | `smooth` (`apple-word-blur`) |
| `wellness-editorial-bold-italic` | `1080x1920 @ 29.97fps` | Pure white Montserrat Bold + Medium Italic eye-level lockups (`35–40%` safe zone) | `smooth` (`apple-mask-reveal`) |
| `viral-craft-hook` | `1080x1920 @ 29.97fps` | High-retention hook, fast/ASMR crunch contrast, kinetic presets | `snappy` (`overshoot-pop`) |

For font selection (Free SIL OFL, Adobe Fonts included with Creative Cloud, and Paid Boutique Foundries), mobile sizing specs, and cross-platform 9:16 safe zones, see [`docs/typography-playbook.md`](docs/typography-playbook.md) and [`styles/typography-catalog.json`](styles/typography-catalog.json).

To bind a specific project to a style with custom brand overrides, copy [`projects/example.project.json`](projects/example.project.json) to `projects/<your-project>.project.json` and pass `--project <your-project>`.

---

## Connecting the Local MCP Server

Add this entry to your MCP client config (Antigravity, Claude Code, Cursor, Codex):

```json
{
  "mcpServers": {
    "after-effects-editor": {
      "command": "node",
      "args": ["/absolute/path/to/after-effects-editor/bin/ae-mcp.mjs"]
    },
    "premiere-pro": {
      "command": "premiere-pro-mcp"
    }
  }
}
```

Exposed MCP tools:
- `ae_doctor` — verify AE connection & active comp
- `ae_inspect` — read-only project/comp/layer inspection & diagnostics
- `ae_list_styles` / `ae_get_style` — discover and load Style Packs or project bindings
- `ae_run_recipe` — compile & run style-driven motion recipes (`dryRun` by default)
- `ae_batch` — validated single-undo-group batch edits
- `ae_run_script` — run any of the 66 vendored `adobe-agent-skills` scripts or custom scripts
- `ae_preview` — capture single-frame PNG or multi-frame contact sheet

---

## Development & Tests

```bash
npm test
```

## Credits
Built on [`aedev-tools/adobe-agent-skills`](https://github.com/aedev-tools/adobe-agent-skills) (Apache 2.0, see `engine/ae-skills/LICENSE`).
