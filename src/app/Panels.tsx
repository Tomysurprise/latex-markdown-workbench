import { useState, type FormEvent } from 'react'
import type { Diagnostic, Macro } from '../core/model'
import type { Report } from '../core/quality'
import { library, type Entry } from './library'
import { message, type Language, type Strings } from './i18n'

export function Diagnostics({ items, strings: t, language, jump }: {
  items: Diagnostic[]; strings: Strings; language: Language; jump?: (offset: number) => void
}) {
  const [filter, setFilter] = useState('all')
  const visible = items.filter(item => filter === 'all' || item.severity === filter)
  return <>
    <label className="field">{t.diagnostics}<select value={filter} onChange={event => setFilter(event.target.value)}>
      <option value="all">{t.all}</option><option value="error">{t.errors}</option>
      <option value="warning">{t.warnings}</option><option value="info">{t.info}</option>
    </select></label>
    {visible.length ? <ul className="diagnostics-list">{visible.map((item, index) => {
      const location = item.source?.start
      const stage = item.stage === 'rendering' ? t.rendering : item.stage === 'quality' ? t.structure : t.conversion
      const severity = item.severity === 'error' ? t.errors : item.severity === 'warning' ? t.warnings : t.info
      return <li key={index} className={item.severity}>
        <div className="diagnostic-top"><strong>{message(item.code, language)}</strong><span>{severity} · {stage}</span></div>
        {location && (jump
          ? <button className="text-button" onClick={() => jump(location.offset)}>{t.line} {location.line}, {t.column} {location.column}</button>
          : <span>{t.line} {location.line}, {t.column} {location.column}</span>)}
        {item.detail && <code>{item.detail}</code>}
        {item.source?.raw && <details><summary>{t.original}</summary><pre>{item.source.raw}</pre></details>}
      </li>
    })}</ul> : <p className="muted">{t.noDiagnostics}</p>}
    {!!visible.length && <p className="muted">{t.diagnosticHelp}</p>}
  </>
}

export function Quality({ report, strings: t, language }: { report?: Report; strings: Strings; language: Language }) {
  const [diff, setDiff] = useState(false)
  if (!report) return <p className="muted">{t.noResult}</p>
  const { conversion: { statistics: input }, outputStatistics: output, diagnostics } = report
  const pairs = [
    [t.characters, report.inputLength + ' → ' + report.outputLength], [t.inline, input.inline + ' → ' + output.inline],
    [t.blocks, input.block + ' → ' + output.block], [t.nodes, input.nodes - input.raw],
    [t.raw, input.raw + ' → ' + output.raw], [t.labels, input.labels + ' → ' + output.labels],
    [t.numbered, input.numbered + ' → ' + output.numbered], [t.references, input.resolved + ' / ' + input.references],
    [t.rendering, report.rendered + ' / ' + (report.rendered + report.renderFailures)],
    [t.errors, diagnostics.filter(item => item.severity === 'error').length],
    [t.warnings, diagnostics.filter(item => item.severity === 'warning').length],
  ]
  return <>
    <dl className="stats">{pairs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p className={report.risk ? 'warning' : 'muted'}>{report.risk ? t.risk : t.noRisk}</p>
    {diagnostics.some(item => item.stage === 'quality') && <ul>{diagnostics.filter(item => item.stage === 'quality').map((item, index) =>
      <li key={index}>{message(item.code, language)} {item.detail}</li>)}</ul>}
    <button className="button" aria-expanded={diff} onClick={() => setDiff(!diff)}>{t.diff}</button>
    {diff && (report.changes ? <pre className="diff">{report.changes.map((change, index) =>
      <span key={index} className={'diff-' + change.kind}>{change.text.split(/(?<=\n)/).filter(Boolean).map(line => (change.kind === 'add' ? '+ ' : change.kind === 'remove' ? '− ' : '  ') + line).join('')}</span>)}</pre>
      : <p>{t.diffLimit}</p>)}
  </>
}

export function Toolbox({ strings: t, language, insert }: { strings: Strings; language: Language; insert: (entry: Entry) => void }) {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const entries = library.filter(group => !category || group.en === category).map(group => ({
    ...group, entries: group.entries.filter(entry => [entry.en, entry.zh, entry.template, group.en, group.zh]
      .some(value => value.toLowerCase().includes(search.trim().toLowerCase()))),
  })).filter(group => group.entries.length)
  return <>
    <div className="control-row">
      <input className="search" type="search" aria-label={t.search} placeholder={t.search} value={search} onChange={event => setSearch(event.target.value)} />
      <select aria-label={t.all} value={category} onChange={event => setCategory(event.target.value)}>
        <option value="">{t.all}</option>{library.map(group => <option key={group.en} value={group.en}>{group[language]}</option>)}
      </select>
    </div>
    {entries.length ? entries.map(group => <section className="library-group" key={group.en}>
      <h3>{group[language]}</h3><div className="library-items">{group.entries.map(entry =>
        <button key={entry.en} className="button library-entry" onMouseDown={event => event.preventDefault()}
          onClick={() => insert(entry)} title={entry.template.replace('§', entry.fallback ?? '')}>
          <span>{entry[language]}</span><code>{entry.template.split('\n')[0].replace('§', entry.fallback ?? '')}</code>
        </button>)}</div>
    </section>) : <p className="muted">{t.noFormulas}</p>}
  </>
}

export function Macros({ imported, manual, diagnostics, update, strings: t, language }: {
  imported: Macro[]; manual: Macro[]; diagnostics: Diagnostic[]; update: (macros: Macro[]) => void; strings: Strings; language: Language
}) {
  const [name, setName] = useState('')
  const [args, setArgs] = useState(0)
  const [definition, setDefinition] = useState('')
  const [editing, setEditing] = useState<number>()
  const [invalid, setInvalid] = useState(false)
  function reset() { setName(''); setArgs(0); setDefinition(''); setEditing(undefined); setInvalid(false) }
  function submit(event: FormEvent) {
    event.preventDefault()
    const key = name.trim()
    if (!/^\\[a-zA-Z]+$/.test(key) || !definition.trim() || !Number.isInteger(args) || args < 0 || args > 9) { setInvalid(true); return }
    const macro: Macro = { name: key, args, body: definition, source: 'manual' }
    const index = editing ?? manual.findIndex(value => value.name === key)
    update(index === -1 ? [...manual, macro] : manual.map((value, i) => i === index ? macro : value))
    reset()
  }
  return <>
    <form onSubmit={submit} className="macro-form">
      <label className="field">{t.name}<input value={name} placeholder="\RR" onChange={event => setName(event.target.value)} /></label>
      <label className="field">{t.params}<input type="number" min={0} max={9} value={args} onChange={event => setArgs(event.target.valueAsNumber || 0)} /></label>
      <label className="field macro-definition">{t.definition}<textarea value={definition} onChange={event => setDefinition(event.target.value)} /></label>
      <button className="button primary" type="submit">{editing === undefined ? t.add : t.save}</button>
      {editing !== undefined && <button className="button" type="button" onClick={reset}>{t.cancel}</button>}
    </form>
    {invalid && <p className="error" role="alert">{t.macroInvalid}</p>}
    {diagnostics.filter(item => item.code.includes('macro')).map((item, index) =>
      <p className="warning" key={index}>{message(item.code, language)} <code>{item.detail}</code></p>)}
    {[...manual, ...imported].map((macro, index) => <div className="record" key={index}>
      <code>{macro.name} [{macro.args}] {macro.body}</code><span className="badge">{t[macro.source]}</span>
      {macro.source === 'manual' && <><button className="button" onClick={() => { setName(macro.name); setArgs(macro.args); setDefinition(macro.body); setEditing(index) }}>{t.edit}</button>
        <button className="button" onClick={() => { update(manual.filter((_, i) => i !== index)); reset() }}>{t.remove}</button></>}
    </div>)}
    {!manual.length && !imported.length && <p className="muted">{t.noMacros}</p>}
  </>
}
