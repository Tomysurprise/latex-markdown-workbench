import { Fragment, useId } from 'react'
import { anchor } from '../core/anchor'
import type { Node } from '../core/model'
import type { Preview as PreviewModel } from '../core/quality'
import type { Strings } from './i18n'

export function Preview({ model, strings }: { model?: PreviewModel; strings: Strings }) {
  const prefix = useId()
  if (!model?.nodes.length) return <p className="empty-message">{strings.emptyPreview}</p>
  let formulaIndex = 0
  function children(nodes: Node[] = []) {
    return nodes.map((node, index) => <Fragment key={index}>{render(node)}</Fragment>)
  }
  function render(node: Node) {
    const value = node.value ?? ''
    switch (node.kind) {
      case 'text': return value
      case 'paragraph': return <p>{children(node.children)}</p>
      case 'heading': {
        const Heading = (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const)[(node.depth ?? 1) - 1] ?? 'h6'
        return <Heading>{children(node.children)}</Heading>
      }
      case 'bold': return <strong>{children(node.children)}</strong>
      case 'italic': return <em>{children(node.children)}</em>
      case 'strike': return <s>{children(node.children)}</s>
      case 'link': return <span className="preview-link" title={node.url}>{children(node.children)}</span>
      case 'image': return <span className="preview-image" title={node.url}>{value || strings.image} <code>{node.url}</code></span>
      case 'rule': return <hr />
      case 'break': return <br />
      case 'inlineCode': return <code>{value}</code>
      case 'code': return <pre><code>{value}</code></pre>
      case 'raw': return node.block ? <pre><code>{value}</code></pre> : <code>{value}</code>
      case 'quote': return <blockquote>{children(node.children)}</blockquote>
      case 'list': return node.ordered ? <ol start={node.start}>{children(node.children)}</ol> : <ul>{children(node.children)}</ul>
      case 'item': return <li>{node.checked !== undefined && <input type="checkbox" checked={node.checked} disabled />}{children(node.children)}</li>
      case 'reference': {
        const label = node.refType === 'eqref' ? '(' + value + ')' : value
        return node.refResolved ? <a href={'#' + prefix + anchor(value)}>{label}</a> : <code>{'\\' + node.refType + '{' + value + '}'}</code>
      }
      case 'table': {
        const [header, ...rows] = node.children ?? []
        return <div className="preview-scroll"><table><thead><tr>{header?.children?.map((cell, i) => <th key={i}>{children(cell.children)}</th>)}</tr></thead>
          <tbody>{rows.map((row, i) => <tr key={i}>{row.children?.map((cell, j) => <td key={j}>{children(cell.children)}</td>)}</tr>)}</tbody></table></div>
      }
      case 'math': {
        const formula = model?.formulas[formulaIndex++]
        const Element = node.block ? 'div' : 'span'
        return <Element className={node.block ? 'math-display' : 'math-inline'}>
          {node.labels?.map((label, i) => <span key={i} id={prefix + anchor(label)} />)}
          {formula?.html ? <span dangerouslySetInnerHTML={{ __html: formula.html }} />
            : <span className="math-error"><code>{value}</code>{formula?.error && <small>{formula.error}</small>}</span>}
        </Element>
      }
      default: return null
    }
  }
  return <article className="preview-body">{children(model.nodes)}</article>
}
