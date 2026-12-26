# Sports Card Vault: handoff
Card tracker for Mat's brother, who has no Claude account and won't get one. About 100 cards, slabs and raw. GitHub Pages front end, Google Sheet + Apps Script backend (same pattern as vinyl-vault).
- `index.html`: the app. `cloud.js`: passcode, Sheet calls and saved offline copy, exposed as `FCV.use('db'|'assets'|'sample'|'downloads')`. `apps-script/Code.gs`: whole backend. Run `stamp.py` before commits.
- Renamed from Football to Sports Card Vault 2026-12-26 (he has baseball too). Repo name, link and the Sheet stay card-vault. The Code.gs rename is only a label and is not redeployed.
- Decisions (Mat, 2026-12-26): eBay sold links with typed-in sales, no paid price feed; several cards in one photo.
- Photos: the page sends one downsized picture to Gemini through the backend (key stays in Script Properties), gets a box per card, crops each on the device and uploads the crops to Drive "Card Vault Photos" (viewable by link). Every card is saved with review=yes until confirmed.
- Value = median of up to 3 sales; raw cards show the low-high range. Repricing is due after 90 days.
- Saves are keyed by id, so a resent request can't duplicate a card.
- An earlier version is a Claude artifact ("Football card vault"); it needs a Claude account and has its own separate data.
- Tests: `node tests/server.js check`, `python3 tests/ui.py`. Gemini is mocked: real cards, glare and live Gemini calls are untested.
## Open
- [x] Repo, Pages, Sheet "Card Vault" (Mat's personal Google account) and web app deployed 2026-12-26 (Version 1). Passcode lives only in Script Properties.
- [ ] Add GEMINI_KEY in Script Properties (Mat does this himself)
- [ ] Try real cards, slabs and raw
