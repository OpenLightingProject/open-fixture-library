export interface EditorFixture {
  name: string;
  categories: string[];
  metaAuthor: string;
  manufacturerKey: string;
  modes: Array<Record<string, unknown>>;
  availableChannels: Record<string, { name?: string }>;
}

export interface DownloadEditorPayload {
  manufacturers: Record<string, unknown>;
  fixtures: Record<string, unknown>;
  warnings: Record<string, unknown>;
  errors: Record<string, unknown>;
}

export interface SubmitPayload {
  githubUsername: string;
  githubComment: string | null;
  fixtureCreateResult: {
    fixtures: Record<string, unknown>;
    manufacturers: Record<string, unknown>;
    warnings: Record<string, unknown>;
    errors: Record<string, string[]>;
  };
}
