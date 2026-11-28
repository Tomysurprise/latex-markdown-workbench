import { parseLatex } from './latex'
import { parseMarkdown } from './markdown'
import { mergeMacros } from './macros'
import { defaults, note, numberedEnvironments, walk, type Document, type Options } from './model'
import { serializeLatex, serializeMarkdown } from './serialize'

export function analyze(document: Document, options: Options) {
  const nodes = [...walk(document.nodes)]
  const labels = new Set<string>()
  for (const node of nodes) {
    if (node.kind === 'math' && !node.environment) node.environment = /^\\begin\{([^}]+)\}/.exec(node.value ?? '')?.[1]
    for (const label of node.labels ?? []) {
      if (labels.has(label)) note(document, 'duplicate-label', label, node.source)
      if (!node.block) note(document, 'inline-label', label, node.source)
      labels.add(label)
    }
  }
  let references = 0
  let resolved = 0
  for (const node of nodes) {
    const check = (label: string) => {
      references++
      const found = labels.has(label)
      if (found) resolved++
      else note(document, 'missing-reference', label, node.source)
      return found
    }
    if (node.kind === 'reference') node.refResolved = check(node.value ?? '')
    for (const reference of node.references ?? []) check(reference.label)
    if (options.from === 'markdown' && node.kind === 'heading' && (node.depth ?? 1) > 5) note(document, 'heading-depth', '6 → 5', node.source)
    if (options.from === 'markdown' && node.kind === 'image' && /[\\%#{}$\r\n]|^(?:[a-z]+:|\/\/)/i.test(node.url ?? '')) {
      note(document, 'image-path-preserved', node.url ?? '', node.source)
    }
    if (options.from === 'markdown' && node.kind === 'code' && node.value?.includes('\\end{verbatim}')) note(document, 'code-fallback', '', node.source)
  }
  return {
    nodes: nodes.length, inline: nodes.filter(node => node.kind === 'math' && !node.block).length,
    block: nodes.filter(node => node.kind === 'math' && node.block).length,
    raw: nodes.filter(node => node.kind === 'raw').length,
    labels: labels.size,
    references, resolved,
    numbered: nodes.filter(node => node.kind === 'math' && (numberedEnvironments.has(node.environment ?? '') || node.tags?.length)).length,
  }
}

export function convert(source: string, settings: Partial<Options> = {}) {
  const options = { ...defaults, ...settings }
  const document = options.from === 'latex'
    ? parseLatex(source, options.scope, options.macros.map(macro => macro.name))
    : parseMarkdown(source)
  const macros = mergeMacros(document, options.macros)
  const definitions = [...document.macros, ...macros.filter(macro => macro.source === 'manual')]
  const statistics = analyze(document, options)
  const output = !source.trim() ? '' : options.from === 'latex'
    ? serializeMarkdown(document, options, definitions)
    : serializeLatex(document, options, definitions)
  return { document, macros, output, statistics }
}
export type Conversion = ReturnType<typeof convert>
