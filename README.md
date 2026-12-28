# CodeChan

[GitHub](https://github.com/KawaiiSource/CodeChan) · [Report an issue](https://github.com/KawaiiSource/CodeChan/issues) · [Marketplace](https://marketplace.visualstudio.com/items?itemName=kawaiisource.codechan-effects)

**Language:** **English** · [Türkçe](https://github.com/KawaiiSource/CodeChan/blob/HEAD/README.tr.md)

Code feels better when it cheers back. Press Enter for a quick **`YATTA!`**, land a clean build for **`BUILD SUCCESS!`** with confetti, or hit a snag for a playful **`NANI?!`** — lightweight, offline feedback inside desktop VS Code.

## ✨ What It Does

| Moment | Default Feedback |
|---|---|
| 👋 Startup | Welcome chime + `WELCOME!` |
| ⏎ Enter | Overlapping sound + colorful `YATTA!` badge per line |
| 🛠️ Build start | Subtle cue + `BUILDING…` |
| 🎉 Build pass | Celebration chime + `BUILD SUCCESS!` with confetti |
| 💥 Build fail | Playful cue + `NANI?! / BUILD FAILED` with pink bursts |

*Optional `build.cancelled` is off by default (available in preview). Optional terminal surprises work in trusted local PowerShell, Fish, Bash, and Zsh sessions without editing your shell profile.*

## 🚀 Quick Start

1. Search Extensions for `CodeChan Effects` (`kawaiisource.codechan-effects`) or install the VSIX. In desktop **VS Code 1.99+**, open **Extensions** → `...` → **Install from VSIX…** and select `codechan-effects-1.1.2.vsix`.
2. Open an editable file and run **CodeChan: Preview Effect** → `build.succeeded`.
3. Built-in commands: **CodeChan: Toggle Mute** and **CodeChan: Open Settings**.

## 🎨 Customize & Privacy

- Edit badge text, colors, durations, confetti, or your own local PCM16 `.wav` files in User Settings — changes apply live.
- Toggle audio and visuals separately, or enable `codechan.reducedMotion` for static badges.
- **Offline & private:** no accounts, telemetry, or network calls. All settings use `application` scope so untrusted workspaces cannot pick audio paths or toggle surprises. Uses standard editor decorations without editing code or overriding Enter.

## 📚 Guides & Scope

- **Verified on:** Linux desktop (`1.1.0` on `CachyOS / Arch Linux`, `VS Code 1.99.0` minimum and `1.107.0`, `Fish 4.9.3`, `Bash 5.3.20`, `Zsh 5.9.2`: VSIX install, activation, Enter/build effects, POSIX terminal integrations, and manual Fish/visual/audio check) and Windows (`1.1.2` build and automated tests, including module tests in PowerShell 7.7.0 and Windows PowerShell 5.1). macOS, VS Code Web, and remote workspaces are unverified.
- **Guides:** [Settings & JSON](https://github.com/KawaiiSource/CodeChan/blob/HEAD/docs/SETTINGS.md) · [Technical](https://github.com/KawaiiSource/CodeChan/blob/HEAD/docs/TECHNICAL.md) · [Audio & Troubleshooting](https://github.com/KawaiiSource/CodeChan/blob/HEAD/docs/TROUBLESHOOTING.md) · [Build from Source](https://github.com/KawaiiSource/CodeChan/blob/HEAD/docs/DEVELOPMENT.md)
- Offline guides are in the installed extension’s `kawaiisource.codechan-effects-1.1.2/docs/` folder.

---

[MIT License](https://github.com/KawaiiSource/CodeChan/blob/HEAD/LICENSE) · [Asset License](https://github.com/KawaiiSource/CodeChan/blob/HEAD/ASSET_LICENSE.md) · [Third-Party Notices](https://github.com/KawaiiSource/CodeChan/blob/HEAD/THIRD_PARTY_NOTICES.md) · [Changelog](https://github.com/KawaiiSource/CodeChan/blob/HEAD/CHANGELOG.md)
