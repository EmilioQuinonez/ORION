"""Detección de voz (VAD) con WebRTC. Reemplazable por Silero VAD en MVP2."""

import collections
from typing import Deque, List, Optional

import sounddevice as sd
import webrtcvad

import config

_vad = webrtcvad.Vad(config.VAD_MODE)


def record_with_vad(
    stream: sd.RawInputStream,
    max_secs: float,
    sil_secs: float,
    require_speech: bool = True,
) -> Optional[List[bytes]]:
    """
    Graba audio usando WebRTC VAD para detectar inicio y fin del habla.

    - Pre-roll: mantiene un anillo de frames anteriores al inicio del habla
      para no perder fonemas iniciales (ej. la 'a' de "abre").
    - Detiene la grabación cuando hay `sil_secs` seguidos de silencio VAD.
    - Retorna None si no se detecta habla en max_secs (útil para timeout
      en modo conversación).
    """
    max_frames      = int(max_secs   * 1000 / config.FRAME_MS)
    sil_frames_max  = int(sil_secs   * 1000 / config.FRAME_MS)
    preroll_frames  = int(config.PREROLL_SECS * 1000 / config.FRAME_MS)

    ring: Deque[bytes] = collections.deque(maxlen=preroll_frames)
    recorded: List[bytes] = []
    leftover = b''
    speech_started = False
    silent_count = 0

    for _ in range(max_frames + preroll_frames):
        raw, _ = stream.read(config.FRAME_SAMPLES)
        data = leftover + bytes(raw)
        leftover = b''

        while len(data) >= config.FRAME_BYTES:
            frame = data[:config.FRAME_BYTES]
            data = data[config.FRAME_BYTES:]

            try:
                is_voice = _vad.is_speech(frame, config.SAMPLE_RATE)
            except Exception:
                is_voice = False

            if config.DEBUG:
                mark = 'VOZ' if is_voice else 'SIL'
                print(f'[vad] {mark} sil={silent_count}/{sil_frames_max}', end='\r')

            if not speech_started:
                ring.append(frame)
                if is_voice:
                    speech_started = True
                    recorded.extend(ring)
                    ring.clear()
            else:
                recorded.append(frame)
                if is_voice:
                    silent_count = 0
                else:
                    silent_count += 1
                    if silent_count >= sil_frames_max:
                        return recorded

        leftover = data

    if require_speech and not speech_started:
        return None
    return recorded if recorded else None


def drain_stream(stream: sd.RawInputStream, secs: float = 0.5) -> None:
    """Descarta el audio acumulado mientras Tessia estaba hablando."""
    n = int(secs * 1000 / config.FRAME_MS)
    for _ in range(n):
        stream.read(config.FRAME_SAMPLES)
