import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(_req: VercelRequest, res: VercelResponse): Promise<void> {
  const out: Record<string, unknown> = {
    node: process.version,
    vercel: process.env.VERCEL ?? null,
    vercelEnv: process.env.VERCEL_ENV ?? null,
    hasToken: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
    hasStore: Boolean(process.env.BLOB_STORE_ID),
  };
  const tests: Array<[string, () => Promise<unknown>]> = [
    ['zod', () => import('zod')],
    ['blob', () => import('@vercel/blob')],
    ['contentTypes', () => import('../client/src/types/content')],
    ['contentCore', () => import('./content-core')],
    ['blobStore', () => import('./content-store-blob')],
  ];
  for (const [name, run] of tests) {
    try {
      await run();
      out[name] = 'ok';
    } catch (error) {
      out[name] = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    }
  }
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(out));
}
