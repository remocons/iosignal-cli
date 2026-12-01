import { networkInterfaces as getNetworkInterfaces } from 'node:os';
const networkInterfaces = getNetworkInterfaces();
import chalk from 'chalk';
import boxen from 'boxen';

/**
 * Whether to print clickable links (OSC 8). On when the output is a terminal;
 * FORCE_HYPERLINK=1 turns it on, FORCE_HYPERLINK=0 or NO_HYPERLINK turns it off.
 */
export function hyperlinksOn (stream = process.stdout, env = process.env) {
  if (env.FORCE_HYPERLINK !== undefined) return env.FORCE_HYPERLINK !== '0'
  if (env.NO_HYPERLINK || env.TERM === 'dumb' || env.CI) return false
  // macOS Terminal does not support OSC 8; it opens plain http:// text with ⌘-click instead.
  if (env.TERM_PROGRAM === 'Apple_Terminal') return false
  return Boolean(stream?.isTTY)
}

/** Text that opens url when clicked in the terminal; the text alone when links are off. */
export function link (text, url = text, on = hyperlinksOn()) {
  // Addresses a browser can open are underlined in cyan, so they read as links even where the terminal
  // does not mark them (macOS Terminal opens them with ⌘-double-click).
  const shown = text.startsWith('http') ? chalk.cyan.underline(text) : text
  return on ? `\u001B]8;;${url}\u0007${shown}\u001B]8;;\u0007` : shown
}


export function getNetworkAddress (){
    for (const interfaceDetails of Object.values(networkInterfaces)) {
      if (!interfaceDetails) continue;
  
      for (const details of interfaceDetails) {
        const { address, family, internal } = details;
  
        if (family === 'IPv4' && !internal) return address;
      }
    }
  };


/**
 * @param {string|null} [auth] authentication shown in the box, e.g. 'local test: key = ID'
 * @param {string|null} [dashboard] dashboard access shown in the box when the dashboard is on
 * @param {{ web?: boolean, site?: string|null, demo?: number|null, devices?: number|null }} [pages] web pages, demo devices
 *   and virtual devices
 */
export function serverInfo ( server, auth = null, dashboard = null, pages = {} ){

    let ip = getNetworkAddress();
    let message
    
    if( server.port == 0 || server.port || server.congPort == 0 || server.congPort ){
      message = chalk.green('Serving');
    }else{
      message = chalk.green('please use -l and -L option to select port number.');
      message += chalk.yellow('\n\n $ io-server -l 7777');
      message += chalk.green('  // iosignal over websocket.');
      message += chalk.yellow('\n\n $ io-server -L 8888');
      message += chalk.green('  // iosignal over congsocket.');
      message += chalk.yellow('\n\n $ io-server -l 7777 -L 8888');
      message += chalk.green('  // suppport both.');
      message += chalk.yellow('\n\n $ io-server -h');
      message += chalk.green('  // display help');
    }

    const prefix = '- '
    const space = '    '

    if(server.port == 0 || server.port){
      message += `\n\n`;
      message += chalk.green('IOSignal Over WebSocket');
      message += chalk.yellow('\n\n Web Browser & Node.js');
      // A browser cannot open ws://, so these link to the web page on the same port when it is served.
      const wsLink = host => pages.web ? link(`ws://${host}:${server.port}`, `http://${host}:${server.port}/`) : `ws://${host}:${server.port}`
      message += `\n ${chalk.bold(`${prefix}Local:`)}${space}${wsLink('localhost')}`;
      message += `\n ${chalk.bold('- Network:')}  ${wsLink(ip)}`;
    }else{

    }

    if(server.congPort == 0 || server.congPort){
        message += `\n\n`;
        message += chalk.green('IOSignal Over CongSocket');
        message += chalk.yellow('\n\n Node.js');

        message += `\n ${chalk.bold(`${prefix}Local:`)}${space}cong://localhost:${server.congPort}`;
        message += `\n ${chalk.bold('- Network:')}  cong://${ip}:${server.congPort}`;
        
        message += chalk.yellow('\n\n Arduino');
        message += `\n ${chalk.bold(`${prefix}host:`)} ${ip}`;
        message += `\n ${chalk.bold('- port:')} ${server.congPort }`;

    }

    if (pages.web || pages.site) {
      message += `\n\n`;
      message += chalk.green('Web');
      if (pages.web) {
        message += chalk.yellow('\n\n Devices');
        message += `\n ${chalk.bold(`${prefix}Local:`)}${space}${link(`http://localhost:${server.port}/`)}`;
        message += `\n ${chalk.bold('- Network:')}  ${link(`http://${ip}:${server.port}/`)}`;
      }
      if (pages.site) {
        message += chalk.yellow(`\n\n Site (${pages.site})`);
        message += `\n ${chalk.bold(`${prefix}Local:`)}${space}${link(`http://localhost:${server.port}/site/`)}`;
        message += `\n ${chalk.bold('- Network:')}  ${link(`http://${ip}:${server.port}/site/`)}`;
      }
    }

    if (pages.demo) {
      message += `\n\n`;
      message += chalk.green('Demo devices');
      message += `\n ${chalk.bold(prefix)}${pages.demo} devices (--demo)`;
    }

    if (pages.devices !== null && pages.devices !== undefined) {
      message += `\n\n`;
      message += chalk.green('Virtual devices');
      message += `\n ${chalk.bold(prefix)}${pages.devices} file${pages.devices === 1 ? '' : 's'}`;
    }


    if (server.dashboard) {
      const path = server.dashboard.path
      message += `\n\n`;
      message += chalk.green('Dashboard');
      message += `\n ${chalk.bold(`${prefix}Local:`)}${space}${link(`http://localhost:${server.port}${path}`)}`;
      message += `\n ${chalk.bold('- Network:')}  ${link(`http://${ip}:${server.port}${path}`)}`;
      if (dashboard) message += `\n ${chalk.bold(prefix)}access: ${dashboard}`;
    }

    if (auth) {
      message += `\n\n`;
      message += chalk.green('Authentication');
      message += `\n ${chalk.bold(prefix)}${auth}`;
    }

    return boxen(message, { padding: 1, borderColor: 'green', margin: 1, })

}