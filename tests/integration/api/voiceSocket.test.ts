import { jest } from '@jest/globals';
import http from 'http';
import { WebSocket } from 'ws';

const mockChatStream = jest.fn();

jest.unstable_mockModule('../../../src/controller/voiceController.js', () => ({
  voiceController: {
    chat: jest.fn(),
    chatStream: mockChatStream,
  },
}));

let attachVoiceSocket: Awaited<
  typeof import('../../../src/websocket/voiceSocket.js')
>['attachVoiceSocket'];

beforeAll(async () => {
  const mod = await import('../../../src/websocket/voiceSocket.js');
  attachVoiceSocket = mod.attachVoiceSocket;
});

function startServer(): Promise<{ server: http.Server; port: number }> {
  const server = http.createServer();
  attachVoiceSocket(server);
  return new Promise((resolve) => {
    server.listen(0, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({ server, port });
    });
  });
}

describe('WebSocket /ws', () => {
  let server: http.Server;
  let port: number;

  beforeEach(async () => {
    mockChatStream.mockReset();
    ({ server, port } = await startServer());
  });

  afterEach(() => {
    server.close();
  });

  it('reenvía tokens en tiempo real y termina con un frame "done"', async () => {
    mockChatStream.mockImplementation(async (...args: unknown[]) => {
      const text = args[0] as string;
      const onToken = args[1] as (t: string) => void;
      onToken('Hola');
      onToken(' mundo');
      return { transcript: text, response: 'Hola mundo', action: 'general_question', actionResult: null };
    });

    const ws = new WebSocket(`ws://localhost:${port}/ws`);
    const messages: unknown[] = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => ws.send(JSON.stringify({ text: 'hola' })));
      ws.on('message', (data) => {
        const msg = JSON.parse(data.toString());
        messages.push(msg);
        if ((msg as { type: string }).type === 'done') {
          ws.close();
          resolve();
        }
      });
      ws.on('error', reject);
    });

    expect(messages).toEqual([
      { type: 'token', content: 'Hola' },
      { type: 'token', content: ' mundo' },
      { type: 'done', transcript: 'hola', response: 'Hola mundo', action: 'general_question', actionResult: null },
    ]);
  });

  it('responde con error si el texto está vacío, sin llamar al controller', async () => {
    const ws = new WebSocket(`ws://localhost:${port}/ws`);
    const messages: unknown[] = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => ws.send(JSON.stringify({ text: '   ' })));
      ws.on('message', (data) => {
        messages.push(JSON.parse(data.toString()));
        ws.close();
        resolve();
      });
      ws.on('error', reject);
    });

    expect(messages).toEqual([{ type: 'error', message: 'Campo "text" requerido' }]);
    expect(mockChatStream).not.toHaveBeenCalled();
  });

  it('responde con error si el JSON recibido es inválido', async () => {
    const ws = new WebSocket(`ws://localhost:${port}/ws`);
    const messages: unknown[] = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => ws.send('esto no es json'));
      ws.on('message', (data) => {
        messages.push(JSON.parse(data.toString()));
        ws.close();
        resolve();
      });
      ws.on('error', reject);
    });

    expect(messages).toEqual([{ type: 'error', message: 'JSON inválido' }]);
  });

  it('envía un frame de error si el controller lanza una excepción', async () => {
    mockChatStream.mockRejectedValue(new Error('Ollama no disponible'));

    const ws = new WebSocket(`ws://localhost:${port}/ws`);
    const messages: unknown[] = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => ws.send(JSON.stringify({ text: 'hola' })));
      ws.on('message', (data) => {
        messages.push(JSON.parse(data.toString()));
        ws.close();
        resolve();
      });
      ws.on('error', reject);
    });

    expect(messages).toEqual([{ type: 'error', message: 'Ollama no disponible' }]);
  });
});
