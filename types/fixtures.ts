import type { JsonObject } from './json.ts';

export interface FixtureCreateResult {
  readonly manufacturers: Readonly<Record<string, JsonObject>>;
  readonly fixtures: Readonly<Record<string, JsonObject>>;
  readonly warnings: Record<string, string[]>;
  readonly errors: Record<string, string[]>;
}

export interface TestFixtureJson {
  readonly man: string;
  readonly key: string;
}
