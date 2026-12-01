// Port helpers for the quick demo (io-server --demo with no ports).
import { createServer } from 'node:net'

/** Whether port can be listened on now (on all addresses, like io-server). */
export function portFree (port) {
  return new Promise(resolve => {
    const probe = createServer()
    probe.once('error', () => resolve(false))
    probe.listen(port, () => probe.close(() => resolve(true)))
  })
}

/** port when it is free, else 0 (the system picks one). */
export async function portOrAny (port) {
  return await portFree(port) ? port : 0
}
