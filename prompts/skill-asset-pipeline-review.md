You are reviewing a proposed change to a Claude Code skill. Please give an independent, critical opinion. Answer in Korean (the person reading your answer is Korean and is not a 3D graphics expert, so explain technical terms simply).

## 1. What the skill is

"AI 3D 영상감독" (AI 3D Motion Director) is a Claude Code skill that turns a one-line topic into a 3D motion-graphics video:

1. The user gives a topic. The AI asks 0–2 questions, designs the direction (scene list, camera path, timing) and writes it to `director.md`.
2. The AI writes a Three.js scene (`scene.js`) in which the image is a pure function of time t. Rendering is deterministic, and randomness comes only from a seeded rng.
3. The user watches a browser preview and asks for changes in plain language until the direction is approved.
4. Finishing step, chosen per project:
   - (a) **Three.js draft video.** Frames are rendered one by one offline (headless Chrome) and encoded to MP4. Because it is not real-time, it can afford heavier scenes than a game.
   - (b) **Blender EEVEE final.** The scene is exported (GLB, per-frame animation channels, environment HDR, overlay layers), rebuilt in Blender, and re-rendered. Cycles was deliberately removed from the skill.

Four styles are selected with a single `meta.style` value:
- `semi`: semi-realistic, the default
- `toon`: cel shading with outlines
- `miniature`: tilt-shift tabletop model
- `iso`: orthographic diagram

The skill already has a "form refinement" layer:
- **Three.js side.** A helper kit (`runtime/kit/form.js`) builds silhouette-level detail: rounded edges, curve segmentation, chunky proportions, plinths, repeat patterns. It also adds light surface detail (normal maps) and sparse scatter, and only works if `scene.js` explicitly calls it.
- **Blender side.** `ai3d_form.py` reads hint tags (role/recipe) and adds full surface detail (procedural material nodes, real terrain displacement, dense Geometry Nodes scatter). This runs automatically on every Blender upgrade.
- **Consequence.** The final Blender video can contain detail that the approved preview never showed.

## 2. Evidence we have

### A 40-second semi-realistic "deserted island" video (1080p, about 30k objects)

- **Same shapes.** Side-by-side frames of Three.js and Blender EEVEE show identical shapes, composition and timing (projection error ≤ 0.01 px).
- **What Blender improved was all lighting and rendering:**
  - the island reflected in the sea
  - transparent water with a visible riverbed
  - a cave interior lit by real indirect light, which was nearly black in Three.js
  - motion blur
- **Cost.** The Blender render took 2 h 21 min on the development PC (RX 6750 XT, about 7 s per frame). The Three.js draft takes minutes.

### A separate project: a Three.js browser game set on a deserted island

The game targets weak school laptops. Its assets were made the opposite way: **Blender → GLB → Three.js.**

- **Trees, rocks, resources and bushes.** Python scripts generate them inside Blender:
  - canopies are made of a dozen overlapping leaf clumps
  - ambient occlusion is computed by ray casts and baked into vertex colours, so a cheap Lambert material still shows depth inside the canopy, at trunk bases and under rocks
  - the result is exported to GLB and the game only loads it
- **Buildings, props and clothes.** AI image → Tripo (AI 3D generation) → cleaned up in Blender (texture reduction, fitting to the body).
- **Outcome.** The game looks good in Three.js without any offline renderer.

## 3. The proposal

**Main idea.** Asset quality and lighting quality are two separate axes:
- Asset quality is shape, foliage, material texture and detail.
- Lighting quality is reflection, refraction, indirect light, soft shadows and motion blur.

Blender video rendering only improves lighting quality. Asset quality can be raised before the preview by making assets in Blender and loading them in Three.js. Then the approved preview already looks like the final result.

The proposal splits this into two independent decisions.

### Decision 1: make an asset in Blender (→ GLB → Three.js) or in Three.js code?

This is decided by object type and screen importance, for **all styles**.

**Make in Blender:**
- organic, irregular objects: trees, bushes, rocks, terrain, animals, people
- hero objects that stay large on screen for a long time

**Keep in Three.js code:**
- regular man-made shapes: boxes, buildings, roads, bridges
- diagrams and labels

The Blender recipe depends on the style:
- `semi`: alpha-textured leaf cards and bark texture
- `toon`: chunky leaf clumps with baked AO colour, like the game
- `miniature`: foam-sponge trees, flock grass, brush-paint look
- `iso`: mostly code, because simple blocks are enough

### Decision 2: render the final video in Blender?

Only for `semi` scenes where light is the subject: water reflections, glass, transparent water, caves or interiors lit by indirect light. Every other video is finished as a Three.js video.

### Reusable asset library

- Generated assets are saved in `library/assets/<style>/` and reused by later projects.
- Generation costs time once, and later videos get faster.
- The game's Blender tree and rock generator would be the starting point for the `toon` set.

### Proposed implementation order

1. Add a Blender asset-generation step and the asset-library structure.
2. Build basic tree and rock sets per style.
3. Apply them to the island video and compare before and after.

## 4. What I want from you

1. **Verdict.** Is the main idea (separate asset quality from lighting quality, and move asset making to Blender before the preview) sound? Where is it wrong or oversimplified?
2. **Risks.** Please weigh at least these:
   - Blender becomes required at the preview stage, not only at the end. School PCs may not have it.
   - Asset-generation time sits inside the edit loop. Does it slow down "change it in plain language → see it again"?
   - Larger GLB files mean heavier browser previews and slower offline frame rendering.
   - Determinism and the per-frame export to Blender must keep working with imported GLB assets (instancing, wind animation on foliage).
   - The overlap with the existing `form.js` and `ai3d_form.py` layers. Does one of them become redundant, and how do we keep preview and final consistent?
   - How the AI reliably decides "Blender asset or code" for each object.
   - Licensing and provenance if external or AI-generated models (Poly Haven, Tripo) are used.
3. **Alternatives I may have missed.** For example:
   - Baking lighting in Blender (lightmaps or AO into textures) for static parts of the scene, so Three.js gets part of the lighting quality without a Blender video render.
   - Better real-time effects in Three.js (SSAO, SSR, a path-tracing renderer for offline frames).
   - Procedural foliage directly in Three.js.
   - Any other approach you know of.
4. **Recommended plan.** What you would do first, what you would not do, and how to verify it, for example with a before/after comparison sheet or measured render time.

Constraints that must stay true:
- The image is a pure function of time t.
- There is no Cycles.
- Blender rendering must never change the approved direction: timing, camera path, composition and visible content.
- The person using the skill only describes what they want and never handles 3D tools directly.
