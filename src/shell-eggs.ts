// Zero-dependency POSIX renderer and IPC client for CodeChan terminal Easter eggs.
// Kept strictly aligned with modules/CodeChanEggs/CodeChanEggs.psm1.
declare const require: { (name: string): any; main?: unknown }
declare const process: any
declare const module: any
declare const setTimeout: (fn: () => void, ms: number) => any
declare const clearTimeout: (timer: any) => void

const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')

const ESC = '\x1b'
const FACES = ['^o^', '^w^', '>w<', 'o.o', '^u^']
const FAMILY_FACES = ['^o^', '^w^', '>w<', 'o.o', '^u^', '-w-', 'UwU', '^.^', '*o*']
const FAMILY_COLORS = [210, 215, 221, 119, 86, 81, 111, 177, 213]
const PINK_GRADIENT = [220, 218, 217, 211, 211, 205, 205, 199, 207, 171, 141, 135]

export function isGateDir(gate?: string): gate is string {
  if (!gate) return false
  try { return fs.statSync(gate).isDirectory() } catch { return false }
}

export function supportsUnicode(env: Record<string, string | undefined> = process.env): boolean {
  const locale = env.LC_ALL || env.LC_CTYPE || env.LANG || ''
  return /utf-?8/i.test(locale)
}

export function terminalWidth(stdoutColumns = process.stdout?.columns, envColumns = process.env?.COLUMNS): number {
  if (typeof stdoutColumns === 'number' && Number.isInteger(stdoutColumns) && stdoutColumns > 0) return stdoutColumns
  if (typeof envColumns === 'string' && /^\d+$/.test(envColumns.trim())) return Number(envColumns.trim())
  return 80
}

export function formatSwarm(width: number): string[] {
  const rows = width < 12
    ? ['/\\_/\\', '({0})', ' /|\\ ', ' / \\ ']
    : ['   /\\_/\\   ', '  ( {0} )  ', ' /|  <3 |\\ ', '  (_/ \\_)  ']
  const cell = rows[0].length + 2
  let cols = Math.max(1, Math.min(10, Math.floor((width + 1) / cell)))
  // Balance groups so a single mascot never trails a nearly full row.
  let groups = Math.ceil(10 / cols)
  const lines: string[] = []
  for (let first = 0; first < 10; groups--) {
    cols = Math.ceil((10 - first) / groups)
    for (const row of rows) {
      const cells: string[] = []
      for (let i = first; i < Math.min(10, first + cols); i++) {
        const art = row.replace('{0}', FACES[i % FACES.length])
        cells.push(`${ESC}[${91 + (i % 6)}m${art}${ESC}[0m`)
      }
      lines.push(cells.join('  '))
    }
    first += cols
  }
  return lines
}

export function formatFamily(width: number, unicode = supportsUnicode()): {
  kittens: string[]
  mother: string[]
  caption: string[]
} {
  const room = width - 1
  const cols = room >= 53 ? 9 : room >= 17 ? 3 : 1
  const gap = ' '.repeat(Math.min(3, Math.max(1, Math.floor((room - 45) / 8))))
  const span = 5 * cols + (cols - 1) * gap.length
  const kittenPad = ' '.repeat(Math.max(0, Math.floor((room - span) / 2)))
  const kittens: string[] = []
  for (let i = 0; i < 9; i += cols) {
    for (const pattern of ['/\\_/\\', '({0})']) {
      const cells: string[] = []
      for (let j = i; j < i + cols; j++) {
        const art = pattern.replace('{0}', FAMILY_FACES[j])
        cells.push(`${ESC}[38;5;${FAMILY_COLORS[j]}m${art}${ESC}[0m`)
      }
      kittens.push(kittenPad + cells.join(gap))
    }
  }

  let queen = [
    '♛',
    '/\\             /\\',
    '/  \\___________/  \\',
    '/                   \\',
    '|    ◕         ◕    |',
    '|         ω         |',
    '\\      \\_____/      /',
    '\\_________________/',
    '/|                 |\\',
    '/ |        ♥        | \\',
    '|_________________|',
    '(_____/   \\_____)'
  ]
  if (room < 23) {
    queen = [
      '♛',
      '/\\     /\\',
      '/  \\___/  \\',
      '| ◕  ω  ◕ |',
      '\\_________/',
      '/|   ♥   |\\',
      '(_/   \\_)'
    ]
  }
  if (room < 11) {
    queen = ['♛', '/\\_/\\', '(◕ω◕)', '/|*|\\', '(_|_)']
  }
  if (!unicode) {
    queen[0] = '\\^v^/'
    for (let i = 1; i < queen.length; i++) {
      queen[i] = queen[i].replace(/◕/g, '@').replace(/ω/g, 'w').replace(/ ♥/g, '<3')
    }
  }

  const mother = queen.map((line, i) => {
    const pad = ' '.repeat(Math.max(0, Math.floor((room - line.length) / 2)))
    return `${pad}${ESC}[38;5;${PINK_GRADIENT[i]}m${line}${ESC}[0m`
  })

  const text = 'You summoned our mother.'
  let rawLines: string[]
  if (room >= text.length) rawLines = [text]
  else if (room >= 12) rawLines = ['You summoned', 'our mother.']
  else {
    rawLines = []
    const step = Math.max(1, room)
    for (let i = 0; i < text.length; i += step) rawLines.push(text.slice(i, i + step))
  }
  const caption = rawLines.map(line => {
    const pad = ' '.repeat(Math.max(0, Math.floor((room - line.length) / 2)))
    return `${pad}${ESC}[1;38;5;212m${line}${ESC}[0m`
  })
  return { kittens, mother, caption }
}

export function queryIpc(
  gate: string,
  kind: 'S' | 'I',
  pid: number,
  connectTimeoutMs = 450,
  readTimeoutMs = 250
): Promise<string | null> {
  if (!isGateDir(gate) || !Number.isInteger(pid) || pid <= 0) return Promise.resolve(null)
  let token = ''
  try {
    token = fs.readFileSync(path.join(gate, 'token'), 'utf8').trim()
  } catch {
    return Promise.resolve(null)
  }
  if (!/^[0-9a-f]{32}$/i.test(token)) return Promise.resolve(null)
  const address = path.join(gate, 'ipc')
  if (!fs.existsSync(address)) return Promise.resolve(null)
  const deadline = Date.now() + connectTimeoutMs
  return new Promise(resolve => {
    let settled = false
    let retryTimer: any
    let readTimer: any
    const finish = (value: string | null) => {
      if (settled) return
      settled = true
      clearTimeout(retryTimer)
      clearTimeout(readTimer)
      resolve(value)
    }
    const attempt = () => {
      if (settled) return
      const socket = net.connect(address)
      let connected = false
      socket.once('connect', () => {
        connected = true
        socket.write(`${token} ${kind} ${pid}\n`)
        readTimer = setTimeout(() => {
          socket.destroy()
          finish(null)
        }, readTimeoutMs)
      })
      socket.once('data', (chunk: Uint8Array) => {
        socket.destroy()
        finish(chunk.length > 0 ? String.fromCharCode(chunk[0]) : null)
      })
      socket.once('end', () => finish(null))
      socket.once('error', () => {
        socket.destroy()
        if (settled) return
        if (!connected && Date.now() < deadline && isGateDir(gate)) {
          retryTimer = setTimeout(attempt, 15)
        } else {
          finish(null)
        }
      })
    }
    attempt()
  })
}

export function queryThird(gate: string, pid: number, connectTimeoutMs = 450, readTimeoutMs = 250): Promise<boolean> {
  if (!isGateDir(gate) || !Number.isInteger(pid) || pid <= 0) return Promise.resolve(false)
  const address = path.join(gate, String(pid))
  const deadline = Date.now() + connectTimeoutMs
  return new Promise(resolve => {
    let settled = false
    let retryTimer: any
    let readTimer: any
    const finish = (value: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(retryTimer)
      clearTimeout(readTimer)
      resolve(value)
    }
    const attempt = () => {
      if (settled) return
      const socket = net.connect(address)
      let connected = false
      socket.once('connect', () => {
        connected = true
        readTimer = setTimeout(() => {
          socket.destroy()
          finish(false)
        }, readTimeoutMs)
      })
      socket.once('data', (chunk: Uint8Array) => {
        socket.destroy()
        finish(chunk.length > 0 && chunk[0] === 49)
      })
      socket.once('end', () => finish(false))
      socket.once('error', () => {
        socket.destroy()
        if (settled) return
        if (!connected && Date.now() < deadline && isGateDir(gate)) {
          retryTimer = setTimeout(attempt, 15)
        } else {
          finish(false)
        }
      })
    }
    attempt()
  })
}

export async function runSwarm(options: {
  argv?: string[]
  env?: Record<string, string | undefined>
  ppid?: number
  width?: number
  write?: (chunk: string) => void
  sleep?: (ms: number) => Promise<void>
} = {}): Promise<number> {
  const argv = options.argv ?? process.argv.slice(2)
  const env = options.env ?? process.env
  const gate = env.CODECHAN_EGGS_GATE
  if (env.TERM_PROGRAM !== 'vscode' || argv.length !== 1 || argv[0] !== 'it' || !isGateDir(gate)) {
    return 127
  }
  const width = options.width ?? terminalWidth(process.stdout?.columns, env.COLUMNS)
  if (width < 6) return 0
  const write = options.write ?? ((chunk: string) => process.stdout.write(chunk))
  const sleep = options.sleep ?? ((ms: number) => new Promise(resolve => setTimeout(resolve, ms)))
  const pid = options.ppid ?? process.ppid
  const ipcReply = await queryIpc(gate, 'S', pid)
  const third = ipcReply !== null ? ipcReply === '1' : await queryThird(gate, pid)
  if (third) {
    const scene = formatFamily(width, supportsUnicode(env))
    write(scene.kittens.join('\n') + '\n')
    await sleep(500)
    if (!isGateDir(gate)) return 0
    write(scene.mother.join('\n') + '\n')
    write(scene.caption.join('\n') + '\n')
    return 0
  }
  write(formatSwarm(width).join('\n') + '\n')
  return 0
}

export async function runImpress(options: {
  argv?: string[]
  env?: Record<string, string | undefined>
  ppid?: number
} = {}): Promise<number> {
  const argv = options.argv ?? process.argv.slice(2)
  const env = options.env ?? process.env
  const gate = env.CODECHAN_EGGS_GATE
  if (env.TERM_PROGRAM !== 'vscode' || argv.length !== 1 || argv[0] !== 'me' || !isGateDir(gate)) {
    return 127
  }
  await queryIpc(gate, 'I', options.ppid ?? process.ppid)
  return 0
}

if (typeof require !== 'undefined' && require.main === module) {
  const args: string[] = process.argv.slice(2)
  const action = args[0] === 'impress'
    ? runImpress({ argv: args.slice(1) })
    : args[0] === 'swarm'
      ? runSwarm({ argv: args.slice(1) })
      : runSwarm({ argv: args })
  action.then(code => {
    if (code) process.exitCode = code
  }).catch(() => { process.exitCode = 1 })
}
