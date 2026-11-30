---
name: all-design-ui-motion-skills
description: Consolidated reference of all 21 UI/UX design, interface engineering, and motion/animation skills for web and mobile applications.
---

# Consolidated Design, UI/UX & Motion Skills Reference

This document combines all 21 design, UI engineering, and animation skills into a single reference for Antigravity IDE.

---

## 1. `ui-ux-pro-max`

### Summary
Provide structured UI/UX design intelligence combining product categories, visual styles, color palettes, font pairings, layout patterns, anti-patterns, and pre-delivery quality checks.

### When to Use
- Generating a design system or visual direction for a new app, landing page, or dashboard.
- Selecting color palettes, font pairings, UI styles (such as Glassmorphism, Bento Grid, Dark Mode, Minimalism, or Soft UI), or chart types.
- Checking industry-specific anti-patterns and running a pre-delivery UI/UX checklist.
- Adapting UI/UX choices to a target framework or stack.

### Steps
1. Clarify the product type, target audience or industry, desired mood, and target tech stack.
2. Select a cohesive structure: layout pattern, primary UI style, color palette (with clear contrast), typography pairing, and key motion/surface effects.
3. Call out industry-specific anti-patterns to avoid (such as clashing aesthetics or low-contrast combinations).
4. Verify resilient text wrapping, keyboard focus states, accessible contrast, reduced-motion support, and responsive behavior across mobile, tablet, and desktop viewports.

### Gotchas
- Never rely on color alone to convey status or meaning in badges, tags, or alerts.
- Do not let long labels, URLs, or badge counts clip or break flex/grid containers at narrow widths.

---

## 2. `emil-design-eng`

### Summary
Apply practical design engineering rules inspired by Emil Kowalski for UI craft, timing, easing, and responsive interaction states. Focus on motion that feels intentional, fast, and unobtrusive.

### When to Use
- Creating or refactoring interactive UI components, modals, popovers, or drawers.
- Choosing easing curves, animation durations, or spring parameters.
- Reviewing UI polish, visual hierarchy, shadows, or spacing.

### Steps
1. Default to subtle, fast motion (typically 150ms to 300ms for microinteractions) so the interface feels snappy rather than sluggish.
2. Match easing to direction: use ease-out curves for elements entering the screen and crisp curves for exits or state changes.
3. Animate GPU-composited properties (`transform` and `opacity`) whenever possible instead of layout-triggering properties like `width`, `height`, `top`, or `left`.
4. Ensure animations are interruptible so rapid user interactions reverse or retarget smoothly without locking up.
5. Prefer restrained surfaces, soft shadows, and clear contrast over heavy borders or decorative clutter.

### Gotchas
- Avoid `ease-in` on entering UI elements because a slow start makes the interface feel laggy.
- Avoid animating everything by default; static elements often provide needed stability.
- Respect `prefers-reduced-motion` when adding transitions or motion effects.

---

## 3. `motionsites-web-builder`

### Summary
Guide the creation of cinematic, cohesive landing pages and visual web experiences by combining a pre-build spec, curated motion/UI recipes, intentional visual assets, and post-build visual quality checks.

### When to Use
- Building a landing page, hero section, waitlist page, or visual portfolio from scratch.
- Upgrading a generic web layout into a more distinctive, cohesive visual experience.
- Drafting structured prompts for UI or app builders when a prompt is requested instead of full code.
- Reviewing a page for visual polish, typography hierarchy, motion feel, and layout integrity.

### Steps
1. Define the product concept, audience, tone, key sections, and target format (code or tailored builder prompt) before writing implementation details.
2. Outline a concise build spec covering layout rhythm, typography scale and tracking, color contrast, surface/motion effects, and media choices.
3. Apply targeted motion and visual techniques (such as smooth reveals, glass/depth effects, or interactive showcases) only where they serve the narrative and pacing.
4. Check for common layout and media issues—broken assets, horizontal overflow on mobile, unreadable contrast, or sluggish motion—and refine until clean.

### Gotchas
- Avoid generic templates or heavy visual effects that slow down readability or clutter the hierarchy.
- Keep motion purposeful and respectful of user motion preferences rather than adding decorative noise everywhere.

---

## 4. `apple-design`

### Summary
Bring Apple-inspired clarity, hierarchy, tactile responsiveness, and restraint to web interfaces while respecting web platform conventions.

### When to Use
- Designing clean, focused UIs with strong typography, spacing, and visual hierarchy.
- Refining controls, sheets, menus, or tactile microinteractions.
- Balancing polish and restraint so content stays primary.

### Steps
1. Prioritize clear visual hierarchy, generous breathing room, and legible typography.
2. Keep chrome quiet so primary content and actions stand out clearly.
3. Use crisp, responsive feedback for interactive states without exaggerated bounce or gimmicks.
4. Adapt native-feeling patterns carefully to browser and viewport constraints.

### Gotchas
- Do not copy native mobile chrome blindly onto desktop web apps where standard web affordances work better.
- Avoid excessive translucency or heavy visual effects that reduce text contrast or legibility.

---

## 5. `break-ui`

### Summary
Stress-test UI layouts and components against worst-case real-world data—very long text, single-character names, empty arrays, huge numbers, and awkward formatting—to expose layout bugs early.

### When to Use
- Checking cards, tables, navbars, badges, or forms for text overflow or wrapping issues.
- Testing empty states, loading states, error states, and extreme counts.
- Hardening UI components before shipping.

### Steps
1. Test with extreme text lengths: very long words/emails/names, tiny 1-character strings, and empty values.
2. Test extreme numeric counts (0, 1, 999+, large totals) and tight container widths.
3. Inspect truncation, line wrapping, flex/grid shrinking, and alignment across all cases.
4. Fix layout breakage so text and containers degrade gracefully.

### Gotchas
- Testing only with clean sample data like "Jane Doe" hides truncation and overflow bugs.
- Unconstrained flex or grid items can push containers wider than their parent if `min-width` or truncation is missed.

---

## 6. `ask-sonner`

### Summary
Provide practical guidance for integrating, styling, and troubleshooting Sonner toast notifications cleanly in web applications.

### When to Use
- Setting up or configuring Sonner toasts in a React project.
- Customizing toast appearance, positioning, promise/action toasts, or dismissal behavior.
- Troubleshooting common Sonner rendering or styling issues.

### Steps
1. Place the toaster root once at the app/layout level and configure global options cleanly.
2. Trigger concise, clear toast messages tied to actual user actions or async outcomes.
3. Style or extend toasts consistently with the app's theme and contrast rules.
4. Verify stacking, dismissal, and accessibility behavior.

### Gotchas
- Mounting multiple toaster roots unintentionally can cause duplicate or overlapping notifications.
- Overusing toasts for every minor action creates noise and distracts users.

---

## 7. `choreograph`

### Summary
Coordinate multi-element transitions so elements move with clear hierarchy: what leads, what follows, what runs in parallel, and what stays anchored.

### When to Use
- Designing transitions with multiple visual parts (such as backdrop, container, and inner items).
- Coordinating staggered elements or shared-element/layout shifts.
- Preventing chaotic, simultaneous, or overly slow multi-part motion.

### Steps
1. Choose the primary anchor element that leads the transition.
2. Decide which supporting elements move in parallel and which follow with a tight stagger.
3. Keep secondary elements anchored or still when motion would create visual noise.
4. Cap total sequence duration so the full transition finishes quickly.

### Gotchas
- Long staggers across many items make interfaces feel slow and tedious.
- Avoid having every child element animate independently if a container transition reads more clearly.

---

## 8. `improve-animations`

### Summary
Scan a component or codebase's animations and generate prioritized, actionable plans that can be applied cleanly without breaking existing behavior.

### When to Use
- Upgrading animations across multiple components or screens.
- Turning inconsistent ad-hoc transitions into a cohesive motion system.
- Creating a step-by-step refactor plan for UI motion.

### Steps
1. Inventory current transitions, keyframes, and spring/animation configs across the target files.
2. Group issues by impact (jank/performance first, then timing/easing and consistency).
3. Order tasks so high-value, low-risk fixes come first.
4. Provide self-contained changes for each item so they can be implemented one by one.

### Gotchas
- Avoid rewriting every animation at once if incremental fixes can be verified safely.
- Preserve functional state transitions and focus/accessibility behavior during motion refactors.

---

## 9. `ask-emil`

### Summary
Match a UI, design, or animation scenario to the right skill—or sequence of skills—from initial exploration through polish and review.

### When to Use
- Unsure which skill to use for a UI or animation task.
- Planning a workflow across multiple stages (for example: prototype -> animate -> review-animations -> break-ui).
- Triaging a broad UI or motion question.

### Steps
1. Identify the user's current stage and primary goal (exploring ideas, building motion, fixing performance, mobile polish, or reviewing).
2. Select the single best skill or ordered sequence of skills that addresses the need.
3. Explain briefly why that skill or sequence fits the situation.
4. Proceed directly with the recommended guidance.

### Gotchas
- Using too many skills at once for a small task adds unnecessary overhead.
- Pick the most direct skill first when the task has a single clear focus.

---

## 10. `learn-taste`

### Summary
Collect design feedback, corrections, and manual UI tweaks made during a session and distill them into clear, reusable rules so future work avoids repeating the same mistakes.

### When to Use
- Wrapping up a UI design or coding session where multiple visual tweaks were made.
- Turning ad-hoc design corrections into durable rules (such as in a DESIGN.md or style guide).
- Preserving personal or project-specific UI preferences across sessions.

### Steps
1. Review the corrections, rejections, and manual edits made during the session.
2. Extract the underlying rule and the reason behind it for each change.
3. Format the rules concisely so they are easy to follow in future prompts or docs.
4. Save or output the rules cleanly for reuse.

### Gotchas
- Recording isolated fixes without the "why" makes rules harder to apply in new contexts.
- Keep rules specific and actionable rather than vague platitudes.

---

## 11. `animate-expo`

### Summary
Craft smooth animations and gesture-driven transitions in React Native and Expo while keeping motion responsive and off the JS thread.

### When to Use
- Building bottom sheets, modal screens, swipe gestures, or tactile feedback in React Native or Expo.
- Diagnosing dropped frames or JS-thread stalls during mobile animations.
- Structuring screen transitions and interactive gestures on mobile.

### Steps
1. Keep animation work off the JavaScript thread using native/UI-thread driven animation primitives where available.
2. Tie gesture-driven transitions (such as sheets and drags) directly to finger position and release velocity.
3. Pair key physical interactions with subtle, appropriate haptic feedback when supported.
4. Keep transitions crisp and responsive across both iOS and Android devices.

### Gotchas
- Do not block animation updates with heavy synchronous JS state work during a gesture.
- Avoid overusing haptics on every minor tap; reserve them for meaningful actions or boundaries.

---

## 12. `animate`

### Summary
Design and implement UI animations from scratch with clean timing, directional easing, and GPU-friendly properties. Keep motion purposeful and aligned with user intent.

### When to Use
- Building a new transition or microinteraction from scratch in CSS or React/Motion.
- Selecting between CSS transitions, keyframe animations, or springs.
- Tuning duration and easing for opens, closes, and state toggles.

### Steps
1. Define the user action and visual state change before picking a curve or duration.
2. Use ease-out for elements appearing and fast ease-in or crisp ease-out for elements dismissing.
3. Animate `transform` and `opacity` primarily so frame pacing stays smooth.
4. Keep durations short enough not to slow down power users, typically under 300ms for routine UI states.
5. Verify how the animation behaves on repeated or interrupted clicks.

### Gotchas
- Do not use long durations (such as 500ms or more) for everyday UI toggles or tooltips.
- Avoid animating layout box dimensions when a transform or scale/translate achieves the visual intent cleanly.

---

## 13. `mobile-native`

### Summary
Eliminate common mobile browser rough edges—sticky hover states, tap flash, viewport height issues, input auto-zoom, and safe-area overlaps—so mobile web UIs feel native.

### When to Use
- Building or polishing a responsive web app for iOS Safari or Android mobile browsers.
- Fixing 100vh layout clipping, input zoom on focus, sticky :hover, or notch/safe-area issues.
- Auditing mobile touch ergonomics and viewport behavior.

### Steps
1. Account for safe areas (such as notches and home indicators) with env safe-area insets where needed.
2. Avoid mobile viewport height pitfalls (`100vh` vs dynamic viewport units like `100dvh`) and ensure form inputs have comfortable font sizing to prevent unwanted zoom.
3. Address sticky hover states on touch devices and unwanted tap highlight flashes.
4. Check tap target sizes, scroll behavior, and fixed/sticky bars on mobile viewports.

### Gotchas
- Desktop testing alone misses iOS Safari and Android Chrome viewport, keyboard, and touch quirks.
- Hover-only interactions can get stuck or fail on touchscreens.

---

## 14. `review-animations`

### Summary
Audit animations and transitions strictly to catch wrong easing curves, slow durations, layout thrashing, and missing accessibility support.

### When to Use
- Reviewing a PR, component, or stylesheet that adds or modifies animations.
- Checking why an animation feels clunky, heavy, or out of place.
- Enforcing strict motion standards before shipping UI changes.

### Steps
1. Inspect every animated property and flag layout-affecting properties or expensive paints.
2. Check easing curves and durations against the direction and scale of the element.
3. Flag unnecessary delays, overly long durations, or non-interruptible transitions.
4. Check for reduced-motion handling (`prefers-reduced-motion`).
5. Provide concrete fixes with exact property, duration, and curve adjustments.

### Gotchas
- Do not approve `transition: all` blindly when specific properties and durations are clearer and safer.
- Do not overlook staggered or grouped animations that add cumulative delay for the user.

---

## 15. `find-animation-opportunities`

### Summary
Spot high-value places in an interface where motion improves clarity or feedback, while explicitly avoiding motion where stillness is better.

### When to Use
- Polishing a functional UI that feels static or lifeless.
- Deciding which state changes (selection, disclosure, feedback, navigation) deserve motion.
- Preventing over-animation on dense or utility-heavy screens.

### Steps
1. Map key user interactions and state transitions across the view.
2. Highlight moments where motion clarifies spatial continuity, state change, or feedback.
3. Explicitly list elements that should stay static (such as high-frequency data, body text blocks, or dense controls).
4. Recommend lightweight motion tailored to each selected spot.

### Gotchas
- Do not treat every UI element as a candidate for animation just because motion is available.
- Keep animations subtle on data-dense dashboards or forms where speed and legibility matter most.

---

## 16. `prototype`

### Summary
Generate multiple distinct, focused variations of a UI component or screen so tradeoffs in layout, density, and interaction can be compared side by side.

### When to Use
- Exploring different visual or structural directions for a new UI feature.
- Comparing minimalist vs. detailed layouts or alternative interaction flows.
- Rapidly testing ideas before finalizing production code.

### Steps
1. Define the core goal and constraints of the UI piece being prototyped.
2. Create 2 to 3 genuinely distinct variations rather than minor color swaps.
3. Highlight the key tradeoffs (clarity, space, speed, complexity) of each option.
4. Refine the chosen direction once a clear winner emerges.

### Gotchas
- Producing near-identical variants wastes exploration time; make real structural or interaction differences.
- Keep prototypes focused enough to compare clearly without over-engineering edge cases prematurely.

---

## 17. `pick-ui-library`

### Summary
Select proven, actively maintained UI libraries that fit the stack and problem instead of reinventing complex accessibility/interaction primitives or pulling bloated dependencies.

### When to Use
- Choosing a library for toasts, dialogs, sheets, popovers, dropdowns, or forms.
- Deciding whether to build a custom component or use an established primitive/library.
- Evaluating UI dependencies for maintenance, bundle weight, and accessibility.

### Steps
1. Clarify the exact UI need, accessibility requirements, and framework/stack fit.
2. Prefer established, well-maintained libraries with strong accessibility and interaction handling over custom re-implementations of tricky widgets.
3. Avoid heavy or abandoned packages when a focused, lightweight option fits better.
4. Document the chosen library and why it fits the use case.

### Gotchas
- Hand-rolling complex widgets (like accessible modals, popovers, or toasts) often misses keyboard, focus, or aria details.
- Adding a massive UI suite for a single small control adds unnecessary weight.

---

## 18. `remove-animations`

### Summary
Strip out redundant, slow, or distracting animations so interfaces feel faster, cleaner, and more direct.

### When to Use
- Removing fade-ins on every section, tooltip delays, or motion on keyboard shortcuts.
- Cleaning up sluggish or gratuitous animations that hurt perceived speed.
- Simplifying over-animated components.

### Steps
1. Identify animations that add latency without aiding comprehension (such as tooltip delays or repetitive entrances).
2. Remove motion on rapid or keyboard-driven interactions where instant response is expected.
3. Keep only transitions that genuinely clarify state or spatial continuity.
4. Confirm layout and visibility remain clean after removing the animation.

### Gotchas
- Removing an animation does not mean breaking visibility or hiding elements permanently; verify initial/final states.
- Do not strip essential visual feedback when a state change would otherwise go unnoticed.

---

## 19. `gestures`

### Summary
Build drag, swipe, and sheet interactions that follow pointer/touch movement directly, respect velocity, and settle naturally.

### When to Use
- Implementing swipe-to-dismiss, draggable bottom sheets, sliders, or interactive cards.
- Handling pointer/touch capture, drag thresholds, and release velocity.
- Making gesture interactions feel direct and responsive.

### Steps
1. Track pointer or touch movement directly during active dragging with minimal lag.
2. Evaluate both displacement distance and release velocity to decide whether to commit or snap back.
3. Carry release velocity smoothly into the settle or dismiss transition.
4. Prevent unwanted page scroll or text selection while dragging when appropriate.

### Gotchas
- Relying only on distance without release velocity makes quick flicks feel unresponsive.
- Forgetting touch-action or pointer-cancel handling causes broken drags on touchscreens.

---

## 20. `animation-performance`

### Summary
Identify and fix frame drops and jank in web UI animations by minimizing layout recalculations, heavy paints, and composite bottlenecks.

### When to Use
- Investigating choppy animations, dropped frames, or sluggish scrolling/transitions.
- Optimizing animations on lower-powered devices or complex DOM trees.
- Auditing CSS/JS animations for layout and paint costs.

### Steps
1. Identify animations touching layout or paint-heavy properties (`width`, `height`, `top`, `left`, `margin`, `box-shadow` transitions, or large blur/filter changes).
2. Shift motion toward compositor-friendly properties (`transform` and `opacity`).
3. Watch out for large DOM areas, backdrop filters, or continuous animations running off-screen.
4. Test performance on throttled CPU/device conditions and verify smooth frame pacing.

### Gotchas
- Overusing `will-change` everywhere can waste memory without fixing underlying layout work.
- Animating large blurred surfaces or huge elements can cause GPU bottlenecks even on composited layers.

---

## 21. `animation-vocabulary`

### Summary
Use accurate motion terms (such as ease-out, spring stiffness/damping, interruptibility, spatial continuity, and settle) so UI animation requests and specs are unambiguous.

### When to Use
- Writing prompts or specs for UI animations and microinteractions.
- Clarifying vague feedback like "make it feel smoother or snappier" into concrete motion parameters.
- Communicating animation behavior across design and engineering.

### Steps
1. Translate subjective feel words into specific motion dimensions: curve/easing, duration, distance, and trigger.
2. Specify whether an element enters, exits, shifts position, or responds to direct gesture input.
3. Note any constraints such as reduced motion or keyboard/instant behavior.
4. Keep descriptions concise and concrete so implementation matches intent.

### Gotchas
- Vague words like "smooth" or "nice" without timing or behavior often produce generic results.
- Match vocabulary to the actual animation mechanism (CSS transitions/keyframes vs. physics springs).