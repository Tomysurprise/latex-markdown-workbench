import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, resolve, sep } from 'node:path'
import { URL } from 'node:url'

const directory = resolve('dist')
const prefix = '/workbench/'
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.woff2', 'font/woff2'], ['.woff', 'font/woff'],
  ['.ttf', 'font/ttf'], ['.svg', 'image/svg+xml'],
])
createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url ?? '/', 'http://127.0.0.1')
    if (!pathname.startsWith(prefix)) throw new Error('Path not in mounted site')
    const filename = resolve(directory, decodeURIComponent(pathname.slice(prefix.length)) || 'index.html')
    if (!filename.startsWith(directory + sep) || !(await stat(filename)).isFile()) throw new Error('Missing file')
    response.setHeader('Content-Type', mime.get(extname(filename)) ?? 'application/octet-stream')
    if (request.method === 'HEAD') { response.end(); return }
    createReadStream(filename).on('error', () => response.destroy()).pipe(response)
  } catch {
    response.writeHead(404)
    response.end()
  }
}).listen(4182, '127.0.0.1')
