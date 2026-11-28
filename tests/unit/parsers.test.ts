import { describe, expect, it } from 'vitest'
import { parseLatex } from '../../src/core/latex'
import { parseMarkdown } from '../../src/core/markdown'
import { walk } from '../../src/core/model'

describe('source-aware parsers', () => {
  it('recognizes both math styles without touching currency, escaped dollars or code', () => {
    const source = 'Price $50 and \\$5 and '+String.fromCharCode(96)+'$code$'+String.fromCharCode(96)+'\n\n$x^2$ and \\(a_b\\)\n\n$$\n\\frac{x}{y}\n$$\n\n\\[z\\]'
    const ast = parseMarkdown(source)
    const formulas = [...walk(ast.nodes)].filter(node => node.kind === 'math')
    expect(formulas.map(node => [node.value, node.block, node.delimiter])).toEqual([
      ['x^2', false, 'dollar'], ['a_b', false, 'slash'], ['\\frac{x}{y}', true, 'dollar'], ['z', true, 'slash'],
    ])
    expect(formulas[0].source?.start.line).toBe(3)
    expect(ast.diagnostics.map(item => item.code)).toEqual(['ambiguous-dollar'])
  })

  it('uses the TeX tree to parse nested structures and preserve opaque commands with arguments', () => {
    const source = '\\section{A \\emph{title}}\n\n\\unknown[opt]{nested {body}}\n\n\\begin{align}a&=b\\\\c&=d\\end{align}'
    const ast = parseLatex(source)
    const nodes = [...walk(ast.nodes)]
    expect(nodes[0].kind).toBe('heading')
    expect(nodes.some(node => node.kind === 'italic')).toBe(true)
    expect(nodes.find(node => node.kind === 'raw')?.source?.raw).toBe('\\unknown[opt]{nested {body}}')
    expect(nodes.find(node => node.kind === 'math')?.environment).toBe('align')
    expect(ast.diagnostics[0].source?.start.line).toBe(3)
  })

  it('finds macros and labels in a document', () => {
    const ast = parseLatex('\\documentclass{article}\n\\newcommand{\\R}{\\mathbb{R}}\n\\begin{document}\\begin{equation}\\R\\label{eq:x}\\end{equation}\\end{document}')
    expect(ast.macros[0].name).toBe('\\R')
    expect(ast.nodes[0].labels).toEqual(['eq:x'])
  })

  it('preserves malformed input while converting valid paragraphs', () => {
    const ast = parseLatex('\\section{Good}\n\nBad { input')
    expect(ast.nodes[0].kind).toBe('heading')
    expect([...walk(ast.nodes)].find(node => node.kind === 'raw')?.value).toBe('{')
    expect(ast.diagnostics[0].severity).toBe('error')
  })
})
