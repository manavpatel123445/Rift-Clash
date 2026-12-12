# Rift Clash · Four live ultimates

This is an isolated, offline Three.js r160 lab. Nothing was deployed or changed in the main game.

1. Extract the ZIP and open a terminal in the extracted folder.
2. Run `python3 -m http.server 8000 --bind 127.0.0.1`.
3. In a desktop browser, open [the Shrine duel](http://127.0.0.1:8000/?duel=1&scenery=shrine).
4. Select an **Equipped ultimate**, click the arena heading to focus keyboard input, then press **R**. Choose **Open practice** for an unguarded opponent or **Guarding** to demonstrate a block. Use the **No target** station for an empty-lane test. **I** injects a diagnostic hit, useful during startup. **WASD** moves and **E** remains regular Rasengan. The meter refills in eight lab seconds.
5. The **Watch** buttons are optional archival previews. The new choreographed attack is the one that begins from **R**, takes place in the ordinary fight, and hands back to its camera and input without a fight reset.

| Selected ultimate | Live director duration on contact |
|---|---:|
| Kurama’s Tailed Beast Bomb | 4.54 s |
| 5K Uzumaki Barrage | 4.52 s |
| True Wind Style: Rasenshuriken | 3.83 s |
| Massive Rasengan Mega Barrage | 4.60 s |

Control comes back sooner after a block, empty cast or startup interruption. The director never awards HP change: the ordinary duel’s swept collision awards one configured result. The clone follow-up, elemental pressure and ground landing are presentation, not extra health debits. Lab multiplayer is not a network multiplayer test.

## Editable files

- `viewer/assets/`: all three existing Naruto GLBs and their exact SHA-256 manifest, textures and animation library.
- `editable/`: editable Blender import of the exact High GLB. This is not a claim that the new camera/clone/hit choreography is baked to its Action Editor.
- `kurama-rig/`: editable Kurama rig, three portable GLBs, and separately verified portable asset tests. The lab uses the matching browser avatar styles and its runtime attack pose, not a hidden video or a GLB pre-render.
- `viewer/stage10/live-ultimate-direction.js`, `ultimate-roster.js`, `playable-barrage.js`, `playable-wind.js`, `playable-mega.js`, `kurama-avatar.js`: editable R choreography, camera, effects and timing.
- `qa/live-overhaul.cjs`: authoritative route regression; `qa/live-overhaul-capture.py`: fixed-step 60 FPS live-input capture; `qa/live-overhaul-audio.py`: event-synced original synthetic Foley.
