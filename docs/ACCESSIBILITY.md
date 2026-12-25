# Accessibility

**Target** WCAG 2.2 Level AA for the Instructor Studio (`index.html` and its `studio.html` compatibility entry), One-Screen Roulette (`roulette.html`), and Student Projector (`projector.html`), in both light and dark themes. WCAG 2.2 AA is a target. It is not a certification or a completed audit.

The interface uses Komorebi Classroom. Warm washi paper, sumi ink, restrained vermilion, and quiet controls support Vietnamese classroom readability. The countryside frames the workspace and original hedgehog illustrations identify actions and does not carry required information.

The main pages declare Vietnamese with `<html lang="vi">`. This document records the implemented contracts and the browser checks still required. Browser and screen-reader results remain pending.

## Verification status

| Area | Current status | Required evidence |
| :--- | :--- | :--- |
| Source and automated contracts | Static review completed | `npm run verify` for the final coordinated build |
| Keyboard operation and focus | **NOT_RUN** | Keyboard-only pass in each supported browser |
| Dialog and draw-overlay focus | **NOT_RUN** | Focus entry, containment, dismissal, and return checks |
| Screen-reader semantics | **NOT_RUN** | NVDA with Firefox or Chrome, and VoiceOver with Safari |
| Color contrast | **NOT_RUN** | Rendered measurements in both themes |
| Responsive reflow and zoom | **NOT_RUN** | 320 CSS px, 200% zoom, and 400% text enlargement |
| Touch targets | **NOT_RUN** | Coarse-pointer device or browser emulation |
| Reduced motion | **NOT_RUN** | Operating-system or browser emulation |
| Forced colors and increased contrast | **NOT_RUN** | Windows High Contrast or forced-colors emulation |
| Print output | **NOT_RUN** | Print preview and printed or PDF output for each surface |

No entry in this table claims that a browser, screen reader, or conformance check has passed. Update it only with dated results from the required checklist.

## Interface contracts

### Language, structure, and navigation

- Pages declare `lang="vi"` and use left-to-right reading order.
- Each surface provides a main landmark. Navigation and complementary regions use their corresponding landmarks.
- Heading levels follow the information structure. A page has one top-level heading.
- Studio and Roulette begin with a skip link to `#content`. Projector begins with a skip link to `#screen`.
- Skip-link activation moves keyboard focus to the target. Focus must not remain on the hidden skip link.
- Theme and mode controls use programmatic names. State controls expose `aria-pressed` where they represent a toggle.

### Keyboard focus

- All interactive elements are reachable and operable with a keyboard.
- Tab order follows the visual and reading order.
- A visible `:focus-visible` indicator appears on links, buttons, inputs, selects, textareas, summaries, and custom focusable controls.
- Focus remains visible against paper, dark, vermilion, and selected surfaces.
- Sticky headers, floating timers, and the mobile sidebar do not cover the focused control.
- A focused control is not hidden, clipped, or left behind an overlay.
- Single-letter shortcuts do not fire while the user types in a field or uses an assistive-technology browse command.
- `Space` on a focused button keeps its native activation behavior.

### Dialogs and overlays

- Studio and Roulette dialogs use native `<dialog>` elements opened with `showModal()`.
- Dialog content has an accessible name through `aria-labelledby="dialog-title"`.
- Focus moves to a suitable control when a dialog opens. Keyboard focus stays within the open modal.
- `Esc` closes a modal dialog. The close button is keyboard operable.
- Closing a dialog returns focus to the invoking control. If that control no longer exists, focus falls back to the main content.
- The Studio command dialog traps `Tab` and `Shift+Tab` through its visible controls.
- A pointer release on the backdrop closes the dialog only when the pointer started on the backdrop.
- The Studio draw overlay declares `role="dialog"`, `aria-modal="true"`, and an accessible name. It makes background content `inert`, contains focus, and restores focus when it closes.
- Long dialogs remain scrollable at narrow widths and high zoom.

### Command palette

- The search field has `role="combobox"`, `aria-expanded="true"`, `aria-controls="cmd-results"`, `aria-autocomplete="list"`, and `aria-haspopup="listbox"`.
- The result container has `role="listbox"` and an accessible name.
- Each result has `role="option"`. The active result has `aria-selected="true"`.
- The input's `aria-activedescendant` identifies the active option. When there is no active option, that attribute is removed.
- `ArrowDown` and `ArrowUp` move the active option and keep it in view.
- `Enter` activates the active result. `Escape` closes the palette and restores focus.
- A no-results state has readable text and does not leave a stale active descendant.
- The selected option is distinguishable without relying on color alone.

### Forms, errors, and status messages

- Inputs, selects, and textareas have programmatic labels.
- Help and validation text are associated with their fields through `aria-describedby`.
- Invalid fields expose `aria-invalid`. Validation identifies the affected field and provides a correction.
- A failed write keeps the current selection and does not display a success message.
- Success and progress messages use concise status updates. Errors use alert semantics.
- Status updates do not move focus unexpectedly.
- Live regions do not announce every countdown second. The projector timer uses `aria-live="off"`.
- Draw results and view changes are announced without flooding the user with repeated decorative content.

### Touch and pointer input

- Actions work without hover-only behavior.
- Pointer targets do not overlap adjacent controls.
- WCAG 2.2 SC 2.5.8 requires targets to be at least 24 by 24 CSS pixels, subject to its stated exceptions.
- The classroom target is 44 by 44 CSS pixels for frequent actions on coarse pointers. Dense desktop controls may be smaller.
- The mobile sidebar, grading controls, roulette toolbar, and projector controls remain reachable on touch screens.

### Zoom, reflow, and themes

- Content reflows at 320 CSS pixels without two-dimensional page scrolling. Data tables and code regions may scroll inside their own containers.
- Text and controls remain usable at 200% browser zoom.
- The interface remains usable at 400% text enlargement.
- Dialogs and the command palette fit within the viewport and retain access to their actions.
- Light and dark themes provide the same information, controls, and keyboard order.
- Text contrast must reach 4.5:1 for normal text and 3:1 for large text in both themes.
- Essential control boundaries, selected states, and focus indicators must reach 3:1 against adjacent colors.
- These ratios are requirements to measure in the rendered application. They are not audited results.

### Reduced motion

- With `prefers-reduced-motion: reduce`, decorative transitions, reel motion, particles, and non-essential animation are suppressed.
- Roulette and the draw sequence reveal the committed result without waiting for an animation.
- `Space` can skip the draw sequence. Skipping does not change the committed draw.
- Motion does not block grading, navigation, or closing an overlay.
- Browser speech is optional and starts OFF in a fresh profile. It must remain stoppable.

### Forced colors and increased contrast

- In `forced-colors:active`, page surfaces use system colors such as `Canvas`, `CanvasText`, `ButtonFace`, and `ButtonText`.
- Focus uses `Highlight`. Disabled controls use `GrayText`.
- Essential borders, selected states, progress indicators, and toggle states remain distinguishable.
- Decorative effects that do not carry information are removed.
- Increased contrast preferences must not hide text, focus, or required state information.
- These behaviors require verification in Windows High Contrast and in browsers that emulate forced colors.

### Print

- Print uses a light, high-contrast output even when the screen theme is dark.
- Navigation, toolbars, overlays, notifications, and draw controls are omitted.
- Question and grading content remain readable. Panels avoid page breaks where practical.
- Table headers repeat across pages. Collapsed detail content is included when it is required for the printed record.
- No interactive action depends on printed output.

### Projector privacy and synchronization

- Studio, Roulette, and Projector synchronize only within the same browser profile and origin.
- There is no default network relay, cross-device sync, or cross-browser synchronization.
- Projector channels and storage are scoped by course and demo mode. Mismatched payloads are rejected.
- A direct projector open without a live token shows a local sample or waiting state. It does not restore a stale student question.
- The projector receives only an answer-free data transfer object. It imports neither `core.js`, `db.js`, nor the question bank.
- Expected answers and rubrics remain on instructor surfaces. Cinema mode hides instructor answers on Roulette.
- Browser speech uses the device's `SpeechSynthesis` voices. Voice availability and quality vary by operating system and browser.
- Browser speech is an optional aid. It does not replace captions, a transcript, or a screen reader.

## Required browser QA checklist

Run this checklist against the final built app over `http://localhost:3000`. Use synthetic data and the demo course. Record the browser version, operating system, assistive technology, theme, viewport, and result for each check.

### Keyboard and focus

- [ ] On Studio, Roulette, and Projector, press `Tab` from the address bar. The first focus is the visible skip link. Activate it and confirm that focus moves to the main content.
- [ ] Reach every link, button, field, select, summary, tab, and custom control without a pointer.
- [ ] Confirm a visible focus indicator on every control in light and dark themes.
- [ ] Confirm that tab order follows the visual order and that no focused control is obscured.
- [ ] Open and close every Studio and Roulette dialog with the keyboard. Confirm focus entry, containment, `Esc`, close buttons, and focus return.
- [ ] Open the command palette with `Ctrl+K` or `Cmd+K`. Check the accessible name, combobox/listbox structure, active descendant, arrow keys, Enter, Escape, and no-results state.
- [ ] Open the Studio draw overlay. Confirm that background content is inert, `Tab` stays inside, and focus returns after closing.
- [ ] Exercise Roulette `Space`, `/`, `F`, and `T`, and Projector `Space` and `A`. Confirm shortcuts do not interrupt typing.
- [ ] Complete a draw, question reveal, score, finalize, import, export, and restore without using a pointer.

### Screen reader

- [ ] With NVDA and Firefox or Chrome, confirm the document language, page title, headings, landmarks, and skip links on all three surfaces.
- [ ] Confirm that dialog names, modal behavior, form labels, required states, and validation messages are announced.
- [ ] Confirm that command-palette filtering, active options, and selection are announced without duplicate input.
- [ ] Confirm that theme, sound, auto-read, cinema, motion-mode, and score-state controls announce their names and states.
- [ ] Confirm that status and error messages are announced once and at a useful time.
- [ ] Confirm that timer seconds are not announced continuously.
- [ ] With VoiceOver and Safari, repeat the navigation, dialog, command-palette, form, and status checks.
- [ ] Confirm that the projector never announces expected answers, rubrics, or instructor notes.

### Reflow, zoom, and touch

- [ ] At 320 CSS pixels, use every Studio view, Roulette, and Projector. Check for clipped text, overlapping controls, and unintended horizontal page scrolling.
- [ ] At 200% zoom on a 1280 by 1024 viewport, repeat the keyboard pass and open the command palette and longest dialogs.
- [ ] Enlarge text to 400%. Check headings, labels, score controls, tables, dialogs, and notifications.
- [ ] On a touch device, check target size and spacing in the sidebar, gradebook, roulette header, and projector bar.
- [ ] Confirm that all actions remain available without hover.

### Contrast, motion, forced colors, and print

- [ ] Measure text contrast in both themes, including supporting text, disabled controls, badges, links, and selected rows.
- [ ] Measure control boundaries, selected states, and focus indicators against adjacent colors.
- [ ] Enable `prefers-reduced-motion: reduce`. Confirm that draws resolve without motion and that overlays and dialogs do not animate.
- [ ] Enable Windows High Contrast. Confirm visible focus, distinguishable controls, readable text, and useful selected and disabled states.
- [ ] Enable `prefers-contrast: more`. Confirm that no content or focus indicator disappears.
- [ ] Print preview every surface in light and dark themes. Confirm that controls are omitted, content is complete, and page breaks remain readable.

### Speech and release gate

- [ ] In a fresh browser profile, confirm that projector auto-read starts OFF.
- [ ] Enable speech, confirm playback, then stop it. Confirm that changing the question or leaving the page cancels speech.
- [ ] Test speech on the actual exam computer. Record missing voices or unsupported languages.
- [ ] Record every failure in the issue report with synthetic reproduction data.
- [ ] Do not claim WCAG 2.2 AA conformance until the required checks have documented passing results.

## Known limitations

- Browser, screen-reader, contrast, responsive, touch, reduced-motion, forced-colors, and print QA have not been completed for this release.
- Automated tests can check source contracts. They cannot establish screen-reader output, perceived contrast, or real-device usability.
- The command palette and draw overlay depend on JavaScript focus management. Their behavior must be checked in each supported browser.
- Live-region verbosity needs listening tests. Repeated draw or view updates may be too chatty for some screen-reader settings.
- Browser speech availability depends on installed voices. There is no guaranteed offline voice, caption track, or transcript.
- Voice input is not part of the interface.
- The PWA has limited icon coverage. Installation appearance on platforms that require specific PNG or maskable assets may vary.
- Print and forced-colors behavior for dense tables and complex overlays still requires manual inspection.

## Reporting accessibility issues

Report the page or URL, browser and version, operating system, assistive technology and version, theme, viewport or zoom, reduced-motion or forced-colors setting, reproduction steps, expected result, and actual result. State whether the issue blocks exam operation.

Use demo mode and synthetic data. Do not include real student names, grades, or private question content.
