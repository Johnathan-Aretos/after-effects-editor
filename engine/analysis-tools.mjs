import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
const mediaScript = fileURLToPath(new URL("./analysis/media.py", import.meta.url));
const rhythmScript = fileURLToPath(new URL("./analyze-rhythm.py", import.meta.url));

export const ANALYSIS_TOOLS = {
  rhythm: { tool: "Librosa / Beat This!", purpose: "Detect beats, downbeats and audio onsets." },
  motion: { tool: "OpenCV", purpose: "Find motion peaks and inspect action in source footage.", packages: ["opencv-python-headless==4.12.0.88"] },
  hands: { tool: "MediaPipe / OpenCV", purpose: "Track hand landmarks and motion; useful for preparation and craft.", packages: ["mediapipe==0.10.32"] },
  scenes: { tool: "PySceneDetect", purpose: "Detect scene boundaries in edits and references.", packages: ["scenedetect-headless==0.7.4"] },
  qc: { tool: "FFmpeg / FFprobe", purpose: "Check black frames, freezes, duration, audio loudness and peak levels.", packages: [] },
  stems: { tool: "Demucs", purpose: "Separate music into editable stems.", packages: ["demucs==4.0.1", "torch==2.5.1", "torchaudio==2.5.1", "soundfile==0.13.1"] },
  transcribe: { tool: "Whisper", purpose: "Suggest timed speech captions, with word timestamps.", packages: ["openai-whisper==20250625", "torch==2.5.1"] },
  otio: { tool: "OpenTimelineIO", purpose: "Export an editorial interchange timeline from an EDL.", packages: ["opentimelineio==0.18.1"] },
};

export async function analyzeMedia(mode, source, { output, step, neural = false, onsetsOnly = false } = {}) {
  if (!Object.hasOwn(ANALYSIS_TOOLS, mode) || typeof source !== "string" || !source) {
    throw new Error("Provide a known analysis mode and a local source path.");
  }
  const args = ["run", "--quiet", "--python", "3.11"];
  if (mode === "rhythm") {
    if (neural && onsetsOnly) throw new Error("Choose neural beats or onset-only analysis.");
    if (neural) args.push("--with", "beat-this==1.1.0");
    args.push("--script", rhythmScript, resolve(source));
    if (neural) args.push("--neural");
    if (onsetsOnly) args.push("--onsets-only");
  } else {
    for (const pkg of ANALYSIS_TOOLS[mode].packages) args.push("--with", pkg);
    args.push("python", mediaScript, mode, resolve(source));
    if (["stems", "otio"].includes(mode) && !output) throw new Error("An output path is required.");
    if (output) args.push("--output", resolve(output));
    if (step !== undefined) {
      if (!Number.isInteger(step) || step < 1) throw new Error("Step must be a positive integer.");
      args.push("--step", String(step));
    }
  }
  try {
    const { stdout } = await run("uv", args, { maxBuffer: 32 * 1024 * 1024, timeout: 15 * 60 * 1000 });
    return JSON.parse(stdout);
  } catch (error) {
    throw new Error(`${mode} failed: ${error.stderr?.trim().slice(-2000) || error.message}`);
  }
}
