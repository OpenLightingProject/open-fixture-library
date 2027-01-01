#!/usr/bin/env node
import path from 'path';
import { fileURLToPath } from 'url';
import { styleText } from 'util';
import minimist from 'minimist';
import importJson from '../lib/import-json.js';
import { fixtureFromFile, fixtureFromRepository } from '../lib/model.js';

const failLabel = styleText('red', '[FAIL]');
const passLabel = styleText('green', '[PASS]');

/**
 * @returns {Promise<boolean>} Whether the script succeeded.
 */
async function main() {
  try {
    const plugins = await importJson('../plugins/plugins.json', import.meta.url);
    const testFixtures = await importJson('../tests/test-fixtures.json', import.meta.url);

    const cliArguments = minimist(process.argv.slice(2), {
      string: ['p'],
      boolean: ['h'],
      alias: { p: 'plugin', h: 'help' },
    });

    const scriptName = import.meta.url.split('/').pop();

    const helpMessage = [
      'Run the plugin\'s export tests against the specified fixtures',
      '(or the test fixtures, if no fixtures are specified).',
      `Usage: node ${scriptName} -p <plugin> [ <fixtures> ]`,
      'Options:',
      '  --plugin,   -p: Key of the plugin whose export tests should be called',
      '  --help,     -h: Show this help message.',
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

    if (!plugins.exportPlugins.includes(cliArguments.plugin)) {
      console.error(styleText('red', '[Error]'), `Plugin '${cliArguments.plugin}' is not a valid export plugin.\nAvailable export plugins:`, plugins.exportPlugins.join(', '));
      return false;
    }

    const pluginData = plugins.data[cliArguments.plugin];
    if (pluginData.exportTests.length === 0) {
      console.log(styleText('green', '[PASS]'), `Plugin '${cliArguments.plugin}' has no export tests.`);
      return true;
    }

    const fixtures = cliArguments._.length === 0
      ? testFixtures.map((fixture) => fixtureFromRepository(fixture.man, fixture.key))
      : cliArguments._.map((relativePath) => fixtureFromFile(path.join(process.cwd(), relativePath)));

    const exportPlugin = await import(`../plugins/${cliArguments.plugin}/export.js`);

    const files = await exportPlugin.exportFixtures(
      await Promise.all(fixtures),
      {
        baseDirectory: fileURLToPath(new URL('../', import.meta.url)),
        date: new Date(),
      },
    );

    await Promise.all(pluginData.exportTests.map(async (testKey) => {
      const { default: exportTest } = await import(`../plugins/${cliArguments.plugin}/exportTests/${testKey}.js`);

      const outputPerFile = await Promise.all(files.map(async (file) => {
        try {
          await exportTest(file, files);
          return `${passLabel} ${file.name}`;
        }
        catch (testError) {
          const errors = Array.isArray(testError) ? testError : [testError];

          return [
            `${failLabel} ${file.name}`,
            ...errors.map((error) => `- ${error}`),
          ].join('\n');
        }
      }));

      console.log();
      console.log(styleText('yellow', `Test ${testKey}`));
      console.log(outputPerFile.join('\n'));
    }));

    return true;
  }
  catch (error) {
    console.error(styleText('red', '[Error]'), 'Exporting failed:', error);
    return false;
  }
}

process.exitCode = await main() ? 0 : 1;
