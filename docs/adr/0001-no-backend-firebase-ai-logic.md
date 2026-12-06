# No backend: static site + Firestore + Firebase AI Logic

The main requirement is that the app is completely free. So it is a static site on GitHub Pages with Firestore (Spark plan), Google sign-in and no server of our own. Receipt recognition goes through Firebase AI Logic (Gemini Developer API, free tier on Spark). The Gemini key is kept by Firebase, not in the browser or the repository, and nobody has to enter it on their device.

## Considered options

- **Each person's own AI Studio key in `localStorage` on every device**: also free, but the key sits in the browser and has to be entered on every phone.
- **Cloud Functions as a proxy to Gemini**: needs the Blaze plan with a card, rejected because the app must be free.
- **Key in `.env` / build secrets**: the key would end up in the public bundle.

## Consequences

- The Firebase project is not linked to billing. So Gemini is limited to the free tier, but no money can be charged even if the quota is abused.
- Firebase AI Logic enforces App Check (the console turns it on for projects set up since July 2026), so every request carries an App Check token; App Check starts with the app, so Firestore requests carry one too and Firestore can enforce it as well. The attestation is Google Cloud Fraud Defense (formerly reCAPTCHA Enterprise), free up to 10 000 assessments a month without billing; tokens live a day, so two people use a few dozen a month. reCAPTCHA Classic (v3) was rejected as deprecated.
- Receipt photos are not stored, because Cloud Storage needs the Blaze plan.
