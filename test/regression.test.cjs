const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const vm = require('node:vm')
const { execFileSync, spawnSync } = require('node:child_process')
const manifest = require('../package.json')
const { Controller } = require('../out/controller')
const { settings } = require('../out/settings')

const root = path.resolve(__dirname, '..')
const defaults = manifest.contributes.configuration.properties['codechan.events'].default
const cfg = (values = {}) => settings(k => values[k], defaults)

function extensionFixture(t, { remoteName, initialLastGreeting = 0, useTimers = true } = {}) {
  if (useTimers) {
    t.mock.timers.reset()
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 50000 })
  }
  const handlers = {}, commands = {}, options = { 'audio.enabled': false }
  const types = new Map(), messages = new Set(), terminals = [], statusCalls = []
  let lastGreeting = initialLastGreeting
  const editor = Object.freeze({
    document: {
      uri: { scheme: 'file' },
      lineCount: 200,
      version: 1,
      lineAt(line) {
        return {
          text: 'const x = 1',
          firstNonWhitespaceCharacterIndex: 0,
          range: { start: { line, character: 0 }, end: { line, character: 11 } }
        }
      }
    },
    selection: { active: { line: 10, character: 0 }, isEmpty: true },
    selections: [{ active: { line: 10, character: 0 }, isEmpty: true }],
    visibleRanges: [{ start: { line: 0, character: 0 }, end: { line: 30, character: 11 } }],
    setDecorations(type, items) { types.set(type, items) }
  })
  const api = {
    TextEditorSelectionChangeKind: { Keyboard: 1, Command: 2, Mouse: 3 },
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
      showQuickPick: async () => api.pick,
      createTextEditorDecorationType(opts) {
        const type = { options: opts, dispose() { types.delete(type) } }
        types.set(type, [])
        return type
      },
      setStatusBarMessage(text, hideAfter) {
        statusCalls.push({ text, hideAfter })
        messages.add(text)
        return { dispose() { messages.delete(text) } }
      },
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
    commands: {
      registerCommand(k, f) { commands[k] = f },
      executeCommand: async (...args) => args
    },
    env: { remoteName },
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
    globalState: {
      get: () => lastGreeting,
      update: async (_k, v) => { lastGreeting = v }
    }
  })
  const dispose = () => subscriptions.forEach(x => x?.dispose?.())
  t.after(dispose)
  return {
    api, handlers, commands, types, messages, statusCalls, terminals, editor, env, dispose,
    getLastGreeting: () => lastGreeting,
    labels: () => [...types.values()].flat().map(x => x.renderOptions?.after).filter(Boolean),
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

test('20/20 rapid swarm IPC repeats trigger on 3/6/9/12/15/18 independently from impress', async t => {
  const f = extensionFixture(t, { useTimers: false })
  const gate = f.env.get('CODECHAN_EGGS_GATE')
  assert.ok(gate && fs.existsSync(gate))
  const pid = process.pid + 70000
  const terminal = {
    state: { shell: 'pwsh' },
    processId: Promise.resolve(pid),
    show() { f.api.window.activeTerminal = terminal }
  }
  f.api.window.activeTerminal = terminal
  f.api.window.terminals.push(terminal)
  const address = process.platform === 'win32'
    ? '\\\\.\\pipe\\' + path.basename(gate) + '-' + pid
    : path.join(gate, String(pid))

  const replies = []
  for (let i = 1; i <= 20; i++) {
    // Wrong triggers interspersed must not increment counters or open pipes
    for (const bad of ['swarm it extra', 'SWARM IT', ' swarm it', 'swarm']) {
      await f.handlers.StartTerminalShellExecution({
        terminal,
        execution: { commandLine: { value: bad, isTrusted: true } }
      })
    }
    await f.handlers.StartTerminalShellExecution({
      terminal,
      execution: { commandLine: { value: 'swarm it', isTrusted: false } }
    })
    await f.handlers.StartTerminalShellExecution({
      terminal: { state: { shell: 'cmd' }, processId: Promise.resolve(pid) },
      execution: { commandLine: { value: 'swarm it', isTrusted: true } }
    })
    await f.handlers.StartTerminalShellExecution({
      terminal: { state: { shell: 'sh' }, processId: Promise.resolve(pid) },
      execution: { commandLine: { value: 'swarm it', isTrusted: true } }
    })

    const execution = { commandLine: { value: 'swarm it', isTrusted: true } }
    const startPromise = f.handlers.StartTerminalShellExecution({ terminal, execution })
    const byte = await readPipeByte(address)
    await startPromise
    f.handlers.EndTerminalShellExecution({ terminal, execution, exitCode: 0 })
    replies.push(byte)

    // Interleave impress me calls to confirm completely independent counters
    if (i === 2 || i === 4 || i === 6) {
      f.handlers.EndTerminalShellExecution({
        terminal,
        exitCode: 0,
        execution: { commandLine: { value: 'impress me', isTrusted: true } }
      })
    }
  }

  assert.equal(replies.length, 20)
  for (let i = 1; i <= 20; i++) {
    assert.equal(replies[i - 1], i % 3 === 0 ? '1' : '0', `call #${i}`)
  }
  // 3 interleaved impress me calls must have created exactly 1 CodeChan message terminal
  const codechanTerminals = f.terminals.filter(term => term.name === 'CodeChan')
  assert.equal(codechanTerminals.length, 1)
  f.dispose()
  assert.ok(!fs.existsSync(gate))
})

test('wrong triggers, untrusted/remote/visual-off disable Easter eggs cleanly', async t => {
  const remote = extensionFixture(t, { remoteName: 'ssh-remote' })
  assert.equal(remote.env.size, 0)
  remote.dispose()

  const f = extensionFixture(t)
  const gate = f.env.get('CODECHAN_EGGS_GATE')
  assert.ok(fs.existsSync(gate))
  // Turning off visual.enabled must also disable Easter egg gate
  f.configure({ 'visual.enabled': false })
  assert.equal(f.env.size, 0)
  assert.ok(!fs.existsSync(gate))
  f.configure({ 'visual.enabled': true })
  assert.ok(f.env.has('CODECHAN_EGGS_GATE'))

  const terminal = { state: { shell: 'pwsh' }, show() {} }
  for (const [value, isTrusted, exitCode, shell] of [
    ['impress me', false, 0, 'pwsh'],
    ['impress me', true, 1, 'pwsh'],
    ['impress me', true, undefined, 'pwsh'],
    ['impress me', true, 0, 'cmd'],
    ['impress me', true, 0, 'sh'],
    ['impress me', true, 0, 'python'],
    ['impress me extra', true, 0, 'pwsh'],
    ['IMPRESS ME', true, 0, 'pwsh'],
    [' impress me', true, 0, 'pwsh']
  ]) {
    f.handlers.EndTerminalShellExecution({
      terminal: { state: { shell }, show() {} },
      exitCode,
      execution: { commandLine: { value, isTrusted } }
    })
  }
  assert.equal(f.terminals.length, 0)
  assert.equal(f.types.size, 0) // Startup badge was disposed on configure; no wrong trigger created decorations
})

test('8-second wave cleanup and Ctrl+C / LF dismissal on 5-second message terminal', t => {
  const f = extensionFixture(t)
  f.tick(1600)
  assert.equal(f.types.size, 0)
  const original = {
    state: { shell: 'pwsh' },
    show(keep) { assert.equal(keep, true); f.api.window.activeTerminal = original }
  }
  f.api.window.activeTerminal = original
  f.api.window.terminals.push(original)

  const sendImpress = () => f.handlers.EndTerminalShellExecution({
    terminal: original,
    exitCode: 0,
    execution: { commandLine: { value: 'impress me', isTrusted: true } }
  })

  // First call starts 8000ms wave
  sendImpress()
  assert.equal(f.types.size, 40)
  f.tick(7995)
  assert.equal(f.types.size, 40)
  f.tick(5)
  assert.equal(f.types.size, 0)
  assert.equal(f.handlers.scroll, undefined)

  // Second + Third calls -> third opens CodeChan terminal, dismissed via Ctrl+C
  sendImpress()
  sendImpress()
  let msg = f.terminals.find(x => x.name === 'CodeChan')
  assert.ok(msg)
  msg.pty.open()
  msg.pty.handleInput('\x03')
  assert.equal(msg.disposed, true)
  assert.equal(f.api.window.activeTerminal, original)

  // 4th, 5th, 6th -> dismissed via LF (\n)
  sendImpress()
  sendImpress()
  sendImpress()
  msg = f.terminals.find(x => x.name === 'CodeChan')
  assert.ok(msg)
  msg.pty.open()
  msg.pty.handleInput('\n')
  assert.equal(msg.disposed, true)
  assert.equal(f.api.window.activeTerminal, original)
})

test('startup cooldown suppresses rapid reloads and allows greeting after cooldown', t => {
  const suppressed = extensionFixture(t, { initialLastGreeting: 45000 })
  // now is 50000, default startup cooldown is 10000 -> suppressed
  assert.equal(suppressed.labels().length, 0)
  suppressed.dispose()

  const allowed = extensionFixture(t, { initialLastGreeting: 39000 })
  // 50000 - 39000 = 11000 >= 10000 -> allowed
  assert.equal(allowed.labels().length, 1)
  assert.match(allowed.labels()[0].contentText, /WELCOME!/)
  assert.equal(allowed.getLastGreeting(), 50000)
})

test('toggleMute and openSettings commands preserve names and target the active extension ID', async t => {
  const f = extensionFixture(t)
  assert.equal(f.commands['codechan.toggleMute'](), true)
  assert.equal(f.statusCalls.at(-1).text, 'CodeChan · Muted')
  assert.equal(f.commands['codechan.toggleMute'](), false)
  assert.equal(f.statusCalls.at(-1).text, 'CodeChan · Unmuted')
  assert.deepEqual(await f.commands['codechan.openSettings'](), [
    'workbench.action.openSettings',
    '@ext:kawaiisource.codechan-effects'
  ])
})

test('Enter interrupts startup audio, build preempts Enter, Enter never interrupts build', async () => {
  const events = []
  let stopEnterCount = 0
  const audio = {
    play(id, _file, _gain, signal) {
      events.push({ id, signal })
      if (id === 'editor.enter') return Promise.resolve()
      return new Promise(resolve => signal.addEventListener('abort', () => resolve()))
    },
    prepareEnter() {},
    stopEnter() { stopEnterCount++ }
  }
  const visuals = []
  const ctrl = new Controller(audio, e => visuals.push(e.id))
  const c = cfg()

  // Startup plays, Enter interrupts startup
  ctrl.handle({ id: 'startup' }, c, 1000)
  assert.equal(events.length, 1)
  assert.equal(events[0].signal.aborted, false)
  ctrl.handle({ id: 'editor.enter' }, c, 1050)
  assert.equal(events[0].signal.aborted, true)
  assert.equal(events.length, 2)
  await Promise.resolve()

  // Build started stops Enter session and plays build audio
  const beforeStop = stopEnterCount
  ctrl.handle({ id: 'build.started' }, c, 1100)
  assert.ok(stopEnterCount > beforeStop)
  assert.equal(events.length, 3)

  // Enter during active build: visual fires, audio does NOT interrupt build
  const visBefore = visuals.length
  ctrl.handle({ id: 'editor.enter' }, c, 1120)
  assert.equal(visuals.length, visBefore + 1)
  assert.equal(events[2].signal.aborted, false)
  assert.equal(events.length, 3)

  // Build succeeded preempts build.started
  ctrl.handle({ id: 'build.succeeded' }, c, 1200)
  assert.equal(events[2].signal.aborted, true)
  assert.equal(events.length, 4)

  // Build failed preempts build.succeeded
  ctrl.handle({ id: 'build.failed' }, c, 1300)
  assert.equal(events[3].signal.aborted, true)
  assert.equal(events.length, 5)
  ctrl.stop()
})

for (const shell of process.platform === 'win32' ? ['pwsh', 'powershell.exe'] : ['pwsh']) {
  test(`${shell} module renders 10 mascots, rejects wrong inputs, handles 3rd-call pipe and gate removal`, async t => {
    const args = ['-NoProfile', '-NonInteractive']
    if (shell === 'powershell.exe') args.push('-ExecutionPolicy', 'RemoteSigned')
    args.push('-Command')
    const probe = spawnSync(shell, [...args, '$PSVersionTable.PSVersion.ToString()'], { encoding: 'utf8' })
    if (probe.error?.code === 'ENOENT') return t.skip(`${shell} not installed`)
    assert.equal(probe.error, undefined, probe.error?.message)
    assert.equal(probe.status, 0, probe.stderr || `${shell} exited with status ${probe.status}`)
    assert.match(probe.stdout, shell === 'pwsh' ? /^7\./ : /^5\.1\./)
    return checkModule(t, shell, args)
  })
}

async function checkModule(t, shell, args) {
  const gate = fs.mkdtempSync(path.join(os.tmpdir(), 'codechan-ps-test-'))
  t.after(() => { try { fs.rmSync(gate, { recursive: true, force: true }) } catch {} })
  const modulePath = path.join(root, 'modules', 'CodeChanEggs', 'CodeChanEggs.psd1')
  const env = {
    ...process.env,
    TERM_PROGRAM: 'vscode',
    CODECHAN_EGGS_GATE: gate
  }

  // 1) Normal swarm/family formatters -> 10 mascots; wrong triggers fail ($? = False, LASTEXITCODE = 127); valid impress me -> $? = True silent
  const normalScript = [
    `Import-Module '${modulePath.replace(/'/g, "''")}' -Force`,
    `$mod = Get-Module CodeChanEggs`,
    `if ($mod.Version.ToString() -ne '${manifest.version}') { throw "Unexpected module version" }`,
    `$out1 = & {`,
    `  foreach ($bad in 'swarm it extra','swarm','SWARM IT','impress foo','impress','IMPRESS ME') {`,
    `    $global:LASTEXITCODE = 0`,
    `    $caught = $false`,
    `    try { Invoke-Expression $bad } catch [System.Management.Automation.CommandNotFoundException] { $caught = $true }`,
    `    if (-not $caught) { throw "Expected CommandNotFoundException for: $bad" }`,
    `    if ($global:LASTEXITCODE -ne 127) { throw "Expected LASTEXITCODE 127 for: $bad, got $global:LASTEXITCODE" }`,
    `  }`,
    `} | Out-String`,
    `$impOut = Invoke-Expression 'impress me' | Out-String`,
    `if (-not $?) { throw "Expected valid impress me to succeed" }`,
    `Write-Output ("WRONG_LEN=" + ($out1 + $impOut).Trim().Length)`,
    `$w100 = (& $mod { Format-CodeChanSwarm 100 }) -join [Environment]::NewLine`,
    `Write-Output ("WIDE_HEADS=" + ([regex]::Matches($w100, '/\\\\_/\\\\').Count))`,
    `$w10 = (& $mod { Format-CodeChanSwarm 10 }) -join [Environment]::NewLine`,
    `Write-Output ("NARROW_HEADS=" + ([regex]::Matches($w10, '/\\\\_/\\\\').Count))`,
    `foreach ($w in 6, 10, 11, 12, 22, 23, 40, 53, 80, 120) {`,
    `  $fam = & $mod { param($n) Format-CodeChanFamily $n } $w`,
    `  if (-not $fam.Kittens -or -not $fam.Mother -or -not $fam.Caption) { throw "bad family width $w" }`,
    `  $kheads = ([regex]::Matches(($fam.Kittens -join [Environment]::NewLine), '/\\\\_/\\\\').Count)`,
    `  if ($kheads -ne 9) { throw "expected 9 kittens at width $w, got $kheads" }`,
    `}`,
    `Write-Output "FAMILY_WIDTHS=OK"`
  ].join('\n')

  const res = execFileSync(shell, [...args, normalScript], {
    env,
    encoding: 'utf8'
  })
  assert.match(res, /WRONG_LEN=0/)
  assert.match(res, /WIDE_HEADS=10/)
  assert.match(res, /NARROW_HEADS=10/)
  assert.match(res, /FAMILY_WIDTHS=OK/)

  // Standalone non-matching invocation exits non-zero with CommandNotFoundException on stderr
  const badStandalone = spawnSync(shell, [...args, `Import-Module '${modulePath.replace(/'/g, "''")}' -Force; swarm foo`], {
    env,
    encoding: 'utf8'
  })
  assert.notEqual(badStandalone.status, 0)
  assert.equal(badStandalone.stdout.trim(), '')
  assert.match(badStandalone.stderr, /CommandNotFoundException|not recognized/i)

  // 2a) Gate absent before import -> module refuses to export commands
  const emptyGate = fs.mkdtempSync(path.join(os.tmpdir(), 'codechan-ps-gone-'))
  fs.rmdirSync(emptyGate)
  const absentRes = execFileSync(shell, [...args,
    `Import-Module '${modulePath.replace(/'/g, "''")}' -Force; Write-Output ("EXPORTED=" + @(Get-Command swarm,impress -ErrorAction SilentlyContinue).Count)`
  ], {
    env: { ...env, CODECHAN_EGGS_GATE: emptyGate },
    encoding: 'utf8'
  })
  assert.match(absentRes, /EXPORTED=0/)

  // 2b) Gate removed after import -> calling swarm it / impress me fails with CommandNotFoundException and no stdout
  const lateGate = fs.mkdtempSync(path.join(os.tmpdir(), 'codechan-ps-late-'))
  const lateRes = execFileSync(shell, [...args,
    `Import-Module '${modulePath.replace(/'/g, "''")}' -Force; Remove-Item -LiteralPath '${lateGate.replace(/'/g, "''")}'; $out = & { $c1 = $false; try { swarm it } catch [System.Management.Automation.CommandNotFoundException] { $c1 = $true }; $c2 = $false; try { impress me } catch [System.Management.Automation.CommandNotFoundException] { $c2 = $true }; if (-not ($c1 -and $c2)) { throw "expected failure after gate removal" } } | Out-String; Write-Output ("LATE_LEN=" + $out.Trim().Length)`
  ], {
    env: { ...env, CODECHAN_EGGS_GATE: lateGate },
    encoding: 'utf8'
  })
  assert.match(lateRes, /LATE_LEN=0/)

  // 2c) Collision prevention: alias, function, cmdlet/module, script (.ps1), and executable never shadowed; other egg still works
  const fakeBin = fs.mkdtempSync(path.join(os.tmpdir(), 'codechan-ps-bin-'))
  t.after(() => { try { fs.rmSync(fakeBin, { recursive: true, force: true }) } catch {} })
  const escMod = modulePath.replace(/'/g, "''")
  const runConflict = (script, extraEnv = {}) => execFileSync(shell, [...args, script], {
    env: { ...env, ...extraEnv },
    encoding: 'utf8'
  })

  // Alias conflict on swarm -> alias preserved, impress exported
  const aliasRes = runConflict([
    `function Global:Invoke-UserSwarm { Write-Output "USER_ALIAS:$($args -join ' ')" }`,
    `Set-Alias -Name swarm -Value Invoke-UserSwarm -Scope Global`,
    `Import-Module '${escMod}' -Force`,
    `$exp = (Get-Module CodeChanEggs).ExportedFunctions.Keys -join ','`,
    `Write-Output "EXP=$exp"`,
    `swarm deploy`,
    `Invoke-Expression 'impress me'`,
    `Write-Output "IMP=$?"`
  ].join('\n'))
  assert.match(aliasRes, /EXP=impress/)
  assert.match(aliasRes, /USER_ALIAS:deploy/)
  assert.match(aliasRes, /IMP=True/)

  // Function conflict on impress -> function preserved, swarm exported
  const fnRes = runConflict([
    `function Global:impress { Write-Output "USER_FN:$($args -join ' ')" }`,
    `Import-Module '${escMod}' -Force`,
    `$exp = (Get-Module CodeChanEggs).ExportedFunctions.Keys -join ','`,
    `Write-Output "EXP=$exp"`,
    `impress me`,
    `$w = (& (Get-Module CodeChanEggs) { Format-CodeChanSwarm 80 }) -join [Environment]::NewLine`,
    `Write-Output ("SWARM_OK=" + (Get-Command swarm).ModuleName)`
  ].join('\n'))
  assert.match(fnRes, /EXP=swarm/)
  assert.match(fnRes, /USER_FN:me/)
  assert.match(fnRes, /SWARM_OK=CodeChanEggs/)

  // Imported module cmdlet/command conflict on swarm -> existing module preserved, impress exported
  const userModDir = path.join(fakeBin, 'UserSwarmMod')
  fs.mkdirSync(userModDir, { recursive: true })
  const userModFile = path.join(userModDir, 'UserSwarmMod.psm1')
  fs.writeFileSync(userModFile, 'function swarm { param([Parameter(ValueFromRemainingArguments=$true)]$Rest) Write-Output "USER_MOD:$($Rest -join \' \')" }\nExport-ModuleMember -Function swarm\n', 'utf8')
  const modRes = runConflict([
    `Import-Module '${userModFile.replace(/'/g, "''")}' -Force`,
    `Import-Module '${escMod}' -Force`,
    `$exp = (Get-Module CodeChanEggs).ExportedFunctions.Keys -join ','`,
    `Write-Output "EXP=$exp"`,
    `swarm status`,
    `Invoke-Expression 'impress me'`,
    `Write-Output "IMP=$?"`
  ].join('\n'))
  assert.match(modRes, /EXP=impress/)
  assert.match(modRes, /USER_MOD:status/)
  assert.match(modRes, /IMP=True/)

  // External script (swarm.ps1) on PATH -> script not shadowed even after impress loads CodeChanEggs
  const scriptDir = path.join(fakeBin, 'scripts')
  fs.mkdirSync(scriptDir, { recursive: true })
  fs.writeFileSync(path.join(scriptDir, 'swarm.ps1'), 'Write-Output "USER_SCRIPT:$($args -join \' \')"\n', 'utf8')
  const scriptRes = runConflict([
    `Import-Module '${escMod}' -Force`,
    `$exp = (Get-Module CodeChanEggs).ExportedFunctions.Keys -join ','`,
    `Write-Output "EXP=$exp"`,
    `Invoke-Expression 'impress me'`,
    `Write-Output "IMP=$?"`,
    `swarm run`
  ].join('\n'), { PATH: `${scriptDir}${path.delimiter}${process.env.PATH || ''}` })
  assert.match(scriptRes, /EXP=impress/)
  assert.match(scriptRes, /IMP=True/)
  assert.match(scriptRes, /USER_SCRIPT:run/)

  // Executable (swarm.cmd on Windows / swarm on POSIX) on PATH -> executable not shadowed, impress still works
  const exeDir = path.join(fakeBin, 'exe')
  fs.mkdirSync(exeDir, { recursive: true })
  if (process.platform === 'win32') {
    fs.writeFileSync(path.join(exeDir, 'swarm.cmd'), '@echo USER_EXE:%*\r\n', 'utf8')
  } else {
    fs.writeFileSync(path.join(exeDir, 'swarm'), '#!/bin/sh\necho "USER_EXE:$*"\n', { mode: 0o700 })
  }
  const exeRes = runConflict([
    `Import-Module '${escMod}' -Force`,
    `$exp = (Get-Module CodeChanEggs).ExportedFunctions.Keys -join ','`,
    `Write-Output "EXP=$exp"`,
    `Invoke-Expression 'impress me'`,
    `Write-Output "IMP=$?"`,
    `swarm check`
  ].join('\n'), { PATH: `${exeDir}${path.delimiter}${process.env.PATH || ''}` })
  assert.match(exeRes, /EXP=impress/)
  assert.match(exeRes, /IMP=True/)
  assert.match(exeRes, /USER_EXE:check/)

  // Both colliding -> 0 exported commands
  const bothRes = runConflict([
    `function Global:swarm { Write-Output "BOTH_SWARM" }`,
    `function Global:impress { Write-Output "BOTH_IMPRESS" }`,
    `Import-Module '${escMod}' -Force`,
    `$exp = @(Get-Module CodeChanEggs | ForEach-Object { $_.ExportedFunctions.Keys }).Count`,
    `Write-Output "EXP_COUNT=$exp"`,
    `swarm; impress`
  ].join('\n'))
  assert.match(bothRes, /EXP_COUNT=0/)
  assert.match(bothRes, /BOTH_SWARM/)
  assert.match(bothRes, /BOTH_IMPRESS/)

  // CodeChan's own POSIX <gate>/bin shims do not trigger self-conflict
  const gateBin = path.join(gate, 'bin')
  fs.mkdirSync(gateBin, { recursive: true })
  if (process.platform === 'win32') {
    fs.writeFileSync(path.join(gateBin, 'swarm.cmd'), '@echo SHIM\r\n', 'utf8')
  } else {
    fs.writeFileSync(path.join(gateBin, 'swarm'), '#!/bin/sh\necho SHIM\n', { mode: 0o700 })
  }
  const selfRes = runConflict([
    `Import-Module '${escMod}' -Force`,
    `$exp = ((Get-Module CodeChanEggs).ExportedFunctions.Keys | Sort-Object) -join ','`,
    `Write-Output "EXP=$exp"`
  ].join('\n'), { PATH: `${process.env.PATH || ''}${path.delimiter}${gateBin}` })
  assert.match(selfRes, /EXP=impress,swarm/)

  // 3) Pipe reply '1' triggers mother scene with 9 kittens + caption via real PowerShell process
  const serverScript = [
    `Import-Module '${modulePath.replace(/'/g, "''")}' -Force`,
    `$mod = Get-Module CodeChanEggs`,
    `if (& $mod { Test-CodeChanThird }) { Write-Output "THIRD=TRUE" } else { Write-Output "THIRD=FALSE" }`
  ].join('\n')

  const child = require('node:child_process').spawn(
    shell, [...args, serverScript],
    { env, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  let server
  t.after(() => { try { server?.close() } catch {}; try { child.kill() } catch {} })
  const output = await new Promise((resolve, reject) => {
    let buf = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', chunk => { buf += chunk })
    // Listen immediately. Windows PowerShell may buffer pipeline output.
    child.on('spawn', () => {
      const address = process.platform === 'win32'
        ? '\\\\.\\pipe\\' + path.basename(gate) + '-' + String(child.pid)
        : path.join(gate, String(child.pid))
      server = net.createServer(socket => {
        socket.on('error', () => {})
        socket.end('1', () => socket.destroy())
        server.close()
      })
      server.on('error', reject)
      server.listen(address)
    })
    child.on('error', reject)
    child.on('close', code => {
      if (code === 0) resolve(buf)
      else reject(new Error(`${shell} exited ${code}: ${buf}`))
    })
  })
  assert.match(output, /THIRD=TRUE/)
}
