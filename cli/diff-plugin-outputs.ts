#!/usr/bin/env node

import { styleText } from 'util';
import minimist from 'minimist';
import diffPluginOutputs from '../lib/diff-plugin-outputs.ts';
import importJson from '../lib/import-json.js';
import type { TestFixtureJson } from '../types/fixtures.ts';
import type { PluginsJson } from '../types/plugins.ts';

interface CliArguments {
  readonly plugin?: string;
  readonly comparePlugin?: string;
  readonly ref: string;
  readonly testFix?: boolean;
  readonly help?: boolean;
  readonly fixtures: readonly string[];
}

/**
 * @returns Whether the script succeeded.
 */
async function main(): Promise<boolean> {
  const plugins = await importJson('../plugins/plugins.json', import.meta.url) as PluginsJson;
  const testFixtures = await importJson('../tests/test-fixtures.json', import.meta.url) as readonly TestFixtureJson[];
  const testFixtureKeys = testFixtures.map((fixture) => `${fixture.man}/${fixture.key}`);

  const rawArguments = minimist(process.argv.slice(2), {
    string: ['p', 'c', 'r'],
    boolean: ['t', 'h'],
    alias: { p: 'plugin', c: 'compare-plugin', r: 'ref', t: 'test-fix', h: 'help' },
    default: { r: 'HEAD' },
  });
  const cliArguments: CliArguments = {
    plugin: rawArguments.plugin as string | undefined,
    comparePlugin: rawArguments['compare-plugin'] as string | undefined,
    ref: rawArguments.ref as string,
    testFix: rawArguments['test-fix'] as boolean | undefined,
    help: rawArguments.help as boolean | undefined,
    fixtures: rawArguments._,
  };

  const scriptName = import.meta.url.split('/').slice(-2).join('/');
  const exportPlugins = plugins.exportPlugins.join(', ');

  const helpMessage = [
    'This script exports the given fixtures with the current version of the given plugin and diffs the results',
    'against the files exported with the comparePlugin at the state of the given Git reference.',
    'Fixtures have to be declared with the path to its file in the fixtures/ directory.',
    `Usage: node ${scriptName} -p <plugin-key> [-c <compare-plugin-key>] [-r <git-ref>] [ -t | <fixture> [<more fixtures>] ]`,
    'Options:',
    '  --plugin,         -p: Which plugin should be used to output fixtures. Allowed values:',
    `                        ${exportPlugins}`,
    '  --compare-plugin, -c: A plugin from the given git reference (may not exist anymore). Defaults to --plugin.',
    '  --ref,            -r: The Git reference with which the current repo should be compared.',
    '                        E. g. 02ba13, HEAD~1 or master.',
    '                        Defaults to HEAD.',
    '  --test-fix,       -t: Use the test fixtures instead of specifing custom fixtures.',
    '  --help,           -h: Show this help message.',
  ].join('\n');

  if (cliArguments.help) {
    console.log(helpMessage);
    return true;
  }

  if (!cliArguments.plugin) {
    console.error(styleText('red', '[Error]'), 'Plugin has to be specified using --plugin');
    console.log(helpMessage);
    return false;
  }

  const comparePlugin = cliArguments.comparePlugin ?? cliArguments.plugin;

  if (cliArguments.fixtures.length === 0 && !cliArguments.testFix) {
    console.log(styleText('yellow', '[Warning]'), 'No fixtures specified. See --help for usage.');
  }

  try {
    await diffPluginOutputs(cliArguments.plugin, comparePlugin, cliArguments.ref, cliArguments.testFix ? testFixtureKeys : cliArguments.fixtures);
  }
  catch (error) {
    console.error(styleText('red', '[Error]'), error instanceof Error ? error.message : String(error));
    return false;
  }

  return true;
}

process.exitCode = await main() ? 0 : 1;
