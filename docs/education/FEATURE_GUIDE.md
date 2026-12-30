# Education feature guide

> **Archived: four-journey classroom version.** These instructions describe the retired classroom interface. See the [current nine-story Education guide](../../README.md#education-nine-independent-stories).

## A companion to exploration

At Home, expand **Show info & controls** if needed and choose **EDUCATION**. From Universe, opening Education returns you to your saved Solar System or local view. The lesson library explains the four journeys and their learning objectives. Starting a lesson opens a compact panel alongside the existing scene; it does not create another renderer or replace the universe.

There are 21 stages across four lessons: nine in Our Solar System and four each in Inside the Sun, Inside the Planets and Beyond Our Solar System. Sixteen questions give immediate explanations and allow a learner to retry. This is guided learning rather than a timed exam or competitive score system.

## Completing a stage

A stage contains a target, an instruction, a concise explanation, scientific evidence and, where appropriate, a knowledge check. Its scene button uses the existing travel/inspection controls. Interior stages target a particular modeled layer, and the planet-comparison stage opens the existing Earth comparison.

The stage records reaching its scene target. It can also be completed through **Read a nonvisual alternative** followed by **Use this alternative for this stage**. The alternative provides the relevant information in text; it is not an empty bypass. A question requires a valid answer attempt before **Next stage** becomes available, but incorrect answers do not lock the learner in place. Feedback explains the answer. **Retry question** clears only that answer, and retries are unlimited.

Use **Previous** to revisit an earlier stage. On the final stage, **Complete lesson** records completion and summarizes the objectives. You can restart or choose another lesson.

Completion records participation separately from accuracy. The summary reports how many answers were correct. **Retake lesson questions** clears all answers for the current lesson and starts its questions again while preserving scene visits/written alternatives. **Restart lesson from beginning** starts a fresh lesson route. **Teacher tools & retries** also offers a confirmed fresh start for the next learner, clearing this browser’s saved progress rather than a school account.

On desktop, drag the reader’s left divider to resize it. Focus the divider and use Left/Right to adjust, Home/End for its limits, or Enter/double-click for the default. The browser remembers the preferred width; window resizing keeps a usable scene. Mobile uses the full-width reader and View scene / Read lesson instead of a tiny split.

## Pause, resume and recover

- **Minimize** folds the reader away while you explore. Use the lesson map to see your place in the journey.
- **Pause lesson** keeps the lesson at its current stage while allowing exploration.
- **Resume lesson** continues an unfinished saved attempt. The library's **Resume** control has the same purpose; **Review completion** opens the summary when the current attempt is already complete.
- **Lesson library** returns to the lesson list without deleting the current progress.
- **EXIT** or Escape pauses and closes Education. Normal world, interior, catalog, aurora and quality controls remain available.
- **HOME** or **SYSTEM** recovers the normal spatial frame; lesson progress does not depend on keeping the camera in one place.
- **Delete saved lesson progress** asks for confirmation before resetting the browser-local record.

The saved record keeps **one current lesson**: lesson/stage IDs, selected answers and interaction/alternative completion, plus completed lesson IDs. Starting or restarting a lesson replaces the current lesson attempt; it does not retain a separate unfinished attempt for every lesson. When this would discard nonempty unfinished progress, the panel asks you to choose **Start and replace current progress** or **Keep current lesson**. Previously completed lesson markers remain until progress is cleared. The record contains no student name, roster, date-based activity log or remote account. Stored content is versioned and validated when read. Blocked or unavailable storage is reported in the panel, and the current in-memory lesson remains usable.

## Evidence and confidence

Scientific evidence disclosures connect educational claims to centralized references. They show the individual claim's confidence, source and relevant dates/limitations. A shared story, cutaway or catalog panel may combine different confidence levels; a single “measured” badge must not be read as certifying every statement or pixel.

The raw astronomical snapshots remain preserved. Catalog retrieval, reference coordinate epoch, publication date and observation date have different meanings. The application does not refresh the astronomical data when a lesson starts.

## Accessible use

The questions use labeled radio controls, and answers have textual feedback. Lesson headings receive focus on meaningful stage changes. The written alternative carries the learning content without requiring visual interpretation or pointer targeting inside the canvas. **PAUSE MOTION** freezes automatic visual animation while leaving manual travel available. The scene animation clock also implements the operating system's reduced-motion preference; system-preference visual acceptance is distinct from testing the manual pause control.

These are implementation features, not a blanket accessibility certification. See [known limitations](KNOWN_LIMITATIONS.md) and the [candidate validation report](../EDUCATION_VALIDATION.md) for exact keyboard, assistive-technology, viewport and motion checks.
