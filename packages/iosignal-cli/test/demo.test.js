import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { IO } from 'iosignal'
import { DEMO_DEVICES, nextState } from '../lib/demo.js'

const [lamp, sw, thermo] = DEMO_DEVICES

test('demo devices follow the device rules: name:category, an official type, a state', () => {
  assert.deepEqual(DEMO_DEVICES.map(d => d.ui.split(';')[0]), ['t=light.1', 't=switch4.1', 't=thermo-hygrometer.1'])
  for (const device of DEMO_DEVICES) {
    assert.match(device.name, /^[^:]+:.+$/)
    assert.ok(Buffer.byteLength(device.name) <= 64, device.name)
  }
})

test('demo commands: on/off/toggle, all=1/0 and ? for the lamp and switch; the thermometer ignores commands', () => {
  assert.deepEqual(nextState(lamp, { on: '0' }, 'toggle'), { on: '1' })
  assert.deepEqual(nextState(lamp, { on: '1' }, 'off'), { on: '0' })
  assert.deepEqual(nextState(lamp, { on: '1' }, '?'), { on: '1' })
  assert.deepEqual(nextState(sw, { s1: '0', s2: '1', s3: '0', s4: '0' }, 'all=1'), { s1: '1', s2: '1', s3: '1', s4: '1' })
  assert.deepEqual(nextState(sw, { s1: '0', s2: '0', s3: '0', s4: '0' }, 's3=1'), { s1: '0', s2: '0', s3: '1', s4: '0' })
  assert.deepEqual(nextState(thermo, { temp: '23.5', hum: '48' }, 'on'), { temp: '23.5', hum: '48' })
})

test('the thermometer drifts within its range', () => {
  let state = { temp: '27.9', hum: '64' }
  for (let n = 0; n < 50; n++) state = thermo.tick(state, () => 1)
  assert.deepEqual(state, { temp: '28.0', hum: '65' })
  for (let n = 0; n < 100; n++) state = thermo.tick(state, () => 0)
  assert.deepEqual(state, { temp: '18.0', hum: '35' })
})

function launch(args) {
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  child.output = ''
  child.stdout.on('data', data => { child.output += data })
  child.stderr.on('data', data => { child.output += data })
  child.done = new Promise(resolve => child.on('exit', resolve))
  return child
}
async function until(check, child) {
  for (let n = 0; n < 150; n++) {
    if (check()) return
    if (child?.exitCode !== null && child?.exitCode !== undefined) throw new Error(child.output)
    await delay(40)
  }
  throw new Error(`Timed out: ${child?.output || ''}`)
}
async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return
  child.kill('SIGTERM')
  await child.done
}

test('io-server --demo: the devices answer #search, announce themselves and take commands', { timeout: 15000 }, async t => {
  const server = launch(['bin/io-server.js', '-l', '0', '--demo'])
  t.after(() => stop(server))
  await until(() => /ws:\/\/localhost:\d+/.test(server.output), server)
  assert.match(server.output, /Demo devices/)
  const url = server.output.match(/ws:\/\/localhost:\d+/)[0]

  const app = new IO(url)
  t.after(() => app.stop())
  const values = new Map()
  const found = new Set()
  app.on('message', (tag, message) => {
    if (tag === '#notify') found.add(String(message))
    else values.set(tag, String(message))
  })
  await until(() => app.getStateName() === 'ready')
  app.subscribe('#notify')
  // Ask until all three answered (the devices may still be connecting).
  for (let n = 0; n < 50 && found.size < 3; n++) { app.signal('#search', ''); await delay(100) }
  assert.equal(found.size, 3)

  for (const cid of found) for (const field of ['$name', '$ui', '$state']) app.subscribe(`${cid}@${field}`)
  await until(() => values.size >= 9)
  const names = [...found].map(cid => values.get(`${cid}@$name`)).sort()
  assert.deepEqual(names, DEMO_DEVICES.map(d => d.name).sort())

  const lampCid = [...found].find(cid => values.get(`${cid}@$ui`) === 't=light.1')
  assert.equal(values.get(`${lampCid}@$state`), 'on=0')
  app.signal(`${lampCid}@`, 'toggle')
  await until(() => values.get(`${lampCid}@$state`) === 'on=1')
})

test('io-server --demo refuses --members-only', { timeout: 10000 }, async () => {
  const server = launch(['bin/io-server.js', '-l', '0', '--demo', '-M'])
  assert.notEqual(await server.done, 0)
  assert.match(server.output, /--demo cannot be used with --members-only/)
})
