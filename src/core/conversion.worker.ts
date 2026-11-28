import { convert } from './convert'
import type { Options } from './model'

interface Request { id: number; source: string; options: Options; edited?: string; batch?: boolean }
self.addEventListener('message', async (event: MessageEvent<Request>) => {
  const { id, source, options, edited, batch } = event.data
  try {
    const value = batch ? convert(source, options) : (await import('./quality')).reportConversion(source, options, edited)
    self.postMessage({ id, value })
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
})
