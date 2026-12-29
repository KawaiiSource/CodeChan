const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const {EventEmitter} = require('node:events')
const {Controller} = require('../out/controller')
const {AudioEngine, EnterMixer, localWav, backend, scale} = require('../out/audio')
const {settings} = require('../out/settings')
const {BuildTracker, priorities} = require('../out/events')
const {cues,synth} = require('../scripts/sounds.cjs')
const root = path.resolve(__dirname, '..')
const defaults = require('../package.json').contributes.configuration.properties['codechan.events'].default
const config = (values={}) => settings(k => values[k], defaults)

test('completed execution never reopened and unknown codes never imply cancellation', () => {
  const tracker = new BuildTracker()
  for(const unknown of [NaN, null, undefined]) {
    const task = {group:{id:'build'},name:'run'}, key = {}
    assert.equal(tracker.start(key,task,['run']),'build.started')
    assert.equal(tracker.end(key,unknown), undefined)
    assert.equal(tracker.start(key,task,[]),undefined)
  }
})

test('cooldown, priorities, independent visuals and mute', async () => {
  const calls=[], visuals=[]
  const controller = new Controller({play(...args){
    calls.push(args)
    return new Promise(resolve=>args[3].addEventListener('abort',()=>resolve()))
  }}, e=>visuals.push(e.id))
  const cfg = config({events:{'editor.enter':{cooldownMs:400,audio:{volume:.25}}}})
  const send = (id,now)=>controller.handle({id},cfg,now)
  for(let t=0;t<400;t++) send('editor.enter',t)
  assert.equal(visuals.length,400)
  assert.equal(calls.length,1)
  assert.equal(calls[0][2],.125)
  send('build.started',400)
  send('build.succeeded',401)
  send('build.failed',402)
  await Promise.resolve()
  send('editor.enter',403)
  send('build.failed',702)
  assert.equal(visuals.length,405)
  assert.equal(calls.length,4)
  assert.deepEqual(calls.map(c=>c[3].aborted),[true,true,true,false])
  assert.equal(controller.toggleMute(),true)
  assert.ok(calls[3][3].aborted)
  send('startup',800)
  assert.equal(visuals.at(-1),'startup')
  assert.equal(calls.length,4)
  assert.equal(controller.toggleMute(),false)
  controller.handle({id:'startup',preview:true},config({'visual.enabled':false}))
  assert.equal(calls.length,5)
  assert.equal(visuals.length,406)
  controller.stop()
  assert.ok(calls[4][3].aborted)
})

test('throwing effects isolated on every Enter and disabled events silent', () => {
  let count=0
  const ctrl=new Controller({play(){count++;throw Error()}},()=>{throw Error()})
  const cfg=config({events:{'editor.enter':{cooldownMs:0}}})
  for(let i=0;i<1000;i++) ctrl.handle({id:'editor.enter'},cfg,i)
  assert.equal(count,1000)
  ctrl.handle({id:'build.cancelled'},cfg)
  ctrl.handle({id:'startup'},config({'audio.enabled':false}))
  assert.equal(count,1000)
})

test('build.cancelled stays off by default but works in preview while respecting global/channel preferences', async () => {
  const visuals=[], audio=[]
  const ctrl=new Controller({
    play(id){audio.push(id);return Promise.resolve()},
    prepareEnter(){},
    stopEnter(){}
  }, e=>visuals.push(e.id))
  const def=config()
  assert.equal(def.event('build.cancelled').enabled, false)
  // Non-preview stays off by default
  ctrl.handle({id:'build.cancelled'}, def, 1000)
  assert.deepEqual(visuals, [])
  assert.deepEqual(audio, [])
  // Manual preview works under default settings
  ctrl.handle({id:'build.cancelled', preview:true}, def, 1001)
  await Promise.resolve()
  assert.deepEqual(visuals, ['build.cancelled'])
  assert.deepEqual(audio, ['build.cancelled'])
  // Respects codechan.enabled = false
  ctrl.handle({id:'build.cancelled', preview:true}, config({enabled:false}), 1002)
  await Promise.resolve()
  assert.equal(visuals.length, 1)
  assert.equal(audio.length, 1)
  // Respects global audio/visual switches
  ctrl.handle({id:'build.cancelled', preview:true}, config({'audio.enabled':false}), 1003)
  await Promise.resolve()
  assert.equal(visuals.length, 2)
  assert.equal(audio.length, 1)
  ctrl.handle({id:'build.cancelled', preview:true}, config({'visual.enabled':false}), 1004)
  await Promise.resolve()
  assert.equal(visuals.length, 2)
  assert.equal(audio.length, 2)
  // Respects per-event audio/visual channel switches
  ctrl.handle({id:'build.cancelled', preview:true}, config({events:{'build.cancelled':{audio:{enabled:false}}}}), 1005)
  await Promise.resolve()
  assert.equal(visuals.length, 3)
  assert.equal(audio.length, 2)
  ctrl.handle({id:'build.cancelled', preview:true}, config({events:{'build.cancelled':{visual:{enabled:false}}}}), 1006)
  await Promise.resolve()
  assert.equal(visuals.length, 3)
  assert.equal(audio.length, 3)
  // Respects mute state
  ctrl.toggleMute()
  ctrl.handle({id:'build.cancelled', preview:true}, def, 1007)
  await Promise.resolve()
  assert.equal(visuals.length, 4)
  assert.equal(audio.length, 3)
})

test('every default Enter fires both channels in the same turn without waiting for playback',()=>{
  const trace=[]
  const ctrl=new Controller({play(id){trace.push('audio '+id);return new Promise(()=>{})}},
    e=>trace.push('visual '+e.id))
  const cfg=config()
  assert.equal(cfg.event('editor.enter').cooldownMs,0)
  const enter={id:'editor.enter'}
  for(let i=0;i<50;i++) ctrl.handle(enter,cfg,i*15)
  assert.deepEqual(trace,Array(50).fill(['visual editor.enter','audio editor.enter']).flat())
  ctrl.toggleMute()
  ctrl.handle(enter,cfg,760)
  assert.equal(trace.length,101)
  assert.equal(trace.at(-1),'visual editor.enter')
  ctrl.stop()
})

test('overlapping Enter voices retain each sample, including the earlier tail',()=>{
  const mixer=new EnterMixer(new Uint8Array(new Int16Array([10,20,30,40,50]).buffer))
  const read=n=>Array.from(new Int16Array(mixer.read(n*2).buffer))
  mixer.hit()
  assert.deepEqual(read(2),[10,20])
  mixer.hit()
  assert.deepEqual(read(5),[40,60,80,40,50])
  assert.equal(mixer.active,0)
  mixer.hit()
  mixer.hit(4)
  assert.deepEqual(read(7),[10,20,40,60,80,40,50])
})

test('overlapping stereo peaks stay in range and excessive hits preserve existing voices',()=>{
  const mixer=new EnterMixer(new Uint8Array(new Int16Array([30000,-30000,1,-1]).buffer))
  for(let i=0;i<200;i++) mixer.hit()
  assert.equal(mixer.active,128)
  assert.deepEqual([...new Int16Array(mixer.read(8).buffer)],[32767,-32767,128,-128])
  assert.equal(mixer.active,0)
})

test('one warm Enter player, bounded idle lifetime and mute cleanup',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const runs=[]
  const engine=new AudioEngine(root,(cmd,args,options)=>{
    assert.equal(options.shell,false)
    const child=new EventEmitter()
    child.stdin=new EventEmitter()
    child.stdout=new EventEmitter()
    child.stdin.writableLength=0
    child.writes=[]
    child.stdin.write=b=>{
      child.writes.push(b.length)
      if(process.platform==='win32') setTimeout(()=>child.stdout.emit('data',[b.length===12?0:1]),10)
    }
    child.kill=()=>{child.killed=true;child.emit('close',null)}
    runs.push(child)
    return child
  })
  const ctrl=new Controller(engine,()=>{})
  const cfg=config()
  const ready=async n=>{
    for(let i=0;i<1000&&runs.length<n;i++)await new Promise(r=>setImmediate(r))
    assert.equal(runs.length,n)
  }
  ctrl.prepare(cfg)
  await ready(1)
  for(let i=0;i<50;i++){
    ctrl.handle({id:'editor.enter'},cfg,i*40)
    t.mock.timers.tick(40)
  }
  assert.equal(runs.length,1)
  if(process.platform==='darwin') assert.equal(runs[0].writes.filter(n=>n===1).length,50)
  else assert.ok(runs[0].writes.length>=50)
  assert.ok(!runs[0].killed)
  t.mock.timers.tick(30000)
  assert.ok(runs[0].killed)
  ctrl.handle({id:'editor.enter'},cfg,33000)
  await ready(2)
  ctrl.toggleMute()
  assert.ok(runs[1].killed)
  ctrl.prepare(cfg)
  assert.equal(runs.length,2)
  ctrl.stop()
})

test('all bundled effects reproducible PCM16 with effective volume',()=>{
  for(const id of Object.keys(priorities)){
    const source=fs.readFileSync(path.join(root,'assets',id+'.wav'))
    assert.deepEqual(source,synth(cues[id]))
    const half=scale(Buffer.from(source),.5)
    assert.notDeepEqual(half,source)
    for(let i=44;i<half.length;i+=2)
      assert.equal(half.readInt16LE(i),Math.round(source.readInt16LE(i)/2)||0)
  }
  assert.throws(()=>scale(Buffer.alloc(50),.5))
})

test('reject URLs, relative, UNC, ADS, unsafe formats and keep filenames out of scripts',()=>{
  for(const file of ['https://example.com/a.wav','file:///tmp/a.wav','a.wav','//server/a.wav','C:/a:x.wav','C:/a.mp3'])
    for(const os of ['linux','win32']) assert.equal(localWav(file,os),false)
  const file='/tmp/my $x & t.wav'
  assert.equal(backend(file,.5,'darwin').at(-1),file)
  assert.deepEqual(backend(file,.5,'linux'),['/usr/bin/paplay'])
  assert.ok(!backend(file,.5,'win32').join(' ').includes(file))
})

test('local override, fallback, abort and process cleanup',async t=>{
  const runs=[]
  const player=new AudioEngine(root,(cmd,args,options)=>{
    const child = new EventEmitter()
    child.stdin=new EventEmitter()
    child.stdin.end=data=>{child.data=Buffer.from(data)}
    child.kill=()=>{child.killed=true;child.emit('close',null)}
    runs.push({args,options,child})
    setImmediate(()=>child.emit('close',0))
    return child
  })
  const signal=new AbortController()
  const custom=path.join(root,'assets','editor.enter.wav')
  await player.play('startup',custom,1,signal.signal)
  t.mock.method(console,'warn',()=>{})
  for(let i=0;i<2;i++) await player.play('startup',custom+'-missing.wav',1,signal.signal)
  assert.equal(console.warn.mock.calls.length,1)
  for(const [index,run] of runs.entries()) {
    assert.equal(run.options.shell,false)
    const file=index===0 ? custom : path.join(root,'assets','startup.wav')
    if(process.platform==='darwin') assert.equal(run.args.at(-1),file)
    else assert.deepEqual(run.child.data,fs.readFileSync(file))
  }
  const cancelled=new AudioEngine(root,(...args)=>{
    const child=player.launch(...args)
    queueMicrotask(()=>signal.abort())
    return child
  })
  await cancelled.play('startup','',.5,signal.signal)
  assert.equal(runs[3].child.killed,true)
  await cancelled.play('startup','',.5,signal.signal)
  assert.equal(runs.length,4)
})

test('per-sound audio controls scale with master and mute individual sounds without affecting visuals', async () => {
  const played = [], prepared = [], visuals = []
  const ctrl = new Controller({
    play(id, file, gain) { played.push([id, gain]); return Promise.resolve() },
    prepareEnter(file, gain) { prepared.push(gain) },
    stopEnter() {}
  }, e => visuals.push(e.id))

  const cfg = config({
    volume: 0.8,
    'audio.startup.volume': 0.5,
    'audio.enter.enabled': false,
    'audio.enter.volume': 0.75,
    'audio.buildStarted.volume': 0.25,
    'audio.buildSucceeded.volume': 1,
    'audio.buildFailed.volume': 0,
    'audio.buildCancelled.enabled': false
  })

  // Disabled Enter audio skips warm player preparation and playback while keeping visuals
  ctrl.prepare(cfg)
  assert.deepEqual(prepared, [])
  ctrl.handle({ id: 'editor.enter' }, cfg, 1000)
  ctrl.handle({ id: 'startup' }, cfg, 1100)
  ctrl.handle({ id: 'build.started' }, cfg, 1500)
  ctrl.handle({ id: 'build.succeeded' }, cfg, 2000)
  ctrl.handle({ id: 'build.failed' }, cfg, 2500)
  ctrl.handle({ id: 'build.cancelled', preview: true }, cfg, 3000)
  await Promise.resolve()

  assert.deepEqual(visuals, ['editor.enter', 'startup', 'build.started', 'build.succeeded', 'build.failed', 'build.cancelled'])
  assert.deepEqual(played, [
    ['startup', 0.4],
    ['build.started', 0.2],
    ['build.succeeded', 0.8]
  ])

  // Re-enabling Enter audio prepares at master * audio.enter.volume; turning off master mutes all without overwriting per-sound values
  const enterOn = config({ volume: 0.8, 'audio.enter.enabled': true, 'audio.enter.volume': 0.75 })
  ctrl.prepare(enterOn)
  assert.deepEqual(prepared, [0.6000000000000001])

  const masterOff = config({ 'audio.enabled': false, volume: 0.8, 'audio.enter.enabled': true, 'audio.enter.volume': 0.75 })
  ctrl.prepare(masterOff)
  ctrl.handle({ id: 'editor.enter' }, masterOff, 4000)
  ctrl.handle({ id: 'build.succeeded' }, masterOff, 4500)
  assert.equal(prepared.length, 1)
  assert.equal(played.length, 3)
  assert.equal(masterOff.event('editor.enter').audio.enabled, true)
  assert.equal(masterOff.event('editor.enter').audio.volume, 0.75)
})

test('extension reads globalValue from inspect() so per-sound UI controls and legacy events stay compatible', async t => {
  const vm = require('node:vm')
  const manifest = require('../package.json')
  const props = manifest.contributes.configuration.properties
  const handlers = {}, commands = {}, played = [], prepared = []
  let userGlobals = {
    'audio.enabled': true,
    volume: 0.5,
    'audio.enter.volume': 0.4,
    'audio.buildFailed.enabled': false
  }
  const api = {
    TextEditorSelectionChangeKind: { Keyboard: 1 },
    TerminalLocation: { Panel: 1 },
    EventEmitter: class { event = fn => { this.fn = fn }; fire(e) { this.fn?.(e) }; dispose() { this.fn = undefined } },
    window: {
      terminals: [], activeTextEditor: undefined, visibleTextEditors: [],
      showQuickPick: async () => api.pick,
      setStatusBarMessage: () => ({ dispose() {} }),
      onDidChangeActiveTextEditor: () => ({ dispose() {} }),
      onDidChangeVisibleTextEditors: () => ({ dispose() {} }),
      onDidChangeTextEditorSelection: () => ({ dispose() {} }),
      onDidStartTerminalShellExecution: () => ({ dispose() {} }),
      onDidEndTerminalShellExecution: () => ({ dispose() {} })
    },
    commands: { registerCommand(k, f) { commands[k] = f; return { dispose() {} } } },
    env: {},
    workspace: {
      isTrusted: false,
      getConfiguration() {
        return {
          get: k => (k in userGlobals ? userGlobals[k] : props['codechan.' + k]?.default),
          inspect: k => ({ globalValue: k in userGlobals ? userGlobals[k] : undefined })
        }
      },
      onDidGrantWorkspaceTrust: () => ({ dispose() {} }),
      onDidChangeConfiguration: fn => { handlers.config = fn; return { dispose() {} } },
      onDidChangeTextDocument: () => ({ dispose() {} })
    },
    tasks: {
      onDidStartTaskProcess: () => ({ dispose() {} }),
      onDidEndTaskProcess: () => ({ dispose() {} })
    }
  }
  const load = id => {
    if (id === 'vscode') return api
    if (id === './audio') return {
      AudioEngine: class {
        prepareEnter(file, gain) { prepared.push(gain) }
        play(id, file, gain) { played.push([id, gain]); return Promise.resolve() }
        stopEnter() {}
      }
    }
    if (id === './visuals') return { Visuals: class { show() {}; typing() {}; impress() {}; dispose() {} } }
    if (id === './eggs') return { Eggs: class { refresh() {}; start() {}; end() {}; dispose() {} } }
    if (id === './extension') {
      const exports = {}
      vm.runInNewContext(fs.readFileSync(require.resolve('../out/extension'), 'utf8'),
        { exports, require: load, Date, setTimeout, clearTimeout })
      return exports
    }
    return require('../out/' + id.slice(2))
  }
  const subscriptions = []
  const env = new Map(); env.append = env.replace = env.set.bind(env)
  load('./extension').activate({
    environmentVariableCollection: env, extensionPath: root, extension: { packageJSON: manifest },
    subscriptions, globalState: { get: () => Date.now(), update: async () => {} }
  })
  t.after(() => subscriptions.forEach(s => s?.dispose()))

  // Startup prepared Enter with master (0.5) * audio.enter.volume (0.4) = 0.2
  assert.deepEqual(prepared, [0.2])
  api.pick = 'build.failed'
  await commands['codechan.previewEffect']()
  assert.deepEqual(played, [])

  // Switching to legacy events JSON without per-sound UI keys falls back to events volume
  userGlobals = {
    'audio.enabled': true,
    volume: 0.5,
    events: { ...defaults, 'editor.enter': { ...defaults['editor.enter'], audio: { enabled: true, file: '', volume: 0.6 } } }
  }
  handlers.config({ affectsConfiguration: () => true })
  assert.deepEqual(prepared, [0.2, 0.3])
  api.pick = 'build.failed'
  await commands['codechan.previewEffect']()
  assert.deepEqual(played, [['build.failed', 0.5]])
})
