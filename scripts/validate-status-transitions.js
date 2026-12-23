'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { validateStatusTransitions } = require('./status-transition-logic');

function parseArguments(args) {
  let baseRef = 'origin/main';
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] !== '--base-ref') throw new Error(`Unknown argument: ${args[index]}`);
    baseRef = args[++index];
    if (!baseRef) throw new Error('Missing value after --base-ref');
  }
  return { baseRef };
}

function readGitJson(baseRef, relativePath, root) {
  const text = execFileSync('git', ['show', `${baseRef}:${relativePath}`], { cwd: root, encoding: 'utf8' });
  return JSON.parse(text);
}

function runValidation({ baseRef = 'origin/main', root = path.resolve(__dirname, '..'), now = new Date() } = {}) {
  const previous = readGitJson(baseRef, 'data.json', root);
  const current = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'));
  return validateStatusTransitions(previous, current, now);
}

if (require.main === module) {
  try {
    const errors = runValidation(parseArguments(process.argv.slice(2)));
    if (errors.length) {
      for (const error of errors) process.stderr.write(`Status transition error: ${error}\n`);
      process.exitCode = 1;
    } else {
      process.stdout.write('Status transition validation passed.\n');
    }
  } catch (error) {
    process.stderr.write(`Status transition validation failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { runValidation };
