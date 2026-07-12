import { jest } from '@jest/globals';

const mockDetectIntent = jest.fn();
const mockGenerateResponse = jest.fn();
const mockGenerateResponseStream = jest.fn();
const mockExecute = jest.fn();
const mockIsCommandAllowed = jest.fn();
const mockCreate = jest.fn();
const mockFindRecent = jest.fn();
const mockUpsert = jest.fn();

jest.unstable_mockModule('../../../src/service/llmService.js', () => ({
  llmService: {
    detectIntent: mockDetectIntent,
    generateResponse: mockGenerateResponse,
    generateResponseStream: mockGenerateResponseStream,
  },
}));

jest.unstable_mockModule('../../../src/service/commandService.js', () => ({
  commandService: { execute: mockExecute },
}));

jest.unstable_mockModule('../../../src/service/securityService.js', () => ({
  securityService: { isCommandAllowed: mockIsCommandAllowed },
}));

jest.unstable_mockModule('../../../src/model/messageModel.js', () => ({
  messageModel: { create: mockCreate, findRecent: mockFindRecent },
}));

jest.unstable_mockModule('../../../src/model/userModel.js', () => ({
  userModel: { upsert: mockUpsert },
}));

let voiceController: Awaited<typeof import('../../../src/controller/voiceController.js')>['voiceController'];

beforeAll(async () => {
  const mod = await import('../../../src/controller/voiceController.js');
  voiceController = mod.voiceController;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockFindRecent.mockResolvedValue([]);
  mockCreate.mockResolvedValue({});
  mockUpsert.mockResolvedValue({});
  mockIsCommandAllowed.mockReturnValue(true);
});

describe('voiceController.chatStream', () => {
  it('usa generateResponseStream (no generateResponse) y reenvía cada token', async () => {
    mockDetectIntent.mockResolvedValue({ action: 'general_question', params: { question: 'hola' } });
    mockGenerateResponseStream.mockImplementation(async (...args: unknown[]) => {
      const onToken = args[3] as (t: string) => void;
      onToken('Hola');
      onToken(' mundo');
      return 'Hola mundo';
    });

    const tokens: string[] = [];
    const result = await voiceController.chatStream('hola', (t) => tokens.push(t));

    expect(tokens).toEqual(['Hola', ' mundo']);
    expect(result.response).toBe('Hola mundo');
    expect(result.action).toBe('general_question');
    expect(mockGenerateResponse).not.toHaveBeenCalled();
    expect(mockUpsert).toHaveBeenCalled();
  });

  it('ejecuta el comando y pasa el resultado a generateResponseStream', async () => {
    mockDetectIntent.mockResolvedValue({ action: 'get_time', params: {} });
    mockExecute.mockResolvedValue('14:00');
    mockGenerateResponseStream.mockResolvedValue('Son las 2pm');

    const result = await voiceController.chatStream('qué hora es', () => {});

    expect(mockExecute).toHaveBeenCalledWith('get_time', {});
    expect(mockGenerateResponseStream).toHaveBeenCalledWith(
      'qué hora es',
      '14:00',
      [],
      expect.any(Function),
    );
    expect(result.actionResult).toBe('14:00');
  });

  it('lanza error si el comando no está permitido, sin llamar al LLM de respuesta', async () => {
    mockDetectIntent.mockResolvedValue({ action: 'open_terminal', params: {} });
    mockIsCommandAllowed.mockReturnValue(false);

    await expect(voiceController.chatStream('abre terminal', () => {})).rejects.toThrow(
      'Acción no permitida',
    );
    expect(mockGenerateResponseStream).not.toHaveBeenCalled();
    expect(mockExecute).not.toHaveBeenCalled();
  });

  it('persiste el mensaje del usuario y el de la asistente', async () => {
    mockDetectIntent.mockResolvedValue({ action: 'general_question', params: {} });
    mockGenerateResponseStream.mockResolvedValue('respuesta');

    await voiceController.chatStream('hola', () => {});

    expect(mockCreate).toHaveBeenCalledTimes(2);
    expect(mockCreate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ role: 'user', content: 'hola' }),
    );
    expect(mockCreate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ role: 'assistant', content: 'respuesta' }),
    );
  });
});
