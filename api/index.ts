import type { IncomingMessage, ServerResponse } from 'node:http';
import type express from 'express';
import { createGatewayApp } from '../server/gatewayApp.js';

let cachedApp: express.Express | null = null;

function getGatewayApp(): express.Express {
  if (!cachedApp) {
    cachedApp = createGatewayApp();
  }
  return cachedApp;
}

/**
 * Restores original `/api/...` route when Vercel rewrites `/api/(.*)` -> `/api/index?__d10_path=$1`
 * while preserving original query parameters and keeping direct `/api/...` URLs intact.
 */
function normalizeVercelApiUrl(req: IncomingMessage): void {
  const rawUrl = req.url || '/api/health';
  const parsed = new URL(rawUrl, 'http://localhost');
  const rewrittenSegment = parsed.searchParams.get('__d10_path');
  if (rewrittenSegment !== null) {
    parsed.searchParams.delete('__d10_path');
  }

  let pathname = parsed.pathname;
  if (pathname === '/api/index' || pathname === '/api/index/') {
    const cleaned = (rewrittenSegment || '').replace(/^\/+/, '');
    pathname = cleaned ? `/api/${cleaned}` : '/api/health';
  }

  const qs = parsed.searchParams.toString();
  req.url = qs ? `${pathname}?${qs}` : pathname;
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  try {
    normalizeVercelApiUrl(req);
    const app = getGatewayApp();
    app(req as Parameters<express.Express>[0], res as Parameters<express.Express>[1]);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected Gateway error';
    console.error('[d10-gateway] Unhandled serverless invocation error:', {
      method: req.method,
      url: req.url ? req.url.split('?')[0] : undefined,
      message,
    });
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify({
          ok: false,
          error: {
            code: 'GATEWAY_INVOCATION_ERROR',
            message: 'Error interno al inicializar o ejecutar el Gateway.',
          },
        })
      );
    }
  }
}
