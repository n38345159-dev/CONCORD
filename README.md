# CONCORD

A dark chat app with servers, text channels, profiles (banners, bios, pronouns, statuses, IDs), an owner role with server settings, a live member list, typing indicators, friend requests and DMs. It also has a built-in game, **Bloxro**: a blocky 3D multiplayer obstacle course with chat bubbles and a leaderboard.

- `index.html` — the whole app in one file.
- Opened on claude.ai as an artifact, it uses the artifact runtime for shared chat, presence, sign-in and uploads.
- Opened anywhere else, it runs in **guest mode**: messages stay on that device, saved in localStorage.

## Play it as a website (GitHub Pages)

1. Repo **Settings → General → Danger zone → Change visibility → Public**. GitHub Pages on a free account only works for public repos.
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch**. Pick the branch with `index.html` and the `/ (root)` folder, then **Save**.
3. After about a minute, the site is live at `https://n38345159-dev.github.io/CONCORD/`.

The 3D engine is included in `vendor/three.min.js`, so the site has no outside dependencies besides Google Fonts.
