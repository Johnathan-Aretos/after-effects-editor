#!/usr/bin/env node
/**
 * Zero-dependency local stdio MCP Server for after-effects-editor.
 * Exposes both the live Adobe After Effects bridge and the Style Pack engine.
 */
import readline from "node:readline";
import { relinkEdl } from "../engine/relink-edl.mjs";
import { ANALYSIS_TOOLS, analyzeMedia } from "../engine/analysis-tools.mjs";
import {
  listStyles,
  loadStyle,
  describeStyle,
  loadProjectStyle,
} from "../engine/style-loader.mjs";
import {
  runAeScript,
  checkDoctor,
  listAvailableScripts,
} from "../engine/bridge.mjs";
import { RECIPES, compileRecipe } from "../engine/recipe-compiler.mjs";

const SERVER_INFO = {
  name: "after-effects-editor",
  version: "0.1.0",
};

const PROTOCOL_VERSION = "2024-11-05";

const TOOLS = [
  {
    name: "ae_relink_edl",
    description: "Prepare a portable EDL for local footage; verify all files and create a new EDL without overwriting the reference.",
    inputSchema: {
      type: "object", required: ["source", "output", "mediaDir"],
      properties: { source: { type: "string" }, output: { type: "string" },
        mediaDir: { type: "string" }, audioDir: { type: "string" } },
    },
  },
  {
    name: "ae_list_analysis_tools",
    description: "Discover optional open-source media analysis tools.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "ae_analyze_media",
    description: "Analyze local media or export an EDL as OTIO. Output and step are optional except stems and otio require a new output path. Candidate detections require editorial review.",
    inputSchema: {
      type: "object", required: ["mode", "source"],
      properties: {
        mode: { type: "string", enum: Object.keys(ANALYSIS_TOOLS) },
        source: { type: "string" },
        output: { type: "string" },
        step: { type: "integer", minimum: 1 },
        neural: { type: "boolean" },
        onsetsOnly: { type: "boolean" },
      },
    },
  },
  {
    name: "ae_doctor",
    description:
      "Check connection to Adobe After Effects on this machine, reporting AE version, active comp, and selection summary.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "ae_inspect",
    description:
      "Read-only inspection of the open After Effects project: active-state, project-overview, comp-detail, layer-detail, find-layers, property-search, project-diff, preflight, expression-errors, font-inventory, or project-audit.",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: {
          type: "string",
          enum: [
            "active-state",
            "project-overview",
            "comp-detail",
            "layer-detail",
            "find-layers",
            "property-search",
            "project-diff",
            "preflight",
            "expression-errors",
            "font-inventory",
            "project-audit",
          ],
        },
        args: {
          type: "object",
          description: "Optional JSON arguments for the inspection script.",
        },
      },
    },
  },
  {
    name: "ae_list_styles",
    description:
      "List all available Editing Style Packs (format, vibe, accent color, default easing) and high-level recipes.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "ae_get_style",
    description:
      "Load a full Editing Style Pack by styleId, or resolve a project config (style + overrides) by projectName.",
    inputSchema: {
      type: "object",
      properties: {
        styleId: { type: "string", description: "Style Pack ID, e.g. shortform-punchy, saas-clean, editorial-doc" },
        projectName: { type: "string", description: "Optional project config name from projects/<name>.project.json" },
      },
    },
  },
  {
    name: "ae_run_recipe",
    description:
      "Compile and execute a Style-Pack-driven editing recipe (style-rig, animate-text, lower-third, title-card, text-pills, responsive-reframe). Defaults to dryRun=true; set apply=true after reviewing.",
    inputSchema: {
      type: "object",
      required: ["recipe"],
      properties: {
        recipe: {
          type: "string",
          enum: RECIPES.map((r) => r.id),
        },
        styleId: {
          type: "string",
          description: "Style Pack ID (default: shortform-punchy). Ignored if projectName is provided.",
        },
        projectName: {
          type: "string",
          description: "Optional project config name to resolve style + overrides.",
        },
        params: {
          type: "object",
          description: "Recipe-specific parameters (e.g. title, subtitle, headline, target, duration).",
        },
        apply: {
          type: "boolean",
          description: "Set true to apply changes to After Effects; false/omitted runs a dry-run preview.",
        },
      },
    },
  },
  {
    name: "ae_batch",
    description:
      "Execute a validated batch-execute operation (transforms, keyframes, effects, animate-in/out, stagger) in a single AE undo group. Defaults to dryRun=true unless apply=true.",
    inputSchema: {
      type: "object",
      required: ["actions"],
      properties: {
        compName: { type: "string" },
        target: { type: "object" },
        actions: { type: "array", items: { type: "object" } },
        apply: { type: "boolean" },
      },
    },
  },
  {
    name: "ae_run_script",
    description:
      "Run any of the 66 vendored adobe-agent-skills scripts or custom engine scripts by name.",
    inputSchema: {
      type: "object",
      required: ["script"],
      properties: {
        script: { type: "string", description: "Script name without .jsx (e.g. text-animator, easing-presets, srt-import)" },
        args: { type: "object", description: "JSON arguments object for the script." },
      },
    },
  },
  {
    name: "ae_preview",
    description:
      "Render a PNG of the current frame (mode='frame') or a multi-frame contact sheet (mode='sheet') from After Effects so you can visually inspect the edit.",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["frame", "sheet"], default: "frame" },
        args: { type: "object", description: "Optional preview-frame or contact-sheet arguments (e.g. { count: 6 })." },
      },
    },
  },
];

async function handleToolCall(name, args = {}) {
  switch (name) {
    case "ae_relink_edl":
      return await relinkEdl(args.source, args.output, { mediaDir: args.mediaDir, audioDir: args.audioDir });

    case "ae_list_analysis_tools":
      return ANALYSIS_TOOLS;

    case "ae_analyze_media":
      return await analyzeMedia(args.mode, args.source, args);

    case "ae_doctor":
      return await checkDoctor();

    case "ae_inspect":
      return await runAeScript(args.query, args.args ?? {});

    case "ae_list_styles": {
      const [styles, scripts] = await Promise.all([listStyles(), listAvailableScripts()]);
      return { styles, recipes: RECIPES, scriptCounts: { custom: scripts.custom.length, builtin: scripts.builtin.length } };
    }

    case "ae_get_style": {
      if (args.projectName) {
        const project = await loadProjectStyle(args.projectName);
        return { ...project, style: await describeStyle(project.style) };
      }
      if (!args.styleId) {
        throw new Error("Provide either styleId or projectName.");
      }
      return await describeStyle(await loadStyle(args.styleId));
    }

    case "ae_run_recipe": {
      const style = args.projectName
        ? (await loadProjectStyle(args.projectName)).style
        : await loadStyle(args.styleId || "shortform-punchy");
      const compiled = compileRecipe(args.recipe, style, {
        ...(args.params ?? {}),
        dryRun: args.apply !== true,
      });
      const result = await runAeScript(compiled.script, compiled.args);
      return { recipe: args.recipe, style: style.id, applied: args.apply === true, ...result };
    }

    case "ae_batch": {
      const payload = {
        ...(args.compName ? { compName: args.compName } : {}),
        ...(args.target ? { target: args.target } : {}),
        actions: args.actions,
        dryRun: args.apply !== true,
      };
      return await runAeScript("batch-execute", payload);
    }

    case "ae_run_script":
      return await runAeScript(args.script, args.args ?? {});

    case "ae_preview": {
      const script = args.mode === "sheet" ? "contact-sheet" : "preview-frame";
      return await runAeScript(script, args.args ?? {});
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

export async function handleRpcMessage(msg) {
  if (!msg || typeof msg !== "object") return null;
  const { id, method, params } = msg;

  // Notifications have no id
  if (method === "notifications/initialized" || method === "initialized") {
    return null;
  }

  try {
    if (method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      };
    }

    if (method === "ping") {
      return { jsonrpc: "2.0", id, result: {} };
    }

    if (method === "tools/list") {
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    }

    if (method === "tools/call") {
      const toolName = params?.name;
      const toolArgs = params?.arguments ?? {};
      const data = await handleToolCall(toolName, toolArgs);
      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          isError: data?.ok === false || Boolean(data?.error),
        },
      };
    }

    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    };
  } catch (err) {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32000, message: err?.message || String(err) },
    };
  }
}

// Only start stdio loop when executed directly
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/^.*\//, ""));
if (isMain) {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      return;
    }
    const response = await handleRpcMessage(parsed);
    if (response) send(response);
  });
}
