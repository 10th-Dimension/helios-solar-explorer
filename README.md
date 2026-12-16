# HELIOS 2.0 — Explore the Universe in 3D

**Explore our home system. Learn how we know. Keep going.**

HELIOS started as an interactive Solar System explorer: leave Home at the Sun, orbit the planets, open their interiors and continue into a catalog of nearby stars and confirmed exoplanets. The same scene now takes you out to a searchable **Universe atlas**, where you can fly between galaxies, visit black holes and compare modeled nebulae with telescope observations.

The Solar System, local catalog, science tools and guided lessons are still part of that journey. The controls and scale change as you travel; you don't have to switch apps or start over.

**[Launch Helios](https://helios-solar-explorer.eager-ape-4538.chatgpt.site)** | [Run locally](#run-locally) · [Teacher guide](docs/education/TEACHER_GUIDE.md) · [Changelog](CHANGELOG.md) · **[MIT license](LICENSE)**

![The Sombrero Galaxy in HELIOS, with a dark dust lane crossing its bright center](docs/images/helios-sombrero-close.webp)

*The Sombrero Galaxy is a procedural reconstruction in HELIOS, not a telescope photograph. [Compare it with Webb’s view](https://science.nasa.gov/asset/webb/sombrero-galaxy-nircammiri/).*

## Inside HELIOS 2.0

Open **Universe → Destinations** to visit any of these four places. On a narrow screen, open **Travel** first.

<table>
  <tr>
    <td width="50%" align="center"><strong>Andromeda · M31</strong><br><img src="docs/images/helios-andromeda.webp" alt="Andromeda’s bright central bulge and tilted blue spiral disk" width="100%"></td>
    <td width="50%" align="center"><strong>M87* · Black hole</strong><br><img src="docs/images/helios-m87-star.webp" alt="Light from the disk bends above and below the dark center of M87*" width="100%"></td>
  </tr>
  <tr>
    <td width="50%" align="center"><strong>Cosmic Cliffs</strong><br><img src="docs/images/helios-cosmic-cliffs.webp" alt="Blue haze above a ridge of brown dust in the Cosmic Cliffs model" width="100%"></td>
    <td width="50%" align="center"><strong>Orion Nebula</strong><br><img src="docs/images/helios-orion.webp" alt="A bright stellar nursery surrounded by curved pink and amber clouds in the Orion model" width="100%"></td>
  </tr>
</table>

*Captured in HELIOS with the controls cropped out. These are 3D models. The lensing around M87\* is illustrative.*

- **Trace the light.** At M87\*, switch to **Simple disk (no lensing)**, then **Restore lensing**. Watch what happens to the far side of the disk.
- **Explore a nebula.** Select a labeled destination in **Orbit** or **Free Roam**, or use **Explore nebulae** where available in a host galaxy. At the [Pillars of Creation](docs/PILLARS.md), open **Science & sources** to compare the model with Webb’s infrared image.

## From our Sun to the Universe atlas

| Part of the journey | What carries forward | What the Atlas update adds |
| --- | --- | --- |
| Solar System | The Sun, eight planets, Earth comparisons and interactive interiors. | Earth, Sun and Solar System sit in the same travel controls as the galactic views, so you can come home from the Atlas. |
| Nearby stars and exoplanets | 83 stellar/substellar records, including the Sun, represented by 65 local navigation anchors; 24 curated confirmed exoplanets across nine hosts. | The Local Neighborhood is the stepping stone to the Milky Way. The local catalog remains distinct from the Universe atlas. |
| Distant objects | The original journey went as far as the nearby-star and exoplanet catalog. | Search **61 curated destinations**: 42 galaxy or galaxy-system entries, 13 black holes and six nebula regions. Fly between targets, follow the distance remaining on that leg, or return to the local view you left. |
| Sources and learning | Guided lessons let you test ideas against the scene, inspect evidence and use written alternatives. | Galaxy and nebula reference panels extend the same approach. The Pillars view lets you compare the simulation with a real Webb image and see what the model does not establish. |

## What you can do

- **Explore our home system.** Orbit the Sun and all eight planets, read their stories, inspect their environments, and compare their properties with Earth.
- **Look inside.** Select regions in interactive 3D cutaways and discover the evidence behind interior models.
- **Learn in the same scene.** Guided journeys pair what you see with questions about the evidence behind it. Each stage also has a written alternative. Pause and resume your lesson in the same browser.
- **See how we know.** Inspect sources and distinguish measured properties, inferred models, uncertain claims, unknowns and illustrative visuals.
- **Choose your view.** Adjust graphics quality, hide the HUD, or see Earth's illustrative aurora alongside historical day/night imagery.
- **Use the Science workbench.** Change the catalog epoch, compare sourced moon records, inspect the fitted Sirius relative orbit, play archived SDO observations or record local resource samples.

In **Catalog**, choose **Open source record** to read a preserved stellar record in HELIOS or open an exoplanet’s entry in the NASA Exoplanet Archive.

The original design rule still applies: **the universe is the interface**. Drag to orbit, approach a visible target, select a star by its persistent name or release into six-axis drift without replacing the canvas. Open information when you need it.

Look for NASA's historical day, cloud and night-light Earth imagery, the simulated aurora that appears automatically, Saturn's and Uranus's rings, and the Sun's labeled false-color plasma view. These are sourced or illustrative visualizations, not live views. Interior callouts connect the selected region to its explanation; bodies don't just open a separate fact sheet.

| Solar System | Local Neighborhood and control hub |
| --- | --- |
| ![Planet names and orbit paths around the Sun in the Solar System overview](docs/images/helios-solar-system.webp) | ![Cataloged nearby stars beneath travel, graphics and Orbit / Free Roam controls](docs/images/helios-neighborhood-controls.webp) |

*Actual application captures. Distances and body sizes are transformed for navigation; the Sun uses an illustrative false-color view.*

## Try this first

1. Open **Earth** from the scale controls. **WORLDS** is an alternate route where available.
2. Choose **INTERIOR**. Select a layer to inspect its explanation and scientific evidence.
3. At Home, expand **Show info & controls** if needed and choose **EDUCATION** for a guided journey. Use **CATALOG** to find a nearby star or exoplanet.
4. Choose **Universe → Destinations**, search for **M104**, and orbit Sombrero. Try **Andromeda** next, or choose **Sun** to head home.

The 3D scene needs a modern WebGL-capable browser. Desktop offers the most room for the scene and information panels. On phones, graphics start on **AUTO**, which selects a lower tier for narrow viewports. Written lesson alternatives also support learning without using the canvas.

## Guided learning

Open **Education** to explore a question in the same scene. How do we know what lies inside the Sun? How can we detect a planet around another star? The four guided journeys below are available in the [public app](https://helios-solar-explorer.eager-ape-4538.chatgpt.site/) and in this repository.

| Journey | What you investigate |
| --- | --- |
| Our Solar System | The Sun, eight planets, orbital order and the difference between scientific distance and screen spacing |
| Inside the Sun | Fusion, energy transport and the evidence for solar interior regions |
| Inside the Planets | Rocky and giant-planet interiors, indirect evidence and comparisons with Earth |
| Beyond Our Solar System | Nearby stars, light-years, exoplanet detection and the limits of what we know |

Together, the journeys have **21 stages and 16 knowledge checks**. Our Solar System has nine stages and the other three have four each. Each journey includes four questions.

If 3D initialization fails, **WORLDS** still opens world information, **CATALOG** retains its evidence, and **EDUCATION** exposes each stage's written alternative. Stellar travel is disabled when 3D is unavailable. Written completion stays separate from a visual visit.

The lesson map shows where you are. Minimize the reader to explore and return to the active lesson when you’re ready. Use **View scene / Read lesson** to switch between the object and its explanation, or resize the reader beside the live scene on desktop. On smaller screens, the reader folds away when you travel to a target. **Retry question** resets the current answer; **Retake lesson questions** clears a lesson's answers without erasing the targets you already explored. Completion records participation separately from the number correct. **Teacher tools & retries** can start fresh for the next learner on a shared browser.

Progress stays in local browser storage. There are no student accounts or server-side grades; clearing site storage removes progress. The science registry maps **514 claims to 133 sources**. That is coverage, not a claim that every entry was independently verified.

[Student quick start](docs/education/STUDENT_GUIDE.md) · [Teacher guide and answer key](docs/education/TEACHER_GUIDE.md) · [Feature guide](docs/education/FEATURE_GUIDE.md) · [Printable learning sheet (HTML)](docs/education/learning-sheet.html)

On GitHub, choose **Download raw file**, then open the HTML in your browser to print. In a local clone, open the same file directly.

### Education library preview

I’m expanding Education with standalone stories you can read in any order. The nine stories in this preview range from the Solar System and exoplanets to stars, nebulae, galaxies and black holes. How do you weigh a planet you can’t see? How did a single star help astronomers place Andromeda beyond the Milky Way? Each story explores the observations behind the answer and includes optional questions.

![Nine read-through lessons in the upcoming Helios Education library](docs/images/helios-education.webp)

*Preview of the expanded library. These nine stories are still in development and aren’t included in the public build.*

### Inside Earth and the Sun

| Earth interior | Sun interior |
| :---: | :---: |
| ![Earth cutaway in HELIOS, with the mantle and cores visible](docs/images/earth-interior-capture.webp) | ![Sun interior in HELIOS, with its core and energy-transport regions visible](docs/images/sun-interior-capture.webp) |

*Earth and Sun interiors in HELIOS. The boundaries are simplified teaching models.*

[See Earth’s interior inspector](docs/images/earth-interior.svg) · [See a lesson in progress](docs/images/education-workspace.jpg) · [See the original Solar System overview](docs/images/solar-system-overview.svg)

## Run locally

**You need:** Git, **Node.js 24** (recommended; **22.13.0** is the minimum), npm, and a modern WebGL-capable browser. The whole application runs locally. You do not need an API key, account, database, environment file, or a copy of the author's hosting setup. First install needs internet access; builds can also fetch Google Fonts. Astronomical records and Earth textures are bundled.

```bash
node --version
npm --version
git clone https://github.com/10th-Dimension/helios-solar-explorer.git
cd helios-solar-explorer
npm ci --strict-peer-deps
npm run dev -- --host 127.0.0.1
```

Open the **local URL printed by the terminal**. Keep that terminal running while you use the app. Press **Ctrl+C** there to stop it. The explicit host keeps the dev server accessible only from this machine. Do not open the source files directly as HTML.

### First-run check

1. Wait for the **Home [Our Sun]** scene to draw, then drag to orbit. If the home information is folded, open **Show info & controls**.
2. Open **WORLDS → Earth**, then **INTERIOR**. You should see the cutaway and a panel with selectable layers. Choose **Mantle** and confirm its label and explanation update.
3. Click the **HELIOS** logo to return to the Solar System, then open **EDUCATION**. Choose **Our Solar System** and check that the first stage opens. If 3D is unavailable, use the written route rather than treating it as a successful 3D check.

### Troubleshooting

| What you see | What to do |
| --- | --- |
| `node` or `npm` is not found, or npm reports an unsupported engine | Install a supported Node version, open a fresh terminal, and rerun the version commands above. If Windows PowerShell blocks `npm.ps1`, use `npm.cmd` or Command Prompt; no system policy change is required. |
| Dependency install fails | Start in the repository folder with the checked-in lockfile and a supported Node version. Check the registry connection and read the first npm error. Do not use `--force` or `--legacy-peer-deps` to hide a dependency mismatch. |
| The URL does not open, or the port is in use | Check that the server is still running and open the URL it printed. To pick another development port, stop it and run `npm run dev -- --host 127.0.0.1 --port 5174` (or choose another free port). |
| Blank 3D view, lost WebGL context, or slow motion | Reload once; try a current browser with graphics acceleration enabled, and use **BALANCED** quality if the scene loads but is slow. **WORLDS**, **CATALOG**, and written lesson alternatives remain available without 3D. |
| Controls are hidden or keys do nothing | Restore the HUD with **M**, or use its on-screen restore control. On narrow screens open **Travel** for scale controls. Click back into the scene after using a form field before trying movement keys. |
| A lesson does not resume | Reopen the same browser profile and origin, including the same port. Progress is stored there, not in an account, and clearing site data removes it. |

### Production preview and contributor checks

The production preview is an alternative to the development server, not a second required step. Keep development dependencies installed because they contain Vinext. Stop the dev server first.

```bash
npm run build
npm start -- --hostname 127.0.0.1
```

For source contributions, run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run audit:public` from the repository folder. The test suites cover data and interaction contracts; they are not a substitute for exercising the UI in a browser. The public-file check covers tracked files and is not proof that a checkout contains no secrets.

[Development and verification commands](docs/DEVELOPMENT.md) · [Browser tests](docs/BROWSER_TESTING.md) · [Hosting guidance](docs/education/DEPLOYMENT.md)

## Essential controls

| Action | Control |
| --- | --- |
| Orbit/look | Drag |
| Approach / change view depth | Scroll or pinch |
| Select | Click an object or its name; use WORLDS or CATALOG as alternatives |
| Inspect information | INFO or **I** |
| Open an interior | INTERIOR or **X**, when available |
| Free drift | Release focus, then **W/A/S/D**, **Q/E**; **Shift** accelerates |
| Hide/restore the HUD | HUD control or **M** |
| Pause animated activity | PAUSE MOTION; the system reduced-motion preference is also honored |
| Back out | **Escape** restores a hidden HUD first. Press it again to cancel travel or back out. |
| Return to the Solar System | Click the **HELIOS** logo |

The control hub groups **Earth**, **Sun**, **Solar System**, **Local Neighborhood**, **Milky Way** and **Universe**. On narrower layouts, open **Travel** for those scale buttons. Choose **Orbit** to circle a focus or **Free Roam** to turn in place and drift. `Q` moves down and `E` moves up. The **Quality** and **Hide HUD** options are in the same bar.

Controls depend on the current object and view. After using a form control, click the scene before using movement keys. [The student guide](docs/education/STUDENT_GUIDE.md) explains lesson controls and alternatives.

## The science behind the view

HELIOS combines preserved astronomical records with models designed for navigation and learning. Sources, confidence and verification status are shown separately: a citation does not make every property independently verified.

The **107 local catalog entries** are 83 stellar or substellar records plus 24 curated exoplanets across nine hosts. The 83 records map to 65 selectable local anchors; the eight Solar System planets are separate. The local data also defines 64 external destination records, including nine planetary systems, one binary layout, 16 other multiple-system layouts and 38 single-object reference frames. Those records are not the 61 entries in the Universe atlas. All counts describe this curated snapshot, not a current census.

The stellar source positions use **ICRS J2000.0**. The catalog uses linear motion for its epoch view, and missing motion stays unknown rather than being treated as measured zero. Confirmed planets are distinguished from candidates; inferred radii and different mass estimates aren't treated as direct observations.

Body sizes, spacing, travel times, cutaway boundaries and rendered appearances include illustrative transforms. Planetary phases are not current ephemerides. Historical Earth imagery, procedural auroras and accelerated solar activity are not live feeds. Confirmation of an exoplanet does not imply a photograph of its surface or knowledge of its atmosphere or habitability.

For supported flights, **Model light-years remaining** shows the remaining distance for the current leg. It is not the destination’s catalog distance from Earth. Compare an inferred volume with a real observation in the [Webb Pillars of Creation reference](docs/PILLARS.md); the telescope image does not establish a modeled depth or hidden surfaces.

[Science and data](docs/SCIENCE.md) explains the snapshots, coordinate model and source providers. [The scientific audit](docs/SCIENCE_AUDIT.md) identifies reviewed concepts and unresolved legacy values. [Third-party notices](THIRD_PARTY_NOTICES.md) cover imagery, data, fonts and upstream libraries.

## Practical limitations and next steps

HELIOS is educational software. Interiors are simplified, some multiple-star layouts are schematic, and lighting is approximate. The scene preloads resources; large bundles, dense labels and higher graphics tiers can affect slower devices. Keyboard and accessibility coverage still has gaps; written alternatives are available for the guided lessons.

**My next priority is Education.** I’m building on the original guided journeys with the [topic-based library shown above](#education-library-preview). I want readers to be able to follow a question from the object they see in Helios to the observations that helped answer it.

**After Education, I plan to expand Universe.** As I continue to maintain Helios, I'll add more known galaxies, stars, and other objects in the observable universe, with sources and a clear distinction between observations and models.

Other planned engineering work includes complete target-hardware bottleneck profiling, streaming only if measurements justify it, broader device/accessibility tests and richer sourced system detail. This update does not establish that every individual control or 3D configuration passed. See the [completed roadmap scope](docs/ROADMAP.md), [verification details](docs/ROADMAP_IMPLEMENTATION.md) and [known limitations](docs/education/KNOWN_LIMITATIONS.md).

<a id="sourced-exploration-update"></a>

## Science workbench

Open **SCIENCE** to use the seven-tab workbench:

| Tool | Included now | Boundary |
| --- | --- | --- |
| Epoch & evidence | Julian epochs 1900–2100; missing-motion disclosures | Linear propagation, not a precision ephemeris/covariance solution |
| Major moons | Moon, Europa, Titan and Enceladus facts, radius comparisons and parent navigation | Reference records, not live moon positions or four new globes |
| Nearby systems | Catalog-family navigation and captured TRAPPIST-1/GJ 1132 reference rows | Additional rows are not silently added as spatial destinations |
| Sirius orbit | Published epoch-aware relative B–A sky-plane projection | No invented depth, barycentric motion or uncertainty envelope |
| Observed weather | Four cached SDO/AIA 304 Å images from 10 May 2024, with observation times | Historical false-color imagery, not a live feed or observed 3D aurora |
| Try a prediction | Editable prediction and explanation | Temporary note, not a saved grade/account record |
| Performance | Bounded local resource recording; GPU timing where supported | Diagnostics, not a complete benchmark or streaming implementation |

Planet illumination follows its host; Saturn's displayed ring geometry casts calculated shadows onto its globe. Albedo, ring opacity and display scale remain illustrative.

Use the host spectrum filter in **Catalog** to narrow the results. **Close x** dismisses destination information without moving away from the object; **Info** reopens it. **Back to System** restores the parent view, while **Home** returns to the Sun.

## Build with us

Built with **React, TypeScript, Three.js, Vinext/Vite and Tailwind CSS**. The scene uses one renderer as you switch scales. The underlying astronomical values stay separate from the coordinates and scales used for display.

| What you want to understand | Where to look |
| --- | --- |
| How the app draws and moves | `app/SolarSystemScene.tsx` owns the shared scene. `app/page.tsx` ties together controls, selection and panels. `app/GalaxyDomain.ts` and `app/GalaxyNavigator.tsx` handle the galactic domain and navigation. Start with [Architecture](docs/ARCHITECTURE.md). |
| What is measured, modeled, or illustrative | `app/worlds.ts` describes Solar System objects and interiors; `app/spatial.ts` and `app/cosmicCoordinates.ts` separate astronomical values from render space. `data/` holds the preserved catalog and observation snapshots. Start with [The science behind the view](#the-science-behind-the-view). |
| How lessons and progress work | `app/education.ts` defines the journeys; `app/EducationPanel.tsx` connects reading, scene tasks and questions. Start with [Guided learning](#guided-learning). |
| How the project is built and tested | `scripts/` contains verification suites, `tests/browser/` contains UI tests, and `.github/workflows/verify.yml` describes CI. [package.json](package.json) defines scripts and dependency ranges; [package-lock.json](package-lock.json) pins resolved versions. Start with [Run locally](#run-locally). |

Bug reports, primary-source corrections, performance measurements and focused pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), [lesson contributions](docs/education/CONTRIBUTING_LESSONS.md), or [the issue tracker](https://github.com/10th-Dimension/helios-solar-explorer/issues). Report security problems privately using [SECURITY.md](SECURITY.md).

Built by [10th-Dimension](https://github.com/10th-Dimension), with AI-assisted development. Scientific providers and upstream libraries are credited separately; no affiliation or endorsement is implied.

## License

Original application code and documentation are **[MIT-licensed](LICENSE)**. Third-party imagery, data, fonts and dependencies retain their own terms; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
