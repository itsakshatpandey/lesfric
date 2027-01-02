# lesfric

lesfric ("less friction") is a personal life system: one place to set goals, track time, record
how days went, keep up with people, turn chats into revision notes and run a job search. It is a
web app and an Android app on one API.

Keeping these together lets it answer questions that separate apps cannot: which work lifts your
mood, who you see in your good weeks, and what a distraction really costs.

Four rules shape it:

- **Less friction.** A new feature must not add daily upkeep.
- **You stay in control.** Nothing tracked automatically is saved until you approve it, and no job
  application is submitted for you.
- **No invented facts.** Patterns are computed from your own records, and a tailored resume only
  rewords what is true.
- **No model API.** AI help goes through your own ChatGPT chat, by copy and paste.

## Features

| Part | Why | What it does |
| --- | --- | --- |
| **Commit** | Small tasks lose their link to larger aims | Nested goals, one-off and recurring tasks, deadlines, calendar, auto-pause for quiet goals |
| **Chronicle** | Tracked hours show whether priorities hold | Timer and manual entries, categories, several tasks per entry, overlap resolution |
| **Collect** | Manual tracking thins out on busy days | Drafts entries and a focus percentage from the apps and sites you use; you approve them |
| **Capture** | Memory rewrites how a period felt | Feelings, thoughts, events, category journals, progress notes, day ratings |
| **Connect** | Relationships drift quietly | People, interactions, meeting calendar, usual rhythm, who reaches out |
| **Reflect** | Records matter when they come back | A page per day, "on this day", if-then plans and reminders |
| **Weekly review** | A week is long enough to steer | Targets for focused time on goals, categories and people, with reminders when behind |
| **Stats** | The parts say things about each other | Patterns across time, mood, people, goals and notes, with no AI |
| **Record** | A good explanation is lost in chat history | Note tree with a block editor, PDF export, spaced-repetition recall cards |
| **Reach** | Checking career pages by hand does not scale | Finds roles, shows skill gaps, tailors your resume, tracks applications |

Pictures can be added to days, people, interactions, goals and events (up to 20 MB each).

## How it works

- **Collect:** one live timer spans your devices. A detour under 5 minutes lowers focus, and a
  longer one starts a new entry from the moment you switched. The server part is here and is off
  unless `COLLECT_ENABLED=true`. The device trackers are not part of this repository.
- **Record:** you send a generated prompt in your ChatGPT chat and paste the reply back. Nothing
  automates ChatGPT. Cards are scheduled with FSRS.
- **Reach:** rules filter roles by title, place, experience and pay, and give reasons. Comparing
  and tailoring are copy and paste with ChatGPT, and code rejects rewording that adds a number,
  tool or claim your profile does not hold. Sites that forbid automated reading are left alone.
- **Stats:** what has too few days behind it is marked as thin. Patterns are associations, not
  causes.

## Stack

| Layer | Used |
| --- | --- |
| API | Node, TypeScript, Express, MongoDB (Mongoose) |
| Web | React, Vite, TanStack Query, BlockNote |
| Android | Kotlin, Jetpack Compose |
| Shared | Zod schemas for every request and response |
| Hosting | Cloud Run, MongoDB Atlas, Cloud Storage |

## Running it

Needs Node 22.13+, pnpm 10 (`npm i -g pnpm@10`) and Docker or Podman.

```sh
pnpm install
pnpm db:up                                # MongoDB (replica set) on localhost:27018
cp apps/api/.env.example apps/api/.env    # then set JWT_SECRET: openssl rand -base64 48
pnpm seed                                 # optional: sample data
pnpm dev                                  # web on http://localhost:5173, API on :4000
```

- Web app: http://localhost:5173
- API docs (Swagger UI): http://localhost:4000/api/v1/docs
- Ready-made requests for the VS Code REST Client: [apps/api/api.http](apps/api/api.http)
- Seeded users (local development only): `alice@dev.local` and `bob@dev.local`, password
  `password1234`

Pictures are kept in `apps/api/data/`, which is gitignored. PDF export uses your installed Google
Chrome.

### Reach extras

- `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` (free at developer.adzuna.com) add one more job source.
- [apps/extension](apps/extension) fills application forms. It never submits.
- [apps/mail-script](apps/mail-script) is optional: status suggestions from your Gmail.
- Local checks happen when you press **Check now**. For hourly checks, see [DEPLOY.md](DEPLOY.md).

## Android app

In [apps/android](apps/android). It talks to the same API, so keep `pnpm dev` running. With a
phone connected over USB (USB debugging on):

```sh
pnpm --filter ./apps/web build:android-editor   # the note editor, packed into the app
adb reverse tcp:4000 tcp:4000
cd apps/android
JAVA_HOME=~/android-studio/jbr ./gradlew installDebug -PapiUrl=http://localhost:4000/api/v1
```

Without the cable, put the phone on the same wifi as the computer, tap **Server** at the bottom
of the sign-in screen and enter the computer's address (`ip -4 addr` shows it), e.g.
`192.168.1.20:4000`. Debug builds only, as it is plain HTTP.

Run `build:android-editor` again after changing the editor. In the app, pull past the top or
bottom of a screen and hold to reload it.

On an emulator, skip `adb reverse` and leave out `-PapiUrl`. Gradle needs JDK 17 or 21 (the one
bundled with Android Studio works), and the Android SDK path in `apps/android/local.properties`.

## Scripts

| Command                       | What it does                                     |
| ----------------------------- | ------------------------------------------------ |
| `pnpm dev`                    | API with reload on change                        |
| `pnpm build` / `pnpm start`   | Production bundle / run it                       |
| `pnpm typecheck`              | TypeScript                                       |
| `pnpm lint`                   | ESLint and the module boundary rules             |
| `pnpm db:up` / `pnpm db:down` | Start / stop MongoDB                             |
| `pnpm seed [--reset]`         | Sample data (`--reset` wipes the database first) |

## Layout

```
apps/
  api/src/modules/
    identity/       users, sessions, JWT
    reflect/        commit, chronicle, capture, connect, review, album
    stats/          patterns across the modules
    collect/        automatic time tracking
    record/         study notes, recall cards, PDF export
    reach/          job search
  web/              React app
  android/          Kotlin app
  extension/        fills job application forms
  mail-script/      optional Gmail status suggestions
packages/contracts/ shared request and response schemas
```

API modules are layered: `controllers` → `services` → `repositories`, with pure rules in
`domain`. Modules import each other only through their `index.ts`, and lint enforces it.

## Deploying

See [DEPLOY.md](DEPLOY.md).
