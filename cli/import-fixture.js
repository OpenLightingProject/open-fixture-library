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
 * @returns {Promise<boolean>} Whether the script succeeded.
 */
async function main() {
  if (!await checkCliArguments()) {
    return false;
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

    return true;
  }
  catch (error) {
    console.error(`Error parsing '${filename}':`);
    console.error(error);
    return false;
  }
}

process.exitCode = await main() ? 0 : 1;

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
