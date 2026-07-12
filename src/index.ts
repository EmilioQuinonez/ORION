import 'dotenv/config';
import { app } from './app.js';
import { config } from './config.js';
import { logger } from './util/logger.js';
import { prisma } from './prisma.js';
import { attachVoiceSocket } from './websocket/voiceSocket.js';

async function start(): Promise<void> {
  try {
    await prisma.$connect();
    logger.info('Base de datos conectada');

    const server = app.listen(config.port, () => {
      logger.info(`Tessia corriendo en http://localhost:${config.port}`);
      logger.info(`Ollama: ${config.ollamaUrl} | Modelo: ${config.ollamaModel}`);
      logger.info('Endpoints: POST /api/voice/chat | GET /api/health | WS /ws');
    });

    attachVoiceSocket(server);
  } catch (err) {
    logger.error({ err }, 'Error al iniciar el servidor');
    process.exit(1);
  }
}

process.on('SIGTERM', async () => {
  logger.info('Cerrando servidor...');
  await prisma.$disconnect();
  process.exit(0);
});

start();
