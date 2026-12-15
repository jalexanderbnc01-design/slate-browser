import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('browser client retains the canonical Slate Browser Bridge contract', async () => {
  const client = await read('src/services/browserSession.ts');
  assert.match(client, /\/api\/browser\/sessions/);
  assert.match(client, /\/ws\/browser\?sessionId=/);
});

test('export contains the local Playwright runtime and stream implementations', async () => {
  const [runtime, stream] = await Promise.all([
    read('src/server/BrowserRuntime.ts'),
    read('src/server/BrowserStream.ts'),
  ]);
  assert.match(runtime, /launchPersistentContext/);
  assert.match(stream, /Page\.startScreencast/);
});
