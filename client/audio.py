"""Utilidades de audio: guardado a WAV, normalización y beep de activación."""

import os
import subprocess
import sys
import wave
from typing import List

import config

SOX_AVAILABLE = subprocess.run(['which', 'sox'], capture_output=True).returncode == 0


def beep() -> None:
    sys.stdout.write('\x07')
    sys.stdout.flush()


def normalize_wav(path: str) -> None:
    if not SOX_AVAILABLE:
        return
    tmp = path + '.norm.wav'
    try:
        subprocess.run(
            ['sox', path, tmp, 'norm', '-3'],
            capture_output=True, timeout=5, check=True,
        )
        os.replace(tmp, path)
    except Exception:
        if os.path.exists(tmp):
            os.unlink(tmp)


def save_wav(frames: List[bytes], path: str) -> None:
    with wave.open(path, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(config.SAMPLE_RATE)
        wf.writeframes(b''.join(frames))
    normalize_wav(path)
