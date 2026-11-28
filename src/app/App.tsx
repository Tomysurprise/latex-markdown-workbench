import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react'
import { type Format } from '../core/model'
import type { Report } from '../core/quality'
import { createClient } from '../services/conversion'
import { accepted, copyText, downloadText, FileError, fileLimit, readDocument, suggestedFormat } from '../services/files'
import { Queue } from '../services/queue'
import { Batch } from './Batch'
import { History } from './History'
import { storage, type HistoryEntry, type RecentFile } from '../services/storage'
import { useWorkspace } from './useWorkspace'
import { Editor, type EditorActions } from './Editor'
import { languageStrings, type Key } from './i18n'
import { Diagnostics, Macros, Quality, Toolbox } from './Panels'
import { Preview } from './Preview'
import { formatName, targetOf, type Workspace } from './state'
import type { Entry } from './library'

const sample = {
  latex: '\\section{Fourier series}\n\nA periodic signal can be expressed as:\n\n\\begin{equation}\nf(x)=a_0+\\sum_{n=1}^{\\infty}\\bigl(a_n\\cos nx+b_n\\sin nx\\bigr)\n\\label{eq:fourier}\n\\end{equation}\n\nSee equation \\eqref{eq:fourier}.',
  markdown: '# Fourier series\n\nA periodic signal can be expressed as:\n\n$$\nf(x)=a_0+\\sum_{n=1}^{\\infty}\\bigl(a_n\\cos nx+b_n\\sin nx\\bigr)\n$$',
}
type Panel = 'diagnostics' | 'quality' | 'toolbox' | 'macros' | 'settings' | 'batch' | 'history'
type IconName = 'swap' | 'bolt' | 'copy' | 'download' | 'open' | 'sun' | 'moon' | 'settings' | 'run'
const paths: Record<IconName, ReactNode> = {
  swap: <><path d="M3 8h17l-4-4M21 16H4l4 4" /></>,
  bolt: <path d="m13 2-8 12h6l-1 8 9-12h-6l1-8Z" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 4H6a2 2 0 0 0-2 2v10" /></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3" /></>,
  open: <path d="M4 19h15l2-10H9l-2-3H3v13Z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M19 5l-2 2" /></>,
  moon: <path d="M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z" />,
  settings: <><path d="M4 7h16M4 12h16M4 17h16" /><circle cx="8" cy="7" r="2" fill="var(--surface)" /><circle cx="15" cy="12" r="2" fill="var(--surface)" /><circle cx="10" cy="17" r="2" fill="var(--surface)" /></>,
  run: <path d="m8 5 12 7-12 7V5Z" />,
}
export function Icon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

export function App() {
  const { workspace, setWorkspace, ready, saveState, clearWorkspace } = useWorkspace()
  const [clearing, setClearing] = useState(false)
  const { source, filename, edited, unlocked, options, preferences } = workspace
  const { language, theme, live, layout, split, fontSize, lineHeight } = preferences
  const t = languageStrings[language]
  const [report, setReport] = useState<Report>()
  const [panel, setPanel] = useState<Panel>('diagnostics')
  const [panelOpen, setPanelOpen] = useState(false)
  const [view, setView] = useState<'source' | 'preview'>('source')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [notice, setNotice] = useState<Key>()
  const [runId, setRunId] = useState(0)
  const previousRun = useRef(0)
  const editorGrid = useRef<HTMLDivElement>(null)
  const inputRef = useRef<EditorActions>(null)
  const outputRef = useRef<EditorActions>(null)
  const [focus, setFocus] = useState<'input' | 'output'>('input')
  const client = useRef<ReturnType<typeof createClient> | undefined>(undefined)
  const last = useRef<{ source: string; options: Workspace['options']; edited: string | null } | null>(null)
  const batchClient = useRef<ReturnType<typeof createClient> | undefined>(undefined)
  const [queue] = useState(() => new Queue((value, settings) => {
    batchClient.current ??= createClient()
    return batchClient.current.batch(value, settings)
  }))
  const single = useRef<HTMLInputElement>(null)
  const importId = useRef(0)
  const [fileFailure, setFileFailure] = useState<string>()
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [recent, setRecent] = useState<RecentFile[]>([])
  const [storageError, setStorageError] = useState(false)
  const historyTimer = useRef<number | undefined>(undefined)
  async function reloadHistory() {
    try {
      const [entries, files] = await Promise.all([storage.history(), storage.recent()])
      setHistory(entries)
      setRecent(files)
    } catch { setStorageError(true) }
  }

  useEffect(() => {
    client.current = createClient()
    return () => { client.current?.close(); batchClient.current?.close() }
  }, [])
  useEffect(() => { document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en' }, [language])
  useEffect(() => {
    const requested = runId !== previousRun.current
    if (!ready || (!requested && !live)) return
    let active = true
    const timer = window.setTimeout(() => {
      previousRun.current = runId
      setBusy(true)
      setFailure(undefined)
      client.current?.report(source, options, edited ?? undefined).then(result => {
        if (!active) return
        last.current = { source, options, edited }
        setBusy(false)
        setReport(result)
      }).catch(error => {
        if (!active) return
        setBusy(false)
        setFailure(String(error))
      })
    }, requested ? 0 : 300)
    return () => { active = false; window.clearTimeout(timer) }
  }, [source, options, edited, live, runId, ready])
  useEffect(() => {
    if (clearing || !report || !source.trim() || last.current?.source !== source || last.current?.options !== options || last.current?.edited !== edited) return
    const entry: HistoryEntry = {
      time: Date.now(), filename, source, from: options.from, output: edited ?? report.conversion.output, edited: edited !== null,
      status: report.diagnostics.some(item => item.stage !== 'rendering' && item.severity === 'error') ? 'failed'
        : report.diagnostics.some(item => item.severity !== 'info') ? 'warning' : 'success',
    }
    historyTimer.current = window.setTimeout(() => { void storage.remember(entry).then(reloadHistory).catch(() => setStorageError(true)) }, 850)
    return () => window.clearTimeout(historyTimer.current)
  }, [report, source, options, edited, filename, clearing])
  useEffect(() => {
    if (panelOpen && panel === 'history') void reloadHistory()
  }, [panelOpen, panel])

  const diagnostics = report?.diagnostics ?? []
  const warnings = diagnostics.filter(item => item.severity === 'warning').length
  const errors = diagnostics.filter(item => item.severity === 'error').length
  const output = edited ?? report?.conversion.output ?? ''
  const to = targetOf(options.from)
  const stale = !!report && (last.current?.source !== source || last.current?.options !== options || last.current?.edited !== edited)
  const status = busy && (live || runId !== previousRun.current) ? t.busy : failure ? t.failure + (report ? ' · ' + t.stale : '')
    : !source.trim() && edited === null ? t.start : !live && (!report || stale) ? t.paused
      : !report ? t.busy : stale ? t.stale : errors ? t.errorResult : warnings ? t.warningResult : t.converted
  const updatePrefs = (value: Partial<Workspace['preferences']>) =>
    setWorkspace(current => ({ ...current, preferences: { ...current.preferences, ...value } }))
  const updateOptions = (value: Partial<Workspace['options']>) =>
    setWorkspace(current => ({ ...current, options: { ...current.options, ...value } }))
  const resize = (value: number) => updatePrefs({ split: Math.max(28, Math.min(72, Math.round(value))) })
  function resizeFromPointer(clientX: number) {
    const rect = editorGrid.current?.getBoundingClientRect()
    if (rect?.width) resize((clientX - rect.left) * 100 / rect.width)
  }
  const updateSource = (value: string) => setWorkspace(current => ({ ...current, source: value }))
  const updateOutput = (value: string | null) => setWorkspace(current => ({ ...current, edited: value }))

  function changeDirection(from: Format, reverse = false) {
    if (!reverse && from === options.from) return
    if (reverse && edited !== null && source && !window.confirm(t.confirmReverse)) return
    setWorkspace(current => ({ ...current, source: reverse ? output : current.source, filename: reverse ? '' : current.filename,
      edited: null, unlocked: false, options: { ...current.options, from },
    }))
    last.current = null
    setReport(undefined)
    setFailure(undefined)
    setBusy(false)
    if (reverse) setRunId(value => value + 1)
  }
  async function copy() {
    if (await copyText(output)) setNotice('copied')
    else { setView('source'); setNotice('copyFailure') }
  }
  const allowSize = (file: File) => file.size <= fileLimit || window.confirm(file.name + '\n' + t.largeFile)
  function addBatch(files: File[]) {
    const allowed = files.filter(allowSize)
    if (allowed.length) queue.add(allowed, options)
  }
  async function openFile(file: File) {
    if (!allowSize(file)) return
    const request = ++importId.current
    setFileFailure(undefined)
    try {
      const text = await readDocument(file)
      if (request !== importId.current) return
      setWorkspace(current => ({ ...current, source: text, filename: file.name, edited: null, unlocked: false,
        options: { ...current.options, from: suggestedFormat(file.name, current.options.from) },
      }))
      last.current = null
      setReport(undefined)
      setRunId(value => value + 1)
      void storage.rememberFile({ from: suggestedFormat(file.name, options.from), name: file.name, source: text, time: Date.now() })
        .then(reloadHistory).catch(() => setStorageError(true))
    } catch (error) {
      if (request === importId.current) setFileFailure(file.name + ' · ' + (error instanceof FileError ? t[error.code] : String(error)))
    }
  }
  function drop(event: DragEvent) {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return
    event.preventDefault()
    setDragging(false)
    dragDepth.current = 0
    const files = Array.from(event.dataTransfer.files)
    if (files.length === 1 && !(panelOpen && panel === 'batch')) void openFile(files[0])
    else if (files.length) { addBatch(files); setPanel('batch'); setPanelOpen(true) }
  }
  function insert(entry: Entry) {
    const target = focus === 'output' && unlocked && view === 'source' ? outputRef.current : inputRef.current
    const format = target === outputRef.current && unlocked ? to : options.from
    const formula = entry.display
      ? (options.delimiters === 'slash' ? '\\[\n' + entry.template + '\n\\]' : '$$\n' + entry.template + '\n$$')
      : (options.delimiters === 'slash' ? '\\(' + entry.template + '\\)' : '$' + entry.template + '$')
    target?.insert(format === 'markdown' ? formula : entry.template, entry.fallback ?? '')
  }
  function togglePanel(next: Panel) {
    if (next === panel && panelOpen) setPanelOpen(false)
    else { setPanel(next); setPanelOpen(true) }
  }
  const panels: Panel[] = ['diagnostics', 'quality', 'toolbox', 'macros', 'batch', 'history', 'settings']
  function restoreSource(from: Format, source: string, filename: string, edited: string | null = null) {
    setWorkspace(current => ({ ...current, source, filename, edited, unlocked: edited !== null, options: { ...current.options, from } }))
    setReport(undefined)
    setRunId(value => value + 1)
  }
  async function changeStorage(operation: () => Promise<void>) {
    try { await operation(); await reloadHistory() }
    catch { setStorageError(true) }
  }
  async function clearAll() {
    if (!window.confirm(t.confirmClear)) return
    setClearing(true)
    window.clearTimeout(historyTimer.current)
    importId.current++
    try {
      await clearWorkspace()
      queue.remove(new Set(queue.snapshot().map(item => item.id)))
      last.current = null
      setReport(undefined)
      setFailure(undefined)
      setBusy(false)
      setFileFailure(undefined)
      setNotice(undefined)
      setPanelOpen(false)
      setStorageError(false)
      setHistory([])
      setRecent([])
    } catch { setStorageError(true) }
    finally { setClearing(false) }
  }

  if (!ready) return <div className={'app ' + theme}><main role="status">{t.syncing}</main></div>
  return <div className={'app ' + theme} style={{ '--editor-size': fontSize + 'px' } as CSSProperties}>
    <header className="masthead">
      <div className="brand"><span className="brand-mark" aria-hidden="true">ƒ</span><div>
        <h1>{t.brand}</h1><div className="brand-subtitle">{t.subtitle}</div>
      </div></div>
      <div className="header-actions">
        <span className="local"><i />{t.local}</span>
        <button className="button icon-button" aria-label={t.theme} title={t.theme} onClick={() => updatePrefs({ theme: theme === 'light' ? 'dark' : 'light' })}>
          <Icon name={theme === 'light' ? 'moon' : 'sun'} />
        </button>
        <label className="sr-only" htmlFor="language">{t.language}</label>
        <select id="language" value={language} onChange={event => updatePrefs({ language: event.target.value === 'en' ? 'en' : 'zh' })}>
          <option value="zh">中文</option><option value="en">English</option>
        </select>
        <button className="button icon-button" aria-label={t.settings} title={t.settings} onClick={() => togglePanel('settings')}><Icon name="settings" /></button>
      </div>
    </header>
    <main inert={clearing} className={dragging ? 'dragging' : undefined}
      onDragEnter={event => {
        if (Array.from(event.dataTransfer.types).includes('Files')) { event.preventDefault(); dragDepth.current++; setDragging(true) }
      }}
      onDragOver={event => { if (Array.from(event.dataTransfer.types).includes('Files')) event.preventDefault() }}
      onDragLeave={() => { if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false) } }}
      onDrop={drop}>
      <input type="file" hidden ref={single} accept={accepted} data-testid="single-file" onChange={event => {
        const file = event.target.files?.[0]
        if (file) void openFile(file)
        event.target.value = ''
      }} />
      <div className="workspace-heading"><h2>{t.workspace}</h2>{filename && <span className="filename">{filename}</span>}</div>
      <div className="toolbar">
        <div className="control-row">
          <label className="field">{t.direction}<select aria-label={t.direction} value={options.from} onChange={event => changeDirection(event.target.value as Format)}>
            <option value="latex">LaTeX → Markdown</option><option value="markdown">Markdown → LaTeX</option>
          </select></label>
          <button className="button icon-button" aria-label={t.direction + ' ↔'} title={t.direction} onClick={() => changeDirection(to)}><Icon name="swap" /></button>
          {options.from === 'latex' ? <>
            <label className="field">{t.delimiters}<select value={options.delimiters} onChange={event => updateOptions({ delimiters: event.target.value as Workspace['options']['delimiters'] })}>
              <option value="dollar">{t.dollar}</option><option value="slash">{t.slash}</option><option value="preserve">{t.preserve}</option>
            </select></label>
            <label className="field">{t.scope}<select value={options.scope} onChange={event => updateOptions({ scope: event.target.value as Workspace['options']['scope'] })}>
              <option value="auto">{t.auto}</option><option value="formula">{t.formula}</option><option value="document">{t.document}</option>
            </select></label>
          </> : <label className="field">{t.latexMode}<select value={options.latexMode} onChange={event => updateOptions({ latexMode: event.target.value as Workspace['options']['latexMode'] })}>
            <option value="fragment">{t.fragment}</option><option value="document">{t.document}</option>
          </select></label>}
        </div>
        <div className="control-row">
          <label className="switch"><input type="checkbox" checked={live} onChange={event => updatePrefs({ live: event.target.checked })} /><Icon name="bolt" />{t.live}</label>
          <button className="button primary" aria-label={t.run} onClick={() => setRunId(value => value + 1)}><Icon name="run" />{t.convert}</button>
        </div>
      </div>
      <div ref={editorGrid} className={'editors ' + layout}
        style={{ '--input-fr': split + 'fr', '--output-fr': (100 - split) + 'fr' } as CSSProperties}>
        <section className="sheet" onFocusCapture={() => setFocus('input')}>
          <header className="sheet-header"><div><h3>{t.input}</h3><span className="badge">{formatName[options.from]}</span></div>
            <div className="control-row">
              <button className="button icon-button" aria-label={t.open} title={t.open} onClick={() => single.current?.click()}><Icon name="open" /></button>
              {!source && <button className="button" onClick={() => updateSource(sample[options.from])}>{t.example}</button>}
              <button className="button icon-button" title={t.undo} aria-label={t.undo} onClick={() => inputRef.current?.undo()}>↶</button>
              <button className="button icon-button" title={t.redo} aria-label={t.redo} onClick={() => inputRef.current?.redo()}>↷</button>
              <button className="button" disabled={!source} onClick={() => updateSource('')}>{t.clear}</button>
            </div></header>
          <Editor actions={inputRef} language={language} label={t.input} empty={t.write} value={source} format={options.from}
            size={fontSize} lineHeight={lineHeight} onChange={updateSource} />
          <footer className="sheet-footer"><span>{source.length.toLocaleString()} {t.characters}</span><span>{filename || (options.from === 'latex' ? '.tex' : '.md')}</span></footer>
        </section>
        <div className="splitter" role="separator" aria-label={t.resize} aria-orientation="vertical"
          aria-valuemin={28} aria-valuemax={72} aria-valuenow={split} tabIndex={0}
          onPointerDown={event => {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            resizeFromPointer(event.clientX)
          }}
          onPointerMove={event => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeFromPointer(event.clientX)
          }}
          onKeyDown={event => {
            const steps: Record<string, number> = { ArrowLeft: split - 3, ArrowRight: split + 3, Home: 28, End: 72 }
            if (!Object.hasOwn(steps, event.key)) return
            event.preventDefault()
            resize(steps[event.key])
          }} />
        <section className="sheet" onFocusCapture={() => setFocus('output')}>
          <header className="sheet-header"><div><h3>{t.output}</h3><span className="badge">{formatName[to]}</span></div>
            <div className="control-row view-toggle">
              <button className="button" aria-pressed={view === 'source'} onClick={() => setView('source')}>{t.source}</button>
              <button className="button" aria-pressed={view === 'preview'} onClick={() => setView('preview')}>{t.preview}</button>
            </div></header>
          <div className="output-view" hidden={view !== 'source'}>
            <Editor actions={outputRef} language={language} label={t.output} empty={t.emptyPreview} value={output} format={to}
              readOnly={!unlocked} size={fontSize} lineHeight={lineHeight} onChange={updateOutput} />
          </div>
          {view === 'preview' && <div className="preview"><Preview model={report?.preview} strings={t} /></div>}
          <footer className="sheet-footer"><span>{edited !== null ? t.edited : output.length.toLocaleString() + ' ' + t.characters}</span>
            <div className="control-row">
              {edited !== null && <button className="button" onClick={() => updateOutput(null)}>{t.reset}</button>}
              <button className="button" onClick={() => { setWorkspace(current => ({ ...current, unlocked: !current.unlocked })); setView('source') }}>
                {unlocked ? t.lock : t.unlock}</button>
              <button className="button icon-button" disabled={!output} aria-label={t.copy} title={t.copy} onClick={copy}><Icon name="copy" /></button>
              <button className="button icon-button" disabled={!output} aria-label={t.download} title={t.download}
                onClick={() => downloadText(output, filename, to)}><Icon name="download" /></button>
            </div></footer>
        </section>
      </div>
      <div className="workspace-footer">
        <div className="control-row"><span className={'status ' + (errors ? 'error' : warnings ? 'warning' : '')}><i />{status}</span>
          {(warnings > 0 || errors > 0) && <span className="muted">{errors} {t.errors} · {warnings} {t.warnings}</span>}
          <span className={storageError || saveState === 'saveFailure' ? 'error' : 'muted'} role="status">{t[storageError ? 'saveFailure' : saveState]}</span>
          {notice && <span className="muted" role="status">{t[notice]}</span>}</div>
        <button className="button" disabled={!output || (stale && edited === null)} onClick={() => changeDirection(to, true)}><Icon name="swap" />{t.reverse}</button>
      </div>
      {failure && <p className="error" role="alert">{failure}</p>}
      {fileFailure && <p className="error" role="alert">{fileFailure}</p>}
      <nav className="panel-tabs" aria-label={t.workspace}>{panels.map(key =>
        <button className="button" key={key} aria-expanded={panelOpen && panel === key} onClick={() => togglePanel(key)}>
          {t[key]}{key === 'diagnostics' && warnings + errors > 0 && <span className="count">{warnings + errors}</span>}
        </button>)}</nav>
      {panelOpen && <section className="dock" aria-label={t[panel]}>
        <header className="dock-header"><h2>{t[panel]}</h2><button className="button icon-button" aria-label={t.close} onClick={() => setPanelOpen(false)}>×</button></header>
        {panel === 'diagnostics' && <Diagnostics items={diagnostics} language={language} strings={t} jump={stale ? undefined : offset => inputRef.current?.focusAt(offset)} />}
        {panel === 'quality' && <Quality report={report} strings={t} language={language} />}
        {panel === 'toolbox' && <Toolbox strings={t} language={language} insert={insert} />}
        {panel === 'macros' && <Macros imported={report?.conversion.document.macros ?? []} manual={options.macros} diagnostics={diagnostics} strings={t}
          language={language} update={macros => updateOptions({ macros })} />}
        {panel === 'batch' && <Batch queue={queue} options={options} language={language} strings={t} onFiles={files => {
          setDragging(false); dragDepth.current = 0; addBatch(files)
        }} />}
        {panel === 'history' && <History history={history} recent={recent} language={language} strings={t}
          restore={entry => restoreSource(entry.from, entry.source, entry.filename, entry.edited ? entry.output : null)}
          restoreFile={file => restoreSource(file.from, file.source, file.name)}
          remove={id => { if (window.confirm(t.confirmRecord)) void changeStorage(() => storage.removeHistory(id)) }}
          removeFile={name => { if (window.confirm(t.confirmRecord)) void changeStorage(() => storage.removeRecent(name)) }}
          clear={() => { if (window.confirm(t.confirmHistory)) {
            window.clearTimeout(historyTimer.current)
            void changeStorage(() => storage.clearHistory())
          } }} />}
        {panel === 'settings' && <div className="control-row">
          <label className="field">{t.language}<select value={language} onChange={event => updatePrefs({ language: event.target.value === 'en' ? 'en' : 'zh' })}>
            <option value="zh">中文</option><option value="en">English</option>
          </select></label>
          <label className="field">{t.theme}<select value={theme} onChange={event => updatePrefs({ theme: event.target.value === 'dark' ? 'dark' : 'light' })}>
            <option value="light">{t.light}</option><option value="dark">{t.dark}</option>
          </select></label>
          <label className="field">{t.delimiters}<select value={options.delimiters} onChange={event => updateOptions({ delimiters: event.target.value as Workspace['options']['delimiters'] })}>
            <option value="dollar">{t.dollar}</option><option value="slash">{t.slash}</option><option value="preserve">{t.preserve}</option>
          </select></label>
          <label className="field">{t.latexMode}<select value={options.latexMode} onChange={event => updateOptions({ latexMode: event.target.value as Workspace['options']['latexMode'] })}>
            <option value="fragment">{t.fragment}</option><option value="document">{t.document}</option>
          </select></label>
          <label className="field">{t.layout}<select value={layout} onChange={event => updatePrefs({ layout: event.target.value === 'stacked' ? 'stacked' : 'columns' })}>
            <option value="columns">{t.columns}</option><option value="stacked">{t.stacked}</option>
          </select></label>
          <label className="field">{t.fontSize}<select value={fontSize} onChange={event => updatePrefs({ fontSize: +event.target.value })}>
            {[12, 13, 14, 15, 16, 17, 18, 20].map(size => <option key={size}>{size}</option>)}
          </select></label>
          <label className="field">{t.lineHeight}<select value={lineHeight} onChange={event => updatePrefs({ lineHeight: +event.target.value })}>
            {[1.4, 1.5, 1.65, 1.8, 2].map(size => <option key={size}>{size}</option>)}
          </select></label>
          <button className="button error" onClick={clearAll}>{t.clearData}</button>
        </div>}
      </section>}
    </main>
  </div>
}
