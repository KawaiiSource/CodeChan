# Technical Overview

**Language:** **English** · [Türkçe](tr/TECHNICAL.md) · [Back to README](../README.md)

This guide explains how CodeChan detects events, renders visuals, mixes audio, and isolates optional terminal surprises without interfering with normal editing or shell workflows.

---

## Startup Detection

- CodeChan activates on `onStartupFinished` (a user command such as **CodeChan: Preview Effect** can also activate it if called first).
- The timestamp of the last startup greeting is stored in VS Code `globalState` (profile scope). Quick window reloads or windows opened within `startup.cooldownMs` (default `10000` ms) are suppressed.
- Concurrent window launches or delayed extension host restarts can still trigger a greeting.

---

## Enter Detection & Badge Lifecycle

### How Enter Is Detected

- CodeChan does **not** register any keybinding override for Enter. Native auto-indent, snippets, IntelliSense acceptance, formatting, and undo history stay intact.
- In editable `file` and `untitled` editors, CodeChan checks for a newline with spaces or tabs at one empty caret (up to 512 characters). It also recognizes Enter between braces and cleanup of the previous Enter’s automatic indentation. An empty dirty-state notification does not cancel the pending caret check.
- That candidate must match the expected caret move in `onDidChangeTextEditorSelection` on the same document version within **250 ms**, with a single empty selection and either `Keyboard` selection kind or `undefined` kind.
- If the selection kind is missing, a file must be dirty when the caret moves. Shorter indentation is rejected except when returning to an indented control statement after an unbraced body.
- **Known approximations:** An extension producing the exact same single-newline edit, or pasting a single newline matching those rules, can still trigger the effect. Multi-cursor edits, selection replacements, Undo/Redo, and complex auto-formatting are excluded. CodeChan never modifies your document text.

### Enter Badge Behavior

- Every detected Enter spawns one independent badge on its own line; there is no hard cap on simultaneous Enter badges.
- With the default `1800` ms duration, each badge stays fully opaque for the first `1500` ms and fades out smoothly over the final `300` ms (for shorter custom durations, fade duration is `min(300, durationMs)`).
- Each consecutive badge starts at the next color in `editor.enter.visual.colors`.
- If VS Code trims automatic indentation on a blank line, its badge keeps the original visual indent using the editor’s tab size. You can return to an earlier line and press Enter again while the first badges are still visible.
- If you keep typing on a line that already carries an active badge, the badge shifts to the end of the edited line and finishes its original lifetime and fade without restarting.
- When `codechan.reducedMotion` is enabled, badges remain static at full opacity until their duration expires.
- Enter badges continue to appear even while a build result badge is visible.
- On very long lines, the end-of-line decoration may sit outside the horizontal viewport. When no eligible editable editor is visible, CodeChan displays a temporary status bar fallback instead of opening or focusing an editor.

---

## Build Task Tracking

- CodeChan listens to `vscode.tasks.onDidStartTaskProcess` and `vscode.tasks.onDidEndTaskProcess`.
- Only **foreground** tasks (`!task.isBackground`) whose `task.group?.id === 'build'` are tracked.
- If `codechan.build.names` is non-empty, only tasks whose exact `task.name` appears in the list are tracked.
- Exit code `0` emits `build.succeeded`; any non-zero integer emits `build.failed`; `undefined` or non-integer exit codes are ignored silently.
- Each task execution emits at most one start and one terminal outcome; completed executions are never reopened.
- Concurrent foreground build tasks are tracked independently, though outcomes arriving within an event's `cooldownMs` (default `300` ms) may be skipped by cooldown.
- **Limitations:** VS Code does not provide a reliable cancellation signal for tasks, so `build.cancelled` is disabled by default (usable via Preview Effect) and a cancelled task exiting with a non-zero code may report as `build.failed`. Raw terminal shell commands, background/watch tasks, and external compilers outside VS Code Tasks are not monitored.

---

## Audio Engine, Mixing & Priorities

### Priority Table

| Event | Priority |
|---|---:|
| `build.failed` | 100 |
| `build.succeeded` | 90 |
| `build.cancelled` | 80 |
| `build.started` | 70 |
| `startup` | 50 |
| `editor.enter` | 10 |

- Higher-priority events preempt lower-priority audio; lower- or equal-priority non-Enter events do not interrupt a higher-priority sound.
- Enter audio can interrupt the `startup` greeting, but **never** interrupts build audio. Any build sound stops active Enter audio immediately.
- Audio and visual channels are decoupled: muting or audio errors never block visuals, and visual exceptions never block audio.

### Overlapping Enter Audio

- By default, `editor.enter.cooldownMs` is `0`, so every detected Enter fires both its badge and an independent overlapping sound voice while earlier voices finish playing.
- Up to **128** simultaneous Enter voices can mix at once; once the cap is reached, additional hits are skipped until active voices finish.
- CodeChan warms a single Enter audio player on demand:
  - **Windows:** Windows PowerShell hosts an in-session WinMM output (`winmm.dll`) that plays PCM16 audio mixed in Node with a soft-knee peak limiter (linear below 26000, smooth tanh compression above).
  - **Linux:** Pipes raw mixed PCM16 (`s16le`) to `/usr/bin/paplay` (`--latency-msec=25`).
  - **macOS:** Pipes scaled WAV bytes to `/usr/bin/osascript` (JavaScript for Automation) using separate `NSSound` instances.
- The warm player automatically shuts down after **30 seconds** of idle time, on **Toggle Mute**, on configuration change, or on extension deactivation.
- To throttle rapid Enter sounds, raise `codechan.events["editor.enter"].cooldownMs` (for example to `400`).

---

## Optional Terminal Surprises (Easter Eggs)

- Enabled by default (`codechan.easterEggs.enabled: true`) in trusted, local (non-remote) desktop windows when both `codechan.enabled` and `codechan.visual.enabled` are `true`.
- Supported shells: **PowerShell** (`pwsh`), **Fish** (`fish`), **Bash** (`bash`), and **Zsh** (`zsh`). PowerShell does not need to be installed to use Fish, Bash, or Zsh on Linux or macOS.
- After activation, CodeChan creates a temporary session gate directory and configures the extension's non-persistent `environmentVariableCollection` for **future** local terminals only:
  - **PowerShell:** Appends the bundled `modules` directory to `PSModulePath`.
  - **Fish, Bash, and Zsh (Linux/macOS):** Creates owner-only (`0700`) session shims inside the temporary gate directory, appends that directory to the **end** of `PATH`, and coordinates with the active VS Code window over an owner-only (`0600`) local Unix domain socket authenticated by a per-session token (`0600`) and verified against live VS Code terminal process IDs, using VS Code's own Node runtime with zero external dependencies.
- Permanent shell profile files (`$PROFILE`, `~/.bashrc`, `~/.zshrc`, `~/.config/fish/config.fish`, etc.) are **never** edited, no hidden shell hooks are injected, and because the session directory is appended at the end of `PATH` (and PowerShell checks already-imported commands), existing user aliases, functions, builtins, and binaries with the same name always take precedence.
- Non-matching invocations or non-interactive pipes do not run surprise behavior and return a standard failure status without altering normal commands.
- Child processes spawned from those newly opened terminals may inherit the session environment variables.
- Editor-side visual surprises require a visible editable file, `codechan.visual.enabled: true`, and `codechan.reducedMotion: false` (plus VS Code Terminal Shell Integration in PowerShell sessions).
- Turning off `codechan.easterEggs.enabled` (or `codechan.visual.enabled` / `codechan.enabled`) immediately removes the session gate, token, socket, and temporary POSIX shims and stops all effects. Close existing terminals and open a new one to drop inherited environment variables and any PowerShell functions already loaded in memory.
