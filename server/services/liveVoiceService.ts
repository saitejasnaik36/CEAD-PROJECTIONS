/// <reference types="node" />
import type { Server as HttpServer } from 'node:http';
import {
  GoogleGenAI,
  Modality,
  type LiveConnectParameters,
  type LiveServerMessage,
  type Session,
} from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { getGeminiApiKey } from './geminiService';

const DEFAULT_LIVE_MODEL =
  process.env.GEMINI_LIVE_MODEL || 'gemini-3.5-live-translate-preview';
const MAX_AUDIO_CHUNK_BASE64_LEN = 262144;
const ALLOWED_LANG_CODE_RE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/;

export type LiveConnectFactory = (
  apiKey: string,
  params: LiveConnectParameters
) => Promise<Pick<Session, 'sendRealtimeInput' | 'close'>>;

export interface AttachLiveVoiceOptions {
  path?: string;
  getApiKey?: () => string | null;
  connectLive?: LiveConnectFactory;
}

interface ClientVoiceMessage {
  type?: unknown;
  data?: unknown;
  mimeType?: unknown;
  text?: unknown;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function sanitizeLanguageCode(raw: string | null): string {
  const candidate = (raw || '').trim();
  if (candidate && ALLOWED_LANG_CODE_RE.test(candidate)) {
    return candidate;
  }
  return 'pl';
}

function defaultLiveConnect(
  apiKey: string,
  params: LiveConnectParameters
): Promise<Pick<Session, 'sendRealtimeInput' | 'close'>> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });
  return ai.live.connect(params);
}

export function attachLiveVoiceServer(
  httpServer: HttpServer,
  options: AttachLiveVoiceOptions = {}
): WebSocketServer {
  const wsPath = options.path ?? '/api/live/voice';
  const resolveApiKey = options.getApiKey ?? (() => getGeminiApiKey());
  const connectLive = options.connectLive ?? defaultLiveConnect;

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_AUDIO_CHUNK_BASE64_LEN + 8192,
  });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', 'http://localhost');
      if (reqUrl.pathname !== wsPath) {
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws, request) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    const targetLanguageCode = sanitizeLanguageCode(
      reqUrl.searchParams.get('targetLanguageCode')
    );
    const echoTargetLanguage =
      reqUrl.searchParams.get('echoTargetLanguage') !== 'false';

    const apiKey = resolveApiKey();
    if (!apiKey) {
      sendJson(ws, {
        type: 'fallback',
        code: 'NO_API_KEY',
        message:
          'GEMINI_API_KEY is not configured in .env; use browser voice fallback or configure a key.',
      });
      ws.close(1000, 'API key not configured');
      return;
    }

    let liveSession: Pick<Session, 'sendRealtimeInput' | 'close'> | null = null;
    let clientClosed = false;

    const handleServerMessage = (message: LiveServerMessage): void => {
      const content = message.serverContent;
      if (!content) return;

      if (content.interimInputTranscription?.text) {
        sendJson(ws, {
          type: 'interim_transcript',
          text: content.interimInputTranscription.text,
        });
      }
      if (content.inputTranscription?.text) {
        sendJson(ws, {
          type: 'input_transcript',
          text: content.inputTranscription.text,
        });
      }
      if (content.outputTranscription?.text) {
        sendJson(ws, {
          type: 'output_transcript',
          text: content.outputTranscription.text,
        });
      }
      if (content.interrupted) {
        sendJson(ws, { type: 'interrupted' });
      }
      if (content.modelTurn?.parts) {
        for (const part of content.modelTurn.parts) {
          if (part.inlineData?.data) {
            sendJson(ws, {
              type: 'audio',
              data: part.inlineData.data,
              mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
            });
          }
        }
      }
      if (content.turnComplete) {
        sendJson(ws, { type: 'turn_complete' });
      }
    };

    const config: LiveConnectParameters['config'] = {
      responseModalities: [Modality.AUDIO],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      translationConfig: {
        targetLanguageCode,
        echoTargetLanguage,
      },
    };

    void connectLive(apiKey, {
      model: DEFAULT_LIVE_MODEL,
      config,
      callbacks: {
        onopen: () => {
          sendJson(ws, {
            type: 'status',
            status: 'connected',
            model: DEFAULT_LIVE_MODEL,
            targetLanguageCode,
            echoTargetLanguage,
          });
        },
        onmessage: handleServerMessage,
        onerror: (err) => {
          sendJson(ws, {
            type: 'error',
            message: err?.message || 'Gemini Live API error',
          });
        },
        onclose: (ev) => {
          sendJson(ws, {
            type: 'closed',
            reason: ev?.reason || 'Live session closed',
          });
          if (ws.readyState === WebSocket.OPEN) {
            ws.close(1000, 'Upstream session closed');
          }
        },
      },
    })
      .then((session) => {
        if (clientClosed) {
          session.close();
          return;
        }
        liveSession = session;
      })
      .catch((err) => {
        sendJson(ws, {
          type: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Failed to start Gemini Live API session.',
        });
        if (ws.readyState === WebSocket.OPEN) {
          ws.close(1011, 'Gemini Live connection failed');
        }
      });

    ws.on('message', (raw) => {
      if (!liveSession) return;

      let msg: ClientVoiceMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientVoiceMessage;
      } catch {
        sendJson(ws, { type: 'error', message: 'Invalid JSON frame.' });
        return;
      }

      if (
        msg.type === 'audio' &&
        typeof msg.data === 'string' &&
        msg.data.length > 0 &&
        msg.data.length <= MAX_AUDIO_CHUNK_BASE64_LEN
      ) {
        const mimeType =
          typeof msg.mimeType === 'string' && msg.mimeType.startsWith('audio/')
            ? msg.mimeType
            : 'audio/pcm;rate=16000';
        liveSession.sendRealtimeInput({
          audio: {
            data: msg.data,
            mimeType,
          },
        });
        return;
      }

      if (msg.type === 'audio_stream_end') {
        liveSession.sendRealtimeInput({ audioStreamEnd: true });
        return;
      }

      if (
        msg.type === 'text' &&
        typeof msg.text === 'string' &&
        msg.text.trim().length > 0
      ) {
        liveSession.sendRealtimeInput({ text: msg.text.trim() });
      }
    });

    ws.on('close', () => {
      clientClosed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    });
  });

  return wss;
}
