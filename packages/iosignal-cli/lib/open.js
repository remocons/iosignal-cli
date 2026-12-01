// --open: show the server's page in the default browser once it is listening.
import { spawn } from 'node:child_process'

/**
 * The page --open shows: / for the device page (or the site when it is the home page),
 * /site/ for a site alone, else the dashboard. null when the port serves no page.
 * @param {{ web?: boolean, site?: string|null, home?: string, dashboard?: string|null }} pages
 */
export function openPath ({ web = false, site = null, home = 'panel', dashboard = null } = {}) {
  if (web || (site && home === 'site')) return '/'
  if (site) return '/site/'
  return dashboard || null
}

/** The command that opens url in the default browser on this platform. */
export function openCommand (url, platform = process.platform) {
  if (platform === 'darwin') return ['open', [url]]
  if (platform === 'win32') return ['cmd', ['/c', 'start', '', url]] // '' is the window title
  return ['xdg-open', [url]]
}

/** Opens url in the default browser; reports a failure instead of throwing. */
export function openBrowser (url, { platform = process.platform, run = spawn, warn = console.warn } = {}) {
  const [command, args] = openCommand(url, platform)
  try {
    const child = run(command, args, { stdio: 'ignore', detached: true, windowsHide: true })
    child.on?.('error', error => warn(`--open: could not open ${url} (${error.message})`))
    child.unref?.()
  } catch (error) {
    warn(`--open: could not open ${url} (${error.message})`)
  }
}
