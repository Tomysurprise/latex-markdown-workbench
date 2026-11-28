import type { Conversion } from '../core/convert'
import type { Options } from '../core/model'
import type { Report } from '../core/quality'

type Result = Report | Conversion
export interface ConversionClient {
  report(source: string, options: Options, edited?: string): Promise<Report>
  batch(source: string, options: Options): Promise<Conversion>
  close(): void
}
export function createClient(): ConversionClient {
  const worker = new Worker(new URL('../core/conversion.worker.ts', import.meta.url), { type: 'module' })
  const requests = new Map<number, { resolve: (value: Result) => void; reject: (error: Error) => void }>()
  let id = 0
  let stopped: Error | undefined
  const close = (error: Error) => {
    stopped = error
    for (const { reject } of requests.values()) reject(error)
    requests.clear()
    worker.terminate()
  }
  worker.onmessage = ({ data }: MessageEvent<{ id: number; value?: Result; error?: string }>) => {
    const pending = requests.get(data.id)
    requests.delete(data.id)
    if (!pending) return
    if (data.value) pending.resolve(data.value)
    else pending.reject(new Error(data.error ?? 'Conversion failed'))
  }
  worker.onerror = event => close(new Error(event.message || 'Conversion worker failed'))
  worker.onmessageerror = () => close(new Error('Conversion worker response failed'))
  function request(source: string, options: Options, edited?: string, batch = false) {
    if (stopped) return Promise.reject(stopped)
    const requestId = ++id
    return new Promise<Result>((resolve, reject) => {
      requests.set(requestId, { resolve, reject })
      try { worker.postMessage({ id: requestId, source, options, edited, batch }) }
      catch (error) { requests.delete(requestId); reject(error) }
    })
  }
  return {
    report: (source, options, edited) => request(source, options, edited) as Promise<Report>,
    batch: (source, options) => request(source, options, undefined, true) as Promise<Conversion>,
    close: () => close(new Error('Conversion worker closed')),
  }
}
