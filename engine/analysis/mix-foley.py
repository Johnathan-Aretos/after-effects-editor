# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["numpy<2.4", "scipy", "soundfile"]
# ///
"""Render separate music and camera-foley stems from a reviewed EDL."""
import argparse
import json
import math
import re
import subprocess
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt
import soundfile as sf

RATE = 48000


def db(value):
    return 10 ** (value / 20)


def decode(path, start=0, duration=None, speed=1):
    cmd = ["ffmpeg", "-v", "error", "-ss", str(max(start, 0)), "-i", str(path), "-map", "0:a:0"]
    if duration is not None:
        # Input trim precedes atempo. Keep resampling aligned to the decoded source span.
        cmd += ["-af", f"atrim=duration={duration},atempo={speed}" if speed != 1 else f"atrim=duration={duration}"]
    cmd += ["-ac", "2", "-ar", str(RATE), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.check_output(cmd), np.float32).reshape(-1, 2).copy()


def fit(samples, size):
    result = np.zeros((size, 2), np.float32)
    length = min(size, len(samples))
    result[:length] = samples[:length]
    return result


def fade(samples, attack, release):
    for n, reverse in [(min(len(samples), round(RATE*attack)), False), (min(len(samples), round(RATE*release)), True)]:
        if n:
            ramp = np.sin(np.linspace(0, np.pi/2, n)) ** 2
            if reverse:
                samples[-n:] *= ramp[::-1, None]
            else:
                samples[:n] *= ramp[:, None]
    return samples


def clean(audio, peak_db, max_gain_db=28, highpass=90):
    if len(audio) < 100:
        return audio
    audio = sosfiltfilt(butter(2, [highpass, 11000], btype="bandpass", fs=RATE, output="sos"), audio, axis=0)
    peak = max(float(np.max(np.abs(audio))), 1e-8)
    audio *= min(db(max_gain_db), db(peak_db)/peak)
    return audio.astype(np.float32)


def place(track, audio, seconds):
    start = round(seconds * RATE)
    if start < 0:
        audio = audio[-start:]
        start = 0
    length = min(len(track)-start, len(audio))
    if length > 0:
        track[start:start+length] += audio[:length]


def source_slice(path, start, duration, speed):
    # For modest chop retimes, scale sample positions directly to keep transients locked.
    if 0.75 <= speed <= 1.25:
        data = decode(path, start, duration)
        index = np.arange(round(duration/speed*RATE)) * speed
        return np.column_stack([np.interp(index, np.arange(len(data)), data[:, channel], right=0) for channel in range(2)]).astype(np.float32)
    return decode(path, start, duration, speed)


def measure(path):
    log = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path),
                          "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True, check=True).stderr
    loudness = re.findall(r"\bI:\s*(-?[\d.]+) LUFS", log)
    peak = re.findall(r"\bPeak:\s*(-?[\d.]+) dBFS", log)
    return float(loudness[-1]), float(peak[-1])


def mix(edl_path, stems_path, output, readback=None):
    edit = json.loads(edl_path.read_text())
    design = edit["soundDesign"]
    fps = 30000/1001 if abs(edit["fps"]-29.97)<.001 else edit["fps"]
    size = round(round(edit["duration"]*fps)/fps*RATE)
    t = np.arange(size)/RATE
    clips = {c["name"]: c.copy() for c in edit["clips"]}
    if readback:
        # Use Premiere's actual source mapping after XML import, including rounding.
        live = json.loads(readback.read_text())["data"]
        if live["name"] != edit["compName"]:
            raise ValueError("Readback is from a different sequence")
        for c in live["videoTracks"][0]["clips"]:
            original = clips[c["name"]]
            original.update(compStart=c["startSeconds"], compDuration=c["endSeconds"]-c["startSeconds"],
                            srcIn=c["inPointSeconds"]*c["speed"],
                            srcOut=c["inPointSeconds"]*c["speed"]+(c["endSeconds"]-c["startSeconds"])*c["speed"])
    def media(path):
        path = Path(path)
        return path if path.is_absolute() else edl_path.parent / path
    def time(c, source):
        return c["compStart"] + (source-c["srcIn"])*c["compDuration"]/(c["srcOut"]-c["srcIn"])
    original = fit(decode(media(edit["audioPath"])), size)
    drums = fit(decode(stems_path / "drums.wav"), size)
    bass = fit(decode(stems_path / "bass.wav"), size)
    foley = np.zeros_like(original)
    events = []
    for item in design["camera"]:
        c = clips[item["clipName"]]
        duration = c["srcOut"]-c["srcIn"]
        speed = duration/c["compDuration"]
        audio = source_slice(media(c["file"]), c["srcIn"], duration, speed)
        audio = clean(fit(audio, round(c["compDuration"]*RATE)), item["peakDb"])
        place(foley, fade(audio, .035, .08), c["compStart"])
    for item in design["impacts"]:
        c = clips[item["clipName"]]
        source = item["sourceSec"]
        anchor = time(c, source)
        if not c["compStart"] <= anchor < c["compStart"]+c["compDuration"]:
            continue
        # Keep impact at natural pitch. Use a short source excerpt centered on its observed transient.
        pre, post = .035, .15
        audio = clean(decode(media(c["file"]), source-pre, pre+post), item["peakDb"])
        place(foley, fade(audio, .012, .08), anchor-pre)
        events.append({"clip": c["name"], "sourceSec": source, "timelineSec": anchor})
    for item in design.get("beds", []):
        c = clips[item["clipName"]]
        audio = clean(decode(media(c["file"]), item["sourceSec"], item["duration"]), item["peakDb"], highpass=55)
        place(foley, fade(audio, .15, .28), item["timelineStart"])
    # Gaussian gain dips center on the actual chop contacts. Keep tails short so rhythm stays present.
    duck = np.zeros(size)
    for cue in edit["musicSync"]["chops"]:
        center = time(clips[cue["clipName"]], cue["sourceActionSec"])
        duck = np.maximum(duck, np.exp(-.5*((t-center)/.10)**2))
        events.append({"clip": cue["clipName"], "sourceSec": cue["sourceActionSec"], "timelineSec": center})
    for event in events:
        duck = np.maximum(duck, .45*np.exp(-.5*((t-event["timelineSec"])/.075)**2))
    drop = design["dropSec"]
    build = np.interp(t, [0, design["buildDipStart"], drop-.30, drop-.04, drop, t[-1]],
                     [0, 0, 1, 1, 0, 0])
    music = original + (db(-design["drumDuckDb"]*duck)-1)[:,None]*drums
    music += (db(-5*build)-1)[:,None]*bass
    music *= db(design["musicBaseDb"]-design["chopDuckDb"]*duck-design["buildDipDb"]*build)[:,None]
    fade(music, .025, design["musicTailFadeSec"])
    fade(foley,.015,.15)
    output.mkdir(parents=True, exist_ok=False)
    scratch = output / "Mix.wav"
    sf.write(scratch, music+foley, RATE, subtype="FLOAT")
    loudness, peak = measure(scratch)
    # Apply one common gain to both stems, controlling loudness without changing their balances.
    gain_db = min(-16.5-loudness, -1.5-peak)
    gain = db(gain_db)
    for name, audio in [("Music.wav", music), ("Foley.wav", foley), ("Mix.wav", music+foley)]:
        sf.write(output/name, audio*gain, RATE, subtype="PCM_24")
    final_loudness, final_peak = measure(scratch)
    report = {"durationSeconds":size/RATE, "gainDb":gain_db, "integratedLufs":final_loudness,
              "truePeakDb":final_peak, "events":events, "sourceEdl":str(edl_path)}
    (output/"mix-report.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("edl",type=Path)
    parser.add_argument("stems",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--readback",type=Path)
    args=parser.parse_args()
    mix(args.edl,args.stems,args.output,args.readback)
