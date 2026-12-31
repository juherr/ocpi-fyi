#!/usr/bin/env node

'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { parse } = require('parse5')

const ORIGIN = 'https://site.invalid'
// Generated applications: their routes are recorded, not their inner markup.
const OPAQUE_ROUTES = /^\/api\//

function listFiles(directory, prefix = '') {
  return fs.readdirSync(path.join(directory, prefix), { withFileTypes: true }).flatMap((entry) => {
    const name = path.posix.join(prefix, entry.name)
    // Caches such as api/.cache hold no page of the site.
    if (entry.name.startsWith('.')) return []
    return entry.isDirectory() ? listFiles(directory, name) : [name]
  })
}

function normalizeText(value) {
  return value.replace(/\s+/g, ' ').trim()
}

function resolveUrl(value, route) {
  try {
    const url = new URL(value, ORIGIN + route)
    if (url.origin !== ORIGIN) return url.href
    return decodeURIComponent(url.pathname.replace(/\/$/, '/index.html') + url.search + url.hash)
  } catch {
    return `invalid:${value}`
  }
}

function attribute(element, name) {
  return element.attrs?.find((entry) => entry.name === name)?.value
}

function hasClass(element, name) {
  return (attribute(element, 'class') || '').split(/\s+/).includes(name)
}

// The heading anchors have no text, and their position differs between renderers.
function isContent(node) {
  return !['script', 'style'].includes(node.nodeName) && !(node.nodeName === 'a' && hasClass(node, 'anchor'))
}

// Every address that a page needs, in its menus and head too, not only in its article.
function referencesOf(node) {
  const own = [attribute(node, 'src'), ['a', 'link'].includes(node.nodeName) && attribute(node, 'href')].filter(Boolean)
  return [...own, ...(node.childNodes || []).flatMap(referencesOf)]
}

function descendants(node) {
  return (node.childNodes || []).filter(isContent).flatMap((child) => [child, ...descendants(child)])
}

function textOf(node) {
  return descendants(node).map((child) => (child.nodeName === '#text' ? child.value : '')).join('')
}

// One string per row, so a moved cell boundary, an empty column or a span is a difference.
function tableRows(table) {
  return descendants(table).filter((node) => node.nodeName === 'tr').map((row) => JSON.stringify(
    row.childNodes.filter((node) => ['td', 'th'].includes(node.nodeName)).map((cell) =>
      [cell.nodeName, attribute(cell, 'colspan') || '1', attribute(cell, 'rowspan') || '1', normalizeText(textOf(cell))].join(' ')
    )
  ))
}

function inventoryPage(html, route) {
  const document = parse(html)
  const all = descendants(document)
  const refresh = all.find((node) => node.nodeName === 'meta' && attribute(node, 'http-equiv') === 'refresh')
  if (refresh) return { redirect: resolveUrl(attribute(refresh, 'content').replace(/^.*?url=/i, ''), route) }
  if (OPAQUE_ROUTES.test(route)) return { opaque: true }

  const article = all.find((node) => node.nodeName === 'article' && hasClass(node, 'doc')) ||
    all.find((node) => node.nodeName === 'body')
  const content = descendants(article)
  const named = (...names) => content.filter((node) => names.includes(node.nodeName))
  const ids = (nodes) => nodes.map((node) => attribute(node, 'id')).filter(Boolean)
  const urls = (nodes, name) => nodes.map((node) => attribute(node, name)).filter(Boolean).map((url) => resolveUrl(url, route))
  const editBox = all.find((node) => hasClass(node, 'edit-this-page'))
  const source = editBox && attribute(descendants(editBox).find((node) => node.nodeName === 'a'), 'href')
  return {
    title: normalizeText(textOf(all.find((node) => node.nodeName === 'title') || {})),
    // A file: link is the path of a local checkout, not a published source.
    source: source?.startsWith('file:') ? null : source || null,
    references: [...new Set(referencesOf(document).map((url) => resolveUrl(url, route)))],
    anchors: ids(all),
    contentAnchors: ids(content),
    headings: named('h1', 'h2', 'h3', 'h4', 'h5', 'h6').map((node) => `${node.nodeName} ${normalizeText(textOf(node))}`),
    links: urls(named('a'), 'href'),
    images: urls(named('img'), 'src'),
    tables: named('table').map((node) => tableRows(node).join('\n')),
    code: named('pre').map((node) => textOf(node)),
    admonitions: content.filter((node) => hasClass(node, 'admonitionblock')).length,
    text: normalizeText(textOf(article))
  }
}

function inventorySite(directory) {
  const files = listFiles(directory)
  const pages = {}
  const assets = []
  for (const file of files.sort()) {
    const route = `/${file}`
    if (file.endsWith('.html')) pages[route] = inventoryPage(fs.readFileSync(path.join(directory, file), 'utf8'), route)
    else assets.push(route)
  }
  return { pages, assets }
}

function brokenReferences({ pages, assets }) {
  const files = new Set([...Object.keys(pages), ...assets])
  const broken = []
  for (const [route, page] of Object.entries(pages)) {
    for (const reference of page.redirect ? [page.redirect] : page.references || []) {
      if (!reference.startsWith('/')) continue
      const [, target, anchor] = reference.match(/^([^?#]*)(?:\?[^#]*)?(?:#(.*))?$/s)
      if (!files.has(target)) broken.push(`${route}: missing file ${target}`)
      else if (anchor && pages[target]?.anchors && !pages[target].anchors.includes(anchor)) {
        broken.push(`${route}: missing anchor ${reference}`)
      }
    }
  }
  return broken
}

function newBrokenReferences(baseline, candidate) {
  const known = new Set(brokenReferences(baseline))
  return brokenReferences(candidate).filter((line) => !known.has(line))
}

function compareInventories(baseline, candidate) {
  const differences = []
  const add = (category, route, detail) => differences.push({ category, route, detail })
  for (const route of Object.keys(baseline.pages)) {
    const before = baseline.pages[route]
    const after = candidate.pages[route]
    if (!after) {
      add('route', route, 'missing')
      continue
    }
    if (before.redirect !== after.redirect) add('redirect', route, `${before.redirect} -> ${after.redirect}`)
    // A redirect or a generated application has no content to compare.
    if (!before.anchors || !after.anchors) {
      if (before.anchors && !after.redirect) add('text', route, 'no content')
      continue
    }
    const missing = before.contentAnchors.filter((anchor) => !after.contentAnchors.includes(anchor))
    if (missing.length) add('anchor', route, `${missing.length} missing: ${missing.slice(0, 5).join(', ')}`)
    if (before.source !== after.source) add('source', route, `${before.source} -> ${after.source}`)
    for (const field of ['headings', 'links', 'images', 'tables', 'code', 'admonitions', 'text']) {
      const [left, right] = [before[field], after[field]]
      if (JSON.stringify(left) === JSON.stringify(right)) continue
      if (Array.isArray(left)) {
        const index = left.findIndex((value, position) => value !== right[position])
        add(field, route, `${left.length} -> ${right.length}, first: ${JSON.stringify(left[index])} -> ${JSON.stringify(right[index])}`.slice(0, 400))
      } else if (typeof left === 'string') {
        let index = 0
        while (left[index] === right[index]) index += 1
        add(field, route, `…${left.slice(Math.max(0, index - 40), index + 60)}… -> …${right.slice(Math.max(0, index - 40), index + 60)}…`)
      } else {
        add(field, route, `${left} -> ${right}`)
      }
    }
  }
  // The theme and the search index have other files with each renderer. A reference to one that is missing is broken.
  const files = new Set(candidate.assets)
  for (const asset of baseline.assets) {
    if (/^\/(ocpi|api)\//.test(asset) && !files.has(asset)) add('asset', asset, 'missing')
  }
  for (const line of newBrokenReferences(baseline, candidate)) {
    const [route, detail] = line.split(/: (.*)/s)
    add('broken', route, detail)
  }
  return differences
}

// The addresses of the published site that the candidate does not have: pages, anchors and files.
function lostAddresses(published, candidate) {
  const files = new Set(candidate.assets)
  const pages = Object.entries(published.pages).flatMap(([route, before]) => {
    const after = candidate.pages[route]
    if (!after) return [route]
    if (!before.contentAnchors) return []
    // A redirect page does not pass on the fragment, so all its former anchors are lost.
    const anchors = new Set(after.anchors)
    return before.contentAnchors.filter((anchor) => !anchors.has(anchor)).map((anchor) => `${route}#${anchor}`)
  })
  return [...pages, ...published.assets.filter((asset) => /^\/(ocpi|api)\//.test(asset) && !files.has(asset))]
}

// A list has one entry per line. Empty lines and lines that start with # are comments.
function compareWithList(entries, content) {
  const listed = content.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('#'))
  return { unlisted: entries.filter((entry) => !listed.includes(entry)), outdated: listed.filter((entry) => !entries.includes(entry)) }
}

function readInventory(source) {
  return fs.statSync(source).isDirectory() ? inventorySite(source) : JSON.parse(fs.readFileSync(source, 'utf8'))
}

function main([command, ...args]) {
  if (command === 'create' && args.length === 2) {
    const inventory = inventorySite(args[0])
    fs.writeFileSync(args[1], `${JSON.stringify(inventory)}\n`)
    console.log(`${Object.keys(inventory.pages).length} pages, ${inventory.assets.length} assets`)
    return
  }
  if (command === 'check' && (args.length === 2 || (args.length === 3 && args[2] === '--update'))) {
    const broken = brokenReferences(readInventory(args[0]))
    if (args[2]) fs.writeFileSync(args[1], broken.map((line) => `${line}\n`).join(''))
    const { unlisted, outdated } = compareWithList(broken, fs.readFileSync(args[1], 'utf8'))
    for (const line of unlisted) console.log(`new\t${line}`)
    for (const line of outdated) console.log(`repaired, remove it from ${args[1]}\t${line}`)
    console.log(`${broken.length} broken references, ${unlisted.length} new, ${outdated.length} repaired`)
    process.exitCode = unlisted.length || outdated.length ? 1 : 0
    return
  }
  if (command === 'lost' && args.length === 3) {
    const lost = lostAddresses(readInventory(args[0]), readInventory(args[1]))
    // An accepted removal stays harmless in the list once it is published.
    const { unlisted } = compareWithList(lost, fs.readFileSync(args[2], 'utf8'))
    for (const address of unlisted) console.log(address)
    console.log(`${unlisted.length} published addresses lost, ${lost.length - unlisted.length} accepted`)
    process.exitCode = unlisted.length ? 1 : 0
    return
  }
  if (command === 'compare' && args.length === 2) {
    const differences = compareInventories(readInventory(args[0]), readInventory(args[1]))
    for (const { category, route, detail } of differences) console.log(`${category}\t${route}\t${detail}`)
    console.log(`${differences.length} differences`)
    process.exitCode = differences.length ? 1 : 0
    return
  }
  console.error('Usage: site-inventory.js create <site> <output.json> | check <site> <known.txt> [--update] | lost <published> <candidate> <accepted.txt> | compare <baseline> <candidate>')
  process.exitCode = 2
}

if (require.main === module) main(process.argv.slice(2))

module.exports = { brokenReferences, compareInventories, compareWithList, inventoryPage, inventorySite, lostAddresses }
