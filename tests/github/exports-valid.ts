#!/usr/bin/env node

import { fileURLToPath } from 'url';
import importJson from '../../lib/import-json.js';
import { fixtureFromRepository } from '../../lib/model.js';
import * as pullRequest from './pull-request.js';
import type { ChangedComponents } from './pull-request.js';

interface PluginsData {
  exportPlugins: string[];
  data: Record<string, { exportTests: string[] }>;
}

interface Task {
  manufacturerKey: string;
  fixtureKey: string;
  pluginKey: string;
  testKey: string;
}

interface ExportFile {
  name: string;
  content: string;
}

interface ExportPlugin {
  exportFixtures: (fixtures: unknown[], options: { baseDirectory: string; date: Date }) => Promise<ExportFile[]>;
}

let plugins: PluginsData;
let exportTests: [string, string][];
let testFixtureKeys: [string, string][];

let isTestErrored = false;

/**
 * @returns {Promise<number>} The process exit code.
 */
async function main() {
  try {
    await pullRequest.checkEnv();
    await pullRequest.init();
    const changedComponents = await pullRequest.fetchChangedComponents();

    plugins = await importJson('../../plugins/plugins.json', import.meta.url) as PluginsData;

    exportTests = [];
    for (const exportPluginKey of plugins.exportPlugins) {
      const plugin = plugins.data[exportPluginKey];

      exportTests.push(...plugin.exportTests.map(
        (testKey): [string, string] => [exportPluginKey, testKey],
      ));
    }

    const testFixtures = await importJson('../test-fixtures.json', import.meta.url) as { man: string; key: string }[];
    testFixtureKeys = testFixtures.map((fixture): [string, string] => [fixture.man, fixture.key]);

    const tasks = [
      ...getTasksForModel(changedComponents),
      ...getTasksForPlugins(changedComponents),
      ...getTasksForExportTests(changedComponents),
      ...getTasksForFixtures(changedComponents),
    ]
      .filter((task, index, array) => {
        const firstEqualTask = array.find((otherTask) =>
          task.manufacturerKey === otherTask.manufacturerKey
          && task.fixtureKey === otherTask.fixtureKey
          && task.pluginKey === otherTask.pluginKey
          && task.testKey === otherTask.testKey,
        );

        // remove duplicates
        return task === firstEqualTask;
      })
      .toSorted((a, b) => {
        const manufacturerCompare = a.manufacturerKey.localeCompare(b.manufacturerKey);
        if (manufacturerCompare !== 0) {
          return manufacturerCompare;
        }

        const fixtureCompare = a.fixtureKey.localeCompare(b.fixtureKey);
        if (fixtureCompare !== 0) {
          return fixtureCompare;
        }

        const pluginCompare = a.pluginKey.localeCompare(b.pluginKey);
        return pluginCompare === 0 ? a.testKey.localeCompare(b.testKey) : pluginCompare;
      });

    if (tasks.length === 0) {
      await pullRequest.updateComment({
        fileUrl: new URL(import.meta.url),
        name: 'Export files validity',
        lines: [],
      });
      return 0;
    }

    const lines = [
      'Test the exported files of selected fixtures against the plugins\' export tests.',
      'You can run a plugin\'s export tests by executing:',
      '`$ node cli/run-export-test.js -p <plugin name> <fixtures>`',
      '',
    ];

    const tooLongMessage = '⚠️ The output of the script is too long to fit in this comment, please run it yourself locally!';

    for (const task of tasks) {
      const taskResultLines = await getTaskPromise(task);

      if (pullRequest.appendOrTruncate(lines, taskResultLines, tooLongMessage)) {
        break;
      }
    }

    await pullRequest.updateComment({
      fileUrl: new URL(import.meta.url),
      name: 'Export files validity',
      lines,
    });

    if (isTestErrored) {
      throw new Error('Unable to export some fixtures.');
    }
    return 0;
  }
  catch (error) {
    console.error(error);
    return 1;
  }
}

process.exitCode = await main();

/**
 * @param tests - An array of export tests.
 * @param manufacturerKey - The manufacturer key of the fixture that should be tested.
 * @param fixtureKey - The key of the fixture that should be tested.
 * @returns An array of export valid tasks.
 */
function mapExportTestsToTasks(tests: [string, string][], manufacturerKey: string, fixtureKey: string): Task[] {
  return tests.map(([pluginKey, testKey]) => ({
    manufacturerKey,
    fixtureKey,
    pluginKey,
    testKey,
  }));
}

/**
 * @param changedComponents - What components have been changed in this PR.
 * @returns What export valid tasks have to be done due to changes in the model. May be empty.
 */
function getTasksForModel(changedComponents: ChangedComponents): Task[] {
  const tasks = [];

  if (
    changedComponents.added.model
    || changedComponents.modified.model
    || changedComponents.removed.model
  ) {
    for (const [manufacturerKey, fixtureKey] of testFixtureKeys) {
      tasks.push(...mapExportTestsToTasks(exportTests, manufacturerKey, fixtureKey));
    }
  }

  return tasks;
}

/**
 * @param changedComponents - What components have been changed in this PR.
 * @returns What export valid tasks have to be done due to changes in plugins. May be empty.
 */
function getTasksForPlugins(changedComponents: ChangedComponents): Task[] {
  const tasks = [];

  const changedPlugins = [...changedComponents.added.exports, ...changedComponents.modified.exports];

  for (const changedPlugin of changedPlugins) {
    const pluginExportTests = plugins.data[changedPlugin].exportTests;

    for (const [manufacturerKey, fixtureKey] of testFixtureKeys) {
      tasks.push(...pluginExportTests.map((testKey) => ({
        manufacturerKey,
        fixtureKey,
        pluginKey: changedPlugin,
        testKey,
      })));
    }
  }

  return tasks;
}

/**
 * @param changedComponents - What components have been changed in this PR.
 * @returns What export valid tasks have to be done due to changes in export tests. May be empty.
 */
function getTasksForExportTests(changedComponents: ChangedComponents): Task[] {
  const tasks = [];

  const changedExportTests = [...changedComponents.added.exportTests, ...changedComponents.modified.exportTests];

  for (const [manufacturerKey, fixtureKey] of testFixtureKeys) {
    tasks.push(...mapExportTestsToTasks(changedExportTests, manufacturerKey, fixtureKey));
  }

  return tasks;
}

/**
 * @param changedComponents - What components have been changed in this PR.
 * @returns What export valid tasks have to be done due to changes in fixtures. May be empty.
 */
function getTasksForFixtures(changedComponents: ChangedComponents): Task[] {
  const tasks = [];

  const fixtures = [...changedComponents.added.fixtures, ...changedComponents.modified.fixtures];

  for (const [manufacturerKey, fixtureKey] of fixtures) {
    tasks.push(...mapExportTestsToTasks(exportTests, manufacturerKey, fixtureKey));
  }

  return tasks;
}

/**
 * @param task - The export valid task to fulfill.
 * @returns A promise resolving with an array of message lines.
 */
async function getTaskPromise(task: Task): Promise<string[]> {
  const plugin = await import(`../../plugins/${task.pluginKey}/export.js`) as ExportPlugin;
  const { default: test } = await import(`../../plugins/${task.pluginKey}/exportTests/${task.testKey}.js`) as {
    default: (file: ExportFile, files: ExportFile[]) => void | Promise<void>;
  };

  let emoji = '✔️';
  const detailListItems: string[] = [];

  try {
    const files = await plugin.exportFixtures(
      [await fixtureFromRepository(task.manufacturerKey, task.fixtureKey)],
      {
        baseDirectory: fileURLToPath(new URL('../../', import.meta.url)),
        date: new Date(),
      },
    );

    const resultListItems = await Promise.all(files.map(async (file) => {
      try {
        await test(file, files);
        return `✔️ ${file.name}`;
      }
      catch (error) {
        emoji = '❌';
        const errors = [error].flat().join('<br />\n');
        return `<details><summary>❌ ${file.name}</summary>${errors}</details>`;
      }
    }));
    detailListItems.push(...resultListItems);
  }
  catch (error) {
    emoji = '❗';
    detailListItems.push(`Unable to export fixture with ${task.pluginKey} plugin: ${error instanceof Error ? error.message : String(error)}`);
    isTestErrored = true;
  }

  return [
    '<details>',
    `  <summary>${emoji} <strong>${task.manufacturerKey} / ${task.fixtureKey}:</strong> ${task.pluginKey} / ${task.testKey}</summary>`,
    '  <ul>',
    ...detailListItems.map((listItem) => `    <li>${listItem}</li>`),
    '  </ul>',
    '</details>',
  ];
}
