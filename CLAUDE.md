# Concord: rules for every update

## 📰 "What's new" menu (required for EVERY update)
The owner's rule: whenever a new version of Concord comes out, tell users what was added,
fixed or removed, like Discord does.

For every release:
1. Bump `VERSION='x.y.z'` in `index.html` and every `?v=x.y.z`.
2. Add a new entry at the **top** of the `CHANGELOG` array in `index.html`:
   `{v:'x.y.z', d:'Mon D, YYYY', t:'Short title', i:[['new','…'],['fix','…'],['gone','…']]}`
   - `new` = added (green NEW), `fix` = changed or fixed (blue FIXED), `gone` = removed (red REMOVED).
   - Write short, kid-friendly lines with an emoji, the way the owner talks to users.
3. The menu pops up once for everyone whose last seen version (`LS seenVer`) is older.
   New accounts skip it. Users can reopen it from Settings → My account → 📰 What's new.

## Other standing rules
- "Sync" / "sync": copy features from Talk With The Frog (https://n38345159-dev.github.io/Twf/),
  but never its name or images, and never remove things Concord has that Twf doesn't.
- Games must be original: no copyrighted characters and no copies of specific existing games.
- Send screenshots of every new feature.
- Build the single-file version with `python3 tools/build_single.py` before committing.
