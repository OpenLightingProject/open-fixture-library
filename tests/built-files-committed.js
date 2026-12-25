#!/usr/bin/env node

import childProcess from 'child_process';
import { fileURLToPath } from 'url';
import { styleText } from 'util';

const projectDirectory = fileURLToPath(new URL('../', import.meta.url));

/**
 * Build the project and verify that no uncommitted changes were produced.
 * @returns {number} The process exit code.
 */
function main() {
  try {
    childProcess.execSync('npm run build', {
      cwd: projectDirectory,
    });
  }
  catch (error) {
    console.error(styleText('red', '[FAIL]'), 'Unable to run `npm run build` command:', error);
    return 1;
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
    return 1;
  }

  console.log(styleText('green', '[PASS]'), 'Built files are committed.');
  return 0;
}

process.exitCode = main();
