import {EventId, FeedbackEvent, priorities} from './events'
import type {Settings} from './settings'

interface Audio {
  play(id: EventId, file: string, gain: number, signal: AbortSignal): Promise<void>
  prepareEnter(file: string, gain: number): void
  stopEnter(): void
}
export type Show = (event: FeedbackEvent, config: Settings) => void

export class Controller {
  private muted = false
  private last = new Map<EventId, number>()
  private current?: {priority: number; stop: AbortController}

  constructor(private audio: Audio, private show: Show) {}

  stop() {
    this.audio.stopEnter?.()
    this.current?.stop.abort()
    this.current = undefined
  }

  prepare(config: Settings) {
    const event = config.event('editor.enter')
    const gain = config.volume * event.audio.volume
    if (!this.muted && config.enabled && config.audio && event.enabled && event.audio.enabled && gain)
      this.audio.prepareEnter(event.audio.file, gain)
  }

  toggleMute() {
    this.muted = !this.muted
    if (this.muted) this.stop()
    return this.muted
  }

  handle(event: FeedbackEvent, config: Settings, now = Date.now()) {
    const {id, preview} = event
    const options = config.event(id)
    if (!config.enabled || (!preview && !options.enabled)) return
    let cooling = false
    if (!preview) {
      const previous = this.last.get(id)
      cooling = previous !== undefined && now >= previous && now - previous < options.cooldownMs
      if (cooling && id !== 'editor.enter') return
      if (!cooling) this.last.set(id, now)
    }
    if (config.visual && options.visual.enabled) {
      try { this.show(event, config) } catch { /* Audio remains independent. */ }
    }
    if (cooling) return
    const gain = config.volume * options.audio.volume
    const priority = priorities[id]
    if (!config.audio || this.muted || !options.audio.enabled || !gain) return
    const enter = id === 'editor.enter'
    // The Enter session owns independent voices. Only interrupt a greeting here.
    if (this.current && priority <= this.current.priority &&
        !(enter && this.current.priority <= priorities.startup)) return
    if (!enter) this.stop()
    else if (this.current?.priority === priorities.startup) this.current.stop.abort()
    const playing = this.current = {priority, stop: new AbortController()}
    const done = () => { if (this.current === playing) this.current = undefined }
    try {
      this.audio.play(id, options.audio.file, gain, playing.stop.signal).then(done, done)
    } catch { done() }
  }
}
