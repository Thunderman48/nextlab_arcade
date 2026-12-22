// Every screen is drawn on a fixed 1280×720 stage, scaled to fit the window.
export const W = 1280
export const H = 720

export function fitStage(stage = document.getElementById('stage')) {
  const fit = () => {
    const s = Math.min(innerWidth / W, innerHeight / H)
    stage.style.transform = `scale(${s})`
    stage.style.left = `${(innerWidth - W * s) / 2}px`
    stage.style.top = `${(innerHeight - H * s) / 2}px`
  }
  addEventListener('resize', fit)
  fit()
  return stage
}

// Wait for the local fonts so the first frame doesn't flash in a fallback font.
export async function fontsReady() {
  const faces = ["400 20px 'Black Han Sans'", "italic 800 20px 'Barlow Condensed'", "italic 600 20px 'Barlow Condensed'", "500 20px 'Gothic A1'", "700 20px 'Gothic A1'"]
  try {
    await Promise.race([Promise.all(faces.map(f => document.fonts.load(f, '가A1'))), new Promise(r => setTimeout(r, 3000))])
  } catch { /* fonts are a nice-to-have */ }
}

export const ARCADE_URL = new URL('../index.html', import.meta.url).href
