import { spawnSync } from "node:child_process";
import { access, readdir } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const AE_SKILLS_DIR = resolve(HERE, "ae-skills");
export const AE_SCRIPTS_DIR = resolve(AE_SKILLS_DIR, "scripts");
export const CUSTOM_SCRIPTS_DIR = resolve(HERE, "custom-scripts");
export const RUNNER_SH = resolve(AE_SCRIPTS_DIR, "runner.sh");

async function fileExists(p) {
  try {
    await access(p, fsConstants.R_OK);
    return true;
  } catch {
    return false;
  }
}

export async function resolveScriptPath(scriptNameOrPath) {
  if (scriptNameOrPath.includes("/") || scriptNameOrPath.includes("\\")) {
    const abs = resolve(scriptNameOrPath);
    if (await fileExists(abs)) return abs;
    throw new Error(`Script not found: ${abs}`);
  }
  const filename = scriptNameOrPath.endsWith(".jsx")
    ? scriptNameOrPath
    : `${scriptNameOrPath}.jsx`;

  // Check custom engine scripts first, then vendored adobe-agent-skills scripts.
  const customCandidate = resolve(CUSTOM_SCRIPTS_DIR, filename);
  if (await fileExists(customCandidate)) return customCandidate;

  const builtinCandidate = resolve(AE_SCRIPTS_DIR, filename);
  if (await fileExists(builtinCandidate)) return builtinCandidate;

  throw new Error(`Unknown AE script "${scriptNameOrPath}". Not found in custom-scripts or ae-skills/scripts.`);
}

export async function listAvailableScripts() {
  const [builtinFiles, customFiles] = await Promise.all([
    readdir(AE_SCRIPTS_DIR).catch(() => []),
    readdir(CUSTOM_SCRIPTS_DIR).catch(() => []),
  ]);
  return {
    custom: customFiles.filter((f) => f.endsWith(".jsx")).map((f) => f.replace(/\.jsx$/, "")).sort(),
    builtin: builtinFiles.filter((f) => f.endsWith(".jsx")).map((f) => f.replace(/\.jsx$/, "")).sort(),
  };
}

export async function runAeScript(scriptNameOrPath, args = {}, { background = true } = {}) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    throw new Error("AE script args must be a plain JSON object.");
  }
  const scriptPath = await resolveScriptPath(scriptNameOrPath);

  if (process.platform === "darwin") {
    const cliArgs = background
      ? [RUNNER_SH, "--background", scriptPath, JSON.stringify(args)]
      : [RUNNER_SH, scriptPath, JSON.stringify(args)];

    const child = spawnSync("/bin/bash", cliArgs, {
      encoding: "utf8",
      maxBuffer: 10 * 1024 * 1024,
    });

    if (child.error) {
      throw child.error;
    }

    const stdout = (child.stdout || "").trim();
    const stderr = (child.stderr || "").trim();

    let parsed = null;
    if (stdout) {
      try {
        parsed = JSON.parse(stdout);
      } catch {
        // Fall through with raw text
      }
    }

    if (child.status !== 0) {
      return {
        ok: false,
        exitCode: child.status ?? 1,
        script: scriptNameOrPath,
        data: parsed,
        rawStdout: parsed ? undefined : stdout,
        stderr: stderr || undefined,
      };
    }

    return {
      ok: true,
      exitCode: 0,
      script: scriptNameOrPath,
      data: parsed ?? { raw: stdout },
    };
  }

  // Fallback for Windows via vendored windows.mjs
  if (process.platform === "win32") {
    const { runWindows } = await import("./ae-skills/scripts/lib/windows.mjs");
    const data = await runWindows(scriptPath, args);
    const ok = !data?.error && data?.success !== false;
    return { ok, exitCode: ok ? 0 : 1, script: scriptNameOrPath, data };
  }

  throw new Error(`Live After Effects execution is supported on macOS and Windows (current: ${process.platform}).`);
}

export async function checkDoctor() {
  const state = await runAeScript("active-state", { limit: 5 });
  return {
    platform: process.platform,
    nodeVersion: process.version,
    connected: state.ok && !state.data?.error,
    ae: state.data ?? null,
    stderr: state.stderr ?? null,
    exitCode: state.exitCode,
  };
}
