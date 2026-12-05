# MakanLah! ☕🍽️

> **Turn a messy Singapore *"anything lah"* group chat into a MUIS Halal-verified, vegetarian-friendly, group-approved dining spot in under 90 seconds.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Cloud%20Run%20(SG)-E04F26?style=for-the-badge&logo=googlecloud&logoColor=white)](https://makanlah-211463042721.asia-southeast1.run.app)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.3-111111?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![Gemini AI](https://img.shields.io/badge/Powered%20by-Gemini%204%20%26%20Decisions%20API-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-15803D?style=for-the-badge)](./LICENSE)

**Repository:** `TeoWeiLer/JustBuildLah-Food` · **Built for:** JustBuildLah Buildathon (Singapore)

---

## Why MakanLah!?

Deciding where to eat with a mixed group of friends in Singapore gets trapped in two familiar loops:

1. **The *"anything lah"* deadlock** — everyone says *"up to you"* until nobody wants to choose.
2. **The awkward dietary reminder** — Muslim or vegetarian friends repeatedly have to speak up in chat to say *"sorry, I can't eat there."*

**MakanLah!** solves both inside one mobile-first Singapore group chat powered by **Gemini 4**, **3,747 MUIS Halal certificates**, **Singlish Voice Notes**, and an **MRT Meet-in-the-Middle** calculator.

---

## Key Features

### 🔒 Color-Coded Silent Dietary & Live Meal Locks
- **Silent Dietary Locks (Permanent per Profile):** Friends save requirements once in their profile—kept quietly active on every search without anyone having to bring them up:
  - 🟢 **MUIS Halal Locked** *(Emerald solid lock)* — strictly enforced against official MUIS Halal certification records
  - 🌿 **100% Veg Locked / Veg Options** *(Lime lock / dismissible soft pill)*
  - 🌹 **No Pork / No Beef / No Seafood** *(Rose dietary lock pills)*
- **Live Chat Meal Filters (Auto-Extracted per Meal):** Type or speak naturally in Singlish/English and color-coded filter pills update in real time:
  - 🔵 **Location / MRT Midpoint** *(Sky blue pill)*
  - 🟡 **Budget `< $X`** *(Amber gold pill — intentionally kept per-meal, not locked in profiles)*
  - 🔴 **Cuisine Vetoes `No X`** *(Coral/red pill)*
  - 🟣 **Vibes & Hawker + Quick SG Tags** *(Violet vibes, Indigo hawker, plus 1-tap `Air-Con`, `Under $15`, `Under $30`, `Veg-Friendly` quick tags)*

### 🛡️ Smart Halal Swap ("Awkwardness Shield")
- Powered by **3,747 MUIS Halal certificates**, **186 curated Halal & vegetarian-friendly Singapore restaurants**, and **70 stalls across 11 hawker centres**.
- If someone suggests a non-Halal spot in chat (e.g., *"How about Swee Choon?"*), `gemini-decision-1` + `gemini-3.5-flash-lite` detect the venue, verify MUIS status deterministically, and quietly surface **2 verified Halal same-vibe swaps** with a 1-tap **"Vote on These Swaps →"** button—zero awkwardness.

### 🎙️ Singlish Voice Notes (Gemini Multimodal Audio + `en-SG` Fallback)
- Hold or tap the mic right in the chat bar to send up to a 15-second Singlish voice note (e.g., *"Eh near Bugis tonight, under $25, must be halal and got veg options ah"*).
- Processed via **Gemini Multimodal Audio** (`POST /api/voice-note`, `gemini-3.5-flash-lite` / `gemini-2.5-flash`) with an automatic browser **`en-SG` Web Speech API** fallback—transcribing Singlish and extracting Halal, Vegetarian, Budget, and Location filters in one shot.

### 🚇 Singapore MRT "Meet-in-the-Middle" Midpoint Calculator
- Covers **25 Singapore MRT stations & interchanges** across all 6 LTA lines (`NSL`, `EWL`, `NEL`, `CCL`, `DTL`, `TEL`).
- Auto-detects stations mentioned in chat or lets you tap 2–6 friend starting points (`POST /api/midpoint`) to calculate the fairest interchange with per-friend travel distance, estimated transit time, and direct-line highlights—then locks the midpoint straight into the meal location filter.

### 🎲 "Anything Lah" Loop Breaker, Tie-Breaker, Venue Detail Sheet & Shuffle/Veto
- **Loop Breaker & "Decide For Us" Tie-Breaker (`POST /api/decide`):** Detects Singlish stalling loops (*"anything lah"*, *"up to you"*) and resolves stalled or tied votes using weighted scoring (`Love` +3, `Yes` +2, `Nope` -3 + group fit %), strictly honoring MUIS Halal & Vegetarian locks with a concise Gemini compromise explanation.
- **Venue Detail Sheet:** Tap any poll card to inspect MUIS Cert #, verification dates, registry link, signature dishes, full filterable hawker stall directory (`All` / `Halal` / `Non-Halal`), and live voter breakdown.
- **Shuffle & Pass/Veto:** Quickly pass/veto individual cards or hit **Shuffle New Picks** to roll fresh verified spots while excluding already-seen or passed venues.

### 🎉 Post-Consensus SG Action Suite
Once the group agrees (or breaks a tie), **Spot Locked!** fires with confetti, Kopi celebrating, and every handoff Singaporeans actually use:
- **3D Singapore Fly-To Map:** Google Maps Photorealistic 3D Tiles (`<gmp-map-3d>`) with an automatic zero-key **MapLibre GL 3D** fallback (`OpenFreeMap Liberty`)
- **Walking Directions & Street View** (sanitized Google Maps URLs)
- **1-Click Copy for Grab / Zig** (venue name + street address & postal code)
- **PayNow Per-Pax Split Estimator** (2–8 pax stepper, price-tier estimate or custom SGD bill input, 1-click copy)
- **1-Tap Google Calendar Invite** (pre-filled 7:00–9:00 PM SGT)
- **1-Tap WhatsApp Share** (formatted invite message ready to paste)

### 📱 Mobile-First Demo Mode & Live Multi-Phone QR Voting (`?join=1`)
- **Responsive Layout:** Full-bleed mobile-first chat (`375px–430px` safe with sticky filters & bottom sheets) on phones, expanding to a 2-column workspace on laptops.
- **Instant Demo Persona Switcher:** Tap the active persona pill in the mobile strip or open **Demo Controls** to switch between group members in 1 tap (`?as=<persona>` also supported).
- **Live Multi-Phone QR Join (`?join=1`):** Scan the room QR code on any phone to pick your profile (or add yourself) and vote live via **Supabase Realtime**.
- **Zero-Key Local Demo Mode:** Runs cleanly out of the box even without Supabase or Google Maps keys via built-in Singapore demo data and heuristic fallbacks.

### 🔐 Security & Reliability
- **Per-IP Rate Limiting:** Sliding-window throttling across AI and compute routes (`src/lib/rate-limit.ts`).
- **Payload & Media Caps:** Strict **64 KB** JSON body cap on API routes and **2 MB** cap + audio MIME allowlist (`webm`, `mp4`, `mpeg`, `ogg`, `wav`) + base64 validation on `/api/voice-note`.
- **Google Maps URL Allowlist:** `src/lib/url-safety.ts` enforces HTTPS and trusted Google Maps hostnames on all external map/direction/Street View links.
- **Hardened HTTP Headers:** `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and disables `X-Powered-By`.
- **Cloud Run Ops Endpoints:** `GET /api/health` (readiness & capability flags, zero secrets) and `GET /api/config` (browser-safe runtime config with placeholder stripping).

---

## 90-Second Live Demo Walkthrough

Works smoothly on **a single phone**, **a laptop**, or **laptop + audience phones via QR**:

| Step | Time | Action | What to Highlight |
|---|---|---|---|
| **1. Silent Locks** | `0:00–0:15` | Open MakanLah! (tap **Reset** in Demo Controls if re-running). Point to the top filter bar. | **Marcus's emerald `MUIS Halal Locked`** pill is already quietly active—no awkward reminders needed. |
| **2. Smart Halal Swap** | `0:15–0:30` | Tap starter chip **`How about Swee Choon? 🥟`** (or type it as Wei Lin). | **Awkwardness Shield** checks 3,747 MUIS certs and drops 2 verified Halal same-vibe dim sum/supper swaps with **Vote on These Swaps →**. |
| **3. Singlish Voice Note** | `0:30–0:48` | Tap the **Active Persona pill** to switch to **Priya** → tap **🎙️ Mic** and say *"Near Bugis tonight, under $25, need veg options ah!"* (or tap starter chips). | **Gemini Audio** transcribes Singlish and lights up Sky Blue `Bugis`, Amber `< $25`, and Lime `Veg Options` pills automatically. |
| **4. MRT Midpoint** | `0:48–1:00` | Tap **`MRT`** in the header → pick 2–3 stations (e.g., *Jurong East*, *Tampines*, *Woodlands*) → tap **Meet at `<Station>` →**. | Live **Meet-in-the-Middle** interchange calculation with per-friend transit times updates the location pill. |
| **5. Picks, Details & Tie-Break** | `1:00–1:18` | Tap **`Find Makan Spots`** → open a card's **Details** sheet (show MUIS Cert # / hawker stalls) → cast a mixed vote or tap **Break Tie / Decide For Us**. | Verified picks with calibrated `% fit`, **Shuffle/Veto**, and strict Halal/Veg tie-breaking. |
| **6. Consensus & SG Handoff** | `1:18–1:30` | Celebrate **`Spot Locked!`** → open **3D Map** fly-to → showcase **PayNow Split**, **Copy for Grab/Zig**, **Google Calendar**, and **WhatsApp Share**. | Full Singapore dining workflow settled in under 90 seconds! *(Bonus: tap **QR** so judges scan `?join=1` on their phones.)* |

---

## Architecture & API Overview

| Layer | Technology | Role |
|---|---|---|
| **Frontend** | Next.js 15 (App Router), React 19, Tailwind CSS 4, Framer Motion | Responsive mobile-first & desktop 2-column chat UI |
| **AI — Chat & Verification** | `gemini-decision-1` (Decisions API) + `gemini-3.5-flash-lite` | Real-time constraint extraction, loop detection, Smart Halal Swap, group-fit scoring |
| **AI — Ranking & Grounding** | `gemini-4-hydrogen` + Google Maps Grounding | Verified-first restaurant ranking with live hours, ratings & Google Maps citations |
| **AI — Audio & Tie-Break** | Gemini Multimodal Audio (`gemini-3.5-flash-lite` / `gemini-2.5-flash`) | Singlish voice-note transcription + weighted consensus tie-breaking |
| **3D Maps** | Google Maps Photorealistic 3D Tiles (`<gmp-map-3d>`) + MapLibre GL 3D | Interactive 3D Singapore fly-to & orbit with automatic zero-key fallback |
| **Data & Realtime** | Supabase (PostgreSQL + Realtime) | Profiles, rooms, chat, polls, live votes, 3,747 MUIS certs, 186 curated venues, 70 hawker stalls |
| **Hosting** | Google Cloud Run (`asia-southeast1`, Singapore) | Containerized standalone Next.js build with scale-to-zero |

<details>
<summary><strong>API Endpoints Reference</strong></summary>

- `GET /api/room` — Bootstrap room, profiles, messages, polls, votes, and MUIS count (falls back to `demo_local`)
- `POST /api/messages` — Send chat message, extract live constraints, and trigger Smart Halal Swap when a venue is mentioned
- `POST /api/voice-note` — Multimodal Singlish audio transcription & constraint hint extraction (2 MB cap, rate-limited)
- `POST /api/midpoint` — Singapore 25-station MRT midpoint calculator from selected stations or chat history
- `POST /api/recommend` — Verified-first MUIS/curated/hawker recommendation + Google Maps grounding (supports shuffle exclusions & swap polls)
- `POST /api/vote` — Upsert `Nope` / `Yes` / `Love` vote and evaluate live consensus
- `POST /api/decide` — "Anything Lah" loop breaker & weighted Halal/Veg-safe tie-breaker
- `POST | PATCH | DELETE /api/profiles` — Manage group members & recompute silent dietary locks
- `POST /api/reset` — Reset room chat/polls while preserving silent dietary profile locks
- `GET /api/health` — Readiness & capability status probe (zero secrets)
- `GET /api/config` — Browser-safe runtime config (Google Maps & Supabase public values)

</details>

---

## Local Setup

### 1. Prerequisites
- [Node.js 20+](https://nodejs.org/)
- *(Recommended)* A [Gemini API key](https://aistudio.google.com/apikey) for live AI, Voice Notes, and Maps Grounding
- *(Optional)* A [Supabase](https://supabase.com/) project for database persistence & multi-phone Realtime voting *(if omitted, MakanLah! runs cleanly in local demo mode)*
- *(Optional)* A Google Maps JavaScript API key for Photorealistic 3D Tiles *(if omitted, interactive MapLibre 3D runs automatically)*

### 2. Clone & Install
```bash
git clone https://github.com/TeoWeiLer/JustBuildLah-Food.git
cd JustBuildLah-Food
npm install --legacy-peer-deps
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local` (`.env.local` is gitignored and should never be committed):

```bash
cp .env.example .env.local
```

Populate `.env.local` with your own keys (replace placeholders):

```env
GEMINI_API_KEY=your_gemini_api_key
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=optional_supabase_service_role_key
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=optional_google_maps_js_api_key
```

### 4. Start the Dev Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser!
- Test live QR join picker directly at `http://localhost:3000/?join=1`
- Test direct persona view at `http://localhost:3000/?as=marcus`
- Verify health endpoint at `http://localhost:3000/api/health`

---

## Deploying to Google Cloud Run (Singapore)

The included [`Dockerfile`](./Dockerfile) builds a lightweight standalone Next.js production container (`PORT=8080`, scales to zero when idle).

1. **Authenticate & select your GCP project:**
   ```bash
   gcloud auth login
   gcloud config set project YOUR_GCP_PROJECT_ID
   ```

2. **Deploy directly from source to Singapore (`asia-southeast1`):**
   ```bash
   gcloud run deploy makanlah \
     --source . \
     --region asia-southeast1 \
     --allow-unauthenticated \
     --min-instances=0 \
     --max-instances=2 \
     --memory=512Mi \
     --set-env-vars="GEMINI_API_KEY=your_gemini_api_key,NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co,NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key,NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=optional_google_maps_js_api_key"
   ```
   > **Tip:** For production deployments, prefer Google Cloud Secret Manager (`--set-secrets`) over inline `--set-env-vars`, and pass public `NEXT_PUBLIC_*` build args if baking client-side env vars into the image.

---

## License

Released under the [MIT License](./LICENSE).
