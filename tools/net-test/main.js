// Multiplayer network test: can booth computers connect directly (WebRTC via Trystero)?
// Open this page on 2+ computers, join the same room code, and read the result box.

const APP_ID = 'nextlab-arcade/net-test'
const STUN_SERVERS = [
  'stun:stun.l.google.com:19302',
  'stun:stun1.l.google.com:19302',
  'stun:stun.cloudflare.com:3478'
].map(urls => ({ urls }))
const SEND_HZ = 30
const SPEED = 220 // px per second
const W = 640, H = 360

const $ = id => document.getElementById(id)
const report = { stun: null, via: null, room: null, relays: null, errors: [], peers: {} }

// ---------- log ----------
function log(msg) {
  const t = new Date().toLocaleTimeString('en-GB')
  $('log').textContent += `[${t}] ${msg}\n`
  $('log').scrollTop = $('log').scrollHeight
}

// ---------- settings (URL params > localStorage) ----------
const SETTINGS_KEY = 'nextlab.netTest'
function loadSettings() {
  let saved = {}
  try { saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {} } catch { /* storage blocked */ }
  const q = new URLSearchParams(location.search)
  const s = {
    room: q.get('room') || saved.room || 'booth-1',
    via: q.get('via') || saved.via || 'nostr',
    sbUrl: q.get('sbUrl') || saved.sbUrl || '',
    sbKey: q.get('sbKey') || saved.sbKey || ''
  }
  $('room').value = s.room
  $('via').value = s.via
  $('sb-url').value = s.sbUrl
  $('sb-key').value = s.sbKey
  $('sb-fields').hidden = s.via !== 'supabase'
}
function readSettings() {
  return {
    room: $('room').value.trim() || 'booth-1',
    via: $('via').value,
    sbUrl: $('sb-url').value.trim(),
    sbKey: $('sb-key').value.trim()
  }
}
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(readSettings())) } catch { /* storage blocked */ }
}
function turnServers() {
  const urls = $('turn-url').value.trim()
  if (!urls) return []
  return [{ urls, username: $('turn-user').value, credential: $('turn-pass').value }]
}

// ---------- ① STUN / UDP check ----------
async function stunCheck() {
  $('btn-stun').disabled = true
  $('stun-result').textContent = '⏳ 확인 중...'
  const counts = { host: 0, srflx: 0, prflx: 0, relay: 0 }
  const pc = new RTCPeerConnection({ iceServers: [...STUN_SERVERS, ...turnServers()] })
  pc.createDataChannel('probe')
  pc.onicecandidate = e => {
    const c = e.candidate
    if (!c || !c.type) return
    counts[c.type] = (counts[c.type] || 0) + 1
    log(`후보: ${c.type} ${c.protocol} ${c.address || ''}`)
  }
  try {
    await pc.setLocalDescription(await pc.createOffer())
    await new Promise(resolve => {
      const timer = setTimeout(resolve, 8000)
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') { clearTimeout(timer); resolve() }
      }
    })
  } catch (err) {
    log(`STUN 오류: ${err.message}`)
  }
  pc.close()

  const lines = []
  if (counts.srflx > 0) lines.push('✅ UDP 통과: 인터넷 STUN 서버 응답 있음 → 직접 연결 가능성 높음')
  else lines.push('❌ STUN 응답 없음 → UDP가 막혔을 수 있음. 같은 네트워크끼리만 되거나, 중계 서버(TURN/백업)가 필요할 수 있음')
  if (turnServers().length) {
    lines.push(counts.relay > 0 ? '✅ TURN 서버 응답 있음' : '❌ TURN 서버 응답 없음 (주소/계정 확인)')
  }
  lines.push(`(host ${counts.host} · srflx ${counts.srflx} · relay ${counts.relay})`)
  report.stun = { ...counts, udpOk: counts.srflx > 0 }
  $('stun-result').textContent = lines.join('\n')
  $('stun-result').className = 'result ' + (counts.srflx > 0 ? 'ok' : 'bad')
  $('btn-stun').disabled = false
  updateVerdict()
}

// ---------- ② room ----------
let room = null
let strategy = null
let sendPos = null
let joinedAt = 0
const peers = new Map() // peerId -> { hue, x, y, pings: [], recv: 0, rate: 0, kind, protocol, lastSeen }

function hueOf(id) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return h % 360
}

async function join() {
  const s = readSettings()
  saveSettings()
  const config = { appId: APP_ID, identity: 'none' }
  const turn = turnServers()
  if (turn.length) config.turnConfig = turn

  try {
    if (s.via === 'supabase') {
      if (!s.sbUrl || !s.sbKey) {
        setRoomStatus('❌ Supabase URL과 anon key를 넣어 주세요', 'bad')
        return
      }
      strategy = await import('../../vendor/trystero/trystero-supabase.min.js')
      config.appId = s.sbUrl
      config.relayConfig = { supabaseKey: s.sbKey }
    } else {
      strategy = await import('../../vendor/trystero/trystero-nostr.min.js')
    }
  } catch (err) {
    setRoomStatus(`❌ 라이브러리를 불러오지 못함: ${err.message}`, 'bad')
    return
  }

  report.via = s.via
  report.room = s.room
  report.errors = []
  report.peers = {}
  joinedAt = performance.now()
  room = strategy.joinRoom(config, s.room)
  log(`방 "${s.room}" 접속 시도 (${s.via})`)
  setRoomStatus('⏳ 소개 서버에 접속 중...', 'warn')
  $('btn-join').disabled = true
  $('btn-leave').disabled = false

  room.onError(err => {
    report.errors.push(err.code)
    log(`⚠️ ${err.code}: ${err.message}`)
    if (err.code === 'relay-failed') setRoomStatus('❌ 소개 서버 접속 실패 (학교망이 막았을 수 있음) → 다른 소개 서버로 시도', 'bad')
    updateVerdict()
  })
  room.onPeerJoin(({ peerId }) => {
    log(`🟢 컴퓨터 연결됨: ${peerId.slice(0, 6)}`)
    peers.set(peerId, { hue: hueOf(peerId), x: W / 2, y: H / 2, pings: [], recv: 0, rate: 0, kind: null, protocol: '' })
    renderPeers()
  })
  room.onPeerLeave(({ peerId }) => {
    log(`🔴 컴퓨터 나감: ${peerId.slice(0, 6)}`)
    peers.delete(peerId)
    renderPeers()
  })

  const pos = room.makeAction('pos')
  sendPos = pos.send
  pos.onMessage((data, { peerId }) => {
    const p = peers.get(peerId)
    if (!p || !Array.isArray(data)) return
    p.x = data[0]
    p.y = data[1]
    p.recv++
  })

  try {
    const self = await room.getSelf()
    me.hue = hueOf(self.peerId)
    log(`내 ID: ${self.peerId.slice(0, 6)}`)
  } catch { /* colour stays default */ }
}

async function leave() {
  if (!room) return
  await room.leave().catch(() => {})
  room = null
  sendPos = null
  peers.clear()
  renderPeers()
  setRoomStatus('나감', '')
  $('btn-join').disabled = false
  $('btn-leave').disabled = true
  log('방에서 나감')
  updateVerdict()
}

function setRoomStatus(text, cls) {
  $('room-status').textContent = text
  $('room-status').className = 'result ' + (cls || '')
}

function copyLink() {
  const s = readSettings()
  const url = new URL(location.href.split('?')[0])
  url.searchParams.set('room', s.room)
  url.searchParams.set('via', s.via)
  if (s.via === 'supabase') {
    url.searchParams.set('sbUrl', s.sbUrl)
    url.searchParams.set('sbKey', s.sbKey)
  }
  copyText(url.toString(), '🔗 링크 복사됨')
}

// ---------- ③ peer stats, once a second ----------
async function connectionInfo(pc) {
  if (!pc) return null
  const stats = await pc.getStats()
  let pair = null
  stats.forEach(r => {
    if (r.type === 'transport' && r.selectedCandidatePairId) pair = stats.get(r.selectedCandidatePairId)
  })
  if (!pair) {
    stats.forEach(r => {
      if (r.type === 'candidate-pair' && (r.selected || (r.nominated && r.state === 'succeeded'))) pair = r
    })
  }
  if (!pair) return null
  const local = stats.get(pair.localCandidateId) || {}
  const remote = stats.get(pair.remoteCandidateId) || {}
  let kind = 'p2p' // a public (STUN) address is involved
  if (local.candidateType === 'relay' || remote.candidateType === 'relay') kind = 'relay'
  else if (local.candidateType !== 'srflx' && remote.candidateType !== 'srflx') kind = 'lan' // host or peer-reflexive
  return { kind, protocol: local.relayProtocol ? `${local.protocol}→${local.relayProtocol}` : local.protocol }
}

const waitingText = () => peers.size ? `🔌 ${peers.size}대 연결됨` : '다른 컴퓨터를 기다리는 중'

const KIND_LABEL = {
  lan: '🏠 같은 네트워크 직접',
  p2p: '🌍 인터넷 경유 직접',
  relay: '🔁 TURN 중계'
}

let ticking = false
async function tick() {
  if (!room || ticking) return
  ticking = true
  try { await tickInner() } finally { ticking = false }
}
async function tickInner() {
  // relay (introduction server) status
  if (strategy?.getRelaySockets) {
    const sockets = Object.values(strategy.getRelaySockets())
    const open = sockets.filter(ws => ws.readyState === WebSocket.OPEN).length
    report.relays = `${open}/${sockets.length}`
    if (!report.errors.includes('relay-failed')) {
      if (open > 0) setRoomStatus(`✅ 소개 서버 연결됨 (${open}/${sockets.length}) · ${waitingText()}`, 'ok')
      else if (sockets.length) setRoomStatus(`⏳ 소개 서버 연결 중 (0/${sockets.length})`, 'warn')
    }
  } else if (!report.errors.includes('relay-failed')) {
    setRoomStatus(`✅ 접속 요청 보냄 · ${waitingText()}`, 'ok')
  }

  const info = room.getPeers()
  await Promise.all([...peers.entries()].map(async ([id, p]) => {
    p.rate = p.recv
    p.recv = 0
    try {
      const ms = await room.ping(id)
      p.pings.push(ms)
      if (p.pings.length > 30) p.pings.shift()
    } catch { /* peer may have left */ }
    try {
      const c = await connectionInfo(info[id]?.connection)
      if (c) { p.kind = c.kind; p.protocol = c.protocol }
    } catch { /* stats not ready */ }
    const avg = p.pings.length ? p.pings.reduce((a, b) => a + b, 0) / p.pings.length : null
    report.peers[id.slice(0, 6)] = {
      kind: p.kind, protocol: p.protocol,
      pingAvg: avg && Math.round(avg), pingMax: p.pings.length ? Math.round(Math.max(...p.pings)) : null,
      posPerSec: p.rate
    }
  }))
  renderPeers()
  updateVerdict()
}

function renderPeers() {
  const body = $('peers')
  if (!peers.size) {
    body.innerHTML = '<tr><td colspan="6" class="muted">아직 없음</td></tr>'
    return
  }
  body.innerHTML = ''
  for (const [id, p] of peers) {
    const r = report.peers[id.slice(0, 6)] || {}
    const tr = document.createElement('tr')
    const pingCls = r.pingAvg == null ? '' : r.pingAvg <= 60 ? 'ok' : r.pingAvg <= 120 ? 'warn' : 'bad'
    tr.innerHTML = `
      <td><span class="dot" style="background:hsl(${p.hue} 80% 60%)"></span></td>
      <td>${id.slice(0, 6)}</td>
      <td>${p.kind ? KIND_LABEL[p.kind] : '⏳'}</td>
      <td>${p.protocol || '-'}</td>
      <td class="${pingCls}">${r.pingAvg == null ? '-' : `${r.pingAvg} ms / ${r.pingMax} ms`}</td>
      <td>${p.rate}</td>`
    body.appendChild(tr)
  }
}

// ---------- ⑤ verdict ----------
function updateVerdict() {
  const el = $('verdict')
  const set = (text, cls) => { el.textContent = text; el.className = 'verdict ' + cls }
  const list = Object.values(report.peers).filter(p => p.kind)

  if (report.errors.includes('relay-failed') && !list.length) {
    return set('❌ 소개 서버에 접속 못 함.\n→ 다른 소개 서버(Nostr ↔ Supabase)로 다시 시도. 둘 다 안 되면 백업(중계 서버) 필요.', 'bad')
  }
  if (report.errors.includes('peer-connect-failed') && !list.length) {
    return set('❌ 서로 찾았지만 직접 연결 실패 (UDP 차단 가능성).\n→ TURN 서버로 다시 시도하거나, 백업(Photon/Cloudflare 중계 서버) 필요.', 'bad')
  }
  if (list.length) {
    const avg = Math.max(...list.map(p => p.pingAvg ?? 0))
    const relayed = list.some(p => p.kind === 'relay')
    const how = relayed ? 'TURN 중계로 연결됨' : '직접 연결 성공'
    if (avg <= 60) return set(`✅ ${how}, 지연 낮음 (핑 ${avg} ms).\n→ 빠른 액션 게임도 가능.`, relayed ? 'warn' : 'ok')
    if (avg <= 120) return set(`⚠️ ${how}, 지연 보통 (핑 ${avg} ms).\n→ 노 젓기·범퍼카처럼 느긋한 게임은 괜찮음. 정밀한 슈팅은 어려움.`, 'warn')
    return set(`❌ ${how}, 지연 큼 (핑 ${avg} ms).\n→ 실시간 액션에는 부족함. 네트워크를 바꿔 다시 시도.`, 'bad')
  }
  if (room && performance.now() - joinedAt > 20000) {
    return set('⏳ 20초 넘게 다른 컴퓨터가 안 보임.\n→ 다른 컴퓨터도 같은 방 코드·소개 서버로 접속했는지 확인. 계속 안 되면 소개 서버가 막혔을 수 있음.', 'warn')
  }
  if (report.stun) {
    return set(report.stun.udpOk ? '✅ UDP 확인 통과. 이제 ② 방 접속을 해 보세요.' : '❌ UDP 확인 실패. 그래도 ② 방 접속은 해 보세요 (같은 네트워크끼리는 될 수도 있음).', report.stun.udpOk ? 'ok' : 'bad')
  }
}

function reportText() {
  const lines = [
    'nextlab arcade 네트워크 테스트 결과',
    `시간: ${new Date().toLocaleString('ko-KR')}`,
    `브라우저: ${navigator.userAgent}`,
    `UDP(STUN): ${report.stun ? (report.stun.udpOk ? '통과' : '실패') + ` (host ${report.stun.host}, srflx ${report.stun.srflx}, relay ${report.stun.relay})` : '안 함'}`,
    `소개 서버: ${report.via || '-'}${report.relays ? ` (연결 ${report.relays})` : ''} · 방: ${report.room || '-'}`,
    `TURN 사용: ${turnServers().length ? '예' : '아니요'}`,
    `오류: ${report.errors.length ? [...new Set(report.errors)].join(', ') : '없음'}`,
    '연결된 컴퓨터:'
  ]
  const entries = Object.entries(report.peers)
  if (!entries.length) lines.push('  (없음)')
  for (const [id, p] of entries) {
    lines.push(`  ${id}: ${p.kind || '?'} ${p.protocol || ''} · 핑 평균 ${p.pingAvg ?? '-'} ms, 최대 ${p.pingMax ?? '-'} ms · 위치 ${p.posPerSec}/초`)
  }
  lines.push(`판정: ${$('verdict').textContent.replace(/\n/g, ' ')}`)
  return lines.join('\n')
}

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text)
    log(okMsg)
  } catch {
    log('복사 실패. 아래 내용을 직접 복사하세요:\n' + text)
  }
}

// ---------- ④ arena ----------
const canvas = $('arena')
const ctx = canvas.getContext('2d')
const me = { x: W / 2, y: H / 2, hue: 200 }
const keys = new Set()
const MOVE = {
  KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]
}
const typing = () => ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)
addEventListener('keydown', e => {
  if (typing() || !MOVE[e.code]) return
  keys.add(e.code)
  e.preventDefault()
})
addEventListener('keyup', e => keys.delete(e.code))
addEventListener('blur', () => keys.clear())

let last = performance.now()
let sendAcc = 0
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  let dx = 0, dy = 0
  for (const k of keys) { dx += MOVE[k][0]; dy += MOVE[k][1] }
  const len = Math.hypot(dx, dy) || 1
  me.x = Math.max(12, Math.min(W - 12, me.x + (dx / len) * SPEED * dt))
  me.y = Math.max(12, Math.min(H - 12, me.y + (dy / len) * SPEED * dt))

  sendAcc += dt
  if (sendPos && sendAcc >= 1 / SEND_HZ - 0.002) {
    sendAcc = Math.min(sendAcc - 1 / SEND_HZ, 1 / SEND_HZ)
    sendPos([Math.round(me.x), Math.round(me.y)]).catch(() => {})
  }

  ctx.fillStyle = '#0f1118'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#1c2030'
  for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke() }
  for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }
  for (const p of peers.values()) drawDot(p.x, p.y, p.hue, false)
  drawDot(me.x, me.y, me.hue, true)
  requestAnimationFrame(frame)
}
function drawDot(x, y, hue, mine) {
  ctx.beginPath()
  ctx.arc(x, y, 12, 0, Math.PI * 2)
  ctx.fillStyle = `hsl(${hue} 80% 60%)`
  ctx.fill()
  if (mine) { ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke() }
}

// ---------- wire up ----------
loadSettings()
$('via').addEventListener('change', () => { $('sb-fields').hidden = $('via').value !== 'supabase' })
$('btn-stun').addEventListener('click', stunCheck)
$('btn-join').addEventListener('click', join)
$('btn-leave').addEventListener('click', leave)
$('btn-link').addEventListener('click', copyLink)
$('btn-copy').addEventListener('click', () => copyText(reportText(), '📋 결과 복사됨'))
addEventListener('beforeunload', () => room?.leave())
setInterval(tick, 1000)
requestAnimationFrame(frame)
log('준비됨. ① UDP 확인 → ② 방 접속 순서로 해 보세요.')
