import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { openPath, openCommand, openBrowser } from '../lib/open.js'
import { link } from '../bin/serverInfo.js'

test('--open shows the device page, else the site, else the dashboard', () => {
  assert.equal(openPath({ web: true, site: 'www', dashboard: '/dashboard' }), '/')
  assert.equal(openPath({ site: 'www', home: 'site' }), '/')
  assert.equal(openPath({ site: 'www', dashboard: '/dashboard' }), '/site/')
  assert.equal(openPath({ dashboard: '/status' }), '/status')
  assert.equal(openPath({}), null)
})

test('--open uses the platform command for the default browser', () => {
  const url = 'http://localhost:7777/'
  assert.deepEqual(openCommand(url, 'darwin'), ['open', [url]])
  assert.deepEqual(openCommand(url, 'linux'), ['xdg-open', [url]])
  assert.deepEqual(openCommand(url, 'win32'), ['cmd', ['/c', 'start', '', url]])
})

test('a browser that cannot be started is a warning, not a crash', () => {
  const warnings = []
  const child = new EventEmitter()
  child.unref = () => {}
  openBrowser('http://localhost:1/', { platform: 'linux', run: () => child, warn: w => warnings.push(w) })
  child.emit('error', new Error('spawn xdg-open ENOENT'))
  openBrowser('http://localhost:1/', { run: () => { throw new Error('boom') }, warn: w => warnings.push(w) })
  assert.equal(warnings.length, 2)
  assert.match(warnings[0], /could not open http:\/\/localhost:1\/ \(spawn xdg-open ENOENT\)/)
})

test('--open without a page to show is refused', () => {
  const result = spawnSync(process.execPath, ['bin/io-server.js', '-l', '0', '--open'], { encoding: 'utf8', timeout: 5000 })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /--open needs a page to show/)
})

test('banner links: OSC 8 only when on, http addresses keep their text', () => {
  const plain = link('http://localhost:7777/', undefined, false).replace(/\u001B\[[0-9;]*m/g, '')
  assert.equal(plain, 'http://localhost:7777/')
  assert.match(link('ws://localhost:7777', 'http://localhost:7777/', true), /^\u001B\]8;;http:\/\/localhost:7777\/\u0007ws:\/\/localhost:7777\u001B\]8;;\u0007$/)
})

test('quick demo ports: the wanted port when free, else any free port', async () => {
  const { createServer } = await import('node:net')
  const { portFree, portOrAny } = await import('../lib/ports.js')
  const busy = createServer()
  await new Promise(resolve => busy.listen(0, resolve))
  const taken = busy.address().port
  assert.equal(await portFree(taken), false)
  assert.equal(await portOrAny(taken), 0)
  await new Promise(resolve => busy.close(resolve))
  assert.equal(await portOrAny(taken), taken)
})
