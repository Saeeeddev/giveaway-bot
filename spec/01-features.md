# Features Specification

> **Status:** Phase 1 product contract. Remaining `TBD` items are listed in §6 and given engineering defaults in the technical spec §20.
> **Planned Spec Docs:** `spec/01-features.md` (this file) → `spec/02-technical-spec (1).md` → `spec/03-testing-qa.md` → `spec/implementation-plan.md` (short sessions). Archive: `spec/implementation-plan-full.md`.

---

## 1. Product Overview

A high-scale Telegram Bot with **one Telegram Mini App** (two giveaway pages in Phase 1; game pages added in Phase 2 in the same app) supporting giveaways now and Star-based group/channel games in the next release.

- **Phase 1 (Current):** Complete Giveaway system (bot + one Mini App with Join and Active pages), Profile, Referrals, Commands, News/Support, and full 3-language support.
- **Phase 2 (Reserved):** A game **arena** where users create and share games (e.g. Poker, Russian Roulette) built on game types we design, other users play them (in the bot, in the **same Mini App**, or in group chats/channels), and the winner receives a gift/prize. Not implemented in Phase 1, but its menu entry, Stars balance hooks, isolated code module, and Mini App `/arena` folder must be reserved from the start.

---

## 2. UI & Design Standards

- **Icons:** Use custom emojis from [`tgiosicons`](https://t.me/addemoji/tgiosicons) consistently across all bot messages and buttons.
- **Button Placement (Strict Distinction):** Every screen explicitly separates:
  - **Inside-box buttons** (rounded buttons rendered *inside* the message bubble above the timestamp) — used for primary actions, choices, presets, and toggles.
  - **Outside-box buttons** (rectangular inline keyboard buttons rendered *below* the message bubble) — used for navigation (`Menu`, `← Back`, `Delete draft`), deep-links (`Add the bot...`), and the Main Menu under the banner photo.
- **Telegram Modern Bot UI (Premium enabled):** Match the reference layout using Telegram's rich formatting features (owner has Telegram Premium):
  - **Native Telegram tables** (key-value rows with alternating shading) for Draft, Active Giveaway, and Edit summaries.
  - Colored/styled buttons (`Green`, `Blue`, `Red`, `Default`), blockquotes, and collapsible/expandable sections (`Off (N)`, `All settings`).

---

## 3. Main Menu Structure

Reference banner: [startbanner.jpg](./startbanner.jpg)  
All buttons below are **outside-box** (below the banner photo):

| Row | Left Button | Right Button | Action / Type |
| --- | --- | --- | --- |
| 1 | `Create a game` *(full width, highlighted)* | — | Phase 2 placeholder ("Coming soon") — will open the game arena creation flow (see 5.1) |
| 2 | `Giveaways` *(full width)* | — | Opens Giveaways submenu |
| 3 | `Active giveaways` *(full width, Web App)* | — | Opens the Mini App **Active Giveaways page** (lists every active giveaway running inside the bot — see 4.2) |
| 4 | `Profile` | `Referrals` | Bot views |
| 5 | `Commands` *(full width)* | — | Bot view |
| 6 | `News` *(link)* | `Support` *(link)* | External Telegram links (Channel / Group) |
| 7 | `Language` *(full width)* | — | Language selector (FA / EN / RU) |

> *(Excluded for Phase 1: `Subscription` and `Top chats`.)*

---

## 4. Core Features (Phase 1)

### 4.1 Giveaways

Clicking **Giveaways** opens the **Channel giveaways** menu:
- Description + blockquote explaining how giveaways work (posts to channel, verifies entries & grants tokens, picks winners, publishes results).
- **Inside-box buttons:** `Create giveaway` (green), `My giveaways` (blue). *(No `My APIs` option.)*
- **Outside-box buttons:** `Menu` (red).

#### A. Create Giveaway Wizard

1. **Channel or chat**
   - Pick where the giveaway runs: forward a post, send link/`@username`/ID, or tap a previously connected channel/chat (bot must be admin).
   - **Inside-box buttons:** Previously added channels/chats (e.g. `Details MemeZone`), `Cancel` (red).
   - **Outside-box buttons:** `+ Add the bot to a channel` (deep-link), `+ Add the bot to a chat` (deep-link).
2. **Subscriptions**
   - Add up to **10** required channels/chats one by one (`@username`, link, or forwarded post; bot must be admin). Pre-populated with Step 1's channel. If the creator is admin in added channels, the post can also publish there.
   - **Inside-box buttons:** `Remove «name»` (red, per channel), `Next` (green), `No required channels` (default).
   - **Outside-box buttons:** `← Back` (default).
3. **Giveaway Post** *(post-only — no separate prize/NFT-GIF step)*
   - User sends the ready giveaway post directly (text and/or media such as photo/video/GIF with caption, preserving Telegram formatting).
   - **Inside-box buttons:** *(none)*
   - **Outside-box buttons:** `← Back` (default).
4. **Winners**
   - Pick winner count **1 to 1000** via buttons or typed number.
   - **Inside-box buttons:** Row 1: `1`, `3`, `5`, `10` · Row 2: `20`, `30`, `50`.
   - **Outside-box buttons:** `← Back` (default).
5. **Start (Posting Time)**
   - Choose when to publish to the channel.
   - **Inside-box buttons:** `Right away` (green), `Schedule` (blue).
   - **Outside-box buttons:** `← Back` (default).
   - *(If `Schedule` is selected and no timezone is saved yet → prompts **Timezone setup** first.)*
6. **Join Button Text & Colour**
   - **Step 6a — Text** (up to 40 chars; bot appends & live-updates participant count):
     - **Inside-box buttons:** `Join` | `Claim`, `Gimme` | `Get it`, `Claim the gift` | `Take part`, `Custom text` (full width).
     - **Outside-box buttons:** `← Back` (default).
   - **Step 6b — Colour** (colours the whole button under the channel post):
     - **Inside-box buttons:** `Green` (green), `Blue` (blue), `Red` (red), `Default` (default).
     - **Outside-box buttons:** `← Back` (default).
   - *(The Join button under the channel post is a deep-link that opens the **bot** (not the web app) and shows the participant conditions screen — see 4.1 C.)*
7. **Results (End Condition)**
   - Choose when results are announced:
     - **Inside-box buttons:** `By time` (blue), `By participant count` (blue).
     - **Outside-box buttons:** `← Back` (default).
   - **7a — By participant count:** Draws as soon as the target is reached; **automatic fallback draw after 3 months** if not reached.
     - **Inside-box buttons:** `100`, `500`, `1000`, `5000` (single row; or type custom number).
     - **Outside-box buttons:** `← Back` (default).
   - **7b — By time:** Prompts **Timezone setup** if not saved yet, then asks for results date/time (understands formats like `30.09 18:00`, `tomorrow 18:00`, `in 3 days` in FA/EN/RU).
     - **Inside-box buttons:** `In 1 day`, `In 3 days`, `In 7 days` (single row).
     - **Outside-box buttons:** `← Back` (default).
   - **7c — Results in channel:** Choose how winners are published in the run channel. Default: `Separate post`.
     - **Inside-box buttons:** `Separate post` (green, default) | `Reply to post` | `Edit original post`.
     - **Outside-box buttons:** `← Back` (default).
   - **Timezone setup (when needed):** Asks *"What time is it for you right now? Send it like this: `14:30`"*.
     - **Inside-box buttons:** *(none)*
     - **Outside-box buttons:** `← Back` (default).

#### Draft Review & Launch Screen
Displayed after Step 7 as `Giveaway #<id> · draft`, formatted with structured tables and expandable sections:

- **POST table:** Channel, Post (length summary), Picture/Media type, Button (text & colour). *(No `Gift link`.)*
- **RESULTS table:** Winners, Start time, Results trigger (date/time or participant target), Results in channel (`Separate post` / `Reply to post` / `Edit original post`). *(No `Results video`.)*
- **ENTRY FILTERS table + collapsible `Off (N)` block:**
  - Active by default: `Subscription`, `Captcha` (`on`/`off`).
  - Optional filters *(details TBD)*: `Premium only`, `Profile filters`, `Account level`, `Channel boosts`, `Countries`. *(No `NFT in the profile`.)*
  - *(Every filter/task enabled here becomes a required step on the Mini App Join page — see 4.2.)*
- **TOKENS table:**
  - `Per friend`: `+1 token`, 5th friend `+2 more`, 10th `+5 more`.
  - `Daily token`: daily return visit grants a token (boosts channel post views).
  - `Friends only`: `off` / `on`. When **on**, only users who started the bot through someone's referral/invite link (`referred_by` is set) may join this giveaway. When **off**, anyone who meets the other conditions may join.
- **Inside-box buttons:**
  - `See the post` (live preview)
  - `Launch giveaway` (green)
  - `Post and button` | `Entry filters`
  - `Time` | `Results` *(Results also edits the end condition and `Results in channel`)*
  - `Daily token: on/off` (green when on / red when off)
  - `Friends only: on/off` (green when on / red when off)
- **Outside-box buttons:** `Delete draft` (red) | `Menu` (default).

#### Launch Confirmation Prompt
Shown after tapping `Launch giveaway` (*"Launch giveaway `#<id>` now? The post goes out in «Channel» right away / at `<scheduled time>`."*):
- **Inside-box buttons:** `Yes, launch` (green) | `No` (default).
- **Outside-box buttons:** *(none)*.

#### Active Giveaway View (After Launch)
Once confirmed, the bot shows the live management card **`GIVEAWAY #<id>`** plus a separate posted notification:

1. **Live Management Card (`GIVEAWAY #<id>`):**
   - **Summary native table:** `Status` (`running` / `scheduled` / `finished` / `cancelled`), `Channel`, `Participants` (e.g. `4 · tokens: 8`), `Winners`, `Results` (date/time or target count).
   - **Collapsible section:** `All settings` (expands full configuration).
   - **Inside-box buttons:**
     - `Edit` | `Link trackers`
     - `Draw the results now`
     - `Cancel giveaway` (red)
   - **`Link trackers` screen:** referral/invite stats for this giveaway — total participants who arrived via a referral link, count of distinct referrers, and a per-referrer list (`<name or @username> · <N> invited participants`). Empty state when nobody joined via a referral.
     - **Inside-box buttons:** *(none)*
     - **Outside-box buttons:** `← Back`
   - **Outside-box buttons:**
     - `Open post` (link to channel post)
     - `← Back`
2. **Posted Notification Message:** *"Giveaway `#<id>` is posted in «Channel»."*
   - **Inside-box buttons:** *(none)*
   - **Outside-box buttons:** `Open post` (link to channel post).

#### Edit Running Giveaway View
Opened via `Edit` (`What to change in giveaway #<id>`):
- **Blockquote:** *"The text, picture and button change right in the channel. New conditions apply to people who join after the edit, and to the winners check."*
- **Native tables** (same 4 tables as Draft — excluding `Gift link`, `Results video`, and `NFT in the profile`):
  - **POST table:** Channel, Post, Picture, Button.
  - **RESULTS table:** Winners, Start, Results, Results in channel (`Separate post` / `Reply to post` / `Edit original post`).
  - **ENTRY FILTERS table + collapsible `Off (N)`:** Subscription, Captcha, plus off-filters.
  - **TOKENS table:** Per friend, Daily token, Friends only, plus live **`Participants`** (`<count> · tokens: <total>`).
- **Inside-box buttons:**
  - `Post and button` | `Entry filters`
  - `Time` | `Results` *(Results also edits `Results in channel`)*
  - `Daily token: on/off` (green when on / red when off) *(no `Friends only` toggle once running)*
- **Outside-box buttons:** `← Back`.

#### B. My Giveaways
Opened via `My giveaways` (blue inside-box button in the Channel giveaways menu):
- Header: `My giveaways`.
- **Inside-box buttons:** One full-width button per user giveaway formatted as `<status indicator> #<id> · <Channel> · <N> participants` (e.g. `🟢 #2860 · Details MemeZone · 4 participants`; paginated when user has many giveaways).
- **Outside-box buttons:** `← Back`.
- **On click:** Opens that giveaway's **Active Giveaway View** (`GIVEAWAY #<id>`, or Draft screen if still a draft), where tapping the collapsible `All settings` expands the full `Post`, `Results`, `Entry filters`, and `Tokens` + `Participants · tokens` summary inline (excluding `Gift link`, `Results video`, and `NFT in the profile`). From there the owner can `Edit`, view `Link trackers`, `Draw the results now`, `Cancel giveaway`, or `Open post`.

#### C. Participant Entry Flow (Bot Conditions Screen)
The `Join` button under the giveaway post in the channel **does not open a web app directly**. It is a deep-link that opens the **bot** (with the giveaway ID as the start parameter), where the participant first sees the conditions screen:

- **Title:** `🎟 Giveaway #<id> in «<Channel>»`
- **Blockquote:** *"Meet the conditions below and tap «Join». The bot checks everything and gives you a token."*
- **Conditions list** — one line per requirement configured for this giveaway, each marked `❌` (not met) or `✅` (met), with details when useful (e.g. *"Account level at least 2: yours is 0"*):
  - `Subscription to «<Channel>»` (one line per required channel/chat)
  - `Captcha`, `Telegram Premium required`, `Account level`, `Channel boosts`, `Countries`, and any other enabled entry filter
  - `One device, one entry` *(shown on every giveaway, as in the reference screenshots)*
- **Buttons** *(rectangular, below the message)*:
  - `Subscribe to «<Channel>»` — one per required channel not yet joined (link to the channel)
  - `Join` *(highlighted, with Web App icon)* — opens the Mini App **Join Giveaway page** to complete the tasks and enter. The URL is the same Mini App origin with this giveaway's id (`?gw=<id>`).
  - `Check again` — re-verifies all conditions and updates the message in place
  - `Open post` — link to the channel post
- The same conditions are shown again inside the Mini App Join page (see 4.2).

*(Reference screenshots: giveaway #2908 and #2703 condition screens.)*

---

### 4.2 Mini App (one Web App, two pages)

The product ships **one Telegram Mini App**: one BotFather attachment, one hosted origin (`https://app<app_id>.tgcloud.ai/`), one Vite/React codebase. Join and Active are **two pages** with **separate visual design** (layout, colors, copy may fully diverge). They share code (Telegram SDK, `Serverless.call`, i18n, condition/task/join components). Tapping a card on Active **must not** open another Mini App.

**Phase 2:** Games are **more pages in this same Mini App** (`/arena`, `/game/...`), not a second Mini App. Phase 1 only reserves the route and an empty folder.

#### 1. Join Giveaway Page — Participant Task & Entry Flow *(UI details: TBD)*

**Purpose:** The page where a participant **completes every task the giveaway requires and then joins the giveaway.** Participants cannot enter until all required tasks are done. It is opened from the `Join` button on the bot's conditions screen (see 4.1 C), which itself is reached from the `Join` button under the channel post. The page reads the giveaway id from the Mini App URL query (`?gw=<id>`). Same Mini App as Active; different page and look.

**Flow:**
1. **Giveaway details & conditions:** Shows the giveaway info (channel, post summary, number of winners, results trigger/date, current participant count) and the same conditions list shown in the bot (`✅`/`❌` per requirement, including `One device, one entry`).
2. **Task checklist** — only the tasks the owner configured in the giveaway's **Entry Filters** are shown, each with a live status (pending / done / failed):
   - **Captcha** — participant must solve it (if `Captcha` is on).
   - **Required channel/chat subscriptions** — participant joins each required channel/chat (up to 10) and taps verify; the bot checks membership.
   - **Other required tasks/activities, if enabled by the owner** — e.g. `Channel boosts` (boost the channel), `Premium only`, `Profile filters`, `Account level`, `Countries`, and any future activity-type tasks. *(Exact task types & verification logic: TBD.)*
3. **Join:** The `Join` action unlocks only once all required tasks are completed. On success the participant is registered in the giveaway, receives their first token, and sees their participant status.
4. **After joining:** Shows token balance, personal friend-invite link (`Per friend` tokens), and `Daily token` claim if enabled.
5. **Edge states:** Already joined, giveaway finished/cancelled, participant not eligible (shows which requirement failed and why).

#### 2. Active Giveaways Page — Browse Active Giveaways *(UI details: TBD)*

**Purpose:** A page that **shows all active giveaways running inside the bot** (not only the user's own), so any user can browse them.
- Opened from the Main Menu `Active giveaways` Web App button.
- Each giveaway is displayed as a card with key info (channel, giveaway summary, participants count, winners, results date/target).
- Tapping a giveaway **does not open another Mini App or page origin**. Its details, conditions, task checklist, and `Join` action are shown **directly inside the Active Giveaways page** (inline detail view with a back action to the list), so the user can complete the tasks and enter without leaving it.
- *(Sorting, filtering, pagination, and whether scheduled/not-yet-started giveaways are listed: TBD.)*

Both pages must respect the user's selected language (including RTL layout for Farsi).

---

### 4.3 Profile
Matches reference card layout (`Main menu › Profile` breadcrumb, `PROFILE` title, summary blockquote + info blockquote), scoped to **Stars** and **Stats** for Phase 1 (extensible for Phase 2):
- **Summary blockquote:** `Stars: <balance>` *(extensible later for status/other currencies)*.
- **Info blockquote:**
  - `Stars`: balance, withdrawals, and what to spend on.
  - `Stats`: user's giveaways and wins *(later includes games & wins)*.
- **Inside-box buttons:** *(none)*
- **Outside-box buttons:**
  - Row 1: `Stars` | `Stats`
  - Row 2 (full width): `Menu`

---

### 4.4 Referrals
- Shows simple localized placeholder/overview text explaining the referral program (partners will earn a share of bot revenue or equivalent rewards from invited users — exact rates & payout logic TBD later).
- Displays the user's personal referral link and invited-user count; `referred_by` attribution is tracked in the database from day one so early referrals are preserved.
- **Inside-box buttons:** *(none)*
- **Outside-box buttons:** `Menu` *(optional Share Link button)*.

---

### 4.5 Commands
- Clean reference message listing initial bot commands (e.g. `/start`, `/menu`, `/giveaways`, `/profile`, `/language`, `/help`) with brief localized descriptions.
- **Inside-box buttons:** *(none)*
- **Outside-box buttons:** `Menu`.

---

### 4.6 News & Support
- **News:** External link button opening the official Telegram **News channel**.
- **Support:** External link button opening the official Telegram **Support group**.

---

### 4.7 Multi-Language Support (i18n) & Language Selector
- Supported languages: **Farsi (`fa`)**, **English (`en`)**, **Russian (`ru`)**.
- **Language Selector screen** (opened from Main Menu `Language` button):
  - Multilingual header & explanation so any user can read it immediately.
  - **Inside-box buttons:** *(none)*
  - **Outside-box buttons:**
    - Row 1: `🇷🇺 Русский` | `🇬🇧 English` (active language displays `✅` and updates in-place immediately)
    - Row 2 (full width): `🇮🇷 فارسی` (`✅` when active)
    - Row 3 (full width): `Main menu` (localized immediately upon switch)
- Applies consistently across all bot messages/menus/notifications AND both Mini App pages (Join and Active, including RTL layout for Farsi). Phase 2 game pages use the same language.

---

## 5. Reserved for Phase 2 (Architecture Only)

### 5.1 Create a Game (Game Arena)
- **Concept:** The bot is an **arena**, not a game-development platform. Users do **not** build games. We design and ship the game types (e.g. **Poker**, **Russian Roulette**, more later); users create a game session of a chosen type inside the bot, share it, and other users play it.
- **Flow (high level):**
  1. User taps `Create a game`, picks a game type, and configures the session (e.g. players, entry rules, the gift/prize the winner receives).
  2. The bot generates a shareable game (link/invite) the creator can send to users, groups, or channels.
  3. Participants join and play — in the bot, in a Telegram group chat/channel, or inside the **same Mini App** (game pages; not a second Mini App).
  4. When the game ends, the **winner receives the gift/prize**.
- **Open points (TBD):** game types for the first release, Telegram Stars role (entry fees / prize funding / creator fees), prize and gift handling and payout, fairness/randomness rules, player limits, and the web-app game UI.
- **Phase 1 requirement:** Keep button/hook reserved and isolate the domain layer so adding games later requires zero refactoring of the giveaway or wallet core.

---

## 6. Remaining TBD items

These stay open until product copy or screenshots arrive. Engineering defaults live in the technical spec §20 and may be overridden without changing architecture.

- Join-page and Active-page visual UI details (§4.2)
- Active-page sorting, filtering, pagination, and whether scheduled giveaways are listed (§4.2.2)
- Exact verification UX for optional entry filters beyond the rules in §4.1 / §4.2 (`Premium only`, `Profile filters`, `Account level`, `Channel boosts`, `Countries`)
- Referral payout rates (§4.4)
- Official News channel and Support group URLs (§4.6)
- Phase 2 game types, Stars roles, prizes, fairness, and game UI (§5.1) — games stay pages of the one Mini App (§4.2)