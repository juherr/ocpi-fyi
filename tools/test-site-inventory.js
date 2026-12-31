'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const { brokenReferences, compareInventories, inventoryPage } = require('./site-inventory')

const ROUTE = '/ocpi/2.3.0/spec/types.html'

function site(article, extra = {}) {
  const html = `<html><head><title>Types</title></head><body><nav><a href="/x.html">Menu</a></nav><article class="doc">${article}</article></body></html>`
  return { pages: { [ROUTE]: inventoryPage(html, ROUTE), ...extra }, assets: [] }
}

function categories(before, after) {
  return compareInventories(site(before), site(after)).map(({ category }) => category)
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
  assert.deepEqual(categories('<pre>a  b</pre>', '<pre>a b</pre>'), ['code'])
  assert.deepEqual(categories('<p>one two</p>', '<p>one</p>'), ['text'])
  assert.deepEqual(categories('<img src="a.svg">', ''), ['images'])
  assert.deepEqual(compareInventories(site(''), { pages: {}, assets: [] })[0].category, 'route')
})

test('broken references are missing files and missing anchors', () => {
  const inventory = site('<a href="#here">a</a><a href="#gone">b</a><a href="gone.html">c</a><a href="https://example.org/x#y">d</a><p id="here"></p>')
  inventory.assets.push('/x.html')
  assert.deepEqual(brokenReferences(inventory), [
    `${ROUTE}: missing anchor ${ROUTE}#gone`,
    `${ROUTE}: missing file /ocpi/2.3.0/spec/gone.html`
  ])
})

test('a redirect page records its target', () => {
  const page = inventoryPage('<meta http-equiv="refresh" content="0; url=2.3.0/">', '/api/index.html')
  assert.deepEqual(page, { redirect: '/api/2.3.0/index.html' })
})
