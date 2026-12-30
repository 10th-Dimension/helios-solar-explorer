# Browser testing

The Playwright suite runs against a local production build. Install dependencies and browser binaries, then build before running it:

```bash
npm ci --strict-peer-deps
npx playwright install --with-deps chromium firefox webkit
npm run build
npm run test:browser
```

The default configuration uses one worker to keep concurrent WebGL scenes from competing for resources. It starts a fresh loopback-only server on port 4173 for every run. If that port is occupied, the suite stops instead of silently reusing a stale preview. Build the source before testing.

For a focused desktop run:

```bash
npm run test:browser -- --project=chromium
```

## Education and navigation checks

Record the revision, device and viewport for each check.

- Exercise the nine reader cards, all 27 questions and 81 individual choices, all 12 optional scene actions and same-reader returns, both credited local Webb images, and open/close from an existing Universe view without unintended travel.
- Exercise the eight planet exteriors across graphics tiers; rotate Jupiter through its longitude seam, change tier and confirm the source mosaic is retained. Do not equate shader detail with new observed data.
- Verify local arrow direction, Shift acceleration only during motion, release of movement keys, Free Roam across the previous boundary, and explicit travel/Orbit recovery. Check Universe Recenter and Wider View with no on-screen +/- controls.
- Open a stellar source record, close or use Escape without changing the scene; on narrow screens scroll Catalog evidence and restore focus. Open and close Catalog while Universe is stationary and during a flight; explicit Travel should still navigate.
- Check compact Travel, Show Info and All Controls at both narrow phone and landscape sizes, plus Catalog search punctuation, galaxy catalog-ID searches, selected-object Science, disabled unsupported no-3D controls, and the black-hole lensing toggle.
- Recheck travel between stars and the planet count for the selected host.

## Covered tasks

- A single rendered canvas, Earth selection, interior layers, evidence disclosure, zoom/rotation and a moving layer leader.
- The nine-story library and complete reading/answer content in the controlled WebGL-fallback DOM. Rendered scene travel is checked separately.
- Optional answer-specific feedback, switching answers, returning to relevant passages and browsing stories without locked progression.
- Lesson dismissal while a pending target is traveling, with the clock held until dismissal and arrival delivered afterward, without a stale interior opening later.
- Catalog-to-exoplanet travel and return Home in the same scene.
- Repeated Sun approaches, wheel departures and SYSTEM returns on desktop and a narrow reduced-motion viewport; the page stays neutral while the Sun remains selected, including after switching to Earth.
- Render diagnostics refresh after repeated long frames using a controlled clock; resource counts and scale cannot remain stale between second boundaries.
- Science-dialog keyboard focus containment and restoration with Escape.
- Manual pause and system reduced motion, retaining deliberate world navigation.
- Controlled WebGL initialization failure, world information and lesson access.
- No-3D reading with optional questions and no unsupported scene travel; Sirius Catalog access without frozen stellar travel.
- Closing/reopening approached exoplanet information while retaining the selected planet, and short-screen Catalog wheel/keyboard scrolling without scrolling the scene.
- A 390×844 layout: AUTO remains selected, lesson/scene switching works, and the page has no horizontal overflow.

Chromium and WebKit run the full suite. The Firefox project runs the lesson, keyboard, narrow-layout and controlled-fallback cases; it excludes the `@webgl` rendering cases because headless Firefox in this environment does not provide WebGL. This is an explicit coverage boundary, not a rendering pass for Firefox. Browser emulation does not reproduce physical phones or every GPU. Chromium uses SwiftShader in this configuration to make rendering available on headless CI; its frame timings are software-renderer diagnostics, not hardware performance claims.

Failures produce local screenshots and traces under ignored `test-results/`; the HTML report is under ignored `playwright-report/`. Inspect them locally:

```bash
npx playwright show-report
npx playwright show-trace test-results/<failed-case>/trace.zip
```

These tasks supplement the deterministic `npm test` checks. They do not exhaust every camera path, establish complete accessibility conformance, validate every scientific statement or prove long-session resource stability. Rendering changes still deserve a visual review of actual captures, and performance changes need before/after measurements on the intended hardware.

The test inventory is not a run receipt. A cloud VM's no-WebGL pass does not establish a 3D-rendering pass. Record the exact commit, projects/scenarios executed and failures or skipped cases; keep reset/device/renderer limits explicit. See [the roadmap verification record](ROADMAP_IMPLEMENTATION.md).
