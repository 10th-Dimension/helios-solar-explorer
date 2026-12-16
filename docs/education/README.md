# Education in Helios 2.0

Helios keeps the 3D universe as the main interface. Education adds guided questions, explanations and source inspection to the existing scene. Free exploration remains available.

**[Open HELIOS](https://helios-solar-explorer.eager-ape-4538.chatgpt.site/)** and, at Home, expand **Show info & controls** if needed. Choose **EDUCATION** to start a journey. Lessons include explanations, source disclosures, questions and written alternatives; progress stays in your browser.

## Start here

- [Student quick start](STUDENT_GUIDE.md)
- [Education feature guide](FEATURE_GUIDE.md)
- [Teacher getting-started guide and activities](TEACHER_GUIDE.md)
- [Printable learning sheet](learning-sheet.html), which can be opened in a browser and printed without external fonts or scripts
- [Adding or correcting educational content](CONTRIBUTING_LESSONS.md)
- [Known limitations](KNOWN_LIMITATIONS.md)
- [Standalone demo deployment](DEPLOYMENT.md)
- [Original Education 1.0 launch kit](LAUNCH_KIT.md)
- [Release notes](RELEASE_NOTES.md)
- [Education 1.0 validation record](../EDUCATION_VALIDATION.md)
- [Security review](../EDUCATION_SECURITY.md)
- [Scientific provenance](../SCIENCE.md)

## Four guided journeys in the public build

| Lesson | What learners investigate |
| --- | --- |
| Our Solar System | The Sun, all eight planets, orbital order, relative distances and terrestrial versus giant planets |
| Inside the Sun | Fusion in the core, radiative and convective energy transport, and the distinction between observed outer layers and inferred interior structure |
| Inside the Planets | Rocky, gas-giant and ice-giant interiors, comparison with Earth, and evidence used to infer inaccessible regions |
| Beyond Our Solar System | Light-years, stellar classifications, catalog-backed nearby stars, confirmed exoplanets and limits on what detection tells us |

Lessons use the existing travel, interior and comparison controls. Questions give explanations, and the text alternative carries the scientific explanation when a learner cannot use the spatial interaction. Neither an account nor a student profile is required.

The source of truth for lesson wording, destinations and questions is `app/education.ts`. The journeys include 21 stages and 16 questions. The [science registry](../../app/science.ts) covers 514 claims and 133 sources. These figures measure coverage, not independent verification. The [teacher guide](TEACHER_GUIDE.md) explains how to use the activities without treating the renderer's compressed scales as physical measurements.

## Before a classroom session

Run the application and complete the intended lesson on the actual devices and browser used in class. Select a suitable quality tier, check keyboard access and decide whether to use the visual interaction or its text alternative. Use the source disclosures to discuss both evidence and uncertainty. See the [known limitations](KNOWN_LIMITATIONS.md) before planning a classroom session.

## Version context

Education 1.0 first shipped in package/release `1.1.0`. Helios 2.0 retains those guided journeys and adds a lesson map and a way to minimize the reader. The [expanded library preview](../../README.md#education-library-preview) shows nine standalone stories in development. The guides and answer key here cover the public journeys. See the [changelog](../../CHANGELOG.md) for release history.
