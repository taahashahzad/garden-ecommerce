const preferenceKey = 'field-fern-transition-sound'
const listeners = new Set<() => void>()
let sessionPreference: boolean | undefined
let context: AudioContext | undefined
let buffer: AudioBuffer | undefined
let stopCurrent: (() => void) | undefined

export function glassSoundEnabled() {
  if (sessionPreference !== undefined) return sessionPreference
  try { return window.localStorage.getItem(preferenceKey) !== 'off' }
  catch { return true }
}

export function subscribeToGlassSound(listener: () => void) {
  listeners.add(listener)
  function onStorage(event: StorageEvent) {
    if (event.key !== preferenceKey && event.key !== null) return
    if (!glassSoundEnabled()) stopCurrent?.()
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function setGlassSound(enabled: boolean) {
  try {
    window.localStorage.setItem(preferenceKey, enabled ? 'on' : 'off')
    sessionPreference = undefined
  } catch { sessionPreference = enabled }
  if (!enabled) stopCurrent?.()
  listeners.forEach(listener => listener())
}

function mayPlay() {
  return glassSoundEnabled() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Audio is activated by a trusted click while the next route is still loading.
export function prepareGlassSound() {
  if (!mayPlay() || context?.state === 'running') return
  try {
    if (!context || context.state === 'closed') {
      const Audio = window.AudioContext
      if (!Audio) return
      context = new Audio()
      buffer = undefined
    }
    if (context.state !== 'running') void context.resume().catch(() => {})
  } catch {
    // Browser audio restrictions must never interrupt navigation.
  }
}

function renderGlassSound(audio: AudioContext) {
  const sampleRate = 44100
  const clip = audio.createBuffer(1, Math.ceil(.27 * sampleRate), sampleRate)
  const samples = clip.getChannelData(0)
  // A dry initial crack is followed by smaller, staggered glass ticks.
  const strikes = [
    { at: 0, pitch: 1900, weight: .74, decay: .017, grit: .68 },
    { at: .021, pitch: 2740, weight: .37, decay: .011, grit: .42 },
    { at: .043, pitch: 3290, weight: .24, decay: .018, grit: .3 },
    { at: .066, pitch: 2380, weight: .25, decay: .015, grit: .38 },
    { at: .094, pitch: 4070, weight: .16, decay: .015, grit: .22 },
    { at: .129, pitch: 3100, weight: .11, decay: .019, grit: .19 },
    { at: .159, pitch: 3670, weight: .07, decay: .014, grit: .2 },
  ]
  for (const { at, pitch, weight, decay, grit } of strikes) {
    const start = Math.round(at * sampleRate)
    let softNoise = 0, background = 0
    for (let i = 0; i < Math.min(samples.length - start, Math.ceil(decay * 5 * sampleRate)); i++) {
      const t = i / sampleRate
      const angle = 2 * Math.PI * pitch * t
      const envelope = Math.min(1, t / .0009) * Math.exp(-t / decay)
      softNoise += .52 * (Math.random() * 2 - 1 - softNoise)
      background += .12 * (softNoise - background)
      const ring = .56 * Math.sin(angle) + .29 * Math.sin(angle * 1.51) + .15 * Math.sin(angle * 2.07)
      samples[start + i] += weight * envelope * ((softNoise - background) * grit * Math.exp(-t / .005) + ring * (1 - grit * .68))
    }
  }
  return clip
}

export function playGlassSound() {
  const audio = context
  if (!audio || audio.state !== 'running' || !mayPlay()) return
  try {
    stopCurrent?.()
    buffer ??= renderGlassSound(audio)
    const source = audio.createBufferSource()
    const volume = audio.createGain()
    source.buffer = buffer
    volume.gain.value = .085
    source.connect(volume)
    volume.connect(audio.destination)
    const stop = () => {
      if (stopCurrent !== stop) return
      stopCurrent = undefined
      const now = audio.currentTime
      volume.gain.setTargetAtTime(0, now, .006)
      source.stop(now + .026)
    }
    source.onended = () => {
      if (stopCurrent === stop) stopCurrent = undefined
      source.disconnect()
      volume.disconnect()
    }
    source.start()
    stopCurrent = stop
    return stop
  } catch {
    // The sound is optional on devices where an audio output is unavailable.
  }
}
