# Render the specifications with Astro and Asciidoctor.js

- Status: accepted by Julien Herr on 2026-12-31 (option 3, native). The production switch and the removal of Antora still need their own approval.
- Date: 2026-12-31
- Issues: [#33](https://github.com/juherr/ocpi-fyi/issues/33), [#34](https://github.com/juherr/ocpi-fyi/issues/34), [#38](https://github.com/juherr/ocpi-fyi/issues/38)

## Context

Antora renders the site from pages that `tools/generate-antora-components.js` prepares. That script already does the work specific to OCPI: it converts the 2.1.1 Markdown, rewrites the references, writes the wrappers, and adds the libraries, the services and the extensions. Antora adds the AsciiDoc conversion, the links between pages and versions, the navigation and the default theme.

Three things cost maintenance today:

- Antora reads its content through Git, so a Conductor worktree needs a temporary clone (`scripts/build_site_worktree.sh`).
- Each build downloads the latest default theme from GitLab. The theme has no pinned version.
- The portal pages (home, libraries, services, sponsor) are AsciiDoc strings in JavaScript.

## Options

1. **Antora only**: keep the current site.
2. **Hybrid**: Antora renders the specifications, and Astro puts the article of each page in its own layout.
3. **Native**: Astro renders the prepared AsciiDoc with Asciidoctor.js, without Antora.

## Evidence

A prototype (`spikes/astro`, in the history until `portal/` replaced it) built options 2 and 3. `tools/site-inventory.js` compares each result with the Antora site: routes, anchors, headings, links, images, tables, code, admonitions, source links and full text of each article.

| Measure, on the 78 specification and extension pages | Hybrid | Native |
| --- | --- | --- |
| Pages with a difference | 0 | 2 |
| Content, headings, links, images, tables or code that differ | 0 | 0 |
| Anchors missing | 0 | 1 on each of the 2 pages |
| Astro build time | 2 s, after the Antora build | 3 s |

- The missing anchor is `preamble`, on the Autocharge Roaming extension in 2.2.1 and 2.3.0. Asciidoctor makes it from the page wrapper, which the native renderer does not use. The layout can add it.
- The nine representative pages of #34 are part of the 78: the large 2.3.0 modules, a Markdown page of 2.1.1, a page of 2.2.0 and the extension with its two Mermaid diagrams.
- The markup is not identical: column widths use `width` instead of `style`, and links between pages have no `xref page` class. The theme has to cover both.
- The native build reads plain files, so it also works in a Git worktree.
- Compared with the default Asciidoctor behavior, the native renderer needs only the attributes of `antora-playbook.yml` and five options (`imagesdir`, `relfileprefix`, `sectanchors`, `icons`, `source-highlighter`).

The comparison covers the content of each article. It does not cover the navigation tree, the page outline, the version selector, the breadcrumbs, the search or the look of the pages, because the spike has none of them.

### Defects that already exist

`npm run check:site` finds 179 broken references in the current Antora site. Most are links to anchors of the 2.1.1 pages, which use the GitHub form of the anchors (`#15-string-type`) while the site has the Asciidoctor form (`#_1_5_string_type`). The others are wrong anchors in the official sources. Both renderers reproduce them, so they are not a migration risk. Since then, `tools/spec-links.js` repairs 172 of them for both sites. The 7 others are wrong links in the official 2.1.1 sources.

The comparison also showed that placeholders such as `<date_from>` were invisible on 36 pages. That is fixed in `antora-playbook.yml`.

### Dependencies

| Package | License | Note |
| --- | --- | --- |
| `astro` 7.5.6 | MIT | Released 2026-12-31. `npm audit` reported 5 findings in its tree, in packages that only run during the build. An override fixes them. |
| `@asciidoctor/core` 4.4.0 | MIT | Released 2026-12-06. Antora still uses 2.2.9. |

The community integrations (`astro-asciidoc` 0.2.1, `@d10f/asciidoc-astro-loader` 0.3.1) are young and add nothing that this site needs: the renderer of the spike is about 30 lines.

### Security

Asciidoctor runs in `safe` mode, which keeps includes inside the folder of the version. AsciiDoc can still pass raw HTML through, and the extension uses that for its diagrams. This is the same as today: the sources are reviewed when they are imported, and no visitor content is rendered.

## Recommendation

**Go for option 3, native**, and keep Antora in production until the full site passes the comparison.

The content does not hold Antora in place: the only gap is one anchor. The hybrid option keeps every cost of Antora and adds a second build, so it is useful as a fallback only.

The remaining work is what Antora gives for free:

| Work | Issue | Size |
| --- | --- | --- |
| Layout, navigation, page outline, version selector, breadcrumbs, theme | #35 | Large |
| Libraries and services pages. Their data is already separate from the templates. | #36 | Medium |
| Output folders, Redoc, Swagger UI, API Diff, Pagefind, redirects, comparison in CI | #37 | Medium |
| Production switch, then removal of Antora | #38 | Small, on separate approval |

**Reasons not to go**: the current site works, its build takes about 20 seconds, and the work above changes nothing for a reader until the portal pages improve. If no change to the portal is planned, option 1 with a pinned theme costs less.

## Outcome

`portal/` renders the 111 pages of the site, not only the 78 of the prototype, and the comparison finds no difference. The missing `preamble` anchor is there because the portal renders the whole page instead of its included part.

## What blocks the removal of Antora

- The portal passes `npm run compare:portal` in CI: no missing page, article anchor or file under `/ocpi/` and `/api/`, and no new broken reference, compared with the Antora site of the same commit.
- The source of both sites passes `npm run check:published` and `npm run check:site` in CI: none of these addresses of the base branch is lost, except the removals accepted in `tools/accepted-removals.txt`, and the broken references are those of `tools/known-broken-references.txt`.
- The browser tests pass, diagrams, search and version filter included.
- The portal builds from a clean clone and from a Git worktree.
- The findings of `npm audit` have been reviewed. There were 9 on 2026-12-31. Mermaid 13 and the `overrides` of `package.json` (`glob` for OpenAPI Generator CLI, `css-select` and `css-what` for `svgo`) bring them to 0. Remove an override when its parent package asks for a fixed version itself. A weekly workflow reports new findings. `npm audit` does not cover the Mermaid 11.13.0 that the Antora pages load from a CDN: it stays until the switch, or a separate upgrade.
- The rollback has been tried right after the switch: publish the Antora site by running `deploy-pages.yml` with `site: antora`, then the portal again.
- The production switch has its own approval: merging the pull request that changes `deploy-pages.yml`. Antora stays in the repository until #38.

## Reproduce

```bash
npm ci && npm run build:site
npm run build:portal
npm run compare:portal
```

The baseline commit is the one that adds this file. To keep a baseline, run `node tools/site-inventory.js create public baseline.json`, then compare a later build with `node tools/site-inventory.js compare baseline.json public`.
