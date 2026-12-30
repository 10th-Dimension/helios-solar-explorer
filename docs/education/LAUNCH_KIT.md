# Education 1.0 launch kit (archive)

These original drafts describe Helios before the Universe atlas. See the [current overview](../../README.md) for Helios 2.0 and the [Education guide](README.md#current-reader-guide) for the nine-story reader in this checkout.

Drafts for owner review. These materials have not been posted or sent. Replace any release-candidate wording only after the intended release is approved. Do not insert a demo link until the deployment and URL have actually been verified.

## Short public description

Helios is a 3D cosmic atlas you can explore from the Sun to nearby stars and confirmed exoplanets. Its optional Education mode adds guided journeys, questions and source inspection while keeping the universe on screen.

## Developer description

Helios is an MIT-licensed React/TypeScript application built around one Three.js scene, camera and render loop. Structured lessons reuse its existing travel, comparison and interior controls. Claim-level evidence preserves confidence and source dates, while local lesson progress requires no account or backend. The Education 1.0 candidate includes tests, educator resources and a documented review of security and accessibility limits.

Three.js provides the graphics library. OpenAI Codex was used as an AI-assisted development tool. These credits do not imply endorsement, scientific review or affiliation. External datasets, NASA imagery and upstream packages retain their own rights.

## Education-focused introduction

I built Helios to make exploring space feel connected. You can move between worlds, look inside a planet and keep going toward nearby stars in one scene. Education mode gives that exploration a purpose: four guided lessons, questions with explanations, and sources that show what is measured, modeled or still unknown. Teachers can use the text alternatives and printable activities alongside the 3D view.

## Concise X post

I've been building Helios, an open-source 3D cosmic atlas. The Education 1.0 candidate adds four guided lessons, planet and Sun interiors, nearby-star travel, questions and inspectable sources. Built with Three.js, with Codex helping on development. Source: https://github.com/10th-Dimension/helios-solar-explorer

## Scientific-sourcing follow-up

A convincing picture isn't the same as a measured fact. Helios keeps measured, inferred, uncertain, unknown and illustrative claims separate. Sources and snapshot dates are inspectable. Exoplanet surfaces, interior boundaries and accelerated solar activity are labeled as illustrations, with their limitations visible.

## Captions and alt text for actual screenshots

Use only captures from the candidate application. Check that a screenshot demonstrates the claimed feature before publishing it.

| Scene | Suggested caption | Suggested alt text |
| --- | --- | --- |
| Solar System | Start at Home and follow a guided journey through the Solar System. Distances and sizes are transformed for navigation. | Dark 3D Solar System scene with labeled planets and a compact Education lesson panel beside the active scene. |
| Sun interior | Explore a model of the Sun's interior, then inspect the evidence behind each region. | Modeled Sun cutaway with a selected interior region, its confidence label and an evidence disclosure. |
| Nearby stars | Travel through catalog-backed nearby stellar space and ask what we know about an exoplanet. | Nearby-star scene with persistent star names and a lesson explaining stellar distance and the limits of exoplanet observations. |
| Quiz | Questions explain the science, including why an answer is wrong. | Education question with selectable answers and a text explanation of the submitted answer. |

If a capture differs from this composition, write alt text for the actual image rather than copying the table unchanged. Avoid describing color as the only identifier.

## 25-second demonstration storyboard

| Time | Picture/action | On-screen text or narration |
| --- | --- | --- |
| 0–4 s | Actual free-exploration Solar System capture; select Education | “Explore first. Ask better questions.” |
| 4–9 s | Open Our Solar System and travel using its stage control | “Four guided journeys in the same 3D scene.” |
| 9–14 s | Open a Sun or planet interior and select a region | “Observed evidence. Inferred structure. Visible uncertainty.” |
| 14–18 s | Open a source disclosure; show source and date | “Inspect the evidence behind a claim.” |
| 18–22 s | Show a question and its feedback, then a nearby-star scene | “Learn by exploring, with a text alternative.” |
| 22–25 s | Return Home and show the real repository title | “Helios Education 1.0 · open source · release candidate” |

Use actual application footage and visible cursor actions. Record at a stable frame rate on the intended device; edit for clarity without implying unmeasured performance. Use silence, original audio or music with documented redistribution rights. Do not include or redistribute the original Interstellar soundtrack. No demonstration video file is claimed by this storyboard.

## Teacher outreach draft

Hello,

I'm developing Helios, an open-source 3D astronomy explorer, and I've prepared an Education 1.0 candidate for feedback. It includes four guided lessons about the Solar System, the Sun, planetary interiors and nearby stars/exoplanets. Learners can inspect sources and confidence labels, answer questions and use text alternatives when the spatial interaction isn't suitable.

I would value feedback on whether the explanations and activities fit your students, and on the practical accessibility and device limitations you encounter. It is not curriculum-certified, and I don't want to overstate what the current testing establishes. Teacher/student guides, limitations and source notes are included in the repository.

The application does not require student accounts or collect a class roster. If you choose to review it, please use the source repository and the approved candidate instructions. Thank you for considering it.

## Publication checklist

- Verify the exact feature branch, approved release and any intended demo URL.
- Review the current validation and security findings.
- Capture the actual application and check alt text.
- Retain data/image/library attribution; verify any audio license.
- Have the owner approve the posts and messages. Do not auto-post these drafts.
