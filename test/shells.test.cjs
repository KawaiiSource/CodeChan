const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const vm = require('node:vm')
const { execFileSync, spawn, spawnSync } = require('node:child_process')
const manifest = require('../package.json')
const {
  formatSwarm,
  formatFamily,
  supportsUnicode,
  terminalWidth,
  queryIpc,
  queryThird,
  runSwarm,
  runImpress
} = require('../out/shell-eggs')

const root = path.resolve(__dirname, '..')

function eggsFixture(t, { useTimers = true } = {}) {
  if (useTimers) {
    t.mock.timers.reset()
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 50000 })
  }
  const handlers = {}, options = { 'audio.enabled': false }
  const types = new Map(), terminals = []
  const editor = Object.freeze({
    document: {
      uri: { scheme: 'file' },
      lineCount: 100,
      version: 1,
      lineAt(line) {
        return {
          text: 'const ok = true',
          firstNonWhitespaceCharacterIndex: 0,
          range: { start: { line, character: 0 }, end: { line, character: 15 } }
        }
      }
    },
    selection: { active: { line: 5, character: 0 }, isEmpty: true },
    selections: [{ active: { line: 5, character: 0 }, isEmpty: true }],
    visibleRanges: [{ start: { line: 0, character: 0 }, end: { line: 20, character: 15 } }],
    setDecorations(type, items) { types.set(type, items) }
  })
  const api = {
    TextEditorSelectionChangeKind: { Keyboard: 1 },
    TerminalLocation: { Panel: 1 },
    Range: class {
      constructor(start, end, l, c) {
        if (l !== undefined) {
          this.start = { line: start, character: end }
          this.end = { line: l, character: c }
        } else {
          Object.assign(this, { start, end })
        }
      }
    },
    EventEmitter: class {
      event = fn => { this.fn = fn }
      fire(e) { this.fn?.(e) }
      dispose() { this.fn = undefined }
    },
    window: {
      onDidChangeTextEditorVisibleRanges(fn) {
        handlers.scroll = fn
        return { dispose() { delete handlers.scroll } }
      },
      terminals,
      activeTerminal: undefined,
      activeTextEditor: editor,
      visibleTextEditors: [editor],
      showWarningMessage: () => {},
      showQuickPick: async () => undefined,
      createTextEditorDecorationType(opts) {
        const type = { options: opts, dispose() { types.delete(type) } }
        types.set(type, [])
        return type
      },
      setStatusBarMessage() { return { dispose() {} } },
      createTerminal({ name, pty, isTransient }) {
        const terminal = {
          name,
          pty,
          isTransient,
          show(keep) { this.keep = keep; api.window.activeTerminal = terminal },
          dispose() {
            this.disposed = true
            const idx = terminals.indexOf(terminal)
            if (idx >= 0) terminals.splice(idx, 1)
          }
        }
        terminals.push(terminal)
        return terminal
      }
    },
    commands: { registerCommand() {}, executeCommand: async () => {} },
    env: {},
    workspace: {
      isTrusted: true,
      getConfiguration() { return { get: k => options[k] } },
      fs: { isWritableFileSystem: () => true }
    },
    tasks: {}
  }
  for (const [key, methods] of Object.entries({
    workspace: ['GrantWorkspaceTrust', 'ChangeConfiguration', 'ChangeTextDocument'],
    window: [
      'StartTerminalShellExecution', 'EndTerminalShellExecution',
      'ChangeActiveTextEditor', 'ChangeVisibleTextEditors', 'ChangeTextEditorSelection'
    ],
    tasks: ['StartTaskProcess', 'EndTaskProcess']
  })) {
    for (const method of methods) api[key]['onDid' + method] = fn => { handlers[method] = fn }
  }
  const load = id => {
    if (id === 'vscode') return api
    if (id.startsWith('node:')) return require(id)
    if (!['./extension', './visuals', './eggs'].includes(id)) return require('../out/' + id)
    const exports = {}
    vm.runInNewContext(fs.readFileSync(require.resolve('../out/' + id), 'utf8'),
      { exports, require: load, Date, setTimeout, clearTimeout })
    return exports
  }
  const env = new Map()
  env.append = env.replace = env.set.bind(env)
  const subscriptions = []
  load('./extension').activate({
    environmentVariableCollection: env,
    extensionPath: root,
    extension: { id: `${manifest.publisher}.${manifest.name}`, packageJSON: manifest },
    subscriptions,
    globalState: { get: () => useTimers ? 50000 : Date.now(), update: async () => {} }
  })
  const dispose = () => subscriptions.forEach(x => x?.dispose?.())
  t.after(dispose)
  return {
    api, handlers, types, terminals, env, dispose,
    configure(values) {
      Object.assign(options, values)
      handlers.ChangeConfiguration({ affectsConfiguration: s => s === 'codechan' })
    },
    tick: n => { for (let i = 0; i < n; i += 5) t.mock.timers.tick(Math.min(5, n - i)) }
  }
}

function readPipeByte(address, timeoutMs = 1500) {
  return new Promise((resolve, reject) => {
    const deadline = Date.now() + timeoutMs
    const attempt = () => {
      const socket = net.connect(address)
      let data = ''
      socket.setEncoding('utf8')
      socket.on('data', chunk => { data += chunk })
      socket.on('end', () => resolve(data))
      socket.on('error', err => {
        socket.destroy()
        if (Date.now() < deadline) setTimeout(attempt, 10)
        else reject(err)
      })
    }
    attempt()
  })
}

test('POSIX renderer parity: 10 mascots, 9 kittens + mother across widths, Unicode/ASCII fallback', () => {
  const wide = formatSwarm(100).join('\n')
  const narrow = formatSwarm(10).join('\n')
  assert.equal((wide.match(/\/\\_\/\\/g) || []).length, 10)
  assert.equal((narrow.match(/\/\\_\/\\/g) || []).length, 10)
  assert.match(wide, /\x1b\[91m/)
  assert.match(wide, /\x1b\[96m/)

  for (const w of [6, 10, 11, 12, 22, 23, 40, 53, 80, 120]) {
    const fam = formatFamily(w, true)
    assert.ok(fam.kittens.length > 0 && fam.mother.length > 0 && fam.caption.length > 0)
    assert.equal((fam.kittens.join('\n').match(/\/\\_\/\\/g) || []).length, 9, `width ${w}`)
    assert.match(fam.mother[0], /♛/)

    const ascii = formatFamily(w, false)
    assert.match(ascii.mother[0], /\\\^v\^\//)
    assert.doesNotMatch(ascii.mother.join('\n'), /[♛◕ω♥]/)
  }

  assert.equal(supportsUnicode({ LANG: 'en_US.UTF-8' }), true)
  assert.equal(supportsUnicode({ LC_ALL: 'C', LANG: 'en_US.UTF-8' }), false)
  assert.equal(supportsUnicode({}), false)
  assert.equal(terminalWidth(120, '40'), 120)
  assert.equal(terminalWidth(undefined, '64'), 64)
  assert.equal(terminalWidth(undefined, 'bad'), 80)
})

test('runSwarm handles 3rd-call socket, 500ms delay, mid-delay gate removal, and invalid inputs', async t => {
  if (process.platform === 'win32') {
    t.skip('Unix domain socket helper test applies to POSIX hosts')
    return
  }

  const gate = fs.mkdtempSync(path.join(os.tmpdir(), 'codechan-posix-unit-'))
  t.after(() => { try { fs.rmSync(gate, { recursive: true, force: true }) } catch {} })

  // Invalid triggers return 127 with zero output
  let out = ''
  const write = s => { out += s }
  assert.equal(await runSwarm({ argv: [], env: { TERM_PROGRAM: 'vscode', CODECHAN_EGGS_GATE: gate }, write }), 127)
  assert.equal(await runSwarm({ argv: ['extra'], env: { TERM_PROGRAM: 'vscode', CODECHAN_EGGS_GATE: gate }, write }), 127)
  assert.equal(await runSwarm({ argv: ['it'], env: { TERM_PROGRAM: 'xterm', CODECHAN_EGGS_GATE: gate }, write }), 127)
  assert.equal(out, '')

  // Width < 6 exits 0 silently
  assert.equal(await runSwarm({ argv: ['it'], env: { TERM_PROGRAM: 'vscode', CODECHAN_EGGS_GATE: gate }, width: 5, write }), 0)
  assert.equal(out, '')

  // Socket reply '1' -> kittens, 500ms sleep, then mother + caption
  const pid = 999001
  const sock = path.join(gate, String(pid))
  let server = net.createServer(s => { s.end('1', () => s.destroy()); server.close() })
  await new Promise(resolve => server.listen(sock, resolve))
  let slept = 0
  const chunks = []
  const code = await runSwarm({
    argv: ['it'],
    env: { TERM_PROGRAM: 'vscode', CODECHAN_EGGS_GATE: gate, LANG: 'en_US.UTF-8' },
    ppid: pid,
    width: 80,
    write: s => chunks.push(s),
    sleep: async ms => { slept = ms }
  })
  assert.equal(code, 0)
  assert.equal(slept, 500)
  assert.equal(chunks.length, 3)
  assert.equal((chunks[0].match(/\/\\_\/\\/g) || []).length, 9)
  assert.match(chunks[2], /You summoned our mother\./)

  // Gate removed during 500ms sleep cancels mother + caption
  const lateGate = fs.mkdtempSync(path.join(os.tmpdir(), 'codechan-posix-late-'))
  const lateSock = path.join(lateGate, String(pid))
  server = net.createServer(s => { s.end('1', () => s.destroy()); server.close() })
  await new Promise(resolve => server.listen(lateSock, resolve))
  const lateChunks = []
  const lateCode = await runSwarm({
    argv: ['it'],
    env: { TERM_PROGRAM: 'vscode', CODECHAN_EGGS_GATE: lateGate, LANG: 'en_US.UTF-8' },
    ppid: pid,
    width: 80,
    write: s => lateChunks.push(s),
    sleep: async () => {
      try { fs.unlinkSync(lateSock) } catch {}
      fs.rmdirSync(lateGate)
    }
  })
  assert.equal(lateCode, 0)
  assert.equal(lateChunks.length, 1) // Only kittens before gate removal

  // queryThird returns false quickly when socket returns '0'
  const sock0 = path.join(gate, '999002')
  server = net.createServer(s => { s.end('0', () => s.destroy()); server.close() })
  await new Promise(resolve => server.listen(sock0, resolve))
  const started = Date.now()
  assert.equal(await queryThird(gate, 999002), false)
  assert.ok(Date.now() - started < 200)
})

test('Eggs supports fish, bash, zsh, and pwsh for swarm IPC and impress wave/message with clean disposal', async t => {
  const f = eggsFixture(t, { useTimers: false })
  const gate = f.env.get('CODECHAN_EGGS_GATE')
  assert.ok(gate && fs.existsSync(gate))
  assert.ok(f.env.get('PSModulePath').endsWith('modules'))

  if (process.platform !== 'win32') {
    const bin = path.join(gate, 'bin')
    assert.equal(f.env.get('PATH'), path.delimiter + bin)
    assert.ok(fs.existsSync(path.join(bin, 'swarm')))
    assert.ok(fs.existsSync(path.join(bin, 'impress')))
    assert.equal(fs.statSync(bin).mode & 0o777, 0o700)
  }

  const shells = ['fish', 'bash', 'zsh', 'pwsh']
  const pid = process.pid + 81000
  const address = process.platform === 'win32'
    ? '\\\\.\\pipe\\' + path.basename(gate) + '-' + pid
    : path.join(gate, String(pid))

  // 12 rapid swarm repeats cycling across fish, bash, zsh, pwsh -> 3, 6, 9, 12 return '1'
  for (let i = 1; i <= 12; i++) {
    const shell = shells[(i - 1) % shells.length]
    const terminal = { state: { shell }, processId: Promise.resolve(pid), show() {} }
    const execution = { commandLine: { value: 'swarm it', isTrusted: true } }
    const p = f.handlers.StartTerminalShellExecution({ terminal, execution })
    const byte = await readPipeByte(address)
    await p
    f.handlers.EndTerminalShellExecution({ terminal, execution, exitCode: 0 })
    assert.equal(byte, i % 3 === 0 ? '1' : '0', `shell=${shell} call=${i}`)
  }

  // impress me works across fish, bash, zsh and opens transient terminal on 3rd call
  const fishTerm = {
    state: { shell: 'fish' },
    show(keep) { assert.equal(keep, true); f.api.window.activeTerminal = fishTerm }
  }
  f.api.window.activeTerminal = fishTerm
  f.api.window.terminals.push(fishTerm)
  for (const shell of ['fish', 'bash', 'zsh']) {
    const target = shell === 'fish' ? fishTerm : { state: { shell }, show() {} }
    f.handlers.EndTerminalShellExecution({
      terminal: target,
      exitCode: 0,
      execution: { commandLine: { value: 'impress me', isTrusted: true } }
    })
  }
  const msg = f.terminals.find(term => term.name === 'CodeChan')
  assert.ok(msg, 'expected transient CodeChan terminal on 3rd POSIX impress me')
  assert.equal(f.types.size, 40)

  // Disabling Easter eggs immediately removes gate and POSIX shims
  f.configure({ 'easterEggs.enabled': false })
  assert.equal(f.env.size, 0)
  assert.ok(!fs.existsSync(gate))
})

test('POSIX gate IPC validates session token, live VS Code terminal PID, shell allowlist, and deduplicates impress', async t => {
  if (process.platform === 'win32') {
    t.skip('POSIX gate IPC applies to Linux/macOS')
    return
  }

  const f = eggsFixture(t, { useTimers: false })
  const gate = f.env.get('CODECHAN_EGGS_GATE')
  const tokenPath = path.join(gate, 'token')
  const ipcPath = path.join(gate, 'ipc')
  assert.ok(fs.existsSync(tokenPath))
  assert.equal(fs.statSync(tokenPath).mode & 0o777, 0o600)

  // Wait briefly for Unix socket bind and 0600 chmod callback
  for (let i = 0; i < 40; i++) {
    if (fs.existsSync(ipcPath) && (fs.statSync(ipcPath).mode & 0o777) === 0o600) break
    await new Promise(r => setTimeout(r, 10))
  }
  assert.ok(fs.existsSync(ipcPath))
  assert.equal(fs.statSync(ipcPath).mode & 0o777, 0o600)

  const fishPid = process.pid + 91001
  const cmdPid = process.pid + 91002
  const fishTerm = {
    state: { shell: 'fish' },
    processId: Promise.resolve(fishPid),
    show(keep) { assert.equal(keep, true); f.api.window.activeTerminal = fishTerm }
  }
  const cmdTerm = {
    state: { shell: 'cmd' },
    processId: Promise.resolve(cmdPid),
    show() {}
  }
  f.api.window.terminals.push(fishTerm, cmdTerm)
  f.api.window.activeTerminal = fishTerm

  // Wrong token is rejected
  const rawSend = payload => new Promise(resolve => {
    const s = net.connect(ipcPath)
    let out = ''
    s.setEncoding('utf8')
    s.on('connect', () => s.write(payload))
    s.on('data', d => { out += d })
    s.on('close', () => resolve(out))
    s.on('error', () => resolve(''))
  })
  assert.equal(await rawSend(`00000000000000000000000000000000 S ${fishPid}\n`), '')
  // Unknown PID (not a live VS Code terminal) is rejected
  assert.equal(await queryIpc(gate, 'S', fishPid + 999), null)
  // Unsupported shell terminal PID is rejected
  assert.equal(await queryIpc(gate, 'S', cmdPid), null)
  assert.equal(await queryIpc(gate, 'I', cmdPid), null)

  // Valid live fish terminal PID gets 0, 0, 1 for S
  assert.equal(await queryIpc(gate, 'S', fishPid), '0')
  assert.equal(await queryIpc(gate, 'S', fishPid), '0')
  assert.equal(await queryIpc(gate, 'S', fishPid), '1')

  // Valid runImpress triggers wave and deduplicates immediate EndTerminalShellExecution
  for (let i = 1; i <= 2; i++) {
    assert.equal(await runImpress({
      argv: ['me'],
      env: { TERM_PROGRAM: 'vscode', CODECHAN_EGGS_GATE: gate },
      ppid: fishPid
    }), 0)
    // Simulate Bash/Fish also firing EndTerminalShellExecution right afterward: must NOT double-count!
    f.handlers.EndTerminalShellExecution({
      terminal: fishTerm,
      exitCode: 0,
      execution: { commandLine: { value: 'impress me', isTrusted: true } }
    })
    assert.equal(f.terminals.filter(x => x.name === 'CodeChan').length, 0)
  }
  // 3rd call opens transient CodeChan terminal
  assert.equal(await runImpress({
    argv: ['me'],
    env: { TERM_PROGRAM: 'vscode', CODECHAN_EGGS_GATE: gate },
    ppid: fishPid
  }), 0)
  assert.equal(f.terminals.filter(x => x.name === 'CodeChan').length, 1)

  f.dispose()
  assert.ok(!fs.existsSync(ipcPath))
  assert.ok(!fs.existsSync(tokenPath))
  assert.ok(!fs.existsSync(gate))
})

function hasCommand(cmd) {
  const res = spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' })
  return res.status === 0
}

function runInPty({ shellArgs, env, cols = 80, rows = 24 }) {
  const py = [
    'import fcntl, json, os, pty, select, struct, subprocess, sys, termios',
    'argv = json.loads(sys.argv[1])',
    'cols = int(sys.argv[2]); rows = int(sys.argv[3])',
    'master, slave = pty.openpty()',
    'fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))',
    'proc = subprocess.Popen(argv, stdin=slave, stdout=slave, stderr=slave, close_fds=True)',
    'os.close(slave)',
    'out = bytearray()',
    'while True:',
    '    r, _, _ = select.select([master], [], [], 0.2)',
    '    if master in r:',
    '        try:',
    '            chunk = os.read(master, 4096)',
    '        except OSError:',
    '            break',
    '        if not chunk:',
    '            break',
    '        out.extend(chunk)',
    '    elif proc.poll() is not None:',
    '        break',
    'os.close(master)',
    'code = proc.wait()',
    'sys.stdout.write(json.dumps({"code": code, "output": out.decode("utf-8", "replace")}))'
  ].join('\n')
  const raw = execFileSync('python3', ['-c', py, JSON.stringify(shellArgs), String(cols), String(rows)], {
    env,
    encoding: 'utf8',
    timeout: 10000
  })
  return JSON.parse(raw)
}

for (const shell of ['fish', 'bash', 'zsh']) {
  test(`real ${shell} PTY integration: swarm it, 3rd-call IPC via PPID, impress me, collisions, cleanup, and zero profile edits`, async t => {
    if (process.platform === 'win32') {
      t.skip('POSIX shell integration runs on Linux/macOS')
      return
    }
    if (!hasCommand(shell) || !hasCommand('python3')) {
      t.skip(`${shell} or python3 not available`)
      return
    }

    const f = eggsFixture(t, { useTimers: false })
    const gate = f.env.get('CODECHAN_EGGS_GATE')
    const bin = path.join(gate, 'bin')
    const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), `codechan-home-${shell}-`))
    t.after(() => { try { fs.rmSync(fakeHome, { recursive: true, force: true }) } catch {} })
    const profileSentinel = '# user profile sentinel\n'
    const trackedProfiles = ['.bashrc', '.bash_profile', '.zshrc', '.zprofile', '.config/fish/config.fish']
    for (const rel of trackedProfiles) {
      const full = path.join(fakeHome, rel)
      fs.mkdirSync(path.dirname(full), { recursive: true })
      fs.writeFileSync(full, profileSentinel, 'utf8')
    }

    const baseEnv = {
      ...process.env,
      HOME: fakeHome,
      XDG_CONFIG_HOME: path.join(fakeHome, '.config'),
      XDG_DATA_HOME: path.join(fakeHome, '.local', 'share'),
      LANG: 'en_US.UTF-8',
      TERM: 'xterm-256color',
      TERM_PROGRAM: 'vscode',
      CODECHAN_EGGS_GATE: gate,
      PATH: `${process.env.PATH || '/usr/bin:/bin'}:${bin}`
    }

    const shellCmd = cmd => shell === 'fish'
      ? [shell, '--no-config', '-c', cmd]
      : shell === 'bash'
        ? [shell, '--norc', '--noprofile', '-c', cmd]
        : [shell, '--no-rcs', '-c', cmd]

    // 1) impress me exits 0 silently in a real PTY
    const imp = runInPty({ shellArgs: shellCmd('impress me'), env: baseEnv })
    assert.equal(imp.code, 0)
    assert.equal(imp.output.trim(), '')

    // 2) normal swarm it renders 10 colored mascots in a real PTY
    const sw = runInPty({ shellArgs: shellCmd('swarm it'), env: baseEnv, cols: 80 })
    assert.equal(sw.code, 0)
    assert.equal((sw.output.match(/\/\\_\/\\/g) || []).length, 10)
    assert.match(sw.output, /\x1b\[91m/)

    // 3) wrong triggers exit 127 without mascot art, normal commands unaffected
    const wrongCmd = shell === 'fish'
      ? 'swarm foo >/dev/null 2>&1; set s1 $status; impress foo >/dev/null 2>&1; set s2 $status; echo "NORMAL:$s1:$s2"'
      : 'swarm foo >/dev/null 2>&1; s1=$?; impress foo >/dev/null 2>&1; s2=$?; echo "NORMAL:$s1:$s2"'
    const wrong = runInPty({ shellArgs: shellCmd(wrongCmd), env: baseEnv })
    assert.equal(wrong.code, 0)
    assert.match(wrong.output, /NORMAL:127:127/)

    // 4) non-TTY pipe does not trigger Easter eggs
    const piped = spawnSync(shell, shellCmd('swarm it').slice(1), { env: baseEnv, encoding: 'utf8' })
    assert.equal(piped.status, 127)
    assert.equal(piped.stdout, '')

    // 5) Name collision: user binary earlier in PATH wins over appended CodeChan bin
    const userBin = fs.mkdtempSync(path.join(os.tmpdir(), `codechan-userbin-${shell}-`))
    t.after(() => { try { fs.rmSync(userBin, { recursive: true, force: true }) } catch {} })
    fs.writeFileSync(path.join(userBin, 'swarm'), '#!/bin/sh\necho USER_SWARM_OK "$@"\n', { mode: 0o700 })
    fs.writeFileSync(path.join(userBin, 'impress'), '#!/bin/sh\necho USER_IMPRESS_OK "$@"\n', { mode: 0o700 })
    const collisionEnv = { ...baseEnv, PATH: `${userBin}:${baseEnv.PATH}` }
    const col = runInPty({ shellArgs: shellCmd('swarm it; impress me'), env: collisionEnv })
    assert.equal(col.code, 0)
    assert.match(col.output, /USER_SWARM_OK it/)
    assert.match(col.output, /USER_IMPRESS_OK me/)
    assert.doesNotMatch(col.output, /\/\\_\/\\/)

    // 6) 3rd-call IPC via real shell PID -> PPID matches Unix socket <gate>/<shell_pid>
    // Trailing `; true` prevents Bash/Zsh non-interactive `-c` last-command exec optimization,
    // matching interactive VS Code terminals where the shell forks instead of exec-replacing itself.
    const pidVar = shell === 'fish' ? '$fish_pid' : '$$'
    const ipcScript = shell === 'fish'
      ? `echo "SHPID="${pidVar}; sleep 0.15; swarm it; true`
      : `echo "SHPID=${pidVar}"; sleep 0.15; swarm it; true`
    const pyIpc = [
      'import fcntl, json, os, pty, select, struct, subprocess, sys, termios',
      'argv = json.loads(sys.argv[1])',
      'master, slave = pty.openpty()',
      'fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 24, 80, 0, 0))',
      'proc = subprocess.Popen(argv, stdin=slave, stdout=slave, stderr=slave, close_fds=True)',
      'os.close(slave)',
      'while True:',
      '    r, _, _ = select.select([master], [], [], 0.2)',
      '    if master in r:',
      '        try:',
      '            chunk = os.read(master, 4096)',
      '        except OSError:',
      '            break',
      '        if not chunk:',
      '            break',
      '        sys.stdout.buffer.write(chunk)',
      '        sys.stdout.buffer.flush()',
      '    elif proc.poll() is not None:',
      '        break',
      'os.close(master)',
      'sys.exit(proc.wait())'
    ].join('\n')
    const child = spawn('python3', ['-c', pyIpc, JSON.stringify(shellCmd(ipcScript))], {
      env: baseEnv,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let server
    t.after(() => { try { server?.close() } catch {}; try { child.kill() } catch {} })
    const thirdOut = await new Promise((resolve, reject) => {
      let buf = ''
      let bound = false
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', chunk => {
        buf += chunk
        const m = !bound && buf.match(/SHPID=(\d+)/)
        if (m) {
          bound = true
          const sockPath = path.join(gate, m[1])
          server = net.createServer(socket => {
            socket.on('error', () => {})
            socket.end('1', () => socket.destroy())
            server.close()
            try { fs.unlinkSync(sockPath) } catch {}
          })
          server.listen(sockPath)
        }
      })
      child.on('error', reject)
      child.on('close', code => code === 0 ? resolve(buf) : reject(new Error(`${shell} exited ${code}: ${buf}`)))
    })
    assert.equal((thirdOut.match(/\/\\_\/\\/g) || []).length, 9)
    assert.match(thirdOut, /You summoned our mother\./)

    // 7) Disposing Eggs immediately removes shims so the same PATH returns 127
    f.dispose()
    assert.ok(!fs.existsSync(gate))
    const afterDispose = runInPty({ shellArgs: shellCmd('swarm it'), env: baseEnv })
    assert.equal(afterDispose.code, 127)
    assert.doesNotMatch(afterDispose.output, /\/\\_\/\\/)

    // 8) Permanent shell profile files in HOME remained completely untouched
    for (const profile of trackedProfiles) {
      assert.equal(fs.readFileSync(path.join(fakeHome, profile), 'utf8'), profileSentinel, `Profile modified: ${profile}`)
    }
  })
}
