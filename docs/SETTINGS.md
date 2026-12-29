# Settings Reference

**Language:** **English** · [Türkçe](tr/SETTINGS.md) · [Back to README](../README.md)

All CodeChan settings use VS Code `application` scope (User Settings). Workspace `.vscode/settings.json` files cannot override personal audio file paths or Easter egg switches. Changes apply immediately without reloading VS Code.

---

## Example User Settings (`settings.json`)

```json
{
  "codechan.enabled": true,
  "codechan.audio.enabled": true,
  "codechan.volume": 0.5,
  "codechan.audio.enter.enabled": true,
  "codechan.audio.enter.volume": 0.8,
  "codechan.visual.enabled": true,
  "codechan.reducedMotion": false,
  "codechan.confetti.enabled": true,
  "codechan.confetti.count": 12,
  "codechan.easterEggs.enabled": true,
  "codechan.build.names": [],
  "codechan.events": {
    "editor.enter": {
      "enabled": true,
      "cooldownMs": 0,
      "audio": { "enabled": true, "file": "", "volume": 0.8 },
      "visual": {
        "enabled": true,
        "text": "YATTA!",
        "colors": ["#63D9C6", "#C8A7FF"],
        "durationMs": 1800
      }
    },
    "build.failed": {
      "visual": { "text": "TRY AGAIN!" }
    }
  }
}
```

- **Custom local sound:** Set `audio.file` to an absolute local PCM16 `.wav` path (for example `C:/Sounds/pop.wav` or `/home/me/Sounds/pop.wav`). Keep personal sound files outside the extension directory so updates never overwrite them.
- **Throttle rapid Enter audio:** Increase `codechan.events["editor.enter"].cooldownMs` (for example to `400`). Visual badges still show on every detected Enter.
- **Calm / static visuals:** Enable `codechan.reducedMotion` to display static badges without movement or confetti bursts.

---

## Global Settings

| Key | Type | Default | Range / Rules | Description |
|---|---|---|---|---|
| `codechan.enabled` | boolean | `true` | — | Master switch for all CodeChan audio, visuals, and Easter eggs. |
| `codechan.audio.enabled` | boolean | `true` | — | Master switch for sound playback. Turning this off mutes all sounds without changing per-sound settings; visuals keep working. |
| `codechan.volume` | number | `0.5` | `0` – `1` | Master playback gain. Multiplied by each sound's volume. |
| `codechan.visual.enabled` | boolean | `true` | — | Global switch for visual effects (also required for Easter eggs). |
| `codechan.reducedMotion` | boolean | `false` | — | Uses static badges without drift, fade motion, confetti bursts, or animated waves. |
| `codechan.confetti.enabled` | boolean | `true` | — | Enables confetti glyphs around `build.succeeded` badges. |
| `codechan.confetti.count` | integer | `12` | `1` – `32` | Maximum number of confetti glyphs rendered on build success. |
| `codechan.easterEggs.enabled` | boolean | `true` | — | Enables session-only terminal surprise discovery in new local PowerShell, Fish, Bash, and Zsh terminals in trusted windows (`PSModulePath` for PowerShell, appended session `PATH` for POSIX shells). Shell profiles are never edited. |
| `codechan.build.names` | string[] | `[]` | Max 64 items, 1–128 chars each | Exact task names allowed within the `build` group. Empty allows all eligible foreground build tasks. |

---

## Per-Sound Audio Controls (Settings UI)

Each sound effect can be enabled/disabled and scaled independently right below `codechan.volume` in VS Code Settings UI (`0` – `1`, multiplied by `codechan.volume`). Turning a sound off or setting its volume to `0` mutes only that sound while keeping its visual badge active.

| Event ID | Enable Key (default `true`) | Volume Key (`0` – `1`, default `1`) |
|---|---|---|
| `startup` | `codechan.audio.startup.enabled` | `codechan.audio.startup.volume` |
| `editor.enter` | `codechan.audio.enter.enabled` | `codechan.audio.enter.volume` |
| `build.started` | `codechan.audio.buildStarted.enabled` | `codechan.audio.buildStarted.volume` |
| `build.succeeded` | `codechan.audio.buildSucceeded.enabled` | `codechan.audio.buildSucceeded.volume` |
| `build.failed` | `codechan.audio.buildFailed.enabled` | `codechan.audio.buildFailed.volume` |
| `build.cancelled` | `codechan.audio.buildCancelled.enabled` | `codechan.audio.buildCancelled.volume` |

- **Precedence with `codechan.events`:** When a `codechan.audio.<sound>.enabled` or `.volume` setting is explicitly set in User Settings, it takes precedence over `codechan.events.<id>.audio.enabled` / `.volume`. Existing `codechan.events.<id>.audio.*` JSON configurations continue to work unchanged when the corresponding Settings UI key is left unset.

---

## Per-Event Settings (`codechan.events`)

Each key inside `codechan.events` supports the same schema:

| Field | Type | Bounds / Validation | Notes |
|---|---|---|---|
| `enabled` | boolean | `true` / `false` | Enables or disables this event. |
| `cooldownMs` | integer | `0` – `60000` | Minimum interval in ms. For `editor.enter`, cooldown applies to **audio only**; every detected Enter still shows a badge. |
| `audio.enabled` | boolean | `true` / `false` | Enables sound for this event. |
| `audio.file` | string | Max 1024 chars, no control chars | Absolute local PCM16 `.wav` path. Empty string `""` uses the bundled sound. |
| `audio.volume` | number | `0` – `1` | Event gain multiplier (effective gain = `codechan.volume * event.audio.volume`). |
| `visual.enabled` | boolean | `true` / `false` | Enables visual feedback for this event. |
| `visual.text` | string | 1–64 chars, no control chars | Badge label text. Empty or invalid values fall back to the event default. |
| `visual.colors` | string[] | 1–8 hex colors (`#RRGGBB`) | Palette used for the badge and accents. Invalid entries are ignored; empty list falls back to default. |
| `visual.durationMs` | integer | `100` – `5000` | Visual lifetime in milliseconds. |

---

## Default Values per Event

| Event ID | `enabled` | `cooldownMs` | `visual.text` | `visual.colors` | `visual.durationMs` |
|---|---:|---:|---|---|---:|
| `startup` | `true` | `10000` | `WELCOME!` | `#63D9C6`, `#FFD79A` | `1500` |
| `editor.enter` | `true` | `0` | `YATTA!` | `#63D9C6`, `#C8A7FF`, `#FFD79A` | `1800` |
| `build.started` | `true` | `300` | `BUILDING…` | `#89BEFF` | `1000` |
| `build.succeeded` | `true` | `300` | `BUILD SUCCESS!` | `#63D9C6`, `#C8A7FF`, `#FFD79A`, `#FF96CA` | `2000` |
| `build.failed` | `true` | `300` | `NANI?! / BUILD FAILED` | `#FF6088`, `#FF9EB2` | `2000` |
| `build.cancelled` | `false` | `300` | `BUILD CANCELLED` | `#AAC1DA` | `1000` |

All events default to `audio.enabled: true`, `audio.file: ""`, `audio.volume: 1`, and `visual.enabled: true`.

---

## Validation & Safety Behavior

- Out-of-range numbers are clamped to their valid min/max bounds (`NaN` and `Infinity` fall back to defaults).
- Strings containing control characters or exceeding length limits fall back to defaults.
- Invalid configuration values never crash the extension.
- Changing any `codechan.*` setting immediately stops active audio, clears active decorations, refreshes the warm Enter audio player, and updates the Easter egg session gate.
