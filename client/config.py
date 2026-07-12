import os

from dotenv import dotenv_values

_env = dotenv_values(os.path.join(os.path.dirname(__file__), '..', '.env'))
DEBUG = os.environ.get('TESSIA_DEBUG', '').lower() in ('1', 'true')

API_URL         = f"http://localhost:{_env.get('PORT', '3000')}/api"
WS_URL          = f"ws://localhost:{_env.get('PORT', '3000')}/ws"
SAMPLE_RATE     = 16000

# WebRTC VAD trabaja con frames de exactamente 10, 20 o 30 ms
FRAME_MS        = 30
FRAME_SAMPLES   = SAMPLE_RATE * FRAME_MS // 1000   # 480 muestras por frame
FRAME_BYTES     = FRAME_SAMPLES * 2                # PCM 16-bit = 2 bytes/muestra

# Modo VAD: 0=más permisivo, 3=más agresivo (filtra más ruido de fondo)
VAD_MODE        = int(_env.get('VAD_MODE', '3'))

SIL_SECS        = float(_env.get('SILENCE_DURATION', '1.5'))
MAX_SECS        = float(_env.get('MAX_RECORD_SECS', '15.0'))
CONV_TIMEOUT    = float(_env.get('CONVERSATION_TIMEOUT', '30.0'))
PREROLL_SECS    = 0.4   # audio previo al inicio del habla para no perder fonemas iniciales

WAKE_WORDS  = {'tessia', 'tesia', 'te sia', 'tecia', 'te ssia', 'tres sia', 'decía', 'te decía'}
EXIT_WORDS  = {'bye', 'adiós', 'adios', 'hasta luego', 'salir', 'cerrar', 'chao'}

ELEVENLABS_API_KEY  = _env.get('ELEVENLABS_API_KEY', '')
ELEVENLABS_VOICE_ID = _env.get('ELEVENLABS_VOICE_ID', 'EXAVITQu4vr4xnSDxMaL')
KOKORO_PY_VOICE     = _env.get('KOKORO_PY_VOICE', 'ef_dora')
KOKORO_PY_SPEED     = float(_env.get('KOKORO_SPEED', '1.0'))
WHISPER_MODEL       = _env.get('WHISPER_MODEL', 'small')

MODEL_DIR = os.path.join(os.path.dirname(__file__), 'models', 'vosk-model-small-es-0.42')
MODEL_URL = 'https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip'
