export type Format = 'latex' | 'markdown'
export type Delimiter = 'dollar' | 'slash'
export type Severity = 'error' | 'warning' | 'info'
export interface Point { offset: number; line: number; column: number }
export interface Location { start: Point; end: Point; raw: string }
export interface Diagnostic {
  code: string
  severity: Severity
  detail: string
  source?: Location
  stage: 'conversion' | 'rendering' | 'quality'
}
export interface Macro {
  name: string
  args: number
  body: string
  source: 'imported' | 'manual'
  raw?: string
  optional?: string
  location?: Location
}
export type Kind = 'text' | 'paragraph' | 'heading' | 'bold' | 'italic' | 'strike' | 'list' | 'item'
  | 'link' | 'image' | 'table' | 'row' | 'cell' | 'math' | 'code' | 'inlineCode' | 'raw'
  | 'reference' | 'quote' | 'rule' | 'break' | 'definition'
export interface Node {
  kind: Kind
  source?: Location
  value?: string
  children?: Node[]
  depth?: number
  ordered?: boolean
  start?: number
  checked?: boolean
  url?: string
  title?: string
  options?: string
  align?: ('left' | 'center' | 'right' | null)[]
  block?: boolean
  delimiter?: Delimiter
  environment?: string
  labels?: string[]
  tags?: string[]
  references?: { type: 'ref' | 'eqref'; label: string }[]
  refType?: 'ref' | 'eqref'
  refResolved?: boolean
  format?: Format
  language?: string
}
export interface Document {
  format: Format
  source: string
  nodes: Node[]
  macros: Macro[]
  diagnostics: Diagnostic[]
  metadata: { documentClass?: string; preamble: string[] }
}
export interface Options {
  from: Format
  delimiters: Delimiter | 'preserve'
  latexMode: 'fragment' | 'document'
  scope: 'auto' | 'formula' | 'document'
  macros: Macro[]
}
export const defaults: Options = {
  from: 'latex', delimiters: 'dollar', latexMode: 'fragment', scope: 'auto', macros: [],
}
export function createDocument(format: Format, source: string): Document {
  return { format, source, nodes: [], macros: [], diagnostics: [], metadata: { preamble: [] } }
}
export function locations(source: string) {
  const lines = [0]
  for (let index = 0; index < source.length; index++) {
    if (source[index] === '\n') lines.push(index + 1)
  }
  function point(offset: number): Point {
    let low = 0
    let high = lines.length
    while (high - low > 1) {
      const middle = (low + high) >>> 1
      if (lines[middle] <= offset) low = middle
      else high = middle
    }
    return { offset, line: low + 1, column: offset - lines[low] + 1 }
  }
  return (start: number, end: number): Location => ({
    start: point(start), end: point(end), raw: source.slice(start, end),
  })
}
export function* walk(nodes: Node[]): Generator<Node> {
  for (const node of nodes) {
    yield node
    if (node.children) yield* walk(node.children)
  }
}
export function note(document: Document, code: string, detail: string, source?: Location, severity: Severity = 'warning') {
  document.diagnostics.push({ code, detail, source, severity, stage: 'conversion' })
}
export const mathEnvironments = new Set([
  'equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'cases', 'matrix', 'pmatrix',
  'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix', 'aligned', 'alignedat', 'split', 'multline', 'multline*', 'array',
])
export const standaloneEnvironments = new Set(['equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*'])
export const numberedEnvironments = new Set(['equation', 'align', 'gather', 'multline'])
