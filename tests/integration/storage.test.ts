import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { initial } from '../../src/app/state'
import { createStorage } from '../../src/services/storage'

describe('local workspace', () => {
  it('persists drafts, recent files and conversion history and clears them transactionally', async () => {
    const db = createStorage('workspace-test')
    const reopened = createStorage('workspace-test')
    try {
      await db.save({ ...initial, source: 'x^2', edited: '$y$', unlocked: true, preferences: { ...initial.preferences, language: 'en' } })
      await db.rememberFile({ name: 'source.tex', time: 1, from: 'latex', source: 'x^2' })
      const entry = { filename: 'source.tex', time: 2, source: 'x^2', output: '$y$', from: 'latex' as const, edited: true, status: 'success' as const }
      await db.remember(entry)
      await db.remember({ ...entry, time: 3 })
      expect(await reopened.load()).toMatchObject({ source: 'x^2', edited: '$y$', unlocked: true, preferences: { language: 'en' } })
      expect(await reopened.history()).toHaveLength(1)
      expect(await reopened.recent()).toHaveLength(1)
      await db.clear()
      expect(await reopened.load()).toBeUndefined()
      expect(await reopened.history()).toEqual([])
      expect(await reopened.recent()).toEqual([])
    } finally { await reopened.destroy() }
  })
  it('bounds conversion history and supports deleting one entry', async () => {
    const db = createStorage('workspace-history-limit-test')
    try {
      for (let i = 0; i < 45; i++) {
        await db.remember({ filename: '', time: i, source: String(i), output: String(i), from: 'markdown', edited: false, status: 'success' })
      }
      const entries = await db.history()
      expect(entries).toHaveLength(40)
      expect(entries[0].source).toBe('44')
      expect(entries.at(-1)?.source).toBe('5')
      await db.removeHistory(entries[0].id!)
      expect((await db.history())[0].source).toBe('43')
    } finally { await db.destroy() }
  })
})
