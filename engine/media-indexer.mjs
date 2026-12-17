import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";

/**
 * Generates a dense 2-second visual contact sheet + metadata JSON for a raw video clip
 * so AI agents can visually inspect every 2-second window before choosing srcIn/srcOut
 * (preventing setup/fidgeting/swivelling frames from sneaking into an edit).
 */
export async function indexVideoClip(videoPath, outDir, { intervalSec = 2, cols = 9 } = {}) {
  const absVideo = resolve(videoPath);
  const absOut = resolve(outDir);
  await mkdir(absOut, { recursive: true });

  const base = basename(absVideo, extname(absVideo));

  // 1. Probe metadata + rotation
  const probe = spawnSync(
    "ffprobe",
    [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=width,height,r_frame_rate,duration:format=duration:stream_side_data=rotation",
      "-of", "json",
      absVideo,
    ],
    { encoding: "utf8", timeout: 10000 }
  );
  if (probe.status !== 0) {
    throw new Error(`ffprobe failed on ${absVideo}: ${probe.stderr}`);
  }
  const parsed = JSON.parse(probe.stdout);
  const stream = parsed.streams?.[0] ?? {};
  const duration = Number(stream.duration || parsed.format?.duration || 0);
  const rot = stream.side_data_list?.find((sd) => sd.rotation !== undefined)?.rotation ?? 0;
  const rotated = Math.abs(Number(rot)) === 90 || Math.abs(Number(rot)) === 270;
  const displayWidth = rotated ? stream.height : stream.width;
  const displayHeight = rotated ? stream.width : stream.height;

  // 2. Compute grid dimensions for dense contact sheet
  const totalFrames = Math.max(1, Math.ceil(duration / intervalSec));
  const rows = Math.max(1, Math.ceil(totalFrames / cols));
  const thumbW = displayHeight > displayWidth ? 180 : 320;
  const thumbH = displayHeight > displayWidth ? 320 : 180;
  const sheetPath = resolve(absOut, `${base}_${intervalSec}s_grid.jpg`);

  const ff = spawnSync(
    "ffmpeg",
    [
      "-y", "-v", "error",
      "-i", absVideo,
      "-vf", `fps=1/${intervalSec},scale=${thumbW}:${thumbH},tile=${cols}x${rows}`,
      "-frames:v", "1",
      sheetPath,
    ],
    { encoding: "utf8", timeout: 45000 }
  );
  if (ff.status !== 0) {
    throw new Error(`ffmpeg contact sheet failed on ${absVideo}: ${ff.stderr}`);
  }

  // 3. Build row/col -> timestamp lookup map so an AI reading the image knows exact seconds
  const gridMap = [];
  for (let r = 0; r < rows; r++) {
    const rowTimes = [];
    for (let c = 0; c < cols; c++) {
      const sec = (r * cols + c) * intervalSec;
      if (sec <= duration) rowTimes.push(sec);
    }
    if (rowTimes.length > 0) gridMap.push({ row: r + 1, seconds: rowTimes });
  }

  const indexData = {
    file: absVideo,
    name: base,
    duration: Math.round(duration * 100) / 100,
    displayWidth,
    displayHeight,
    rotation: Number(rot),
    intervalSec,
    grid: { cols, rows, sheetPath, rowsToSeconds: gridMap },
  };

  const jsonPath = resolve(absOut, `${base}_index.json`);
  await writeFile(jsonPath, JSON.stringify(indexData, null, 2), "utf8");
  return { ...indexData, jsonPath };
}
