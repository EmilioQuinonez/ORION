"""Detección de wake word ("Tessia") con Vosk. Reemplazable por OpenWakeWord en MVP2."""

import os
import json
import urllib.request
import zipfile

from vosk import Model, KaldiRecognizer, SetLogLevel

import config

SetLogLevel(-1)


def download_model() -> None:
    os.makedirs(os.path.dirname(config.MODEL_DIR), exist_ok=True)
    zip_path = config.MODEL_DIR + '.zip'
    print('Descargando modelo Vosk español (~45MB), solo la primera vez...')
    urllib.request.urlretrieve(config.MODEL_URL, zip_path)
    print('Extrayendo...')
    with zipfile.ZipFile(zip_path, 'r') as zf:
        zf.extractall(os.path.dirname(config.MODEL_DIR))
    os.unlink(zip_path)
    print('Modelo listo\n')


def load_recognizer() -> KaldiRecognizer:
    if not os.path.exists(config.MODEL_DIR):
        download_model()

    print('Cargando modelo Vosk (vocabulario completo para mejor deteccion del wake word)...')
    vosk_model = Model(config.MODEL_DIR)
    # Sin gramática restringida: Vosk usa vocabulario completo.
    # La gramática restringida ["tessia", "[unk]"] causaba demasiados falsos negativos
    # porque forzaba al modelo a encajar cualquier audio en sólo dos tokens.
    return KaldiRecognizer(vosk_model, config.SAMPLE_RATE)


def contains_wake_word(text: str) -> bool:
    t = text.lower()
    return any(w in t for w in config.WAKE_WORDS)


def is_exit(text: str) -> bool:
    t = text.lower()
    return any(w in t for w in config.EXIT_WORDS)


def scan_for_wake_word(rec: KaldiRecognizer, frame: bytes) -> bool:
    """Alimenta un frame al reconocedor. Retorna True si detecta la wake word."""
    if rec.AcceptWaveform(frame):
        text = json.loads(rec.Result()).get('text', '')
        rec.Reset()
    else:
        text = json.loads(rec.PartialResult()).get('partial', '')

    if config.DEBUG and text:
        print(f'[vosk] "{text}"', end='\r')

    if contains_wake_word(text):
        rec.Reset()
        return True
    return False
