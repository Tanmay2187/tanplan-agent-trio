# Security Policy — TanPlan by Tanmay

## Client-Side Architecture & API Key Handling
- **Zero Backend Storage:** TanPlan runs entirely in the user's browser.
- **Optional Gemini API Key:** Users may optionally supply a Google Gemini API key via the Settings modal. The key is stored only in the browser's `localStorage` (`tanplan_gemini_key`) and transmitted exclusively over HTTPS to `https://generativelanguage.googleapis.com`.
- **No Committed Secrets:** No API keys, tokens, or credentials are stored in the repository.

## Input Validation & XSS Mitigation
- All user-entered strings are sanitized (`sanitizeText`) and bounded in length (`validatePlanInput`).
- All dynamic values rendered into HTML templates pass through `escapeHtml()` before DOM insertion.
- A `<meta http-equiv="Content-Security-Policy">` policy restricts script, style, font, and network origins to `'self'` and pinned CDN/API endpoints.
