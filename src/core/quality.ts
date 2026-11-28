import { diffLines } from 'diff'
import katex from 'katex'
import { convert, type Conversion } from './convert'
import { argument } from './macros'
import { numberedEnvironments, walk, type Diagnostic, type Macro, type Node, type Options } from './model'

export interface RenderedFormula { html?: string; error?: string }
export interface Change { kind: 'add' | 'remove' | 'same'; text: string }
export interface Preview { nodes: Node[]; formulas: RenderedFormula[] }
export interface Report {
  conversion: Conversion
  preview: Preview
  diagnostics: Diagnostic[]
  outputStatistics: Conversion['statistics']
  changes?: Change[]
  inputLength: number
  outputLength: number
  risk: boolean
  rendered: number
  renderFailures: number
}

function previewSource(value: string) {
  // KaTeX renders the math but does not implement TeX's document cross-referencing.
  let output = ''
  let cursor = 0
  const commands = /\\(?:[a-zA-Z]+|[^a-zA-Z])|%[^\n]*/g
  for (const match of value.matchAll(commands)) {
    if (!['\\label', '\\ref', '\\eqref'].includes(match[0]) || match.index < cursor) continue
    const label = argument(value, match.index + match[0].length)
    if (!label) continue
    output += value.slice(cursor, match.index)
    if (match[0] !== '\\label') output += '\\text{?}'
    cursor = label.end
  }
  output += value.slice(cursor)
  return output.replace(/^\\begin\{multline\*?\}([\s\S]*)\\end\{multline\*?\}$/, '\\begin{gathered}$1\\end{gathered}')
}
function macroConfig(macros: Macro[]) {
  return Object.fromEntries(macros.filter(macro => macro.optional === undefined && /^\\[a-zA-Z]+$/.test(macro.name))
    .map(macro => [macro.name, macro.body]))
}

export function renderFormula(node: Node, macros: Macro[]): RenderedFormula {
  try {
    return { html: katex.renderToString(previewSource(node.value ?? ''), {
      displayMode: !!node.block, throwOnError: true, trust: false, strict: 'ignore',
      macros: macroConfig(macros), maxExpand: 300, maxSize: 30, output: 'htmlAndMathml',
    }) }
  } catch (error) { return { error: error instanceof Error ? error.message : String(error) } }
}

function mathPayload(value: string) {
  return value.replace(/^\s*\\begin\{equation\}\s*|\s*\\end\{equation\}\s*$/g, '').trim()
}
function signature(nodes: Node[], kind: Node['kind'], value: (node: Node) => unknown) {
  return JSON.stringify([...walk(nodes)].filter(node => node.kind === kind).map(value))
}

export function reportConversion(source: string, options: Options, editedOutput?: string): Report {
  const conversion = convert(source, options)
  const output = editedOutput ?? conversion.output
  const target = convert(output, { ...options, scope: 'document', from: options.from === 'latex' ? 'markdown' : 'latex', macros: [] })
  const diagnostics = [...conversion.document.diagnostics]
  const inputNodes = conversion.document.nodes
  const outputNodes = target.document.nodes
  const summary = conversion.statistics
  const outputSummary = target.statistics
  function flag(code: string, detail = '') {
    diagnostics.push({ code, detail, severity: 'warning', stage: 'quality' })
  }
  if (summary.inline !== outputSummary.inline || summary.block !== outputSummary.block) {
    flag('formula-count', (summary.inline + summary.block) + ' → ' + (outputSummary.inline + outputSummary.block))
  }
  if (signature(inputNodes, 'math', node => mathPayload(node.value ?? '')) !== signature(outputNodes, 'math', node => mathPayload(node.value ?? ''))) flag('formula-content')
  if (summary.numbered !== outputSummary.numbered || signature(inputNodes, 'math', node => [node.labels, node.tags]) !== signature(outputNodes, 'math', node => [node.labels, node.tags])) flag('numbering-change')
  if (signature(inputNodes, 'reference', node => [node.refType, node.value]) !== signature(outputNodes, 'reference', node => [node.refType, node.value])
    || signature(inputNodes, 'math', node => node.references) !== signature(outputNodes, 'math', node => node.references)) flag('reference-change')
  if (signature(inputNodes, 'image', node => node.url) !== signature(outputNodes, 'image', node => node.url)) flag('image-change')
  if (signature(inputNodes, 'table', node => node.children?.map(row => row.children?.length)) !== signature(outputNodes, 'table', node => node.children?.map(row => row.children?.length))) flag('table-change')
  if (signature(inputNodes, 'heading', node => node.depth) !== signature(outputNodes, 'heading', node => node.depth)) flag('heading-change')
  if (signature(inputNodes, 'list', node => [node.ordered, node.start ?? 1]) !== signature(outputNodes, 'list', node => [node.ordered, node.start ?? 1])) flag('list-change')
  if (outputSummary.raw < summary.raw) flag('raw-change')
  if (target.document.diagnostics.some(item => item.severity === 'error')) flag('output-parse')
  if ([...walk(inputNodes)].some(node => node.kind === 'math' && numberedEnvironments.has(node.environment ?? '') && !node.tags?.length) && options.from === 'latex') {
    diagnostics.push({ code: 'automatic-numbering', detail: '', severity: 'info', stage: 'quality' })
  }
  const math = [...walk(inputNodes)].filter(node => node.kind === 'math')
  const cache = new Map<string, RenderedFormula>()
  const activeMacros = editedOutput === undefined ? conversion.macros : [...target.macros, ...options.macros]
  function cached(node: Node) {
    const key = (node.block ? 'block:' : 'inline:') + node.value
    const existing = cache.get(key)
    if (existing) return existing
    const rendered = renderFormula(node, activeMacros)
    cache.set(key, rendered)
    return rendered
  }
  for (const node of math) {
    const rendered = cached(node)
    if (rendered.error) diagnostics.push({ code: 'render-error', detail: rendered.error, severity: 'error', source: node.source, stage: 'rendering' })
  }
  // Preview reflects the actual output, including edits and any serialization fallback.
  const formulas = [...walk(outputNodes)].filter(node => node.kind === 'math').map(cached)
  if (formulas.some(formula => formula.error) && !diagnostics.some(item => item.stage === 'rendering')) {
    diagnostics.push({ code: 'render-error', detail: formulas.find(formula => formula.error)?.error ?? '', severity: 'error', stage: 'rendering' })
  }
  const changes = diffLines(source, output, { timeout: 150, maxEditLength: 4000 })
    ?.map(item => ({ kind: item.added ? 'add' as const : item.removed ? 'remove' as const : 'same' as const, text: item.value }))
  return {
    conversion, preview: { nodes: outputNodes, formulas }, diagnostics, outputStatistics: outputSummary, changes,
    inputLength: source.length, outputLength: output.length,
    risk: summary.raw > 0 || diagnostics.some(item => item.stage !== 'rendering' && item.severity !== 'info'),
    rendered: formulas.filter(formula => formula.html).length, renderFailures: formulas.filter(formula => formula.error).length,
  }
}
