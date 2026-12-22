// Booth mode: after a minute without any key press or click, give up and go back.
export function watchIdle(onIdle, ms = 60_000) {
  let timer = null
  const reset = () => {
    clearTimeout(timer)
    timer = setTimeout(onIdle, ms)
  }
  const events = ['keydown', 'pointerdown', 'wheel']
  events.forEach(e => addEventListener(e, reset, { capture: true, passive: true }))
  reset()
  return {
    reset,
    stop() {
      clearTimeout(timer)
      events.forEach(e => removeEventListener(e, reset, { capture: true }))
    }
  }
}
