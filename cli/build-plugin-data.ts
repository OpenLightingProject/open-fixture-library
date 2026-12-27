#!/usr/bin/env node

import { readdir, writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { styleText } from 'util';
import importJson from '../lib/import-json.js';
import type { PluginData, PluginsJson } from '../types/plugins.ts';
import type { Mutable } from '../types/utility.ts';

type MutablePluginData = Mutable<PluginData>;
type MutablePlugins = Omit<Mutable<PluginsJson>, 'data'> & {
  data: Record<string, MutablePluginData>;
};

interface PreviousVersion {
  readonly name: string;
  readonly outdated: boolean;
  readonly newPlugin: string;
}

const plugins: MutablePlugins = {
  importPlugins: [],
  exportPlugins: [],
  data: {},
};

const allPreviousVersions: Record<string, PreviousVersion> = {};

const pluginDirectoryUrl = new URL('../plugins/', import.meta.url);

/**
 * @returns Whether the script succeeded.
 */
async function main(): Promise<boolean> {
  const directoryEntries = await readdir(pluginDirectoryUrl, { withFileTypes: true });
  const pluginKeys = directoryEntries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);

  for (const pluginKey of pluginKeys) {
    plugins.data[pluginKey] = {};

    if (
      !await readPluginJson(pluginKey)
      || !await readPluginImport(pluginKey)
      || !await readPluginExport(pluginKey)
      || !await readPluginExportTests(pluginKey)
    ) {
      return false;
    }
  }

  for (const [key, data] of Object.entries(allPreviousVersions)) {
    if (key in plugins.data) {
      plugins.data[key].newPlugin = data.newPlugin;
    }
    else {
      plugins.data[key] = data;
    }
  }

  // sort plugin data object by key
  plugins.data = Object.fromEntries(
    Object.entries(plugins.data).toSorted(([a], [b]) => a.localeCompare(b)),
  );

  const filePath = fileURLToPath(new URL('plugins.json', pluginDirectoryUrl));

  try {
    await writeFile(filePath, `${JSON.stringify(plugins, null, 2)}\n`, 'utf-8');
    console.log(styleText('green', '[Success]'), 'Updated plugin data file', filePath);
    return true;
  }
  catch (error) {
    console.error(styleText('red', '[Fail]'), 'Could not write plugin data file.', error);
    return false;
  }
}

process.exitCode = await main() ? 0 : 1;

/**
 * Reads information from the plugin's `plugin.json` file into `plugins` and `allPreviousVersions`.
 * @param pluginKey - The plugin key.
 * @returns Whether the file was read successfully.
 */
async function readPluginJson(pluginKey: string): Promise<boolean> {
  try {
    const pluginJson = await importJson(`${pluginKey}/plugin.json`, pluginDirectoryUrl) as {
      name: string;
      previousVersions?: Record<string, string>;
    };
    plugins.data[pluginKey].name = pluginJson.name;

    if (pluginJson.previousVersions) {
      for (const [key, name] of Object.entries(pluginJson.previousVersions)) {
        allPreviousVersions[key] = {
          name,
          outdated: true,
          newPlugin: pluginKey,
        };
      }
    }

    return true;
  }
  catch (error) {
    console.error(`Plugin ${pluginKey} does not contain a valid plugin.json file:`, error);
    return false;
  }
}

/**
 * Reads information from the plugin's `import.js` file (if it exists) into `plugins`.
 * @param pluginKey - The plugin key.
 * @returns Whether the plugin was processed successfully.
 */
async function readPluginImport(pluginKey: string): Promise<boolean> {
  try {
    const importPlugin = await import(new URL(`${pluginKey}/import.js`, pluginDirectoryUrl).href) as { version: string };
    plugins.importPlugins.push(pluginKey);
    plugins.data[pluginKey].importPluginVersion = importPlugin.version;
    return true;
  }
  catch (error) {
    if (getErrorCode(error) === 'ERR_MODULE_NOT_FOUND') {
      // ignore non-existing file
      return true;
    }

    console.error(`Import plugin ${pluginKey} could not be parsed:`, getErrorMessage(error));
    return false;
  }
}

/**
 * Reads information from the plugin's `export.js` file (if it exists) into `plugins`.
 * @param pluginKey - The plugin key.
 * @returns Whether the plugin was processed successfully.
 */
async function readPluginExport(pluginKey: string): Promise<boolean> {
  try {
    const exportPlugin = await import(new URL(`${pluginKey}/export.js`, pluginDirectoryUrl).href) as { version: string };
    plugins.exportPlugins.push(pluginKey);
    plugins.data[pluginKey].exportPluginVersion = exportPlugin.version;
    plugins.data[pluginKey].exportTests = [];
    return true;
  }
  catch (error) {
    if (getErrorCode(error) === 'ERR_MODULE_NOT_FOUND') {
      // ignore non-existing file
      return true;
    }

    console.error(`Export plugin ${pluginKey} could not be parsed:`, getErrorMessage(error));
    return false;
  }
}

/**
 * Adds the plugin's export tests (if any) to `plugins`.
 * @param pluginKey - The plugin key.
 * @returns Whether the export tests were read successfully.
 */
async function readPluginExportTests(pluginKey: string): Promise<boolean> {
  try {
    const exportTestFiles = await readdir(new URL(`${pluginKey}/exportTests/`, pluginDirectoryUrl));
    const pluginExportTests = plugins.data[pluginKey].exportTests;
    if (!pluginExportTests && exportTestFiles.length > 0) {
      throw new Error(`Plugin ${pluginKey} does not support exporting.`);
    }

    for (const test of exportTestFiles) {
      const testKey = path.basename(test, path.extname(test));
      pluginExportTests?.push(testKey);
    }
    return true;
  }
  catch (error) {
    if (getErrorCode(error) === 'ENOENT') {
      // ignore non-existing directory
      return true;
    }

    console.error(`Export tests for plugin ${pluginKey} could not be read:`, getErrorMessage(error));
    return false;
  }
}

/**
 * @param error - The thrown error.
 * @returns The error code if present.
 */
function getErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    return error.code;
  }
  return undefined;
}

/**
 * @param error - The thrown error.
 * @returns The error message.
 */
function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
