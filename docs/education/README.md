# Education in Helios 2.0

## Current reader guide

1. Open **EDUCATION** from the existing scene. On desktop, expand **Show Info** (in Universe: **Show info & controls**) if needed. On a phone, open **All Controls**. Opening Education leaves that scene in place.
2. Choose any of the nine stories listed in the [main overview](../../README.md#education-nine-independent-stories). Each story stands alone; its three sections and references are readable immediately.
3. Open a **Take me there** button to visit a relevant object or layer. Use **Show current view** to reveal the scene and **Read lesson** to return to the story. Under limited WebGL capability the complete text and questions still work, without unavailable travel controls.
4. Under **Check your reasoning**, select any answer in any order. Feedback explains that choice, whether correct or not. Change it freely and choose **Revisit** to return to the relevant section.
5. **All lessons** or **Back to the lesson library** returns to the cards. **Minimize** temporarily folds Education away; **Expand education** restores it. **Exit** closes Education. Escape first restores the reading view or expands a minimized panel when applicable.
6. In the newborn-star story, expand the optional **Webb image** panels to see the Pillars of Creation and Cosmic Cliffs. Each **Photo credits** disclosure names the original credited image and its separate reuse terms.

The reader contains nine stories, 27 sections, 27 optional questions (Foundation, Application and Challenge), and 12 links into the existing scene. There are no staged completion gates, gradebook, learner account or automatic saved lesson attempt. Earlier browser records are left alone but do not reopen the old interface. The main text is the nonvisual route, not a separate task to complete.

Before teaching, try the lesson on your actual devices, read the reference material, and ask learners what the observations establish and what remains uncertain. Do not require them to measure the compressed 3D model or operate it to answer a question. See [limitations](KNOWN_LIMITATIONS.md), [scientific provenance](../SCIENCE.md), and [adding or correcting stories](CONTRIBUTING_LESSONS.md#current-reading-library).

## Archived four-journey classroom materials

The following historical guide and worksheets refer to Education 1.0 and the pre-reader Helios 2.0 interface. The controls, answer key, stage counts and progress behavior below do not describe this checkout.

Helios keeps the 3D universe as the main interface. Education adds guided questions, explanations and source inspection to the existing scene. Free exploration remains available.

In the earlier hosted build, at Home, learners expanded **Show info & controls** and chose **EDUCATION** to start a guided journey. That implementation included saved progress and stage gates.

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

## Four guided journeys in the historical build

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

Education 1.0 first shipped in package/release `1.1.0`. The earlier Helios 2.0 revision retained those guided journeys and added a lesson map and reader minimize control. The independent stories in this checkout replace that active interface; all historical guides, worksheet and answer key below remain available only as archived material. See the [changelog](../../CHANGELOG.md) for release history.
