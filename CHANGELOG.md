# Changelog

## v2.0.0 - Helios Universe exploration

These changes build on the sourced exploration and interaction updates already in the repository. The earlier work is recorded below in its original development order.

### Added

- Connect the Solar System and nearby stars to a searchable Universe atlas with 42 galaxies and galaxy systems, 13 black hole entries and six modeled nebula regions. Follow named flights and return to the local view you left when you opened Universe.
- Add illustrative black hole lensing with an option to show a simple disk. Name the starting point in **Model light-years remaining** on supported flights, separately from the destination’s catalog distance.
- Show credited telescope previews in **Science & sources**, including Webb’s Pillars of Creation composite. The 3D clouds use those observations as references; their depth and unseen surfaces are modeled.

### Changed and fixed

- Group Earth, Sun, Solar System, Local Neighborhood, Milky Way and Universe under scale travel. Make **Orbit** and **Free Roam** available in both local and Universe views. On narrower layouts, put the scale buttons under **Travel**.
- Release the old orbit pivot when zooming out of a focused object. Keep the view in place during the handoff so the next drag looks around instead of circling the object you left. **Esc** restores a hidden HUD before it can cancel a trip or back out.
- Add a lesson map, a minimize control and an explicit return to reading in Education. Keep the existing four journeys, written alternatives and progress saved in the browser.
- Refresh the README with real application captures of Sombrero, the Solar System, the local star field and controls, and the Education library. Link the credited Webb comparison separately.

## Before v2.0.0 — Sourced exploration and interaction reliability

These changes were developed while the package still reported 1.1.2. The original 1.1.2 tag predates this work.

### Roadmap implementation

- Add four agency-sourced major-moon reference records, radius comparisons and parent navigation; captured TRAPPIST-1/GJ 1132 archive rows remain reference-only.
- Add 24-result Catalog pages and spatial-bin label overlap lookup. This is not full virtualization or a measured FPS improvement.
- Add a controlled Julian epoch, component-wise missing-motion disclosures and a temporary predict/inspect/explain workbench.
- Replace Sirius's fixed companion layout with a published relative B–A fit and epoch-aware J2000 sky-plane projection, retaining uncertainty and missing covariance/depth/barycenter limits.
- Add host-directed planet illumination and calculated Saturn ring-to-globe shadows. Appearance and opacity remain illustrative.
- Bundle four hashed historical SDO/AIA 304 Å visualization frames with actual observation timestamps and provenance, manual stepping and explicit playback.
- Add bounded local resource recording and optional nonblocking GPU timing. Full bottleneck profiling, RTX 4050 measurements, streaming and extended leak qualification remain unfinished.

### Interaction fixes

- Repair Catalog's collapsed results and scroll trap, native keyboard scrolling and misleading one-page pagination.
- Close Catalog with Escape from its controls, restore focus and isolate its keys from scene movement; make hidden HUD/overlay controls inert.
- Add accessible Close/Info controls after approaching planets or stellar members, preserving the approached view. Keep Back to System/Home distinct and short-screen actions reachable.
- Filter planets by host-star spectrum and include missing companion spectral groups; label the filter truthfully.
- Cancel unavailable stellar/approach requests from Education, Catalog, Science and central navigation after WebGL failure. Ignore late callbacks rather than inventing an arrival or freezing the initial distance/countdown.
- Expose full written alternatives and a visible reading/footer route in no-3D mode, retaining explicit participation and question gates.
- Preserve the already merged dismissal/modal/blur/stale-focus fixes from #29/#30; those are not newly attributed to this update.

### Verification

- Expand deterministic coverage to 13 suites, plus typecheck, lint and production build. Saved review evidence includes 64 real system arrivals, 24 planet approach cycles, nine Solar-world workflows and 32 layer selections.
- Other variants use isolated components/controlled handlers. A cloud VM retested the no-3D repair; real-3D/device, reset, screen-reader and long-session coverage remain limited. Do not describe this as every button tested live. See [the verification record](docs/ROADMAP_IMPLEMENTATION.md).

### Project overview and browser verification

- Lead the README with exploration, interiors, guided lessons and an actual application capture; move maintenance details into linked development documentation.
- Align page/share descriptions with the Solar System, nearby stars, curated exoplanets and lessons. Clarify first-release wording and CI audit thresholds.
- Add a pinned local Playwright browser suite for desktop interaction, lesson completion/persistence, fallback, reduced motion and a narrow-layout AUTO check.
- Format the existing scene/page/lesson components for reviewability; retain renderer ownership, scientific records and mobile graphics policy.
- Document the currently reported moderate minimatch/toolchain advisory and why an incompatible major override is not forced. See the dated maintenance review.

## Changes after v1.1.2 — Interaction fixes (2026-11-01)

These fixes were merged after the v1.1.2 tag; the package version remains 1.1.2. Existing release tags retain their original snapshots.

- [#29](https://github.com/10th-Dimension/helios-solar-explorer/pull/29): cancel pending Education target actions when the lesson is dismissed, preventing a late interior or comparison from opening.
- [#29](https://github.com/10th-Dimension/helios-solar-explorer/pull/29): isolate scene movement from modal dialogs and editable controls, including clearing held movement when a modal opens.
- [#30](https://github.com/10th-Dimension/helios-solar-explorer/pull/30): recover readable world information after WebGL initialization failure, clear stale local focus during stellar departure, and release movement keys and Shift on window blur.

## v1.1.2 — Coordinated dependency maintenance

- Update Vinext to 1.3.1, React DOM types to 19.3.0, and Three.js to 0.186.1 with matching 0.186.0 type definitions. Group future Three.js/runtime type updates for coordinated review.
- Retain TypeScript 5.9.3: the combined TypeScript 7 candidate fails strict dependency resolution because current typescript-eslint peers require TypeScript below 6.1.0. The TypeScript 7 proposal [#25](https://github.com/10th-Dimension/helios-solar-explorer/pull/25) and ESLint 10 proposal [#14](https://github.com/10th-Dimension/helios-solar-explorer/pull/14) were subsequently closed unmerged on 2026-10-31. Both upgrades remain deferred until compatible tooling passes verification.
- Preserve the existing application, scientific content, public Site identity and released v1.1.1 tag. The combined dependency set passed both Node/npm CI environments and the hosting Worker build, then deployed to the same public Site as Version 21. Bounded live checks covered rendered overview, planetary interior callouts and Education resume/answer/retry.
- Align the README with the live Site, document current dependency versions and held upgrades, correct the historical Education version wording, and finalize package/release metadata as 1.1.2. No application or dependency changes are introduced by this documentation/release step.

## v1.1.1 — Interaction fixes and dependency maintenance

Includes the resizable Education reader and retries added after v1.1.0, readable evidence panels, coordinated framework maintenance, npm 10 compatibility, planetary layer callouts and the build updates below. The v1.1.0 tag remains unchanged.

### coordinated build updates and planetary interior labels

- Update the pinned checkout/setup-node actions to 7.0.1/7.1.0 and Tailwind/PostCSS together to 4.3.3. Retain both Node/npm verification environments, strict dependency checks, read-only CI permissions and disabled credential persistence.
- Move planetary layer names and explanations to the side inspector, with a thin screen-space leader and marker attached to the selected region. The callout is present on opening and follows rotation/zoom without covering the planet with a text box. Planet names, the Sun's labels, layer values and scientific content stay unchanged.
- Increase orbit-line opacity slightly in the Solar System and destination systems while preserving their existing focus/travel fades and orbital geometry.
- Hide decorative selection rings consistently across planets, stars and destination objects. Keep physical Saturn/Uranus rings, orbital paths, object names, picking and selection controls.
- Group future Tailwind/PostCSS updates and the two build-action updates so each related pair is reviewed together. ESLint 10 remains on hold for its separate unsupported-peer issue.

### npm 10 clean-install repair

- Replace the deeply nested Vinext override with a direct, version-scoped `satori@0.33.5` override to patched fflate 0.7.5. This preserves the security fix while allowing clean installs under npm 10.9.2 as well as npm 11.17.0; unrelated fflate 0.8.3 consumers stay unchanged.
- Pin and print npm versions in CI alongside Node 22.13.0 and Node 24. Disable matrix fail-fast so one failure does not cancel the other environment's verification.
- Retain strict peer checks, the full dependency-tree check, all application/science suites and secret scanning. The earlier merged Node 22 types and React build plugin updates remain included; ESLint 10 stays deferred for its documented unsupported peers.

### development dependency maintenance

- Update the React build plugin from 6.0.2 to 6.1.2 and Node 22 type definitions from 22.19.19 to 22.20.5, retaining Node 22 support instead of adopting Node 26 types.
- Validate clean installs with strict peer dependencies and inspect the full dependency tree. Run the verification workflow on both the minimum supported Node 22.13.0 and Node 24.
- Defer ESLint 10: the current Next configuration includes import, accessibility and React plugins whose published peer ranges stop at ESLint 9. A passing ordinary install/lint run does not resolve that dependency incompatibility.
- Hosted Site, application modules, scientific content and release tags are unchanged by this repository-only maintenance.

### coordinated framework maintenance

- Update Vinext to 1.3.0 together with @vitejs/plugin-rsc 0.5.38; Vinext's App Router requires plugin-rsc 0.5.37 or newer.
- Override only Vinext's Satori dependency path to patched fflate 0.7.5, resolving GHSA-px8p-9vwx-vf98 without downgrading the framework. Remove the obsolete image-size override because Vinext 1.3.0 no longer depends on it.
- Group future Vinext and plugin-rsc Dependabot updates so the framework pair is tested together. Application features, scientific snapshots and the v1.1.0 release tag are unchanged.

### resizable lessons, retries and evidence layout repair

- Add a draggable, keyboard-accessible lesson divider with a local width preference and bounded scene/reader sizes.
- Add Retry question and Retake lesson questions, unlimited optional retries, continued progression after incorrect attempts and completion accuracy separate from participation.
- Add shared-browser teacher reset guidance and keep fresh-learner progress clearing confirmed.
- Restrict layer/environment row grid rules to direct children so nested scientific evidence stays in a readable document flow. Isolate badges and remove nested evidence scrolling in information drawers.
- Preserve scientific values, source confidence/provenance, four lessons,21stages,16questions and one renderer/canvas. The published v1.1.0 tag remains the earlier release snapshot; these changes are a subsequent main/Site update.

## v1.1.0 — Helios Education 1.0

- Public live Site: https://helios-solar-explorer.eager-ape-4538.chatgpt.site/ . Education 1.0 was first deployed with owner approval after PR #15; this release adds the learning workspace redesign.
- Replace the narrow lesson sidebar with a spacious two-column library and a wider reading workspace beside the existing scene.
- Keep navigation visible in a persistent footer, enlarge reading/quiz controls, remove nested source scrolling and explain disabled progression.
- Add View scene / Read lesson switching, including automatic scene reveal on small-screen target navigation.
- Close conflicting Catalog/Worlds overlays, reset only the lesson reading scroll on stage changes, and cancel pending confirmation with Escape before exiting Education.
- Retain all four lessons, 21 stages, 16 questions, written alternatives, source disclosures, local progress and existing scientific snapshots.
- Add the public live link, full lesson inventory, educator links and release verification notes. Independent classroom certification and broad device/assistive-technology acceptance remain outside this release's evidence.

## Education 1.0 release candidate — 1.1.0-rc.1

- Four optional guided journeys in the existing scene, with 21 stages, 16 knowledge checks, real target/layer/comparison gates and equivalent written alternatives.
- Versioned local progress, pause/resume, safe replacement/restart, completion feedback and deletion controls without accounts or student tracking.
- Central scientific claims/sources, separate confidence and verification states, transparent dates and compact evidence disclosures for facts, interiors, catalog data and lessons.
- Source audit retains known scalar/date/definition discrepancies and original raw snapshots rather than silently changing scientific data.
- Native modal focus behavior, hidden-panel inertness, form-key isolation, readable education styles and pause-motion/reduced-motion support.
- Patched the inherited image parser using a scoped override and updated compatible Zod; full audit currently reports zero findings. This is not a server security certification.
- Teacher/student/contributor guides, printable worksheet, source audit, staging guidance, launch drafts and release materials. Production hosting is untouched and no public Education demo has been published.

This records features added to Helios and changes to the public project. Earlier development milestones are summarized here because the public repository begins with the complete application snapshot rather than its original development history.

## Documentation clarification — 2026-10-23

- Explain that the complete application runs independently of ChatGPT Sites; no missing hosting files or private notes are needed.
- Clarify Catalog versus Solar System counts, destination types, prerelease status and the package version.
- Document safe loopback-only production preview, development-dependency requirements, keyboard focus and the absence of an automatic hosting pipeline.
- Explain proposed dependency updates versus the default branch, coordinated React updates and the limits of a green verification badge.
- Review local links, commands, feature counts, attribution boundaries and completed-versus-planned features. No application logic, scientific values or dependencies change in this documentation update.

## v1.0.0-source.1 — first public source release (2026-10-23)

- MIT license for original code/documentation, standalone build configuration, contributor/security guidance, source credits, roadmap and public-file/secret audit tooling.
- Includes the complete application: Solar System exploration, planetary interiors, nearby stars, confirmed exoplanets, auroras, persistent names and smooth wheel zoom. Only the author's deployment-specific settings and internal development notes are excluded; neither is needed to run or modify Helios.
- The release is marked as a prerelease, with known dependency findings documented in the audit report. The package version is `1.0.0`; the published source tag is `v1.0.0-source.1`.

## Home and smoother zoom — 2026-10-23

- Display Home [Our Sun], retaining Sol/The Sun aliases and unchanged internal identity.
- Ease bounded wheel slices through the existing loop, cancel obsolete tails and retain native touch/reduced-motion handling.
- Stop label-slot evaluation at the first nonoverlapping candidate. The measured layout CPU improvement is a microbenchmark, not a measured frame-rate gain.

## Persistent star names — 2026-10-23

- Replace four-desktop/two-mobile name caps with small clickable labels for every visible local anchor.
- Add deterministic offsets, leaders and stable astronomical anchors; off-screen/behind-camera culling remains.

## Earth aurora repair — 2026-10-22

- Replace diffuse green patches with interrupted folded altitude curtains, fine rays and a softer red upper tail.
- Add persistent AURORA toggle and polar-night view with restore behavior.
- Remove Earth's artificial outline and external blue halo. Preserve other worlds' atmospheres and physical rings.

## Cosmic expansion and realism — 2026-10-22

- Expand to 83 stellar/substellar records, 65 navigation anchors, 64 external destinations and 24 confirmed planets across nine hosts.
- Add white/brown-dwarf classifications, component policies, fixed-epoch linear motion and retained raw source responses.
- Correct mass versus minimum-mass provenance and inferred radii; exclude controversial Tau Ceti rows.
- Add J2000 body attitudes, signed spin, aligned ring planes and shared Solar/stellar-frame reconciliation.
- Add historical NASA day/night/cloud imagery, illumination-aware cities, class materials, procedural activity and quality tiers.
- Keep procedural solar active regions local to the Sun, rather than synchronizing unrelated catalog stars.

## Seamless exploration — 2026-08-24

- Explore/Catalog overlays, source-linked search and generic destination architecture.
- Sirius A/B companion inspection alongside the existing Proxima planetary system.
- Render-only floating origin, deterministic labels and explicit epoch policy.

## Local cosmic atlas and planetary control — 2026-08-23 to 2026-08-24

- Continuous Solar-to-stellar navigation, catalog-backed nearby directions and Proxima b/d arrival/inspection.
- Single-scene approach, orbit, drift/refocus, information-on-demand, HUD hiding and interactive 3D interiors.
- Preserve Sun/eight-planet stories, environments, comparisons, confidence and scientific/render separation from the original Solar System foundation.
