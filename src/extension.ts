import * as vscode from 'vscode'
import { BuildTracker, EventId, FeedbackEvent, enterTarget, priorities } from './events'
import { Defaults, settings } from './settings'
import { Controller } from './controller'
import { AudioEngine } from './audio'
import { Visuals } from './visuals'
import { Eggs } from './eggs'

export function activate(context: vscode.ExtensionContext) {
  const {window, workspace, commands, tasks} = vscode
  const defaults: Defaults = context.extension.packageJSON.contributes.configuration.properties['codechan.events'].default
  const read = () => {
    const config = workspace.getConfiguration('codechan')
    const explicit = typeof config.inspect === 'function'
      ? (key: string) => config.inspect(key)?.globalValue
      : undefined
    return settings(key => config.get(key), defaults, explicit)
  }
  let config = read()
  const visuals = new Visuals()
  const controller = new Controller(new AudioEngine(context.extensionPath), (event,cfg) => visuals.show(event,cfg))
  let last = window.activeTextEditor
  const eggsEnabled = () => config.enabled && config.eggs && config.visual
  const eggs = new Eggs(context, eggsEnabled, () => visuals.impress(window.activeTextEditor ?? last, config))
  const bus = new vscode.EventEmitter<FeedbackEvent>()
  const builds = new BuildTracker<vscode.TaskExecution>()
  const emit = (id?: EventId, preview = false) => {
    if (id && config.enabled) bus.fire({id, editor: window.activeTextEditor, preview})
  }
  let pending: {editor: vscode.TextEditor; source: vscode.Position; line: number; character: number; at: number; version: number} | undefined
  let autoIndent: typeof pending
  context.subscriptions.push(bus, visuals, eggs,
    workspace.onDidGrantWorkspaceTrust(() => eggs.refresh()),
    window.onDidStartTerminalShellExecution(event => eggs.start(event)),
    window.onDidEndTerminalShellExecution(event => eggs.end(event)),
    bus.event(event => controller.handle(event, config)),
    {dispose: () => controller.stop()},
    workspace.onDidChangeConfiguration(e => {
      if (e.affectsConfiguration('codechan')) {
        config = read()
        pending = undefined
        autoIndent = undefined
        controller.stop()
        controller.prepare(config)
        visuals.dispose()
        eggs.refresh()
      }
    }),
    commands.registerCommand('codechan.openSettings', () =>
      commands.executeCommand('workbench.action.openSettings', '@ext:' + context.extension.id)),
    commands.registerCommand('codechan.toggleMute', () => {
      const muted = controller.toggleMute()
      if (!muted) controller.prepare(config)
      window.setStatusBarMessage(muted ? 'CodeChan · Muted' : 'CodeChan · Unmuted', 1500)
      return muted
    }),
    commands.registerCommand('codechan.previewEffect', async () => {
      const id = await window.showQuickPick(Object.keys(priorities), {title: 'CodeChan · Preview Effect'})
      if (id) emit(id as EventId, true)
    }),
    tasks.onDidStartTaskProcess(({execution}) => emit(builds.start(execution, execution.task, config.names))),
    tasks.onDidEndTaskProcess(({execution, exitCode}) => emit(builds.end(execution, exitCode))),
    window.onDidChangeActiveTextEditor(editor => {
      pending = undefined
      autoIndent = undefined
      if (editor) last = editor
      if (editor) controller.prepare(config)
      visuals.dispose()
    }),
    window.onDidChangeVisibleTextEditors(editors => {
      if (last && !editors.includes(last)) last = undefined
      visuals.dispose()
    }),
    workspace.onDidChangeTextDocument(e => {
      // A clean file can become dirty between the edit and its selection event.
      if (!e.contentChanges.length && e.reason === undefined) return
      if ((window.activeTextEditor ?? last)?.document !== e.document) return
      const indent = autoIndent
      autoIndent = undefined
      pending = undefined
      const editor = window.activeTextEditor
      if (e.contentChanges.length) visuals.typing(e.contentChanges)
      if (!config.enabled || !editor || editor.document !== e.document || e.reason !== undefined
        || !['file', 'untitled'].includes(e.document.uri.scheme)
        || editor.selections.length !== 1 || !editor.selection.isEmpty) return
      controller.prepare(config)
      const source = editor.selection.active
      const target = enterTarget(e.document, e.contentChanges, source,
        indent?.editor === editor && indent.version + 1 === e.document.version ? indent : undefined)
      if (target) pending = {editor, source, ...target, at: Date.now(), version: e.document.version}
    }),
    window.onDidChangeTextEditorSelection(e => {
      const next = pending
      pending = undefined
      // Moving the caret alone leaves the last confirmed indentation intact.
      // The next document edit consumes it and checks the editor and version.
      if (!next || next.editor !== e.textEditor || next.editor !== window.activeTextEditor
        || next.version !== e.textEditor.document.version || Date.now() - next.at > 250
        || (e.kind !== undefined && e.kind !== vscode.TextEditorSelectionChangeKind.Keyboard) || e.selections.length !== 1) return
      const s = e.selections[0]
      if (!s.isEmpty) return
      // VS Code can report the original caret before the dirty notification
      // and the actual move. Keep the original deadline for that move.
      if (e.kind === undefined && s.active.line === next.source.line && s.active.character === next.source.character) {
        pending = next
        return
      }
      if (s.active.line !== next.line || s.active.character !== next.character) return
      // Desktop VS Code may omit kind. On a clean file, editor.edit can move
      // the selection before the dirty notification, unlike native typing.
      if (e.kind === undefined) {
        const doc = e.textEditor.document
        if (doc.uri.scheme === 'file' && doc.isDirty === false) return
        const previous = doc.lineAt(next.line - 1)
        if (next.character < previous.firstNonWhitespaceCharacterIndex) {
          // C++ can return to the controlling statement's indent after an
          // unbraced body. Don't accept arbitrary shorter pasted indentation.
          if (!next.character || next.line < 2 || !/;\s*$/.test(previous.text)) return
          const control = doc.lineAt(next.line - 2)
          if (control.firstNonWhitespaceCharacterIndex !== next.character ||
              !/^\s*(?:if\b|else\b|for\b|while\b)/.test(control.text)) return
        }
      }
      if (next.character && e.textEditor.document.lineAt(next.line).text.length === next.character)
        autoIndent = next
      emit('editor.enter')
    })
  )
  const now = Date.now()
  const greeting = context.globalState.get<number>('lastGreeting', 0)
  const startup = config.event('startup')
  if (config.enabled && startup.enabled && (now < greeting || now - greeting >= startup.cooldownMs)) {
    void context.globalState.update('lastGreeting', now).then(undefined, () => {})
    emit('startup')
  }
  controller.prepare(config)
}


