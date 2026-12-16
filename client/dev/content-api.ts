import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { createContentHandler, MAX_BODY_BYTES, type ContentRequestLike } from '../../content-api/content';
import { createFileContentStore } from './content-file-store';

/**
 * Dev-only `/api/content` endpoint.
 *
 * Mounted by `vite.config.ts` so the editor can save to `client/.data/` during
 * normal `vite dev` — no `vercel dev`, no Blob token. It delegates to the same
 * handler as the deployed function, so status codes and envelopes match.
 */

export interface ContentApiPluginOptions {
  directory: string;
  requestId?: () => string;
}

class PayloadTooLargeError extends Error {}

const readBody = async (req: IncomingMessage): Promise<unknown> => {
  if (req.method !== 'POST') return undefined;

  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of req) {
    const bytes = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : (chunk as Uint8Array);
    total += bytes.byteLength;
    /* The deployed handler caps the body; the dev proxy must not buffer an
       unbounded stream before that check can run. */
    if (total > MAX_BODY_BYTES) {
      req.destroy();
      throw new PayloadTooLargeError();
    }
    chunks.push(bytes);
  }
  if (chunks.length === 0) return undefined;

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
};

const queryOf = (url: string | undefined): Record<string, string> => {
  const parsed = new URL(url ?? '/', 'http://localhost');
  return Object.fromEntries(parsed.searchParams.entries());
};

export function contentApiPlugin(options: ContentApiPluginOptions): Plugin {
  const handler = createContentHandler({
    store: createFileContentStore(options.directory),
    ...(options.requestId ? { requestId: options.requestId } : {}),
  });

  return {
    name: 'obgyn-content-api',
    configureServer(server) {
      server.middlewares.use('/api/content', (req: IncomingMessage, res: ServerResponse) => {
        void (async () => {
          const body = await readBody(req);
          const request: ContentRequestLike = {
            method: req.method,
            query: queryOf(req.url),
            headers: req.headers as Record<string, string | string[] | undefined>,
            body,
          };

          await handler(request, {
            get statusCode() {
              return res.statusCode;
            },
            set statusCode(value: number) {
              res.statusCode = value;
            },
            setHeader: (name, value) => {
              res.setHeader(name, value);
            },
            end: (chunk?: string) => {
              res.end(chunk);
            },
          });
        })().catch((error: unknown) => {
          if (error instanceof PayloadTooLargeError) {
            if (!res.headersSent) {
              res.statusCode = 413;
              res.setHeader('content-type', 'application/json; charset=utf-8');
            }
            res.end(
              JSON.stringify({
                success: false,
                requestId: 'dev-error',
                error: { code: 'PAYLOAD_TOO_LARGE', message: 'This edit is too large to save.' },
              }),
            );
            return;
          }
          console.error('[dev/api/content] unexpected failure', error);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('content-type', 'application/json; charset=utf-8');
          }
          res.end(
            JSON.stringify({
              success: false,
              requestId: 'dev-error',
              error: { code: 'INTERNAL_ERROR', message: 'The local content store failed.' },
            }),
          );
        });
      });
    },
  };
}
