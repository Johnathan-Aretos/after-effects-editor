# Editing style plugins

Each subdirectory contains a `style.json` with the same fields as the existing flat style packs and a `knowledge.md` playbook. The style ID matches its directory. The optional `plugin` object declares repository-relative knowledge, reference EDLs and asset manifest paths. The engine discovers these automatically. Select one plugin per edit through the existing style ID, and read its knowledge before planning.

To add a style, create a new directory and style JSON, fill in its editing process and references, then use the existing CLI or MCP discovery. The same ID works with recipe compilation, project overrides and EDL validation. Style packs are declarative data. Any executable Adobe extension is installed and invoked through its own supported interface.

## Media analysis by style

Set `analysisModes` in the plugin style JSON to suggest capabilities (e.g. `["rhythm", "motion", "hands", "qc"]` for juicing). Available mode IDs are listed by `ae-edit analysis-tools` or MCP `ae_list_analysis_tools`. The style detail response exposes the recommendations plus conditional guidance for other tools. See `docs/media-analysis.md` for usage.

## Optional licensed assets

Store purchased assets outside public version control in `assets/private/<style-id>/` or use paths to their installed location. If useful, add a local `manifest.json` at the path declared by the plugin with entries such as:

```json
[
  {
    "name": "Asset display name",
    "kind": "font",
    "path": "/absolute/path/to/installed/asset",
    "version": "installed version",
    "source": "vendor or download URL",
    "license": "documented permitted use",
    "role": "opening headline"
  }
]
```

Other kinds include music, sound effects, LUTs, motion templates, stock footage and Adobe extensions. List the compatible app and version when applicable. The manifest is agent-readable inventory, not an installer. Add assets only when acquired, check availability and compatibility, and distribute according to the license. Optional assets are not needed to run the built-in style.
