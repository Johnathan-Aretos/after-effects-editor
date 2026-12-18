"""Read-only video and audio analysis plus explicit artifact export."""
import argparse
import contextlib
import json
import math
import re
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path


def probe(source):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(source)
    ]))


def inspect_export(source):
    info = probe(source)
    video = any(s["codec_type"] == "video" for s in info["streams"])
    audio = any(s["codec_type"] == "audio" for s in info["streams"])
    if not video and not audio:
        raise ValueError("No audio or video stream")
    command = ["ffmpeg", "-hide_banner", "-nostats", "-i", str(source)]
    if video:
        command += ["-vf", "blackdetect=d=0.05:pix_th=0.1,freezedetect=n=-60dB:d=0.5"]
    if audio:
        command += ["-af", "ebur128=peak=true"]
    log = subprocess.run(command + ["-f", "null", "-"], capture_output=True, text=True, check=True).stderr
    def values(pattern):
        return [float(x) for x in re.findall(pattern, log)]
    return {
        "streams": info["streams"],
        "durationSeconds": float(info["format"]["duration"]),
        "blackIntervals": [{"start": float(a), "end": float(b)} for a, b in re.findall(
            r"black_start:([\d.]+) black_end:([\d.]+)", log)],
        "freezeStarts": values(r"freeze_start: ([\d.]+)"),
        "integratedLufs": next(iter(values(r"\bI:\s*(-?[\d.]+) LUFS")[::-1]), None),
        "truePeakDb": next(iter(values(r"\bPeak:\s*(-?[\d.]+) dBFS")[::-1]), None),
        "reviewRequired": True,
    }


def scenes(source):
    from scenedetect import open_video, SceneManager, AdaptiveDetector
    video = open_video(str(source))
    manager = SceneManager()
    manager.add_detector(AdaptiveDetector())
    manager.detect_scenes(video=video)
    return {
        "fps": float(video.frame_rate),
        "scenes": [{"startFrame": int(a.frame_num), "endFrameExclusive": int(b.frame_num),
                    "startSeconds": float(a.seconds), "endSeconds": float(b.seconds)}
                   for a, b in manager.get_scene_list(start_in_scene=True)],
        "reviewRequired": True,
    }


def track_motion(source, step, hands=False):
    import cv2
    import numpy as np

    cap = cv2.VideoCapture(str(source))
    if not cap.isOpened():
        raise ValueError("Cannot open video")
    fps = cap.get(cv2.CAP_PROP_FPS)
    if not math.isfinite(fps) or fps <= 0:
        cap.release()
        raise ValueError("Video has no valid frame rate")
    detector = None
    if hands:
        import mediapipe as mp
        from mediapipe.tasks.python import vision
        cache = Path.home() / ".cache" / "after-effects-editor"
        cache.mkdir(parents=True, exist_ok=True)
        model = cache / "hand_landmarker.task"
        if not model.exists():
            with tempfile.NamedTemporaryFile(dir=cache, delete=False) as temp:
                temporary = Path(temp.name)
            try:
                urllib.request.urlretrieve(
                    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
                    temporary,
                )
                temporary.replace(model)
            finally:
                temporary.unlink(missing_ok=True)
        detector = vision.HandLandmarker.create_from_options(
            vision.HandLandmarkerOptions(
                base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
                running_mode=vision.RunningMode.VIDEO, num_hands=2
            )
        )
    previous = None
    rows = []
    frame = 0
    try:
        while cap.grab():
            index = frame
            frame += 1
            if index % step:
                continue
            ok, image = cap.retrieve()
            if not ok:
                break
            timestamp = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000
            if not math.isfinite(timestamp) or (rows and timestamp <= rows[-1]["seconds"]):
                timestamp = index / fps
            resized = cv2.resize(image, (180, 320) if image.shape[0] > image.shape[1] else (320, 180))
            gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
            row = {"frame": index, "seconds": timestamp}
            if previous is not None:
                flow = cv2.calcOpticalFlowFarneback(previous, gray, None, .5, 3, 15, 3, 5, 1.2, 0)
                strength = np.linalg.norm(flow, axis=2)
                row["motion"] = float(np.percentile(strength, 90))
            previous = gray
            if detector:
                rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB)
                result = detector.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), round(timestamp * 1000))
                row["hands"] = [{"wrist": [float(hand[0].x), float(hand[0].y)],
                                 "indexTip": [float(hand[8].x), float(hand[8].y)]}
                                for hand in result.hand_landmarks]
            rows.append(row)
    finally:
        cap.release()
        if detector:
            detector.close()
    if not rows:
        raise ValueError("No decodable frames")
    peaks = [row for i, row in enumerate(rows[1:-1], 1)
             if row.get("motion", 0) > rows[i-1].get("motion", 0)
             and row.get("motion", 0) >= rows[i+1].get("motion", 0)]
    return {"fps": fps, "sampleStep": step, "samples": rows,
            "motionPeaks": sorted(peaks, key=lambda row: row["motion"], reverse=True)[:30],
            "reviewRequired": True}


def transcribe(source):
    import torch
    import whisper
    torch.set_num_threads(4)
    model = whisper.load_model("tiny", device="cpu")
    data = model.transcribe(str(source), word_timestamps=True, fp16=False, verbose=None,
                            condition_on_previous_text=False, hallucination_silence_threshold=2.0)
    return {"model": "tiny", "language": data["language"], "text": data["text"],
            "segments": [{"start": s["start"], "end": s["end"], "text": s["text"],
                          "noSpeechProbability": s["no_speech_prob"], "words": s.get("words", [])}
                         for s in data["segments"]], "reviewRequired": True}


def separate(source, output):
    import numpy as np
    import soundfile as sf
    import torch
    from demucs.pretrained import get_model
    from demucs.apply import apply_model

    if output.exists():
        raise ValueError("Stem output directory must be new")
    torch.set_num_threads(4)
    model = get_model("htdemucs")
    model.eval()
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(source), "-map", "0:a:0",
                                   "-ar", str(model.samplerate), "-ac", str(model.audio_channels), "-f", "f32le", "-"])
    signal = torch.from_numpy(np.frombuffer(raw, dtype=np.float32).copy().reshape(-1, model.audio_channels).T)
    if not signal.numel():
        raise ValueError("No audio samples")
    reference = signal.mean(0)
    mean = reference.mean()
    deviation = reference.std(unbiased=False).clamp_min(1e-8)
    with torch.inference_mode():
        stems = apply_model(model, ((signal - mean) / deviation).unsqueeze(0),
                            device="cpu", shifts=0, progress=False)[0]
        stems = stems * deviation + mean / len(model.sources)
    output.mkdir(parents=True, exist_ok=False)
    paths = []
    for name, stem in zip(model.sources, stems):
        path = output / (name + ".wav")
        sf.write(path, stem.numpy().T, model.samplerate, subtype="FLOAT")
        paths.append(str(path))
    return {"model": "htdemucs", "stems": paths, "sampleRate": model.samplerate,
            "durationSeconds": signal.shape[-1] / model.samplerate, "reviewRequired": True}


def export_otio(source, output):
    import opentimelineio as otio
    edl = json.loads(source.read_text())
    fps = edl["fps"]
    if abs(fps - 29.97) < 0.001:
        fps = 30000/1001
    if abs(fps - 23.976) < 0.001:
        fps = 24000/1001
    if not math.isfinite(fps) or fps <= 0:
        raise ValueError("Invalid EDL frame rate")
    def rt(frames):
        return otio.opentime.RationalTime(frames, fps)
    def time_range(start, duration):
        return otio.opentime.TimeRange(rt(start), rt(duration))
    def frame(seconds):
        return round(seconds * fps)
    def clip_for(name, path, start, duration, metadata=None):
        media = Path(path)
        if not media.is_absolute():
            media = source.parent / media
        return otio.schema.Clip(name=name, media_reference=otio.schema.ExternalReference(
            target_url=media.resolve().as_uri()), source_range=time_range(start, duration),
            metadata=metadata or {})
    timeline = otio.schema.Timeline(name=edl.get("compName", source.stem))
    track = otio.schema.Track(name="Picture", kind=otio.schema.TrackKind.Video)
    cursor = 0
    for cut in sorted(edl["clips"], key=lambda c: c["compStart"]):
        start = frame(cut["compStart"])
        end = frame(cut["compStart"] + cut["compDuration"])
        if start < cursor or end <= start:
            raise ValueError(f"Overlapping or invalid clip: {cut['name']}")
        if start > cursor:
            track.append(otio.schema.Gap(source_range=time_range(0, start-cursor)))
        duration = end - start
        speed = (cut["srcOut"] - cut["srcIn"]) / cut["compDuration"]
        clip = clip_for(cut["name"], cut["file"], frame(cut["srcIn"]), duration,
                        {"sourceInSeconds": cut["srcIn"], "sourceOutSeconds": cut["srcOut"],
                         "timelineStartSeconds": cut["compStart"], "cameraAudioMuted": cut.get("mute", False)})
        if abs(speed - 1) > .001:
            clip.effects.append(otio.schema.LinearTimeWarp(time_scalar=speed))
        track.append(clip)
        cursor = end
    requested_duration = frame(edl.get("duration", cursor / fps))
    if requested_duration < cursor:
        raise ValueError("EDL duration ends before its last clip")
    if requested_duration > cursor:
        track.append(otio.schema.Gap(source_range=time_range(0, requested_duration-cursor)))
    cursor = requested_duration
    timeline.tracks.append(track)
    if edl.get("audioPath"):
        mix = otio.schema.Track(name="Original music reference", kind=otio.schema.TrackKind.Audio)
        mix.append(clip_for("Music", edl["audioPath"], 0, cursor))
        timeline.tracks.append(mix)
    for title in edl.get("titles", []):
        track.markers.append(otio.schema.Marker(name=title["text"],
            marked_range=time_range(frame(title["startTime"]), frame(title["duration"]))))
    sync = edl.get("musicSync", {})
    for name, seconds in sync.get("cuts", {}).items():
        track.markers.append(otio.schema.Marker(name="Cut: " + name, marked_range=time_range(frame(seconds), 1)))
    for hit in sync.get("chops", []):
        track.markers.append(otio.schema.Marker(name="Chop: " + hit["clipName"], marked_range=time_range(frame(hit["beatSec"]), 1)))
    if "musicDropSec" in sync:
        track.markers.append(otio.schema.Marker(name="Music drop", marked_range=time_range(frame(sync["musicDropSec"]), 1)))
    timeline.metadata["editor"] = {"sourceEdl": str(source.resolve()),
                                   "effectsAndAudioMix": "See EDL and native Adobe project"}
    with output.open("x") as file:
        file.write(otio.adapters.write_to_string(timeline))
    loaded = otio.adapters.read_from_file(str(output))
    return {"path": str(output), "durationFrames": loaded.duration().to_frames(fps),
            "fps": fps, "clips": len(edl["clips"]), "markers": len(track.markers), "reviewRequired": True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["qc", "scenes", "motion", "hands", "transcribe", "stems", "otio"])
    parser.add_argument("source", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--step", type=int, default=3)
    args = parser.parse_args()
    if args.step <= 0:
        parser.error("--step must be positive")
    if args.mode in ("stems", "otio") and args.output is None:
        parser.error("--output is required")
    if not args.source.is_file():
        parser.error("Source file does not exist")
    actions = {
        "qc": lambda: inspect_export(args.source),
        "scenes": lambda: scenes(args.source),
        "motion": lambda: track_motion(args.source, args.step),
        "hands": lambda: track_motion(args.source, args.step, hands=True),
        "transcribe": lambda: transcribe(args.source),
        "stems": lambda: separate(args.source, args.output),
        "otio": lambda: export_otio(args.source, args.output),
    }
    with contextlib.redirect_stdout(sys.stderr):
        result = actions[args.mode]()
    print(json.dumps({"tool": args.mode, "source": str(args.source.resolve()), **result}, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError, ImportError) as error:
        sys.exit(f"Analysis failed: {error}")
