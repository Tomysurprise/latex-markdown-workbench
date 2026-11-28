import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import JSZip from 'jszip'

test('imports and downloads files, isolates a batch failure, and writes a ZIP', async ({ page }) => {
  await page.goto('./')
  await page.locator('#language').selectOption('en')
  await page.getByTestId('single-file').setInputFiles({
    name: 'model.tex', mimeType: 'text/plain', buffer: Buffer.from('\\[x^2\\]'),
  })
  await expect(page.getByRole('textbox', { name: 'Output', exact: true })).toContainText('x^2')
  const exported = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const file = await exported
  expect(file.suggestedFilename()).toBe('model.md')
  expect(await readFile(await file.path(), 'utf8')).toContain('x^2')

  await page.getByRole('button', { name: 'Batch', exact: true }).click()
  await page.getByTestId('batch-files').setInputFiles([
    { name: 'a.tex', mimeType: 'text/plain', buffer: Buffer.from('\\[x^2\\]') },
    { name: 'a.md', mimeType: 'text/plain', buffer: Buffer.from('$y^2$') },
    { name: 'empty.tex', mimeType: 'text/plain', buffer: Buffer.alloc(0) },
  ])
  await expect(page.getByText('Success 2', { exact: true })).toBeVisible()
  await expect(page.getByText('Failed 1', { exact: true })).toBeVisible()
  const archived = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download ZIP' }).click()
  const archive = await archived
  const zip = await JSZip.loadAsync(await readFile(await archive.path()))
  expect(Object.keys(zip.files).sort()).toEqual(['a.md', 'a.tex'])
  expect(await zip.file('a.tex')?.async('string')).toBe('\\(y^2\\)')
  await page.getByRole('checkbox', { name: 'Select all' }).check()
  await page.getByRole('button', { name: 'Remove selected' }).click()
  await expect(page.getByText('Choose files or drop them here.')).toBeVisible()
})

test('restores the local draft and history after reload, then clears workspace data', async ({ page }) => {
  await page.goto('./')
  await page.locator('#language').selectOption('en')
  await page.getByRole('button', { name: 'Theme', exact: true }).click()
  await page.getByRole('button', { name: 'Load example' }).click()
  await expect(page.getByRole('textbox', { name: 'Output', exact: true })).toContainText('Fourier series')
  await page.getByRole('button', { name: 'History', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Restore', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Input', exact: true })).toContainText('Fourier series')
  await expect(page.locator('.app')).toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Settings', exact: true }).first().click()
  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Clear workspace data' }).click()
  await expect(page.getByRole('button', { name: '载入示例' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: '载入示例' })).toBeVisible()
})

test('converts fresh input after going offline and keeps remote preview assets inert', async ({ page, context }) => {
  const remote: string[] = []
  page.on('request', request => { if (!request.url().startsWith('http://127.0.0.1:4182/')) remote.push(request.url()) })
  await page.goto('./')
  await page.locator('#language').selectOption('en')
  await page.getByRole('combobox', { name: 'Direction', exact: true }).selectOption('markdown')
  const input = page.getByRole('textbox', { name: 'Input', exact: true })
  await input.fill('Initial $x^2$')
  await expect(page.getByRole('textbox', { name: 'Output', exact: true })).toContainText('x^2')
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(page.locator('.preview .katex')).toBeVisible()
  await context.setOffline(true)
  await input.fill('Offline $x^3$\n\n![Cover](https://example.invalid/cover.png)')
  await expect(page.locator('.preview .katex annotation')).toHaveText('x^3')
  expect(remote).toEqual([])
})
