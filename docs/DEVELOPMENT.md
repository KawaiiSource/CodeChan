# Build from Source

**Language:** **English** · [Türkçe](tr/DEVELOPMENT.md) · [Back to README](../README.md)

CodeChan has **zero npm runtime dependencies** and builds directly using the TypeScript compiler and VS Code API declarations bundled with desktop VS Code, plus Node.js and Python standard libraries.

---

## Verified Toolchain

Tested on **CachyOS (Arch Linux)** for `1.1.0`:

- **VS Code:** `1.107.0` (`/opt/visual-studio-code/resources/app`, providing TypeScript `5.9.3` and `out/vscode-dts/vscode.d.ts`)
- **Node.js:** `22.24.0`
- **Python:** `3.14.8`
- **Shells:** `Fish 4.9.3`, `Bash 5.3.20`, `Zsh 5.9.2`

Verified on **Windows** (`1.1.2`):

- **VS Code:** `1.151.1` (providing TypeScript `6.0.3` and `out/vscode-dts/vscode.d.ts`)
- **Node.js:** `26.15.1`
- **Python:** `3.13.15`
- **PowerShell:** `7.7.0` + Windows PowerShell `5.1` (5.1 uses `RemoteSigned` only in the test process)

> Not every VS Code distribution bundles `extensions/node_modules/typescript` and `out/vscode-dts/vscode.d.ts`. If auto-detection does not find your installation, either set `VSCODE_APP` to a `resources/app` (or macOS `Contents/Resources/app`) directory containing both, or run `npm install` to install the build-time `devDependencies` (`typescript` and `@types/vscode`). Runtime dependencies remain zero and `node_modules/` is never packaged into the VSIX.

---

## Build, Test, and Package

No `npm install` is required when desktop VS Code bundles TypeScript and `vscode.d.ts` (otherwise run `npm install` once for `devDependencies`). From the [repository](https://github.com/KawaiiSource/CodeChan) root:

### PowerShell (Windows)

```powershell
$env:VSCODE_APP = 'C:/path/to/VS Code/resources/app'
node scripts/build.cjs
node --test test/*.test.cjs
python scripts/package.py
```

### Fish / Bash / Zsh (Linux & macOS)

```bash
export VSCODE_APP='/opt/visual-studio-code/resources/app' # optional if auto-detected
node scripts/build.cjs
node --test test/*.test.cjs
python3 scripts/package.py
```

What each step does:

- `node scripts/build.cjs` (or `npm run build`) — Compiles `src/*.ts` (including the POSIX terminal helper `src/shell-eggs.ts`) into `out/*.js` using strict TypeScript settings (`tsconfig.json`) and either desktop VS Code's `vscode.d.ts` or `@types/vscode`.
- `node --test test/*.test.cjs` (or `npm test`, which runs `pretest` build automatically) — Runs all automated unit, regression, audio mixer, visual lifecycle, PowerShell/POSIX shell integration, and documentation integrity tests.
- `python scripts/package.py` — Re-runs build and tests, generates `[Content_Types].xml` and `extension.vsixmanifest`, packages **only** the allowlisted files into `codechan-effects-1.1.2.vsix`, verifies ZIP integrity and byte-for-byte content equality, and prints the SHA256 digest.

---

## Regenerating Bundled Sound Effects

All six bundled `.wav` assets in `assets/` are deterministically synthesized (mono 24 kHz PCM16) by `scripts/sounds.cjs`:

```bash
node scripts/sounds.cjs
```

The automated test suite verifies that every bundled `.wav` file matches `scripts/sounds.cjs` output byte for byte.

---

## Project Layout

```text
CodeChan/
├── assets/                   # 6 original synthesized PCM16 WAV files
├── docs/                     # English & Turkish guides (docs/tr/)
├── modules/CodeChanEggs/     # Session-scoped PowerShell module
├── scripts/
│   ├── build.cjs             # Zero-dependency TypeScript compiler runner
│   ├── package.py            # Allowlist VSIX builder and integrity verifier
│   └── sounds.cjs            # Deterministic WAV synthesizer
├── src/                      # Extension TypeScript sources (including POSIX helper)
├── test/                     # Node test runner suites (*.test.cjs)
├── package.json              # Extension manifest and settings schema
├── tsconfig.json             # TypeScript compiler configuration
├── README.md                 # English overview (VS Code Details + GitHub)
├── README.tr.md              # Turkish overview
├── CHANGELOG.md              # Release history
├── LICENSE                   # MIT license
├── ASSET_LICENSE.md          # Bundled asset provenance and license
└── THIRD_PARTY_NOTICES.md    # Toolchain and API reference notices
```
