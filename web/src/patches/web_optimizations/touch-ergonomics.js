/**
 * patches/web_optimizations/touch-ergonomics.js - Android touch ergonomics polish
 * preserving the official Antigravity visual design (Issue #51):
 *   1. Reveal hover-only interactive controls on touch screens (excluding
 *      decorative aria-hidden/pointer-events-none overlays).
 *   2. Expand invisible tap targets on tiny h-5 w-5 / h-6 w-6 icon buttons.
 *   3. Wire var(--agy-vvh) + 100dvh fallbacks for remaining 100vh utilities.
 *   4. Add safe-area-inset-top protection for fixed mobile update pill.
 *   5. Cap unguarded w-[600px] modal containers at max-width: 100%.
 */
function installTouchErgonomics(doc) {
  try {
    if (!doc || doc.getElementById('agy-touch-ergonomics-style')) return;
    var el = doc.createElement('style');
    el.id = 'agy-touch-ergonomics-style';
    el.setAttribute('data-agy', 'touch-ergonomics');
    el.textContent = [
      '@media (hover: none) and (pointer: coarse) {',
      '  button.opacity-0[class*="group-hover:opacity-100"]:not([aria-hidden="true"]),',
      '  a.opacity-0[class*="group-hover:opacity-100"]:not([aria-hidden="true"]),',
      '  [role="button"].opacity-0[class*="group-hover:opacity-100"]:not([aria-hidden="true"]),',
      '  .opacity-0[class*="group-hover:opacity-100"][class*="group-hover:pointer-events-auto"]:not([aria-hidden="true"]) {',
      '    opacity: 0.75 !important;',
      '    pointer-events: auto !important;',
      '  }',
      '}',
      '@media (pointer: coarse) {',
      '  button.h-5.w-5:not(.absolute):not(.fixed):not(.sticky):not([class*="after:"]),',
      '  button.h-6.w-6:not(.absolute):not(.fixed):not(.sticky):not([class*="after:"]),',
      '  [role="button"].h-5.w-5:not(.absolute):not(.fixed):not(.sticky):not([class*="after:"]),',
      '  [role="button"].h-6.w-6:not(.absolute):not(.fixed):not(.sticky):not([class*="after:"]) {',
      '    position: relative;',
      '  }',
      '  button.h-5.w-5:not([class*="after:"])::after,',
      '  button.h-6.w-6:not([class*="after:"])::after,',
      '  [role="button"].h-5.w-5:not([class*="after:"])::after,',
      '  [role="button"].h-6.w-6:not([class*="after:"])::after {',
      '    content: "";',
      '    position: absolute;',
      '    inset: -6px;',
      '  }',
      '}',
      '@supports (height: 100dvh) {',
      '  .h-screen { height: var(--agy-vvh, 100dvh); }',
      '  .min-h-screen { min-height: var(--agy-vvh, 100dvh); }',
      '  .max-h-\\[calc\\(100vh-6rem\\)\\] { max-height: calc(var(--agy-vvh, 100dvh) - 6rem); }',
      '  .max-h-\\[calc\\(100vh-152px\\)\\] { max-height: calc(var(--agy-vvh, 100dvh) - 152px); }',
      '}',
      '@supports not (height: 100dvh) {',
      '  .h-screen { height: var(--agy-vvh, 100vh); }',
      '  .min-h-screen { min-height: var(--agy-vvh, 100vh); }',
      '  .max-h-\\[calc\\(100vh-6rem\\)\\] { max-height: calc(var(--agy-vvh, 100vh) - 6rem); }',
      '  .max-h-\\[calc\\(100vh-152px\\)\\] { max-height: calc(var(--agy-vvh, 100vh) - 152px); }',
      '}',
      '#agy-mobile-update-pill {',
      '  top: calc(54px + env(safe-area-inset-top, 0px)) !important;',
      '}',
      '.w-\\[600px\\] {',
      '  max-width: 100% !important;',
      '}'
    ].join('\n');
    (doc.head || doc.documentElement).appendChild(el);
  } catch (e) {}
}
