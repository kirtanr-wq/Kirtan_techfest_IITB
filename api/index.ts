import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server/app.ts';

const app = createApiApp({ serverless: true });

export default function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  // Normalize /api/* rewrites from vercel.json while preserving original query params
  const rawUrl = req.url ?? '/api';
  const parsed = new URL(rawUrl, 'http://localhost');
  const rewrittenSubpath = parsed.searchParams.get('__api_path');

  if (rewrittenSubpath !== null) {
    parsed.searchParams.delete('__api_path');
    const qs = parsed.searchParams.toString();
    const cleanSubpath = rewrittenSubpath.replace(/^\/+/, '');
    req.url = cleanSubpath
      ? `/api/${cleanSubpath}${qs ? `?${qs}` : ''}`
      : `/api${qs ? `?${qs}` : ''}`;
  } else if (parsed.pathname === '/api/index') {
    const qs = parsed.searchParams.toString();
    req.url = `/api${qs ? `?${qs}` : ''}`;
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    res.once('finish', done);
    res.once('close', done);

    try {
      app(
        req as Parameters<typeof app>[0],
        res as Parameters<typeof app>[1]
      );
    } catch (err) {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            errorCode: 'http_5xx',
            error:
              err instanceof Error
                ? err.message
                : 'Unhandled serverless handler error.',
          })
        );
      }
      done();
    }
  });
}
