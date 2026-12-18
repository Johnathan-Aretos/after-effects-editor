import { readFile, stat, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

/**
 * Resolve the reference EDL's media against a user's local media folder.
 * Never modify the reference or overwrite an existing output EDL.
 */
export async function relinkEdl(sourcePath, outputPath, { mediaDir, audioDir = mediaDir } = {}) {
  if (!mediaDir || !outputPath) throw new Error("Provide --media-dir and a new output EDL.");
  const edl = JSON.parse(await readFile(sourcePath, "utf8"));
  const missing = new Set();
  const linked = new Set();
  async function mediaPath(path, directory) {
    if (typeof path !== "string" || !path.trim()) throw new Error("Invalid media reference in EDL.");
    // Handle references originally created on Windows or POSIX.
    const local = resolve(directory, basename(path.replaceAll("\\", "/")));
    const info = await stat(local).catch(error => {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
      throw error;
    });
    if (!info?.isFile()) missing.add(local);
    else linked.add(local);
    return local;
  }

  for (const clip of edl.clips ?? []) {
    clip.file = await mediaPath(clip.file, mediaDir);
  }
  if (edl.audioPath) edl.audioPath = await mediaPath(edl.audioPath, audioDir);
  if (edl.premiereOverlayPath) edl.premiereOverlayPath = await mediaPath(edl.premiereOverlayPath, mediaDir);
  if (missing.size) throw new Error(`Missing local media:\n${[...missing].join("\n")}`);
  const output = resolve(outputPath);
  await writeFile(output, JSON.stringify(edl, null, 2) + "\n", { flag: "wx" });
  return { output, linked: [...linked], clipCount: edl.clips?.length ?? 0 };
}
