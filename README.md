# SLSS: static demo (GitHub Pages)

- `index.html`: public home page laid out like a national scam-check portal (check box with captcha, emergency line, alerts, guides, FAQ).
- `portal.html`: the full citizen portal and investigator desk. Citizen reports are kept in the browser (localStorage) so they show up on the investigator desk. ADM-0001 is the single administrator who registers investigators (badge, national ID, appointment order, vouching supervisor, SHA-256 of the proof document); there is no self-registration. Open a tab directly with `#report`, `#conf`, `#track`, `#alerts`, `#cats`, `#real` or `#staff`, and the language with `?lang=so|en`.

Everything runs in the browser with made-up data; nothing is sent to a server. Concept demo only, not an official government service. The full application (Next.js + PostgreSQL API) lives on the `main` branch.
