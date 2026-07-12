import type { Server } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { voiceController } from '../controller/voiceController.js';
import { logger } from '../util/logger.js';

function send(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function handleMessage(ws: WebSocket, raw: string): Promise<void> {
  let text: string | undefined;
  try {
    const parsed = JSON.parse(raw) as { text?: string };
    text = parsed.text?.trim();
  } catch {
    send(ws, { type: 'error', message: 'JSON inválido' });
    return;
  }

  if (!text) {
    send(ws, { type: 'error', message: 'Campo "text" requerido' });
    return;
  }

  try {
    const result = await voiceController.chatStream(text, (token) => {
      send(ws, { type: 'token', content: token });
    });
    send(ws, { type: 'done', ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Error desconocido';
    logger.error({ err }, 'Error procesando mensaje por WebSocket');
    send(ws, { type: 'error', message });
  }
}

export function attachVoiceSocket(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    logger.info('Cliente WebSocket conectado');

    ws.on('message', (raw) => {
      void handleMessage(ws, raw.toString());
    });

    ws.on('close', () => {
      logger.info('Cliente WebSocket desconectado');
    });
  });

  return wss;
}
