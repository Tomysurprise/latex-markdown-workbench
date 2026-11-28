import { useEffect, useLayoutEffect, useRef, type Ref } from 'react'
import { Annotation, Compartment, EditorState, Transaction } from '@codemirror/state'
import { EditorView, placeholder } from '@codemirror/view'
import { StreamLanguage } from '@codemirror/language'
import { markdown } from '@codemirror/lang-markdown'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { redo, undo, indentWithTab } from '@codemirror/commands'
import { keymap } from '@codemirror/view'
import { basicSetup } from 'codemirror'
import type { Format } from '../core/model'
import { chineseEditor, type Language } from './i18n'

const external = Annotation.define<boolean>()
export interface EditorActions {
  focusAt(offset: number): void
  insert(template: string, fallback: string): void
  undo(): void
  redo(): void
}

interface Props {
  value: string
  format: Format
  language: Language
  label: string
  empty: string
  readOnly?: boolean
  size: number
  lineHeight: number
  onChange: (value: string) => void
  actions?: Ref<EditorActions | null>
}

export function Editor({ actions, ...props }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const latest = useRef(props)
  const config = useRef(new Compartment())
  useLayoutEffect(() => { latest.current = props })
  useEffect(() => {
    const editor = new EditorView({
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          basicSetup, keymap.of([indentWithTab]), EditorView.lineWrapping, config.current.of([]),
          EditorView.updateListener.of(update => {
            if (update.docChanged && !update.transactions.some(transaction => transaction.annotation(external))) {
              latest.current.onChange(update.state.doc.toString())
            }
          }),
        ],
      }),
      parent: container.current ?? undefined,
    })
    view.current = editor
    const api: EditorActions = {
      focusAt(offset) {
        editor.dispatch({ selection: { anchor: Math.min(editor.state.doc.length, offset) }, scrollIntoView: true })
        editor.focus()
      },
      insert(template, fallback) {
        const { from, to } = editor.state.selection.main
        const selected = editor.state.sliceDoc(from, to)
        const mark = template.indexOf('§')
        const insert = mark < 0 ? template : template.replace('§', selected || fallback)
        const position = mark < 0 ? from + insert.length : from + mark
        editor.dispatch({
          changes: { from, to, insert },
          selection: { anchor: position, head: position + (mark < 0 ? 0 : (selected || fallback).length) },
          scrollIntoView: true,
        })
        editor.focus()
      },
      undo() { undo(editor); editor.focus() },
      redo() { redo(editor); editor.focus() },
    }
    if (typeof actions === 'function') actions(api)
    else if (actions) actions.current = api
    return () => {
      view.current = null
      if (typeof actions === 'function') actions(null)
      else if (actions) actions.current = null
      editor.destroy()
    }
  }, [actions])
  const { value, format, language, readOnly, label, empty, size, lineHeight } = props
  useEffect(() => {
    const editor = view.current
    if (editor && value !== editor.state.doc.toString()) {
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: value },
        annotations: [external.of(true), Transaction.addToHistory.of(!readOnly)],
      })
    }
  }, [value, readOnly])
  useEffect(() => {
    view.current?.dispatch({ effects: config.current.reconfigure([
      format === 'latex' ? StreamLanguage.define(stex) : markdown(),
      placeholder(empty), EditorState.phrases.of(language === 'zh' ? chineseEditor : {}),
      EditorState.readOnly.of(!!readOnly), EditorView.editable.of(!readOnly),
      EditorView.contentAttributes.of({ 'aria-label': label, 'aria-readonly': String(!!readOnly), spellcheck: 'false', tabindex: '0' }),
      EditorView.theme({ '.cm-content, .cm-gutter': { fontSize: size + 'px', lineHeight: String(lineHeight) } }),
    ]) })
  }, [format, language, readOnly, label, empty, size, lineHeight])
  return <div className="editor" ref={container} />
}
