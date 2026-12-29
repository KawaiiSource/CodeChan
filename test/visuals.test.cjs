const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const vm = require('node:vm')
const manifest = require('../package.json')

function fixture(t) {
  t.mock.timers.enable({apis:['setTimeout','Date'], now:20000})
  const handlers={}, commands={}, options={'audio.enabled':false}
  const types=new Map(), messages=new Set(), terminals=[]
  const editor=Object.freeze({
    options:{tabSize:4},
    document:{uri:{scheme:'file'},lineCount:500,
      lineAt(line){return {text:'abc',range:{start:{line,character:0},end:{line,character:3}}}}},
    selection:{active:{line:44,character:1},isEmpty:true},selections:[{}],
    visibleRanges:[{start:{line:40,character:0},end:{line:90,character:3}}],
    setDecorations(type,items){types.set(type,items)}
  })
  const api={
    TextEditorSelectionChangeKind:{Keyboard:1},
    TerminalLocation:{Panel:1},Range:class {constructor(start,end,l,c){if(l!==undefined){this.start={line:start,character:end};this.end={line:l,character:c}}else Object.assign(this,{start,end})}},
    EventEmitter:class {
      event=fn=>{this.fn=fn}
      fire(e){this.fn?.(e)}
      dispose(){this.fn=undefined}
    },
    window:{
      onDidChangeTextEditorVisibleRanges(fn){handlers.scroll=fn;return {dispose(){delete handlers.scroll}}},
      terminals,activeTextEditor:editor,visibleTextEditors:[editor],
      showWarningMessage:()=>{},showQuickPick:async()=>api.pick,
      createTextEditorDecorationType(options){
        const type={options,dispose(){types.delete(type)}}
        types.set(type,[])
        return type
      },
      setStatusBarMessage(text){messages.add(text);return {dispose(){messages.delete(text)}}},
      createTerminal({pty,isTransient}){
        const terminal={pty,isTransient,show(keep){this.keep=keep},dispose(){this.disposed=true}}
        terminals.push(terminal)
        return terminal
      }
    },
    commands:{registerCommand(k,f){commands[k]=f}},
    env:{},workspace:{isTrusted:true,getConfiguration(){return {get:k=>options[k]}},fs:{isWritableFileSystem:()=>true}},
    tasks:{}
  }
  for(const [key,methods] of Object.entries({workspace:['GrantWorkspaceTrust','ChangeConfiguration','ChangeTextDocument'],
    window:['StartTerminalShellExecution','EndTerminalShellExecution','ChangeActiveTextEditor','ChangeVisibleTextEditors','ChangeTextEditorSelection'],
    tasks:['StartTaskProcess','EndTaskProcess']}))
    for(const method of methods) api[key]['onDid'+method]=fn=>{handlers[method]=fn}
  const load=id=>{
    if(id==='vscode') return api
    if(id.startsWith('node:')) return require(id)
    if(!['./extension','./visuals','./eggs'].includes(id)) return require('../out/'+id)
    const exports={}
    vm.runInNewContext(fs.readFileSync(require.resolve('../out/'+id),'utf8'),
      {exports,require:load,Date,setTimeout,clearTimeout})
    return exports
  }
  const env=new Map();env.append=env.replace=env.set.bind(env)
  const subscriptions=[]
  const testExtensionPath = process.platform === 'win32' ? 'C:/test dir' : path.join(os.tmpdir(), 'codechan test dir')
  load('./extension').activate({environmentVariableCollection:env,extensionPath:testExtensionPath,extension:{packageJSON:manifest},subscriptions,
    globalState:{get:()=>0,update:async()=>{}}})
  const dispose=()=>subscriptions.forEach(x=>x?.dispose())
  t.after(dispose)
  return {api,handlers,types,messages,terminals,editor,dispose,
    labels:()=>[...types.values()].flat().map(x=>x.renderOptions.after),
    preview:id=>{api.pick=id;return commands['codechan.previewEffect']()},
    env,
    configure(values){Object.assign(options,values); handlers.ChangeConfiguration({affectsConfiguration:()=>true})},
    tick:n=>{for(let i=0;i<n;i+=5)t.mock.timers.tick(Math.min(5,n-i))}
  }
}

test('event visuals, bounded confetti, failure, Enter placement, static mode and cleanup',async t=>{
  const f=fixture(t)
  assert.match(f.labels()[0].contentText,/WELCOME!/)
  f.tick(1500)
  assert.equal(f.types.size,0)
  await f.preview('editor.enter')
  assert.deepEqual([...f.types.values()][0][0].range.start,f.editor.selection.active)
  const first=f.labels()[0]
  f.tick(700)
  assert.notEqual(f.labels()[0].margin,first.margin)
  assert.notEqual(f.labels()[0].color,first.color)
  f.tick(800)
  assert.equal(f.labels()[0].color.slice(-2),'ff')
  f.tick(150)
  assert.equal(f.labels()[0].color.slice(-2),'80')
  f.tick(149)
  assert.equal(f.labels().length,1)
  f.tick(1)
  assert.equal(f.types.size,0)
  const execution={task:{group:{id:'build'},name:'run'}}
  f.handlers.StartTaskProcess({execution})
  assert.match(f.labels()[0].contentText,/BUILDING/)
  f.handlers.EndTaskProcess({execution,exitCode:0})
  f.tick(1100)
  assert.match(f.labels()[0].contentText,/BUILD SUCCESS!/)
  assert.equal(f.labels().slice(1).map(x=>x.contentText).join('').replace(/\s/g,'').length,12)
  assert.ok(new Set(f.labels().map(x=>x.color)).size>=3)
  f.tick(900)
  assert.equal(f.types.size,0)
  await f.preview('build.failed')
  f.tick(400)
  assert.match(f.labels()[0].contentText,/NANI/)
  assert.match(f.labels()[1].contentText,/!/)
  assert.match(f.labels()[0].color,/^#FF6088/)
  f.configure({'confetti.enabled':false})
  await f.preview('build.succeeded')
  f.tick(1000)
  assert.equal(f.labels().length,1)
  await f.preview('build.cancelled')
  assert.match(f.labels()[0].contentText,/BUILD CANCELLED/)
  f.tick(1000)
  assert.equal(f.types.size,0)
  f.configure({reducedMotion:true,events:{'build.cancelled':{enabled:true,visual:{text:'Stop',colors:['#123abc'],durationMs:350}}}})
  await f.preview('build.cancelled')
  const item=f.labels()[0]
  assert.equal(item.contentText.trim(),'Stop')
  assert.equal(item.color,'#123abcff')
  f.tick(340)
  assert.equal(item,f.labels()[0])
  f.tick(10)
  assert.equal(f.types.size,0)
})

test('switches, fallback, rapid input, editor changes, disposal',async t=>{
  const f=fixture(t)
  f.configure({events:{'editor.enter':{visual:{enabled:false}}}})
  await f.preview('editor.enter')
  assert.equal(f.types.size,0)
  f.configure({'visual.enabled':false})
  await f.preview('build.failed')
  assert.equal(f.types.size,0)
  f.configure({'visual.enabled':true,events:{}})
  f.api.window.activeTextEditor=undefined
  await f.preview('build.failed')
  assert.equal(f.messages.size,1)
  f.tick(2000)
  assert.equal(f.messages.size,0)
  f.api.window.activeTextEditor=f.editor
  for(let i=0;i<500;i++) {
    await f.preview(i%2?'editor.enter':'build.succeeded')
    assert.equal(f.types.size,1)
  }
  f.handlers.ChangeVisibleTextEditors([])
  assert.equal(f.types.size,0)
  await f.preview('editor.enter')
  f.dispose()
  f.tick(6000)
  assert.equal(f.types.size,0)
})

test('PowerShell opt-in, trusted session, exact input, wave lifetime and cancellation',t=>{
  const f=fixture(t)
  const terminal={state:{shell:'pwsh'}}
  const send=(value,isTrusted=true,exitCode=0,target=terminal)=>f.handlers.EndTerminalShellExecution({
    terminal:target,exitCode,execution:{commandLine:{value,isTrusted}}})
  f.api.workspace.isTrusted=false
  f.configure({'easterEggs.enabled':true})
  assert.equal(f.env.size,0)
  f.api.workspace.isTrusted=true
  f.handlers.GrantWorkspaceTrust()
  assert.equal(f.env.persistent,false)
  assert.ok(f.env.get('PSModulePath').endsWith('modules'))
  const gate=f.env.get('CODECHAN_EGGS_GATE')
  assert.ok(fs.existsSync(gate))
  assert.equal(f.terminals.length,0)
  send('impress me',false)
  send('impress me',true,1)
  send('impress me',true,0,{state:{shell:'cmd'}})
  send('impress me',true,0,{state:{shell:'sh'}})
  for(const value of ['impress me extra',' impress me','echo impress me','impress me ','Impress me'])send(value)
  assert.equal(f.types.size,0)
  send('impress me')
  f.tick(1000)
  const lines=[...f.types.values()].flat()
  assert.equal(lines.length,153)
  assert.ok(lines.every(x=>x.start.line>=40 && x.start.line<=90 && x.end.character===x.start.character+1))
  const palette=[...f.types.keys()]
  assert.equal(new Set(palette.map(x=>x.options.color)).size,40)
  assert.ok(palette.every(x=>!x.options.backgroundColor && !x.options.isWholeLine))
  const typeAt=i=>palette.find(type=>f.types.get(type).some(r=>r.start.line===40&&r.start.character===i))
  const first=typeAt(0)
  assert.notEqual(first,typeAt(1))
  f.tick(50)
  assert.equal(first,typeAt(1))
  send('impress me')
  assert.equal(f.terminals.length,0)
  f.tick(6949)
  assert.equal(f.types.size,40)
  f.tick(1)
  assert.equal(f.types.size,0)
  assert.equal(f.handlers.scroll,undefined)
  send('impress me',true,0,{state:{shell:'pwsh'}})
  assert.equal(f.terminals.length,1)
  const message=f.terminals[0]
  assert.ok(message.keep && message.isTransient)
  let text=''
  message.pty.onDidWrite(s=>text+=s)
  message.pty.open()
  assert.equal(text,'You seem easily impressed, senpai.\r\n')
  message.pty.handleInput('\r')
  assert.ok(message.disposed)
  message.pty.close()
  f.handlers.ChangeTextDocument({document:f.editor.document,contentChanges:[{}],reason:1})
  assert.equal(f.types.size,0)
  send('impress me')
  f.handlers.ChangeActiveTextEditor(undefined)
  assert.equal(f.types.size,0)
  send('impress me')
  f.configure({reducedMotion:true})
  send('impress me')
  assert.equal(f.types.size,0)
  f.configure({reducedMotion:false})
  f.api.window.visibleTextEditors=[]
  send('impress me')
  assert.equal(f.types.size,0)
  f.configure({enabled:false})
  assert.equal(f.env.size,0)
  assert.ok(!fs.existsSync(gate))
  assert.equal(f.terminals.length,2)
  assert.ok(f.terminals.every(t=>t.disposed))
})

test('one mark per Enter beyond 128, independent expiry and no repeats after release',t=>{
  const f=fixture(t)
  f.tick(1600)
  function enter(){
    const start=f.editor.selection.active
    f.handlers.ChangeTextDocument({document:f.editor.document,contentChanges:[{text:'\n',rangeLength:0,range:{start,end:start}}]})
    f.editor.selection.active={line:start.line+1,character:0}
    f.handlers.ChangeTextEditorSelection({textEditor:f.editor,selections:[f.editor.selection]})
  }
  const rows=()=>[...f.types.values()].flat().map(x=>x.range.start.line)
  enter(); f.tick(75); enter(); f.tick(75); enter()
  assert.deepEqual(rows(),[45,46,47])
  assert.equal(new Set(f.labels().map(x=>x.color)).size,3)
  f.tick(1650)
  assert.deepEqual(rows(),[46,47])
  for(let i=0;i<20;i++) { f.tick(15); enter() }
  assert.equal(f.types.size,1)
  assert.deepEqual(rows(),Array.from({length:20},(_,i)=>48+i))
  for(let i=0;i<140;i++) enter()
  assert.equal(rows().length,160)
  assert.equal(new Set(rows()).size,160)
  f.tick(1500)
  assert.equal(rows().length,160)
  f.tick(300)
  assert.equal(f.types.size,0)
  f.tick(2000)
  assert.equal(f.types.size,0)
  f.configure({reducedMotion:true})
  enter(); f.tick(20); enter()
  assert.deepEqual(rows(),[208,209])
  f.tick(1780)
  assert.deepEqual(rows(),[209])
  f.handlers.ChangeTextDocument({document:f.editor.document,contentChanges:[
    {text:'a',rangeLength:0,range:{start:f.editor.selection.active,end:f.editor.selection.active}}]})
  assert.deepEqual(rows(),[209])
  f.tick(20)
  assert.equal(f.types.size,0)
  const execution={task:{group:{id:'build'},name:'run'}}
  f.handlers.StartTaskProcess({execution})
  f.handlers.EndTaskProcess({execution,exitCode:0})
  enter()
  assert.equal(f.labels().filter(x=>x.contentText.includes('YATTA!')).length,1)
  assert.ok(f.labels().some(x=>x.contentText.includes('BUILD SUCCESS!')))
  f.handlers.ChangeActiveTextEditor(undefined)
  f.tick(1000)
  assert.equal(f.types.size,0)
})

test('typing moves the badge after code without restarting its fade or lifetime',async t=>{
  const f=fixture(t)
  await f.preview('editor.enter')
  const start=f.editor.selection.active
  for(let i=1;i<=17;i++){
    f.tick(100)
    f.editor.document.lineAt=line=>({range:{end:{line,character:i+1}}})
    f.handlers.ChangeTextDocument({document:f.editor.document,contentChanges:[
      {text:'x',rangeLength:0,range:{start,end:start}}]})
    assert.equal(f.labels().length,1)
    assert.equal([...f.types.values()][0][0].range.start.character,i+1)
    if(i===15) assert.equal(f.labels()[0].color.slice(-2),'ff')
    if(i===17) assert.equal(f.labels()[0].color.slice(-2),'55')
  }
  f.tick(100)
  assert.equal(f.types.size,0)
})

test('native Enter without a selection kind requires matching caret and indentation',t=>{
  const f=fixture(t)
  f.editor.document.lineAt=line=>({text:' abc',firstNonWhitespaceCharacterIndex:1,range:{end:{line,character:4}}})
  function change(text,kind,reason) {
    const start=f.editor.selection.active
    f.handlers.ChangeTextDocument({document:f.editor.document,reason,contentChanges:[{text,rangeLength:0,range:{start}}]})
    f.handlers.ChangeTextEditorSelection({textEditor:f.editor,kind,selections:[{isEmpty:true,active:{line:start.line+1,character:text.length-1}}]})
  }
  f.tick(1600)
  change('\n')
  change('\n ',3)
  change('\n ',undefined,1)
  change('\n paste')
  change('\n \n ')
  change('\n ',2)
  assert.equal(f.types.size,0)
  change('\n ')
  assert.match(f.labels()[0].contentText,/YATTA/)
})

test('wave respects viewport, grapheme boundaries, scroll and session reset',t=>{
  const f=fixture(t)
  f.configure({'easterEggs.enabled':true})
  f.editor.document.lineAt=()=>({text:'A😀 e\u0301B'})
  f.editor.visibleRanges.splice(0,1,{start:{line:1,character:1},end:{line:1,character:6}})
  const send=()=>f.handlers.EndTerminalShellExecution({terminal:{state:{}},exitCode:0,
    execution:{commandLine:{value:'impress me',isTrusted:true}}})
  send()
  const ranges=()=>[...f.types.values()].flat().map(r=>[r.start.line,r.start.character,r.end.character]).sort()
  assert.deepEqual(ranges(),[[1,1,3],[1,4,6]])
  f.editor.visibleRanges.splice(0,1,{start:{line:8,character:0},end:{line:8,character:1}})
  f.handlers.scroll({textEditor:f.editor})
  f.tick(50)
  assert.deepEqual(ranges(),[[8,0,1]])
  send()
  assert.equal(f.terminals.length,0)
  send()
  send()
  assert.equal(f.terminals.length,1)
  f.dispose()
  assert.ok(f.terminals[0].disposed)
  f.tick(9000)
  assert.equal(f.types.size,0)
  assert.equal(f.handlers.scroll,undefined)
})

for(const mode of ['return','switch','gone','manual','disabled']){
  test('five seconds from PTY open, '+mode,t=>{
    const f=fixture(t)
    assert.ok(f.env.has('CODECHAN_EGGS_GATE'))
    const w=f.api.window
    let restores=0
    const original={state:{shell:'pwsh'},show(keep){assert.ok(keep);restores++}}
    w.activeTerminal=original
    w.terminals.push(original)
    for(let i=0;i<3;i++)f.handlers.EndTerminalShellExecution({terminal:original,exitCode:0,
      execution:{commandLine:{value:'impress me',isTrusted:true}}})
    const msg=w.activeTerminal=w.terminals[1]
    f.tick(600)
    msg.pty.open()
    f.tick(4999)
    assert.ok(!msg.disposed)
    if(mode==='switch')w.activeTerminal={}
    if(mode==='gone')w.terminals.shift()
    if(mode==='manual')msg.pty.close()
    if(mode==='disabled')f.configure({'easterEggs.enabled':false})
    f.tick(1)
    assert.equal(!!msg.disposed,mode!=='manual')
    f.tick(6000)
    assert.equal(restores,mode==='return'||mode==='disabled'?1:0)
  })
}

test('message repeats every third valid invocation and replaces a pending timer',t=>{
  const f=fixture(t), w=f.api.window
  const original={state:{shell:'pwsh'},show(){w.activeTerminal=original}}
  w.activeTerminal=original
  w.terminals.push(original)
  const invoke=(value='impress me')=>f.handlers.EndTerminalShellExecution({
    terminal:original,exitCode:0,execution:{commandLine:{value,isTrusted:true}}})
  for(let i=1;i<=9;i++){
    invoke('impress me extra')
    invoke()
    assert.equal(w.terminals.length,1+Math.floor(i/3))
    if(i%3)continue
    const msg=w.activeTerminal=w.terminals.at(-1)
    msg.pty.open()
    if(i===3){f.tick(1000);continue}
    assert.ok(w.terminals.at(-2).disposed)
    f.tick(4999)
    assert.ok(!msg.disposed)
    f.tick(1)
    assert.ok(msg.disposed)
    assert.equal(w.activeTerminal,original)
  }
})

test('Enter tolerates only an unchanged, unclassified caret before the dirty notification',t=>{
  const f=fixture(t), ed=f.editor, doc=ed.document
  f.tick(1600)
  const start={line:23,character:1}, target={line:24,character:0}
  doc.lineAt=line=>({text:line===23?'}':'',firstNonWhitespaceCharacterIndex:0})
  const select=(active,options={})=>{
    ed.selection.active=active
    f.handlers.ChangeTextEditorSelection({textEditor:ed,selections:[ed.selection],...options})
  }
  const caret={isEmpty:true,active:start}
  doc.version=1070
  for(const [name,intermediate,elapsed,expected] of [
    ['original caret',()=>select({...start}),5,1],
    ['direct move',()=>{},5,1],
    ['deadline',()=>select(start),250,1],
    ['expired',()=>select(start),251,0],
    ['keyboard',()=>select(start,{kind:1}),5,0],
    ['mouse',()=>select(start,{kind:2}),5,0],
    ['command',()=>select(start,{kind:3}),5,0],
    ['different column',()=>select({line:23,character:0}),5,0],
    ['different line',()=>select({line:22,character:1}),5,0],
    ['range',()=>select(start,{selections:[{...caret,isEmpty:false}]}),5,0],
    ['multiple',()=>select(start,{selections:[caret,caret]}),5,0],
    ['other editor',()=>select(start,{textEditor:{...ed}}),5,0],
    ['clean target',()=>select(target),5,0]
  ]){
    doc.version++
    doc.isDirty=false
    ed.selection.active=start
    f.handlers.ChangeTextDocument({document:doc,contentChanges:[
      {text:'\r\n',rangeLength:0,range:{start,end:start}}]})
    f.tick(2)
    intermediate()
    assert.equal(f.labels().length,0,name)
    f.tick(1)
    doc.isDirty=true
    f.handlers.ChangeTextDocument({document:doc,contentChanges:[]})
    f.tick(elapsed-3)
    select(target)
    select(target)
    assert.equal(f.labels().length,expected,name)
    f.tick(2000)
  }
})

test('C++ Enter survives dirty-state events and repeated automatic indent cleanup',t=>{
  const f=fixture(t)
  f.tick(1600)
  const ed=f.editor, doc=ed.document
  const rows=['\t\twork();','\t\t']
  doc.lineAt=line=>({text:rows[line],range:{end:at(line,rows[line].length)},firstNonWhitespaceCharacterIndex:rows[line].trim()?2:rows[line].length})
  doc.version=10
  doc.isDirty=false
  const at=(line,character)=>({line,character})
  const change=(start,end,text)=>({range:{start,end},rangeLength:end.character-start.character,text})
  const send=(...contentChanges)=>f.handlers.ChangeTextDocument({document:doc,contentChanges})
  const select=active=>{
    ed.selection.active=active
    f.handlers.ChangeTextEditorSelection({textEditor:ed,selections:[ed.selection]})
  }
  const start=ed.selection.active=at(0,9)
  send(change(start,start,'\r\n\t\t'))
  doc.isDirty=true
  send()
  const inner=at(1,2)
  select(inner)
  assert.equal(f.labels().length,1)
  doc.version++
  rows[1]=''
  rows.push('\t\t')
  send(change(inner,inner,'\r\n\t\t'),change(at(1,0),inner,''))
  select(at(2,2))
  assert.equal(f.labels().length,2)
  assert.ok(f.labels().every(label=>label.contentText.includes('YATTA!')))
  assert.equal(f.labels()[0].margin,'0 0 0 calc(8ch + 0.45em)')
  assert.equal(f.labels()[1].margin,'0 0 0 0.45em')
  f.tick(100)
  assert.equal(f.labels()[0].margin,'0 0 0 calc(8ch + 0.53em)')
  // Another burst starts above the trail and trims the previous last line.
  select(start)
  doc.version++
  rows[2]=''
  rows.splice(1,0,'\t\t')
  send(change(at(2,0),at(2,2),''),change(start,start,'\r\n\t\t'))
  assert.deepEqual([...f.types.values()].flat().map(x=>x.range.start),[at(2,0),at(3,0)])
  assert.ok(f.labels().every(x=>x.margin==='0 0 0 calc(8ch + 0.53em)'))
  select(inner)
  assert.equal(f.labels().length,3)
  doc.version++
  rows[1]=''
  rows.splice(2,0,'\t\t')
  send(change(inner,inner,'\r\n\t\t'),change(at(1,0),inner,''))
  select(at(2,2))
  assert.equal(f.labels().length,4)
})

test('a moved caret can trim only the complete previous auto-indent in the next version',t=>{
  const f=fixture(t)
  const ed=f.editor, doc=ed.document
  const at=(line,character)=>({line,character})
  const insert=(start,text)=>({range:{start,end:start},rangeLength:0,text})
  const select=(active,kind)=>{
    ed.selection.active=active
    f.handlers.ChangeTextEditorSelection({textEditor:ed,selections:[ed.selection],kind})
  }
  doc.version=1
  doc.isDirty=true
  for(const [line,length,delta,remaining,text,expected] of [
    [2,8,1,'','\n',1], [2,8,1,'','\n        ',1],
    [2,7,1,'','\n        ',0], [1,8,1,'','\n        ',0],
    [2,8,2,'','\n        ',0], [2,8,1,'x','\n        ',0],
    [2,8,1,'','\n pasted',0]
  ]){
    const rows=['top();','return;','        ']
    doc.lineAt=line=>({text:rows[line],firstNonWhitespaceCharacterIndex:0,range:{end:at(line,rows[line].length)}})
    const send=(...contentChanges)=>f.handlers.ChangeTextDocument({document:doc,contentChanges})
    const start=ed.selection.active=at(1,7)
    doc.version++
    send(insert(start,'\n        '))
    select(at(2,8))
    assert.equal(f.labels().length,1)
    f.tick(2000)
    select(at(0,6),2)
    send()
    doc.version+=delta
    rows.splice(1,2,text.slice(1),'return;',remaining)
    send({range:{start:at(line,0),end:at(line,length)},rangeLength:length,text:''},insert(ed.selection.active,text))
    select(at(1,text.length-1))
    assert.equal(f.labels().length,expected)
    f.tick(2000)
  }
})

for(const [indent,columns] of [['      ',6],[' \t\t ',7]]){
  test('repeated Enter preserves '+columns+' visual columns until typing on a trimmed line',t=>{
    const f=fixture(t)
    f.configure({reducedMotion:true})
    const ed=f.editor, doc=ed.document
    ed.options.tabSize=3
    const rows=['{']
    const at=(line,character)=>({line,character})
    doc.lineAt=line=>({text:rows[line],range:{end:at(line,rows[line].length)},firstNonWhitespaceCharacterIndex:0})
    doc.version=1
    ed.selection.active=at(0,1)
    for(let i=0;i<4;i++){
      const start=ed.selection.active
      const contentChanges=[{range:{start,end:start},rangeLength:0,text:'\n'+indent}]
      if(i){
        rows[i]=''
        contentChanges.push({range:{start:at(i,0),end:start},rangeLength:indent.length,text:''})
      }
      rows.push(indent)
      doc.version++
      f.handlers.ChangeTextDocument({document:doc,contentChanges})
      ed.selection.active=at(i+1,indent.length)
      f.handlers.ChangeTextEditorSelection({textEditor:ed,selections:[ed.selection]})
      f.tick(100)
    }
    const shifted='0 0 0 calc('+columns+'ch + 0.60em)'
    assert.deepEqual(f.labels().map(x=>x.margin),[shifted,shifted,shifted,'0 0 0 0.60em'])
    const start=at(1,0)
    rows[1]='x'
    f.handlers.ChangeTextDocument({document:doc,contentChanges:[{range:{start,end:start},rangeLength:0,text:'x'}]})
    assert.equal([...f.types.values()][0][0].range.start.character,1)
    assert.equal(f.labels()[0].margin,'0 0 0 0.60em')
    f.tick(1400)
    assert.equal(f.labels().length,3)
  })
}

test('C++ brace expansion puts a single badge on the inner line, not the closing brace',t=>{
  const f=fixture(t)
  f.tick(1600)
  const ed=f.editor, doc=ed.document
  doc.lineAt=line=>({text:['    if(x) {','        ','    }'][line],firstNonWhitespaceCharacterIndex:4})
  const start=ed.selection.active={line:0,character:11}
  f.handlers.ChangeTextDocument({document:doc,contentChanges:[
    {text:'\n        \n    ',rangeLength:0,range:{start,end:start}}]})
  ed.selection.active={line:1,character:8}
  f.handlers.ChangeTextEditorSelection({textEditor:ed,selections:[ed.selection]})
  assert.equal(f.labels().length,1)
  assert.equal([...f.types.values()][0][0].range.start.line,1)
})

test('paste, formatter edits, stale selection and programmatic edits do not trigger Enter',t=>{
  const f=fixture(t)
  f.tick(1600)
  const ed=f.editor, doc=ed.document
  const start=ed.selection.active={line:1,character:2}
  doc.lineAt=()=>({text:'  code',firstNonWhitespaceCharacterIndex:2})
  const insert={range:{start,end:start},rangeLength:0,text:'\n  '}
  const trim={range:{start:{line:1,character:0},end:start},rangeLength:2,text:''}
  for(const [changes,dirty,delay] of [
    [[{...insert,text:'\n  pasted'}]],[[{...insert,text:'\n  \n'}]],
    [[{...insert,rangeLength:2}]],[[insert,trim]],[[insert,insert]],
    [[insert],false],[[insert],true,251]
  ]){
    doc.isDirty=dirty??true
    f.handlers.ChangeTextDocument({document:doc,contentChanges:changes})
    if(delay)f.tick(delay)
    f.handlers.ChangeTextEditorSelection({textEditor:ed,selections:[{isEmpty:true,active:{line:2,character:2}}]})
    assert.equal(f.types.size,0)
  }
})

