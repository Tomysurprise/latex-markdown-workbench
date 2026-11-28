import { parseMinimal } from '@unified-latex/unified-latex-util-parse'
import type { Node as LatexNode } from '@unified-latex/unified-latex-types'
import { argument, readMacro } from './macros'
import { mathNode } from './metadata'
import { createDocument, locations, mathEnvironments, note, type Node, type Options } from './model'

const headings = ['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph']
const formatting = { textbf: 'bold', textit: 'italic', emph: 'italic', sout: 'strike', texttt: 'inlineCode' } as const
const escapedText: Record<string, string> = {
  '#': '#', '$': '$', '%': '%', '&': '&', '_': '_', '{': '{', '}': '}', ' ': ' ',
  textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', textless: '<', textgreater: '>',
}
const mathCommands = new Set(('frac dfrac tfrac sqrt sum prod int iint iiint oint lim sin cos tan log ln exp min max det ' +
  'mathbb mathcal mathrm mathbf mathit mathsf mathtt mathfrak left right big Big bigg Bigg cdot times div pm mp text operatorname ' +
  'alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi varpi rho varrho sigma ' +
  'varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega ' +
  'infty partial nabla le leq ge geq neq ne approx sim equiv to rightarrow leftrightarrow Leftarrow Rightarrow ' +
  'Leftrightarrow mapsto in notin subset subseteq superset supset superset cup cap emptyset forall exists land lor neg ' +
  'ldots cdots vdots ddots vec hat bar dot ddot overline underline overset underset binom mod pmod quad qquad').split(' '))

function looksLikeMath(value: string, macros: Set<string>) {
  const commands = Array.from(value.matchAll(/\\([a-zA-Z]+)/g), match => match[1])
  if (commands.some(command => !mathCommands.has(command) && !macros.has('\\' + command))) return false
  if (commands.length) {
    const prose = value.replace(/\\[a-zA-Z]+/g, '').match(/\p{L}{3,}(?:\s+\p{L}{3,})/u)
    return !prose || /\\(?:text|operatorname)\{/.test(value)
  }
  return /^(?:[A-Za-z0-9]|[\d.]+)$/.test(value.trim())
    || /^[\p{L}\d{}()[\].,;+\-*/=^_<>|:! \t]+$/u.test(value)
      && /[=^_+*/<>]/.test(value) && !/\p{L}{3,}\s+\p{L}{3,}/u.test(value)
}

export function parseLatex(source: string, scope: Options['scope'] = 'auto', macroNames: string[] = []) {
  const document = createDocument('latex', source)
  const locate = locations(source)

  function fragment(text: string, base: number, selectedScope: Options['scope']): Node[] {
    let root: ReturnType<typeof parseMinimal>
    try { root = parseMinimal(text) }
    catch (error) {
      const split = /\r?\n[ \t]*\r?\n/g
      const separator = split.exec(text)
      if (separator) {
        const end = separator.index + separator[0].length
        return [...fragment(text.slice(0, separator.index), base, selectedScope), ...fragment(text.slice(end), base + end, selectedScope)]
      }
      const location = (error as { location?: { start: { offset: number } } }).location
      const start = location?.start.offset ?? 0
      note(document, 'latex-syntax', String(error), locate(base + start, base + Math.min(start + 1, text.length)), 'error')
      return [{ kind: 'raw', block: true, format: 'latex', value: text, source: locate(base, base + text.length) }]
    }

    const startOf = (node: LatexNode) => node.position?.start.offset ?? 0
    const endOf = (node: LatexNode) => node.position?.end.offset ?? startOf(node)
    const raw = (node: LatexNode) => text.slice(startOf(node), endOf(node))
    const loc = (start: number, end: number) => locate(base + start, base + end)
    function preserved(start: number, end: number, code: string, detail: string, block = false): Node {
      const position = loc(start, end)
      note(document, code, detail, position)
      return { kind: 'raw', block, format: 'latex', value: position.raw, source: position }
    }
    function pack(parts: Node[]): Node[] {
      const result: Node[] = []
      let pending: Node[] = []
      const flush = () => {
        const first = pending[0]
        const last = pending.at(-1)
        if (first && last && pending.some(node => node.kind !== 'text' || node.value?.trim())) {
          result.push({ kind: 'paragraph', children: pending, source: first.source && last.source && locate(first.source.start.offset, last.source.end.offset) })
        }
        pending = []
      }
      for (const node of parts) {
        if (node.kind === 'text' && node.value === '\n\n') flush()
        else if (node.block || ['heading', 'list', 'table', 'quote', 'code', 'rule'].includes(node.kind)) {
          flush()
          result.push(node)
        } else pending.push(node)
      }
      flush()
      return result
    }
    function tabular(node: LatexNode & { type: 'environment' | 'mathenv' }): Node | undefined {
      const first = node.content.findIndex(part => part.type !== 'whitespace')
      if (first < 0) return
      const [columns, ...body] = node.content.slice(first)
      if (columns?.type !== 'group') return
      const design = raw(columns).slice(1, -1).replace(/\s/g, '')
      if (!/^[lcr]+$/.test(design)) return
      const rows: Node[] = []
      let row: Node[] = []
      let cell: LatexNode[] = []
      const flushCell = () => {
        const children = convert(cell)
        if (children.some(part => part.block || part.kind === 'raw')) return false
        row.push({ kind: 'cell', children })
        cell = []
        return true
      }
      const flushRow = () => {
        if (!flushCell() || row.length !== design.length) return false
        rows.push({ kind: 'row', children: row })
        row = []
        return true
      }
      for (const part of body) {
        if (part.type === 'macro' && ['multicolumn', 'multirow', 'cline', 'toprule', 'midrule', 'bottomrule', 'hline'].includes(part.content)) return
        if (part.type === 'macro' && raw(part) === '\\\\') {
          if (!flushRow()) return
        } else if (part.type === 'string' && part.content === '&') {
          if (!flushCell()) return
        } else cell.push(part)
      }
      if ((row.length || cell.some(part => !['whitespace', 'parbreak'].includes(part.type))) && !flushRow()) return
      if (!rows.length) return
      note(document, 'table-header', '', loc(startOf(node), endOf(node)))
      return { kind: 'table', children: rows, align: [...design].map(column => column === 'r' ? 'right' : column === 'c' ? 'center' : 'left'), source: loc(startOf(node), endOf(node)) }
    }
    function convert(nodes: LatexNode[], preamble = false): Node[] {
      const converted: Node[] = []
      for (let index = 0; index < nodes.length; index++) {
        const node = nodes[index]
        const start = startOf(node)
        const end = endOf(node)
        const position = loc(start, end)
        const add = (part: Node) => converted.push({ source: position, ...part })
        const consume = (finish: number) => {
          while (index + 1 < nodes.length && startOf(nodes[index + 1]) < finish) index++
        }
        if (node.type === 'inlinemath' || node.type === 'displaymath') {
          const length = node.type === 'displaymath' || position.raw.startsWith('\\') ? 2 : 1
          const value = position.raw.slice(length, -length).trim()
          add(mathNode(document, value, node.type === 'displaymath', position, position.raw.startsWith('$') ? 'dollar' : 'slash'))
          continue
        }
        if (node.type === 'verbatim') {
          add({ kind: 'code', value: node.content.replace(/^\r?\n|\r?\n$/g, '') })
          continue
        }
        if (node.type === 'verb') {
          add({ kind: 'inlineCode', value: node.content })
          continue
        }
        if (node.type === 'environment' || node.type === 'mathenv') {
          const token = node.env as string | { content: string }
          const environment = typeof token === 'string' ? token : token.content
          if (mathEnvironments.has(environment)) add(mathNode(document, position.raw, true, position, undefined, environment))
          else if (environment === 'document') converted.push(...convert(node.content))
          else if (environment === 'quote') add({ kind: 'quote', children: pack(convert(node.content)) })
          else if (['itemize', 'enumerate'].includes(environment)) {
            const children: Node[] = []
            let pending: LatexNode[] = []
            let itemStart = -1
            let valid = true
            let checked: boolean | undefined
            let listStart: number | undefined
            let skipUntil = start
            const flush = () => children.push({ kind: 'item', checked, children: pack(convert(pending)),
              source: loc(itemStart, pending.length ? endOf(pending.at(-1)!) : Math.max(itemStart + 5, skipUntil)) })
            for (const part of node.content) {
              if (startOf(part) < skipUntil) continue
              if (part.type === 'macro' && part.content === 'item') {
                const optionalItem = argument(text, endOf(part), '[', ']')
                if (optionalItem && !['$\\boxtimes$', '$\\square$'].includes(optionalItem.value)) { valid = false; break }
                if (itemStart >= 0) flush()
                pending = []
                itemStart = startOf(part)
                checked = optionalItem ? optionalItem.value === '$\\boxtimes$' : undefined
                skipUntil = optionalItem?.end ?? endOf(part)
              } else if (itemStart >= 0) pending.push(part)
              else if (environment === 'enumerate' && part.type === 'macro' && part.content === 'setcounter') {
                const counter = argument(text, endOf(part))
                const initial = counter && argument(text, counter.end)
                if (!counter || !/^enum(?:i|ii|iii|iv)$/.test(counter.value) || !initial || !/^-?\d{1,8}$/.test(initial.value)) { valid = false; break }
                listStart = Number(initial.value) + 1
                skipUntil = initial.end
              } else if (!['whitespace', 'parbreak'].includes(part.type)) { valid = false; break }
            }
            if (itemStart >= 0 && valid) {
              flush()
              add({ kind: 'list', ordered: environment === 'enumerate', start: listStart, children })
            } else converted.push(preserved(start, end, 'complex-list', environment, true))
          } else if (environment === 'tabular') {
            converted.push(tabular(node) ?? preserved(start, end, 'complex-table', environment, true))
          } else converted.push(preserved(start, end, 'unknown-environment', environment, true))
          continue
        }
        if (node.type === 'macro') {
          const name = node.content
          const nextGroup = (offset: number) => {
            let cursor = offset
            while (/\s/.test(text[cursor] ?? '')) cursor++
            let at = index + 1
            while (nodes[at] && startOf(nodes[at]) < cursor) at++
            return nodes[at] && startOf(nodes[at]) === cursor ? nodes[at] : undefined
          }
          const option = argument(text, end, '[', ']')
          const arg = argument(text, option?.end ?? end)
          const second = arg && argument(text, arg.end)
          if (['begin', 'end', '(', ')', '[', ']'].includes(name)) {
            const finish = ['begin', 'end'].includes(name) ? arg?.end ?? end : end
            const location = loc(start, finish)
            note(document, 'latex-syntax', location.raw, location, 'error')
            add({ kind: 'raw', format: 'latex', value: location.raw, source: location })
            consume(finish)
            continue
          }
          if (['newcommand', 'renewcommand', 'providecommand', 'def'].includes(name)) {
            const definition = readMacro(text, start)
            if (definition) {
              consume(definition.end)
              document.macros.push({ ...definition.macro, location: loc(start, definition.end) })
              continue
            }
          }
          if (preamble && name === 'documentclass' && arg) {
            document.metadata.documentClass = option ? '[' + option.value + ']{' + arg.value + '}' : '{' + arg.value + '}'
            consume(arg.end)
            continue
          }
          if (name === 'rule' && arg?.value === '\\linewidth' && second?.value === '0.4pt') {
            consume(second.end)
            add({ kind: 'rule', source: loc(start, second.end) })
            continue
          }
          if (!option && arg && (headings.includes(name) || name in formatting || ['href', 'url', 'ref', 'eqref', 'includegraphics'].includes(name))) {
            const group = nextGroup(name === 'href' && second ? arg.end : end)
            const children = group?.type === 'group' && name !== 'ref' && name !== 'eqref' ? convert(group.content) : []
            const finish = name === 'href' && second ? second.end : arg.end
            const full = loc(start, finish)
            if (headings.includes(name)) add({ kind: 'heading', depth: headings.indexOf(name) + 1, children, source: full })
            else if (name in formatting) add({ kind: formatting[name as keyof typeof formatting], value: arg.value, children, source: full })
            else if (name === 'ref' || name === 'eqref') add({ kind: 'reference', refType: name, value: arg.value, source: full })
            else if (name === 'includegraphics') add({ kind: 'image', url: arg.value, source: full })
            else if (name === 'href' && !second) {
              consume(finish)
              converted.push(preserved(start, finish, 'unknown-command', name))
              continue
            } else add({ kind: 'link', url: arg.value.replace(/\\([%#&{}_])/g, '$1'), children: name === 'href' ? children : [{ kind: 'text', value: arg.value }], source: full })
            consume(finish)
            continue
          }
          if (name === 'includegraphics' && arg && option) {
            consume(arg.end)
            add({ kind: 'image', url: arg.value, options: option.value, source: loc(start, arg.end) })
            continue
          }
          if (Object.hasOwn(escapedText, name)) {
            add({ kind: 'text', value: escapedText[name] })
            if (arg?.value === '' && ['textbackslash', 'textasciitilde', 'textasciicircum', 'textless', 'textgreater'].includes(name)) consume(arg.end)
            continue
          }
          if (position.raw === '\\\\' && !option) { add({ kind: 'break' }); continue }
          let finish = Math.max(end, option?.end ?? end, arg?.end ?? end)
          const star = text[finish] === '*'
          if (star) finish++
          for (let next = argument(text, finish) ?? argument(text, finish, '[', ']'); next; next = argument(text, finish) ?? argument(text, finish, '[', ']')) finish = next.end
          consume(finish)
          if (preamble) {
            document.metadata.preamble.push(text.slice(start, finish))
            if (name !== 'usepackage') note(document, 'preamble-preserved', name, loc(start, finish))
          } else converted.push(preserved(start, finish, 'unknown-command', '\\' + name))
          continue
        }
        switch (node.type) {
          case 'string':
            if (/^[{}$]$/.test(node.content)) {
              note(document, 'latex-syntax', node.content, position, 'error')
              add({ kind: 'raw', value: position.raw, format: 'latex' })
            } else add({ kind: 'text', value: node.content })
            break
          case 'whitespace': add({ kind: 'text', value: ' ' }); break
          case 'parbreak': add({ kind: 'text', value: '\n\n' }); break
          case 'comment': {
            if (!preamble && node.content.startsWith(' lm-md ')) {
              const lines = [node.content.slice(7)]
              let finish = end
              for (let next = nodes[index + 1]; next?.type === 'comment' && next.content.startsWith(' lm-md '); next = nodes[index + 1]) {
                index++
                lines.push(next.content.slice(7))
                finish = endOf(next)
              }
              const stored = loc(start, finish)
              note(document, 'raw-markdown', '', stored)
              add({ kind: 'raw', block: true, format: 'markdown', value: lines.join('\n'), source: stored })
            } else if (preamble) document.metadata.preamble.push(position.raw)
            else {
              add({ kind: 'raw', value: position.raw, format: 'latex' })
              if (!node.suffixParbreak) add({ kind: 'text', value: '\n' })
            }
            break
          }
          default: converted.push(preserved(start, end, 'unknown-node', node.type))
        }
      }
      return converted
    }
    const bodyIndex = root.content.findIndex(node => node.type === 'environment' && node.env === 'document')
    if (bodyIndex >= 0) {
      for (const node of convert(root.content.slice(0, bodyIndex), true)) {
        if (node.kind !== 'text' || node.value?.trim()) document.metadata.preamble.push(node.source?.raw ?? node.value ?? '')
      }
      return pack(convert(root.content.slice(bodyIndex)))
    }
    const result: Node[] = []
    let pending: LatexNode[] = []
    const flush = () => {
      if (!pending.length) return
      const start = startOf(pending[0])
      const end = endOf(pending.at(-1)!)
      const value = text.slice(start, end).trim()
      const names = new Set([...macroNames, ...document.macros.map(macro => macro.name)])
      const lines = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
      if (value && selectedScope !== 'document' && (selectedScope === 'formula' || lines.every(line => looksLikeMath(line, names)))) {
        if (lines.length > 1 && lines.every(line => looksLikeMath(line, names)) && lines.every(line => !/[{}]/.test(line.replace(/\{[^{}]*\}/g, '')))) {
          let cursor = start
          for (const line of lines) {
            const lineStart = text.indexOf(line, cursor)
            cursor = lineStart + line.length
            result.push(mathNode(document, line, true, loc(lineStart, cursor)))
          }
        } else result.push(mathNode(document, value, true, loc(start, end)))
      } else result.push(...pack(convert(pending)))
      pending = []
    }
    const hasInline = root.content.some(node => node.type === 'inlinemath')
    // Standalone definitions are collected before classifying otherwise bare formulas.
    for (let index = 0; index < root.content.length; index++) {
      const node = root.content[index]
      if (node.type === 'macro' && ['newcommand', 'renewcommand', 'providecommand', 'def'].includes(node.content)) {
        const definition = readMacro(text, startOf(node))
        if (definition) {
          flush()
          document.macros.push({ ...definition.macro, location: loc(startOf(node), definition.end) })
          while (index + 1 < root.content.length && startOf(root.content[index + 1]) < definition.end) index++
          continue
        }
      }
      if (!hasInline && (node.type === 'parbreak' || node.type === 'displaymath' || node.type === 'environment' || node.type === 'mathenv' || node.type === 'verbatim')) {
        flush()
        if (node.type !== 'parbreak') result.push(...pack(convert([node])))
      } else pending.push(node)
    }
    flush()
    return result
  }

  document.nodes = fragment(source, 0, scope)
  return document
}
