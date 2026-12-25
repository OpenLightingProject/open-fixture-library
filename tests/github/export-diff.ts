#!/usr/bin/env node

import '../../lib/load-env-file.js';
import diffPluginOutputs from '../../lib/diff-plugin-outputs.ts';
import importJson from '../../lib/import-json.js';
import type { TestFixtureJson } from '../../types/fixtures.ts';
import type { ChangedComponents } from '../../types/github.ts';
import type { PluginDiffOutput, PluginsJson } from '../../types/plugins.ts';
import * as pullRequest from './pull-request.js';

interface Task {
  readonly manufacturerFixture: string;
  readonly currentPluginKey: string;
  readonly comparePluginKey: string;
}

interface ChangeFlags {
  readonly hasRemoved: boolean;
  readonly hasAdded: boolean;
  readonly hasChanged: boolean;
  readonly nothingChanged: boolean;
}

/**
 * @returns {Promise<number>} The process exit code.
 */
async function main() {
  // generate diff tasks describing the diffed plugins, fixtures and the reason for diffing (which component has changed)
  try {
    await pullRequest.checkEnv();
    await pullRequest.init();
    const changedComponents = await pullRequest.fetchChangedComponents();

    const tasks = await getDiffTasks(changedComponents);

    if (tasks.length === 0) {
      await pullRequest.updateComment({
        fileUrl: new URL(import.meta.url),
        name: 'Plugin export diff',
        lines: [],
      });
      return 0;
    }

    const lines = [
      'You can view your uncommitted changes in plugin exports manually by executing:',
      '`$ node cli/diff-plugin-outputs.ts -p <plugin-key> [-c <compare-plugin-key>] <fixtures>`',
      '',
    ];

    const tooLongMessage = '⚠️ The output of the script is too long to fit in this comment, please run it yourself locally!';

    for (const task of tasks) {
      const taskResultLines = await performTask(task);

      if (pullRequest.appendOrTruncate(lines, taskResultLines, tooLongMessage)) {
        break;
      }
    }

    await pullRequest.updateComment({
      fileUrl: new URL(import.meta.url),
      name: 'Plugin export diff',
      lines,
    });

    return 0;
  }
  catch (error) {
    console.error(error);
    return 1;
  }
}

process.exitCode = await main();

/**
 * @param changedComponents - The PR's changed OFL components.
 * @returns A Promise that resolves to an array of diff tasks to perform.
 */
async function getDiffTasks(changedComponents: ChangedComponents): Promise<Task[]> {
  const testFixtures = await importJson('../test-fixtures.json', import.meta.url) as readonly TestFixtureJson[];
  const testFixtureKeys = testFixtures.map((fixture) => `${fixture.man}/${fixture.key}`);

  const plugins = await importJson('../../plugins/plugins.json', import.meta.url) as PluginsJson;
  const usablePlugins = plugins.exportPlugins.filter(
    // don't diff new plugins and the ofl plugin (which essentially exports the source files)
    (pluginKey) => !changedComponents.added.exports.includes(pluginKey) && pluginKey !== 'ofl',
  );
  const addedFixtures = new Set(changedComponents.added.fixtures.map(([manufacturer, key]) => `${manufacturer}/${key}`));
  const usableTestFixtures = testFixtureKeys.filter((testFixture) => !addedFixtures.has(testFixture));

  return [...getTasksForModel(), ...(await getTasksForPlugins()), ...getTasksForFixtures()]
    .filter((task, index, array) => {
      const firstEqualTask = array.find((otherTask) =>
        task.manufacturerFixture === otherTask.manufacturerFixture
        && task.currentPluginKey === otherTask.currentPluginKey
        && task.comparePluginKey === otherTask.comparePluginKey,
      );

      // remove duplicates
      return task === firstEqualTask;
    })
    .toSorted((a, b) => {
      const manufacturerFixtureCompare = a.manufacturerFixture.localeCompare(b.manufacturerFixture);
      if (manufacturerFixtureCompare !== 0) {
        return manufacturerFixtureCompare;
      }

      const currentPluginCompare = a.currentPluginKey.localeCompare(b.currentPluginKey);
      return currentPluginCompare === 0 ? a.comparePluginKey.localeCompare(b.comparePluginKey) : currentPluginCompare;
    });

  /**
   * @returns What export diff tasks have to be done due to changes in the model. May be empty.
   */
  function getTasksForModel(): Task[] {
    const tasks = [];

    if (
      changedComponents.added.model
      || changedComponents.modified.model
      || changedComponents.removed.model
    ) {
      for (const manufacturerFixture of usableTestFixtures) {
        tasks.push(...usablePlugins.map((pluginKey) => ({
          manufacturerFixture,
          currentPluginKey: pluginKey,
          comparePluginKey: pluginKey,
        })));
      }
    }

    return tasks;
  }

  /**
   * @returns A Promise that resolves to what export diff tasks have to be done due to changes in plugins. May be empty.
   */
  async function getTasksForPlugins(): Promise<Task[]> {
    const tasks = [];

    const changedPlugins = changedComponents.modified.exports;
    for (const changedPlugin of changedPlugins) {
      tasks.push(...usableTestFixtures.map((manufacturerFixture) => ({
        manufacturerFixture,
        currentPluginKey: changedPlugin,
        comparePluginKey: changedPlugin,
      })));
    }

    const addedPlugins = changedComponents.added.exports;
    const removedPlugins = changedComponents.removed.exports;
    for (const addedPlugin of addedPlugins) {
      const pluginData = await importJson(`../../plugins/${addedPlugin}/plugin.json`, import.meta.url) as {
        readonly previousVersions?: Readonly<Record<string, string>>;
      };

      if (!pluginData.previousVersions) {
        continue;
      }

      const previousVersions = Object.keys(pluginData.previousVersions);
      const lastVersion = previousVersions.at(-1);
      if (lastVersion === undefined) {
        continue;
      }

      if (removedPlugins.includes(lastVersion) || (plugins.exportPlugins.includes(lastVersion) && !addedPlugins.includes(lastVersion))) {
        tasks.push(...usableTestFixtures.map((manufacturerFixture) => ({
          manufacturerFixture,
          currentPluginKey: addedPlugin,
          comparePluginKey: lastVersion,
        })));
      }
    }

    return tasks;
  }

  /**
   * @returns What export diff tasks have to be done due to changes in fixtures. May be empty.
   */
  function getTasksForFixtures(): Task[] {
    const tasks = [];

    for (const [manufacturerKey, fixtureKey] of changedComponents.modified.fixtures) {
      tasks.push(...usablePlugins.map((pluginKey) => ({
        manufacturerFixture: `${manufacturerKey}/${fixtureKey}`,
        currentPluginKey: pluginKey,
        comparePluginKey: pluginKey,
      })));
    }

    return tasks;
  }
}

/**
 * @param task - The export diff task to fulfill.
 * @returns An array of message lines.
 */
async function performTask(task: Readonly<Task>): Promise<string[]> {
  const output = await diffPluginOutputs(task.currentPluginKey, task.comparePluginKey, process.env.GITHUB_PR_BASE_REF ?? '', [task.manufacturerFixture]);
  const changeFlags = getChangeFlags(output);
  const emoji = getEmoji(changeFlags);

  const pluginDisplayName = task.currentPluginKey === task.comparePluginKey ? task.currentPluginKey : `${task.comparePluginKey}->${task.currentPluginKey}`;

  const lines = [
    '<details>',
    `<summary>${emoji} <strong>${task.manufacturerFixture}:</strong> ${pluginDisplayName}</summary>`,
  ];

  if (changeFlags.nothingChanged) {
    lines.push('Outputted files not changed.');
  }
  else {
    lines.push('<blockquote>');

    if (changeFlags.hasRemoved) {
      lines.push(
        '<strong>Removed files</strong>',
        '<ul>',
        ...output.removedFiles.map((file) => `<li>${file}</li>`),
        '</ul>',
      );
    }

    if (changeFlags.hasAdded) {
      lines.push(
        '<strong>Added files</strong>',
        '<ul>',
        ...output.addedFiles.map((file) => `<li>${file}</li>`),
        '</ul>',
      );
    }

    for (const [file, value] of Object.entries(output.changedFiles)) {
      lines.push(
        '<details>',
        `<summary><strong>Changed outputted file <code>${file}</code></strong></summary>`,
        '',
        '```diff',
        value,
        '```',
        '</details>',
      );
    }

    lines.push('</blockquote>');
  }

  lines.push('</details>');

  return lines;
}

/**
 * @param diffOutput - Output object from {@link diffPluginOutputs}.
 * @returns Object with change flags.
 */
function getChangeFlags(diffOutput: Readonly<PluginDiffOutput>): ChangeFlags {
  const hasRemoved = diffOutput.removedFiles.length > 0;
  const hasAdded = diffOutput.addedFiles.length > 0;
  const hasChanged = Object.keys(diffOutput.changedFiles).length > 0;

  return {
    hasRemoved,
    hasAdded,
    hasChanged,
    nothingChanged: !hasRemoved && !hasAdded && !hasChanged,
  };
}

/**
 * @param changeFlags - Object with flags that tell what changed.
 * @returns String containing a GitHub emoji depicting the changes.
 */
function getEmoji(changeFlags: Readonly<ChangeFlags>): string {
  if (changeFlags.nothingChanged) {
    return '💤';
  }

  if (changeFlags.hasChanged || (changeFlags.hasAdded && changeFlags.hasRemoved)) {
    return '🆚';
  }

  return changeFlags.hasAdded ? '🆕' : '❌';
}
