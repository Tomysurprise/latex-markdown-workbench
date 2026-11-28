import type { Conversion } from '../core/convert'
import type { Format, Options } from '../core/model'
import { FileError, readDocument, suggestedFormat, type FileCode } from './files'

export type BatchStatus = 'waiting' | 'running' | 'success' | 'warning' | 'failed' | 'canceled'
export interface Job {
  id: number
  file: File
  options: Options
  status: BatchStatus
  result?: Conversion
  error?: string
  fileError?: FileCode
}
export class Queue {
  private jobs: Job[] = []
  private listeners = new Set<() => void>()
  private id = 0
  private active = false
  constructor(private readonly convertFile: (source: string, options: Options) => Promise<Conversion>) {}
  snapshot = () => this.jobs
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  private publish(jobs: Job[]) {
    this.jobs = jobs
    for (const listener of this.listeners) listener()
  }
  private update(id: number, values: Partial<Job>) {
    this.publish(this.jobs.map(job => job.id === id ? { ...job, ...values } : job))
  }
  add(files: File[], options: Options) {
    this.publish([...this.jobs, ...files.map(file => ({
      id: ++this.id, file, options: { ...options, from: suggestedFormat(file.name, options.from) }, status: 'waiting' as const,
    }))])
    void this.drain()
  }
  remove(ids: Set<number>) { this.publish(this.jobs.filter(job => !ids.has(job.id))) }
  cancel() { this.publish(this.jobs.map(job => job.status === 'waiting' ? { ...job, status: 'canceled' } : job)) }
  retry(ids: Set<number>, options: Options) {
    this.publish(this.jobs.map(job => ids.has(job.id) && job.status !== 'running'
      ? { ...job, options: { ...options, from: job.options.from }, status: 'waiting', result: undefined, error: undefined, fileError: undefined } : job))
    void this.drain()
  }
  changeDirection(id: number, from: Format, options: Options) {
    const job = this.jobs.find(item => item.id === id)
    if (!job || job.status === 'running' || from === job.options.from) return
    this.update(id, { options: { ...options, from }, status: 'waiting', result: undefined, error: undefined, fileError: undefined })
    void this.drain()
  }
  private async drain() {
    if (this.active) return
    this.active = true
    try {
      for (let job = this.jobs.find(item => item.status === 'waiting'); job; job = this.jobs.find(item => item.status === 'waiting')) {
        this.update(job.id, { status: 'running' })
        try {
          const result = await this.convertFile(await readDocument(job.file), job.options)
          const level = result.document.diagnostics
          const status = level.some(item => item.severity === 'error') ? 'failed' : level.some(item => item.severity === 'warning') ? 'warning' : 'success'
          this.update(job.id, { status, result })
        } catch (error) {
          this.update(job.id, { status: 'failed', error: String(error), fileError: error instanceof FileError ? error.code : undefined })
        }
      }
    } finally { this.active = false }
  }
}
