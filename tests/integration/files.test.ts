import { describe, expect, it, vi } from 'vitest'
import JSZip from 'jszip'
import { convert } from '../../src/core/convert'
import { defaults } from '../../src/core/model'
import { makeZip, outputName, readDocument, safeName, suggestedFormat } from '../../src/services/files'
import { Queue } from '../../src/services/queue'

describe('local file workflow', () => {
  it('strictly decodes text, handles BOM, and recognizes extensions', async () => {
    expect(await readDocument(new File([new Uint8Array([255, 254, 65, 0, 13, 0, 10, 0])], 'X.TeX'))).toBe('A\n')
    expect(suggestedFormat('X.MARKDOWN', 'latex')).toBe('markdown')
    await expect(readDocument(new File([new Uint8Array([0xff])], 'x.tex'))).rejects.toMatchObject({ code: 'encoding' })
    await expect(readDocument(new File(['   '], 'x.tex'))).rejects.toMatchObject({ code: 'emptyFile' })
    await expect(readDocument(new File(['x'], 'x.exe'))).rejects.toMatchObject({ code: 'unsupportedFile' })
    expect(outputName('../unsafe?.TEX', 'markdown')).toBe('unsafe_.md')
    expect(safeName('CON.md')).toBe('_CON.md')
  })
  it('isolates failed files and produces a ZIP with case-insensitive unique names', async () => {
    const queue = new Queue(async (source, options) => convert(source, options))
    queue.add([new File(['x^2'], 'a.tex'), new File([''], 'bad.tex'), new File(['$y^2$'], 'a.md')], defaults)
    await vi.waitFor(() => expect(queue.snapshot().map(job => job.status)).toEqual(['success', 'failed', 'success']))
    const zip = await JSZip.loadAsync(await makeZip([
      { name: '../a.md', value: 'one' }, { name: 'A.md', value: 'two' }, { name: 'a (2).md', value: 'three' },
    ]))
    expect(Object.keys(zip.files)).toEqual(['a.md', 'A (2).md', 'a (2) (2).md'])
    expect(await zip.file('A (2).md')?.async('string')).toBe('two')
  })
  it('cancels only waiting work and allows retry with a new direction', async () => {
    const queue = new Queue(async (source, options) => convert(source, options))
    queue.add([new File(['x^2'], 'a.tex'), new File(['$y^2$'], 'b.tex')], defaults)
    queue.cancel()
    await vi.waitFor(() => expect(queue.snapshot().map(job => job.status)).toEqual(['success', 'canceled']))
    queue.changeDirection(2, 'markdown', defaults)
    await vi.waitFor(() => expect(queue.snapshot()[1].result?.output).toBe('\\(y^2\\)'))
    queue.remove(new Set([2]))
    expect(queue.snapshot()).toHaveLength(1)
  })
})
