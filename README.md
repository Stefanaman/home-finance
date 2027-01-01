# Home finance

A small app for our household money plan: bills and how we split them, standing orders and key dates,
each person's outgoings and Starling spaces, and records (important numbers, address history, moving checklist).

- Plain HTML, CSS and JavaScript. No build step. Hosted on GitHub Pages and installable as an app on Windows and Android.
- Data lives in a Google Sheet on our Drive, reached through Google sign-in. **No personal data is kept in this repository.**
- Supplier logos come from `js/logos.js`: a generic list of UK suppliers. Keep it generic, because this repository is public.
- All the money rules are in `js/calc.js`. Tests: `node --test tests/*.test.mjs`.
- Try it without Google: open the app with `?demo=1` (made-up data kept in that browser only).

Setting it up: see [SETUP.md](SETUP.md).
