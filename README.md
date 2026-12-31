# ocpi.fyi

Multi-version documentation site for OCPI specifications.

This repository mirrors official OCPI release branches into versioned folders under `specifications/`, keeps upstream Git history, and publishes a single documentation website with version switching.

> **Disclaimer:** This is an unofficial, independent documentation site. It is not affiliated with or endorsed by the [EVRoaming Foundation](https://www.evroaming.org/).

## Goals

- Import OCPI versions from `https://github.com/ocpi/ocpi`
- Keep one folder per version: `specifications/ocpi-x.y.z`
- Preserve history for each imported version (for future sync)
- Generate a multi-version static site with Astro
- Deploy automatically to GitHub Pages
- Serve the site on `ocpi.fyi`

## Upstream Sync Model (git subtree)

Each OCPI release branch is imported with `git subtree`, so commit history remains available inside each `specifications/ocpi-x.y.z` directory.

### Configure upstream

```bash
git remote add upstream https://github.com/ocpi/ocpi.git
git fetch upstream
```

### Initial imports

```bash
git subtree add --prefix specifications/ocpi-2.3.0 upstream release-2.3.0-bugfixes
git subtree add --prefix specifications/ocpi-2.2.1 upstream release-2.2.1-bugfixes
git subtree add --prefix specifications/ocpi-2.2.0 upstream release-2.2-bugfixes
git subtree add --prefix specifications/ocpi-2.1.1 upstream release-2.1.1-bugfixes
```

### Resync an existing version

```bash
git fetch upstream
git subtree pull --prefix specifications/ocpi-2.3.0 upstream refs/tags/2.3.0-ed2
```

## Target Structure

```text
specifications/
  ocpi-2.3.0/
  ocpi-2.2.1/
  ocpi-2.2.0/
  ocpi-2.1.1/
```

Each version folder is one version of the site, with `Home`, `Spec`, `Library`, `Services`, `API Diff`, `Migration`, `Community`, `Sponsor`, and `About` pages.

### Version status

- `2.3.0`: current release, Edition 2 (`2.3.0-ed2` tag). The home page of the version links to the source of Edition 1
- `2.2.1`: stable maintained release
- `2.2.0`: deprecated, replaced by `2.2.1`
- `2.1.1`: imported from upstream (Markdown-based source)

### Add a version

1. Import it with `git subtree add` in `specifications/ocpi-<version>` (see `Initial imports`).
2. Add its sources to `openapi/upstream-revisions.yaml` and its OpenAPI files in `openapi/ocpi-<version>/`. `openapi/MAINTENANCE.md` has the steps.
3. Write `content/migration/ocpi-<version>.adoc`.
4. Add the version to `CATALOGUE_VERSIONS` in `tools/catalogues.js`, then where it applies in `data/libraries.json` and `data/services.csv`. Add its comparisons to `tools/openapi-diff-config.js`.
5. In `tools/generate-pages.js`, update `DEPRECATED_VERSIONS` when the new version replaces another one, and `COMMUNITY_VERSIONS` when the extensions apply to it.
6. Run `npm run build:portal && npm run check:site`. The version list, the navigation and `/` follow the folders.

## Site

`portal/` is an [Astro](https://astro.build/) site that renders the AsciiDoc sources with Asciidoctor.js ([ADR 0001](adr/0001-render-specifications-with-astro-and-asciidoctor.md)).

```bash
npm ci
npm run dev:portal      # preview the pages, without the API tools and the search
npm run build:portal    # complete site in dist/
npm run check:portal    # check the types
npm run check:site      # check the links of dist/
npm run test:portal     # browser tests on dist/; CHROME_PATH selects another browser than the installed Chrome
```

- `tools/generate-pages.js` writes the pages of each version in `.cache/pages/`, and Astro renders them. The script is the only place that writes navigation, catalogues and editorial pages.
- The pages keep their `.html` extension. `/` redirects to the latest version, and each page has its own address as canonical URL.
- The version list opens the same page in the other version, or the home of that version when the page does not exist there.
- The Library and Services pages get filters in the browser. While a filter is active, the static lists and counts of the complete catalogue (`Quick Navigation`, `Filters`, `Filtered Views`) are hidden; a link to one of them clears the filters. Without JavaScript the complete lists stay visible.
- Mermaid is part of the site and draws the diagrams in the browser. A diagram that it cannot draw stays readable as text.
- The build reads plain files, so it also works in a Git worktree.

### Site search (Pagefind)

- Search is powered by [Pagefind](https://pagefind.app/).
- Search indexing is intentionally scoped to specification pages under `/ocpi/`.
- API pages under `/api/` are not indexed.
- If a `/ocpi/latest/` alias exists, it is excluded from indexing to avoid duplicate search results.
- Boilerplate UI text (for example `Edit this Page`) and module header boilerplate are excluded from search indexing.
- Search results display a version badge and support filtering by OCPI version in the search popup.

`npm run build:search` rebuilds the index of an existing `dist/`.

### Library section maintenance

- Library pages are generated per OCPI version from `data/libraries.json`, with one entry per repository and technology.
- A malformed or duplicate entry of either catalogue stops the build with a list of the problems.
- Active projects are grouped by technology.
- Inactive projects are listed in a dedicated `Inactive Libraries` section with a `Language` column.
- Planned/Partial support is shown as a warning in the `Notes` column.
- Last push dates are not displayed on public pages.
- Update workflow reference: `ai/PLAN-library-catalog-workflow.md`.

### Services section maintenance

- Services pages are generated per OCPI version from `data/services.csv`.
- The catalog is non-exhaustive and informational (not an endorsement).
- Maintain source URLs and `last_verified_date` for each row.
- Use `catalog_versions=all` to publish a service on all version pages, or a version list like `2.3.0|2.2.1`.
- Update workflow reference: `ai/PLAN-services-catalog-workflow.md`.

### Migration pages

- `content/migration/ocpi-<version>.adoc` is the source of the `Migration` page of each version.
- The official guides have no license notice, so the pages link to them and do not copy them.
- The guide from 2.1.1 to 2.2.1 is written for this site, because no official one exists. Keep its `unofficial` notice, and mark advice that OCPI does not require as `Suggestion`.
- `npm run check:upstream` tells when an official source or tag changed. See `openapi/MAINTENANCE.md`.
- `.github/workflows/npm-audit.yml` runs `npm audit` every Monday and reports the findings in one issue.

## OpenAPI and API Reference

- OpenAPI sources are stored under `openapi/ocpi-x.y.z`
- An optional `aggregate.json` in a version directory customizes root metadata and excludes add-on modules from the generated core API
- Versioned Redoc pages are generated under `dist/api/<version>/`
- OpenAPI diff pages are generated under `dist/api/<version>/diff/` (for configured baselines)
- Versioned Swagger UI pages are generated under `dist/api/<version>/swagger/`
- `/api/` redirects to the latest API version
- Each generated API page exposes `Back to specification` to `/ocpi/<version>/index.html`
- Public navigation labels and generated UI text are kept in English

Typical API build commands:

```bash
npm run test:openapi-invariants
npm run validate:openapi
npm run validate:openapi -- 2.3.0
npm run validate:openapi -- --changed
npm run build:redoc
npm run build:openapi-diff
npm run build:swagger
```

`npm run validate:openapi` uses the locally pinned Redocly, Spectral, and OpenAPI Generator versions. The optional version argument limits validation to one `openapi/ocpi-x.y.z` directory. Use `--changed` for a focused local check, `--verbose` for complete validator output, and `--jobs <count>` to control parallelism.

Intentional compatibility choices and deviations from the official OpenAPI repository are recorded by version in `openapi/DECISIONS.md`. Immutable upstream commits for each audited OCPI version are recorded in `openapi/upstream-revisions.yaml`. The complete maintainer workflow and command reference are available in `openapi/MAINTENANCE.md`.

Before publishing a branch, run `npm run check:github` to confirm its tracking branch, remote delta, worktree state, and current pull request.

Run `npm run publish:pr -- --title "..." --body-file <path>` after committing to push the branch, wait for GitHub to expose the new commit, and create the pull request. The script refuses dirty worktrees and verifies that the branch is ahead of `main`.

`npm run build:swagger` auto-detects every `openapi/ocpi-x.y.z/` directory and generates one Swagger UI page per version.

Redoc, Swagger UI, and API Diff build from disposable aggregates under `.cache/api`; site builds do not rewrite tracked `openapi.yaml` files.

`npm run build:portal` builds the pages, Redoc, API Diff and Swagger UI, then the Pagefind index, into `dist/`.

`.github/workflows/site-build.yml` builds the site on pull requests without deploying it. It checks the links, runs the browser tests, and compares the addresses with those of the base branch, so a regression shows before the Pages deployment on `main`.

### OpenAPI release assets

- `.github/workflows/openapi-release-draft.yml` creates an immutable OpenAPI draft release from a manual trigger.
- The workflow creates the release tag, builds assets, creates a draft release, and attaches artifacts in one run.
- Release assets include one bundled OpenAPI file per version (`openapi-<version>.yaml`).
- Release assets include one OpenAPI source archive for all versions (`openapi-all.zip`) containing `openapi/ocpi-<version>/` directories.

## Deployment

### GitHub Pages

`.github/workflows/deploy-pages.yml` builds the site on each push to `main` that changes it, and deploys `dist/` with `actions/deploy-pages`.

To go back to an earlier version of the site:

1. In **Actions > Deploy Site**, open the last good run and select **Re-run all jobs**. It publishes the commit of that run again.
2. Revert the faulty commit on `main`. Without this change, the next deployment publishes it again.

GitHub allows a re-run for 30 days. After that, the revert alone publishes the earlier version.

## Notes

- Keep subtree imports additive and traceable.
- Do not rewrite imported subtree history.
- Use OCPI release branch names directly (for example, `release-2.2.1-bugfixes`), or the tag of an edition (`2.3.0-ed2`).

## Maintainer

- Maintained by Julien Herr
- Website: https://juherr.dev/
- Contact: ocpi@juherr.dev
- Source code: https://github.com/juherr/ocpi-doc
