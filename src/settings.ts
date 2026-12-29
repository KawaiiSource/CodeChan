import type {EventId} from './events'
export interface EventSettings {
  enabled: boolean
  cooldownMs: number
  audio: {enabled: boolean; volume: number; file: string}
  visual: {enabled: boolean; text: string; colors: string[]; durationMs: number}
}
export type Defaults = Record<EventId, EventSettings>

const audioKeys: Record<EventId, string> = {
  startup: 'audio.startup',
  'editor.enter': 'audio.enter',
  'build.started': 'audio.buildStarted',
  'build.succeeded': 'audio.buildSucceeded',
  'build.failed': 'audio.buildFailed',
  'build.cancelled': 'audio.buildCancelled'
}

const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
const bool = (v: unknown, fallback: boolean) => typeof v === 'boolean' ? v : fallback
const number = (v: unknown, fallback: number, max: number, min = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
const label = (v: unknown, fallback: string, max: number) =>
  typeof v === 'string' && v.length <= max && !/[\x00-\x1f\x7f-\x9f]/.test(v) ? v : fallback

export function settings(
  get: (key: string) => unknown,
  defaults: Defaults,
  explicit?: (key: string) => unknown
) {
  const names = get('build.names')
  const events = object(get('events'))
  const override = explicit ?? get
  return {
    enabled: bool(get('enabled'), true),
    audio: bool(get('audio.enabled'), true),
    visual: bool(get('visual.enabled'), true),
    volume: number(get('volume'), .5, 1),
    reducedMotion: bool(get('reducedMotion'), false),
    eggs: bool(get('easterEggs.enabled'), true),
    confetti: bool(get('confetti.enabled'), true),
    count: Math.round(number(get('confetti.count'), 12, 32, 1)),
    names: Array.isArray(names) ? names.slice(0, 64).filter(n => label(n, '', 128)) as string[] : [],
    event(id: EventId): EventSettings {
      const d = defaults[id], e = object(events[id])
      const a = object(e.audio), v = object(e.visual)
      const key = audioKeys[id]
      const uiEnabled = override(key + '.enabled')
      const uiVolume = override(key + '.volume')
      const fallbackEnabled = bool(a.enabled, d.audio.enabled)
      const fallbackVolume = number(a.volume, d.audio.volume, 1)
      const colors = Array.isArray(v.colors) ? v.colors.slice(0, 8)
        .filter(c => typeof c === 'string' && /^#[\da-f]{6}$/i.test(c)) : []
      return {
        enabled: bool(e.enabled, d.enabled),
        cooldownMs: Math.round(number(e.cooldownMs, d.cooldownMs, 60000)),
        audio: {
          enabled: uiEnabled !== undefined ? bool(uiEnabled, fallbackEnabled) : fallbackEnabled,
          volume: uiVolume !== undefined ? number(uiVolume, fallbackVolume, 1) : fallbackVolume,
          file: label(a.file, '', 1024)
        },
        visual: {enabled: bool(v.enabled, true), text: label(v.text, d.visual.text, 64) || d.visual.text,
          colors: colors.length ? colors : d.visual.colors,
          durationMs: Math.round(number(v.durationMs, d.visual.durationMs, 5000, 100))}
      }
    }
  }
}
export type Settings = ReturnType<typeof settings>
