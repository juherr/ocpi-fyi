// Repairs links of the official sources that work on GitHub or in the official PDF, but not on a site with one page per file.

function headingText(markdown) {
  return markdown
    .replace(/\s+#+\s*$/, '')
    .replace(/<[^>]+>/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*]/g, '')
    .replace(/(^|\s)(__?)([^_]+)\2(?=\s|$)/g, '$1$3')
    .trim()
}

// GitHub numbers repeated headings: `post-method`, `post-method-1`.
function createGithubSlugger() {
  const used = new Set()
  return (heading) => {
    const base = headingText(heading)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
      .replace(/\s/g, '-')
    let slug = base
    for (let count = 1; used.has(slug); count += 1) slug = `${base}-${count}`
    used.add(slug)
    return slug
  }
}

// A separate block keeps the identifier that the site already gives to the heading.
function anchorBlock(id) {
  return ['', '++++', `<a id="${id}"></a>`, '++++', '']
}

function definedAnchors(content) {
  return new Set(
    [...content.matchAll(/\[\[([A-Za-z_:][\w:.-]*)(?:,[^\]]*)?\]\]|^\[#([\w:.-]+)[^\]]*\]\s*$/gm)].map((match) => match[1] || match[2])
  )
}

function indexAnchors(contents) {
  return new Map(Object.entries(contents).map(([fileName, content]) => [fileName, definedAnchors(content)]))
}

// The PDF is one document, so its sources can refer to an anchor of another file without naming that file.
// Only a reference that has no target is changed, and only when a single other file defines the anchor.
function qualifyReferences(content, fileName, anchorsByFile) {
  return content.replace(/<<(?:([\w-]+\.asciidoc)?#)?([\w:.-]+)(?=[,>])/g, (reference, targetFile, id) => {
    const target = targetFile || fileName
    if (!anchorsByFile.has(target) || anchorsByFile.get(target).has(id)) return reference
    const owners = [...anchorsByFile].filter(([, anchors]) => anchors.has(id)).map(([owner]) => owner)
    return owners.length === 1 ? `<<${owners[0]}#${id}` : reference
  })
}

module.exports = { anchorBlock, createGithubSlugger, indexAnchors, qualifyReferences }
