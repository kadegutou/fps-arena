# FPS Arena

A complete 3D first-person shooter that runs entirely in the browser. Open the HTML file and play — no install, no build step, no dependencies beyond a CDN-loaded Three.js.

## Quick Start

Open `FPS.html` in any modern browser. An internet connection is required on first load to fetch Three.js from the CDN.

Click **Start**, grant pointer lock, and play.

## Controls

| Key | Action |
|---|---|
| `W A S D` | Move |
| `Mouse` | Look around |
| `Left Click` | Fire (hold for full-auto on Rifle) |
| `Right Click` (middle button) | Aim down sights (ADS) |
| `1` `2` `3` | Switch weapon (Pistol / Rifle / Shotgun) |
| `R` | Reload |
| `4` | Throw grenade (0.8s wind-up, cannot shoot during) |
| `Space` | Jump |
| `Shift` | Sprint (drains stamina) |
| `Shift + Ctrl` | Slide (invincible during slide) |
| `B` | Open upgrade shop (between waves) |
| `Escape` | Close shop / pause |

## Weapons

| Weapon | Mag | Reserve | Damage | Notes |
|---|---|---|---|---|
| Pistol | 15 | 60 | 34 | Semi-auto, tight spread |
| Rifle | 30 | 120 | 24 | Full-auto, all-rounder |
| Shotgun | 8 | 40 | 18 × 5 pellets | Wide spread, devastating up close |

## Gameplay

1. Click **Start** to begin Wave 1.
2. Eliminate all enemies in the current wave.
3. Between waves, press **B** to open the upgrade shop — spend score points on permanent upgrades.
4. Survive 5 increasingly difficult waves.
5. A boss spawns on Wave 5. Defeat it to win.

## Upgrades

Earn score by killing enemies. Spend it in the shop between waves.

| Upgrade | Effect | Cost | Max Level |
|---|---|---|---|
| Firepower | Weapon damage +10% | 200 | 5 |
| Extended Mag | Magazine capacity +5 | 150 | 5 |
| Lightweight | Move speed +8% | 150 | 3 |
| Quick Reload | Reload time -15% | 150 | 3 |

## Features

- **Procedural maps** — rooms connected by corridors, randomly generated each reload
- **Wave system** — 5 waves with escalating enemy count and elite spawns
- **Boss fight** — a large enemy with ranged and charge attack modes on Wave 5
- **Combo system** — rapid kills build a combo multiplier that boosts score gain
- **Headshots** — deal 2.5× damage and trigger a slow-motion effect
- **Explosive barrels** — shoot barrels to detonate them, dealing AoE damage
- **Grenades** — press 4 to throw; bounces 1-2 times, arms after 2.5s, deals up to 120 AoE damage with falloff
- **Slide mechanic** — sprint then crouch to slide with invincibility frames
- **Minimap** — radar showing walls, enemies (red), elites (orange), and the boss (purple)
- **Damage numbers** — floating damage indicators for hits, headshots, and armor breaks
- **Bullet decals** — bullet marks left on walls, scorch marks from barrel explosions
- **Low-HP feedback** — screen-edge red vignette and heartbeat audio when health drops below 30
- **Synthesized audio** — all sound effects generated via Web Audio API (no audio files)
- **Persistent high score** — best score saved to localStorage, displayed on game over

## Tech Stack

- **Three.js** (CDN, v0.160) — 3D rendering
- **Web Audio API** — procedural sound effects
- **Pointer Lock API** — mouse capture for FPS camera
- **localStorage** — high score persistence
