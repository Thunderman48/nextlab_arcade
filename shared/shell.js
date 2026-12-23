// The flow every game page shares:
// ready screen → countdown → match (with HUD and pause) → results → back to the arcade.
import { fitStage, fontsReady, ARCADE_URL } from './stage.js'
import { h } from './ui.js'
import { input } from './input.js'
import { sfx, stopMusic } from './sfx.js'
import { watchIdle } from './idle.js'
import { showReady } from './ready.js'
import { Hud } from './hud.js'
import { Pause } from './pause.js'
import { showResults } from './results.js'

// after a game (results, or leaving from the pause menu): the game gallery, with this game selected.
// After a minute without input: the arcade's start screen, ready for the next visitor.
const slug = location.pathname.split('/').filter(Boolean).at(-1)
const goGallery = () => { stopMusic(); location.href = `${ARCADE_URL}#gallery=${slug}` }
const goArcade = () => { stopMusic(); location.href = ARCADE_URL }

/**
 * startMatch({ view, players, hud, meta, onEnd }) must start the game inside `view`
 * and return { pause(), resume(), destroy() }. It calls onEnd(result) once, where result is
 * what showResults() takes: { mode, players: [{ slot, name, score }], headline, scoreLabel }.
 */
export async function runGame({ metaUrl, startMatch }) {
  const stage = fitStage()
  const [meta] = await Promise.all([fetch(metaUrl, { cache: 'no-cache' }).then(r => r.json()), fontsReady()])
  document.title = `${meta.title} · 넥스트랩 오락실`
  watchIdle(goArcade)

  const view = h('div', { class: 'layer view' })
  const ui = h('div', { class: 'layer ui' })
  stage.append(view, ui)

  const players = await showReady(ui, meta, { onBack: goGallery })

  let match = null
  let hud = null
  let pause = null
  let ended = false

  async function begin() {
    ended = false
    hud = new Hud(ui)
    match = startMatch({ view, players, hud, meta, onEnd: finish })
    match.pause()
    await countdown(hud)
    if (!pause?.isOpen) match.resume()
  }

  let showNow = null // during the short pause after a match ends, Esc jumps straight to the results
  function finish(result) {
    if (ended) return
    ended = true
    const show = () => {
      clearTimeout(timer)
      showNow = null
      match?.destroy()
      hud?.destroy()
      view.replaceChildren()
      showResults(ui, { ...result, onContinue: goGallery })
    }
    const timer = setTimeout(show, 1800)
    showNow = show
  }

  pause = new Pause(ui, {
    onResume: () => match?.resume(),
    onRestart: () => { match?.destroy(); hud?.destroy(); view.replaceChildren(); begin() },
    onExit: goGallery
  })
  input.onPress(code => {
    if (code !== 'Escape') return
    if (ended) showNow?.()
    else if (match && !pause.isOpen) { match.pause(); pause.open() }
  })

  begin()
}

async function countdown(hud) {
  for (const n of ['3', '2', '1']) {
    hud.popup(n, null)
    sfx.count()
    await new Promise(r => setTimeout(r, 700))
  }
  hud.popup(null, '시작!')
  sfx.go()
}

/**
 * Phaser helper: a game sized to the stage, drawn into `view`.
 * Scenes read `this.registry.get('ctl').paused` and skip their update while it's true;
 * arcade physics worlds are paused here as well. The picture stays on screen while paused.
 */
export function phaserGame(view, scene, extra = {}) {
  /* global Phaser */
  const ctl = { paused: false }
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: view,
    width: 1280,
    height: 720,
    backgroundColor: '#0f1630',
    scale: { mode: Phaser.Scale.NONE },
    input: { keyboard: false },
    banner: false,
    scene,
    callbacks: { preBoot: g => g.registry.set('ctl', ctl) },
    ...extra
  })
  window.nextlabGame = game // for browser tests
  const physics = on => {
    for (const s of game.scene?.getScenes(true) || []) {
      const w = s.physics?.world
      if (w) on ? w.pause() : w.resume()
    }
  }
  return {
    game,
    ctl,
    pause: () => { ctl.paused = true; physics(true) },
    resume: () => { ctl.paused = false; physics(false) },
    destroy: () => game.destroy(true)
  }
}
