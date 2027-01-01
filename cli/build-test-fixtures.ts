#!/usr/bin/env node

/**
 * @fileoverview This script generates a set of test fixtures that cover all defined fixture features (while
 * keeping the set as small as possible) and updates tests/test-fixtures.json and tests/test-fixtures.md.
 */

import { readdir, writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { styleText } from 'util';
import importJson from '../lib/import-json.js';
import type Fixture from '../lib/model/Fixture.js';
import { fixtureFromRepository } from '../lib/model.js';
import type { JsonObject } from '../types/json.ts';

interface FixtureFeature {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly hasFeature: (fixture: Fixture) => boolean | Promise<boolean>;
}

interface FixtureFeatureResult {
  readonly man: string;
  readonly key: string;
  readonly name: string;
  readonly features: string[];
}

const fixtureFeaturesDirectoryUrl = new URL('../lib/fixture-features/', import.meta.url);
const jsonPath = fileURLToPath(new URL('../tests/test-fixtures.json', import.meta.url));
const markdownPath = fileURLToPath(new URL('../tests/test-fixtures.md', import.meta.url));

/**
 * @returns Whether the script succeeded.
 */
async function main(): Promise<boolean> {
  try {
    const register = await importJson('../fixtures/register.json', import.meta.url) as {
      readonly filesystem: Readonly<Record<string, JsonObject>>;
    };

    const allFixtureFeatures = await getFixtureFeatures();
    const featuresUsed: Record<string, number> = Object.fromEntries(
      allFixtureFeatures.map((feature) => [feature.id, 0]),
    );

    let fixtureFeatureResults: FixtureFeatureResult[] = [];

    for (const manufacturerFixture of Object.keys(register.filesystem)) {
      const [manufacturerKey, fixtureKey] = manufacturerFixture.split('/', 2);

      // pre-process data
      const fixture = await fixtureFromRepository(manufacturerKey, fixtureKey);
      const fixtureResult: FixtureFeatureResult = {
        man: manufacturerKey,
        key: fixtureKey,
        name: fixture.name,
        features: [],
      };

      // check all features
      await addMatchingFeatures(fixture, fixtureResult, allFixtureFeatures, featuresUsed);

      fixtureFeatureResults.push(fixtureResult);
    }

    // first fixtures are more likely to be filtered out, so we start with the ones with the fewest features
    fixtureFeatureResults.sort((a, b) => (
      a.features.length === b.features.length
        ? `${a.man}/${a.key}`.localeCompare(`${b.man}/${b.key}`, 'en')
        : a.features.length - b.features.length
    ));

    // filter out
    fixtureFeatureResults = fixtureFeatureResults.filter((fixture) => {
      for (const feature of fixture.features) {
        // this is the only remaining fixture with that feature -> keep it
        if (featuresUsed[feature] === 1) {
          return true;
        }
      }
      // has no new features -> filter out
      for (const feature of fixture.features) {
        featuresUsed[feature]--;
      }
      return false;
    });

    // original alphabetic ordering
    fixtureFeatureResults.sort((a, b) => {
      return `${a.man}/${a.key}`.localeCompare(`${b.man}/${b.key}`, 'en');
    });

    console.log(styleText('yellow', 'Generated list of test fixtures:'));
    for (const fixture of fixtureFeatureResults) {
      console.log(` - ${fixture.man}/${fixture.key}`);
    }

    try {
      await writeFile(jsonPath, `${JSON.stringify(fixtureFeatureResults, null, 2)}\n`, 'utf-8');
      console.log(styleText('green', '[Success]'), `Updated ${jsonPath}`);

      await writeFile(markdownPath, await getMarkdownCode(fixtureFeatureResults, allFixtureFeatures), 'utf-8');
      console.log(styleText('green', '[Success]'), `Updated ${markdownPath}`);
    }
    catch (error) {
      console.error(styleText('red', '[Fail]'), 'Could not write test fixtures file:', error);
      return false;
    }

    return true;
  }
  catch (error) {
    console.error(styleText('red', '[Error]'), error instanceof Error ? error.message : String(error));
    return false;
  }
}

process.exitCode = await main() ? 0 : 1;

/**
 * Adds the IDs of all fixture features that the given fixture supports to the result.
 * @param fixture - The fixture to check.
 * @param fixtureResult - The result object to add matching feature IDs to.
 * @param allFixtureFeatures - All defined fixture features.
 * @param featuresUsed - Feature usage counts by feature ID.
 */
async function addMatchingFeatures(
  fixture: Fixture,
  fixtureResult: FixtureFeatureResult,
  allFixtureFeatures: readonly FixtureFeature[],
  featuresUsed: Record<string, number>,
): Promise<void> {
  for (const fixtureFeature of allFixtureFeatures) {
    if (!await fixtureFeature.hasFeature(fixture)) {
      continue;
    }

    fixtureResult.features.push(fixtureFeature.id);
    featuresUsed[fixtureFeature.id]++;
  }
}

/**
 * @returns A Promise that resolves to an array of all defined fixture features.
 */
async function getFixtureFeatures(): Promise<FixtureFeature[]> {
  const fixtureFeatures: FixtureFeature[] = [];

  const fixtureFeatureFileNames = await readdir(fixtureFeaturesDirectoryUrl);
  for (const fileName of fixtureFeatureFileNames) {
    if (path.extname(fileName) !== '.js') {
      continue;
    }

    // module exports array of fix features
    const fixtureFeatureFileUrl = new URL(fileName, fixtureFeaturesDirectoryUrl);
    const { default: fixtureFeatureFile } = await import(fixtureFeatureFileUrl.href) as {
      readonly default: readonly (Omit<FixtureFeature, 'id'> & { readonly id?: string })[];
    };

    for (const [index, fixtureFeature] of fixtureFeatureFile.entries()) {
      // default id
      let defaultId = path.basename(fileName, '.js');
      if (fixtureFeatureFile.length > 1) {
        defaultId += `-${index}`;
      }

      const feature: FixtureFeature = {
        ...fixtureFeature,
        id: fixtureFeature.id ?? defaultId,
      };

      // check uniqueness of id
      const isDuplicateFeatureId = fixtureFeatures.some((existingFeature) => existingFeature.id === feature.id);
      if (isDuplicateFeatureId) {
        throw new Error(`Fixture feature id '${feature.id}' is used multiple times.`);
      }

      fixtureFeatures.push(feature);
    }
  }

  return fixtureFeatures;
}

/**
 * Generates a markdown table presenting the test fixtures and all fix features.
 * @param fixtures - The fixture feature results.
 * @param fixtureFeatures - All fixture features.
 * @returns A Promise that resolves to the markdown code to be used in a markdown file.
 */
async function getMarkdownCode(
  fixtures: readonly FixtureFeatureResult[],
  fixtureFeatures: readonly FixtureFeature[],
): Promise<string> {
  const manufacturers = await importJson('../fixtures/manufacturers.json', import.meta.url) as Readonly<Record<string, { readonly name: string }>>;

  const mdLines = [
    '# Test fixtures',
    '',
    'See the [fixture feature documentation](../docs/fixture-features.md). This file is automatically',
    'generated by [`cli/build-test-fixtures.ts`](../cli/build-test-fixtures.ts).',
    '',
    ...fixtures.map(
      (fixture, index) => `${index + 1}. [*${manufacturers[fixture.man].name}* ${fixture.name}](../fixtures/${fixture.man}/${fixture.key}.json)`,
    ),
    '',
  ];

  // table head
  const tableHead = ['*Fixture number*', ...fixtures.map((fixture, index) => index + 1)].join(' | ');

  mdLines.push(
    tableHead,
    '|-'.repeat(fixtures.length + 1),
  );

  // table body
  const footnotes = [];
  for (const [index, fixtureFeature] of fixtureFeatures.entries()) {
    let line = `**${fixtureFeature.name}**`;

    if (fixtureFeature.description) {
      footnotes.push(fixtureFeature.description);
      const n = footnotes.length;
      line += ` [<sup>[${n}]</sup>](#user-content-footnote-${n})`;
    }

    for (const fixture of fixtures) {
      line += fixture.features.includes(fixtureFeature.id) ? ' | ✅' : ' | ❌';
    }

    mdLines.push(line);

    // repeat table head
    if ((index + 1) % 15 === 0) {
      mdLines.push(tableHead);
    }
  }

  // footnotes
  mdLines.push('', '## Footnotes', '');
  for (const [index, footnote] of footnotes.entries()) {
    mdLines.push(`**<a id="user-content-footnote-${index + 1}">[${index + 1}]</a>**: ${footnote}  `);
  }
  mdLines.push('');

  return mdLines.join('\n');
}
