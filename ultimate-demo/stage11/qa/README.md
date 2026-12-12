# Stage 11 browser validation

Run from a local checkout which includes the full `ultimate-demo/viewer/assets` directory. The scripts start a localhost static server and run the actual Stage 11 menus and renderer. They do not modify health, energy, physics or gameplay state.

Requirements: Node.js 18+, Playwright with Chromium installed, Python 3, and FFmpeg for video only.

```sh
npm install --no-save playwright
npx playwright install chromium
RIFT_QA_OUT=/tmp/rift-qa RIFT_QA_RESULT=1 node ultimate-demo/stage11/qa/journey.cjs
RIFT_QA_OUT=/tmp/rift-demo RIFT_DEMO_QUALITY=1 node ultimate-demo/stage11/qa/demo.cjs
```

- `CHROMIUM` may point to a separately installed Chromium executable. To use a bundled Chromium build with separately shipped SwiftShader libraries, also set `LD_LIBRARY_PATH` to their folder.
- `RIFT_QA_PORT` changes the temporary server port; `RIFT_QA_BASE` can point to an already-running same-origin checkout.
- `RIFT_QA_QUICK=1` limits the journey to a 1280×720 smoke test and one ultimate. Otherwise it checks 1280×720, 1920×1080, and 2560×1440 layouts; all four ultimates; and matching High/Ultra snapshots.
- `RIFT_QA_RESULT=1` leaves a real Quick Battle running until knockout or timer expiry, then validates the result and rematch.
- `RIFT_DEMO_QUALITY=1` adds High and Ultra captures of Mega Barrage. Video captures actual compositor frames with normal countdown and input. The MP4 timeline follows browser timestamps and is encoded at 30 FPS. This is not an FPS measurement. Audio is not captured by this script.
- The validation renderer uses SwiftShader, not a physical GPU. Do not compare its wall-clock FPS directly to a desktop GPU target.
