"""Síntesis de voz: ElevenLabs (nube) con fallback automático a Kokoro (local)."""

import numpy as np
import sounddevice as sd

import config

_kokoro_pipeline = None
_elevenlabs_quota_exceeded = False


def _get_kokoro():
    global _kokoro_pipeline
    if _kokoro_pipeline is None:
        from kokoro import KPipeline
        print('Cargando Kokoro TTS...')
        _kokoro_pipeline = KPipeline(lang_code='e')
        print('Kokoro TTS listo')
    return _kokoro_pipeline


def _speak_elevenlabs(text: str) -> bool:
    """Sintetiza con ElevenLabs. Retorna False si no hay API key o la cuota se agotó."""
    global _elevenlabs_quota_exceeded
    if not config.ELEVENLABS_API_KEY or _elevenlabs_quota_exceeded:
        return False
    try:
        from elevenlabs.client import ElevenLabs
        client = ElevenLabs(api_key=config.ELEVENLABS_API_KEY)
        audio_bytes = b''.join(client.text_to_speech.convert(
            voice_id=config.ELEVENLABS_VOICE_ID,
            text=text,
            model_id='eleven_multilingual_v2',
            output_format='pcm_24000',
        ))
        audio_np = np.frombuffer(audio_bytes, dtype=np.int16).astype(np.float32) / 32768.0
        sd.play(audio_np, samplerate=24000, blocking=True)
        sd.wait()
        return True
    except Exception as e:
        status = getattr(e, 'status_code', None)
        if status in (402, 429) or any(w in str(e).lower() for w in ('quota', 'exceeded', 'limit')):
            print(f'[TTS] ElevenLabs sin créditos — usando Kokoro como fallback')
            _elevenlabs_quota_exceeded = True
        else:
            print(f'[TTS] Error ElevenLabs ({e}) — usando Kokoro como fallback')
        return False


def _speak_kokoro(text: str) -> None:
    pipeline = _get_kokoro()
    chunks = [audio for _, _, audio in pipeline(text, voice=config.KOKORO_PY_VOICE, speed=config.KOKORO_PY_SPEED)]
    if chunks:
        sd.play(np.concatenate(chunks), samplerate=24000, blocking=True)
        sd.wait()


def speak(text: str) -> None:
    if not _speak_elevenlabs(text):
        _speak_kokoro(text)


def ensure_ready() -> None:
    """Prepara el motor de TTS al inicio. Si no hay ElevenLabs, precarga Kokoro."""
    if config.ELEVENLABS_API_KEY:
        print('ElevenLabs TTS activo (Kokoro como fallback si se agota la cuota)')
    else:
        print('ELEVENLABS_API_KEY no configurada — usando Kokoro TTS')
        _get_kokoro()
