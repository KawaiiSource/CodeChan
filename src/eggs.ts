import * as vscode from 'vscode'

declare function require(name: string): any
const { Buffer } = require('node:buffer')
const crypto = require('node:crypto')
const fs = require('node:fs')
const net = require('node:net')
const path = require('node:path')
const os = require('node:os')
const { execPath } = require('node:process')

const supportedShells = new Set(['pwsh', 'fish', 'bash', 'zsh'])
const shQuote = (value: string) => "'" + value.replace(/'/g, "'\\''") + "'"
const safeShellPath = (value: string) => Boolean(value) && !/[\x00\r\n]/.test(value)

export class Eggs {
  private impressions = 0
  private swarms = 0
  private replies = new Map<vscode.TerminalShellExecution, () => void>()
  private posixImpress = new WeakMap<vscode.Terminal, number>()
  private dismiss?: () => void
  private gate?: string
  private bin?: string
  private ipc?: any
  private ipcPath?: string
  private token?: string
  private tokenPath?: string
  private readonly env: vscode.EnvironmentVariableCollection
  constructor(private context: vscode.ExtensionContext, private enabled: () => boolean,
    private impress: () => void) {
    this.env = context.environmentVariableCollection
    this.env.persistent = false
    this.refresh()
  }

  refresh() {
    if (!this.enabled() || !vscode.workspace.isTrusted || vscode.env.remoteName) {
      this.dispose()
      return
    }
    if (this.gate) return
    const modules = path.join(this.context.extensionPath,'modules')
    if (modules.includes(path.delimiter)) return
    try {
      // Only future terminals inherit this environment. No shell input or profile edits.
      const gate: string = this.gate = fs.mkdtempSync(path.join(os.tmpdir(),'codechan-'))
      this.env.append('PSModulePath',path.delimiter + modules)
      this.env.replace('CODECHAN_EGGS_GATE',gate)
      if (os.platform() !== 'win32') {
        const script = path.join(this.context.extensionPath,'out','shell-eggs.js')
        const bin = path.join(gate,'bin')
        let runtime = execPath
        try { runtime = fs.realpathSync(execPath) } catch {}
        if (!bin.includes(path.delimiter) && safeShellPath(runtime) && safeShellPath(script)) {
          const token: string = this.token = crypto.randomBytes(16).toString('hex')
          const tokenPath: string = this.tokenPath = path.join(gate, 'token')
          fs.writeFileSync(tokenPath, token + '\n', {mode: 0o600})
          this.startPosixIpc(gate)
          fs.mkdirSync(bin, {mode: 0o700})
          this.bin = bin
          fs.writeFileSync(path.join(bin,'impress'), [
            '#!/bin/sh',
            'case "$0" in',
            '  impress|*/impress) ;;',
            '  *) exit 127 ;;',
            'esac',
            'if [ -t 1 ] && [ "${TERM_PROGRAM:-}" = "vscode" ] && [ -n "${CODECHAN_EGGS_GATE:-}" ] && [ -d "$CODECHAN_EGGS_GATE" ] && [ "$#" -eq 1 ] && [ "$1" = "me" ]; then',
            `  ELECTRON_RUN_AS_NODE=1 exec ${shQuote(runtime)} ${shQuote(script)} impress "$1"`,
            'fi',
            'printf \'%s\\n\' "impress: command not found" >&2',
            'exit 127',
            ''
          ].join('\n'), {mode: 0o700})
          fs.writeFileSync(path.join(bin,'swarm'), [
            '#!/bin/sh',
            'case "$0" in',
            '  swarm|*/swarm) ;;',
            '  *) exit 127 ;;',
            'esac',
            'if [ -t 1 ] && [ "${TERM_PROGRAM:-}" = "vscode" ] && [ -n "${CODECHAN_EGGS_GATE:-}" ] && [ -d "$CODECHAN_EGGS_GATE" ] && [ "$#" -eq 1 ] && [ "$1" = "it" ]; then',
            `  ELECTRON_RUN_AS_NODE=1 exec ${shQuote(runtime)} ${shQuote(script)} swarm "$1"`,
            'fi',
            'printf \'%s\\n\' "swarm: command not found" >&2',
            'exit 127',
            ''
          ].join('\n'), {mode: 0o700})
          // Append at the end of PATH so existing aliases, functions, builtins, and binaries always win.
          this.env.append('PATH', path.delimiter + bin)
        }
      }
      this.env.description = 'CodeChan · Terminal Easter eggs for new local PowerShell, Fish, Bash, and Zsh sessions'
    } catch { this.dispose() }
  }

  private startPosixIpc(gate: string) {
    const ipcPath = this.ipcPath = path.join(gate, 'ipc')
    try { fs.unlinkSync(ipcPath) } catch {}
    const server = this.ipc = net.createServer((socket: any) => {
      let buf = ''
      let handled = false
      const timer = setTimeout(() => socket.destroy(), 500)
      const done = (reply?: string) => {
        if (handled) return
        handled = true
        clearTimeout(timer)
        if (reply !== undefined) socket.end(reply, () => socket.destroy())
        else socket.destroy()
      }
      socket.on('error', () => done())
      socket.on('data', (chunk: Uint8Array) => {
        if (handled) return
        buf += Buffer.from(chunk).toString('utf8')
        if (buf.length > 128) return done()
        const nl = buf.indexOf('\n')
        if (nl < 0) return
        const line = buf.slice(0, nl).trim()
        void this.handlePosixIpc(gate, line).then(reply => done(reply), () => done())
      })
    })
    server.on('error', () => {})
    server.listen(ipcPath, () => {
      try { fs.chmodSync(ipcPath, 0o600) } catch {}
    })
    server.unref?.()
  }

  private async handlePosixIpc(gate: string, line: string): Promise<string | undefined> {
    if (this.gate !== gate || !this.token || !this.enabled() || !vscode.workspace.isTrusted || vscode.env.remoteName) {
      return undefined
    }
    const match = /^([0-9a-f]{32}) ([SI]) (\d{1,10})$/.exec(line)
    if (!match) return undefined
    const received = Buffer.from(match[1], 'utf8')
    const expected = Buffer.from(this.token, 'utf8')
    if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) return undefined
    const kind = match[2]
    const pid = Number(match[3])
    if (!Number.isInteger(pid) || pid <= 0) return undefined
    const terminal = await this.findTerminal(pid)
    if (!terminal || this.gate !== gate || !this.enabled()) return undefined
    if (terminal.state.shell && !supportedShells.has(terminal.state.shell)) return undefined
    if (kind === 'S') {
      return ++this.swarms % 3 === 0 ? '1' : '0'
    }
    this.posixImpress.set(terminal, Date.now())
    this.triggerImpress(terminal)
    return '0'
  }

  private async findTerminal(pid: number): Promise<vscode.Terminal | undefined> {
    for (const terminal of vscode.window.terminals) {
      try {
        if (await terminal.processId === pid) return terminal
      } catch {}
    }
    return undefined
  }

  private triggerImpress(terminal: vscode.Terminal) {
    this.impress()
    if (++this.impressions % 3 === 0) {
      const previous = this.dismiss ? terminal : vscode.window.activeTerminal ?? terminal
      this.dismiss?.()
      this.showMessage(previous)
    }
  }

  // A one-byte local reply lets the calling shell render its own output.
  // No persistent listener, command injection, files or per-shell counters.
  async start({terminal,execution}: vscode.TerminalShellExecutionStartEvent) {
    const gate = this.gate
    if (!gate || !this.enabled() || !execution.commandLine.isTrusted ||
        execution.commandLine.value !== 'swarm it' ||
        (terminal.state.shell && !supportedShells.has(terminal.state.shell))) return
    let server: any
    let sockPath: string | undefined
    let timeout: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      this.replies.delete(execution)
      clearTimeout(timeout)
      const current = server
      server = undefined
      current?.close()
      if (sockPath) {
        const target = sockPath
        sockPath = undefined
        try { fs.unlinkSync(target) } catch {}
      }
    }
    this.replies.set(execution,stop)
    try {
      const pid = await terminal.processId
      if (!pid || this.gate !== gate || !this.replies.has(execution)) return stop()
      const posix = os.platform() !== 'win32'
      const address = posix
        ? path.join(gate, String(pid))
        : '\\\\.\\pipe\\' + path.basename(gate) + '-' + pid
      if (posix) {
        try { fs.unlinkSync(address) } catch {}
        sockPath = address
      }
      server = net.createServer((socket:any) => {
        socket.on('error', () => {})
        if (!this.replies.has(execution)) return socket.destroy()
        stop()
        socket.end(++this.swarms % 3 === 0 ? '1' : '0', () => socket.destroy())
      })
      server.once('error',stop)
      timeout = setTimeout(stop,4000)
      server.listen(address)
    } catch { stop() }
  }

  end({terminal,execution,exitCode}: vscode.TerminalShellExecutionEndEvent) {
    this.replies.get(execution)?.()
    if (!this.gate || !this.enabled() || exitCode !== 0) return
    // The detected shell can be undefined while a new terminal starts.
    if (terminal.state.shell && !supportedShells.has(terminal.state.shell)) return
    const line = execution.commandLine
    if (!line.isTrusted || line.value !== 'impress me') return
    const recent = this.posixImpress.get(terminal)
    if (recent !== undefined && Date.now() - recent < 3000) {
      this.posixImpress.delete(terminal)
      return
    }
    this.triggerImpress(terminal)
  }

  private showMessage(previous: vscode.Terminal) {
    const output = new vscode.EventEmitter<string>()
    let terminal: vscode.Terminal | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    const close = () => {
      clearTimeout(timer)
      output.dispose()
      if (this.dismiss === dismiss) this.dismiss = undefined
    }
    const dismiss = () => {
      if (this.dismiss !== dismiss) return
      const restore = terminal && vscode.window.activeTerminal === terminal &&
        vscode.window.terminals.includes(previous)
      close()
      try {
        if (restore) previous.show(true)
      } finally {
        terminal?.dispose()
      }
    }
    const pty: vscode.Pseudoterminal = {
      onDidWrite: output.event,
      open: () => {
        if (this.dismiss !== dismiss || timer !== undefined) return
        output.fire('You seem easily impressed, senpai.\r\n')
        timer = setTimeout(dismiss,5000)
      },
      handleInput: key => {
        if (key === '\r' || key === '\n' || key === '\x03') dismiss()
      },
      close
    }
    try {
      this.dismiss = dismiss
      terminal = vscode.window.createTerminal({
        name:'CodeChan', location:vscode.TerminalLocation.Panel, isTransient:true, pty
      })
      terminal.show(true)
    } catch {
      terminal?.dispose()
      close()
    }
  }

  dispose() {
    for (const stop of this.replies.values()) stop()
    this.dismiss?.()
    if (!this.gate) return
    this.env.clear()
    if (this.ipc) {
      try { this.ipc.close() } catch {}
      this.ipc = undefined
    }
    if (this.ipcPath) {
      try { fs.unlinkSync(this.ipcPath) } catch {}
      this.ipcPath = undefined
    }
    if (this.tokenPath) {
      try { fs.unlinkSync(this.tokenPath) } catch {}
      this.tokenPath = undefined
    }
    this.token = undefined
    if (this.bin) {
      for (const name of ['impress', 'swarm']) {
        try { fs.unlinkSync(path.join(this.bin, name)) } catch {}
      }
      try { fs.rmdirSync(this.bin) } catch { /* never remove unknown contents */ }
      this.bin = undefined
    }
    try { fs.rmdirSync(this.gate) } catch { /* never remove contents */ }
    this.gate = undefined
  }
}
