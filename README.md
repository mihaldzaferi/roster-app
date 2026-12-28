# Roster

Expo app for music publishers, managers and their writers, on a Supabase backend: sign-in,
workspaces, live updates between people, and access rules enforced by the database.

Offline demo with no backend: `npm run build:demo` (see Web version below).

## Run it

```bash
npm install
npx expo start
```

Then scan the QR code with **Expo Go** on your phone (iPhone camera or the Expo Go app),
or press `i` for the iOS simulator / `w` for the browser.

As it is, the app runs on example data. To use a backend, copy `.env.example` to `.env` and fill it in.

### Calendar sync on your iPhone

Syncing to the Calendar app uses `expo-calendar`, which isn't in Expo Go. Install the app on your
phone instead (needs Xcode 26.4 or newer, and the iPhone plugged in):

```bash
npx expo run:ios --device                          # development build, loads code from `npx expo start`
npx expo run:ios --device --configuration Release  # standalone, works away from your computer
```

Then go to **Schedule → Month → Sync → Connect** (or tap your avatar → **Calendar sync**). Roster creates a calendar called *Roster* (in iCloud
when available) and keeps it in step with the app while it's open.

### Web version

```bash
npm run build:web
```

This writes `dist/roster.html`: one self-contained page with the app's code, icons and sound
inlined, built from the same screens as the phone app. It runs from any web host or opened straight
from disk. `dist/` also holds Expo's regular multi-file export, which works when served from the
root of a site.

In a browser window at least 900px wide it becomes a desktop app (`src/lib/layout.ts`):

- a sidebar instead of the tab bar (icons only below 1200px), with the roster and your account
- pages in two columns or card grids, a full-size month calendar, forms as dialogs over the page
- a Back button on detail pages that always goes back inside the app
- motion: sections fade up in turn, cards lift under the pointer, numbers count up, bars grow in
- keys: **N** new task, **Esc** closes a dialog, **Cmd+Z** / **Cmd+Shift+Z** undo and redo
- opening the site or signing in starts on Home; a reload stays on the page you were on
- profile photos open a cropper (drag to move, slider or trackpad to zoom); phones use the system crop screen

Narrower windows get the phone layout. The phone app itself doesn't change. Changes are saved in
that browser only (Profile → **Reset example data** brings the example data back), so they don't
reach other people or devices. With the backend, Calendar sync gives each person a private
subscription link for Apple Calendar on a Mac, Google Calendar or Outlook (see Backend).

## What's in it

- Four tabs (Home, Schedule, Songs, Tasks); Profile opens from the avatar in the top-right corner
- Manager and writer views (switch under **Profile → View the app as**)
- Home with greeting by time of day and weekday, tasks at the top, KPIs, sessions, follow-ups and roster; every number and list opens the full view
- Sessions (with Hold status and an optional start/end time picked from a list of half hours), editable after booking, calendar with month view, and real sync to the phone's Calendar app (timed events when a session has a time). A session dated in the past is logged as Completed
- Booking a session offers the studios used before (picking one fills in its address, city and country) and saves new ones; other writers and producers who took part are picked from your contacts or typed in, and new names are saved as contacts
- Every session shows who booked it (with their email, so writers know whom to ask), and tasks show who they're from
- Calendar subscriptions: a private link per person that Apple Calendar (Mac, iPhone), Google Calendar and Outlook subscribe to and refresh by themselves. Sessions you can see and your own task deadlines; events link back to Roster
- Schedule can show everyone, just you (your own tasks), or one writer's sessions and tasks
- Date pickers step a day at a time or open a month calendar for dates further ahead
- Songs with status pipeline, publishing and master splits (with 100% check; add roster writers or anyone by name to a split; every party has its own colour in the split bar), audio versions as links (Dropbox, Drive, SoundCloud…) and comments. Managers delete a song from its page, after a confirmation
- Songs on desktop as a list like a spreadsheet (artist, song title, release date, status, split check, ISRC; click a column to sort) or as cards
- Web addresses in comments, task details, session notes and bios are clickable
- Tasks: creative (writer sees them) and internal (only the manager), linked to an artist and a song (a task made from a session's page stays linked to it), with optional details under the title. Ready-made names (Book Session, Follow-up, Register Song(s) in TONO, Send Contract, Send Demo, Send Invoice) or your own. A new task can go to several people at once: each gets their own copy. Tap a task's title to edit or delete it
- Home's "Tasks today" shows yours out of everyone's (overdue included); the Tasks badge counts only your own open tasks
- Writers add their own tasks, either Private (only them) or Visible to team (their manager sees them too)
- Completing a task gives confetti, a chime and a haptic tap; the same chime is Roster's sound for notifications (task sent, session created, comment posted, profile saved)
- Undo/redo for every change (Undo in the toast, or Cmd+Z / Cmd+Shift+Z in the browser)
- Profile photos from the photo library, cropped to a circle; managers set their own name in Profile
- Writer profiles with contact info (email, phone, country, PRO as TONO / STIM / KODA, IPI, bio, then links to releases) that the manager edits in place, also from Team & access. Past sessions show the latest five, with View more
- Contacts: artists, and writers and producers outside the roster, with their country, email, phone and notes, the sessions and songs you've done together and who on your roster they've worked with. Matched to sessions and songs by name; renaming a contact renames it there too. Names found in sessions but not saved yet are listed for saving
- Taking a writer off the roster from Edit profile: Archive (hidden, can't sign in, restorable from Writers) or Delete (permanent, asks for your password; songs and sessions keep their name)
- Stats (bars sorted by count, ties alphabetically in Norwegian order) and Team & access: admins invite colleagues as Admin, Manager or Publisher with a one-time link, change their roles and remove their access

## Structure

```
src/app/            screens (Expo Router)
  (tabs)/           Home, Schedule (list + month), Songs, Tasks
  profile.tsx       profile and settings, opened from the avatar
  writer/[id].tsx   writer profile
  contacts.tsx      artists and outside collaborators; contact/[id].tsx one contact
  session/[id].tsx  session detail
  song/[id].tsx     song detail with splits
  new-task.tsx      modal
  new-session.tsx   modal
  new-contact.tsx   modal
  calendar-sync.tsx modal
  +not-found.tsx    sends unknown addresses to Home
src/lib/data.ts     types + example data
src/lib/store.tsx   state, roles, undo/redo
src/lib/layout.ts   desktop/phone breakpoints for the web version
src/components/     shared UI, task/session rows, confetti, toast
  Shell.tsx         desktop sidebar, Back bar and dialog frame
  Contacts.tsx      matching contacts to sessions and songs by name
  motion.tsx        web hover and entrance animations
  PhotoCropper.web.tsx  photo crop dialog for the web version
src/lib/links.ts    finding and opening links in text
scripts/            single-file-web.mjs builds dist/roster.html
```

## Backend

The data is in a Supabase project, and the web version is hosted on Vercel.

- `supabase/migrations/` holds the tables, the access rules (row-level security) and the
  functions for creating a workspace, accepting an invite, archiving a writer and resetting the
  demo. The demo data (`*_demo_seed.sql`) is generated from `src/lib/data.ts` by
  `npm run db:seed-sql`; applied migrations don't run again, so point `FILE` in
  `scripts/gen-demo-seed.mjs` at a new name before regenerating it.
- Calendar subscriptions: `my_calendar_feed()` hands out a secret token per person and workspace
  ("Get a new link" replaces it). The `calendar` Edge Function (`supabase/functions/calendar`,
  deployed without JWT checks since calendar apps can't sign in) serves
  `/functions/v1/calendar/<token>.ics` from `calendar_feed()`, which applies the app's
  who-sees-what rules. `?sessions=0` / `?tasks=0` leave one kind out.
- An archived writer's login stops opening the workspace (`is_member` / `my_writer` skip them);
  restoring them gives it back. Only managers can archive, through `set_writer_archived()`.
- Roles: admin, manager, publisher (same access as a manager) and writer. Admins invite
  colleagues (an invite row with a role and no writer), change roles with `set_member_role()` and
  take access away with `remove_member()`; a workspace always keeps one admin.
  `member_directory()` lists who has a login, with emails (writers see only the staff).
- `contacts` (managers only) and `studios` (everyone reads, managers write) are tables of their
  own; sessions record who booked them (`created_by`) and the studio's `address`.
- `.env` (not in the repo, see `.env.example`) has the project's address and publishable key. The
  key only allows what the access rules allow. The secret key never goes in the repo or the app.
- Who sees what: admins and managers see their whole workspace. A writer sees the sessions
  they're booked on, the songs they have a share in, their own publishing deal and master lines,
  and their tasks. Writers' private tasks are theirs alone. Internal tasks stay with the manager
  who made them.
- Joining: a new account gets its own empty workspace. A manager adds a writer, then sends the
  invite link from the writer's page; signing up with it joins the workspace as that writer.
  A link works only for its person: `claim_invite()` compares the signed-in account's email
  (trimmed, any case) with the email on the writer's profile, or with the colleague invite's own,
  and no link can be made without one. A wrong account gets an error with hint `wrong_email`; the
  app then signs it out and keeps the link. `invite_info()` (callable signed out) tells the
  sign-in screen the workspace, the person and a masked email (`na•••@example.com`).
- Demo: `manager@example.com` and the writers (`brage@example.com`, `emma@…`), with the password
  in `EXPO_PUBLIC_DEMO_PASSWORD`. The demo manager can reset it from Profile.

In the app, `src/lib/supabase.ts` makes the client, `auth.tsx` handles sign-in and workspaces,
and `sync.ts` loads a workspace and saves each change as row edits. The same changes drive undo,
so undo only reverts your own edit. The screens all go through `useStore()` as before.

Migrations go before the web deploy: the app reads tables and functions the migration adds.

```bash
npx supabase@2.109.1 db push        # apply new migrations (needs the database password)
npx supabase@2.109.1 functions deploy calendar --no-verify-jwt --use-api   # the calendar feed
npm run deploy:web                  # build the web version and publish it on Vercel
SUPABASE_URL=https://<project>.supabase.co SUPABASE_SECRET_KEY=… DEMO_PASSWORD=… node scripts/setup-demo.mjs
                                    # (re)create the demo logins and data
```

"Forgot password?" on the sign-in screen sends a reset link that opens the app on a "Choose a new
password" screen. The emails need an email service (Authentication → SMTP, e.g. Resend), and the
link goes back to `EXPO_PUBLIC_APP_URL`, which must be in Authentication → URL Configuration (Site
URL or Redirect URLs).

The iPhone app needs a new build to use the backend (sign-in storage uses `expo-sqlite`).

## Next step

- Email service for sign-up and password-reset emails
- Audio uploads for song versions (Supabase Storage) once on the Pro plan; links work meanwhile
- Push notifications with the signature sound
