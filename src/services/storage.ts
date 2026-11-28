import Dexie, { type EntityTable } from 'dexie'
import type { Workspace } from '../app/state'
import type { Format } from '../core/model'

export interface HistoryEntry {
  id?: number
  time: number
  from: Format
  filename: string
  source: string
  output: string
  edited: boolean
  status: 'success' | 'warning' | 'failed'
}
export interface RecentFile {
  name: string
  time: number
  from: Format
  source: string
}
class WorkspaceDatabase extends Dexie {
  draft!: EntityTable<{ id: number; value: Workspace }, 'id'>
  history!: EntityTable<HistoryEntry, 'id'>
  recent!: EntityTable<RecentFile, 'name'>
  constructor(name: string) {
    super(name)
    this.version(1).stores({ draft: 'id', history: '++id,time', recent: 'name,time' })
  }
}
const storageKey = 'lm-workbench.preferences'
export function readPreferences(): Partial<Workspace['preferences']> {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<string, unknown>
    const preferences: Partial<Workspace['preferences']> = {}
    if (value.language === 'en' || value.language === 'zh') preferences.language = value.language
    if (value.theme === 'light' || value.theme === 'dark') preferences.theme = value.theme
    return preferences
  } catch { return {} }
}
export function writePreferences(value: Workspace['preferences']) {
  try { localStorage.setItem(storageKey, JSON.stringify({ theme: value.theme, language: value.language })) }
  catch { /* IndexedDB retains the complete preferences when it is available. */ }
}
export function clearPreferences() {
  try { localStorage.removeItem(storageKey) } catch { /* Access can be blocked by browser settings. */ }
}
export function createStorage(name = 'lm-workbench') {
  const db = new WorkspaceDatabase(name)
  return {
    load: async () => db.draft.get(1).then(record => record?.value),
    save: async (value: Workspace) => { await db.draft.put({ id: 1, value }) },
    history: () => db.history.orderBy('time').reverse().toArray(),
    recent: () => db.recent.orderBy('time').reverse().toArray(),
    async remember(entry: HistoryEntry) {
      return db.transaction('rw', db.history, async () => {
        const latest = await db.history.orderBy('time').last()
        if (latest?.source === entry.source && latest.from === entry.from && latest.filename === entry.filename
          && latest.output === entry.output && latest.status === entry.status && latest.edited === entry.edited) return
        if (entry.source.length + entry.output.length > 2_000_000) return
        await db.history.add(entry)
        const entries = await db.history.orderBy('time').reverse().toArray()
        let size = 0
        const extra = entries.filter((item, index) => {
          size += item.source.length + item.output.length
          return index >= 40 || size > 5_000_000
        })
        await db.history.bulkDelete(extra.flatMap(item => item.id === undefined ? [] : [item.id]))
      })
    },
    async rememberFile(file: RecentFile) {
      return db.transaction('rw', db.recent, async () => {
        await db.recent.put(file.source.length > 1_000_000 ? { ...file, source: '' } : file)
        const entries = await db.recent.orderBy('time').reverse().offset(12).primaryKeys()
        await db.recent.bulkDelete(entries)
      })
    },
    async removeHistory(id: number) { await db.history.delete(id) },
    async removeRecent(name: string) { await db.recent.delete(name) },
    async clearHistory() { await db.history.clear() },
    async clear() {
      await db.transaction('rw', db.draft, db.history, db.recent, async () => {
        await db.draft.clear()
        await db.history.clear()
        await db.recent.clear()
      })
    },
    async destroy() { await db.delete() },
  }
}
export const storage = createStorage()
