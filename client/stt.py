"""Transcripción de audio con faster-whisper."""

from faster_whisper import WhisperModel

import config

_whisper_model = None


def get_whisper() -> WhisperModel:
    global _whisper_model
    if _whisper_model is None:
        print(f'Cargando Whisper "{config.WHISPER_MODEL}" (primera vez puede tardar)...')
        _whisper_model = WhisperModel(config.WHISPER_MODEL, device='cpu', compute_type='int8')
        print('Whisper listo')
    return _whisper_model


def transcribe_local(wav_path: str) -> str:
    model = get_whisper()
    segments, _ = model.transcribe(
        wav_path,
        language='es',
        beam_size=5,
        vad_filter=True,
        vad_parameters={'min_silence_duration_ms': 300},
    )
    return ' '.join(seg.text.strip() for seg in segments).strip()
