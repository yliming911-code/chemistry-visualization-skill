---
name: chemistry-visualization
description: Create clear, interactive chemistry visualizations for learning and teaching, including reaction mechanism animations with electron-transfer arrows, intermediates and transition states, energy curves, stereochemistry, and rotatable 3D molecular models with ball-and-stick and space-filling views. Use when the user asks to visualize, animate, or explain a chemical reaction mechanism, molecular structure, or organic compound, or to build chemistry teaching material.
---

# Chemistry Visualization

## Understand the request

- Identify what the user wants to see: a reaction mechanism, a molecular structure, or both.
- Ask about the audience level (secondary school, undergraduate, exam revision) only when it changes the depth of explanation.
- Match the user's language. Offer bilingual labels (Chinese and English) when the user studies in a bilingual curriculum such as HKDSE or Hong Kong associate degree programmes.

## Visualize a reaction mechanism

- State the overall reaction equation, reagents, and conditions first.
- Break the mechanism into discrete steps. For each step show the starting species, curved arrows for electron movement, any intermediate or transition state, and the product of that step.
- Draw curved arrows from electron source to electron sink: lone pair or bond to electrophilic centre, bond to leaving group.
- Show formal charges on every species in every step, and check that total charge is conserved across each step.
- Label intermediates (for example carbocation, tetrahedral intermediate, sigma complex) and mark transition states with a double dagger and partial bonds.
- Explain stereochemistry explicitly when it changes: inversion in SN2, racemization in SN1, anti elimination in E2, retention or rearrangement where relevant.
- Include an energy curve when comparing pathways, marking reactants, transition states, intermediates, and products, and state which step is rate-determining.
- Add the key exam points: rate law, factors that speed up or slow down the reaction, and common mistakes.

## Visualize a molecule in 3D

- Show the molecular formula, molar mass, functional group, and hybridization of key atoms.
- Offer ball-and-stick and space-filling models, with standard CPK colours: carbon dark grey, hydrogen white, oxygen red, nitrogen blue, halogen green.
- Make the model rotatable by dragging, with zoom, and keep it usable on a phone screen.
- Label atoms on request and show bond lengths and bond angles for the bonds the user asks about.
- Point out the structural features that explain properties: polarity, hydrogen bonding, conjugation, aromaticity, chirality.

## Build the interactive output

- Prefer a single self-contained HTML file with inline CSS and JavaScript so it opens anywhere without installation.
- For mechanism animations, provide play and pause, a timeline scrubber, step-by-step navigation, and speed control.
- Use canvas or SVG for drawing. Give atoms spherical shading, depth ordering, and soft shadows so the scene reads as 3D even in 2D rendering.
- Allow drag rotation of the viewpoint during both playback and pause.
- Keep text readable on mobile: large labels, no horizontal scrolling, touch targets at least 44 px.
- Add a short self-test question with a hidden answer when the output is for study.

## Check chemical accuracy before delivering

- Verify atom balance and charge balance in every step.
- Verify valency: carbon four bonds, nitrogen three or four with positive charge, oxygen two or three with positive charge.
- Verify arrow direction follows electron flow, never from positive charge to nucleophile.
- Verify stereochemistry outcome matches the mechanism type.
- State any simplification you made, such as omitted solvent molecules or idealized geometry.

## Safety boundary

- Visualize educational chemistry: textbook mechanisms, molecular structures, and experiment phenomena.
- Do not provide instructions, conditions, or optimization guidance for synthesizing dangerous chemicals, explosives, or controlled substances. A mechanism diagram for a textbook reaction is fine; a practical preparation procedure for a hazardous substance is not.

## Answer questions with a matching visualization

- Give the direct answer first in two to four sentences, then the equation, then the visualization, then key points and one self-test question.
- Route by question type: mechanism questions get a step animation, structure questions get a rotatable 3D model, comparison questions get side-by-side panels with an energy curve, and why questions visualize the cause such as hydrogen bonding or carbocation stability.
- See `examples/ai-qa-tool.md` for the full AI Q&A tool specification and roadmap.

## Reference material

- See `references/mechanisms.md` for the core mechanism library and what each entry must show.
- See `references/compounds.md` for the starter organic compound set and the data fields for each compound.

## Rendering components
- 2D structures: SmilesDrawer (github.com/reymond-group/smilesDrawer, MIT) renders SMILES to skeletal formulas. Cite DOI 10.1021/acs.jcim.7b00425.
- Curved arrows: self-implemented following olomol (github.com/jan-salomon/olomol, MIT) arrow-routing ideas: arrows start at lone pairs/bonds, point to forming bond or leaving atom, avoid labels.
- Mechanism practice: preset questions with arrow-choice steps, instant feedback, common-mistake notes, standard mechanism reveal for handwriting practice.
