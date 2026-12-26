# Setup (about 15 minutes, personal Google account)
1. New Google Sheet named **Card Vault** > Extensions > Apps Script. Replace the starter code with `apps-script/Code.gs`. Save.
2. Run **setup** and approve the permissions. The log prints the private invite link.
3. Photo reading: make a key at aistudio.google.com/apikey, then Project Settings > Script Properties > add `GEMINI_KEY`. On Google's free tier, Google may use submitted photos to improve its products. Without a key, everything else still works.
4. Deploy > New deployment > Web app. Execute as **Me**, access **Anyone**. Copy the URL ending in `/exec` into `config.js`.
5. `python3 stamp.py`, commit, push. Repo Settings > Pages > main / root.
6. Text the invite link. Anyone who has it can open and edit the collection.

Later backend changes: Manage deployments > edit > New version. Never New deployment, because that changes the URL.
To cut off old links: change `FAMILY_CODE`, then run **setup** again for the new link.
