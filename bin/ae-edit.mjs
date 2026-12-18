#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { ANALYSIS_TOOLS, analyzeMedia } from "../engine/analysis-tools.mjs";
import {
  listStyles,
  loadStyle,
  describeStyle,
  loadProjectStyle,
  validateEdlAgainstStyle,
} from "../engine/style-loader.mjs";
import {
  runAeScript,
  checkDoctor,
  listAvailableScripts,
} from "../engine/bridge.mjs";
import { RECIPES, compileRecipe } from "../engine/recipe-compiler.mjs";
import { exportPremiereXmlFromFile } from "../engine/premiere-xml.mjs";
import { callPremiereTool } from "../engine/premiere-bridge.mjs";
import { relinkEdl } from "../engine/relink-edl.mjs";
import { indexVideoClip } from "../engine/media-indexer.mjs";

async function parseJsonArg(raw) {
  if (!raw) return {};
  const text = raw.startsWith("@")
    ? await readFile(resolve(raw.slice(1)), "utf8")
    : raw;
  return JSON.parse(text.replace(/^\uFEFF/, ""));
}

function parseFlags(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith("--")) {
      const key = tok.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(tok);
    }
  }
  return { flags, positional };
}

function printHelp() {
  console.log(`after-effects-editor CLI (ae-edit)

Usage:
  ae-edit doctor                                    Verify After Effects bridge & active comp
  ae-edit state                                     Read active comp, playhead, and selection
  ae-edit styles                                    List all available Editing Style Packs
  ae-edit style-show <styleId>                      Print full JSON for a Style Pack
  ae-edit project-show <projectName|path.json>      Resolve a project's Style Pack + overrides
  ae-edit recipes                                   List all high-level style-driven recipes
  ae-edit recipe <recipeId> --style <id> [--project <name>] [--apply] [--params '{...}']
                                                    Compile & run a recipe (dry-run by default; pass --apply to mutate)
  ae-edit scripts                                   List all custom + 66 vendored AE scripts
  ae-edit run <scriptName> ['{...}'|@file.json]     Run any AE script directly
  ae-edit batch '{...}'                             Run batch-execute (include dryRun:true first)
  ae-edit preview [frame|sheet] ['{...}']           Render a preview PNG or contact sheet
  ae-edit premiere-xml <edl.json> <out.xml>         Export an EDL to Premiere Pro FCP7 XML sequence
  ae-edit premiere-doctor                           Verify live Premiere Pro CEP bridge connection
  ae-edit premiere-call <toolName> ['{...}']        Call any premiere-pro-mcp tool live against Premiere Pro
  ae-edit relink-edl <reference.json> <out.json> --media-dir <folder> [--audio-dir <folder>]
                                                    Prepare a portable reference using local footage
  ae-edit lint-edl <edl.json> --style <id>          Validate an EDL against a Style Pack's boundaries & music-sync rules
  ae-edit analysis-tools                             List available analysis tools
  ae-edit analyze <mode> <file> [--output <path>] [--step <frames>]
  ae-edit analyze-rhythm <audio|video> [--neural|--onsets-only]  Suggest beats and audio transients (requires uv and ffmpeg)
  ae-edit index-clip <video.mp4> [outDir]           Build a dense 2-second visual contact sheet + timestamp map before cutting
  ae-edit review-notes [compName]                   Read all AE Timeline/Layer Markers (editor comments) + active source timecodes
`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
    printHelp();
    return;
  }

  switch (cmd) {
    case "doctor": {
      const result = await checkDoctor();
      console.log(JSON.stringify(result, null, 2));
      if (!result.connected) process.exitCode = result.exitCode || 1;
      return;
    }

    case "state": {
      const args = await parseJsonArg(rest[0]);
      const res = await runAeScript("active-state", { limit: 10, ...args });
      console.log(JSON.stringify(res.data ?? res, null, 2));
      if (!res.ok) process.exitCode = res.exitCode;
      return;
    }

    case "styles": {
      const styles = await listStyles();
      console.log(JSON.stringify({ count: styles.length, styles }, null, 2));
      return;
    }

    case "style-show": {
      if (!rest[0]) throw new Error("Usage: ae-edit style-show <styleId|path.json>");
      const style = await loadStyle(rest[0]);
      console.log(JSON.stringify(await describeStyle(style), null, 2));
      return;
    }

    case "project-show": {
      if (!rest[0]) throw new Error("Usage: ae-edit project-show <projectName|path.json>");
      const proj = await loadProjectStyle(rest[0]);
      console.log(JSON.stringify({ ...proj, style: await describeStyle(proj.style) }, null, 2));
      return;
    }

    case "recipes": {
      console.log(JSON.stringify({ count: RECIPES.length, recipes: RECIPES }, null, 2));
      return;
    }

    case "recipe": {
      const { flags, positional } = parseFlags(rest);
      const recipeId = positional[0];
      if (!recipeId) {
        throw new Error("Usage: ae-edit recipe <recipeId> --style <styleId> [--project <name>] [--apply] [--params '{...}']");
      }
      let style;
      if (flags.project) {
        const proj = await loadProjectStyle(flags.project);
        style = proj.style;
      } else {
        style = await loadStyle(flags.style || "shortform-punchy");
      }
      const params = await parseJsonArg(flags.params);
      params.dryRun = flags.apply ? false : true;

      const compiled = compileRecipe(recipeId, style, params);
      if (flags.plan) {
        console.log(JSON.stringify({ planned: compiled }, null, 2));
        return;
      }
      const res = await runAeScript(compiled.script, compiled.args);
      console.log(JSON.stringify({ recipe: recipeId, style: style.id, ...res }, null, 2));
      if (!res.ok) process.exitCode = res.exitCode;
      return;
    }

    case "scripts": {
      const scripts = await listAvailableScripts();
      console.log(
        JSON.stringify(
          {
            customCount: scripts.custom.length,
            builtinCount: scripts.builtin.length,
            ...scripts,
          },
          null,
          2
        )
      );
      return;
    }

    case "run": {
      const [scriptName, rawArgs] = rest;
      if (!scriptName) throw new Error("Usage: ae-edit run <scriptName> ['{...}']");
      const args = await parseJsonArg(rawArgs);
      const res = await runAeScript(scriptName, args);
      console.log(JSON.stringify(res.data ?? res, null, 2));
      if (!res.ok) process.exitCode = res.exitCode;
      return;
    }

    case "batch": {
      const args = await parseJsonArg(rest[0]);
      const res = await runAeScript("batch-execute", args);
      console.log(JSON.stringify(res.data ?? res, null, 2));
      if (!res.ok) process.exitCode = res.exitCode;
      return;
    }

    case "preview": {
      const mode = rest[0] === "sheet" ? "contact-sheet" : "preview-frame";
      const rawArgs = rest[0] === "sheet" || rest[0] === "frame" ? rest[1] : rest[0];
      const args = await parseJsonArg(rawArgs);
      const res = await runAeScript(mode, args);
      console.log(JSON.stringify(res.data ?? res, null, 2));
      if (!res.ok) process.exitCode = res.exitCode;
      return;
    }

    case "premiere-xml": {
      const [edlPath, outPath] = rest;
      if (!edlPath || !outPath) {
        throw new Error("Usage: ae-edit premiere-xml <edl.json> <out.xml>");
      }
      const res = await exportPremiereXmlFromFile(edlPath, outPath);
      console.log(JSON.stringify({ ok: true, ...res }, null, 2));
      return;
    }

    case "premiere-doctor": {
      const res = await callPremiereTool("verify_premiere_connection", {});
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
      return;
    }

    case "premiere-call": {
      const [toolName, rawArgs] = rest;
      if (!toolName) throw new Error("Usage: ae-edit premiere-call <toolName> ['{...}']");
      const args = await parseJsonArg(rawArgs);
      const res = await callPremiereTool(toolName, args);
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
      return;
    }

    case "relink-edl": {
      const { flags, positional } = parseFlags(rest);
      if (positional.length !== 2 || typeof flags["media-dir"] !== "string" ||
          (flags["audio-dir"] !== undefined && typeof flags["audio-dir"] !== "string")) {
        throw new Error("Usage: ae-edit relink-edl <reference.json> <out.json> --media-dir <folder> [--audio-dir <folder>]");
      }
      const result = await relinkEdl(positional[0], positional[1], {
        mediaDir: flags["media-dir"], audioDir: flags["audio-dir"],
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    case "lint-edl": {
      const { flags, positional } = parseFlags(rest);
      const edlPath = positional[0];
      if (!edlPath) throw new Error("Usage: ae-edit lint-edl <edl.json> --style <styleId>");
      const edl = JSON.parse(await readFile(resolve(edlPath), "utf8"));
      const style = flags.project
        ? (await loadProjectStyle(flags.project)).style
        : await loadStyle(flags.style || edl.style?.id || "recipe-reel-clean");
      const report = validateEdlAgainstStyle(edl, style);
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) process.exitCode = 1;
      return;
    }

    case "analysis-tools":
      console.log(JSON.stringify(ANALYSIS_TOOLS, null, 2));
      return;

    case "analyze-rhythm":
    case "analyze": {
      const { flags, positional } = parseFlags(rest);
      const [mode, source] = cmd === "analyze-rhythm" ? ["rhythm", ...positional] : positional;
      if (!source || positional.length !== (cmd === "analyze-rhythm" ? 1 : 2)) {
        throw new Error("Usage: ae-edit analyze <mode> <file> [--output <path>] [--step <frames>]");
      }
      const result = await analyzeMedia(mode, source, {
        output: flags.output, step: flags.step === undefined ? undefined : Number(flags.step),
        neural: flags.neural === true, onsetsOnly: flags["onsets-only"] === true,
      });
      console.log(JSON.stringify(result, null, 2));
      return;
    }

    case "index-clip": {
      const [videoPath, outDir = ".ae-index"] = rest;
      if (!videoPath) throw new Error("Usage: ae-edit index-clip <video.mp4> [outDir]");
      const res = await indexVideoClip(videoPath, outDir);
      console.log(JSON.stringify({ ok: true, ...res }, null, 2));
      return;
    }

    case "review-notes": {
      const compName = rest[0];
      const res = await runAeScript("read-review-markers", compName ? { compName } : {});
      console.log(JSON.stringify(res.data ?? res, null, 2));
      if (!res.ok) process.exitCode = res.exitCode;
      return;
    }

    default:
      throw new Error(`Unknown command "${cmd}". Run "ae-edit help" for usage.`);
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ error: err.message }));
  process.exitCode = 1;
});
