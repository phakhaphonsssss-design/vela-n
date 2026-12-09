import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './server.js';

async function withServer(fn) {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

test('GET / serves VELA index.html', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const contentType = res.headers.get('content-type') || '';
    assert.match(contentType, /text\/html/);
    const body = await res.text();
    assert.match(body, /VELA/);
  });
});

test('GET /manifest.webmanifest and /icon-192.png serve static PWA assets', async () => {
  await withServer(async (baseUrl) => {
    const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.short_name, 'VELA');

    const iconRes = await fetch(`${baseUrl}/icon-192.png`);
    assert.equal(iconRes.status, 200);
    assert.match(iconRes.headers.get('content-type') || '', /image\/png/);
  });
});

test('SPA fallback serves index.html for extensionless routes and 404 for blocked/missing files', async () => {
  await withServer(async (baseUrl) => {
    const spaRes = await fetch(`${baseUrl}/dashboard/habits`);
    assert.equal(spaRes.status, 200);
    assert.match(await spaRes.text(), /VELA/);

    const blockedSql = await fetch(`${baseUrl}/supabase_schema.sql`);
    assert.equal(blockedSql.status, 404);

    const blockedHandler = await fetch(`${baseUrl}/server_handler.js`);
    assert.equal(blockedHandler.status, 404);

    const missingSw = await fetch(`${baseUrl}/sw.js`);
    assert.equal(missingSw.status, 404);
  });
});
