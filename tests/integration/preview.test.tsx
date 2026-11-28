// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Preview } from '../../src/app/Preview'
import { en, zh } from '../../src/app/i18n'

afterEach(cleanup)

it('localizes the empty preview', () => {
  const view = render(<Preview strings={zh} />)
  screen.getByText(zh.emptyPreview)
  view.rerender(<Preview strings={en} />)
  screen.getByText(en.emptyPreview)
})

it('renders untrusted HTML as text and keeps external paths inert', () => {
  const view = render(<Preview strings={en} model={{ formulas: [], nodes: [
    { kind: 'raw', format: 'markdown', value: '<iframe src="https://example.test"></iframe>' },
    { kind: 'image', value: 'Cover', url: 'https://example.test/private.png' },
    { kind: 'link', url: 'https://example.test', children: [{ kind: 'text', value: 'External' }] },
  ] }} />)
  screen.getByText('External')
  expect(view.container.querySelectorAll('iframe,img,a')).toHaveLength(0)
})
