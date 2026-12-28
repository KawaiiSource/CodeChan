# Audio & Troubleshooting

**Language:** **English** · [Türkçe](tr/TROUBLESHOOTING.md) · [Back to README](../README.md)

---

## Custom Local Sound Files (`audio.file`)

Set `audio.file` for any event in User Settings JSON to an absolute path on your machine:

- **Windows example:** `C:/Sounds/pop.wav`
- **Linux / macOS example:** `/home/me/Sounds/pop.wav`

### Supported WAV Requirements

- **Format:** Uncompressed PCM16 (`RIFF` / `WAVE`, audio format `1`, 16-bit)
- **Channels:** Mono (1 channel) or Stereo (2 channels)
- **Sample Rate:** `8000` Hz – `96000` Hz
- **Duration:** Up to `5` seconds
- **File Size:** `44` bytes – `2,000,000` bytes (2 MB)

### Security & Fallback Rules

- Leave `audio.file` empty (`""`) to use the bundled synthesized sound.
- Remote URLs (`http://`, `https://`, `file://`), relative paths, UNC network paths (`//server/...`, `\\server\...`), NTFS Alternate Data Streams (`C:/a:x.wav`), control characters, symlinks, and non-`.wav` formats are rejected.
- If a custom file is missing, unreadable, or unsupported, CodeChan logs at most one warning per session in the Extension Host output and falls back to the bundled default WAV.
- Keep custom `.wav` files outside the extension's installation directory so updates do not overwrite them.

---

## Platform Audio Backends & Verification Status

| Desktop OS | Required System Player | Verification Status |
|---|---|---|
| **Windows** | Windows PowerShell (`powershell.exe`), `Add-Type`, WinMM (`winmm.dll`), and `System.Media.SoundPlayer` | **Verified in pre-release** on Windows with VS Code 1.151.1 (`1.1.0` physical audio output was not retested). Cold player start or audio hardware wakeup may add brief initial latency. |
| **Linux** | `/usr/bin/paplay` with a compatible PulseAudio / PipeWire server | **Manually verified on CachyOS Linux** (Fish terminal surprises, visuals, and audio manually verified on `1.1.0`; automated tests verified on `VS Code 1.99.0` and `1.107.0`). |
| **macOS** | `/usr/bin/afplay` and `/usr/bin/osascript` (`AppKit` / `NSSound`) | **Not tested** (implemented, unverified on a live macOS host). |

> CodeChan never installs external audio binaries and never modifies OS global volume. On Windows, if enterprise policy restricts PowerShell `Add-Type`, overlapping Enter audio may be unavailable while visuals continue normally.

---

## Common Issues

### No Sound Plays

1. Check **CodeChan: Toggle Mute** (mute is per-window session).
2. Verify `codechan.enabled`, `codechan.audio.enabled`, and the event's `enabled` + `audio.enabled` are `true`.
3. Check that `codechan.volume` and the event's `audio.volume` are both greater than `0`.
4. Clear `audio.file` (`""`), wait a few seconds (player retry backoff is 10 s after a failure), and test with **CodeChan: Preview Effect**.
5. Check the **Extension Host** log panel (`Output` → `Extension Host`) — CodeChan emits at most one audio diagnostic warning per session.
6. If the OS audio player is missing or blocked, visuals still continue uninterrupted.

### First Enter Sound Has a Slight Delay (or Rapid Bursts Blend Together)

- The warm Enter audio player starts on demand and shuts down after 30 seconds of inactivity, mute, or settings changes. The very first Enter after cold start or audio-device sleep may have a brief startup delay.
- Very fast bursts of identical short cues can naturally blend together acoustically. Increase `codechan.events["editor.enter"].cooldownMs` if you prefer spaced audio cues.

### Enter Badges Do Not Appear on Some Edits

- CodeChan intentionally ignores multi-cursor edits, replacing selected text, Undo/Redo, read-only/non-file editors, and complex auto-formatting to preserve native editor semantics.
- On long lines, the end-of-line badge may appear past the right edge of your viewport.

### Build Effects Do Not Trigger

- Ensure the task is a **foreground** VS Code Task with `"group": "build"` (or `"group": { "kind": "build", ... }`) in `.vscode/tasks.json`.
- Background/watch tasks (`"isBackground": true`), raw terminal commands, and external IDE/compiler builds are not tracked.
- If `codechan.build.names` is non-empty, make sure the task's exact label is included in the array.

### Terminal Surprises Do Not Work

- Confirm you are in a **trusted**, **local** (non-remote) desktop VS Code window and that `codechan.enabled`, `codechan.visual.enabled`, and `codechan.easterEggs.enabled` are all `true`.
- Open a **new** PowerShell, Fish, Bash, or Zsh terminal *after* CodeChan has activated (terminals opened before activation do not inherit the session environment).
- Editor-side visual surprises and synchronized repeat behavior require a visible editable file and `codechan.reducedMotion: false` (plus VS Code **Terminal Shell Integration** in PowerShell sessions; POSIX shells coordinate over the local session socket).
- An existing user alias, shell function, builtin, or binary earlier in `PATH` (or PowerShell execution/module autoloading policies) takes precedence over CodeChan's session commands.
- On Linux/macOS, the system temporary directory must allow execution of owner-only session shims.
- After turning off `codechan.easterEggs.enabled`, POSIX session shims are removed immediately; close existing terminals and open a fresh one to drop old session environment variables or loaded PowerShell functions.

### Unsupported Environments

- VS Code Web, remote workspaces (`vscode.env.remoteName`), non-`file`/`untitled` schemes, and VS Code versions older than `1.99.0` are unsupported or unverified.

[Report an issue](https://github.com/KawaiiSource/CodeChan/issues)
