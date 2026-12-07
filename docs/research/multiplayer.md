# Research: Multiplayer Between Computers

Research notes from 2026-12-07. Free-plan limits change over time, so check them again before building.

**Decision:** option 1 (direct WebRTC) is the main plan, with public Nostr relays introducing the computers; option 2 (online relay server) is the backup. See `../arcade-plan.md`.

## The problem
The arcade is a static site on GitHub Pages, which can't run a server. Each computer has at most 2 players, so games for 3 or more players need several computers talking to each other.

## Option 1: direct connection between computers (WebRTC) — main plan
Computers send game data straight to each other. The Trystero library handles the setup; it needs a service only to introduce the computers to each other (it supports BitTorrent, Nostr, MQTT, IPFS, Supabase and Firebase for this). After that, game data doesn't pass through any server.

**Introduction service: Nostr** (decided 2026-12-07, replacing Supabase). Public Nostr relays need no account, keys or project setup, and Trystero connects to several relays at once, so one relay going down doesn't stop it.

**Test (2026-12-07):** a test page (`tools/net-test/`, now removed; see commit `00adcd7`) checked UDP, joined a room through Nostr, showed the connection type and ping, and let players move a dot by keyboard or touch. It worked in the team's own test on the school network, and in an automated test with emulated desktop, iPad and phone browsers on one computer (direct connection, 1–3 ms ping, 30 position updates a second).

- **Good:** lowest delay; free; no message limits.
- **Risk:** school networks. A network that blocks UDP traffic stops direct connections; then only a relay over TCP port 443 (a TURN server) gets through.

## Option 2: online relay server — backup
Every message goes through a server on the internet.

| Service | Free plan | Notes |
| --- | --- | --- |
| Photon Realtime (JavaScript SDK) | 20 players connected at once, development and non-commercial use only; 60 GB traffic a month | Made for games. A free school booth should count as non-commercial. |
| Cloudflare Durable Objects | 100,000 requests a day; incoming WebSocket messages count 20:1; 13,000 GB-s compute a day | We write a small server ourselves. Free plan available since April 2025. |
| Supabase Realtime | 200 connections; 100 messages a second for the whole project; 2 million messages a month | Too few messages a second for fast action games. Fine for leaderboards and introducing computers. |
| Firebase Realtime Database | 100 connections at once (Spark plan) | Not built for fast game updates. |

## Option 3: own network at the booth — not chosen
A cheap Wi-Fi router at the booth and a small server on one laptop. Works without school internet, but browsers block a GitHub Pages (https) site from talking to a server on the local network, so the games would have to be loaded from the laptop. It also breaks the "no server" rule.

## Ideas to decide per game
These depend on the game and will be decided when each game is designed:
- One "host" computer runs the match; the others send key presses and show what the host sends back.
- In team games, each computer is one team of 2.
- If the network fails, the game still works with 1–2 players on one computer.
- How much delay the game can tolerate (one-button rowing copes well; a precise shooter doesn't).

## Sources
- [Trystero](https://github.com/dmotz/trystero)
- [Supabase Realtime limits](https://supabase.com/docs/guides/realtime/limits) and [message quotas](https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages)
- [Firebase Realtime Database limits](https://firebase.google.com/docs/database/usage/limits)
- [Photon pricing](https://doc.photonengine.com/photon/current/pricing) and [Photon plans](https://www.photonengine.com/pricing)
- [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing) and [free plan announcement](https://developers.cloudflare.com/changelog/post/2025-04-07-durable-objects-free-tier/)
- [WebRTC on networks that block UDP](https://dev.to/alakkadshaw/turn-for-ai-voice-agents-why-agent-traffic-is-almost-100-relay-3meo)
