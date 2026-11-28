import type { Format } from '../core/model'

export const fileLimit = 10 * 1024 * 1024
export const accepted = '.tex,.md,.markdown,.txt'
export type FileCode = 'encoding' | 'unsupportedFile' | 'emptyFile'
export class FileError extends Error {
  constructor(readonly code: FileCode) { super(code); this.name = 'FileError' }
}
export function suggestedFormat(name: string, current: Format): Format {
  const extension = name.split('.').at(-1)?.toLowerCase()
  if (extension === 'tex') return 'latex'
  if (extension === 'md' || extension === 'markdown') return 'markdown'
  return current
}
export async function readDocument(file: File) {
  if (!/\.(?:tex|md|markdown|txt)$/i.test(file.name)) throw new FileError('unsupportedFile')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
    : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'
  let value: string
  try { value = new TextDecoder(encoding, { fatal: true }).decode(bytes) }
  catch { throw new FileError('encoding') }
  if (!value.trim()) throw new FileError('emptyFile')
  if (value.includes('\0')) throw new FileError('encoding')
  return value.replace(/\r\n?/g, '\n')
}
export function safeName(value: string) {
  const basename = value.split(/[\\/]/).at(-1) ?? ''
  const clean = basename.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 160) || 'converted'
  return /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(clean) ? '_' + clean : clean
}
export function outputName(name: string, format: Format) {
  const base = safeName(name).replace(/\.(?:tex|md|markdown|txt)$/i, '')
  return base + (format === 'latex' ? '.tex' : '.md')
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safeName(name)
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
export function downloadText(value: string, name: string, format: Format) {
  downloadBlob(new Blob([value], { type: format === 'latex' ? 'application/x-tex;charset=utf-8' : 'text/markdown;charset=utf-8' }), outputName(name, format))
}
export async function makeZip(entries: { name: string; value: string }[]) {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const used = new Set<string>()
  for (const entry of entries) {
    const original = safeName(entry.name)
    const dot = original.lastIndexOf('.')
    const base = dot > 0 ? original.slice(0, dot) : original
    const suffix = dot > 0 ? original.slice(dot) : ''
    let unique = original
    let serial = 2
    while (used.has(unique.toLowerCase())) unique = base + ' (' + serial++ + ')' + suffix
    used.add(unique.toLowerCase())
    zip.file(unique, entry.value)
  }
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}
export async function copyText(text: string) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true }
  } catch { /* Some browsers require a trusted synchronous clipboard interaction. */ }
  const selection = document.createElement('textarea')
  selection.value = text
  selection.style.cssText = 'position:fixed;opacity:0;left:0;top:0;'
  selection.readOnly = true
  const active = document.activeElement
  document.body.append(selection)
  try {
    selection.select()
    return document.execCommand?.('copy') ?? false
  } catch { return false }
  finally {
    selection.remove()
    if (active instanceof HTMLElement) active.focus()
  }
}
