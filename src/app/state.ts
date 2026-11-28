import { defaults, type Options } from '../core/model'
import type { Language } from './i18n'

export interface Preferences {
  language: Language
  theme: 'light' | 'dark'
  fontSize: number
  lineHeight: number
  layout: 'columns' | 'stacked'
  split: number
  live: boolean
}
export interface Workspace {
  source: string
  filename: string
  edited: string | null
  unlocked: boolean
  options: Options
  preferences: Preferences
}
export const initial: Workspace = {
  source: '', filename: '', edited: null, unlocked: false, options: defaults,
  preferences: { language: 'zh', theme: 'light', live: true, fontSize: 14, lineHeight: 1.65, layout: 'columns', split: 50 },
}
export const targetOf = (from: Options['from']) => from === 'latex' ? 'markdown' : 'latex'
export const formatName = { latex: 'LaTeX', markdown: 'Markdown' }
