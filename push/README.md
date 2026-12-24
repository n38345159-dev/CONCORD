# 📬 Concord notification helper

This little program makes Concord send **real notifications even when Concord is closed**, like Discord, Gmail or Roblox do.

Only **one person** (the Concord owner) sets it up. Everyone else just taps **🔔 Turn on real notifications** in Concord.

It runs for free on **Cloudflare Workers**. The free plan gives about 100,000 requests a day, which is plenty. No credit card needed.

---

## How to put it online (about 5 minutes)

You need a free Cloudflare account: <https://dash.cloudflare.com/sign-up>. Ask a parent to help make it.

### Option A: one-tap button

Tap this button and follow the steps. Sign in with GitHub when it asks.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/n38345159-dev/CONCORD/tree/claude/eager-cannon-or329r/push)

If the button gives an error, use Option B. It does the same thing.

### Option B: import it from GitHub

1. Go to <https://dash.cloudflare.com> and sign in.
2. In the menu, tap **Compute (Workers)** → **Workers & Pages** → **Create** (blue button).
3. Pick **Import a repository** and connect your **GitHub** account when it asks.
4. Choose the **CONCORD** repository.
5. Fill in the settings:
   - **Project name:** `concord-push`
   - **Branch:** `claude/eager-cannon-or329r` (the branch your Concord website uses)
   - **Root directory:** `push` ← important!
   - Leave everything else as it is.
6. Tap **Deploy** and wait about a minute until it says it's done.

### Then connect it to Concord

1. In Cloudflare, open your new **concord-push** worker and copy its link. It looks like
   `https://concord-push.yourname.workers.dev`
2. Open that link in a new tab. It should say **✅ Concord notification helper is running.**
3. In Concord, go to **Settings → 👑 Owner settings → 📬 Notifications when Concord is closed**.
4. Paste the link, tap **🔌 Test the link** (it should say ✅), then tap **Save**.

That's it! 🎉

> **Tip:** if a build fails with “root directory not found”, check **Settings → Builds → Production branch** is `claude/eager-cannon-or329r`. **Retry build** re-runs the old build, so a new build only starts when new code is pushed to that branch.

---

## What everyone else does

- **Computers, Chromebooks, Android:** tap **🔔 Turn on real notifications** in Concord (on the first popup, or in Settings → My account) and choose **Allow**.
- **iPad and iPhone:** Apple only allows this for websites on the Home Screen:
  1. In Safari, open Concord → tap **Share** → **Add to Home Screen**.
  2. Open Concord from the new icon on the Home Screen.
  3. Settings → My account → **Turn on real notifications** → **Allow**.

You get a notification for **DMs**, **group chats** and when someone **@mentions** you.

---

## Is it safe?

- **Message text is never saved.** Notifications show what the message says, so the text passes through the helper on its way to the device, but the helper doesn't store or log it. Anyone can turn this off for their own DMs in Settings → My account → Privacy, and then their DMs just say "💬 sent you a message".
- **No fake notifications.** Every request is signed with the sender's Concord key, so nobody can pretend to be someone else or sign up someone else's device.
- **No spam.** Each person can send at most 20 notifications a minute.
- **No secrets to copy.** The helper makes its own keys the first time it runs and keeps them in its own storage.
- It only talks to real push services (Apple, Google, Mozilla, Microsoft).

## For grown-ups / developers

- `src/index.js` is a Cloudflare Worker with one SQLite-backed Durable Object (`PushStore`). It stores push subscriptions and the VAPID key pair.
- Endpoints: `GET /vapid`, plus `POST /sub`, `POST /unsub` and `POST /notify`. Each POST takes a NIP-01 signed event (kind 27235, tag `t` = `concord-push-*`), checked with BIP-340 Schnorr and allowed to be at most 5 minutes old. Replays are refused.
- Payloads use Web Push `aes128gcm` encryption (RFC 8291) with VAPID (RFC 8292).
- Deploy from your computer instead: `cd push && npm install && npx wrangler deploy`.
