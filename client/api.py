"""Comunicación HTTP con el backend de Tessia."""

import requests

import config


def send_to_tessia(text: str) -> dict:
    r = requests.post(f"{config.API_URL}/voice/chat", json={'text': text}, timeout=180)
    r.raise_for_status()
    return r.json()['data']
