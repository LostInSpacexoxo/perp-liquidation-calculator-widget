import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const cwd = mkdtempSync(join(tmpdir(), 'perp-widget-'))
function run(command, args, dir = cwd) {
  return execFileSync(command, args, { cwd: dir, encoding: 'utf8', timeout: 120000 })
}
try {
  const packed = run(
    'npm',
    ['pack', '--json', '--ignore-scripts', '--pack-destination', cwd],
    process.cwd(),
  )
  const [{ filename, files, version }] = JSON.parse(packed)
  assert.equal(version, '0.1.0')
  const paths = files.map((file) => file.path)
  const expected = ['LICENSE', 'README.md', 'package.json', 'public/index.html', 'public/widget.js']
  for (const name of ['adapters', 'cli', 'index', 'markets', 'math', 'server', 'snapshot']) {
    expected.push(`dist/${name}.js`, `dist/${name}.d.ts`)
  }
  assert.deepEqual(paths.sort(), expected.sort())
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
  run('npm', ['install', '--ignore-scripts', '--no-fund', '--no-audit', join(cwd, filename)])
  const help = run(join(cwd, 'node_modules', '.bin', 'perp-liq-widget'), ['--help'])
  for (const command of ['calc', 'exchanges', 'serve', 'snapshot'])
    assert.ok(help.includes(command))
  run(process.execPath, [
    '--input-type=module',
    '-e',
    `
    import assert from 'node:assert/strict'
    import {calculate,exchanges,createWidgetServer,snapshot} from 'perp-liquidation-calculator-widget'
    assert.equal(exchanges.length,10)
    assert.equal(calculate({entry:100,notional:1000,leverage:10}).bankruptcyPrice,90)
    assert.equal(typeof snapshot,'function')
    assert.equal(typeof createWidgetServer,'function')
    assert.ok(import.meta.resolve('perp-liquidation-calculator-widget/widget.js').endsWith('public/widget.js'))
  `,
  ])
  console.log(`${filename}: verified ${paths.length} files, installation, CLI and ESM exports`)
} finally {
  rmSync(cwd, { recursive: true, force: true })
}
