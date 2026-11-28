import { expect, it } from 'vitest'
import { convert } from '../../src/core/convert'
import { defaults, mathEnvironments, walk } from '../../src/core/model'
import { reportConversion } from '../../src/core/quality'
import { examples } from '../fixtures/spec'

it.each(['A', 'D', 'E', 'F', 'G', 'H', 'J'] as const)('renders and round-trips LaTeX fixture %s', key => {
  const report = reportConversion(examples[key], defaults)
  expect(report.conversion.statistics.block).toBe(1)
  expect(report.renderFailures).toBe(0)
  const restored = convert(report.conversion.output, { from: 'markdown' })
  const first = [...walk(report.conversion.document.nodes)].find(node => node.kind === 'math')!
  const next = [...walk(restored.document.nodes)].find(node => node.kind === 'math')!
  expect(next.value).toBe(first.value)
  expect(restored.statistics.labels).toBe(report.conversion.statistics.labels)
  expect(restored.statistics.resolved).toBe(report.conversion.statistics.resolved)
  if (key === 'J') {
    expect([...walk(restored.document.nodes)].filter(node => node.kind === 'heading').map(node => node.depth)).toEqual([1, 2])
    expect([...walk(restored.document.nodes)].filter(node => node.kind === 'item')).toHaveLength(2)
  }
})

it.each(['B', 'C', 'I'] as const)('round-trips Markdown fixture %s', key => {
  const latex = convert(examples[key], { from: 'markdown', latexMode: 'document' })
  const back = convert(latex.output, { delimiters: 'preserve' })
  expect(back.statistics.inline).toBe(1)
  expect(back.statistics.block).toBe(key === 'I' ? 0 : 1)
  expect(back.output).toContain('\\(')
  if (key === 'I') {
    expect(latex.document.diagnostics[0].code).toBe('ambiguous-dollar')
    expect(latex.output).toContain('\\$50')
  }
})

it('preserves unsupported syntax and caps parse diagnostics to accurate offsets', () => {
  const unknown = convert(examples.K)
  expect(unknown.statistics.raw).toBe(1)
  expect(convert(unknown.output, { from: 'markdown' }).output).toBe(examples.K)
  const invalid = convert('Line one\n\n\\begin{equation} x')
  const error = invalid.document.diagnostics.find(item => item.severity === 'error')
  expect(error?.source?.start).toEqual({ line: 3, column: 1, offset: 10 })
  expect(error?.source?.raw).toBe('\\begin{equation}')
})

it.each([...mathEnvironments])('preserves mathematical environment %s', environment => {
  const optional = environment === 'array' ? '{cc}' : environment === 'alignedat' ? '{1}' : ''
  const value = '\\begin{' + environment + '}' + optional + 'a&=b\\\\c&=d\\end{' + environment + '}'
  const input = convert(value)
  expect(input.statistics.block).toBe(1)
  expect(convert(input.output, { from: 'markdown' }).output).toContain(value)
})

it('keeps code, money, escaped dollars and external destinations outside math', () => {
  const source = '~~~sh\n$HOME $(pwd)\n~~~\n\nPrice $45.67 and literal \\$ and $a\\$b$.\n\n[link](https://example.test/$name$)\n\n$orphan'
  const result = convert(source, { from: 'markdown' })
  expect(result.statistics.inline).toBe(1)
  expect(result.output).toContain('\\(a\\$b\\)')
  expect(result.output).toContain('\\$45.67')
  expect(result.output).toContain('$HOME $(pwd)')
  expect(result.document.diagnostics.some(item => item.code === 'unmatched-delimiter')).toBe(true)
})

it('keeps numeric expressions while retaining plain currency values', () => {
  const parsed = convert('Price $45.00, equation $2+2=4$, and amount $50$.', { from: 'markdown' })
  expect(parsed.statistics.inline).toBe(1)
  expect(parsed.output).toContain('\\(2+2=4\\)')
  expect(parsed.output).toContain('\\$50\\$')
})

it('retains the original macro definition chain for later renewcommand', () => {
  const source = '\\newcommand{\\X}{x}\n\\renewcommand{\\X}{y}\n\n\\[\\X^2\\]'
  const markdown = convert(source)
  expect(markdown.macros[0].body).toBe('y')
  const tex = convert(markdown.output, { from: 'markdown', latexMode: 'document' })
  expect(tex.output.indexOf('\\newcommand{\\X}{x}')).toBeLessThan(tex.output.indexOf('\\renewcommand{\\X}{y}'))
})

it('recovers task checkboxes, ordered list starts and preserved raw Markdown', () => {
  const markdown = '7. [x] Checked\n8. [ ] Pending\n\n<div>\n  preserved html\n</div>'
  const latex = convert(markdown, { from: 'markdown', latexMode: 'document' })
  const restored = convert(latex.output)
  expect(restored.output).toContain('7. [x] Checked')
  expect(restored.output).toContain('8. [ ] Pending')
  expect(restored.output).toContain('<div>\n  preserved html\n</div>')
})

it('converts a mixed Markdown document above 100 KB without dropping formulas', () => {
  const source = Array.from({ length: 650 }, (_, index) =>
    '## Section ' + index + '\n\nA paragraph with **emphasis**, a formula $E=mc^2$, and a long description of the result to exercise document parsing.\n\n- First item\n- Second item\n').join('\n')
  expect(source.length).toBeGreaterThan(100_000)
  const result = reportConversion(source, { ...defaults, from: 'markdown' })
  expect(result.outputStatistics.inline).toBe(650)
  expect(result.rendered).toBe(650)
})
