#!/usr/bin/env node

import childProcess from 'child_process';
import path from 'path';
import { styleText } from 'util';

const LYCHEE_CONFIG_PATH = path.join(import.meta.dirname, 'lychee.toml');
const URLS_PATH = path.join(import.meta.dirname, '..', '..', 'tmp', 'external-links-urls.txt');

// lychee exits with code 2 when broken links are found; the report is still written
const EXPECTED_EXIT_CODES = [0, 2];

const result = childProcess.spawnSync('lychee', ['--config', LYCHEE_CONFIG_PATH, URLS_PATH], {
  stdio: 'inherit',
});

if (result.error) {
  console.error(styleText('red', '[FAIL]'), 'Unable to run lychee. Please install it first, see docs/README.md:', result.error.message);
  process.exit(1);
}

if (!EXPECTED_EXIT_CODES.includes(result.status)) {
  console.error(styleText('red', '[FAIL]'), `lychee exited with code ${result.status}`);
  process.exit(result.status ?? 1);
}

if (result.status === 2) {
  console.log(styleText('yellow', '[WARN]'), 'lychee found broken links, see the report.');
}

process.exit(0);
