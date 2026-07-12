"""Comunicación con el backend de Tessia vía WebSocket (streaming de tokens)."""

import json
from typing import Callable, Optional

import websocket

import config


def send_to_tessia(text: str, on_token: Optional[Callable[[str], None]] = None) -> dict:
    """Envía el texto al backend y espera la respuesta completa.

    Si se pasa `on_token`, se invoca con cada fragmento de la respuesta
    a medida que el LLM la genera (streaming), antes de que la conexión
    entregue el resultado final.
    """
    ws = websocket.create_connection(config.WS_URL, timeout=180)
    try:
        ws.send(json.dumps({'text': text}))
        while True:
            msg = json.loads(ws.recv())
            msg_type = msg.get('type')

            if msg_type == 'token':
                if on_token:
                    on_token(msg.get('content', ''))
            elif msg_type == 'done':
                return {
                    'transcript': msg.get('transcript'),
                    'response': msg.get('response'),
                    'action': msg.get('action'),
                    'actionResult': msg.get('actionResult'),
                }
            elif msg_type == 'error':
                raise RuntimeError(msg.get('message', 'Error desconocido del servidor'))
    finally:
        ws.close()
