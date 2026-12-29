# lesfric

A personal life system made of Reflect, Record and Reach. Built so far: **Reflect → Commit**
(goals and tasks) and **Reflect → Chronicle** (time tracking), with an API, a web app and an
Android app.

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
- Seeded users: `alice@dev.local` and `bob@dev.local`, password `password1234`

## Pictures

Days on the Reflect page, people, interactions, goals and events can each hold pictures: add,
paste or drop them. They are kept in `apps/api/data/album/` (gitignored), up to 20 MB each, and
are removed when the thing they belong to is deleted.

## Record

Turns a ChatGPT conversation into study notes, arranged in a tree and editable like Notion pages.
Open **Record** in the web app, choose **Notes from a chat**.

You get a prompt to send in your ChatGPT chat, and you paste the reply back. Nothing automates
ChatGPT, and no model API or key is used. PDF export uses your installed Google Chrome.

Images are kept in `apps/api/data/record/`, which is gitignored.

## Reach

Finds jobs, tailors your resume to each without making anything up, and tracks applications.
Open **Reach**, add your resume under **My Resume**, then press **Check now**. The first look at
every company takes several checks.

- The AI parts (fit notes, tailored resumes, reading a pasted resume) are off unless
  `REACH_AI_ENABLED=true`. They run the `claude` CLI on your own Claude login, so no API key.
- `ADZUNA_APP_ID` and `ADZUNA_APP_KEY` (free at developer.adzuna.com) add one more job source.
- [apps/extension](apps/extension) fills application forms for you. It never submits.
- [apps/mail-script](apps/mail-script) is optional: status suggestions from your Gmail.

Local checks happen only when you press the button. For checks by themselves, see `DEPLOY.md`.

## Android app

The same app for Android, in [apps/android](apps/android) (Kotlin, Jetpack Compose). It talks to
the same API, so keep `pnpm dev` running. With a phone connected over USB (USB debugging on):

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
apps/api/src/
  modules/
    identity/          users, sessions, JWT
    reflect/
      commit/          goals, tasks, recurring completions, auto-pause
      chronicle/       time entries, timer, categories, time statistics
    record/            study notes from chats, PDF export
  shared/              db, errors, http, events, scheduler, time
  composition-root.ts  the only place where everything is wired together
apps/web/src/
  modules/identity/    sign in, register, token refresh
  modules/reflect/commit/  goals, goal tree, goal page
  modules/reflect/chronicle/  time tracking
  modules/record/          note tree, editor, review
  shared/              ui kit, http client
  app/                 composition root and routes
packages/contracts/    Zod schemas for every request and response, shared by both apps
```

Each module is layered: `controllers` → `services` → `repositories`, with pure rules in
`domain`. Modules only import each other through their `index.ts`. MongoDB is confined to
`models/`, `repositories/mongo/` and `shared/db/`.
