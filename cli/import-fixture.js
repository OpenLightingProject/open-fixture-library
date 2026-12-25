#!/usr/bin/env node

import { readFile } from 'fs/promises';
import minimist from 'minimist';
import createPullRequest from '../lib/create-github-pr.js';
import fixtureJsonStringify from '../lib/fixture-json-stringify.js';
import importJson from '../lib/import-json.js';
import { checkFixture } from '../tests/fixture-valid.js';
/** @import { FixtureCreateResult } from '../lib/types.js' */

const cliArguments = minimist(process.argv.slice(2), {
  string: ['p', 'a'],
  boolean: 'c',
  alias: {
    a: 'author-name',
    p: 'plugin',
    c: 'create-pull-request',
  },
});

/**
 * @returns {Promise<number>} The process exit code.
 */
async function main() {
  if (!await checkCliArguments()) {
    return 1;
  }

  const filename = cliArguments._[0];

  try {
    const buffer = await readFile(filename);

    const plugin = await import(`../plugins/${cliArguments.plugin}/import.js`);
    const { manufacturers, fixtures, warnings } = await plugin.importFixtures(buffer, filename, cliArguments['author-name']);

    /** @type {FixtureCreateResult} */
    const result = {
      manufacturers,
      fixtures,
      warnings,
      errors: {},
    };

    for (const [key, fixtureJson] of Object.entries(result.fixtures)) {
      const [manufacturerKey, fixtureKey] = key.split('/', 2);

      const checkResult = await checkFixture(manufacturerKey, fixtureKey, fixtureJson);

      result.warnings[key].push(...checkResult.warnings);
      result.errors[key] = checkResult.errors;
    }

    if (cliArguments['create-pull-request']) {
      try {
        const pullRequestUrl = await createPullRequest(result);
        console.log(`URL: ${pullRequestUrl}`);
      }
      catch (error) {
        console.log(fixtureJsonStringify(result));
        console.error(`Error creating pull request: ${error.message}`);
      }
    }
    else {
      console.log(fixtureJsonStringify(result));
    }

    return 0;
  }
  catch (error) {
    console.error(`Error parsing '${filename}':`);
    console.error(error);
    return 1;
  }
}

process.exitCode = await main();

/**
 * Checks the command line interface arguments parsed by minimist.
 * @returns {Promise<boolean>} Whether the arguments are valid.
 */
async function checkCliArguments() {
  const plugins = await importJson('../plugins/plugins.json', import.meta.url);

  if (cliArguments._.length === 1 && plugins.importPlugins.includes(cliArguments.plugin) && cliArguments['author-name']) {
    return true;
  }

  const importPlugins = plugins.importPlugins.join(', ');
  console.error(`Usage: ${process.argv[1]} -p <plugin> -a <author name> [--create-pull-request] <filename>\n\navailable plugins: ${importPlugins}`);
  return false;
}
