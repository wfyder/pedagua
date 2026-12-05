import { Readable } from 'node:stream'
import type { Connect, Plugin } from 'vite'
import { handleRequest } from './routes.ts'

const middleware: Connect.NextHandleFunction = (req, res, next) => {
  if (!req.url?.startsWith('/api/')) return next()
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) if (value) headers.set(key, Array.isArray(value) ? value.join(', ') : value)
  headers.set('x-vercel-forwarded-for', req.socket.remoteAddress ?? 'local')
  const init: RequestInit & { duplex: 'half' } = { method: req.method, headers, duplex: 'half' }
  if (req.method !== 'GET' && req.method !== 'HEAD') init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>
  void handleRequest(new Request(new URL(req.url, 'http://localhost'), init)).then(async response => {
    res.writeHead(response.status, Object.fromEntries(response.headers))
    res.end(await response.text())
  }).catch(next)
}
export function apiPlugin(): Plugin {
  return { name: 'geocodesal-api', configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) } }
}
