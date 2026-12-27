#!/usr/bin/env node

import childProcess from 'child_process';
import { fileURLToPath } from 'url';
import { styleText } from 'util';

const projectDirectory = fileURLToPath(new URL('../', import.meta.url));

/**
 * Build the project and verify that no uncommitted changes were produced.
 * @returns {Promise<boolean>} Whether the script succeeded.
 */
async function main() {
  try {
    childProcess.execSync('npm run build', {
      cwd: projectDirectory,
    });
  }
  catch (error) {
    console.error(styleText('red', '[FAIL]'), 'Unable to run `npm run build` command:', error);
    return false;
  }

  // check whether there are unstaged changes (probably created by building before)
  const result = childProcess.spawnSync('git diff --exit-code', {
    cwd: projectDirectory,
    shell: true,
    stdio: 'inherit',
  });
  console.log('\n');

  if (result.status !== 0) {
    console.error(styleText('red', '[FAIL]'), 'Built files (or other changes) are not committed. Please run `npm run build` and stage (git add) all changes.');
    return false;
  }

  console.log(styleText('green', '[PASS]'), 'Built files are committed.');
  return true;
}

process.exitCode = await main() ? 0 : 1;
