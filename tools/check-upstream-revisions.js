#!/usr/bin/env node

'use strict'

const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const YAML = require('yaml')

const root = path.resolve(__dirname, '..')

function parseRemoteRefs(output) {
  const refs = { heads: new Map(), tags: new Map() }
  for (const line of output.split('\n')) {
    const match = line.match(/^([0-9a-f]{40})\trefs\/(heads|tags)\/(.+)$/)
    if (!match) continue
    const [, commit, type, name] = match
    // An annotated tag has a second line, name^{}, with the commit it points to.
    refs[type].set(name.replace(/\^\{\}$/, ''), commit)
  }
  return refs
}

function findChanges(revisions, remoteRefs) {
  const changes = []
  const checked = new Set()
  for (const [version, { sources }] of Object.entries(revisions.versions)) {
    for (const source of Object.values(sources)) {
      for (const pin of [source, ...(source.previous_editions || [])]) {
        // Versions can share a ref and pin different commits: each pin has its own review.
        const key = `${source.repository} ${pin.ref} ${pin.commit}`
        if (checked.has(key)) continue
        checked.add(key)

        const refs = remoteRefs[source.repository]
        const current = refs.tags.get(pin.ref) || refs.heads.get(pin.ref)
        if (!current) {
          changes.push(`${source.kind} ${version}: \`${pin.ref}\` no longer exists in ${source.repository}`)
        } else if (current !== pin.commit) {
          changes.push(
            `${source.kind} ${version}: \`${pin.ref}\` moved, see ${source.repository}/compare/${pin.commit}...${current}`
          )
        }
      }
    }
  }

  for (const [repository, reviewed] of Object.entries(revisions.reviewed_tags)) {
    for (const tag of remoteRefs[repository].tags.keys()) {
      if (!reviewed.includes(tag)) changes.push(`new tag \`${tag}\`: ${repository}/releases/tag/${tag}`)
    }
  }
  return changes
}

function main() {
  const revisions = YAML.parse(fs.readFileSync(path.join(root, 'openapi', 'upstream-revisions.yaml'), 'utf8'))
  const repositories = new Set(Object.keys(revisions.reviewed_tags))
  for (const { sources } of Object.values(revisions.versions)) {
    for (const source of Object.values(sources)) repositories.add(source.repository)
  }

  const remoteRefs = {}
  for (const repository of repositories) {
    remoteRefs[repository] = parseRemoteRefs(
      execFileSync('git', ['ls-remote', '--heads', '--tags', repository], { encoding: 'utf8' })
    )
  }

  const changes = findChanges(revisions, remoteRefs)
  if (!changes.length) {
    console.log(`No upstream change since the review of ${revisions.last_verified}.`)
    return
  }
  console.log(`Upstream changes since the review of ${revisions.last_verified}:\n`)
  for (const change of changes) console.log(`- ${change}`)
  process.exitCode = 1
}

if (require.main === module) {
  try {
    main()
  } catch (error) {
    // Exit code 1 means "changes found": a failed check must not look like one.
    console.error(`ERROR: ${error.message}`)
    process.exitCode = 2
  }
}

module.exports = { findChanges, parseRemoteRefs }
