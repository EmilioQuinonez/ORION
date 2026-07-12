import { jest } from '@jest/globals';
import { EventEmitter } from 'events';

const mockPost = jest.fn();
const mockGet = jest.fn();

jest.unstable_mockModule('axios', () => ({
  default: { post: mockPost, get: mockGet },
}));

let llmService: Awaited<typeof import('../../../src/service/llmService.js')>['llmService'];

beforeAll(async () => {
  const mod = await import('../../../src/service/llmService.js');
  llmService = mod.llmService;
});

beforeEach(() => {
  mockPost.mockReset();
  mockGet.mockReset();
});

// Espera a que se resuelva el `await axios.post(...)` interno antes de emitir
// eventos en el stream falso — si no, el emit ocurre antes de que se registren
// los listeners y el evento se pierde (o, para 'error', explota sin listener).
function nextTick(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('llmService.generateResponseStream', () => {
  it('emite cada token via onToken y resuelve con el texto completo', async () => {
    const stream = new EventEmitter();
    mockPost.mockResolvedValueOnce({ data: stream });

    const tokens: string[] = [];
    const promise = llmService.generateResponseStream('hola', null, [], (t) => tokens.push(t));

    await nextTick();
    stream.emit('data', Buffer.from('{"message":{"content":"Hola"}}\n'));
    stream.emit('data', Buffer.from('{"message":{"content":" mundo"}}\n'));
    stream.emit('end');

    const result = await promise;

    expect(tokens).toEqual(['Hola', ' mundo']);
    expect(result).toBe('Hola mundo');
  });

  it('reconstruye una línea NDJSON partida entre dos chunks', async () => {
    const stream = new EventEmitter();
    mockPost.mockResolvedValueOnce({ data: stream });

    const tokens: string[] = [];
    const promise = llmService.generateResponseStream('hola', null, [], (t) => tokens.push(t));

    await nextTick();
    stream.emit('data', Buffer.from('{"message":{"cont'));
    stream.emit('data', Buffer.from('ent":"Hola"}}\n'));
    stream.emit('end');

    await promise;
    expect(tokens).toEqual(['Hola']);
  });

  it('ignora líneas NDJSON inválidas sin romper el stream', async () => {
    const stream = new EventEmitter();
    mockPost.mockResolvedValueOnce({ data: stream });

    const tokens: string[] = [];
    const promise = llmService.generateResponseStream('hola', null, [], (t) => tokens.push(t));

    await nextTick();
    stream.emit('data', Buffer.from('esto no es json\n{"message":{"content":"ok"}}\n'));
    stream.emit('end');

    const result = await promise;
    expect(tokens).toEqual(['ok']);
    expect(result).toBe('ok');
  });

  it('rechaza con error si el stream emite error', async () => {
    const stream = new EventEmitter();
    mockPost.mockResolvedValueOnce({ data: stream });

    const promise = llmService.generateResponseStream('hola', null, [], () => {});
    await nextTick();
    stream.emit('error', new Error('conexión perdida'));

    await expect(promise).rejects.toThrow('Ollama no disponible');
  });

  it('rechaza con error si axios.post falla', async () => {
    mockPost.mockRejectedValueOnce(new Error('ECONNREFUSED'));

    await expect(
      llmService.generateResponseStream('hola', null, [], () => {}),
    ).rejects.toThrow('Ollama no disponible');
  });
});
