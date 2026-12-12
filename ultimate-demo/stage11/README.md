# Rift Clash · Stage 11 preview

This is an isolated player-facing build. It does not change the live site or replace the diagnostic lab.

## Play

1. From the repository root run `python3 -m http.server 8000` (Windows: `py -m http.server 8000`).
2. Open `http://localhost:8000/ultimate-demo/stage11/` in a WebGL browser. HTTPS also works. Do not open the HTML as a local file: model integrity checks need a secure context and the modules need HTTP.
3. **Quick Battle → Confirm Naruto → Equip and continue → Enter arena.** The CPU has real contact and behavior rules, not extra HP at higher difficulty. Training offers separate practice drills.
4. **WASD** move, **Shift** sprint, **J** combo, **E** Rasengan, **R** equipped ultimate, **F** guard, **U** dodge, **Space** jump. **Esc** pauses. Other moves and remapping are in Controls.
5. From Settings choose Low, High or Ultra, change resolution, and toggle fullscreen. For a model download error, try the Low quality button. The lab remains at `ultimate-demo/?lab=1`.

## Design and compatibility

The prior entry point used a side panel, an embedded review layout and open practice by default. This preview has no developer panel in the fight: the menu transitions into the live 3D arena. Both health bars, delayed damage, impact feedback, round outcomes and R energy read the combat runtime. The timer is active-play time and does not tick in the pause menu. The player-selected ultimate invokes the same live contact ledger as the test lab; the UI never applies damage.

The new camera follows the fight and changes the framing with separation and movement. Lock-on can be released from the fight HUD. A round ends on authoritative zero HP or the time limit. A rematch resets combat and effects and preserves the chosen loadout. Separate menu/effects and master volumes adjust actual audio, not placeholder sliders. The arena art is original; see [references and provenance](art/README.md) and the [runtime asset credits](../README.md).

This is desktop keyboard/mouse single-player. No story, online mode, gamepad UI, music track, or CPU ultimate is advertised. The CPU can use its supported charged special; it does not impersonate the player-only cinematic ledger. Character and animation binaries are the existing three integrity-checked GLBs. Three.js r160, existing custom anime shaders, rig, facial controls, combos and four ultimate assets remain in place. Victory relies on the existing recovery/idle animation and the loser's knockdown rather than a new dedicated victory clip. Round count and time limit are independent of damage and recharge settings. No physical GPU performance promise is made from software-rendered testing.

## Source

`index.html`, `game.css` and `game.js` implement the player layer. `../stage11-bridge.js` translates it to the actual arena controllers, `../viewer/stage10/stage11-camera.js` implements the Stage 11 follow camera, and the diagnostic interface remains separate. Use `qa/` for repeatable preview checks where Playwright and Chromium are available.
