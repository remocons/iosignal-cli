// Demo devices for io-server --demo: a few devices in this process, so the device pages show something before
// any board or program connects. Each is an ordinary IOSignal client following the device rules
// (#search -> #notify <cid>; $name, $ui, $state; commands on @), the same as an Arduino sketch would.
// They connect over loopback, so they are in the home channel of this computer and its LAN.
import { IO, IOCongSocket } from 'iosignal'
import { applyCommand, formatState, parseState } from 'iosignal/devices'

const THERMO_MS = 5000

/** The demo devices: name (이름:분류), official type, first state, and an optional timer that changes the state. */
export const DEMO_DEVICES = [
  { name: '데모 전등:데모', ui: 't=light.1', state: 'on=0' },
  { name: '데모 스위치:데모', ui: 't=switch4.1;b=all=1,all=0', state: 's1=0;s2=0;s3=0;s4=0' },
  {
    name: '데모 온습도:데모', ui: 't=thermo-hygrometer.1', state: 'temp=23.5;hum=48',
    // A slow random walk, so the card shows a live sensor. Read-only: commands only answer with the state.
    every: THERMO_MS, readOnly: true,
    tick(state, random = Math.random) {
      const step = (value, by, min, max) => Math.min(max, Math.max(min, Number(value) + (random() - 0.5) * by))
      return { ...state, temp: step(state.temp, 0.4, 18, 28).toFixed(1), hum: String(Math.round(step(state.hum, 2, 35, 65))) }
    },
  },
]

/** The state after a command: the shared rules (on, off, toggle, key=value, all=0/1, ?), none for a read-only device. */
export function nextState(device, state, command) {
  if (device.readOnly) return state
  return applyCommand(state, command).state
}

/**
 * Starts the demo devices.
 * @param {object} options
 * @param {string} options.url broker URL: ws://127.0.0.1:<port> or cong://127.0.0.1:<port>
 * @param {typeof DEMO_DEVICES} [options.devices]
 * @param {(line: string) => void} [options.log]
 * @returns {{ list(): { name: string, cid: string, state: string }[], close(): void }}
 */
export function startDemo({ url, devices = DEMO_DEVICES, log = () => {} }) {
  const running = devices.map(device => runDevice(device, url, log))
  return {
    list: () => running.map(d => ({ name: d.device.name, cid: d.io.cid ?? '', state: formatState(d.state) })),
    close() { for (const d of running) { clearInterval(d.timer); d.io.stop() } },
  }
}

function runDevice(device, url, log) {
  const io = url.startsWith('cong://') ? new IOCongSocket(url) : new IO(url)
  const entry = { device, io, state: parseState(device.state), timer: null }
  const sendState = () => io.signal('@$state', formatState(entry.state))
  io.on('error', error => log(`demo ${device.name}: ${error?.message ?? error}`))
  // Every (re)connection announces the device again: the broker keeps $name and $ui, so they are overwritten.
  io.on('ready', () => {
    io.subscribe('#search')
    io.signal('@$name', device.name)
    io.signal('@$ui', device.ui)
    sendState()
    io.signal('#notify', io.cid)
  })
  io.on('message', tag => { if (tag === '#search') io.signal('#notify', io.cid) })
  // Commands come on '@' (sent to <cid>@). The rules ask for a $state after every command, changed or not.
  io.on('@', (tag, message) => {
    if (tag !== '@') return
    entry.state = nextState(device, entry.state, String(message ?? ''))
    sendState()
  })
  if (device.every && device.tick) {
    entry.timer = setInterval(() => {
      entry.state = device.tick(entry.state)
      if (io.getStateName?.() === 'ready') sendState()
    }, device.every)
    entry.timer.unref?.()
  }
  return entry
}
