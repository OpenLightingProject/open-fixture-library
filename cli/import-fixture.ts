#!/usr/bin/env node

import { readFile } from 'fs/promises';
import minimist from 'minimist';
import createPullRequest from '../lib/create-github-pr.js';
import fixtureJsonStringify from '../lib/fixture-json-stringify.js';
import importJson from '../lib/import-json.js';
import { checkFixture } from '../tests/fixture-valid.js';
import type { FixtureCreateResult } from '../types/fixtures.ts';
import type { PluginsJson } from '../types/plugins.ts';

interface ImportPlugin {
  readonly importFixtures: (buffer: Buffer, filename: string, authorName: string) => Promise<{
    readonly manufacturers: FixtureCreateResult['manufacturers'];
    readonly fixtures: FixtureCreateResult['fixtures'];
    readonly warnings: FixtureCreateResult['warnings'];
  }>;
}

interface CliArguments {
  readonly plugin?: string;
  readonly authorName?: string;
  readonly createPullRequest?: boolean;
  readonly filenames: readonly string[];
}

const rawArguments = minimist(process.argv.slice(2), {
  string: ['p', 'a'],
  boolean: ['c'],
  alias: {
    a: 'author-name',
    p: 'plugin',
    c: 'create-pull-request',
  },
});
const cliArguments: CliArguments = {
  plugin: rawArguments.plugin as string | undefined,
  authorName: rawArguments['author-name'] as string | undefined,
  createPullRequest: rawArguments['create-pull-request'] as boolean | undefined,
  filenames: rawArguments._,
};

/**
 * @returns Whether the script succeeded.
 */
async function main(): Promise<boolean> {
  if (!await checkCliArguments()) {
    return false;
  }

  const filename = cliArguments.filenames[0];
  const pluginKey = cliArguments.plugin ?? '';
  const authorName = cliArguments.authorName ?? '';

  try {
    const buffer = await readFile(filename);

    const plugin = await import(`../plugins/${pluginKey}/import.js`) as ImportPlugin;
    const { manufacturers, fixtures, warnings } = await plugin.importFixtures(buffer, filename, authorName);

    const result: FixtureCreateResult = {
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

    if (cliArguments.createPullRequest) {
      try {
        const pullRequestUrl = await createPullRequest(result);
        console.log(`URL: ${pullRequestUrl}`);
      }
      catch (error) {
        console.log(fixtureJsonStringify(result));
        console.error(`Error creating pull request: ${error instanceof Error ? error.message : String(error)}`);
        return false;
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
 * @returns Whether the arguments are valid.
 */
async function checkCliArguments(): Promise<boolean> {
  const plugins = await importJson('../plugins/plugins.json', import.meta.url) as PluginsJson;

  if (
    cliArguments.filenames.length === 1
    && cliArguments.plugin !== undefined
    && plugins.importPlugins.includes(cliArguments.plugin)
    && cliArguments.authorName
  ) {
    return true;
  }

  const importPlugins = plugins.importPlugins.join(', ');
  console.error(`Usage: ${process.argv[1]} -p <plugin> -a <author name> [--create-pull-request] <filename>\n\navailable plugins: ${importPlugins}`);
  return false;
}
