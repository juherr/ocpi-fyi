#!/usr/bin/env node

'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const test = require('node:test')

const root = path.resolve(__dirname, '..')
const { findChanges, parseRemoteRefs } = require('./check-upstream-revisions')

const generator = path.join(root, 'tools', 'generate-root-openapi.js')

function createFixture() {
  const fixtureRoot = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ocpi-maintenance-')))
  const source = path.join(root, 'openapi', 'ocpi-2.3.0')
  const destination = path.join(fixtureRoot, 'openapi', 'ocpi-2.3.0')
  fs.cpSync(source, destination, { recursive: true })
  return { fixtureRoot, destination }
}

function runGenerator(fixtureRoot, ...args) {
  return spawnSync(process.execPath, [generator, ...args], {
    cwd: fixtureRoot,
    encoding: 'utf8'
  })
}

test('writes an aggregate to a separate output without changing the tracked root', (t) => {
  const { fixtureRoot, destination } = createFixture()
  t.after(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }))

  const sourceRoot = path.join(destination, 'openapi.yaml')
  const original = fs.readFileSync(sourceRoot, 'utf8')
  const output = path.join(fixtureRoot, 'public', '.cache', 'openapi', 'ocpi-2.3.0', 'openapi.yaml')
  const result = runGenerator(fixtureRoot, '2.3.0', '--output', output)

  assert.equal(result.status, 0, result.stderr)
  assert.equal(fs.readFileSync(sourceRoot, 'utf8'), original)
  assert.ok(fs.existsSync(output))
  assert.match(fs.readFileSync(output, 'utf8'), /\.\.\/\.\.\/\.\.\/\.\.\/openapi\/ocpi-2\.3\.0\/versions\.yaml/)
})

test('--check detects a semantically stale aggregate without rewriting it', (t) => {
  const { fixtureRoot, destination } = createFixture()
  t.after(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }))

  const sourceRoot = path.join(destination, 'openapi.yaml')
  const stale = fs.readFileSync(sourceRoot, 'utf8').replace(/title: .+/, 'title: Stale aggregate')
  fs.writeFileSync(sourceRoot, stale)

  const result = runGenerator(fixtureRoot, '2.3.0', '--check')

  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /out of date/i)
  assert.equal(fs.readFileSync(sourceRoot, 'utf8'), stale)
})

test('--check accepts an equivalent aggregate without rewriting formatting', (t) => {
  const { fixtureRoot, destination } = createFixture()
  t.after(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }))

  const sourceRoot = path.join(destination, 'openapi.yaml')
  const original = fs.readFileSync(sourceRoot, 'utf8')
  const result = runGenerator(fixtureRoot, '2.3.0', '--check')

  assert.equal(result.status, 0, result.stderr)
  assert.equal(fs.readFileSync(sourceRoot, 'utf8'), original)
})

test('maintenance scripts expose usage without performing work', () => {
  for (const script of ['check_openapi.sh', 'publish_pr.sh']) {
    const result = spawnSync('bash', [path.join(root, 'scripts', script), '--help'], {
      cwd: root,
      encoding: 'utf8'
    })
    assert.equal(result.status, 0, `${script}: ${result.stderr}`)
    assert.match(result.stdout, /Usage:/)
  }
})

test('pull request publication requires complete explicit metadata', () => {
  const result = spawnSync('bash', [path.join(root, 'scripts', 'publish_pr.sh'), '--title', 'Incomplete'], {
    cwd: root,
    encoding: 'utf8'
  })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /--title and --body-file must be provided together/)
})

const OCPI = 'https://github.com/ocpi/ocpi'
const ED1 = 'c20a7b2add32cab7aa6f5cab34803670d7c7d892'
const ED2 = 'f7f053ae79b3d2a95d38164e69e0226748909900'

function upstreamChanges({ ref, commit, reviewed }, refs) {
  const source = { kind: 'normative-specification', repository: OCPI, ref, commit }
  const revisions = { reviewed_tags: { [OCPI]: reviewed }, versions: { '2.3.0': { sources: { normative: source } } } }
  return findChanges(revisions, { [OCPI]: parseRemoteRefs(refs) })
}

test('upstream check reports the release of 2.3.0 Edition 2 to a review of Edition 1', () => {
  const edition1 = { ref: 'v2.3.0-ed1', commit: ED1, reviewed: ['v2.3.0-ed1'] }
  assert.deepEqual(upstreamChanges(edition1, `${ED1}\trefs/tags/v2.3.0-ed1\n`), [])
  assert.deepEqual(
    upstreamChanges(edition1, `${ED1}\trefs/tags/v2.3.0-ed1\n${ED2}\trefs/tags/2.3.0-ed2\n`),
    [`new tag \`2.3.0-ed2\`: ${OCPI}/releases/tag/2.3.0-ed2`]
  )
})

test('upstream check reports a branch that moved or disappeared', () => {
  const branch = { ref: '2.3.0/core', commit: ED1, reviewed: [] }
  const [moved] = upstreamChanges(branch, `${ED2}\trefs/heads/2.3.0/core\n`)
  assert.match(moved, new RegExp(`moved, see ${OCPI}/compare/${ED1}\\.\\.\\.${ED2}`))
  assert.match(upstreamChanges(branch, '')[0], /no longer exists/)
})

test('upstream check reports an old pin next to an up-to-date pin of the same ref', () => {
  const source = (commit) => ({ sources: { openapi: { kind: 'official-openapi', repository: OCPI, ref: 'main', commit } } })
  const check = (versions) => findChanges({ reviewed_tags: {}, versions }, { [OCPI]: parseRemoteRefs(`${ED2}\trefs/heads/main\n`) })
  const changes = check({ '2.3.0': source(ED2), '2.2.1': source(ED1), '2.1.1': source(ED1) })
  assert.equal(changes.length, 1)
  assert.match(changes[0], new RegExp(`^official-openapi 2\\.2\\.1: .* moved, see ${OCPI}/compare/${ED1}`))
})

test('upstream check compares the commit of an annotated tag, not the tag object', () => {
  const pinned = { ref: '2.2.1', commit: ED1, reviewed: ['2.2.1'] }
  assert.deepEqual(upstreamChanges(pinned, `${ED2}\trefs/tags/2.2.1\n${ED1}\trefs/tags/2.2.1^{}\n`), [])
})
