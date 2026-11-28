import { describe, expect, it } from 'vitest'
import { convert } from '../../src/core/convert'
import { walk } from '../../src/core/model'

describe('bidirectional conversion', () => {
  it('converts standalone and multiple bare formulas', () => {
    const result = convert('\\frac{a}{b} + \\sqrt{x^2+y^2}\n\\int_0^1 x^2\\,dx', { delimiters: 'slash' })
    expect(result.statistics.block).toBe(2)
    expect(result.output).toContain('\\[\n\\frac{a}{b} + \\sqrt{x^2+y^2}\n\\]')
  })
  it('keeps alignment, tags, labels and references across both formats', () => {
    const source = '\\begin{equation}\nE=mc^2\\tag{A}\\label{eq:energy}\n\\end{equation}\n\n由公式 \\eqref{eq:energy} 可知。'
    const markdown = convert(source)
    expect(markdown.output).toContain('<a id="lm-eq-')
    expect(markdown.output).toContain('"lm:eqref"')
    const latex = convert(markdown.output, { from: 'markdown', latexMode: 'document' })
    expect(latex.statistics.resolved).toBe(1)
    expect(latex.output).toContain('\\tag{A}\\label{eq:energy}')
    expect(latex.output).toContain('\\usepackage{ctex}')
    expect(latex.output).toContain('\\eqref{eq:energy}')
    expect(convert(latex.output).statistics).toMatchObject({ block: 1, numbered: 1, resolved: 1 })
  })
  it('preserves macros, warns on conflicts and honors manual overrides', () => {
    const source = '\\newcommand{\\R}{\\mathbb{R}}\n\\def\\norm#1{\\left|#1\\right|}\n\n\\[\\norm{x}\\in\\R\\]'
    const result = convert(source, { macros: [{ name: '\\R', body: '\\mathbb{Q}', args: 0, source: 'manual' }] })
    expect(result.document.diagnostics.some(item => item.code === 'macro-conflict')).toBe(true)
    const restored = convert(result.output, { from: 'markdown', latexMode: 'document' })
    expect(restored.output).toContain('\\def\\R{\\mathbb{Q}}')
    expect(restored.output).toContain('\\def\\norm#1')
    expect(restored.output).toContain('\\usepackage{amssymb}')
  })
  it('converts headings, emphasis, lists, links, images, tables, code and special characters', () => {
    const source = '# Title\n\n**bold** *emphasis* ~~strike~~ 100% & [link](https://example.test?a=1&b=2)\n\n- first\n  - nested\n\n![alt](local.png)\n\n| X | Y |\n| :- | -: |\n| A | B |\n\n~~~js\n$x$ % code\n~~~'
    const latex = convert(source, { from: 'markdown', latexMode: 'document' }).output
    for (const value of ['\\section{Title}', '\\textbf{bold}', '\\emph{emphasis}', '\\sout{strike}', '\\%', '\\&', '\\href', '\\includegraphics{local.png}', '\\begin{tabular}{lr}', '\\begin{verbatim}', '$x$ % code']) expect(latex).toContain(value)
    const back = convert(latex)
    expect(back.statistics.block).toBe(0)
    expect([...walk(back.document.nodes)].some(node => node.kind === 'table'), JSON.stringify({ latex, diagnostics: back.document.diagnostics })).toBe(true)
    expect(back.output).toContain('nested')
  })
  it('retains unknown commands, complex environments, and unmatched references', () => {
    const source = '\\unknown[opt]{x} and \\ref{missing}\n\n\\begin{figure}\\includegraphics[width=3cm]{x.png}\\end{figure}'
    const markdown = convert(source)
    expect(markdown.document.diagnostics.map(item => item.code)).toEqual(['unknown-command', 'unknown-environment', 'missing-reference'])
    const latex = convert(markdown.output, { from: 'markdown' }).output
    expect(latex).toContain('\\unknown[opt]{x} and \\ref{missing}')
    expect(latex).toContain('\\begin{figure}\\includegraphics[width=3cm]{x.png}\\end{figure}')
  })
})
