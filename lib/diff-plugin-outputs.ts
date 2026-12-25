import childProcess from 'child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify, styleText } from 'util';
import directoryCompare from 'dir-compare';
import type { Difference } from 'dir-compare';
import disparity from 'disparity';
import JSZip from 'jszip';

export interface PluginDiffOutput {
  removedFiles: string[];
  addedFiles: string[];
  changedFiles: Record<string, string>;
}

interface ExportFile {
  name: string;
  content: string | Uint8Array;
}

type ExportPluginFunction = (
  fixtures: unknown[],
  options: {
    baseDirectory: URL;
    date: Date;
    displayedPluginVersion: string;
  },
) => Promise<ExportFile[]>;

interface ExportPluginModule {
  exportFixtures?: ExportPluginFunction;
  export?: ExportPluginFunction;
}

/**
 * Exports the given fixtures with the current version of the given currentPlugin and diffs the results
 * against the files exported with the comparePlugin at the state of the given Git reference.
 * @param currentPluginKey - The key of a currently present plugin.
 * @param comparePluginKey - The key of a plugin that needs to be present in the given Git reference.
 * @param ref - The Git reference to compare with, for example `master`, `HEAD~1` or a commit reference.
 * @param fixtures - Paths to the compared fixtures, relative to the current working directory.
 * @returns Information what output files were removed, added or changed plus the diffs for changed files.
 */
export default async function diffPluginOutputs(
  currentPluginKey: string,
  comparePluginKey: string,
  ref: string,
  fixtures: string[],
): Promise<PluginDiffOutput> {
  const date = new Date();

  // get manufacturer and fixture data later used by export plugins
  const fixtureKeys = fixtures.map((relativePath): [string, string] => {
    const absolutePath = path.join(process.cwd(), relativePath);
    return [
      path.basename(path.dirname(absolutePath)), // man key
      path.basename(absolutePath, path.extname(absolutePath)), // fix key
    ];
  });

  console.log('## Diffing plugin output');
  console.log('# current plugin:', currentPluginKey);
  console.log('# compare plugin:', comparePluginKey);
  console.log('# ref:', ref);
  console.log('# fixtures:', fixtureKeys.map(([manufacturer, fixture]) => `${manufacturer}/${fixture}`).join(', '));
  console.log();

  const temporaryDirectoryUrl = new URL('../tmp/', import.meta.url);
  if (process.cwd().startsWith(fileURLToPath(temporaryDirectoryUrl))) {
    throw new Error('This script can\'t be run from inside the tmp directory.');
  }

  const currentOutUrl = new URL('current_output/', temporaryDirectoryUrl);
  const compareOutUrl = new URL('compare_output/', temporaryDirectoryUrl);

  // delete old temp folder (if it exists) and recreate it
  await rm(temporaryDirectoryUrl, {
    recursive: true,
    force: true,
  });
  await mkdir(temporaryDirectoryUrl, { recursive: true });

  // export with current plugin script
  try {
    await exportFixtures(currentOutUrl, currentPluginKey, new URL('../', import.meta.url));
  }
  catch (error) {
    throw new Error(`Exporting with current plugin script failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }

  // get compare script and fixture files as archive
  const compareArchiveUrl = new URL('compare.zip', temporaryDirectoryUrl);
  const unzipDirectoryUrl = new URL('compareFiles/', temporaryDirectoryUrl);

  try {
    await promisify(childProcess.exec)(`git archive ${ref} -o ${fileURLToPath(compareArchiveUrl)}`, {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      encoding: 'utf-8',
    });
  }
  catch (error) {
    throw new Error(`Failed to download compare plugin script: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }

  // unzip compare archive
  await mkdir(unzipDirectoryUrl, { recursive: true });
  const compareArchiveData = await readFile(compareArchiveUrl);
  const zip = await JSZip.loadAsync(compareArchiveData);

  await Promise.all(Object.values(zip.files).map(async (file) => {
    if (file.dir) {
      return;
    }

    const filePath = fileURLToPath(new URL(file.name, unzipDirectoryUrl));
    await mkdir(path.dirname(filePath), { recursive: true });
    const fileBuffer = await file.async('nodebuffer');
    await writeFile(filePath, fileBuffer);
  }));

  // copy color-name-list to compare folder, see https://github.com/OpenLightingProject/open-fixture-library/issues/4415
  const colorNameListUrl = new URL('node_modules/color-name-list', unzipDirectoryUrl);
  await mkdir(fileURLToPath(colorNameListUrl), { recursive: true });
  await cp(
    fileURLToPath(new URL('../node_modules/color-name-list', import.meta.url)),
    fileURLToPath(colorNameListUrl),
    { recursive: true },
  );

  // delete compare archive
  await rm(compareArchiveUrl, {
    recursive: true,
    force: true,
  });

  // export with compare plugin script
  try {
    await exportFixtures(compareOutUrl, comparePluginKey, unzipDirectoryUrl);
  }
  catch (error) {
    throw new Error(`Exporting with compare plugin script failed: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }

  // find the differences
  const outputData = await findDifferences(fileURLToPath(currentOutUrl), fileURLToPath(compareOutUrl));

  console.log('Done.');
  return outputData;

  /**
   * @param outputUrl - The path where to output the exported fixtures.
   * @param pluginKey - The plugin key.
   * @param baseDirectory - The OFL root directory.
   * @returns A Promise that resolves when all exported fixtures are saved to the filesystem.
   */
  async function exportFixtures(outputUrl: URL, pluginKey: string, baseDirectory: URL): Promise<void> {
    const plugin = await import(new URL(`plugins/${pluginKey}/export.js`, baseDirectory).href) as ExportPluginModule;
    const { fixtureFromRepository } = await import(new URL('lib/model.js', baseDirectory).href) as {
      fixtureFromRepository: (manufacturerKey: string, fixtureKey: string) => Promise<unknown>;
    };

    // support export plugins before https://github.com/OpenLightingProject/open-fixture-library/pull/1623/commits/391e6045c6f0fcc0009bec924801b91790d3472c
    const exportFunction = plugin.exportFixtures ?? plugin.export;
    if (!exportFunction) {
      throw new Error(`Plugin ${pluginKey} does not support exporting.`);
    }

    const outFiles = await exportFunction(
      await Promise.all(fixtureKeys.map(
        ([manufacturer, fixture]) => fixtureFromRepository(manufacturer, fixture),
      )),
      {
        baseDirectory,
        date,
        displayedPluginVersion: 'dummy version by diff-plugin-outputs',
      },
    );

    await Promise.all(outFiles.map(async (outFile) => {
      const outFilePath = fileURLToPath(new URL(outFile.name, outputUrl));
      await mkdir(path.dirname(outFilePath), { recursive: true });
      await writeFile(outFilePath, outFile.content);
    }));
  }
}

/**
 * @param currentOut - The output directory of the current version.
 * @param compareOut - The output directory of the compare version.
 * @returns The plugin diff output object.
 */
async function findDifferences(currentOut: string, compareOut: string): Promise<PluginDiffOutput> {
  const diffResult = await directoryCompare.compare(compareOut, currentOut, {
    compareContent: true,
  });

  const outputData: PluginDiffOutput = {
    removedFiles: [],
    addedFiles: [],
    changedFiles: {},
  };

  for (const difference of diffResult.diffSet ?? []) {
    await addDifference(outputData, difference);
  }

  return outputData;
}

/**
 * Records a single file/directory difference in the output data.
 * @param outputData - The diff output data to add the difference to.
 * @param difference - A single entry from the directory comparison's diff set.
 */
async function addDifference(outputData: PluginDiffOutput, difference: Difference): Promise<void> {
  switch (difference.state) {
    case 'left': {
      const name = getRelativePath(difference.relativePath, difference.name1, difference.type1);

      console.log(styleText('red', `File or directory ${name} was removed.`));

      outputData.removedFiles.push(name);
      return;
    }
    case 'right': {
      const name = getRelativePath(difference.relativePath, difference.name2, difference.type2);

      console.log(styleText('green', `File or directory ${name} was added.`));

      outputData.addedFiles.push(name);
      return;
    }
    case 'distinct': {
      const name = getRelativePath(difference.relativePath, difference.name2, difference.type2);
      const file1 = await readFile(path.join(difference.path1 ?? '', difference.name1 ?? ''), 'utf-8');
      const file2 = await readFile(path.join(difference.path2 ?? '', difference.name2 ?? ''), 'utf-8');

      console.log(styleText('yellow', `Diff for ${name}`));
      console.log(disparity.unified(file1, file2, {}));

      outputData.changedFiles[name] = disparity.unifiedNoColor(file1, file2, {});
    }
  }
}

/**
 * @param relativePath - The relative path to the directory containing the item. relativePath in diffSet.
 * @param name - The item's name. name1/name2 in diffSet.
 * @param type - Specifies if the item is a file or a directory. type1/type2 in diffSet.
 * @returns The relative path to the item itself. Ends with an '/' if the item is a directory.
 */
function getRelativePath(relativePath: string, name: string | undefined, type: string | undefined): string {
  const pathParts = ['.', relativePath, name ?? '']; // the '.' removes a '/' in the beginning of the relative path
  if (type === 'directory') {
    pathParts.push('/');
  }
  return path.join(...pathParts);
}
