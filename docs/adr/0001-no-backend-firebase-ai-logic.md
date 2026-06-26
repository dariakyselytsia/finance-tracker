# No backend: static site + Firestore + Firebase AI Logic

The main requirement is that the app is completely free. So it is a static site on GitHub Pages with Firestore (Spark plan), Google sign-in and no server of our own. Receipt recognition goes through Firebase AI Logic (Gemini Developer API, free tier on Spark). The Gemini key is kept by Firebase, not in the browser or the repository, and nobody has to enter it on their device.

## Considered options

- **Each person's own AI Studio key in `localStorage` on every device**: also free, but the key sits in the browser and has to be entered on every phone.
- **Cloud Functions as a proxy to Gemini**: needs the Blaze plan with a card, rejected because the app must be free.
- **Key in `.env` / build secrets**: the key would end up in the public bundle.

## Consequences

- The Firebase project is not linked to billing. So Gemini is limited to the free tier, but no money can be charged even if the quota is abused.
- App Check should be enabled so other sites can't spend the quota.
- Receipt photos are not stored, because Cloud Storage needs the Blaze plan.
