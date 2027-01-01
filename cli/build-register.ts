#!/usr/bin/env node

import { readdir, writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { styleText } from 'util';
import importJson from '../lib/import-json.js';
import { Register } from '../lib/register.js';
import type { JsonObject } from '../types/json.ts';

const fixturesPath = fileURLToPath(new URL('../fixtures/', import.meta.url));

/**
 * @returns Whether the script succeeded.
 */
async function main(): Promise<boolean> {
  let register: Register;

  try {
    const manufacturers = await importJson('../fixtures/manufacturers.json', import.meta.url) as Readonly<Record<string, JsonObject>>;
    register = new Register(manufacturers, null);

    await addFixturesToRegister(register, manufacturers);
  }
  catch (readError) {
    console.error('Read error:', readError);
    return false;
  }

  const registerFilename = path.join(fixturesPath, (process.argv.length === 3 ? process.argv[2] : 'register.json'));
  const fileContents = `${JSON.stringify(register.getAsSortedObject(), null, 2)}\n`;

  try {
    await writeFile(registerFilename, fileContents, 'utf-8');
    console.log(styleText('green', '[Success]'), 'Updated register file', registerFilename);
    return true;
  }
  catch (error) {
    console.error(styleText('red', '[Fail]'), 'Could not write register file.', error);
    return false;
  }
}

process.exitCode = await main() ? 0 : 1;

/**
 * Loop through all manufacturer directories and fixture files and add them to the register.
 * @param register - The register to add the fixtures to.
 * @param manufacturers - The manufacturer data by manufacturer key.
 */
async function addFixturesToRegister(
  register: Register,
  manufacturers: Readonly<Record<string, JsonObject>>,
): Promise<void> {
  const directoryEntries = await readdir(fixturesPath, { withFileTypes: true });
  const manufacturerKeys = directoryEntries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);

  for (const manufacturerKey of manufacturerKeys) {
    register.addManufacturer(manufacturerKey, manufacturers[manufacturerKey]);

    const manufacturerDirectory = path.join(fixturesPath, manufacturerKey);
    const manufacturerDirectoryFiles = await readdir(manufacturerDirectory);
    const fixtureFiles = manufacturerDirectoryFiles.filter((filename) => path.extname(filename) === '.json');
    for (const filename of fixtureFiles) {
      const fixtureKey = path.basename(filename, '.json');
      const fixtureData = await importJson(`${manufacturerKey}/${filename}`, fixturesPath) as JsonObject & {
        readonly $schema: string;
        readonly redirectTo?: string;
      };

      if (fixtureData.$schema.endsWith('/fixture-redirect.json')) {
        if (fixtureData.redirectTo === undefined) {
          throw new Error(`Fixture ${manufacturerKey}/${filename} is missing 'redirectTo'.`);
        }

        const redirectToData = await importJson(`${fixtureData.redirectTo}.json`, fixturesPath) as JsonObject & {
          readonly categories: readonly string[];
        };

        register.addFixtureRedirect(manufacturerKey, fixtureKey, fixtureData, redirectToData);
      }
      else {
        register.addFixture(manufacturerKey, fixtureKey, fixtureData);
      }
    }
  }
}
