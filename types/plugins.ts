export interface PluginDiffOutput {
  readonly removedFiles: readonly string[];
  readonly addedFiles: readonly string[];
  readonly changedFiles: Readonly<Record<string, string>>;
}

export interface ExportFile {
  readonly name: string;
  readonly content: string | Uint8Array;
}

export interface ExportOptions {
  readonly baseDirectory: string | URL;
  readonly date: Date;
  readonly displayedPluginVersion?: string;
}

export type ExportFixturesFunction = (
  fixtures: readonly unknown[],
  options: ExportOptions,
) => Promise<readonly ExportFile[]>;

export interface ExportPlugin {
  readonly exportFixtures: ExportFixturesFunction;
}

export interface ExportPluginModule {
  readonly exportFixtures?: ExportFixturesFunction;
  readonly export?: ExportFixturesFunction;
}

export interface PluginData {
  readonly name?: string;
  readonly importPluginVersion?: string;
  readonly exportPluginVersion?: string;
  readonly exportTests?: readonly string[];
  readonly outdated?: boolean;
  readonly newPlugin?: string;
}

export interface PluginsJson {
  readonly importPlugins: readonly string[];
  readonly exportPlugins: readonly string[];
  readonly data: Readonly<Record<string, PluginData>>;
}
