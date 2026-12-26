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
- 1.1.3: checked with Mat's real key: free keys get 429 on every model once google_search is used, and 2.5 models are closed to new users. Estimates need billing on the key. Run checkAi() in the editor to see what Google says.
- 1.1.2: links are ?code= because his brother's phone lost the # part. Old # links still work. Code.gs has the same one-word change in setup(), not redeployed.
- 1.1.1: passcode stays in the URL hash on purpose (Mat shared the bare address and his brother saw no cards). No start_url in the manifest, so a home screen icon keeps it.
- 1.1.0: estimates = Gemini with Google Search (backend `estimate`). Free keys can only search with gemini-2.5-flash-lite (500/day); a number with no search result behind it is discarded. Redone after 30 days on button press; sales-based values after 90. setKey stores GEMINI_KEY from the app (write-only). New Sheet columns go at the end and are added automatically.
- Checked 2026-12-26: eBay sold-data API is limited release; SportsCardsPro API is $49/month and may not be shared with others.
- 2.0.0 (2026-12-26): Jon's name and Falcons colors by Mat's choice; colors only, no team logo. `TEAM` in index.html drives the Falcons corner. Viewer = `openCard(id,list)`/`facts()`; `foil()` guesses shiny sets from the set name. Photos are brightened with a CSS filter only; the files are unchanged. Unsaved: iPhone tilt permission is per visit.
- Values for 101 cards were looked up by hand 2026-12-26 (guide price, similar card or rough guess, said in `basis`); 7 left blank on purpose.
## Open
- [x] Repo, Pages, Sheet "Card Vault" (Mat's personal Google account) and web app deployed 2026-12-26 (Version 1). Passcode lives only in Script Properties.
- [ ] Add GEMINI_KEY in Script Properties (Mat does this himself)
- [ ] Try real cards, slabs and raw
