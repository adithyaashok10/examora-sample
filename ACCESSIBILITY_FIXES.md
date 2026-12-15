# Examora accessibility and session fixes

## Changes included
- Logout now clears local browser credentials even when the server logout request fails, then navigates to `/login` with history replacement.
- Accessibility preferences and speech are reset when there is no authenticated session; pending browser speech is cancelled.
- Blind mode no longer automatically enables speech synthesis or reads the dashboard. Browser/screen-reader navigation is the primary mechanism, with explicit TTS controls retained for user-requested speech.
- Accessibility settings now include a keyboard navigation guide (Tab/Shift+Tab, Enter/Space, Escape, skip link, and screen-reader guidance).
- Low-vision mode uses enlarged text, relaxed spacing, zoom, and a readable high-contrast theme instead of forcing yellow text across the entire page.
- Color-blind mode adds mode-specific styling hooks and status pattern/border distinctions; components should also provide text/icon labels rather than color-only status.
- Global styles provide improved focus indicators and respect reduced motion.

## Important limitations
- The accessibility score was not claimed to exceed 90%; it must be measured by running the project's existing audits and manual checks against the same baseline.
- Automated tooling could not complete the Vite production build in this environment because the uploaded `node_modules` lacked the platform-specific Rolldown native binding. TypeScript compilation completed before the Vite build step failed.
- Yellow-on-black remains available as an optional user-selected theme, not a forced low-vision preset.
