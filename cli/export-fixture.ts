#!/usr/bin/env node
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { styleText } from 'util';
import minimist from 'minimist';
import importJson from '../lib/import-json.js';
import { fixtureFromRepository } from '../lib/model.js';

interface CliArguments {
  plugin?: string;
  help?: boolean;
  allFixtures?: boolean;
  outputDir?: string;
  fixtures: string[];
}

interface ExportFile {
  name: string;
  content: string;
}

interface ExportPlugin {
  exportFixtures: (fixtures: unknown[], options: { baseDirectory: string; date: Date }) => Promise<ExportFile[]>;
}

/**
 * @returns The process exit code.
 */
async function main(): Promise<number> {
  try {
    const rawArguments = minimist(process.argv.slice(2), {
      string: ['p', 'o'],
      boolean: ['h', 'a'],
      alias: { p: 'plugin', h: 'help', a: 'all-fixtures', o: 'output-dir' },
    });
    const cliArguments: CliArguments = {
      plugin: rawArguments.plugin as string | undefined,
      help: rawArguments.help as boolean | undefined,
      allFixtures: rawArguments.a as boolean | undefined,
      outputDir: rawArguments.o as string | undefined,
      fixtures: rawArguments._,
    };

    const argumentCheckExitCode = await checkCliArguments(cliArguments);
    if (argumentCheckExitCode !== null) {
      return argumentCheckExitCode;
    }

    let fixtures: [string, string][];
    if (cliArguments.allFixtures) {
      const register = await importJson('../fixtures/register.json', import.meta.url) as {
        filesystem: Record<string, { redirectTo?: string; reason?: string }>;
      };
      fixtures = Object.keys(register.filesystem).filter(
        (fixtureKey) => !('redirectTo' in register.filesystem[fixtureKey]) || register.filesystem[fixtureKey].reason === 'SameAsDifferentBrand',
      ).map((fixtureKey): [string, string] => {
        const [manufacturer, fixture] = fixtureKey.split('/', 2);
        return [manufacturer, fixture];
      });
    }
    else {
      fixtures = cliArguments.fixtures.map((relativePath): [string, string] => {
        const absolutePath = path.join(process.cwd(), relativePath);
        return [
          path.basename(path.dirname(absolutePath)), // man key
          path.basename(absolutePath, path.extname(absolutePath)), // fix key
        ];
      });
    }

    const outDirectory = cliArguments.outputDir ? path.resolve(process.cwd(), cliArguments.outputDir) : null;

    const plugin = await import(`../plugins/${cliArguments.plugin}/export.js`) as ExportPlugin;
    const files = await plugin.exportFixtures(
      await Promise.all(fixtures.map(
        ([manufacturer, fixture]) => fixtureFromRepository(manufacturer, fixture),
      )),
      {
        baseDirectory: fileURLToPath(new URL('../', import.meta.url)),
        date: new Date(),
      },
    );
    for (const file of files) {
      if (outDirectory) {
        const filePath = path.join(outDirectory, file.name);
        await mkdir(path.dirname(filePath), { recursive: true });
        await writeFile(filePath, file.content);
        console.log(`Created file ${filePath}`);
      }
      else {
        console.log();
        console.log(styleText('yellow', `File name: '${file.name}'`));
        console.log(file.content);
      }
    }

    return 0;
  }
  catch (error) {
    console.error(styleText('red', '[Error]'), 'Exporting failed:', error);
    return 1;
  }
}

process.exitCode = await main();

/**
 * @param cliArguments - Command line interface arguments parsed by minimist.
 * @returns The exit code if the script should stop, or null to continue.
 */
async function checkCliArguments(cliArguments: CliArguments): Promise<number | null> {
  const helpMessage = [
    `Usage: ${process.argv[1]} -p <plugin name> [ -a | <fixture> [<more fixtures>] ]`,
    'Options:',
    '  --plugin,       -p: Which plugin should be used to export fixtures.',
    '                      E. g. ecue or qlcplus',
    '  --all-fixtures, -a: Use all fixtures from register',
    '  --output-dir,   -o: If set, save outputted files in this directory',
    '                      instead of printing the contents in the console',
    '  --help,         -h: Show this help message.',
  ].join('\n');

  if (cliArguments.help) {
    console.log(helpMessage);
    return 0;
  }

  if (!cliArguments.plugin) {
    console.error(styleText('red', '[Error]'), 'No plugin specified. See --help for usage.');
    return 1;
  }

  if (cliArguments.fixtures.length === 0 && !cliArguments.allFixtures) {
    console.error(styleText('red', '[Error]'), 'No fixtures specified. See --help for usage.');
    return 1;
  }

  const plugins = await importJson('../plugins/plugins.json', import.meta.url) as { exportPlugins: string[] };

  if (plugins.exportPlugins.includes(cliArguments.plugin)) {
    return null;
  }

  console.error(styleText('red', '[Error]'), `Plugin '${cliArguments.plugin}' does not exist or does not support exporting.\n\navailable plugins:`, plugins.exportPlugins.join(', '));
  return 1;
}
