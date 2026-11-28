import { useEffect, useRef, useState } from 'react'
import { clearPreferences, readPreferences, storage, writePreferences } from '../services/storage'
import { initial, type Workspace } from './state'

export function useWorkspace() {
  const [workspace, setWorkspace] = useState<Workspace>(() => ({
    ...initial, preferences: { ...initial.preferences, ...readPreferences() },
  }))
  const [ready, setReady] = useState(false)
  const [saveState, setSaveState] = useState<'saved' | 'syncing' | 'saveFailure'>('syncing')
  const current = useRef(workspace)
  const saved = useRef<Workspace | undefined>(undefined)
  const next = useRef(0)
  const suspended = useRef(false)
  const saveTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    let active = true
    storage.load().then(value => {
      if (!active) return
      if (value) {
        const restored = { ...initial, ...value, options: { ...initial.options, ...value.options },
          preferences: { ...initial.preferences, ...value.preferences } }
        setWorkspace(restored)
        saved.current = restored
      }
      setSaveState('saved')
    }).catch(() => { if (active) setSaveState('saveFailure') })
      .finally(() => { if (active) setReady(true) })
    return () => { active = false }
  }, [])
  useEffect(() => { current.current = workspace }, [workspace])
  useEffect(() => {
    if (!ready || suspended.current || saved.current === workspace) return
    const id = ++next.current
    let active = true
    const indicator = window.setTimeout(() => { if (active) setSaveState('syncing') }, 50)
    const timer = window.setTimeout(() => {
      if (suspended.current) return
      storage.save(workspace).then(() => {
        if (active && id === next.current) { saved.current = workspace; setSaveState('saved') }
      }).catch(() => { if (active && id === next.current) setSaveState('saveFailure') })
    }, 500)
    saveTimer.current = timer
    return () => { active = false; window.clearTimeout(timer); window.clearTimeout(indicator) }
  }, [ready, workspace])
  useEffect(() => {
    writePreferences(workspace.preferences)
  }, [workspace.preferences])
  useEffect(() => {
    if (!ready) return
    function flush() {
      const value = current.current
      if (!suspended.current && saved.current !== value) void storage.save(value).catch(() => {})
    }
    function visibility() { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [ready])
  async function clearWorkspace() {
    suspended.current = true
    window.clearTimeout(saveTimer.current)
    next.current++
    setSaveState('syncing')
    try {
      await storage.clear()
      clearPreferences()
      current.current = initial
      saved.current = initial
      setWorkspace(initial)
      setSaveState('saved')
    } catch (error) {
      setSaveState('saveFailure')
      throw error
    } finally { suspended.current = false }
  }
  return { workspace, setWorkspace, ready, saveState, clearWorkspace }
}
