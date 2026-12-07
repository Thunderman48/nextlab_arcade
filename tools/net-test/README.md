# Network test (네트워크 테스트)

A tiny page that checks whether the planned multiplayer method works on the school network: direct WebRTC connections between computers, set up with Trystero. It works on computers, iPads and phones (touch to move). See `docs/arcade-plan.md` ("Connecting computers") and `docs/research/multiplayer.md`.

Open it at `https://<user>.github.io/nextlab_arcade/tools/net-test/` (or serve the repo with any static server). It needs the internet only to introduce the computers to each other.

## How to test at school
Use 2 or more computers on the school network (the booth Wi-Fi if you can), ideally the same kind of computers the booth will use. iPads and phones work too, which is handy for a quick first check; keep the page open on screen, because iOS cuts the connection when the screen locks or you switch apps.

1. **① UDP 확인** on one computer. ✅ means the network lets UDP out to the internet, so direct connections should work. ❌ means UDP may be blocked.
2. **② 방 접속** on every computer, with the same room code. **🔗 링크 복사** gives a link with the room code filled in, to open on the other computers.
3. **③ 연결된 컴퓨터** lists each computer you reached, how (🏠 same network direct, 🌍 direct over the internet, 🔁 TURN relay) and the ping.
4. **④ 움직여 보기**: move your dot (white outline) by touching and dragging on the arena, or with WASD or the arrow keys, and watch it on the other screen. This shows how the delay feels.
5. **⑤ 결과**: press **📋 결과 복사** and paste the result into the planning chat or `docs/research/`.

Also try one computer on the school network and one on a phone hotspot, to see whether computers on different networks connect.

## Introduction server
The computers find each other through public Nostr relays (no account or setup). After that, the data goes straight between them.

If the introduction works but the computers can't connect (❌ 직접 연결 실패), the network is probably blocking UDP. Under **⚙️ TURN 서버** you can try a TURN server on port 443; otherwise this means the backup plan (an online relay server) is needed.

## What the result means
| Result | Meaning |
| --- | --- |
| ✅ direct, ping ≤ 60 ms | Main plan works, even for fast action games |
| ⚠️ ping 61–120 ms | Fine for slower games (rowing, bumper cars); hard for precise shooters |
| ⚠️ TURN relay only | Works only through a relay; plan for the backup |
| ❌ introduction failed | The school blocks the Nostr relays; check on a phone hotspot to confirm |
| ❌ direct connection failed | UDP blocked; the backup relay server is needed |

## Files
- `index.html`, `style.css`, `main.js`: the page (plain JavaScript, no build step).
- `../../vendor/trystero/trystero-nostr.min.js`: local copy of Trystero 0.27.0 (Nostr version), bundled once with esbuild so the page needs no package manager. Licenses are in `LICENSES.txt` there.
