'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');

function get(port, requestPath) {
  return new Promise((resolve, reject) => {
    const request = http.get({ hostname: '127.0.0.1', port, path: requestPath }, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.on('error', reject);
  });
}

async function unusedPort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  const { port } = listener.address();
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}

test('preview server rejects malformed path encoding and remains available', async () => {
  const port = await unusedPort();
  const child = spawn(process.execPath, [path.join(root, 'scripts/preview-server.js')], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: 'ignore'
  });
  const childExited = new Promise(resolve => child.once('exit', resolve));

  try {
    let ready = false;
    for (let attempt = 0; attempt < 50 && !ready; attempt += 1) {
      if (child.exitCode !== null) throw new Error(`preview server exited with code ${child.exitCode}`);
      try {
        ready = (await get(port, '/scripts/community-reports-config.js')) === 200;
      } catch {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
    }
    assert.equal(ready, true, 'preview server should start');

    assert.equal(await get(port, '/%E0%A4%A'), 400);
    assert.equal(await get(port, '/scripts/community-reports-config.js'), 200);
  } finally {
    if (child.exitCode === null) child.kill();
    await childExited;
  }
});
