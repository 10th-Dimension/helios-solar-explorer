# Architecture and invariants

## Persistent spatial ownership

`SolarSystemScene.tsx` owns one Three.js renderer, scene, perspective camera, OrbitControls instance, RAF loop and canvas. Solar, stellar and destination groups share this lifecycle. Mode changes and information panels are React state/overlays, not new universes. Cleanup removes listeners/observers and disposes GPU resources.

`page.tsx` owns selection, arrival, travel requests, Catalog, information and interior state. Object selection does not automatically open a large information drawer. The scene communicates compact state, not per-frame React renders.

Renderer initialization failure is an explicit capability state. It invalidates pending stellar/approach/lesson requests and guards late callbacks. Catalog evidence and world information remain readable; unsupported travel is disabled. Education offers its written route without manufacturing observed arrival. Closing destination information only changes information visibility, not camera/selection state.

## Scientific versus render space

`spatial.ts` separates actual AU values from render radii/orbits. `stellar.ts` preserves ICRS J2000 catalog astrometry, derives linear-motion Cartesian positions at the selected epoch, then applies a separate Y-up compressed render transform. `cosmicCoordinates.ts` shifts only disposable render coordinates, camera and target during floating-origin rebasing. Scientific records never move with the origin.

Solar bodies use J2000 ecliptic pole frames. The Solar parent rotates by the J2000 obliquity to meet the shared stellar ICRS frame. Do not apply obliquity twice. Hierarchy: orbit position → pole frame → spinning surface. Rings/clouds/auroras inherit the pole; pedagogical interiors and selection annotations are separate.

## Generic destinations

`destinationSystems.ts` supplies data records with host, anchor, system-local AU quantities, render geometry, selection intent and provenance. The renderer iterates this shared contract instead of adding one branch per star. Scientific planetary orbital quantities remain distinct from illustrative phases/spacing. Unfitted companions use disclosed schematic layouts, not fabricated measured orbits.

## Materials and interaction

Materials share scene lighting and bounded activity envelopes. Earth day/night UVs stay registered. Auroral curtains use existing-loop animation and bounded geometry LODs. Quality changes reuse renderer ownership. Persistent stellar names retain every visible candidate; deterministic offsets reduce crowding without changing astronomical anchors. Wheel deltas ease through the existing loop into the original controls path; reduced-motion bypasses easing.

## Standalone development and hosting

The repository includes the complete application and a standalone `vite.config.ts` using Vinext and Tailwind/PostCSS. `npm run dev` runs it locally; `npm run build` and `npm start -- --hostname 127.0.0.1` provide a local production-build preview. Keep development dependencies installed because they include Vinext.

No ChatGPT account, Sites project, original deployment manifest, database binding or environment file is required. The author's separately hosted copy uses deployment settings outside this portable configuration. Nothing needed to run the application is withheld. This repository has no automatic deployment pipeline or hosting-layer authentication; self-hosting requires a separate provider-specific configuration and security review.

## Education and evidence

`science.ts` derives a claim graph from preserved records and central references. Confidence, verification status and source dates are separate. `SourceInspector` uses native disclosures without fetching scientific data during browsing.

`education.ts` holds four lesson definitions and a pure reducer with versioned, validated persistence. `EducationPanel` owns the accessible UI, local-only storage and observed-target gates. Its navigation adapter in page.tsx reuses ordinary travel/interior/comparison requests, applies layers after actual arrival and never creates a renderer. Explicit written alternatives support learning without the canvas.

`AccessibleDialog` uses native focus containment, inert background and focus restoration. Hidden drawers are inert; form/panel keys do not trigger scene shortcuts. An animation clock honors system reduced motion and PAUSE MOTION while retaining manual navigation. Low-frequency DOM diagnostics report render resources and bounded frame samples; they are not remote analytics or a GPU benchmark.

## Science workbench modules

`ScienceTools.tsx` composes reference-only major-moon/nearby-archive records, controlled epochs, the Sirius relative fit, observed-weather playback, a temporary prediction note and local performance recording. `siriusOrbit.ts` supplies a disclosed J2000 sky projection; `lightingGeometry.ts` keeps illumination/ring math independent of render-origin translation. `gpuTiming.ts` bounds asynchronous queries and disposes them. `catalogWindow.ts` handles page-local selection without removing underlying records; `stellarLabels.ts` uses spatial bins for overlap lookup.

`observedWeather.ts` validates the bundled frame manifest. `WeatherPlayback` plays only actual saved frames, with explicit observation timestamps and missing-frame behavior; it does not drive procedural aurora or pretend that gaps are observations. See [the scientific boundaries](ROADMAP_IMPLEMENTATION.md).

## Verification boundaries

Source/data tests establish deterministic invariants, not visual quality. Production build establishes compilation, not runtime correctness. The automated [browser suite](BROWSER_TESTING.md) checks the exercised interaction paths, including lesson persistence, fallback and reduced motion. It establishes only those paths. CPU label-layout measurements are not FPS/GPU benchmarks. Sustained performance, long-session memory behavior and broad accessibility coverage remain future work.

## From a local scene to the atlas

[SolarSystemScene](../app/SolarSystemScene.tsx) owns the renderer. [GalaxyDomain](../app/GalaxyDomain.ts) handles the atlas, with camera handoff and motion in [cosmicJourney](../app/cosmicJourney.ts). [GalaxyNavigator](../app/GalaxyNavigator.tsx) connects destination controls to that scene.

Scientific coordinates and visual spacing have separate roles. Keep source data in [the catalogues](../data/) and test visual navigation and return paths in [the browser suite](../tests/browser/).
