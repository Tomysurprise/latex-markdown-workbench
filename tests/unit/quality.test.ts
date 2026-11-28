import { describe, expect, it } from 'vitest'
import { reportConversion } from '../../src/core/quality'
import { defaults } from '../../src/core/model'

describe('quality evidence', () => {
  it('checks the re-parsed output and renders display math while omitting label instructions from preview', () => {
    const result = reportConversion('\\begin{align}a&=b\\\\c&=d\\label{eq:a}\\end{align}', defaults)
    expect(result.rendered).toBe(1)
    expect(result.outputStatistics.labels).toBe(1)
    expect(result.diagnostics.some(item => item.code === 'formula-content')).toBe(false)
    expect(result.changes?.map(change => change.kind)).toEqual(['remove', 'add'])
  })
  it('keeps a KaTeX render error distinct from source preservation and count checks', () => {
    const result = reportConversion('$\\notSupported{x}$', defaults, '')
    expect(result.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'render-error', stage: 'rendering' }),
      expect.objectContaining({ code: 'formula-count', stage: 'quality' }),
    ]))
    expect(result.conversion.output).toContain('\\notSupported{x}')
  })
  it('renders user macros without executing trusted KaTeX extensions', () => {
    const result = reportConversion('$\\RR \\href{https://example.invalid/private}{x}$', {
      ...defaults, macros: [{ name: '\\RR', args: 0, source: 'manual', body: '\\mathbb{R}' }],
    })
    expect(result.preview.formulas[0].html).toContain('katex')
    expect(result.preview.formulas[0].html).not.toContain('href="https:')
  })
})
