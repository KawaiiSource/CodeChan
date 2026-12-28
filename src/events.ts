import type {TextDocument, TextDocumentContentChangeEvent, TextEditor} from 'vscode'

export const priorities = {
  startup: 50, 'editor.enter': 10, 'build.started': 70,
  'build.succeeded': 90, 'build.failed': 100, 'build.cancelled': 80
} as const
export type EventId = keyof typeof priorities
export interface FeedbackEvent { id: EventId; editor?: TextEditor; preview?: boolean }

export class BuildTracker<T extends object> {
  private readonly running = new WeakSet<T>()
  private readonly seen = new WeakSet<T>()
  start(key: T, task: {isBackground: boolean; group?: {id: string}; name: string}, names: string[]): EventId | undefined {
    if (this.seen.has(key) || task.isBackground || task.group?.id !== 'build'
      || (names.length && !names.includes(task.name))) return
    this.seen.add(key)
    this.running.add(key)
    return 'build.started'
  }
  end(key: T, code?: number): EventId | undefined {
    if (!this.running.delete(key) || code === undefined || !Number.isInteger(code)) return
    return code === 0 ? 'build.succeeded' : 'build.failed'
  }
}

interface Point { line: number; character: number }
export function newlineTarget(text: string, start: Point, caret: Point): Point | undefined {
  if (text.length > 512 || start.line !== caret.line || start.character !== caret.character
    || !/^\r?\n[ \t]*$/.test(text)) return
  return {line: start.line + 1, character: text.length - text.indexOf('\n') - 1}
}

// Ranges refer to the old document. Only accept a deletion when the last
// confirmed Enter left that exact line filled with automatic indentation.
export function enterTarget(doc: TextDocument, changes: readonly TextDocumentContentChangeEvent[],
  caret: Point, autoIndent?: Point): Point | undefined {
  if (changes.length !== 1 && changes.length !== 2) return
  const insert = changes.find(c => c.rangeLength === 0)
  if (!insert || insert.text.length > 512) return
  const {start} = insert.range
  const target = newlineTarget(insert.text, start, caret)
  if (changes.length === 2) {
    const trim = changes.find(c => c !== insert)!
    if (!target || !autoIndent?.character) return
    const {line, character} = autoIndent
    if (line === caret.line && (!target.character || character !== caret.character)) return
    // A new Enter above the saved indentation shifts the trimmed row down one.
    const trimmedLine = line > caret.line ? line + 1 : line
    if (trim.text !== '' || trim.rangeLength !== character ||
        trim.range.start.line !== line || trim.range.start.character !== 0 ||
        trim.range.end.line !== line || trim.range.end.character !== character ||
        trimmedLine >= doc.lineCount || doc.lineAt(trimmedLine).text !== '') return
    return target
  }
  if (target) return target

  // Enter between {} inserts two line breaks but puts the caret on the inner line.
  const pair = /^(\r?\n)([ \t]+)\1([ \t]*)$/.exec(insert.text)
  if (!pair || start.line !== caret.line || start.character !== caret.character ||
      start.line + 2 >= doc.lineCount || pair[2].length <= pair[3].length) return
  const before = doc.lineAt(start.line).text
  if (!before.endsWith('{') || before.length !== start.character ||
      !doc.lineAt(start.line + 2).text.startsWith(pair[3] + '}')) return
  return {line: start.line + 1, character: pair[2].length}
}
