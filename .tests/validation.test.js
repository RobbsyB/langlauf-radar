'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '..');

function runScript(relativePath) {
  return spawnSync(process.execPath, [path.join(root, relativePath)], {
    cwd: root,
    encoding: 'utf8'
  });
}

test('published status data passes its consistency validator', () => {
  const result = runScript('scripts/validate-status-data.js');
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test('community portal regression checks pass', () => {
  const result = runScript('scripts/test-community-portal-validation.js');
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});
