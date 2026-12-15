module.exports = function handler(_req, res) {
  res.statusCode = 200;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(
    JSON.stringify({
      ok: true,
      node: process.version,
      vercel: process.env.VERCEL ?? null,
      vercelEnv: process.env.VERCEL_ENV ?? null,
      hasToken: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      hasStore: Boolean(process.env.BLOB_STORE_ID),
    }),
  );
};
