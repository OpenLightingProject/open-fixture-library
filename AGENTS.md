# AI Agent Guidelines

This file provides guidance for AI coding agents working in this repository.

## Documentation

- **[Developer Documentation overview](docs/README.md)** – repository structure, local setup, folder descriptions
- **[Contributing Guidelines](docs/CONTRIBUTING.md)** – code style, workflow, how to help; always look at this file!
- **[Fixture format](docs/fixture-format.md)** – JSON schema for fixture definitions
- **[Capability types](docs/capability-types.md)** – all capability types supported in fixture definitions
- **[Common fixture mistakes](docs/common-mistakes.md)** – frequent mistakes found during fixture PR review, with before/after examples
- **[Fixture features](docs/fixture-features.md)** – special fixture characteristics used to select test fixtures
- **[Fixture model & API](docs/fixture-model.md)** – classes used to process fixture data; see also the [model API reference](docs/model-api.md)
- **[Plugins](docs/plugins.md)** – how import/export plugins work and how to write one
- **[Testing](docs/testing.md)** – test structure, how to run tests, CI setup
- **[UI / Website](docs/ui.md)** – frontend and Nuxt.js setup
- **[REST API](docs/rest-api.md)** – server-side API endpoints
- **[Environment variables](docs/environment-variables.md)** – configuration via environment variables

## Agent skills

Reusable agent skills live in `.agents/skills/`.

- [`fixture-review`](.agents/skills/fixture-review/SKILL.md) — reviewing new fixture-definition PRs (the `new-fixture` label): cross-check against the manual, validate against `master`, create a pending GitHub review.

## Code style

- Use TypeScript for all new code.
- **Avoid `as any`** - reach for proper types first: discriminated unions, generics, narrowing, or `as unknown as T` only when the runtime contract genuinely differs from the static type. If you think you need `as any`, stop and consider a different design (e.g. make the helper generic, narrow with `Exclude<>`/`Extract<>`, or add the missing type to the schema).
- **Comments**: Keep them concise - a single line is usually enough. Short single-line comments that convey intent or act as section markers (e.g. `// Get the device`, `// Validate the payload`, `// Ensure that the to date is after the from date`) are fine and help readers navigate longer handlers. The aim is to cut verbose or multi-line comments that restate what the code does, not to strip every comment. Use JSDoc on exported/public functions to document params and return types when the name + signature aren't self-explanatory. When applying a fix, don't add a comment explaining *why* the fix was done.
- **Tests**: Reuse the existing test helpers instead of duplicating setup logic, and extend a shared helper when a new test needs a variation.
- **package.json**: Keep the blank lines between script groups. npm drops them whenever it rewrites the file after a dependency change, so restore them afterwards.

## Fixture metadata dates

- For draft fixtures (i.e. not merged into the library yet), set `meta.createDate` to today's date: it represents the date the fixture is added to the library.
- `meta.lastModifyDate` follows the rules in [docs/fixture-format.md](docs/fixture-format.md).

## Commits

- Split PRs into focused commits: tests first, then the code change, so the progress and diff are easy to follow.
- Commit documentation changes separately from code changes.
- Multiple commits per PR are fine - pull requests are squash merged into `master`.
- Do not amend, squash, or force-push commits just to tidy up a branch that has already been pushed. Add follow-up fixes as new commits on top so reviewers can follow each change. Only rebase a branch when it is needed to resolve conflicts or bring it up to date with the base branch.

## Common commands

For validating specific fixtures after changes:

```sh
npm run build:register
node tests/fixtures-valid.js fixtures/<manufacturer>/<fixture>.json
```
