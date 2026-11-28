import { useRef, useState, useSyncExternalStore } from 'react'
import type { Format, Options } from '../core/model'
import { accepted, downloadBlob, downloadText, makeZip, outputName } from '../services/files'
import type { Queue } from '../services/queue'
import { Diagnostics } from './Panels'
import { targetOf } from './state'
import type { Language, Strings } from './i18n'

export function Batch({ queue, options, language, strings: t, onFiles }: {
  queue: Queue; options: Options; language: Language; strings: Strings; onFiles: (files: File[]) => void
}) {
  const jobs = useSyncExternalStore(queue.subscribe, queue.snapshot)
  const [selected, setSelected] = useState<Set<number>>(() => new Set())
  const [detail, setDetail] = useState<number>()
  const [zipBusy, setZipBusy] = useState(false)
  const [zipError, setZipError] = useState('')
  const files = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement>(null)
  const supported = 'webkitdirectory' in document.createElement('input')
  const stats = (['waiting', 'running', 'success', 'warning', 'failed', 'canceled'] as const)
    .map(status => [status, jobs.filter(job => job.status === status).length] as const)
  const pending = jobs.filter(job => job.status === 'waiting' || job.status === 'running').length
  const exports = jobs.filter(job => job.result?.output)
  const active = new Set(jobs.filter(job => selected.has(job.id)).map(job => job.id))
  function pick(list: FileList | null) { if (list?.length) onFiles(Array.from(list)) }
  function toggle(id: number) {
    setSelected(value => {
      const next = new Set(value)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  async function zip() {
    setZipBusy(true)
    setZipError('')
    try {
      const data = await makeZip(exports.map(job => ({
        name: outputName(job.file.name, targetOf(job.options.from)), value: job.result?.output ?? '',
      })))
      downloadBlob(new Blob([data], { type: 'application/zip' }), 'converted.zip')
    } catch (error) { setZipError(String(error)) }
    finally { setZipBusy(false) }
  }
  return <>
    <div className="control-row">
      <input type="file" hidden ref={files} data-testid="batch-files" accept={accepted} multiple
        onChange={event => { pick(event.target.files); event.target.value = '' }} />
      {supported && <input type="file" hidden ref={folder} data-testid="folder-files" webkitdirectory="" multiple
        onChange={event => { pick(event.target.files); event.target.value = '' }} />}
      <button className="button" onClick={() => files.current?.click()}>{t.multiple}</button>
      <button className="button" title={!supported ? t.folderFallback : undefined} onClick={() => (supported ? folder : files).current?.click()}>{t.folder}</button>
      <button className="button" disabled={!pending} onClick={() => queue.cancel()}>{t.cancelWaiting}</button>
      <button className="button" disabled={!active.size} onClick={() => queue.retry(active, options)}>{t.requeue}</button>
      <button className="button" disabled={!active.size} onClick={() => { queue.remove(active); setSelected(new Set()) }}>{t.removeSelected}</button>
      <button className="button primary" disabled={!exports.length || zipBusy} onClick={zip}>{t.zip}</button>
    </div>
    {zipError && <p className="error" role="alert">{t.failed} · {zipError}</p>}
    <div className="dropzone" onDragOver={event => { event.preventDefault(); event.stopPropagation() }}
      onDrop={event => { event.preventDefault(); event.stopPropagation(); pick(event.dataTransfer.files) }}>{t.drop}</div>
    {jobs.length ? <>
      <div className="control-row batch-summary">
        <progress aria-label={t.status} value={jobs.length - pending} max={jobs.length} />
        <span>{jobs.length - pending}/{jobs.length}</span>
        {stats.map(([status, count]) => <span className={'badge ' + status} key={status}>{t[status]} {count}</span>)}
      </div>
      <label className="field"><input type="checkbox" checked={active.size === jobs.length}
        onChange={event => setSelected(event.target.checked ? new Set(jobs.map(job => job.id)) : new Set())} />{t.selectAll}</label>
      {jobs.map(job => <div className="job" key={job.id}>
        <div className="record">
          <input type="checkbox" checked={selected.has(job.id)} aria-label={t.selectFile + ' ' + job.file.name} onChange={() => toggle(job.id)} />
          <strong className="job-name">{job.file.webkitRelativePath || job.file.name}</strong>
          <select aria-label={t.direction + ' ' + job.file.name} disabled={job.status === 'running'} value={job.options.from}
            onChange={event => queue.changeDirection(job.id, event.target.value as Format, options)}>
            <option value="latex">LaTeX → Markdown</option><option value="markdown">Markdown → LaTeX</option>
          </select>
          <span className={'badge ' + job.status}>{t[job.status]}</span>
          <button className="button" disabled={job.status === 'running'} onClick={() => queue.retry(new Set([job.id]), options)}>{t.retry}</button>
          <button className="button" disabled={!job.result?.output}
            onClick={() => downloadText(job.result?.output ?? '', job.file.name, targetOf(job.options.from))}>{t.download}</button>
          {!!job.result?.document.diagnostics.length && <button className="button" aria-expanded={detail === job.id}
            onClick={() => setDetail(detail === job.id ? undefined : job.id)}>{t.diagnostics}</button>}
        </div>
        {job.error && <p className="error">{job.fileError ? t[job.fileError] : job.error}</p>}
        {detail === job.id && job.result && <Diagnostics items={job.result.document.diagnostics} strings={t} language={language} />}
      </div>)}
    </> : <p className="muted">{t.noBatch}</p>}
  </>
}
