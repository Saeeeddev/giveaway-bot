# Old-Bot Cleanup Guide — Reset the Production Bot (Keep Name + Users, Remove Everything Else)

> **Purpose:** you already have a Telegram bot with old code, an old database, old cron jobs and old Mini Apps deployed. This guide wipes all of that from Telegram's cloud **while keeping**:
> - the bot itself (same bot token, same **name**, same **@username**),
> - the **users** — every person who has a chat with the bot keeps that chat and can message the bot the moment the new code deploys (Telegram stores this relationship on its side; deleting code never deletes it).
>
> **It removes:** all deployed modules (handlers/endpoints/tasks/lib/schema), the entire old database (all tables and their data), all scheduled cron jobs, the deployed Mini App static site, the BotFather Mini App configurations, the custom menu button and the old command list.
>
> **When to run it:** any time before session **S11** of `spec/implementation-plan.md` (production cutover). The bot goes **silent** between the cleanup and the new deploy — plan the gap to be short, or announce maintenance to your users.

---

## 0. Read this first — the things that can go wrong

1. **NEVER use BotFather's `/deletebot`.** Deleting the bot frees the name, kills the token, and the "same bot with the same users" story is over. Everything in this guide is reversible *except* a deleted bot.
2. **Database drops are permanent.** The platform deliberately refuses to drop a table just because you deleted it from `schema.js` — drops require an explicit, individually-confirmed migration. That is your safety net, but once you confirm a drop, that table's data is gone. If the old DB holds **usernames/ids you care about**, do Step 3 (export) before anything else.
3. **Do not lose the CLI access token.** The cleanup drives everything through the `tgcloud` CLI. If the old project folder with `.tgcloud/` credentials is gone, recover the token from BotFather → your bot → **Serverless** (that panel is the full CLI-managed state, available even on a phone).
4. **Two-step law:** deploying code never touches the database, and dropping data always asks. Expect `push` and `migrate` to stay separate throughout.
5. **The push mirrors the folder exactly** — including *deletions*. This is what makes the code wipe possible, but it also means: whatever you leave in the local `tgcloud/` folder is exactly what will run. Empty folder = empty bot.

---

## 1. What you need

- The old bot's **CLI access token** (BotFather → your bot → Serverless; or the old project's `.tgcloud/` credentials).
- A machine with Node 18+ to run `npx tgcloud` commands.
- Optional but recommended: the old project folder (for a git backup); if you don't have it, `npx tgcloud pull` brings the deployed copy down.
- Ten minutes of the bot being quiet (pick a low-traffic moment).

> **Not on Serverless?** If the old bot never had BotFather's Serverless turned on (it ran on your own server/VPS via webhook), skip to Section 8 for the short external-host cleanup path. If "Telegram cloud" is where your old bot lives, you're in the right place.

---

## 2. Snapshot the current state (before touching anything)

Run all of these and save the output — this is your "what was there" record:

```bash
# In the old project folder (or a fresh one, logged in with the old bot's token):
npx tgcloud status      # what differs locally vs deployed
npx tgcloud fetch       # what is deployed, without touching your files
npx tgcloud diff        # line-by-line view
npx tgcloud tasks       # pending task queue + ALL deployed schedules
npx tgcloud webhook     # webhook state + allowed_updates + pending count
```

If you don't have the old project locally, create a scratch folder and bring the deployed copy down as your backup:

```bash
mkdir old-bot-backup && cd old-bot-backup
npm create @tgcloud/bot@latest temp
# log in with the OLD bot's CLI token when prompted
npx tgcloud pull        # writes the deployed modules to disk
git init && git add -A && git commit -m "old bot: pulled from cloud before teardown"
```

Note down from `npx tgcloud tasks`:
- how many tasks are **pending/running** — there is no per-task cancel; let the queue drain before the wipe (Step 7) or accept that pending tasks will fail once their code is gone.
- every **schedule** (cron) the old bot has — you will confirm they are all gone in Step 6.

---

## 3. Export the user list (the only data worth saving)

The new bot starts with an **empty database**. Telegram-side, your old users can still write to the bot — but the new code only "knows" a user after they interact. If you want the new bot to recognize old users from day one (and be able to broadcast to them, since the new spec's broadcast filter requires a `started` user row), export the old user list now.

**Option A — temporary export task (works from the CLI):**

1. In the backup folder from Step 2, add a small task module (e.g. `tgcloud/tasks/exportUsers.js`) that pages through the old users table and prints compact JSON lines (`console.log(JSON.stringify(row))` — the CLI captures console output; the platform prints it tagged per run). Chunk it (e.g. 1000 rows per run via a cursor input) so no single invocation overflows.
2. Push, then run it repeatedly with the cursor:

```bash
npx tgcloud push
npx tgcloud run tasks/exportUsers '{}' > users-part1.json
# …continue with the cursor each run returns, until exhausted
```

3. Keep the resulting JSON file(s) somewhere safe outside the project (they contain user ids + usernames — treat as personal data).

**Option B — BotFather DB viewer:** open BotFather → your bot → Serverless → Database — you can browse the old tables there and copy the user rows out manually. Fine for small bots.

**What to keep:** Telegram user id + username + language (and anything else you personally want, e.g. referral edges). Do **not** bother exporting giveaway/draft/task data — the new system starts fresh by design.

> **What "keeping the users" really means:** the user→bot chat relationship lives on Telegram's side and survives everything in this guide. The export is only so the *new* bot's database knows who they are. Task 11.1 of the implementation plan (or a small one-off import task you write then) inserts these rows into the new `users` table with `started=1`, which makes old users immediately count for broadcasts and referrals. Without the import, users are still able to chat — they just re-register themselves the first time they write.

---

## 4. Wipe the deployed code

`npx tgcloud push` deploys the folder exactly as it is, deletions included. So the wipe is:

1. In the project folder logged in as the **old bot**, empty the module folders — delete every file under `tgcloud/handlers/`, `tgcloud/endpoints/`, `tgcloud/tasks/`, `tgcloud/lib/`. Leave `tgcloud/schema.js` for now (Section 5 needs it to drop the tables).
2. Push:

```bash
npx tgcloud push
```

3. Verify: `npx tgcloud status` should report no deployed modules other than the schema, and the webhook should flag **out of sync** (its `allowed_updates` still lists update types with no handlers — that is expected; Step 7 fixes it). Sending any message to the bot now produces **no reply** — the bot is officially brain-dead, by design.

---

## 5. Drop the old database (table by table, deliberately)

Deleting a table from `schema.js` does **not** drop it — the platform keeps it and just labels it `undocumented`. The only sanctioned drop path is `.deprecated()` + a confirmed migration:

1. Edit `tgcloud/schema.js` so it declares **every old table, each marked deprecated** — use the declarations from your Step-2 backup so the names match the live DB exactly:

```js
// example — one line per OLD table; reason is free text
export const users      = table('users',      { /* old columns */ }).deprecated('old bot teardown');
export const giveaways  = table('giveaways',  { /* old columns */ }).deprecated('old bot teardown');
// …every old table, exactly as pulled in Step 2
```

2. Deploy the schema and review the pending drops:

```bash
npx tgcloud push          # reports pending DB changes, applies nothing
npx tgcloud migrate       # walks you through each drop, one by one
```

3. `migrate` will show each drop as **warning** status and ask for an **individual confirmation** — this is exactly the moment to double-check the table name against your Step-3 export. Never run `migrate --yes` on a warning batch; confirm each drop by hand.
4. When every old table is dropped, **delete `tgcloud/schema.js`'s deprecated declarations entirely** (or replace the whole file with the new project's schema when you get to task 11.1 — the new schema's tables are all fresh `safe` creates).
5. Verify empty:

```bash
npx tgcloud push
npx tgcloud migrate --dry-run     # must report ZERO pending changes
```

> **Lost the old schema?** If `npx tgcloud pull` didn't give you usable declarations, list the live tables via BotFather → Serverless → Database and write the deprecated declarations from those names. A drop only needs the table name to match; the columns listed are what the migration compares, so copy them from the viewer.
>
> **Changed your mind mid-drop?** Confirming only *some* the drops is fine — unconfirmed tables simply stay as `undocumented`. You can always re-run `migrate` later.

---

## 6. Kill the schedules (cron jobs) and the Mini App site

Two config blocks in `tgcloud.jsonc` behave in a way that matters here:

- Leaving the `"schedules"` block **out** does **not** remove deployed schedules — it just means "this project no longer manages them", and they **keep firing** (against code that no longer exists). To remove them all, the block must be present and **empty**:

```jsonc
{ "schedules": {} }
```

- Leaving the `"static"` block **out** leaves the old Mini App site deployed and serving. To remove the deployed site, the block must be explicitly false:

```jsonc
{ "static": false }
```

So the full "nothing left" config is:

```jsonc
{
  "$schema": "./node_modules/@tgcloud/cli/schema/tgcloud.json",
  "schedules": {},
  "static": false
}
```

Push it:

```bash
npx tgcloud push
npx tgcloud tasks      # Schedules list must now be EMPTY
```

Also visit `https://app<app_id>.tgcloud.ai/` — it should no longer serve the old Mini App.

> If a schedule somehow survives (added from a different machine's push), resolve the sync conflict the normal way: `npx tgcloud fetch`, fix locally, push — the platform stops you from silently overwriting, on purpose.

---

## 7. Resync the webhook and close the queue

1. The webhook still carries the old `allowed_updates` (Step 4 left it out of sync). Rebuild it from the now-empty handler set:

```bash
npx tgcloud webhook sync            # rebuilds allowed_updates from deployed handlers
```

2. **Pending updates:** `npx tgcloud webhook` shows how many updates Telegram still has queued for the bot. Decide consciously:
   - **Keep them** (default) — they will be delivered once handlers exist again; since the new bot handles different things, they'll mostly be no-ops or generate fresh `/start` registrations. Harmless, and nothing is lost.
   - **Drop them** — `npx tgcloud webhook sync --drop-pending` discards queued updates for good. During a deliberate teardown this is acceptable; just know that anything users sent while the bot was dark is gone.
3. Check the task queue one last time (`npx tgcloud tasks`) — if Step 2 showed pending tasks, let the queue drain to zero now (with all task modules deleted, leftover tasks may simply error out — that's fine as a terminal state; verify nothing is stuck `running`).

---

## 8. Clean the BotFather side (Mini Apps, menu button, commands, profile)

These settings live with the bot's Telegram profile, not with the code — the wipe above does not touch them.

Open **@BotFather** → `/mybots` → select your bot:

1. **Old Mini Apps** → **Bot Settings → Configure Mini App** (older clients: the `/myapps` / Mini Apps section): every old Mini App attached to this bot gets removed here — delete/deactivate each one. The user asked for old Mini Apps to be gone: this is the step that actually does it (the `static: false` push in Section 6 only removed the hosted *files*; the *bot profile attachment* is this one).
2. **Main Mini App** → under Bot Settings, if the bot has a "Main Mini App" configured (the big profile Launch button): remove it. (The new bot attaches **one** Mini App with Join `/?gw=` and Active `/browse` on the same origin — never two Mini Apps.)
3. **Menu Button** → Bot Settings → Menu Button (or `/setmenubutton`): reset it to the default commands menu, so no old Mini App URL lingers under the `≡` button.
4. **Commands** → `/setcommands`: select the bot, and clear the list (BotFather accepts deleting the list; alternatively the new bot's setup overwrites commands for all users via `setMyCommands` in task 11.1 — clearing here makes the interim state clean).
5. **Optional, cosmetic:** update the bot's Description/About/Description Photo via `/setdescription`, `/setabouttext` — nothing breaks if you skip this.

**One edge case:** if the old *code* ever called `setChatMenuButton` for *specific* users, those users keep their per-user button until the new bot's setup sets the global default (`setChatMenuButton` with no chat id, which task 11.1 does) or the user resets it. A global re-set covers everyone as soon as the new bot runs its one-time setup.

---

## 9. Final verification checklist

Every line must be true before you call the bot "clean":

- [ ] `npx tgcloud status` — clean, no drift, no stray modules flagged.
- [ ] `npx tgcloud migrate --dry-run` — **zero pending changes** (DB empty and consistent).
- [ ] `npx tgcloud tasks` — queue empty, **Schedules list empty**.
- [ ] `npx tgcloud webhook` — in sync; `allowed_updates` matches the deployed handler set (empty).
- [ ] `https://app<app_id>.tgcloud.ai/` — no longer serves the old Mini App.
- [ ] Sending `/start` to the bot from a real account — **silence** (no handlers).
- [ ] BotFather: no Mini Apps attached, no Main Mini App, menu button = default, commands cleared.
- [ ] The bot's **name and @username unchanged**; the bot still appears in search; old chats with users still open and can send messages to it.
- [ ] User export file(s) from Step 3 saved somewhere safe (outside the repo).

The bot is now an empty shell with its identity and its audience intact. Proceed to **session S11 of `spec/implementation-plan.md`** to deploy the new system into it — and import the saved user list there if you want old users recognized immediately.

---

## Appendix — If the old bot was NOT on Telegram Serverless

For a bot that ran on your own hosting (polling or a webhook to your server):

1. **Stop the old process** on your host (systemd/pm2/Docker — whatever runs it) so it stops consuming updates.
2. **Remove the webhook** (if it used one): `curl "https://api.telegram.org/bot<OLD_TOKEN>/deleteWebhook?drop_pending_updates=false"` — replace `true` if you also want queued updates discarded.
3. **Delete the old codebase and its database** on your server, and cancel the hosting/cron jobs you had for it. Nothing of it lives on Telegram's side except the bot profile settings below.
4. **BotFather cleanup** — identical to Section 8 above: remove Mini Apps, Main Mini App, menu button, commands.
5. **Keeping the users:** exactly as in Section 3's note — the user chats live on Telegram's side and survive; if your old DB has the user ids, keep that export for the new bot's import.
6. Then turn on **Serverless** for the bot (BotFather → your bot → Serverless → enable) and continue with task 11.1 of the implementation plan.

> Either way, the rule from Section 0 stands: **never `/deletebot`** — the name and the user relationship are the two assets you are preserving, and that command destroys both.
