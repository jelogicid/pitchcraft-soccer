# Pitchcraft Soccer

**Sundial FC vs Ironvale United** — an original 5v5 tactical soccer game built with HTML5 Canvas, ES modules, and procedural Web Audio API sound effects. Runs 100% offline from static files in `game/` with zero network requests.

## How to Play
1. Serve `game/` with any static HTTP server (e.g., `npx serve game` or `python3 -m http.server -d game 8080`) and open `http://localhost:8080` in a desktop browser.
2. Press **Space** or click to kick off from the title screen.
3. Score more goals than the opponent before the 90:00 match clock expires.

## Controls
- **WASD / Arrow Keys**: Move active player
- **Shift**: Sprint (uses stamina)
- **Mouse Aim + Left Click (hold & release)** or **Space**: Charged rising shot
- **Right Click** or **E / J**: Pass to highlighted teammate
- **Q / K**: Tackle / Press or switch player
- **P / Esc**: Pause
- **M**: Mute / unmute audio

## Entry Build
```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
