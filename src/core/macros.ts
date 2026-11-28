import { note, type Document, type Location, type Macro } from './model'

interface Argument { value: string; end: number }
export function argument(source: string, offset: number, open = '{', close = '}'): Argument | undefined {
  let start = offset
  while (/\s/.test(source[start] ?? '')) start++
  if (source[start] !== open) return
  let depth = 1
  let braces = 0
  for (let index = start + 1; index < source.length; index++) {
    const char = source[index]
    if (char === '\\') { index++; continue }
    if (char === '%') {
      const end = source.indexOf('\n', index)
      if (end < 0) return
      index = end
      continue
    }
    if (open === '[' && char === '{') braces++
    if (open === '[' && char === '}') braces--
    if (braces) continue
    if (char === open) depth++
    if (char === close && --depth === 0) return { value: source.slice(start + 1, index), end: index + 1 }
  }
}
export function readMacro(source: string, offset = 0): { macro: Macro; end: number } | undefined {
  const command = /\\(newcommand|renewcommand|providecommand|def)\*?\s*/y
  command.lastIndex = offset
  const kind = command.exec(source)?.[1]
  if (!kind) return
  let cursor = command.lastIndex
  let name: string | undefined
  let args = 0
  let optional: string | undefined
  const nameArgument = kind === 'def' ? undefined : argument(source, cursor)
  if (nameArgument) {
    name = nameArgument.value.trim()
    cursor = nameArgument.end
  } else {
    const control = /\\[a-zA-Z@]+/y
    control.lastIndex = cursor
    name = control.exec(source)?.[0]
    cursor = control.lastIndex
  }
  if (!name || !/^\\[a-zA-Z@]+$/.test(name)) return
  if (kind === 'def') {
    while (source.slice(cursor, cursor + 2) === '#' + (args + 1) && args < 9) {
      args++
      cursor += 2
    }
  } else {
    const count = argument(source, cursor, '[', ']')
    if (count) {
      if (!/^[0-9]$/.test(count.value.trim())) return
      args = Number(count.value)
      cursor = count.end
      const defaultArg = argument(source, cursor, '[', ']')
      if (defaultArg) {
        if (!args) return
        optional = defaultArg.value
        cursor = defaultArg.end
      }
    }
  }
  const body = argument(source, cursor)
  if (!body) return
  return { end: body.end, macro: { name, args, body: body.value, optional, raw: source.slice(offset, body.end), source: 'imported' } }
}
export function extractMacro(raw: string, location?: Location): Macro | undefined {
  const parsed = readMacro(raw)
  if (parsed && !raw.slice(parsed.end).trim()) return { ...parsed.macro, location }
}
export function mergeMacros(document: Document, manual: Macro[]) {
  const effective = new Map<string, Macro>()
  for (const macro of [...document.macros, ...manual]) {
    if (!/^\\[a-zA-Z]+$/.test(macro.name) || !Number.isInteger(macro.args) || macro.args < 0 || macro.args > 9
      || Array.from(macro.body.matchAll(/##|#([0-9])/g)).some(match => match[1] && (+match[1] < 1 || +match[1] > macro.args))
      || argument('{' + macro.body + '}', 0)?.end !== macro.body.length + 2) {
      note(document, 'invalid-macro', macro.name, macro.location)
      if (macro.source === 'imported') effective.set(macro.name, macro)
      continue
    }
    if (effective.has(macro.name)) note(document, 'macro-conflict', macro.name, macro.location)
    if (macro.raw?.startsWith('\\providecommand') && effective.has(macro.name)) continue
    effective.set(macro.name, macro)
    if (macro.optional !== undefined && macro.source === 'imported') note(document, 'optional-macro-preview', macro.name, macro.location)
  }
  const visited = new Set<string>()
  const active = new Set<string>()
  function visit(name: string) {
    if (active.has(name)) {
      note(document, 'recursive-macro', name, effective.get(name)?.location)
      return
    }
    const entry = effective.get(name)
    if (!entry || visited.has(name)) return
    active.add(name)
    for (const match of entry.body.matchAll(/\\[a-zA-Z]+/g)) visit(match[0])
    active.delete(name)
    visited.add(name)
  }
  for (const name of effective.keys()) visit(name)
  return [...effective.values()]
}
export function macroLatex(macro: Macro): string {
  if (macro.raw) return macro.raw
  return '\\providecommand{' + macro.name + '}{}\n\\renewcommand{' + macro.name + '}'
    + (macro.args ? '[' + macro.args + ']' : '') + '{' + macro.body + '}'
}
