import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { selection, snapshot } from './snapshot.js'

const assets = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/widget.js', 'widget.js'],
])

export function createWidgetServer(load: typeof snapshot = snapshot) {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    function fail(status: number, message: string) {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: message }))
    }
    if (req.method !== 'GET') return fail(405, 'GET only')
    if (req.headers.authorization || req.headers['x-api-key'])
      return fail(400, 'Public requests only')
    if (!req.url?.startsWith('/')) return fail(400, 'Invalid path')
    const { pathname, searchParams } = new URL(`http://localhost${req.url}`)
    try {
      if (pathname === '/api/snapshot') {
        for (const key of searchParams.keys()) {
          if (
            !['exchange', 'exchanges', 'symbol'].includes(key) ||
            searchParams.getAll(key).length > 1
          )
            return fail(400, 'Invalid filter')
        }
        if (searchParams.has('exchange') && searchParams.has('exchanges'))
          return fail(400, 'Choose one exchange filter')
        const options = selection(
          searchParams.get('exchange') ?? searchParams.get('exchanges') ?? undefined,
          searchParams.get('symbol') ?? undefined,
        )
        const data = await load(options)
        res.writeHead(data.quotes.length ? 200 : 502, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
        return
      }
      const file = assets.get(pathname)
      if (!file) return fail(404, 'Not found')
      const data = await readFile(new URL(`../public/${file}`, import.meta.url))
      res.setHeader(
        'Content-Type',
        file.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8',
      )
      res.end(data)
    } catch (error) {
      if (error instanceof RangeError) return fail(400, 'Invalid selection')
      fail(502, 'Data unavailable')
    }
  })
}
