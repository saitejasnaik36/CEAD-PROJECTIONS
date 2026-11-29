/// <reference types="node" />
import 'dotenv/config';
import { createApp } from './server/app';
import { attachLiveVoiceServer } from './server/services/liveVoiceService';

const DEFAULT_PORT = 3001;
const parsedPort = Number(process.env.PORT);
const port =
  Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
    ? parsedPort
    : DEFAULT_PORT;
const host = process.env.HOST || '0.0.0.0';

const app = createApp();

const server = app.listen(port, host, () => {
  console.log(`CAED Projections Node.js backend listening on http://localhost:${port}`);
  console.log(`Health check: http://localhost:${port}/api/health`);
  console.log(`Voice Live WebSocket: ws://localhost:${port}/api/live/voice`);
});

const wss = attachLiveVoiceServer(server);

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down server...`);
  wss.close();
  server.close(() => {
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
