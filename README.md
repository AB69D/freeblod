# Free Blood Bank (v2)

Next.js 15 + TypeScript + Tailwind + Drizzle ORM + Postgres. Red/white theme, Bangla + English.

## Setup
1. `npm install`
2. `.env.example` copy kore `.env` banan; `DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL` boshan
3. `npm run db:push`  (tables + index toiri; **v1 theke upgrade korle** purono DB-te notun column lagbe, `db:push` ta kore dibe)
3b. (AI সহায়ক / `/ai`) Google AI Studio theke free `GEMINI_API_KEY` niye `.env`-e boshan (optional `GEMINI_MODEL`). Key na dile o basic search kaj kore, kintu Bangla area nam bujhte Gemini lage.
4. `npm run dev` -> http://localhost:3000

Development-e `SMS_PROVIDER=console` thakle OTP server log-e (ar form-er niche "Dev mode OTP") dekhabe. **Production-e real SMS provider dite hobe** (`bulksmsbd` ba `twilio`, `.env.example` dekho; provider-er API docs-er sathe ekbar mile nin).

## Admin
`/admin` — prothom admin toiri korte `.env`-e `ADMIN_EMAIL` ar `ADMIN_PASSWORD` (ontoto 8 okkhor) din; admin table khali thakle prothom login-e account toiri hoy. Kono default password nei. Password bodlale onno shob device logout hoy.
Roles: **owner** (shob) ar **moderator** (approve/reject/edit/trash/request; import, permanent delete, admin manage pare na).
Password bhule gele: Settings-e admin-er phone save kora thakle login page-e "পাসওয়ার্ড ভুলে গেছেন?" diye OTP reset.

## Features
- Donor phone shudhu **login kora approved donor / admin** dekhte pay (baki-der 017******** mask kora). Server theke full number pathano-i hoy na.
- Register-e **SMS OTP** (hash kore rakha, 5 min expiry, 5 attempt, 60s resend, rate limit DB-te)
- Notun donor **pending** -> admin approve korle search-e ashe (`AUTO_APPROVE=true` dile approval lage na)
- Donor login = phone + OTP; `/account`: profile edit, available on/off ("pause"), next eligible date, nijer account delete
- **Blood request** (`/requests`): OTP-verified phone diye post; donor dashboard-e matching request; `NOTIFY_DONORS_SMS=true` dile same district-er matching donor-der SMS
- Search: pagination, sort, "only eligible", "আমার এলাকা", skeleton loading; WhatsApp / SMS / call button; Share
- Admin: charts, pending approval, edit, soft delete + trash/restore, CSV import/export, activity log, multiple admin
- Terms + Privacy page + consent checkbox; Bangla/English toggle; Bangla district names
- PWA: **duita alada installable app** (niche "PWA apps" dekho), SEO (sitemap, robots, OG image, JSON-LD), security headers + CSP, CSRF origin check, self-hosted font
- Cloudflare Turnstile (optional): `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`
- DB index, tests (`npm test`), ESLint/Prettier, GitHub Actions CI, error webhook (`ERROR_WEBHOOK_URL`), `npm run backup` (needs pg_dump)

## Scripts
`dev` `build` `start` `lint` `typecheck` `test` `format` `db:push` `db:generate` `db:migrate` `backup`

Migration file chai hole: `npm run db:generate` (drizzle/ folder-e SQL toiri hobe), tarpor `npm run db:migrate`.

## Notes
- Upazila nam English-e (division/district Bangla-o ache). List: `src/data/locations.ts`, `src/data/bn-names.ts`.
- Admin panel Bangla-only.
- Sentry chaile `@sentry/nextjs` wizard chalan; ekhon `instrumentation.ts` error log + webhook kore.

## Register OTP on/off
Admin panel -> "অ্যাডমিন ও সেটিংস" -> "ডোনার রেজিস্টারে ফোন OTP যাচাই" toggle (shudhu owner change korte pare). Default ON. OFF hole register-e OTP lagbe na (Turnstile key thakle bot check hobe). Notun `app_settings` table-er jonno ekbar `npm run db:push` chalan.

## Phone lock on/off
Admin -> Settings -> "ফোন নম্বর দেখতে রেজিস্টার বাধ্যতামূলক". ON (default): number/call/WhatsApp/SMS shudhu approved donor ar admin dekhbe, onnora "রেজিস্টার করুন" button pabe. OFF: shobai dekhbe.
Notun column (address, has_chronic_disease, has_infectious_disease) ar app_settings table server start-e auto toiri hoy (`src/instrumentation.ts`); `npm run db:push` chalaleo problem nai.

## Blood request OTP on/off
Admin -> "অ্যাডমিন ও সেটিংস" -> "রক্তের অনুরোধ জমা দিতে ফোন OTP যাচাই" toggle (shudhu owner). Default ON. OFF hole `/requests`-e OTP lagbe na, shudhu phone number dilei hobe (Turnstile key thakle bot check hobe; rate limit: ek number-e din-e 3ta, ek IP-te 10ta). Notun table/column lagbe na — setting `app_settings`-e save hoy.

## PWA apps (user app + admin app)
- **User app**: site-er jekono page (`/`) theke Chrome/Edge-e header-er "অ্যাপ ইনস্টল করুন" button (ba browser menu -> Install app). Manifest: `/manifest.webmanifest`, scope `/`, red icon.
- **Admin app**: `/admin` page-e giye ekhane-i "অ্যাপ ইনস্টল করুন" button. Manifest: `/admin-manifest`, scope `/admin`, dark-red icon + "ADMIN" ribbon, nam "FBB Admin". Admin app-e public header/footer thake na.
- iPhone: Safari -> Share -> Add to Home Screen (admin app-er jonno `/admin` kholar por).
- Service worker (`public/sw.js`) shudhu offline fallback page (`/offline.html`) dey; API/donor data kono cache hoy na.
- PWA install shudhu **HTTPS (production)**-e hoy; `npm run build && npm start` ba Vercel deploy-e test korun.

## Number dekhte donor hote hobe (quick join)
- Visitor-ra donor list / rokto-onurodh-e shudhu masked number (017********) ar bistarito thikana chhara info dekhbe; call/WhatsApp/SMS button-o thakbe na. Server theke full number pathano-i hoy na.
- Lock button -> `/login?tab=join`: nam, mobile (OTP, admin setting onujayi), rokter group, division/district/upazila + sommoti dile **sathe sathe donor account toiri + login** hoy; number/call/WhatsApp/SMS dekha jay **admin approve korar por**. Boyos/thikana/last donation pore "আমার অ্যাকাউন্ট" theke.
- Admin approve na korle (pending) number masked thake; search list-e nijer profile-o approve-er por ase. (`AUTO_APPROVE=true` dile shathe shathe approve.)
- Purono donor-ra `/login`-e phone + OTP diye login kore. Full form: `/dashboard?tab=register`.
- Admin Settings-er "ফোন নম্বর দেখতে রেজিস্টার বাধ্যতামূলক" **ON** thakte hobe (default ON).

## 🆕 Request Progress Tracking + Requester Dashboard
- প্রতিটি রক্তের অনুরোধ জমা দিলে একটি **ট্র্যাকিং কোড** (যেমন `FBB-7K3QPX`) পাওয়া যায়; ব্রাউজারে সেভ থাকে।
- Status: **Submitted → Verification Pending → Verified → Donors Notified → Donor Responded → Donation Completed** (+ `Rejected`)।
- **Requester Dashboard**: `/requests` → "আমার অনুরোধ" ট্যাব অথবা `/dashboard?tab=requests`। প্রতি ২০ সেকেন্ডে নিজে আপডেট হয় (Live), টাইমলাইনসহ। অন্য ডিভাইসে কোড + ফোন দিয়ে যোগ করা যায়; লগইন করা ডোনারের নিজের ফোনের অনুরোধ আপনাআপনি দেখায়।
- **Admin** → "অনুরোধ" ট্যাবে প্রতিটি অনুরোধের "অগ্রগতি" ড্রপডাউন। "ডোনারদের জানানো হয়েছে" ধাপে গেলে একই জেলার মিলে যাওয়া ডোনারের সংখ্যা সেভ হয় (`NOTIFY_DONORS_SMS=true` হলে এখানে SMS-ও যায়)। "রক্তদান সম্পন্ন"/"বাতিল" হলে অনুরোধ নিজে বন্ধ হয়।
- লগইন করা মিলে যাওয়া ডোনার অনুরোধ কার্ডে **"আমি রক্ত দিতে পারব"** চাপলে progress নিজে "Donor Responded" হয়।
- নতুন টেবিল/কলাম (`request_events`, `request_responses`, `tracking_code`, `progress`…) সার্ভার স্টার্টে অটো তৈরি হয়; পুরোনো অনুরোধে অটো ট্র্যাকিং কোড বসে।

## 🆕 Blood Shortage Prediction
- Admin → **"ঘাটতি ও সরবরাহ"** ট্যাব + Overview-তে Shortage Alert ব্যানার। জেলা/উপজেলা অনুযায়ী, রক্তের গ্রুপ ধরে।
- **চাহিদা পূর্বাভাস** = শেষ ৩০ দিনের ×০.৭ + তার আগের ৩০ দিনের ×০.৩ (বা চলমান অনুরোধের ব্যাগ, যেটা বেশি)।
- **সরবরাহ** = ঐ এলাকার *যোগ্য* ডোনার (অনুমোদিত, available, ৯০ দিন পেরিয়েছে, হৃদ/কিডনি/লিভার ও সংক্রামক রোগ নেই), রক্তের গ্রুপ সামঞ্জস্য (O- → সবাইকে ইত্যাদি) ধরে। অর্ধেক ডোনার সাড়া দেন ধরে (`RESPONSE_RATE` in `src/lib/shortage.ts`)।
- সংকটজনক = কার্যকর সরবরাহ < চাহিদা; ঝুঁকিপূর্ণ = < ২× চাহিদা।
- **Blood Availability Report**: এলাকা × গ্রুপ টেবিল (যোগ্য ডোনার + ৩০ দিনের চাহিদা), CSV ডাউনলোড।
- ইউজার ড্যাশবোর্ড ও `/requests`-এ পাবলিক "ঘাটতি সতর্কতা" (শুধু সংখ্যা)।

## 🛠 "ইন্টারনেট সংযোগ নেই" বাগ ফিক্স
Service Worker মোবাইল ডাটায় একবার fetch ফেইল করলেই অফলাইন পেজ দেখাত (ফোন/পিসিতে নেট থাকলেও)। এখন ৩ বার রিট্রাই করে, অফলাইন পেজ নিজে থেকে বারবার চেষ্টা করে সাইটে ফিরে আসে, `sw.js` ক্যাশ হয় না (`fbb-shell-v3`)।

## 🆕 News portal (খবর)
- Header-এ **"খবর"** মেনু → `/news` (তালিকা, "আরও খবর") ও `/news/[id]` (বিস্তারিত + শেয়ার)। হোম পেজের একদম নিচে **সর্বশেষ ৫টি খবর** (পিন করা আগে)। কোনো খবর প্রকাশিত না থাকলে হোমে সেকশনটি দেখায় না।
- Admin → **"খবর"** ট্যাব: নতুন খবর লেখা (শিরোনাম, সংক্ষিপ্ত বিবরণ, বিস্তারিত, ছবি), এখনই প্রকাশ / খসড়া, প্রকাশ-অপ্রকাশ টগল, পিন ("গুরুত্বপূর্ণ"), সম্পাদনা, মুছে ফেলা। owner ও moderator দুজনেই পারবেন।
- ছবি ব্রাউজারেই ১০০০px/JPEG-এ ছোট হয়ে ডাটাবেসে থাকে (আলাদা স্টোরেজ লাগে না)। `news` টেবিল সার্ভার স্টার্টে অটো তৈরি হয়।

## 🆕 Hospital Verification System + Hospital Dashboard
- `/hospital` (Header-এ "হাসপাতাল"): **নিবন্ধন** ও **লগইন (মোবাইল + OTP)**। ফিল্ড: Hospital Name, DGHS Facility ID / Code, License Registration Number, Hospital Address (+ বিভাগ/জেলা/উপজেলা), Contact Number (মোবাইল), Verification Status (pending / approved / rejected / suspended)। DGHS ID, লাইসেন্স ও ফোন ইউনিক — ডুপ্লিকেট নিবন্ধন হয় না।
- নিবন্ধনের পর status = **pending**; অ্যাডমিন অনুমোদনের আগে কোনো ডোনার তথ্য দেখা যায় না। নিবন্ধনে ফোন OTP ডোনার-রেজিস্টারের OTP অন/অফ সেটিংয়ের সঙ্গে চলে।
- Admin → **"হাসপাতাল"** ট্যাব (পেন্ডিং ব্যাজসহ): DGHS ID/লাইসেন্স দেখে **অনুমোদন / বাতিল (কারণসহ) / স্থগিত / আবার যাচাইয়ে পাঠান / মুছুন**। owner ও moderator দুজনেই পারেন; সব কাজ Activity Log-এ থাকে।
- **অনুমোদনের পর হাসপাতাল ড্যাশবোর্ড**: শুধু **নিজের জেলার** ডোনার (জেলা সার্ভারে হাসপাতালের রেকর্ড থেকে নেওয়া হয়, রিকোয়েস্ট থেকে বদলানো যায় না), রক্তের গ্রুপ অনুযায়ী প্রস্তুত ডোনার সংখ্যা, উপজেলা/নাম/ফোন ফিল্টার, "শুধু প্রস্তুত ডোনার", এক ট্যাপে কল / WhatsApp / SMS। suspend করলে সঙ্গে সঙ্গে অ্যাক্সেস বন্ধ (প্রতি রিকোয়েস্টে স্ট্যাটাস চেক হয়)।
- `hospitals` টেবিল সার্ভার স্টার্টে অটো তৈরি হয়।

## 🗂 ফাইল গঠন (৭৭টি ফাইল — আগে ১৩৭টি ছিল)
- `src/lib/` → `utils.ts` (সাধারণ + progress + news + site), `validation.ts` (ডোনার/হাসপাতাল ভ্যালিডেশন, CSV), `auth.ts` (token, OTP, rate-limit, SMS, turnstile, settings, activity log, admin/donor/hospital session), `server.ts` (request progress, shortage), `i18n.tsx` (ভাষা + অনুবাদ ডিকশনারি)।
- `src/components/` → `Shell.tsx` (Header/Footer/PWA), `ui.tsx` (Share, Turnstile, PhoneOtp, LocationSelect), `Donors.tsx`, `Requests.tsx`, `News.tsx`, `admin/Panels.tsx` (সব অ্যাডমিন প্যানেল)।
- API URL আগের মতোই; শুধু একই গ্রুপের রুট এক ফাইলে (`/api/hospital/[action]`, `/api/donor/[action]`, `/api/otp/[action]`, `/api/requests/[action]`, `/api/admin/[section]`)।
- টেস্ট এক ফাইলে: `tests/all.test.ts` (`npm test`)।

## 🛠 Deploy ফেইল ফিক্স
`next build` টাইপ-চেকে ফেইল করছিল: ডোনারের Quick Join (`purpose="join"`) এর OTP purpose টাইপ ও API allow-list-এ ছিল না। এখন `join` সব জায়গায় যোগ করা হয়েছে (এতে `/login?tab=join` ফ্লোও আবার কাজ করবে)। এছাড়া `tsconfig.tsbuildinfo` ও ডুপ্লিকেট `tailwind.config.ts` বাদ, `.gitignore` যোগ, `tests/` টাইপ-চেক থেকে বাইরে।

## Smart AI features (added)
- Smart donor matching + explainable scores, in-app notifications, commitment/reservation (auto re-dispatch on expiry)
- Request Trust Score (OTP, account age, hospital match, duplicates, history), admin review queue
- Multi-donor fulfillment optimizer, notification fairness (quiet hours, limits, area balance)
- Privacy: in-app chat, per-request contact permission, access log, auto-close
- Emergency simulator, network resilience + recruitment priorities, outcome intelligence, transport coordination
- Impact dashboard: /impact (public) and Admin → স্মার্ট AI → ইমপ্যাক্ট
Tables/columns are created automatically at server start (no manual migration needed).

## Ambulance directory (added)
- Home page highlighted box + `/ambulance` page: district → all, upazila → only that upazila's list
- Admin → সেবা ও কনটেন্ট → অ্যাম্বুলেন্স: add / edit / delete / show-hide
- Admin dashboard now has a grouped left sidebar (drawer on mobile)

## 🗺️ থানাভিত্তিক ডোনার ম্যাপ (`/map`)
- প্রতি থানায় অনুমোদিত ডোনারের সংখ্যা (`/api/map`, শুধু সংখ্যা যায়, নাম/ফোন না)। ডোনার যত বেশি, রং তত গাঢ়। রক্তের গ্রুপ ও "শুধু এখন প্রস্তুত" ফিল্টার আছে।
- `.env`-এ `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` লাগবে (Maps JavaScript API)। Google Cloud Console-এ key-তে HTTP referrer restriction ও দৈনিক quota limit দিন। Key না থাকলে শুধু তালিকা দেখায়।
- সীমানা: `public/geo/bd-thana.geojson` (geoBoundaries, BBS / OCHA ROAP, CC BY 3.0 IGO, simplified, ২০২০)। যেসব থানার সীমানা নেই, তাদের আনুমানিক অবস্থান `src/data/thana-points.ts`-এ।

## থানা বাধ্যতামূলক
- ফর্মে থানা শুধু তালিকা থেকে বাছা যায়; সার্ভারও যাচাই করে। থানা ঠিক না থাকলে ডোনার লগইন করে আগে থানা দেন; অ্যাডমিন "থানা ঠিক করুন" ট্যাব থেকেও দিতে পারেন।
- পুরোনো ভুল ডাটা ঠিক করতে (আগে নতুন কোড deploy করুন): `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/fix-thana.sql`

## ✨ UI motion
- নতুন কোনো package লাগেনি। `src/components/motion.tsx` (Reveal, CountUp), `globals.css`-এর motion অংশ, `src/app/template.tsx` (পেজ fade)।
- শুধু transform/opacity ভিত্তিক; ফোনে "reduce motion" চালু থাকলে animation বন্ধ থাকে।
- হোমে থানা-তালিকা (`/api/map`) ও রক্তের মিল দেখার চাকা (`BloodCompat.tsx`)।

## 🌟 নতুন আকর্ষণীয় ফিচার
- **Live donor map hero** (হোম): `LiveMapHero.tsx`, `public/geo/bd-dots.json`, `src/data/thana-coords.ts`। Canvas, বাইরের কোনো সার্ভিস লাগে না।
- **SOS রাডার** (`/sos`, `/api/sos`): বাছাই করা থানার সবচেয়ে কাছের প্রস্তুত ডোনার (রোগ/বিরতি/৯০ দিন বাদ), দূরত্ব সরলরেখায় আনুমানিক।
- **রক্তের ব্যাগ মিটার** (হোম): গ্রুপ অনুযায়ী প্রস্তুত ডোনার (রক্তের মজুদ নয়)।
- **3D ডোনার কার্ড** (`/account`) ও **অনুরোধ পোস্টার** (অনুরোধ কার্ডে): ব্রাউজারেই PNG হয়; ফোন নম্বর বা রোগীর নাম থাকে না।
