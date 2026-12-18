# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["librosa==0.11.0", "numpy<2.4"]
# ///
"""Suggest music beats and audio transients in source-file seconds."""
import argparse
import contextlib
import json
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np


def analyze(path, neural=False, onsets_only=False):
    sample_rate = 24000
    hop = 120
    samples = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0",
        "-ac", "1", "-ar", str(sample_rate), "-f", "f32le", "-"
    ])
    audio = np.frombuffer(samples, dtype=np.float32)
    if audio.size == 0:
        raise ValueError("No audio samples in input.")
    envelope = librosa.onset.onset_strength(y=audio, sr=sample_rate, hop_length=hop)
    onsets = librosa.onset.onset_detect(
        onset_envelope=envelope, sr=sample_rate, hop_length=hop, units="time"
    )
    result = {
        "source": str(path.resolve()),
        "timebase": "source seconds",
        "durationSeconds": len(audio) / sample_rate,
        "onsetResolutionSeconds": hop / sample_rate,
        "onsets": onsets.tolist(),
        "reviewRequired": True,
    }
    if not onsets_only:
        tempo, beats = librosa.beat.beat_track(
            onset_envelope=envelope, sr=sample_rate, hop_length=hop,
            units="time", trim=False
        )
        result.update(tempoBpm=float(np.asarray(tempo).item()), beats=beats.tolist())
        if neural:
            from beat_this.inference import File2Beats

            # Keep model download and progress messages outside the JSON stream.
            with contextlib.redirect_stdout(sys.stderr):
                beats, downbeats = File2Beats(
                    checkpoint_path="final0", device="cpu", dbn=False
                )(str(path))
            result["neural"] = {
                "model": "beat-this/final0",
                "beats": beats.tolist(),
                "downbeats": downbeats.tolist(),
                "halfBeats": ((beats[1:] + beats[:-1]) / 2).tolist(),
            }
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--neural", action="store_true")
    mode.add_argument("--onsets-only", action="store_true")
    args = parser.parse_args()
    try:
        print(json.dumps(analyze(args.source, args.neural, args.onsets_only), indent=2))
    except (OSError, ValueError, subprocess.CalledProcessError, ImportError) as error:
        parser.exit(1, f"Rhythm analysis failed: {error}\n")
