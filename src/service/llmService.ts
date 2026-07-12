import axios from "axios";
import { config } from "../config.js";
import { extractJsonFromText } from "../util/helpers.js";
import { LLMError } from "../util/errors.js";
import { logger } from "../util/logger.js";
import { INTENT_DETECTION_PROMPT, TESSIA_SYSTEM_PROMPT } from "../util/constants.js";
import type { IntentPayload } from "./securityService.js";

type OllamaMessage = { role: "system" | "user" | "assistant"; content: string };
type ChatHistory = Array<{ role: "user" | "assistant"; content: string }>;

async function chat(messages: OllamaMessage[], temperature = 0.1): Promise<string> {
    try {
        const response = await axios.post(
            `${config.ollamaUrl}/api/chat`,
            {
                model: config.ollamaModel,
                messages,
                stream: false,
                options: { temperature },
            },
            { timeout: config.ollamaTimeout },
        );
        return (
            response.data as { message: { content: string } }
        ).message.content.trim();
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        logger.error({ err }, "Error llamando a Ollama");
        throw new LLMError(`Ollama no disponible: ${msg}`);
    }
}

async function chatStream(
    messages: OllamaMessage[],
    temperature: number,
    onToken: (token: string) => void,
): Promise<string> {
    let stream: NodeJS.ReadableStream;
    try {
        const response = await axios.post(
            `${config.ollamaUrl}/api/chat`,
            {
                model: config.ollamaModel,
                messages,
                stream: true,
                options: { temperature },
            },
            { timeout: config.ollamaTimeout, responseType: "stream" },
        );
        stream = response.data as NodeJS.ReadableStream;
    } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        logger.error({ err }, "Error llamando a Ollama (stream)");
        throw new LLMError(`Ollama no disponible: ${msg}`);
    }

    return new Promise<string>((resolve, reject) => {
        let full = "";
        let buffer = "";

        stream.on("data", (chunk: Buffer) => {
            buffer += chunk.toString("utf8");
            const lines = buffer.split("\n");
            buffer = lines.pop() ?? "";

            for (const line of lines) {
                if (!line.trim()) continue;
                try {
                    const parsed = JSON.parse(line) as { message?: { content?: string } };
                    const token = parsed.message?.content;
                    if (token) {
                        full += token;
                        onToken(token);
                    }
                } catch {
                    logger.warn({ line }, "Línea NDJSON inválida de Ollama, ignorada");
                }
            }
        });

        stream.on("end", () => resolve(full.trim()));
        stream.on("error", (err: Error) => {
            logger.error({ err }, "Error en el stream de Ollama");
            reject(new LLMError(`Ollama no disponible: ${err.message}`));
        });
    });
}

function buildResponseMessages(
    transcript: string,
    commandResult: string | null,
    history: ChatHistory,
): OllamaMessage[] {
    const userMessage = commandResult
        ? `El usuario preguntó: "${transcript}". Dato obtenido del sistema: ${commandResult}. Interpreta este dato y responde de forma natural, sin repetirlo literalmente.`
        : transcript;

    return [
        { role: "system", content: TESSIA_SYSTEM_PROMPT },
        ...history.map((m) => ({ role: m.role, content: m.content }) as OllamaMessage),
        { role: "user", content: userMessage },
    ];
}

export const llmService = {
    async detectIntent(transcript: string): Promise<IntentPayload> {
        const raw = await chat([
            { role: "system", content: INTENT_DETECTION_PROMPT },
            { role: "user", content: transcript },
        ]);

        const parsed = extractJsonFromText(raw);
        if (
            !parsed ||
            typeof parsed["action"] !== "string" ||
            typeof parsed["params"] !== "object"
        ) {
            logger.warn(
                { raw },
                "Respuesta de intent inválida, usando general_question",
            );
            return {
                action: "general_question",
                params: { question: transcript },
            };
        }

        return {
            action: parsed["action"] as string,
            params: (parsed["params"] as Record<string, unknown>) ?? {},
        };
    },

    async generateResponse(
        transcript: string,
        commandResult: string | null,
        history: ChatHistory = [],
    ): Promise<string> {
        return chat(buildResponseMessages(transcript, commandResult, history), 0.75);
    },

    async generateResponseStream(
        transcript: string,
        commandResult: string | null,
        history: ChatHistory,
        onToken: (token: string) => void,
    ): Promise<string> {
        return chatStream(buildResponseMessages(transcript, commandResult, history), 0.75, onToken);
    },

    async healthCheck(): Promise<boolean> {
        try {
            await axios.get(`${config.ollamaUrl}/api/tags`, { timeout: 3000 });
            return true;
        } catch {
            return false;
        }
    },
};
