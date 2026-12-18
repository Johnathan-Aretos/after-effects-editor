import { readdir, readFile } from "node:fs/promises";
import { resolve, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { analysisGuidance } from "./analysis-guidance.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = resolve(HERE, "..");
export const STYLES_DIR = resolve(ROOT_DIR, "styles");
export const PROJECTS_DIR = resolve(ROOT_DIR, "projects");

const REQUIRED_SECTIONS = [
  "id",
  "name",
  "description",
  "format",
  "palette",
  "typography",
  "motion",
  "pacing",
  "captions",
  "lowerThird",
];

function isPlainObject(val) {
  return val !== null && typeof val === "object" && !Array.isArray(val);
}

export function deepMerge(base, override) {
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return override === undefined ? base : override;
  }
  const out = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (isPlainObject(value) && isPlainObject(out[key])) {
      out[key] = deepMerge(out[key], value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out;
}

export function validateStyle(style, sourceName = "style") {
  if (!isPlainObject(style)) {
    throw new Error(`${sourceName}: style must be a JSON object`);
  }
  const missing = REQUIRED_SECTIONS.filter((k) => !(k in style));
  if (missing.length > 0) {
    throw new Error(`${sourceName}: missing required fields: ${missing.join(", ")}`);
  }
  if (!/^[a-z0-9-]+$/.test(style.id)) {
    throw new Error(`${sourceName}: style id "${style.id}" must match ^[a-z0-9-]+$`);
  }
  return style;
}

export async function listStyles(stylesDir = STYLES_DIR) {
  const entries = await readdir(stylesDir);
  const styles = [];
  const styleFiles = entries.filter(entry => entry.endsWith(".json") && !["schema.json", "typography-catalog.json"].includes(entry))
    .map(entry => resolve(stylesDir, entry));
  const pluginsDir = resolve(stylesDir, "plugins");
  const plugins = await readdir(pluginsDir, { withFileTypes: true }).catch(error => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  for (const plugin of plugins.filter(entry => entry.isDirectory())) {
    styleFiles.push(resolve(pluginsDir, plugin.name, "style.json"));
  }
  const ids = new Set();
  for (const fullPath of styleFiles.sort()) {
    const raw = await readFile(fullPath, "utf8");
    const parsed = validateStyle(JSON.parse(raw), fullPath);
    if (ids.has(parsed.id)) throw new Error(`Duplicate style ID: ${parsed.id}`);
    ids.add(parsed.id);
    styles.push({
      id: parsed.id,
      name: parsed.name,
      version: parsed.version ?? "1.0.0",
      description: parsed.description,
      vibe: parsed.vibe ?? [],
      format: `${parsed.format.width}x${parsed.format.height} @ ${parsed.format.fps}fps`,
      accent: parsed.palette.accent,
      defaultEase: parsed.motion.defaultEase,
      path: fullPath,
      plugin: parsed.plugin,
    });
  }
  return styles;
}

export async function loadStyle(styleIdOrPath, { stylesDir = STYLES_DIR, overrides } = {}) {
  let fullPath;
  if (styleIdOrPath.endsWith(".json")) {
    fullPath = resolve(styleIdOrPath);
  } else {
    fullPath = resolve(stylesDir, `${styleIdOrPath}.json`);
  }
  const raw = await readFile(fullPath, "utf8").catch(error => {
    if (error.code !== "ENOENT" || !/^[a-z0-9-]+$/.test(styleIdOrPath)) throw error;
    fullPath = resolve(stylesDir, "plugins", styleIdOrPath, "style.json");
    return readFile(fullPath, "utf8");
  });
  const base = validateStyle(JSON.parse(raw), basename(fullPath));
  return overrides ? validateStyle(deepMerge(base, overrides), `${base.id}+overrides`) : base;
}

// Agent-facing details keep potentially lengthy playbooks out of recipe payloads.
export async function describeStyle(style) {
  const details = { ...style, analysis: analysisGuidance(style) };
  if (!style.plugin) return details;
  const plugin = style.plugin;
  const knowledge = await readFile(resolve(ROOT_DIR, plugin.knowledge), "utf8");
  const assets = await Promise.all((plugin.assetManifests ?? []).map(async path => ({
    path, entries: JSON.parse(await readFile(resolve(ROOT_DIR, path), "utf8")),
  })));
  if (plugin.optionalLocalAssets) {
    const path = plugin.optionalLocalAssets;
    const raw = await readFile(resolve(ROOT_DIR, path), "utf8").catch(error => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (raw !== null) assets.push({ path, entries: JSON.parse(raw) });
  }
  return { ...details, knowledge, assets };
}

export async function loadProjectStyle(projectNameOrPath, { projectsDir = PROJECTS_DIR, stylesDir = STYLES_DIR } = {}) {
  const filePath = projectNameOrPath.endsWith(".json")
    ? resolve(projectNameOrPath)
    : resolve(projectsDir, `${projectNameOrPath}.project.json`);
  const raw = await readFile(filePath, "utf8");
  const project = JSON.parse(raw);
  if (!project.style) {
    throw new Error(`Project config "${filePath}" is missing a "style" field.`);
  }
  const resolvedStyle = await loadStyle(project.style, {
    stylesDir,
    overrides: project.overrides,
  });
  return {
    projectName: project.projectName ?? basename(filePath, ".project.json"),
    projectPath: filePath,
    baseStyleId: project.style,
    notes: project.notes ?? "",
    referenceEdl: project.referenceEdl,
    mediaDir: project.mediaDir,
    referenceEdit: project.referenceEdit,
    style: resolvedStyle,
  };
}

/**
 * Validates an Edit Decision List (EDL) against a Style Pack's creative boundaries,
 * framing rules, speed limits, and music-sync requirements.
 */
export function validateEdlAgainstStyle(edl, style) {
  const errors = [];
  const warnings = [];
  const clips = Array.isArray(edl.clips) ? [...edl.clips] : [];
  clips.sort((a, b) => (a.compStart ?? 0) - (b.compStart ?? 0));

  const limits = style.boundaries?.speedLimits;
  const framing = style.boundaries?.framing;
  const musicSync = style.musicSync;

  if (clips.length === 0) {
    errors.push("EDL contains no video clips.");
  }

  // 1. Check timeline continuity (no black gaps or unintended overlaps)
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i];
    const start = c.compStart ?? 0;
    const dur = c.compDuration ?? 0;
    if (dur <= 0) {
      errors.push(`Clip "${c.name}" has non-positive compDuration (${dur}s).`);
    }
    if (i > 0) {
      const prev = clips[i - 1];
      const prevEnd = (prev.compStart ?? 0) + (prev.compDuration ?? 0);
      const gap = start - prevEnd;
      if (gap > 0.04) {
        errors.push(
          `Black gap of ${gap.toFixed(2)}s between "${prev.name}" (ends ${prevEnd.toFixed(2)}s) and "${c.name}" (starts ${start.toFixed(2)}s).`
        );
      } else if (gap < -0.04) {
        warnings.push(
          `Overlap of ${Math.abs(gap).toFixed(2)}s between "${prev.name}" and "${c.name}".`
        );
      }
    }

    // 2. Check speed limits
    if (limits && c.srcIn !== undefined && c.srcOut !== undefined && dur > 0) {
      const speedX = (c.srcOut - c.srcIn) / dur;
      if (limits.maxSpeedX !== undefined && speedX > limits.maxSpeedX) {
        warnings.push(
          `Clip "${c.name}" speed ${speedX.toFixed(2)}x exceeds style maxSpeedX (${limits.maxSpeedX}x).`
        );
      }
      if (limits.minSpeedX !== undefined && speedX < limits.minSpeedX) {
        warnings.push(
          `Clip "${c.name}" speed ${speedX.toFixed(2)}x is below style minSpeedX (${limits.minSpeedX}x).`
        );
      }
    }

    // 3. Check zoom framing boundaries
    if (framing?.maxScaleZoomPct !== undefined && Array.isArray(c.scaleZoom)) {
      const maxZ = Math.max(...c.scaleZoom);
      if (maxZ > framing.maxScaleZoomPct) {
        warnings.push(
          `Clip "${c.name}" zoom ${maxZ}% exceeds style maxScaleZoomPct (${framing.maxScaleZoomPct}%).`
        );
      }
    }
  }

  // 4. Check music-sync requirement
  if (musicSync?.mode === "beat-driven" && !edl.audioPath) {
    warnings.push('Style is "beat-driven" but EDL has no audioPath set.');
  }

  // A drop is tied to a source action inside the shot, even after a slip or retime.
  const cue = edl.musicSync;
  if (!cue && edl.audioPath && clips.some(c => /spout|juicer.?open/i.test(c.name))) {
    warnings.push("Juicer opening has no musicSync cue. Measure the source action and music drop.");
  }
  if (musicSync?.requireFullRhythmPass && (!cue?.cuts || !Array.isArray(cue?.chops))) {
    errors.push("This style requires a full music rhythm pass, including the opening drop, transitions and chopping cues.");
  }
  if (cue) {
    const fps = edl.fps ?? style.format?.fps ?? 29.97;
    const checkTime = (label, actual, target) => {
      if (![fps, actual, target].every(Number.isFinite) || fps <= 0 || target < 0) {
        errors.push(`Invalid time or frame rate for ${label}.`);
        return;
      }
      const drift = (actual - target) * fps;
      if (Math.abs(drift) > 1 + 1e-6) {
        errors.push(`${label} is ${Math.abs(drift).toFixed(2)} frames ${drift > 0 ? "late" : "early"} (maximum 1 frame).`);
      }
    };
    const checkAction = (hit, beat, label) => {
      const matches = clips.filter(c => c.name === hit?.clipName);
      const c = matches[0];
      if (!edl.audioPath || !hit?.clipName || matches.length !== 1 ||
          ![c.srcIn, c.srcOut, c.compStart, c.compDuration, hit.sourceActionSec].every(Number.isFinite) ||
          c.compDuration <= 0 || hit.sourceActionSec < c.srcIn || hit.sourceActionSec >= c.srcOut) {
        errors.push(`Invalid musicSync cue for ${label}. Supply music, a unique clip and an action inside its source range.`);
        return;
      }
      const fraction = (hit.sourceActionSec - c.srcIn) / (c.srcOut - c.srcIn);
      checkTime(`${label}: "${c.name}" action`, c.compStart + fraction * c.compDuration, beat);
    };
    checkAction(cue, cue.musicDropSec, "Music drop sync");
    const chops = Array.isArray(cue.chops) ? cue.chops : [];
    const fullPass = cue.cuts !== undefined || cue.chops !== undefined;
    if (!fullPass && clips.length > 1) warnings.push("Only the drop is checked. Map transition and chop beats for a full rhythm pass.");
    if (fullPass) {
      for (const c of clips.slice(1)) {
        checkTime(`Transition into "${c.name}"`, c.compStart, cue.cuts?.[c.name]);
      }
      for (const name of Object.keys(cue.cuts ?? {})) {
        if (clips.slice(1).filter(c => c.name === name).length !== 1) errors.push(`Unmatched transition cue: ${name}`);
      }
      for (const c of clips) {
        if (/chop|halve|coins|wedges|slice/i.test(c.name) && !chops.some(h => h?.clipName === c.name)) {
          errors.push(`Missing chop cue for "${c.name}".`);
        }
      }
      for (const hit of chops) checkAction(hit, hit?.beatSec, "Chop sync");
    }
  }

  return {
    ok: errors.length === 0,
    styleId: style.id,
    clipCount: clips.length,
    titleCount: (edl.titles || []).length,
    errors,
    warnings,
  };
}

