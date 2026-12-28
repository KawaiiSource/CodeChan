import * as vscode from 'vscode'
import {FeedbackEvent, priorities} from './events'
import type {Settings} from './settings'

// Each running effect owns its types and at most one pending timeout.
class Effect {
  private timer?: ReturnType<typeof setTimeout>
  private resources: vscode.Disposable[] = []
  private ended = false

  constructor(private done: () => void) {}

  keep<T extends vscode.Disposable>(resource: T): T {
    this.resources.push(resource)
    return resource
  }

  run(duration: number, frame: (progress: number) => void, interval = duration) {
    const start = Date.now()
    const tick = () => {
      const elapsed = Date.now() - start
      if (elapsed < 0 || elapsed >= duration) return this.dispose()
      try {
        frame(elapsed / duration)
        if (!this.ended) this.timer = setTimeout(tick, Math.max(0, Math.min(interval, duration - (Date.now() - start))))
      } catch { this.dispose() }
    }
    tick()
  }

  dispose() {
    if (this.ended) return
    this.ended = true
    clearTimeout(this.timer)
    for (const resource of this.resources) {
      try { resource.dispose() } catch { /* editor may already be closed */ }
    }
    this.done()
  }
}

type Editor = vscode.TextEditor
function eligible(editor?: Editor): editor is Editor {
  if (!editor || editor.document.isClosed || !editor.visibleRanges.length ||
    !vscode.window.visibleTextEditors.includes(editor)) return false
  const scheme = editor.document.uri.scheme
  return scheme === 'untitled' || (scheme === 'file' && vscode.workspace.fs.isWritableFileSystem(scheme) !== false)
}

function visibleLines(editor: Editor, limit: number) {
  const lines: number[] = []
  for (const {start,end} of editor.visibleRanges) {
    for (let i=start.line; i<=end.line && i<editor.document.lineCount; i++) {
      lines.push(i)
      if (lines.length >= limit) return lines
    }
  }
  return lines
}

// Rotate a fixed palette over cached grapheme ranges. VS Code uses UTF-16 offsets.
const waveSize = 40
function waveRanges(editor: Editor) {
  const groups = Array.from({length:waveSize}, (): vscode.Range[] => [])
  const graphemes = new Intl.Segmenter(undefined, {granularity:'grapheme'})
  let remaining = 12000
  for (const {start,end} of editor.visibleRanges) {
    for (let line=start.line; line<=end.line && line<editor.document.lineCount; line++) {
      const from = line === start.line ? start.character : 0
      const text = editor.document.lineAt(line).text
      const to = line === end.line ? end.character : text.length
      // Bound work on minified lines. Skip a partial cluster at either edge.
      const slice = text.slice(from,Math.min(to,from+remaining)+1)
      let phase = line*2 + from
      for (const {segment,index} of graphemes.segment(slice)) {
        const col = from + index
        if (col + segment.length > to) break
        if (--remaining < 0) return groups
        if (!/\s/u.test(segment) && !(from && !index && /[\uDC00-\uDFFF]/u.test(segment))) {
          groups[phase % waveSize].push(new vscode.Range(line,col,line,col+segment.length))
        }
        phase++
      }
    }
  }
  return groups
}

function tint(color: string, opacity: number) {
  return color + Math.round(255 * opacity).toString(16).padStart(2,'0')
}

function attachment(at: vscode.Position, text: string, color: string, alpha: number,
  offset: number, badge = false, indent = 0): vscode.DecorationOptions {
  const gap = offset.toFixed(2) + 'em'
  return {
    range: new vscode.Range(at,at),
    renderOptions: {after: {
      contentText: text, fontWeight: 'bold', color: tint(color,alpha),
      backgroundColor: badge ? tint('#19172C',alpha * .94) : undefined,
      margin: '0 0 0 ' + (indent ? `calc(${indent}ch + ${gap})` : gap)
    }}
  }
}

function indentColumns(editor: Editor, at: vscode.Position) {
  if (!at.character) return 0
  const text = editor.document.lineAt(at.line).text
  if (text.length !== at.character || /[^ \t]/.test(text)) return 0
  const size = editor.options.tabSize
  const tab = typeof size === 'number' && size > 0 ? size : 4
  let columns = 0
  for (const c of text) columns += c === '\t' ? tab - columns % tab : 1
  return columns
}

// One decoration type and one clock for the entire trail.
class EnterTrail {
  private readonly type = vscode.window.createTextEditorDecorationType({})
  private timer?: ReturnType<typeof setTimeout>
  private marks: {at: vscode.Position; born: number; phase: number; indent: number}[] = []
  private redraw?: () => void

  constructor(private editor: Editor, private done: () => void) {}

  add(config: Settings) {
    clearTimeout(this.timer)
    const at = this.editor.selection.active
    const {durationMs,colors,text} = config.event('editor.enter').visual
    const still = config.reducedMotion
    const fadeMs = Math.min(300, durationMs)
    this.marks = this.marks.filter(m => m.at.line !== at.line)
    const phase = this.marks.length ? this.marks[this.marks.length-1].phase + 1 : 0
    this.marks.push({at, born: Date.now(), phase, indent: indentColumns(this.editor,at)})
    const draw = () => {
      try {
        const now = Date.now()
        this.marks = this.marks.filter(m => now >= m.born && now - m.born < durationMs)
        if (!this.marks.length || !eligible(this.editor)) return this.dispose()
        this.editor.setDecorations(this.type, this.marks.map(m => {
          const age = now - m.born
          const t = age / durationMs
          const alpha = still ? 1 : Math.min(1, (durationMs - age) / fadeMs)
          const color = colors[(m.phase + (still ? 0 : Math.floor(t * colors.length))) % colors.length]
          return attachment(m.at, '\u00a0'+text+'\u00a0', color, alpha,
            still ? .6 : .45 + 1.4*t, true, m.at.character ? 0 : m.indent)
        }))
        const untilFirstExpiry = this.marks[0].born + durationMs - now
        this.timer = setTimeout(draw, still ? untilFirstExpiry : Math.min(50, untilFirstExpiry))
      } catch { this.dispose() }
    }
    this.redraw = draw
    draw()
  }

  edited(changes: readonly vscode.TextDocumentContentChangeEvent[]) {
    // Change ranges refer to the previous document. Apply from bottom to top.
    const edits = [...changes].sort((a,b) => b.rangeOffset - a.rangeOffset)
      .map(({range,text}) => ({
        first: range.start.line, last: range.end.line,
        added: text.match(/\r\n|\r|\n/g)?.length ?? 0
      }))
    const newline = edits.some(edit => edit.added)
    this.marks = this.marks.filter(mark => {
      let line = mark.at.line
      let touched = false
      for (const {first,last,added} of edits) {
        if (line < first) continue
        if (line > first && line <= last) return false
        if (line === first) touched = true
        else line += added - (last - first)
      }
      if (line >= this.editor.document.lineCount) return false
      if (touched || line !== mark.at.line) mark.at = this.editor.document.lineAt(line).range.end
      // VS Code can remove auto-indent on a different line than the new Enter.
      // Keep its width only on a blank line, without moving the range past EOL.
      if (touched && (!newline || mark.at.character)) mark.indent = 0
      return true
    })
    clearTimeout(this.timer)
    this.redraw?.()
  }

  dispose() {
    clearTimeout(this.timer)
    this.done()
    this.type.dispose()
  }
}

export class Visuals {
  private trail?: EnterTrail
  private pop?: Effect
  private priority = 0
  private wave?: Effect

  show({id,editor,preview}: FeedbackEvent, config: Settings) {
    if (id === 'editor.enter' && eligible(editor)) {
      if (preview || this.priority <= priorities.startup) this.pop?.dispose()
      this.trail ??= new EnterTrail(editor, () => { this.trail = undefined })
      this.trail.add(config)
      return
    }
    this.pop?.dispose()
    this.priority = priorities[id]
    if (preview) this.trail?.dispose()
    const effect = this.pop = new Effect(() => { this.pop = undefined })
    const {durationMs,text,colors} = config.event(id).visual
    const success = id === 'build.succeeded'
    const failure = id === 'build.failed'
    const still = config.reducedMotion
    try {
      if (!eligible(editor)) {
        effect.keep(vscode.window.setStatusBarMessage('CodeChan · ' + text))
        effect.run(durationMs, () => {})
        return
      }
      const type = effect.keep(vscode.window.createTextEditorDecorationType({}))
      const caret = editor.selection.active
      const lines = visibleLines(editor,128)
      const focus = lines.includes(caret.line) ? caret.line : lines[Math.floor(lines.length/2)]
      // Prefer short visible lines close to the caret for build results.
      const score = (n: number) => Math.abs(n-focus) + Math.max(0,editor.document.lineAt(n).text.length-36)
      const line = lines.reduce((a,b) => score(a)<=score(b) ? a : b)
      const anchor = editor.document.lineAt(line).range.end
      const nearby = lines.filter(n => n !== anchor.line && Math.abs(n-anchor.line)<=3)
      const count = still ? 0 : success && config.confetti ? config.count : failure ? 4 : 0
      const symbols = failure ? ['!', '✦','?','✧'] : ['◆','✦','•','▪']
      effect.run(durationMs, t => {
        if (!eligible(editor) || anchor.line >= editor.document.lineCount) return effect.dispose()
        const position = editor.document.lineAt(anchor.line).range.end
        const alpha = still ? 1 : Math.min(1,.7+t*2,4*(1-t))
        const spread = still ? 0 : Math.min(1,Math.max(0,(t-.15)/.6))
        const burst = count && (failure || t>=.15)
        const sides = burst && !nearby.length ? Math.min(count,6) : 0
        const accent = sides ? symbols.slice(0,Math.ceil(sides/2)).join('') : ''
        const gap = '\u00a0'.repeat(1 + Math.round(spread * 2))
        const pad = sides ? gap : '\u00a0'
        const label = accent + pad + text + pad + accent.slice(0,Math.floor(sides/2))
        const items = [attachment(position,label,colors[0],alpha,.6,true)]
        if (burst && nearby.length) {
          const rows = nearby.filter(n => Math.abs(n-anchor.line) <= 1+Math.round(2*spread))
          const targets = rows.length ? rows : nearby
          for (let i=0; i<Math.min(targets.length,count); i++) {
            if (targets[i] >= editor.document.lineCount) continue
            const end = editor.document.lineAt(targets[i]).range.end
            const pieces = []
            for (let j=i;j<count;j+=targets.length) pieces.push(symbols[(i+pieces.length)%4])
            items.push(attachment(end,pieces.join(gap),colors[(i+1)%colors.length],alpha,
              .7+(i%3)*1.4+spread*(2+i%4)))
          }
        }
        editor.setDecorations(type,items)
      },still ? durationMs : 65)
    } catch { effect.dispose() }
  }

  impress(editor: Editor | undefined, config: Settings) {
    if (this.wave || !config.enabled || !config.eggs || !config.visual || config.reducedMotion ||
      !eligible(editor)) return
    const effect = this.wave = new Effect(() => { this.wave = undefined })
    try {
      const types = Array.from({length:waveSize}, (_,i) => {
        const hue = i*360/waveSize
        return effect.keep(vscode.window.createTextEditorDecorationType({
          color:'hsl('+hue+', 95%, 69%)',
          light:{color:'hsl('+hue+', 85%, 34%)'}
        }))
      })
      let groups = waveRanges(editor)
      effect.keep(vscode.window.onDidChangeTextEditorVisibleRanges(e => {
        if (e.textEditor === editor) {
          try { groups = waveRanges(editor) } catch { effect.dispose() }
        }
      }))
      effect.run(8000, t => {
        if (!eligible(editor)) return effect.dispose()
        const shift = Math.floor(t*160)
        types.forEach((type,i) => editor.setDecorations(type,groups[(i+shift)%waveSize]))
      },50)
    } catch { effect.dispose() }
  }

  typing(changes: readonly vscode.TextDocumentContentChangeEvent[]) {
    this.wave?.dispose()
    this.trail?.edited(changes)
    if (this.priority === priorities['editor.enter']) this.pop?.dispose()
  }

  dispose() {
    this.wave?.dispose()
    this.trail?.dispose()
    this.pop?.dispose()
  }
}
