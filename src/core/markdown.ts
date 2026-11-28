import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import type { Root, RootContent } from 'mdast'
import { createDocument, locations, note, type Node } from './model'
import { decodeMetadata, mathNode } from './metadata'
import { extractMacro } from './macros'

const parser = unified().use(remarkParse).use(remarkGfm)
const marker = '\uE190'
type Syntax = Root | RootContent
type Span = { start: number; end: number; soft?: boolean }
function offsets(node: Syntax): Span {
  return { start: node.position?.start.offset ?? 0, end: node.position?.end.offset ?? 0 }
}
function escaped(source: string, index: number) {
  let start = index
  while (source[start - 1] === '\\') start--
  return (index - start) % 2 !== 0
}

export function parseMarkdown(source: string) {
  const document = createDocument('markdown', source)
  const locate = locations(source)
  const preliminary = parser.parse(source)
  const protectedSpans: Span[] = []
  function protect(node: Syntax) {
    if (['code', 'inlineCode', 'html', 'definition', 'image', 'imageReference'].includes(node.type)) {
      protectedSpans.push(offsets(node))
      return
    }
    if ('children' in node) {
      for (const child of node.children) protect(child)
      if (node.type === 'link' || node.type === 'linkReference') {
        if (node.children.length === 1 && offsets(node.children[0]).start === offsets(node).start) {
          protectedSpans.push({ ...offsets(node), soft: node.type === 'link' && !source.slice(offsets(node).start, offsets(node).end).startsWith('<') })
        } else {
          const last = node.children.at(-1)
          if (last) protectedSpans.push({ start: offsets(last).end, end: offsets(node).end })
        }
      }
    }
  }
  protect(preliminary)
  protectedSpans.sort((first, second) => first.start - second.start)
  const formulas: (Span & { math: Node })[] = []
  // Mask complete formulas before building the final Markdown tree. Offsets stay aligned
  // and TeX punctuation cannot become Markdown emphasis, links, or table separators.
  const tokens = /\$\$?|\\[()[\]]/g
  let protectedIndex = 0
  for (let token = tokens.exec(source); token; token = tokens.exec(source)) {
    const start = token.index
    const open = token[0]
    while (protectedSpans[protectedIndex]?.end <= start) protectedIndex++
    const nextProtected = protectedSpans[protectedIndex]
    if (nextProtected?.start <= start || escaped(source, start)) continue
    const block = open === '$$' || open === '\\['
    const slash = open.startsWith('\\')
    const close = open === '\\[' ? '\\]' : open === '\\(' ? '\\)' : open
    const contentStart = start + open.length
    const first = source[contentStart] ?? ''
    const lineEnd = source.indexOf('\n', contentStart)
    let barrier = protectedIndex
    while (protectedSpans[barrier]?.soft) barrier++
    const limit = Math.min(block || lineEnd < 0 ? source.length : lineEnd, protectedSpans[barrier]?.start ?? source.length)
    const suspicious = (end: number, code: string) => note(document, code, open, locate(start, end))
    if (open === '\\]' || open === '\\)') {
      suspicious(contentStart, 'unmatched-delimiter')
      continue
    }
    const numeric = /^\d/.test(first)
    if (open === '$' && (!first || /\s/.test(first))) {
      suspicious(contentStart, 'unmatched-delimiter')
      continue
    }
    let end = source.indexOf(close, contentStart)
    while (end >= 0 && end < limit && (escaped(source, end) || (!slash && source[end - 1] === '$') || (!slash && source[end + close.length] === '$'))) {
      const next = end + close.length
      if (!slash && close === '$' && source[next] === '$' && !escaped(source, end)) {
        end = -1
        break
      }
      end = source.indexOf(close, next)
    }
    const value = end >= 0 && end < limit ? source.slice(contentStart, end).trim() : ''
    if (!value || (open === '$' && (/\s/.test(source[end - 1]) || /^\d/.test(source[end + 1] ?? '')))) {
      suspicious(contentStart, open === '$' && (numeric || value) ? 'ambiguous-dollar' : 'unmatched-delimiter')
      continue
    }
    const finish = end + close.length
    // A suspect standalone currency amount inside a candidate is a reason to leave both dollars literal.
    if (open === '$' && (/\b(?:USD|EUR|CNY)\b/i.test(value) || numeric && !/[+*/=^_\\<>−-]/.test(value))) {
      suspicious(finish, 'ambiguous-dollar')
      tokens.lastIndex = finish
      continue
    }
    formulas.push({ start, end: finish, math: mathNode(document, value, block, locate(start, finish), slash ? 'slash' : 'dollar') })
    tokens.lastIndex = finish
  }
  const pieces: string[] = []
  let cursor = 0
  for (const formula of formulas) {
    pieces.push(source.slice(cursor, formula.start), marker.repeat(formula.end - formula.start))
    cursor = formula.end
  }
  pieces.push(source.slice(cursor))
  const tree = formulas.length ? parser.parse(pieces.join('')) : preliminary
  const definitions = new Map(tree.children.flatMap(node => node.type === 'definition' ? [[node.identifier, node] as const] : []))
  let formulaIndex = 0
  function convert(ast: Syntax): Node[] {
    const { start, end } = offsets(ast)
    const loc = locate(start, end)
    const base = { source: loc }
    const childNodes = () => 'children' in ast ? ast.children.flatMap(convert) : []
    function raw(code = 'raw-markdown'): Node[] {
      note(document, code, ast.type, loc)
      return [{ ...base, kind: 'raw', format: 'markdown', value: loc.raw }]
    }
    switch (ast.type) {
      case 'root': return childNodes()
      case 'text': {
        while (formulas[formulaIndex]?.end <= start) formulaIndex++
        let textOffset = 0
        let sourceOffset = start
        const result: Node[] = []
        while (formulas[formulaIndex]?.start < end) {
          const formula = formulas[formulaIndex++]
          const at = ast.value.indexOf(marker.repeat(formula.end - formula.start), textOffset)
          if (at < 0) break
          if (at > textOffset) result.push({ kind: 'text', value: ast.value.slice(textOffset, at), source: locate(sourceOffset, formula.start) })
          result.push(formula.math)
          textOffset = at + formula.end - formula.start
          sourceOffset = formula.end
        }
        if (textOffset < ast.value.length) result.push({ kind: 'text', value: ast.value.slice(textOffset), source: locate(sourceOffset, end) })
        return result
      }
      case 'paragraph': {
        const children = childNodes()
        if (!children.some(node => node.kind === 'math' && node.block)) return [{ ...base, kind: 'paragraph', children }]
        const result: Node[] = []
        let pending: Node[] = []
        const flush = () => {
          if (pending.some(node => node.kind !== 'text' || node.value?.trim())) result.push({ ...base, kind: 'paragraph', children: pending })
          pending = []
        }
        for (const child of children) {
          if (child.kind === 'math' && child.block) { flush(); result.push(child) }
          else pending.push(child)
        }
        flush()
        return result
      }
      case 'heading': return [{ ...base, kind: 'heading', depth: ast.depth, children: childNodes() }]
      case 'strong': return [{ ...base, kind: 'bold', children: childNodes() }]
      case 'emphasis': return [{ ...base, kind: 'italic', children: childNodes() }]
      case 'delete': return [{ ...base, kind: 'strike', children: childNodes() }]
      case 'blockquote': return [{ ...base, kind: 'quote', children: childNodes() }]
      case 'thematicBreak': return [{ ...base, kind: 'rule' }]
      case 'break': return [{ ...base, kind: 'break' }]
      case 'list': return [{ ...base, kind: 'list', ordered: ast.ordered ?? false, start: ast.start ?? undefined, children: childNodes() }]
      case 'listItem': return [{ ...base, kind: 'item', checked: ast.checked ?? undefined, children: childNodes() }]
      case 'table': return [{ ...base, kind: 'table', align: ast.align ?? undefined, children: childNodes() }]
      case 'tableRow': return [{ ...base, kind: 'row', children: childNodes() }]
      case 'tableCell': return [{ ...base, kind: 'cell', children: childNodes() }]
      case 'link':
      case 'linkReference': {
        const target = ast.type === 'link' ? ast : definitions.get(ast.identifier)
        if (!target) return raw()
        const meta = decodeMetadata(target.title ?? '')
        if (target.url === '#lm-tex' && meta?.[0] === 'tex') {
          note(document, 'preserved-latex', '', loc)
          return [{ ...base, kind: 'raw', format: 'latex', value: meta[1] }]
        }
        if (target.url === '#lm-unresolved' && (meta?.[0] === 'ref' || meta?.[0] === 'eqref')) {
          return [{ ...base, kind: 'reference', value: meta[1], refType: meta[0] }]
        }
        if (/^lm:(?:eqref|ref)$/.test(target.title ?? '') && /^#lm-eq-(?:[0-9a-f]{2})+$/.test(target.url)) {
          const metadata = decodeMetadata('<!--lm:label:' + target.url.slice(7) + '-->')
          if (metadata) return [{ ...base, kind: 'reference', value: metadata[1], refType: target.title === 'lm:eqref' ? 'eqref' : 'ref' }]
        }
        return [{ ...base, kind: 'link', url: target.url, title: target.title ?? undefined, children: childNodes() }]
      }
      case 'image':
      case 'imageReference': {
        const target = ast.type === 'image' ? ast : definitions.get(ast.identifier)
        if (!target) return raw()
        const options = target.title?.startsWith('lm:graphics:') ? target.title.slice(12) : undefined
        return [{ ...base, kind: 'image', value: ast.alt ?? '', url: target.url, options, title: options === undefined ? target.title ?? undefined : undefined }]
      }
      case 'inlineCode': return [{ ...base, kind: 'inlineCode', value: ast.value }]
      case 'code': {
        if (ast.lang === 'lm-tex') {
          note(document, 'preserved-latex', '', loc)
          return [{ ...base, kind: 'raw', format: 'latex', block: true, value: ast.value }]
        }
        return [{ ...base, kind: 'code', value: ast.value, language: [ast.lang, ast.meta].filter(Boolean).join(' ') }]
      }
      case 'definition': return [{ ...base, kind: 'definition', value: loc.raw }]
      case 'html': {
        if (/^<a id="lm-eq-(?:[0-9a-f]{2})+"><\/a>$/.test(ast.value.trim())) return []
        const meta = decodeMetadata(ast.value)
        if (!meta) return raw()
        if (meta[0] === 'macro') {
          const macro = extractMacro(meta[1], loc)
          if (macro) { document.macros.push(macro); return [] }
        }
        if (meta[0] === 'preamble') {
          document.metadata.preamble.push(meta[1])
          return []
        }
        if (meta[0] === 'class') {
          document.metadata.documentClass = meta[1]
          return []
        }
        if (meta[0] === 'tex') {
          note(document, 'preserved-latex', '', loc)
          return [{ ...base, kind: 'raw', format: 'latex', value: meta[1] }]
        }
        if (meta[0] === 'ref' || meta[0] === 'eqref') {
          return [{ ...base, kind: 'reference', value: meta[1], refType: meta[0] }]
        }
        return raw()
      }
      default: return raw()
    }
  }
  document.nodes = convert(tree)
  return document
}
