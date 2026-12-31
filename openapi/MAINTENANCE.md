# OpenAPI Maintenance Workflow

This guide explains when and how to use the repository's OpenAPI maintenance tools. These commands are project-specific, so the workflow lives with the OpenAPI sources instead of in a user-level agent skill.

## Command reference

| Situation | Command | Purpose |
| --- | --- | --- |
| Editing one OCPI version | `npm run validate:openapi -- 2.3.0` | Runs all invariants, then validates only the selected version with Redocly, Spectral, and OpenAPI Generator. |
| Checking a work in progress | `npm run validate:openapi -- --changed` | Validates only the OCPI versions affected relative to `origin/main`, including staged and unstaged changes. |
| Finishing any OpenAPI change | `npm run validate:openapi` | Validates every maintained version and every shared component document. |
| Checking repository-specific choices | `npm run test:openapi-invariants` | Checks canonical references, licenses, enum descriptions, compatibility routes, add-on exclusions, coordinate constraints, and pinned upstream revisions. |
| Building the site | `npm run build:portal` | Builds the pages, Redoc, API diffs, Swagger UI, and Pagefind in `dist/`. |
| Looking for official changes | `npm run check:upstream` | Compares the pinned revisions and the reviewed tags with the official repositories. Exit code 1 means that something changed. |
| Preparing to commit or push | `npm run check:github` | Reports the current branch, upstream state, remote delta, worktree state, and pull request. |
| Publishing a committed branch | `npm run publish:pr -- --title "..." --body-file <path>` | Pushes the branch, waits for GitHub consistency, verifies that it is ahead of `main`, and creates the pull request with bounded retries. |

The validation command uses up to four workers and prints one summary per OCPI version. Add `--verbose` to show every command and successful validator output, or set a lower limit with `--jobs <count>`. Use `--base <ref>` with `--changed` when the comparison branch is not `origin/main`.

## Maintain root aggregates

The tracked `openapi/ocpi-x.y.z/openapi.yaml` files are canonical aggregates. Validation checks their semantic content with `generate-root-openapi.js --check` and never rewrites them.

Redoc, Swagger UI, and API Diff generate disposable aggregates under `.cache/api`. Use `--output <path>` when another tool needs an isolated aggregate:

```bash
node tools/generate-root-openapi.js 2.3.0 --output .cache/api/ocpi-2.3.0/openapi.yaml
```

Run the explicit generator without `--output` only when you intend to update a tracked aggregate. Review that diff before committing it.

## Handle review feedback

Follow this sequence for inline review comments and audit findings:

1. Read [`DECISIONS.md`](DECISIONS.md) and identify whether the finding conflicts with an intentional version-specific decision.
2. Find the normative source revision in [`upstream-revisions.yaml`](upstream-revisions.yaml). Do not classify the official OpenAPI repository as normative.
3. Add or update an invariant before changing behavior when the decision can be tested automatically.
4. Apply the smallest valid correction.
5. Run the focused validation for the affected version.
6. Run the complete validation before committing.

When a scanner proposes a finite array bound, stricter regex, closed enum, or route removal, verify that the normative specification permits that restriction. Document deliberate scanner exceptions next to the affected schema and in `DECISIONS.md`.

## Update an audited upstream revision

Update `upstream-revisions.yaml` only after reviewing the new upstream content. Record full 40-character commit hashes rather than branch-only references.

`npm run check:upstream` lists the pinned refs that moved, with a link to each comparison, and the official tags that nobody reviewed yet. `.github/workflows/upstream-revisions.yml` runs it every Monday and reports the result in one issue. Neither changes a file.

1. Read each change. For a new tag, decide whether it replaces a pinned source, then add it to `reviewed_tags` in both cases.
2. Import a normative change with `git subtree pull` from the same ref, so that the site and the audit use the same text.
3. When a new edition replaces the current one, move the current one to `previous_editions` and add an edition checklist to `content/migration/ocpi-<version>.adoc`.
4. Update the commits and `last_verified`.

After changing a revision, review the corresponding normative and official OpenAPI diffs, update the version section in `DECISIONS.md`, and rerun `npm run validate:openapi`.

## Add or change an OCPI version

Before creating an OpenAPI version, import and maintain its normative specification under `specifications/` with `git subtree`. Preserve the upstream Git history, avoid rewriting subtree history, and prefer additive subtree updates.

When adding a version:

1. Add the source directory under `openapi/ocpi-x.y.z`.
2. Add immutable normative and official OpenAPI sources to `upstream-revisions.yaml`.
3. Add a version-specific section to `DECISIONS.md`.
4. Extend the invariant test when the version has intentional routes, open enums, add-on modules, or other compatibility choices.
5. Add or update `aggregate.json` when the core aggregate must exclude add-on modules.
6. Run the full validation and the site build.

## Maintain tool versions

Redocly, Spectral, OpenAPI Generator CLI, and OpenAPI Changes are exact development dependencies in `package.json`. OpenAPI Generator's Java implementation is also pinned in `openapitools.json`.

Update tools intentionally with `npm install --save-dev --save-exact`, commit the resulting lockfile, and run `npm ci` before validation. Do not replace local commands with `npx --yes` because that can execute an unreviewed tool release.

For findings that remain in transitive dependencies, do not force a breaking downgrade or an unsupported dependency override; reassess them when the parent package accepts the patched range.

## Use the Conductor integration

The shared `.conductor/settings.toml` exposes OpenAPI validation and the site build. Conductor applies shared repository settings after they are merged into the remote default branch.

Serena indexes YAML only for the routine OpenAPI workflow. The imported normative sources contain a few Perl release scripts, but OpenAPI maintenance does not inspect or execute them and therefore does not require a Perl language server.

## Publish a pull request

Commit all changes before running `npm run publish:pr`. The script refuses dirty worktrees and detached heads, pushes the current branch to `origin`, then polls the GitHub API until the observed branch SHA matches the local commit. It verifies the GitHub comparison against `main` before creating a pull request.

Pass `--draft` for a draft pull request and `--base <branch>` for another base. If an open pull request already exists for the branch, the script prints its URL without creating a duplicate. Provide `--title` and `--body-file` together, or omit both so the script uses `--fill`.

CodeRabbit reads `.coderabbit.yaml` for the normative source hierarchy, edition-specific decisions, and intentional compatibility extensions. Update its path instructions when `DECISIONS.md` gains a new exception that automated review tools would otherwise misclassify.
