'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const { createGithubSlugger, indexAnchors, qualifyReferences } = require('./spec-links')

test('headings get the anchors that GitHub gives them', () => {
  const slug = createGithubSlugger()
  assert.equal(slug('1.2 DateTime *type*'), '12-datetime-type')
  assert.equal(slug('2.1.1 __GET__ Method'), '211-get-method')
  assert.equal(slug('3. [Token](mod_tokens.md) Object'), '3-token-object')
  assert.equal(slug('CDRs & Sessions'), 'cdrs--sessions')
  assert.equal(slug('Client owned_object'), 'client-owned_object')
})

test('repeated headings are numbered', () => {
  const slug = createGithubSlugger()
  assert.deepEqual([slug('Example'), slug('Example'), slug('Example')], ['example', 'example-1', 'example-2'])
})

const sources = {
  'types.asciidoc': '[[types_url_type]]\n=== URL\n[[shared]]\n',
  'tokens.asciidoc': '[#tokens_contract]\n=== Contract\n[[shared]]\n',
  'cdrs.asciidoc': '[[cdrs_module]]\n== CDRs\n'
}
const qualify = (content) => qualifyReferences(content, 'cdrs.asciidoc', indexAnchors(sources))

test('a reference without a target gets the only file that defines its anchor', () => {
  assert.equal(qualify('<<types_url_type,URL>>'), '<<types.asciidoc#types_url_type,URL>>')
  assert.equal(qualify('<<types.asciidoc#tokens_contract,Contract>>'), '<<tokens.asciidoc#tokens_contract,Contract>>')
})

test('valid, ambiguous and unknown references do not change', () => {
  for (const reference of ['<<cdrs_module,CDRs>>', '<<types.asciidoc#types_url_type>>', '<<shared,Shared>>', '<<unknown,Unknown>>', '<<other.asciidoc#cdrs_module,CDRs>>']) {
    assert.equal(qualify(reference), reference)
  }
})
