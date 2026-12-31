# Task completion
- Run the narrowest relevant generator/build, then verify `git status --short` contains no incidental generated files.
- OpenAPI changes: run Redocly lint, Swagger CLI validation, Spectral with error severity, OpenAPI Generator validation, aggregate bundle validation, and `git diff --check`.
- API documentation rendering changes: run `npm run build:redoc` and/or `npm run build:swagger` as applicable; inspect generated output without committing it unless intended.
- Content/navigation changes: run `npm run build:portal`, `npm run check:site` and `npm run test:portal`.
- Imported specification examples: run `make check_json` and `make check_asciidoc` from the relevant `releases/` directory.
- Before handoff, review the scoped diff and report validations plus any documented limitation.