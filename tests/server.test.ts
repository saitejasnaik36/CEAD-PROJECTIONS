/// <reference types="node" />
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs/promises';
import { IncomingMessage, ServerResponse, type Server as HttpServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Duplex } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import { Modality } from '@google/genai';
import type { Express } from 'express';
import { WebSocket } from 'ws';
import { createApp } from '../server/app';
import { attachLiveVoiceServer } from '../server/services/liveVoiceService';
import { ProjectionStorage } from '../server/services/storage';

class MockSocket extends Duplex {
  public chunks: Buffer[] = [];
  public remoteAddress = '127.0.0.1';
  public writable = true;

  _read(): void {
    // No-op; request body is pushed explicitly
  }

  _write(
    chunk: Buffer | string,
    encoding: BufferEncoding,
    callback: (error?: Error | null) => void
  ): void {
    this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
    callback();
  }
}

interface TestResponse {
  status: number;
  headers: Record<string, string>;
  text: string;
  json: <T = unknown>() => T;
}

async function requestApp(
  app: Express,
  method: string,
  urlPath: string,
  options: {
    headers?: Record<string, string>;
    body?: string | Record<string, unknown>;
  } = {}
): Promise<TestResponse> {
  const reqSocket = new MockSocket();
  const resSocket = new MockSocket();
  const req = new IncomingMessage(reqSocket as never);
  req.method = method.toUpperCase();
  req.url = urlPath;

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(options.headers ?? {})) {
    headers[k.toLowerCase()] = v;
  }

  let bodyStr: string | undefined;
  if (options.body !== undefined) {
    bodyStr =
      typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    if (!headers['content-type']) {
      headers['content-type'] = 'application/json';
    }
    headers['content-length'] = String(Buffer.byteLength(bodyStr, 'utf8'));
  }
  req.headers = headers;

  const res = new ServerResponse(req);
  res.assignSocket(resSocket as never);

  const responseChunks: Buffer[] = [];
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  res.write = ((
    chunk: Buffer | string,
    encoding?: BufferEncoding | ((error?: Error | null) => void),
    cb?: (error?: Error | null) => void
  ) => {
    if (chunk) {
      responseChunks.push(
        Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8')
      );
    }
    return origWrite(chunk as never, encoding as never, cb as never);
  }) as typeof res.write;

  const done = new Promise<TestResponse>((resolve, reject) => {
    res.end = ((
      chunk?: Buffer | string | (() => void),
      encoding?: BufferEncoding | (() => void),
      cb?: () => void
    ) => {
      if (chunk && typeof chunk !== 'function') {
        responseChunks.push(
          Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8')
        );
      }
      const result = origEnd(chunk as never, encoding as never, cb as never);
      const normalizedHeaders: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.getHeaders())) {
        if (v !== undefined) {
          normalizedHeaders[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
        }
      }
      const text = Buffer.concat(responseChunks).toString('utf8');
      resolve({
        status: res.statusCode,
        headers: normalizedHeaders,
        text,
        json: <T = unknown>() => JSON.parse(text) as T,
      });
      return result;
    }) as typeof res.end;

    res.on('error', reject);
  });

  app(req, res);

  if (bodyStr !== undefined) {
    req.push(Buffer.from(bodyStr, 'utf8'));
  }
  req.push(null);

  return done;
}

let app: Express;
let tempDir: string;

describe('CEAD Projections Node.js Backend', () => {
  before(async () => {
    process.env.CEAD_DISABLE_ENV_FILE = 'true';
    delete process.env.GEMINI_API_KEY;
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cead-backend-test-'));
    const storage = new ProjectionStorage(path.join(tempDir, 'projections.json'));
    const distDir = path.join(tempDir, 'dist');
    await fs.mkdir(distDir, { recursive: true });
    await fs.writeFile(
      path.join(distDir, 'index.html'),
      '<!doctype html><html><body>CAED Test SPA</body></html>',
      'utf8'
    );
    app = createApp({ storage, distDir });
  });

  after(async () => {
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it('GET /api/health returns service status and capabilities', async () => {
    const res = await requestApp(app, 'GET', '/api/health');
    assert.equal(res.status, 200);
    const data = res.json<{
      status: string;
      service: string;
      capabilities: { deterministicEngine: boolean; exports: string[] };
    }>();
    assert.equal(data.status, 'ok');
    assert.equal(data.service, 'cead-projections-backend');
    assert.equal(data.capabilities.deterministicEngine, true);
    assert.deepEqual(data.capabilities.exports, ['svg', 'dxf']);
  });

  it('GET /api/samples supports filtering and single item lookup', async () => {
    const allRes = await requestApp(app, 'GET', '/api/samples');
    assert.equal(allRes.status, 200);
    const allData = allRes.json<{ count: number; items: { id: string }[] }>();
    assert.ok(allData.count >= 10);

    const solidRes = await requestApp(app, 'GET', '/api/samples?category=solid');
    assert.equal(solidRes.status, 200);
    const solidData = solidRes.json<{ items: { category: string }[] }>();
    assert.ok(solidData.items.length > 0);
    assert.ok(solidData.items.every((item) => item.category === 'solid'));

    const singleRes = await requestApp(app, 'GET', '/api/samples/chip-solids');
    assert.equal(singleRes.status, 200);
    const singleData = singleRes.json<{ item: { id: string } }>();
    assert.equal(singleData.item.id, 'chip-solids');

    const missingRes = await requestApp(app, 'GET', '/api/samples/does-not-exist');
    assert.equal(missingRes.status, 404);
  });

  it('POST /api/parse parses engineering prompts and applies sides/overrides', async () => {
    const res = await requestApp(app, 'POST', '/api/parse', {
      body: {
        prompt:
          'A hexagonal prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP.',
        standard: 'third-angle',
        sides: 5,
      },
    });
    assert.equal(res.status, 200);
    const data = res.json<{
      problem: {
        category: string;
        sides: number;
        shape: string;
        solidKind: string;
        standard: string;
        baseSize: number;
        height: number;
      };
    }>();
    assert.equal(data.problem.category, 'solid');
    assert.equal(data.problem.sides, 5);
    assert.equal(data.problem.shape, 'pentagon');
    assert.equal(data.problem.solidKind, 'prism');
    assert.equal(data.problem.standard, 'third-angle');
    assert.equal(data.problem.baseSize, 25);
    assert.equal(data.problem.height, 60);
  });

  it('POST /api/parse rejects empty or invalid prompt with 400', async () => {
    const res = await requestApp(app, 'POST', '/api/parse', {
      body: { prompt: '   ' },
    });
    assert.equal(res.status, 400);
    const data = res.json<{ error: { code: string } }>();
    assert.equal(data.error.code, 'EMPTY_PROMPT');
  });

  it('POST /api/solve solves line, plane, solid, and isometric problems', async () => {
    const prompts = [
      'A line AB 70mm long has its end A 15mm above HP and 20mm in front of VP. It is inclined at 30° to HP and 45° to VP.',
      'A regular pentagonal lamina of 30mm side rests on HP on one of its edges such that the surface is inclined at 45° to HP.',
      'A hexagonal prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP.',
      'Draw the isometric view of a frustum of a square pyramid of 40mm bottom base, 20mm top base, and 50mm height.',
    ];

    for (const prompt of prompts) {
      const res = await requestApp(app, 'POST', '/api/solve', {
        body: { prompt },
      });
      assert.equal(res.status, 200);
      const data = res.json<{
        solved: {
          lines: unknown[];
          steps: unknown[];
          metrics: unknown[];
          model3D: { vertices: unknown[]; faces: unknown[] };
        };
      }>();
      assert.ok(data.solved.lines.length > 0);
      assert.ok(data.solved.steps.length > 0);
      assert.ok(data.solved.metrics.length > 0);
      assert.ok(data.solved.model3D.vertices.length > 0);
    }
  });

  it('POST /api/export/svg and /api/export/dxf render valid CAD files', async () => {
    const payload = {
      prompt:
        'A cone of 40mm diameter and 60mm axis rests on HP on a point of its base rim with its axis inclined at 45° to HP.',
      step: 4,
      layers: { hidden: false, labels: true },
    };

    const svgRes = await requestApp(app, 'POST', '/api/export/svg', {
      body: payload,
    });
    assert.equal(svgRes.status, 200);
    assert.match(svgRes.headers['content-type'] || '', /image\/svg\+xml/);
    assert.match(svgRes.headers['content-disposition'] || '', /\.svg"/);
    assert.ok(svgRes.text.includes('<svg'));
    assert.ok(svgRes.text.includes('</svg>'));

    const dxfRes = await requestApp(app, 'POST', '/api/export/dxf?format=json', {
      body: payload,
    });
    assert.equal(dxfRes.status, 200);
    const dxfJson = dxfRes.json<{ filename: string; content: string }>();
    assert.match(dxfJson.filename, /\.dxf$/);
    assert.ok(dxfJson.content.includes('$INSUNITS'));
    assert.ok(dxfJson.content.includes('ENTITIES'));
    assert.ok(dxfJson.content.endsWith('EOF'));
  });

  it('/api/projections supports full CRUD persistence lifecycle', async () => {
    const createRes = await requestApp(app, 'POST', '/api/projections', {
      body: {
        title: 'Lab Assignment 3 - Hexagonal Prism',
        prompt:
          'A hexagonal prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP.',
        standard: 'first-angle',
        notes: 'Check invisible edge lines in final top view.',
        tags: ['solid', 'lab-3'],
      },
    });
    assert.equal(createRes.status, 201);
    const created = createRes.json<{
      item: { id: string; title: string; metrics: unknown[]; tags: string[] };
    }>();
    assert.ok(created.item.id);
    assert.equal(created.item.title, 'Lab Assignment 3 - Hexagonal Prism');
    assert.ok(created.item.metrics.length > 0);
    assert.deepEqual(created.item.tags, ['solid', 'lab-3']);

    const listRes = await requestApp(app, 'GET', '/api/projections?q=Assignment');
    assert.equal(listRes.status, 200);
    const listData = listRes.json<{ count: number; items: { id: string }[] }>();
    assert.equal(listData.count, 1);
    assert.equal(listData.items[0].id, created.item.id);

    const getRes = await requestApp(
      app,
      'GET',
      `/api/projections/${created.item.id}?includeSolved=true`
    );
    assert.equal(getRes.status, 200);
    const getData = getRes.json<{
      item: { id: string };
      solved: { lines: unknown[] };
    }>();
    assert.equal(getData.item.id, created.item.id);
    assert.ok(getData.solved.lines.length > 0);

    const patchRes = await requestApp(app, 'PATCH', `/api/projections/${created.item.id}`, {
      body: {
        notes: 'Verified under third-angle too.',
        standard: 'third-angle',
      },
    });
    assert.equal(patchRes.status, 200);
    const patched = patchRes.json<{ item: { standard: string; notes: string } }>();
    assert.equal(patched.item.standard, 'third-angle');
    assert.equal(patched.item.notes, 'Verified under third-angle too.');

    const delRes = await requestApp(app, 'DELETE', `/api/projections/${created.item.id}`);
    assert.equal(delRes.status, 204);

    const afterDelRes = await requestApp(app, 'GET', `/api/projections/${created.item.id}`);
    assert.equal(afterDelRes.status, 404);
  });

  it('POST /api/ai/solve, /api/ai/parse, and /api/ai/explain cleanly fall back when GEMINI_API_KEY is unset', async () => {
    const aiSolveRes = await requestApp(app, 'POST', '/api/ai/solve', {
      body: {
        prompt:
          'A pentagonal pyramid of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 35° to HP.',
        standard: 'first-angle',
      },
    });
    assert.equal(aiSolveRes.status, 200);
    const aiSolveData = aiSolveRes.json<{
      source: string;
      problem: { solidKind: string; shape: string; sides: number; thetaHP: number };
      solved: { lines: unknown[]; model3D: { vertices: unknown[] } };
      aiAnswer: {
        answer: string;
        positionAnalysis: {
          quadrant: string;
          position1: string;
          position2: string;
          position3: string;
        };
        draftingChecklist: string[];
        recommendedPositionStage: string | number;
      };
    }>();
    assert.equal(aiSolveData.source, 'deterministic-fallback');
    assert.equal(aiSolveData.problem.solidKind, 'pyramid');
    assert.equal(aiSolveData.problem.shape, 'pentagon');
    assert.equal(aiSolveData.problem.sides, 5);
    assert.equal(aiSolveData.problem.thetaHP, 35);
    assert.ok(aiSolveData.solved.lines.length > 0);
    assert.ok(aiSolveData.solved.model3D.vertices.length > 0);
    assert.ok(aiSolveData.aiAnswer.answer.length > 0);
    assert.ok(aiSolveData.aiAnswer.positionAnalysis.position1.length > 0);
    assert.ok(aiSolveData.aiAnswer.positionAnalysis.position2.length > 0);
    assert.ok(aiSolveData.aiAnswer.positionAnalysis.position3.length > 0);
    assert.ok(aiSolveData.aiAnswer.draftingChecklist.length > 0);

    const parseRes = await requestApp(app, 'POST', '/api/ai/parse', {
      body: {
        prompt:
          'A square pyramid of 30mm base and 65mm axis rests on HP on one of its base edges.',
        solve: true,
      },
    });
    assert.equal(parseRes.status, 200);
    const parseData = parseRes.json<{
      source: string;
      problem: { solidKind: string; shape: string };
      solved: { lines: unknown[] };
    }>();
    assert.equal(parseData.source, 'deterministic-fallback');
    assert.equal(parseData.problem.solidKind, 'pyramid');
    assert.equal(parseData.problem.shape, 'square');
    assert.ok(parseData.solved.lines.length > 0);

    const explainRes = await requestApp(app, 'POST', '/api/ai/explain', {
      body: {
        prompt:
          'A square pyramid of 30mm base and 65mm axis rests on HP on one of its base edges.',
      },
    });
    assert.equal(explainRes.status, 200);
    const explainData = explainRes.json<{
      source: string;
      summary: string;
      draftingChecklist: string[];
    }>();
    assert.equal(explainData.source, 'deterministic-fallback');
    assert.ok(explainData.summary.length > 0);
    assert.ok(explainData.draftingChecklist.length > 0);
  });

  it('returns 400 on malformed JSON and 404 JSON on unknown /api routes while serving SPA at /', async () => {
    const badJsonRes = await requestApp(app, 'POST', '/api/parse', {
      headers: { 'content-type': 'application/json' },
      body: '{not-valid-json',
    });
    assert.equal(badJsonRes.status, 400);
    const badJson = badJsonRes.json<{ error: { code: string } }>();
    assert.equal(badJson.error.code, 'INVALID_JSON');

    const unknownApiRes = await requestApp(app, 'GET', '/api/unknown-endpoint');
    assert.equal(unknownApiRes.status, 404);
    const unknownApi = unknownApiRes.json<{ error: { code: string } }>();
    assert.equal(unknownApi.error.code, 'NOT_FOUND');

    const spaRes = await requestApp(app, 'GET', '/');
    assert.equal(spaRes.status, 200);
    assert.ok(spaRes.text.includes('CAED Test SPA'));
  });

  it('Live voice WebSocket emits fallback when GEMINI_API_KEY is unset and relays Gemini Live events when configured', async () => {
    class MockClientWs extends EventEmitter {
      readyState: number = WebSocket.OPEN;
      sent: Record<string, unknown>[] = [];
      closedWith: { code?: number; reason?: string } | null = null;

      send(data: string): void {
        this.sent.push(JSON.parse(data) as Record<string, unknown>);
      }

      close(code?: number, reason?: string): void {
        this.readyState = WebSocket.CLOSED;
        this.closedWith = { code, reason };
      }
    }

    // 1. No API key -> fallback event
    const fakeHttp1 = new EventEmitter() as unknown as HttpServer;
    const wssFallback = attachLiveVoiceServer(fakeHttp1, {
      getApiKey: () => null,
    });
    const client1 = new MockClientWs();
    wssFallback.emit(
      'connection',
      client1 as unknown as WebSocket,
      { url: '/api/live/voice?targetLanguageCode=pl' } as IncomingMessage
    );
    assert.equal(client1.sent[0]?.type, 'fallback');
    assert.equal(client1.sent[0]?.code, 'NO_API_KEY');
    wssFallback.close();

    // 2. Configured API key -> connects with Modality.AUDIO + translationConfig and relays audio/transcripts
    const fakeHttp2 = new EventEmitter() as unknown as HttpServer;
    const receivedInputs: unknown[] = [];
    let sessionClosed = false;
    let capturedConfig: Record<string, unknown> | undefined;
    let capturedModel: string | undefined;
    let liveCallbacks:
      | {
          onopen?: (() => void) | null;
          onmessage: (msg: unknown) => void;
        }
      | undefined;

    const wssLive = attachLiveVoiceServer(fakeHttp2, {
      getApiKey: () => 'test-live-key',
      connectLive: async (_apiKey, params) => {
        capturedModel = params.model;
        capturedConfig = params.config as Record<string, unknown>;
        liveCallbacks = params.callbacks as {
          onopen?: (() => void) | null;
          onmessage: (msg: unknown) => void;
        };
        liveCallbacks.onopen?.();
        return {
          sendRealtimeInput: (input) => {
            receivedInputs.push(input);
          },
          close: () => {
            sessionClosed = true;
          },
        };
      },
    });

    const client2 = new MockClientWs();
    wssLive.emit(
      'connection',
      client2 as unknown as WebSocket,
      {
        url: '/api/live/voice?targetLanguageCode=pl&echoTargetLanguage=true',
      } as IncomingMessage
    );

    await new Promise((r) => setTimeout(r, 10));

    assert.equal(capturedModel, 'gemini-3.5-live-translate-preview');
    assert.deepEqual(capturedConfig?.responseModalities, [Modality.AUDIO]);
    assert.deepEqual(capturedConfig?.translationConfig, {
      targetLanguageCode: 'pl',
      echoTargetLanguage: true,
    });
    assert.equal(client2.sent[0]?.type, 'status');
    assert.equal(client2.sent[0]?.status, 'connected');

    // Simulate client streaming PCM audio and audio_stream_end
    client2.emit(
      'message',
      Buffer.from(
        JSON.stringify({
          type: 'audio',
          data: 'AAAA',
          mimeType: 'audio/pcm;rate=16000',
        })
      )
    );
    client2.emit('message', Buffer.from(JSON.stringify({ type: 'audio_stream_end' })));
    assert.equal(receivedInputs.length, 2);

    // Simulate Gemini serverContent with inputTranscription, outputTranscription, and audio chunk
    liveCallbacks?.onmessage({
      serverContent: {
        inputTranscription: { text: 'Hexagonal prism 25mm base' },
        outputTranscription: { text: 'Graniastosłup sześciokątny' },
        modelTurn: {
          parts: [{ inlineData: { data: 'AQID', mimeType: 'audio/pcm;rate=24000' } }],
        },
      },
    });

    assert.ok(
      client2.sent.some(
        (m) => m.type === 'input_transcript' && m.text === 'Hexagonal prism 25mm base'
      )
    );
    assert.ok(
      client2.sent.some(
        (m) => m.type === 'output_transcript' && m.text === 'Graniastosłup sześciokątny'
      )
    );
    assert.ok(client2.sent.some((m) => m.type === 'audio' && m.data === 'AQID'));

    client2.emit('close');
    assert.equal(sessionClosed, true);
    wssLive.close();
  });
});
