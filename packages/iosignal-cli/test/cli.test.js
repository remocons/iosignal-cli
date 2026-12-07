import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { port, heartbeatInterval, logStats, binarySize, callError, formatPayload, trustProxy, dashboardPath, dashboardAccess } from '../lib/cli.js'
import { redisOptions } from '../lib/redis.js'
import { DEVICES } from '../lib/web.js'

const run = (file, args) => spawnSync(process.execPath, [`bin/${file}.js`, ...args], { encoding: 'utf8', timeout: 5000 })
test('CLI help and version load with installed iosignal', () => {
  for (const file of ['io-client', 'io-server']) {
    for (const flag of ['-h', '--help', '--version']) {
      const result = run(file, [flag])
      assert.equal(result.status, 0, result.stderr)
      assert.ok(result.stdout.length)
    }
  }
})
test('invalid server options fail before listening', () => {
  for (const args of [['-l','7777oops'], ['-l','65536'], ['-L','-1'], ['-t','0'], ['-t','1000oops'], ['-m','999'], ['-m','5s']]) {
    const result = run('io-server', args)
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, /integer/)
  }
})
test('local auth options cannot be combined and need a key', () => {
  for (const args of [['-l','0','-i','-k','lab'], ['-l','0','-i','-e','a.b.c'], ['-l','0','-k','lab','-r'], ['-l','0','-k','']]) {
    const result = run('io-server', args)
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, /--id-key|--shared-key/)
  }
})
test('client rejects unsupported timeout', () => {
  const result = run('io-client', ['--timeout','1000'])
  assert.equal(result.status, 1)
  assert.match(result.stderr, /unknown option/)
})
test('numeric bounds include ephemeral ports and reject malformed or excessive sizes', () => {
  assert.equal(port('0'), 0)
  assert.equal(port('65535'), 65535)
  assert.equal(heartbeatInterval('1000'), 1000)
  assert.deepEqual([logStats('0'), logStats('1000')], [0, 1000])
  assert.equal(binarySize('0'), 0)
  assert.equal(binarySize('1048576'), 1048576)
  for (const value of [undefined, '-1', 'NaN', '2.5', '3foo', '1048577']) assert.throws(() => binarySize(value))
})
test('payload formatting preserves later args, binary, bigint and circular objects', () => {
  const circular = {}; circular.self = circular
  const text = formatPayload([{ first: 1 }, 'second', Buffer.from([1,2]), 3n, circular])
  for (const pattern of [/first: 1/, /second/, /Buffer 01 02/, /3n/, /Circular/]) assert.match(text, pattern)
})
test('Redis environment is applied and invalid ports fail early', () => {
  assert.equal(redisOptions({}).socket.port, 6379)
  const options = redisOptions({ REDIS_HOST: 'redis.internal', REDIS_PORT: '6380' })
  assert.equal(options.socket.host, 'redis.internal')
  assert.equal(options.socket.port, 6380)
  for (const value of ['0','65536','123x']) assert.throws(() => redisOptions({ REDIS_PORT: value }))
})
test('trust-proxy, dashboard path and dashboard access parse or fail clearly', () => {
  assert.deepEqual(['private', 'always', 'never', '2'].map(trustProxy), ['private', true, false, 2])
  for (const bad of ['yes', '0', '33', '1.5', '']) assert.throws(() => trustProxy(bad), /private, always, never/)
  assert.equal(dashboardPath('/ops/status'), '/ops/status')
  for (const bad of ['dashboard', '/a b', '/' + 'x'.repeat(64)]) assert.throws(() => dashboardPath(bad), /URL-safe/)
  assert.equal(dashboardAccess('open'), 'open')
  assert.deepEqual(dashboardAccess('admin'), { login: { roles: ['admin'] } })
  assert.deepEqual(dashboardAccess('token:secret-1234'), { token: 'secret-1234' })
  assert.deepEqual(dashboardAccess('token', { IOSIGNAL_DASHBOARD_TOKEN: 'from-env-123' }), { token: 'from-env-123' })
  assert.throws(() => dashboardAccess('token', {}), /IOSIGNAL_DASHBOARD_TOKEN/)
  assert.throws(() => dashboardAccess('token:short'), /8 characters/)
  assert.throws(() => dashboardAccess('everyone'), /open, admin/)
})
test('dashboard options need a WebSocket port and each other', () => {
  for (const [args, pattern] of [
    [['-L', '0', '--dashboard'], /--dashboard needs --listen/],
    [['-l', '0', '--dashboard-access', 'open'], /--dashboard-access needs --dashboard/],
    [['-l', '0', '--dashboard', 'nope'], /URL-safe/],
    [['-l', '0', '--trust-proxy', 'maybe'], /private, always, never/],
  ]) {
    const result = run('io-server', args)
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, pattern)
  }
})
test('web and device options are checked before listening', { skip: !DEVICES && 'needs iosignal/devices' }, () => {
  for (const [args, pattern] of [
    [['-L', '0', '--web'], /need --listen/],
    [['-l', '0', '--web-access', 'members'], /--web-access needs --web/],
    [['-l', '0', '--web', '--web-access', 'members'], /needs --members-only/],
    [['-l', '0', '--web', '--web-access', 'all'], /home or members/],
    [['-l', '0', '--web', '--home', 'site'], /--home site needs --site/],
    [['-l', '0', '--cors'], /--cors needs --web or --site/],
    [['-l', '0', '--site', '/no/such/folder'], /not a folder/],
    [['-l', '0', '--devices', '/no/such/folder'], /no such file or folder/],
  ]) {
    const result = run('io-server', args)
    assert.equal(result.status, 1, `${args.join(' ')}: ${result.stderr}`)
    assert.match(result.stderr, pattern)
  }
  const device = run('io-device', ['/no/such/folder'])
  assert.equal(device.status, 1)
  assert.match(device.stderr, /no such file or folder/)
  for (const flag of ['-h', '--version']) assert.equal(run('io-device', [flag]).status, 0)
})
test('a port in use ends io-server with a plain message', async () => {
  const net = await import('node:net')
  const holder = net.createServer().listen(0) // every interface, as io-server listens
  await new Promise(resolve => holder.once('listening', resolve))
  try {
    const result = run('io-server', ['-l', String(holder.address().port)])
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, /port \d+ is already in use/)
    assert.doesNotMatch(result.stderr, /Unhandled 'error' event/)
  } finally {
    holder.close()
  }
})
test('a failed call is shown by its status and text', () => {
  assert.equal(callError({ status: 128, mid: 1, body: 'NOT_FOUND', ok: false }), '128 NOT_FOUND')
  assert.equal(callError({ status: 255, body: { why: 1 }, ok: false }), '255 { why: 1 }')
  assert.equal(callError(new Error('timeout')), 'Error: timeout')
})
