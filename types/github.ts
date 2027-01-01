export interface ReviewComment {
  readonly path: string;
  readonly line: number;
  readonly side?: 'LEFT' | 'RIGHT';
  readonly body: string;
  readonly isIncludedInDiffHunk: boolean;
}

export interface ComponentChanges {
  readonly schema: boolean;
  readonly model: boolean;
  readonly imports: readonly string[];
  readonly exports: readonly string[];
  readonly exportTests: readonly [string, string][];
  readonly fixtures: readonly [string, string][];
}

export interface ChangedComponents {
  readonly added: ComponentChanges;
  readonly modified: ComponentChanges;
  readonly removed: ComponentChanges;
}
