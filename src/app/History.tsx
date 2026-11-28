import { useState } from 'react'
import { type HistoryEntry, type RecentFile } from '../services/storage'
import { formatName, targetOf } from './state'
import type { Language, Strings } from './i18n'

export function History({ history, recent, language, strings: t, restore, restoreFile, remove, removeFile, clear }: {
  history: HistoryEntry[]; recent: RecentFile[]; language: Language; strings: Strings
  restore: (entry: HistoryEntry) => void; restoreFile: (file: RecentFile) => void
  remove: (id: number) => void; removeFile: (name: string) => void; clear: () => void
}) {
  const [view, setView] = useState<number>()
  const date = (timestamp: number) => new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp)
  return <>
    <div className="control-row">
      <button className="button" disabled={!history.length} onClick={clear}>{t.clearHistory}</button>
      <span className="muted">{t.liveHistory}</span>
    </div>
    {history.length ? history.map(entry => <div key={entry.id} className="history-entry">
      <div className="record">
        <strong>{entry.filename || formatName[entry.from] + ' → ' + formatName[targetOf(entry.from)]}</strong>
        {!!entry.filename && <span>{formatName[entry.from]} → {formatName[targetOf(entry.from)]}</span>}
        <time dateTime={new Date(entry.time).toISOString()}>{date(entry.time)}</time>
        <span className={'badge ' + entry.status}>{t[entry.status]}</span>
        <button className="button" aria-expanded={entry.id === view}
          onClick={() => setView(view === entry.id ? undefined : entry.id)}>{t.preview}</button>
        <button className="button" onClick={() => restore(entry)}>{t.restore}</button>
        <button className="button" disabled={entry.id === undefined} onClick={() => entry.id !== undefined && remove(entry.id)}>{t.remove}</button>
      </div>
      {view === entry.id && <div className="history-preview">
        <div><strong>{t.input}</strong><pre>{entry.source}</pre></div>
        <div><strong>{t.output}</strong><pre>{entry.output}</pre></div>
      </div>}
    </div>) : <p className="muted">{t.noHistory}</p>}
    <h3>{t.recent}</h3>
    {recent.map(file => <div key={file.name} className="record">
      <strong>{file.name}</strong><time dateTime={new Date(file.time).toISOString()}>{date(file.time)}</time>
      <button className="button" disabled={!file.source} onClick={() => restoreFile(file)}>{t.restore}</button>
      <button className="button" onClick={() => removeFile(file.name)}>{t.remove}</button>
    </div>)}
  </>
}
