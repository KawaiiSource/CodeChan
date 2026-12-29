const test = require('node:test')
const assert = require('node:assert/strict')
const { BuildTracker, newlineTarget, priorities } = require('../out/events')
const { settings } = require('../out/settings')
const manifest = require('../package.json')
const props = manifest.contributes.configuration.properties
const defaults = props['codechan.events'].default

test('Enter candidate requires an isolated newline with optional indentation at caret', () => {
  const caret = {line: 10, character: 4}
  assert.deepEqual(newlineTarget('\r\n\t ', caret, caret), {line: 11, character: 2})
  assert.deepEqual(newlineTarget('\n', caret, caret), {line: 11, character: 0})
  for (const text of ['foo\n', '\nx', '\n  \n', ' ', '\n'.repeat(1000)])
    assert.equal(newlineTarget(text, caret, caret), undefined)
  assert.equal(newlineTarget('\n', caret, {line: 8, character: 4}), undefined)
  assert.equal(manifest.contributes.keybindings, undefined)
})

test('separate foreground builds, duplicate ends and unknown status', () => {
  const tasks = new BuildTracker()
  const task = {name:'make', group:{id:'build'}, isBackground:false}
  const a = {}, b = {}, c = {}
  for (const key of [a,b,c]) assert.equal(tasks.start(key, task, []), 'build.started')
  assert.equal(tasks.start(a, task, []), undefined)
  assert.equal(tasks.end(b, 2), 'build.failed')
  assert.equal(tasks.end(c), undefined)
  assert.equal(tasks.end(c, 0), undefined)
  assert.equal(tasks.end(a, 0), 'build.succeeded')
  assert.equal(tasks.end(a, 1), undefined)
  assert.equal(tasks.start({}, {...task, isBackground:true}, []), undefined)
  assert.equal(tasks.start({}, {...task, group:{id:'test'}}, []), undefined)
  assert.equal(tasks.start({}, task, ['other']), undefined)
})

test('application scope, defaults, validation and clamping', () => {
  assert.ok(Object.values(props).every(p => p.scope === 'application'))
  const basic = settings(k => props['codechan.' + k].default, defaults)
  for (const id of Object.keys(priorities)) assert.deepEqual(basic.event(id), defaults[id])
  const invalid = {volume:Infinity, 'easterEggs.enabled':'yes', 'confetti.count':900, events:{
    'editor.enter': {cooldownMs:-1, audio:{volume:3, file:9}, visual:{text:'oops\n', colors:[null], durationMs:0}}
  }}
  const parsed = settings(k => invalid[k], defaults), e = parsed.event('editor.enter')
  assert.equal(parsed.volume, .5)
  assert.equal(parsed.count, 32)
  assert.equal(basic.eggs, true)
  assert.equal(parsed.eggs, true)
  assert.equal(settings(k=>k==='easterEggs.enabled'?false:undefined,defaults).eggs,false)
  assert.equal(e.cooldownMs, 0)
  assert.equal(e.audio.file, '')
  assert.equal(e.audio.volume, 1)
  assert.equal(e.visual.text, 'YATTA!')
  assert.deepEqual(e.visual.colors, defaults['editor.enter'].visual.colors)
  assert.equal(e.visual.durationMs, 100)
})

test('manifest invariants and build.cjs platform path detection + devDependencies fallback', () => {
  const { candidateAppDirs, resolveToolchain } = require('../scripts/build.cjs')
  assert.equal(manifest.version, '1.2.0')
  assert.equal(manifest.displayName, 'CodeChan Effects')
  assert.equal(manifest.publisher + '.' + manifest.name, 'kawaiisource.codechan-effects')
  assert.equal(manifest.engines.vscode, '^1.99.0')
  assert.equal(manifest.dependencies, undefined)
  assert.equal(manifest.scripts.pretest, 'node scripts/build.cjs')
  assert.ok(Array.isArray(manifest.keywords) && manifest.keywords.length >= 1 && manifest.keywords.length <= 5)

  // macOS detects Contents/Resources/app directly (no double resources/)
  const macDirs = candidateAppDirs({
    env: {},
    platform: 'darwin',
    homedir: '/Users/dev',
    existsSync: p => p === '/Applications/Visual Studio Code.app/Contents/Resources/app',
    readdirSync: () => []
  })
  assert.deepEqual(macDirs, ['/Applications/Visual Studio Code.app/Contents/Resources/app'])

  // Windows checks both user LOCALAPPDATA and system Program Files installations
  const winDirs = candidateAppDirs({
    env: { LOCALAPPDATA: 'C:\\Users\\dev\\AppData\\Local', ProgramFiles: 'C:\\Program Files' },
    platform: 'win32',
    homedir: 'C:\\Users\\dev',
    existsSync: p => p === 'C:\\Program Files\\Microsoft VS Code',
    readdirSync: () => []
  })
  assert.ok(winDirs.includes('C:\\Program Files\\Microsoft VS Code\\resources\\app'))

  // Fallback to node_modules devDependencies when desktop VS Code declarations are unavailable
  const fallback = resolveToolchain({
    root: '/proj',
    env: {},
    platform: 'linux',
    homedir: '/home/dev',
    existsSync: () => false,
    readdirSync: () => [],
    resolveModule: id => `/proj/node_modules/${id}`
  })
  assert.equal(fallback.dtsSource, '@types/vscode')
  assert.equal(fallback.vscodeDts, '/proj/node_modules/@types/vscode/index.d.ts')
  assert.equal(fallback.typescriptPath, '/proj/node_modules/typescript')

  // Clear actionable error when neither VS Code app nor devDependencies exist
  assert.throws(() => resolveToolchain({
    root: '/proj',
    env: {},
    platform: 'linux',
    homedir: '/home/dev',
    existsSync: () => false,
    readdirSync: () => [],
    resolveModule: () => { throw Error('MODULE_NOT_FOUND') }
  }), /npm install/)
})

test('per-sound audio controls follow master volume, validate bounds, and preserve events precedence', () => {
  const mapping = [
    ['startup', 'audio.startup'],
    ['editor.enter', 'audio.enter'],
    ['build.started', 'audio.buildStarted'],
    ['build.succeeded', 'audio.buildSucceeded'],
    ['build.failed', 'audio.buildFailed'],
    ['build.cancelled', 'audio.buildCancelled']
  ]
  const masterOrder = props['codechan.volume'].order
  const visualOrder = props['codechan.visual.enabled'].order
  assert.ok(Number.isInteger(masterOrder) && Number.isInteger(visualOrder) && masterOrder < visualOrder)

  let prevOrder = masterOrder
  for (const [, key] of mapping) {
    const enabledProp = props[`codechan.${key}.enabled`]
    const volumeProp = props[`codechan.${key}.volume`]
    assert.ok(enabledProp, `missing codechan.${key}.enabled`)
    assert.ok(volumeProp, `missing codechan.${key}.volume`)
    assert.equal(enabledProp.scope, 'application')
    assert.equal(enabledProp.type, 'boolean')
    assert.equal(enabledProp.default, true)
    assert.equal(volumeProp.scope, 'application')
    assert.equal(volumeProp.type, 'number')
    assert.equal(volumeProp.default, 1)
    assert.equal(volumeProp.minimum, 0)
    assert.equal(volumeProp.maximum, 1)
    assert.ok(enabledProp.order > prevOrder && volumeProp.order > enabledProp.order && volumeProp.order < visualOrder)
    prevOrder = volumeProp.order
  }

  // Real VS Code returns manifest defaults from get() and user overrides from inspect().globalValue
  const makeMerged = (userGlobals = {}) => {
    const get = k => (k in userGlobals ? userGlobals[k] : props['codechan.' + k]?.default)
    const explicit = k => (k in userGlobals ? userGlobals[k] : undefined)
    return settings(get, defaults, explicit)
  }

  // Legacy codechan.events override continues to work when per-sound UI keys are untouched
  const legacyOnly = makeMerged({
    events: {
      ...defaults,
      'editor.enter': { ...defaults['editor.enter'], audio: { enabled: false, file: '', volume: 0.25 } }
    }
  })
  assert.equal(legacyOnly.event('editor.enter').audio.enabled, false)
  assert.equal(legacyOnly.event('editor.enter').audio.volume, 0.25)

  // Explicit per-sound UI keys override defaults even when config.get('events') returns defaults
  const uiOnly = makeMerged({
    volume: 0.8,
    'audio.enter.enabled': false,
    'audio.enter.volume': 0.35,
    'audio.buildFailed.volume': 0,
    'audio.startup.volume': 0.6
  })
  assert.equal(uiOnly.volume, 0.8)
  assert.equal(uiOnly.event('editor.enter').audio.enabled, false)
  assert.equal(uiOnly.event('editor.enter').audio.volume, 0.35)
  assert.equal(uiOnly.event('build.failed').audio.enabled, true)
  assert.equal(uiOnly.event('build.failed').audio.volume, 0)
  assert.equal(uiOnly.event('startup').audio.volume, 0.6)
  assert.equal(uiOnly.event('build.succeeded').audio.volume, 1)

  // Explicit per-sound UI keys take precedence over legacy codechan.events; invalid UI values fall back cleanly
  const both = makeMerged({
    events: {
      ...defaults,
      'editor.enter': { ...defaults['editor.enter'], audio: { enabled: false, file: '', volume: 0.25 } },
      'build.started': { ...defaults['build.started'], audio: { enabled: false, file: '', volume: 0.4 } }
    },
    'audio.enter.enabled': true,
    'audio.enter.volume': 0.75,
    'audio.buildStarted.enabled': 'invalid',
    'audio.buildStarted.volume': NaN,
    'audio.buildSucceeded.volume': 5,
    'audio.buildCancelled.volume': -2
  })
  assert.equal(both.event('editor.enter').audio.enabled, true)
  assert.equal(both.event('editor.enter').audio.volume, 0.75)
  assert.equal(both.event('build.started').audio.enabled, false)
  assert.equal(both.event('build.started').audio.volume, 0.4)
  assert.equal(both.event('build.succeeded').audio.volume, 1)
  assert.equal(both.event('build.cancelled').audio.volume, 0)
})
