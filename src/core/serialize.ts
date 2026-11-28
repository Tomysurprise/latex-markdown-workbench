import { anchor } from './anchor'
import { encodeMetadata } from './metadata'
import { macroLatex } from './macros'
import { standaloneEnvironments, type Document, type Macro, type Node, type Options } from './model'

const backtick = String.fromCharCode(96)
function fence(value: string, language = '') {
  let width = 3
  for (const match of value.matchAll(/~+/g)) width = Math.max(width, match[0].length + 1)
  const mark = '~'.repeat(width)
  return mark + language.replace(/[\r\n]/g, ' ') + '\n' + value + '\n' + mark
}
function markdownCode(value: string) {
  let width = 1
  for (const match of value.matchAll(/\x60+/g)) width = Math.max(width, match[0].length + 1)
  const mark = backtick.repeat(width)
  const pad = value.startsWith(backtick) || value.endsWith(backtick)
    || (value.startsWith(' ') && value.endsWith(' ') && value.trim()) ? ' ' : ''
  return mark + pad + value + pad + mark
}
function markdownText(value: string) {
  return value.replace(/[\\\x60*_{}[\]()<>#+.!|$~\-=]/g, char => '\\' + char)
}
function destination(value: string, title?: string) {
  const url = '<' + value.replace(/\\/g, '%5C').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/[\r\n]/g, '') + '>'
  return '(' + url + (title ? ' "' + title.replace(/["\\]/g, char => '\\' + char).replace(/[\r\n]+/g, ' ') + '"' : '') + ')'
}
function hasEvenSlashes(value: string, index: number) {
  let start = index
  while (value[start - 1] === '\\') start--
  return (index - start) % 2 === 0
}

export function serializeMarkdown(document: Document, options: Options, macros: Macro[]): string {
  function blocks(nodes: Node[]): string { return nodes.map(render).filter(Boolean).join('\n\n') }
  function render(node: Node): string {
    const value = node.value ?? ''
    const children = node.children ?? []
    const inline = () => children.map(render).join('')
    switch (node.kind) {
      case 'text': return markdownText(value)
      case 'paragraph': return inline().trim()
      case 'heading': return '#'.repeat(node.depth ?? 1) + ' ' + inline().trim()
      case 'bold': return '**' + inline().trim() + '**'
      case 'italic': return '*' + inline().trim() + '*'
      case 'strike': return '~~' + inline().trim() + '~~'
      case 'link': return '[' + inline() + ']' + destination(node.url ?? '', node.title)
      case 'image': return '![' + markdownText(value) + ']' + destination(node.url ?? '', node.options !== undefined ? 'lm:graphics:' + node.options : node.title)
      case 'quote': return blocks(children).split('\n').map(line => '> ' + line).join('\n')
      case 'rule': return '---'
      case 'break': return '  \n'
      case 'inlineCode': return markdownCode(value)
      case 'code': return fence(value, node.language)
      case 'definition': return value
      case 'raw':
        if (node.format === 'markdown') return value
        return node.block ? fence(value, 'lm-tex') : '[' + markdownCode(value) + ']' + destination('#lm-tex', encodeMetadata('tex', value))
      case 'reference': {
        const type = node.refType ?? 'ref'
        if (!node.refResolved) return '[' + markdownCode('\\' + type + '{' + value + '}') + ']' + destination('#lm-unresolved', encodeMetadata(type, value))
        const label = type === 'eqref' ? '(' + value + ')' : value
        return '[' + markdownText(label) + ']' + destination('#' + anchor(value), 'lm:' + type)
      }
      case 'math': {
        let style = options.delimiters === 'preserve' ? node.delimiter ?? 'dollar' : options.delimiters
        // A delimiter that occurs unescaped in the payload would change the formula on re-import.
        const dollarCollision = Array.from(value.matchAll(node.block ? /\$\$/g : /\$/g)).some(match => hasEvenSlashes(value, match.index))
        const closingSlash = node.block ? '\\]' : '\\)'
        const slashCollision = value.includes(closingSlash)
        const ambiguousNumeric = !node.block && /^\d/.test(value) && !/[+*/=^_\\<>−-]/.test(value)
        if (style === 'dollar' && (dollarCollision || ambiguousNumeric) && !slashCollision) style = 'slash'
        if (style === 'slash' && slashCollision && !dollarCollision) style = 'dollar'
        const anchors = node.block ? (node.labels ?? []).map(label => '<a id="' + anchor(label) + '"></a>\n\n').join('') : ''
        if (node.block) return anchors + (style === 'slash' ? '\\[\n' + value + '\n\\]' : '$$\n' + value + '\n$$')
        return style === 'slash' ? '\\(' + value + '\\)' : '$' + value + '$'
      }
      case 'list': return children.map((item, index) => {
        const prefix = node.ordered ? ((node.start ?? 1) + index) + '. ' : '- '
        const content = (item.checked === undefined ? '' : item.checked ? '[x] ' : '[ ] ') + blocks(item.children ?? [])
        return content.split('\n').map((line, lineIndex) => lineIndex === 0 ? prefix + line : line ? ' '.repeat(prefix.length) + line : '').join('\n')
      }).join('\n')
      case 'table': {
        const columns = children[0]?.children?.length ?? 0
        if (!columns) return ''
        const rows = children.map(row => '| ' + (row.children ?? []).map(cell => render(cell).replace(/\r?\n/g, ' ').trim()).join(' | ') + ' |')
        const divider = Array.from({ length: columns }, (_, index) => {
          const align = node.align?.[index]
          return align === 'center' ? ':---:' : align === 'right' ? '---:' : align === 'left' ? ':---' : '---'
        })
        rows.splice(1, 0, '| ' + divider.join(' | ') + ' |')
        return rows.join('\n')
      }
      default: return inline()
    }
  }

  const header = [
    ...(document.metadata.documentClass ? [encodeMetadata('class', document.metadata.documentClass)] : []),
    ...document.metadata.preamble.map(value => encodeMetadata('preamble', value)),
    ...macros.map(macro => encodeMetadata('macro', macro.raw ?? '\\def' + macro.name
      + Array.from({ length: macro.args }, (_, index) => '#' + (index + 1)).join('') + '{' + macro.body + '}')),
  ]
  return [...header, blocks(document.nodes)].filter(Boolean).join('\n\n')
}

const textEscapes: Record<string, string> = {
  '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
  '<': '\\textless{}', '>': '\\textgreater{}',
}
export function escapeLatex(value: string) {
  return value.replace(/[\\{}$&#%_~^<>]/g, char => textEscapes[char] ?? '\\' + char)
}
function latexUrl(value: string) {
  return value.replace(/\\/g, '%5C').replace(/[{}\r\n]/g, char => encodeURIComponent(char))
    .replace(/[%#&]/g, char => '\\' + char)
}
function verb(value: string) {
  const delimiter = '|!+/;:?,@*~'.split('').find(char => !value.includes(char))
  return delimiter && !/[\r\n]/.test(value) ? '\\verb' + delimiter + value + delimiter : '\\texttt{' + escapeLatex(value) + '}'
}

export function serializeLatex(document: Document, options: Options, macros: Macro[]): string {
  const packages = new Set<string>()
  let orderedDepth = 0
  const blocks = (nodes: Node[]) => nodes.map(render).filter(Boolean).join('\n\n')
  function render(node: Node): string {
    const value = node.value ?? ''
    const children = node.children ?? []
    const inline = () => children.map(render).join('')
    switch (node.kind) {
      case 'text': return escapeLatex(value)
      case 'paragraph': return inline().trim()
      case 'heading': return '\\' + (['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'][Math.min((node.depth ?? 1) - 1, 4)]) + '{' + inline().trim() + '}'
      case 'bold': return '\\textbf{' + inline() + '}'
      case 'italic': return '\\emph{' + inline() + '}'
      case 'strike': packages.add('ulem'); return '\\sout{' + inline() + '}'
      case 'link': packages.add('hyperref'); return '\\href{' + latexUrl(node.url ?? '') + '}{' + inline() + '}'
      case 'image': {
        packages.add('graphicx')
        const path = node.url ?? ''
        if (/[\\%#{}$\r\n]/.test(path) || /^(?:[a-z]+:|\/\/)/i.test(path)) {
          return comment(node.source?.raw ?? path)
        }
        return '\\includegraphics' + (node.options !== undefined ? '[' + node.options + ']' : '') + '{' + path + '}'
      }
      case 'quote': return '\\begin{quote}\n' + blocks(children) + '\n\\end{quote}'
      case 'rule': return '\\rule{\\linewidth}{0.4pt}'
      case 'break': return '\\\\\n'
      case 'inlineCode': return verb(value)
      case 'code':
        if (value.includes('\\end{verbatim}')) return '\\begin{quote}\\ttfamily\n' + value.split('\n').map(line => escapeLatex(line) + '\\par').join('\n') + '\n\\end{quote}'
        return '\\begin{verbatim}\n' + value + '\n\\end{verbatim}'
      case 'definition': return ''
      case 'raw':
        if (node.format === 'latex') return value.startsWith('%') ? value + '\n' : value
        return comment(value)
      case 'reference':
        if (node.refType === 'eqref') packages.add('amsmath')
        if (/[\\{}%#\r\n]/.test(value)) return comment(node.source?.raw ?? value)
        return '\\' + (node.refType ?? 'ref') + '{' + value + '}'
      case 'math': {
        packages.add('amsmath')
        if (/\\(?:mathbb|mathfrak|varnothing|square|blacksquare|leqslant|geqslant)\b/.test(value)) packages.add('amssymb')
        const environment = node.environment ?? /^\\begin\{([^}]+)\}/.exec(value)?.[1]
        if (environment && standaloneEnvironments.has(environment)) return value
        if (!node.block) return '\\(' + value + '\\)'
        if (node.labels?.length) return '\\begin{equation}\n' + value + '\n\\end{equation}'
        return '\\[\n' + value + '\n\\]'
      }
      case 'list': {
        const environment = node.ordered ? 'enumerate' : 'itemize'
        if (node.ordered) orderedDepth++
        const counter = ['enumi', 'enumii', 'enumiii', 'enumiv'][orderedDepth - 1]
        const start = counter && node.ordered && node.start !== undefined && node.start !== 1 ? '\\setcounter{' + counter + '}{' + (node.start - 1) + '}\n' : ''
        const items = children.map(item => {
          if (item.checked !== undefined) packages.add('amssymb')
          const checkbox = item.checked === undefined ? '' : item.checked ? '[$\\boxtimes$]' : '[$\\square$]'
          return '\\item' + checkbox + ' ' + blocks(item.children ?? [])
        })
        if (node.ordered) orderedDepth--
        return '\\begin{' + environment + '}\n' + start + items.join('\n') + '\n\\end{' + environment + '}'
      }
      case 'table': {
        const columns = children[0]?.children?.length ?? 0
        if (!columns) return ''
        const design = Array.from({ length: columns }, (_, index) => node.align?.[index]?.[0] ?? 'l').join('')
        const rows = children.map(row => (row.children ?? []).map(cell => render(cell).replace(/\r?\n/g, ' ').trim()).join(' & '))
        return '\\begin{tabular}{' + design + '}\n' + rows.join(' \\\\\n') + '\n\\end{tabular}'
      }
      default: return inline()
    }
  }

  const body = blocks(document.nodes)
  const definitions = macros.map(macroLatex)
  if (options.latexMode === 'fragment') return [...definitions, body].filter(Boolean).join('\n\n')
  const preamble = document.metadata.preamble
  const included = new Set(preamble.flatMap(line => /^\\usepackage(?:\[[^\]]*\])?\{([^}]+)\}/.exec(line)?.[1].split(',').map(item => item.trim()) ?? []))
  const allTex = [body, ...definitions, ...preamble].join('\n')
  if (/\\(?:mathbb|mathfrak|varnothing|square|blacksquare)\b/.test(allTex)) packages.add('amssymb')
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(allTex)) packages.add('ctex')
  const requestedClass = document.metadata.documentClass ?? '{article}'
  const documentClass = /^(?:\[[^\]\r\n]*\])?\{[\w-]+\}$/.test(requestedClass) ? requestedClass : '{article}'
  const required = [...packages].filter(name => !included.has(name)).sort((a, b) => Number(a === 'hyperref') - Number(b === 'hyperref'))
    .map(name => name === 'ulem' ? '\\usepackage[normalem]{ulem}' : '\\usepackage{' + name + '}')
  return ['\\documentclass' + documentClass, ...required, ...preamble, ...definitions, '\\begin{document}', body, '\\end{document}', ''].join('\n')
}

function comment(value: string) {
  return '\n' + value.split(/\r?\n/).map(line => '% lm-md ' + line + '\n').join('')
}
