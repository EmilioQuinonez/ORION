#!/usr/bin/env python3
"""
Tessia — Cliente de voz con WebRTC VAD
Di "Tessia" para activar. El sistema detecta automáticamente cuándo empiezas
y terminas de hablar usando WebRTC VAD en lugar de umbral de amplitud.
"""

import os
import sys
import tempfile
from typing import List, Optional

import sounddevice as sd
import websocket

import audio
import config
import stt
import tts
import vad
import wakeword
from api import send_to_tessia


def process_frames(frames: List[bytes]) -> Optional[str]:
    if not frames:
        return None

    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
        wav_path = f.name
    try:
        audio.save_wav(frames, wav_path)
        transcript = stt.transcribe_local(wav_path)
        if not transcript:
            print('No se detectó voz\n')
            return None
        print(f'Tu: "{transcript}"')
        print('Tessia: "', end='', flush=True)
        result = send_to_tessia(transcript, on_token=lambda t: print(t, end='', flush=True))
        print('"\n')
        tts.speak(result['response'])
        return transcript
    except (OSError, RuntimeError, websocket.WebSocketException) as e:
        print(f'Error al conectar con el servidor: {e}\n')
        return None
    except Exception as e:
        print(f'Error: {e}\n')
        return None
    finally:
        os.unlink(wav_path)


def main() -> None:
    rec = wakeword.load_recognizer()

    try:
        stt.get_whisper()
    except Exception as e:
        print(f'Whisper no disponible: {e}')
        sys.exit(1)

    try:
        tts.ensure_ready()
    except Exception as e:
        print(f'Kokoro TTS no disponible: {e}')
        sys.exit(1)

    if audio.SOX_AVAILABLE:
        print('sox detectado — normalizacion de audio activa')

    print(f'Tessia lista — VAD modo {config.VAD_MODE} — di "Tessia" para activar\n')

    with sd.RawInputStream(
        samplerate=config.SAMPLE_RATE,
        channels=1,
        dtype='int16',
        blocksize=config.FRAME_SAMPLES,   # frames de 30ms exactos, lo que necesita webrtcvad
    ) as stream:
        leftover = b''

        while True:
            # ── Escuchar wake word con Vosk (vocabulario completo) ─────────────
            raw, _ = stream.read(config.FRAME_SAMPLES)
            data = leftover + bytes(raw)
            leftover = b''
            wake_detected = False

            while len(data) >= config.FRAME_BYTES:
                frame = data[:config.FRAME_BYTES]
                data = data[config.FRAME_BYTES:]

                if wakeword.scan_for_wake_word(rec, frame):
                    leftover = b''
                    wake_detected = True
                    break

            if not wake_detected:
                leftover = data
                continue

            # ── Wake word detectado — grabar primer comando ────────────────────
            audio.beep()
            vad.drain_stream(stream, secs=0.3)
            print('Habla...')
            frames = vad.record_with_vad(stream, config.MAX_SECS, config.SIL_SECS, require_speech=True)

            if frames:
                print('Procesando...')
                process_frames(frames)

            vad.drain_stream(stream)
            rec.Reset()

            # ── Modo conversación ──────────────────────────────────────────────
            in_conversation = True
            while in_conversation:
                print(f'Conversacion activa — habla o di "bye" ({int(config.CONV_TIMEOUT)}s)\n')
                frames = vad.record_with_vad(stream, config.CONV_TIMEOUT, config.SIL_SECS, require_speech=True)

                if frames is None:
                    print('Di "Tessia" para activar\n')
                    in_conversation = False
                    continue

                print('Procesando...')
                transcript = process_frames(frames)
                vad.drain_stream(stream)

                if transcript and wakeword.is_exit(transcript):
                    print('Hasta luego\n')
                    tts.speak('Hasta luego')
                    in_conversation = False

            rec.Reset()


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('\nCerrando Tessia...')
