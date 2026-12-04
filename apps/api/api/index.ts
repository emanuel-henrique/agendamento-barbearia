/**
 * Entrada da API na Vercel (função serverless).
 * Em desenvolvimento e em servidor próprio continua valendo src/server.ts.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildApp } from '../src/app.js';

let app: ReturnType<typeof buildApp> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!app) {
      app = buildApp();
      await app.ready();
    }
    app.server.emit('request', req, res);
  } catch (err) {
    console.error('Falha ao iniciar a API', err);
    app = null;
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ message: 'Erro interno ao iniciar a API' }));
      return;
    }
    res.end();
  }
}
