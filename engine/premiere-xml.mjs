import { readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { basename, resolve } from "node:path";

function probeMediaInfo(filePath) {
  try {
    const res = spawnSync(
      "ffprobe",
      [
        "-v", "error",
        "-select_streams", "v:0",
        "-show_entries", "stream=width,height,duration:format=duration:stream_side_data=rotation",
        "-of", "json",
        filePath,
      ],
      { encoding: "utf8", timeout: 5000 }
    );
    if (res.status === 0 && res.stdout) {
      const parsed = JSON.parse(res.stdout);
      const stream = parsed.streams?.[0];
      const dur = Number(stream?.duration || parsed.format?.duration || 0);
      if (stream?.width && stream?.height) {
        const rot = stream.side_data_list?.find((sd) => sd.rotation !== undefined)?.rotation ?? 0;
        const rotated = Math.abs(Number(rot)) === 90 || Math.abs(Number(rot)) === 270;
        return {
          width: rotated ? stream.height : stream.width,
          height: rotated ? stream.width : stream.height,
          durationSec: dur > 0 ? dur : null,
        };
      }
      if (dur > 0) return { durationSec: dur };
    }
  } catch {
    // Fall back to sequence defaults
  }
  return null;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function pathToFileUrl(filePath) {
  const abs = resolve(filePath);
  const encoded = abs
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return `file://localhost${encoded}`;
}

/**
 * Generates a Final Cut Pro 7 XML (XMEML v4) file that Adobe Premiere Pro
 * imports natively as an editable sequence with cuts, speed changes,
 * scale-to-fill framing, and synced music audio.
 */
export function buildPremiereXml(edl) {
  const seqName = edl.compName || "AI Montage Edit";
  const width = edl.width || 1080;
  const height = edl.height || 1920;
  const fps = edl.fps || 29.97;
  const isNtsc = Math.abs(fps - 29.97) < 0.05 || Math.abs(fps - 23.976) < 0.05;
  const timebase = Math.round(fps);
  const toFrames = (sec) => Math.max(0, Math.round(sec * fps));
  const totalFrames = toFrames(edl.duration || 44.38);

  // Deduplicate media file IDs and probe true display dimensions & duration (respecting -90/+90 rotation)
  const fileIds = new Map();
  let nextFileIdx = 1;
  const getFileMeta = (filePath, isVideo = true) => {
    if (!fileIds.has(filePath)) {
      const info = isVideo ? probeMediaInfo(filePath) : null;
      fileIds.set(filePath, {
        id: `file-${nextFileIdx++}`,
        name: basename(filePath),
        pathurl: pathToFileUrl(filePath),
        width: info?.width ?? width,
        height: info?.height ?? height,
        durationFrames: info?.durationSec ? toFrames(info.durationSec) : totalFrames,
        emitted: false,
      });
    }
    return fileIds.get(filePath);
  };

  const videoTrack = (clips, prefix) => clips
    .map((clip, idx) => {
      const fMeta = getFileMeta(clip.file, true);
      const baseFillScale =
        Math.round(Math.max(width / fMeta.width, height / fMeta.height) * 10000) / 100;
      const startF = toFrames(clip.compStart || 0);
      // Round shared cut boundaries once to avoid a frame of overlap or black.
      const durF = Math.max(1, toFrames((clip.compStart || 0) + (clip.compDuration || 2.0)) - startF);
      const endF = startF + durF;
      const srcInF = toFrames(clip.srcIn || 0);
      const srcOutF = Math.min(
        fMeta.durationFrames,
        toFrames(clip.srcOut || (clip.srcIn || 0) + (clip.compDuration || 2.0))
      );
      const srcSpanF = Math.max(1, srcOutF - srcInF);
      const speedFactor = srcSpanF / durF;
      const speedPct = Math.round(speedFactor * 10000) / 100;

      // In FCP7 XML (xmeml v4), Premiere multiplies clipitem <in>/<out> by speedFactor!
      // Therefore <in> and <out> must be in retimed timeline frames (out - in === durF).
      const hasSpeedChange = Math.abs(speedPct - 100) > 1;
      // Optional importer compensation measured against the actual Premiere timeline.
      // Express it in retimed XML frames; the source EDL timing remains authoritative.
      const sourceSlip = clip.premiereSlipFrames ?? 0;
      if (!Number.isInteger(sourceSlip)) throw new Error(`Invalid Premiere slip for "${clip.name}"`);
      const clipInF = (hasSpeedChange ? Math.round(srcInF / speedFactor) : srcInF) + sourceSlip;
      if (clipInF < 0) throw new Error(`Premiere slip precedes source start for "${clip.name}"`);
      const clipOutF = clipInF + durF;
      const clipDurationF = hasSpeedChange
        ? Math.max(clipOutF, Math.round(fMeta.durationFrames / speedFactor))
        : fMeta.durationFrames;

      const fileBlock = fMeta.emitted
        ? `<file id="${fMeta.id}"/>`
        : (() => {
            fMeta.emitted = true;
            return `<file id="${fMeta.id}">
              <name>${escapeXml(fMeta.name)}</name>
              <pathurl>${escapeXml(fMeta.pathurl)}</pathurl>
              <rate>
                <timebase>${timebase}</timebase>
                <ntsc>${isNtsc ? "TRUE" : "FALSE"}</ntsc>
              </rate>
              <media>
                <video>
                  <samplecharacteristics>
                    <width>${fMeta.width}</width>
                    <height>${fMeta.height}</height>
                  </samplecharacteristics>
                </video>
              </media>
            </file>`;
          })();

      const scaleStart = clip.scaleZoom
        ? Math.round(baseFillScale * (clip.scaleZoom[0] / 100) * 100) / 100
        : baseFillScale;
      const scaleEnd = clip.scaleZoom
        ? Math.round(baseFillScale * (clip.scaleZoom[1] / 100) * 100) / 100
        : baseFillScale;

      const scaleKeyframes = clip.scaleZoom
        ? `
                <keyframe>
                  <when>${clipInF}</when>
                  <value>${scaleStart}</value>
                </keyframe>
                <keyframe>
                  <when>${clipOutF}</when>
                  <value>${scaleEnd}</value>
                </keyframe>`
        : "";

      const speedFilter = hasSpeedChange
        ? `
            <filter>
              <effect>
                <name>Time Remap</name>
                <effectid>timeremap</effectid>
                <effectcategory>motion</effectcategory>
                <effecttype>motion</effecttype>
                <mediatype>video</mediatype>
                <parameter>
                  <parameterid>variablespeed</parameterid>
                  <name>variablespeed</name>
                  <value>0</value>
                </parameter>
                <parameter>
                  <parameterid>speed</parameterid>
                  <name>speed</name>
                  <valuemin>-100000</valuemin>
                  <valuemax>100000</valuemax>
                  <value>${speedPct}</value>
                </parameter>
              </effect>
            </filter>`
        : "";

      const motionFilter =
        clip.scaleZoom || Math.abs(baseFillScale - 100) > 0.5
          ? `
            <filter>
              <effect>
                <name>Basic Motion</name>
                <effectid>basic</effectid>
                <effectcategory>motion</effectcategory>
                <effecttype>motion</effecttype>
                <mediatype>video</mediatype>
                <parameter>
                  <parameterid>scale</parameterid>
                  <name>Scale</name>
                  <valuemin>0</valuemin>
                  <valuemax>1000</valuemax>
                  <value>${scaleStart}</value>${scaleKeyframes}
                </parameter>
              </effect>
            </filter>`
          : "";

      return `
          <clipitem id="clipitem-${prefix}-${idx + 1}">
            <name>${escapeXml(clip.name || fMeta.name)}</name>
            <enabled>TRUE</enabled>
            <duration>${clipDurationF}</duration>
            <rate>
              <timebase>${timebase}</timebase>
              <ntsc>${isNtsc ? "TRUE" : "FALSE"}</ntsc>
            </rate>
            <start>${startF}</start>
            <end>${endF}</end>
            <in>${clipInF}</in>
            <out>${clipOutF}</out>
            ${fileBlock}${motionFilter}${speedFilter}
          </clipitem>`;
    })
    .join("\n");

  const videoItemsXml = videoTrack(edl.clips || [], "v");
  const overlay = edl.premiereOverlayPath
    ? `<track>${videoTrack([{
        name: "Animated titles",
        file: edl.premiereOverlayPath,
        compDuration: totalFrames / fps,
      }], "overlay")}</track>`
    : "";

  // Markers for all titles / ingredient callouts so they show up right on the Premiere timeline!
  const sync = edl.musicSync;
  const markersXml = [
    ...(edl.titles || []),
    ...(sync?.chops || []).map(hit => ({
      text: "Chop • " + hit.clipName, startTime: hit.beatSec, duration: 1 / fps, role: "sync"
    })),
    ...(Number.isFinite(sync?.musicDropSec) ? [{
      text: "DROP • " + sync.action, startTime: sync.musicDropSec, duration: 1 / fps, role: "sync"
    }] : []),
  ]
    .map((t) => {
      const inF = toFrames(t.startTime || 0);
      const outF = toFrames((t.startTime || 0) + (t.duration || 2.5));
      return `
      <marker>
        <name>${escapeXml(t.text.replace(/\n/g, " "))}</name>
        <comment>${escapeXml(t.role === "sync" ? `Music cue at ${t.startTime}s` : `Role: ${t.role || "label"} | yPct: ${t.yPct ?? 74}%`)}</comment>
        <in>${inF}</in>
        <out>${outF}</out>
      </marker>`;
    })
    .join("\n");

  let audioTrackXml = "";
  if (edl.audioPath) {
    const aMeta = getFileMeta(edl.audioPath, false);
    audioTrackXml = `
        <track>
          <clipitem id="clipitem-a-1">
            <name>Music_Track</name>
            <enabled>TRUE</enabled>
            <duration>${totalFrames}</duration>
            <rate>
              <timebase>${timebase}</timebase>
              <ntsc>${isNtsc ? "TRUE" : "FALSE"}</ntsc>
            </rate>
            <start>0</start>
            <end>${totalFrames}</end>
            <in>0</in>
            <out>${totalFrames}</out>
            <file id="${aMeta.id}">
              <name>${escapeXml(aMeta.name)}</name>
              <pathurl>${escapeXml(aMeta.pathurl)}</pathurl>
              <rate>
                <timebase>${timebase}</timebase>
                <ntsc>${isNtsc ? "TRUE" : "FALSE"}</ntsc>
              </rate>
              <media>
                <audio>
                  <samplecharacteristics>
                    <depth>16</depth>
                    <samplerate>48000</samplerate>
                  </samplecharacteristics>
                  <channelcount>2</channelcount>
                </audio>
              </media>
            </file>
            <sourcetrack>
              <mediatype>audio</mediatype>
              <trackindex>1</trackindex>
            </sourcetrack>
          </clipitem>
        </track>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE xmeml>
<xmeml version="4">
  <sequence id="sequence-1">
    <name>${escapeXml(seqName)}</name>
    <duration>${totalFrames}</duration>
    <rate>
      <timebase>${timebase}</timebase>
      <ntsc>${isNtsc ? "TRUE" : "FALSE"}</ntsc>
    </rate>
    <timecode>
      <rate>
        <timebase>${timebase}</timebase>
        <ntsc>${isNtsc ? "TRUE" : "FALSE"}</ntsc>
      </rate>
      <string>00:00:00;00</string>
      <frame>0</frame>
      <displayformat>${isNtsc ? "DF" : "NDF"}</displayformat>
    </timecode>
    <media>
      <video>
        <format>
          <samplecharacteristics>
            <rate>
              <timebase>${timebase}</timebase>
              <ntsc>${isNtsc ? "TRUE" : "FALSE"}</ntsc>
            </rate>
            <width>${width}</width>
            <height>${height}</height>
            <anamorphic>FALSE</anamorphic>
            <pixelaspectratio>square</pixelaspectratio>
            <fielddominance>none</fielddominance>
          </samplecharacteristics>
        </format>
        <track>${videoItemsXml}
        </track>${overlay}
      </video>
      <audio>
        <numOutputChannels>2</numOutputChannels>
        <format>
          <samplecharacteristics>
            <depth>16</depth>
            <samplerate>48000</samplerate>
          </samplecharacteristics>
        </format>${audioTrackXml}
      </audio>
    </media>${markersXml}
  </sequence>
</xmeml>
`;
}

export async function exportPremiereXmlFromFile(edlPath, outPath) {
  const raw = await readFile(resolve(edlPath), "utf8");
  const edl = JSON.parse(raw);
  const xml = buildPremiereXml(edl);
  const target = resolve(outPath);
  await writeFile(target, xml, "utf8");
  return { outPath: target, clips: (edl.clips || []).length, titles: (edl.titles || []).length };
}
