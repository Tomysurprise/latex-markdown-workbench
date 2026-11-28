import { parseMathMinimal } from '@unified-latex/unified-latex-util-parse'
import { mathEnvironments, note, type Document, type Node, type Location } from './model'

export function encodeMetadata(kind: string, value: string): string {
  const hex = Array.from(new TextEncoder().encode(value), byte => byte.toString(16).padStart(2, '0')).join('')
  return '<!--lm:' + kind + ':' + hex + '-->'
}
export function decodeMetadata(value: string): [string, string] | undefined {
  const match = /^<!--lm:([a-z]+):([0-9a-f]*)-->$/.exec(value.trim())
  if (!match || match[2].length % 2) return
  const bytes = Uint8Array.from(match[2].match(/../g) ?? [], byte => Number.parseInt(byte, 16))
  try { return [match[1], new TextDecoder('utf-8', { fatal: true }).decode(bytes)] }
  catch { return }
}
export function mathNode(document: Document, value: string, block: boolean, source: Location, delimiter?: Node['delimiter'], environment?: string): Node {
  const labels: string[] = []
  const tags: string[] = []
  const references: { type: 'ref' | 'eqref'; label: string }[] = []
  try {
    const visit = (nodes: ReturnType<typeof parseMathMinimal>) => {
      for (let index = 0; index < nodes.length; index++) {
        const node = nodes[index]
        if (node.type === 'environment' || node.type === 'mathenv') {
          const token = node.env as string | { content: string }
          const environment = typeof token === 'string' ? token : token.content
          if (!mathEnvironments.has(environment)) note(document, 'math-environment', environment, source)
        }
        if ((node.type === 'string' && /^[{}$]$/.test(node.content))
          || (node.type === 'macro' && ['begin', 'end', '(', ')', '[', ']'].includes(node.content))) {
          note(document, 'math-syntax', node.content, source, 'error')
        }
        if ('content' in node && Array.isArray(node.content)) visit(node.content)
        if (node.type !== 'macro' || !['label', 'tag', 'ref', 'eqref'].includes(node.content)) continue
        let next = index + 1
        while (nodes[next]?.type === 'whitespace') next++
        const star = nodes[next]
        if (node.content === 'tag' && star?.type === 'string' && star.content === '*') next++
        while (nodes[next]?.type === 'whitespace') next++
        const group = nodes[next]
        if (group?.type !== 'group' || !group.position) continue
        const argument = value.slice(group.position.start.offset + 1, group.position.end.offset - 1)
        if (node.content === 'label') labels.push(argument)
        else if (node.content === 'tag') tags.push(argument)
        else if (node.content === 'ref' || node.content === 'eqref') references.push({ type: node.content, label: argument })
      }
    }
    visit(parseMathMinimal(value))
  } catch (error) {
    note(document, 'math-syntax', String(error), source, 'error')
  }
  return { kind: 'math', value, block, source, delimiter, environment, labels, tags, references }
}
