// Repairs links of the official sources that work on GitHub or in the official PDF, but not on a site with one page per file.

const { default: GithubSlugger } = require('github-slugger')

// GitHub makes the anchor from the displayed text. This handles the markup of the 2.1.1 headings:
// closing #, HTML tags, links, code, and emphasis with * or _.
function headingText(markdown) {
  return markdown
    .replace(/\s+#+\s*$/, '')
    .replace(/<[^>]+>/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[`*]/g, '')
    .replace(/(?<![\p{L}\p{N}_])(__?)(?=[^\s_])(.*?[^\s_])\1(?![\p{L}\p{N}_])/gu, '$2')
    .trim()
}

// Repeated headings are numbered: `post-method`, `post-method-1`.
function createGithubSlugger() {
  const slugger = new GithubSlugger()
  return (heading) => slugger.slug(headingText(heading))
}

// A separate block keeps the identifier that the site already gives to the heading.
function anchorBlock(id) {
  return ['', '++++', `<a id="${id}"></a>`, '++++', '']
}

// Applies `transform` to the lines that AsciiDoc interprets. Comments, and listing, literal and passthrough
// blocks, keep their text.
function mapInterpretedLines(content, transform) {
  let fence = null
  let verbatimParagraph = false
  return content
    .split('\n')
    .map((line) => {
      const text = line.trimEnd()
      if (fence) {
        if (text === fence) fence = null
        return line
      }
      if (/^(-{4,}|\.{4,}|\/{4,}|\+{4,}|```\S*)$/.test(text)) {
        fence = text.startsWith('```') ? '```' : text
        verbatimParagraph = false
        return line
      }
      if (/^\[(source|listing|literal)\b[^\]]*\]$/.test(text)) {
        verbatimParagraph = true
        return line
      }
      if (!text) verbatimParagraph = false
      if (verbatimParagraph || /^\/\/(?!\/)/.test(text)) return line
      return transform(line)
    })
    .join('\n')
}

function definedAnchors(content) {
  const anchors = new Set()
  mapInterpretedLines(content, (line) => {
    for (const match of line.matchAll(/(?<!\\)\[\[([A-Za-z_:][\w:.-]*)(?:,[^\]]*)?\]\]|^\[#([\w:.-]+)[^\]]*\]\s*$/g)) {
      anchors.add(match[1] || match[2])
    }
    return line
  })
  return anchors
}

function indexAnchors(contents) {
  return new Map(Object.entries(contents).map(([fileName, content]) => [fileName, definedAnchors(content)]))
}

// The PDF is one document, so its sources can refer to an anchor of another file without naming that file.
// Only a reference that has no target is changed, and only when a single other file defines the anchor.
function qualifyReferences(content, fileName, anchorsByFile) {
  const qualify = (reference, targetFile, id) => {
    const target = targetFile || fileName
    if (!anchorsByFile.has(target) || anchorsByFile.get(target).has(id)) return reference
    const owners = [...anchorsByFile].filter(([, anchors]) => anchors.has(id)).map(([owner]) => owner)
    return owners.length === 1 ? `<<${owners[0]}#${id}` : reference
  }
  return mapInterpretedLines(content, (line) => line.replace(/(?<!\\)<<(?:([\w-]+\.asciidoc)?#)?([\w:.-]+)(?=[,>])/g, qualify))
}

module.exports = { anchorBlock, createGithubSlugger, indexAnchors, qualifyReferences }
