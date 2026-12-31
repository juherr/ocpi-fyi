'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const { brokenReferences, compareInventories, compareWithList, inventoryPage, lostAddresses } = require('./site-inventory')

const ROUTE = '/ocpi/2.3.0/spec/types.html'

function site(article, extra = {}) {
  const html = `<html><head><title>Types</title></head><body><nav><a href="/x.html">Menu</a></nav><article class="doc">${article}</article></body></html>`
  return { pages: { [ROUTE]: inventoryPage(html, ROUTE), ...extra }, assets: [] }
}

// The files that the articles of these tests refer to.
const FILES = ['/x.html', '/a.html', '/b.html', '/ocpi/2.3.0/spec/a.html', '/ocpi/2.3.0/spec/b.html']

function categories(before, after) {
  const withFiles = (article) => ({ ...site(article), assets: FILES })
  return compareInventories(withFiles(before), withFiles(after)).map(({ category }) => category)
}

test('the same content with another markup has no difference', () => {
  assert.deepEqual(categories(
    '<h2 id="a"><a class="anchor" href="#a"></a>Title</h2> <p>Some <a href="mod_cdrs.html#b">text</a></p>',
    '<h2 id="a">Title</h2>\n<p class="x">Some\n<a href="../spec/mod_cdrs.html#b">text</a></p>'
  ), [])
})

test('each kind of loss has its category', () => {
  assert.deepEqual(categories('<h2 id="a">Title</h2>', '<h2>Title</h2>'), ['anchor'])
  assert.deepEqual(categories('<a href="/a.html">t</a>', '<a href="/b.html">t</a>'), ['links'])
  assert.deepEqual(categories('<a href="/a.html?q=a">t</a>', '<a href="/a.html?q=b">t</a>'), ['links'])
  assert.deepEqual(categories('<pre>a  b</pre>', '<pre>a b</pre>'), ['code'])
  assert.deepEqual(categories('<pre>  a</pre>', '<pre>a</pre>'), ['code'])
  assert.deepEqual(categories('<h2>Title</h2>', '<h3>Title</h3>'), ['headings'])
  assert.deepEqual(categories('<div class="admonitionblock">Note</div>', '<div>Note</div>'), ['admonitions'])
  assert.deepEqual(categories('<p>one two</p>', '<p>one</p>'), ['text'])
  assert.deepEqual(categories('<img src="a.svg">', ''), ['images'])
  assert.deepEqual(compareInventories(site(''), { pages: {}, assets: [] })[0].category, 'route')
})

test('a table keeps its cell boundaries, columns and spans', () => {
  const table = (cells) => `<table><tr>${cells}</tr></table>`
  assert.deepEqual(categories(table('<td>field </td><td>value</td>'), table('<td>field value</td><td></td>')), ['tables'])
  assert.deepEqual(categories(table('<td>a</td><td></td>'), table('<td>a</td>')), ['tables'])
  assert.deepEqual(categories(table('<td colspan="2">a</td>'), table('<td>a</td>')), ['tables'])
})

test('a changed source link or redirect target is a difference', () => {
  const compare = (before, after) => compareInventories(
    { pages: { [ROUTE]: inventoryPage(before, ROUTE) }, assets: FILES },
    { pages: { [ROUTE]: inventoryPage(after, ROUTE) }, assets: FILES }
  ).map(({ category }) => category)
  const edit = (url) => `<div class="edit-this-page"><a href="${url}">Edit</a></div><article class="doc">Text</article>`
  const redirect = (url) => `<meta http-equiv="refresh" content="0; url=${url}">`
  assert.deepEqual(compare(edit('https://example.org/a'), edit('https://example.org/b')), ['source'])
  assert.deepEqual(compare(redirect('a.html'), redirect('b.html')), ['redirect'])
  assert.deepEqual(compare('<h2 id="a">A</h2>', redirect('b.html')), ['redirect'])
})

test('broken references are missing files and missing anchors', () => {
  const inventory = site('<a href="#here">a</a><a href="#gone">b</a><a href="gone.html">c</a><a href="https://example.org/x#y">d</a><p id="here"></p>')
  inventory.assets.push('/x.html')
  assert.deepEqual(brokenReferences(inventory), [
    `${ROUTE}: missing anchor ${ROUTE}#gone`,
    `${ROUTE}: missing file /ocpi/2.3.0/spec/gone.html`
  ])
})

test('a reference keeps its whole fragment, and its query is not part of the file', () => {
  const inventory = site('<a href="#a%23b">a</a><a href="/x.html?q=1">b</a><p id="a#b"></p>')
  inventory.assets.push('/x.html')
  assert.deepEqual(brokenReferences(inventory), [])
})

test('a missing image or API file is a difference, a file of the theme is not', () => {
  const [before, after] = [site(''), site('')]
  before.assets.push('/ocpi/2.3.0/_images/a.svg', '/api/2.3.0/swagger/openapi.yaml', '/_/css/site.css')
  assert.deepEqual(compareInventories(before, after).map(({ category, route }) => `${category} ${route}`), [
    'asset /ocpi/2.3.0/_images/a.svg',
    'asset /api/2.3.0/swagger/openapi.yaml'
  ])
})

test('a new broken reference is a difference, even when another one was repaired', () => {
  const before = site('<img src="/diagram.svg"><a href="/old.html">old</a>')
  const after = site('<img src="/diagram.svg"><a href="/old.html">old</a>')
  before.assets.push('/x.html', '/diagram.svg')
  after.assets.push('/x.html', '/old.html')
  assert.equal(brokenReferences(before).length, brokenReferences(after).length)
  assert.deepEqual(compareInventories(before, after), [{ category: 'broken', route: ROUTE, detail: 'missing file /diagram.svg' }])
  assert.deepEqual(compareInventories(before, before), [])
})

test('a page, an anchor or a file that is no longer published is lost', () => {
  const published = site('<h2 id="a">A</h2><h2 id="b">B</h2>', { '/ocpi/2.3.0/old.html': { redirect: '/x.html' } })
  published.assets.push('/api/2.3.0/openapi.yaml', '/_/css/site.css')
  const candidate = site('<h2 id="a">Another title</h2>')
  const lost = [`${ROUTE}#b`, '/ocpi/2.3.0/old.html', '/api/2.3.0/openapi.yaml']
  assert.deepEqual(lostAddresses(published, candidate), lost)
  assert.deepEqual(lostAddresses(published, published), [])
  const moved = { ...published, pages: { ...published.pages, [ROUTE]: { redirect: '/x.html' } } }
  assert.deepEqual(lostAddresses(published, moved), [`${ROUTE}#a`, `${ROUTE}#b`])
  assert.deepEqual(compareWithList(lost, `# Merged into A\n${ROUTE}#b\n\n/gone.html\n`), { unlisted: lost.slice(1), outdated: ['/gone.html'] })
})

test('references outside the article are checked', () => {
  const page = inventoryPage('<head><link rel="stylesheet" href="/a.css"></head><nav><a href="/b.html">b</a></nav><article class="doc"></article><script src="/c.js"></script>', ROUTE)
  assert.deepEqual(brokenReferences({ pages: { [ROUTE]: page }, assets: [] }), ['/a.css', '/b.html', '/c.js'].map((file) => `${ROUTE}: missing file ${file}`))
})

test('a redirect page records its target', () => {
  const page = inventoryPage('<meta http-equiv="refresh" content="0; url=2.3.0/">', '/api/index.html')
  assert.deepEqual(page, { redirect: '/api/2.3.0/index.html' })
})
