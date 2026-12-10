# Restrack

A Chrome extension that helps you apply for jobs on macOS:

- **Fills application forms** on LinkedIn, Indeed, Greenhouse, Lever, Workday, Ashby and other sites, and on any site you add.
- **Remembers every question** you answer and offers your earlier answers next time.
- **Keeps facts and stories separate.** Facts are exact values, such as contact details, work authorization by country, or salary by country or region; they are never made up. Stories are your experience and projects.
- **Tracks applications:** the job, what you submitted, status, follow-up reminders and match score.
- **Optional AI, with your own key:** drafts answers to open questions, writes cover letters and imports your resume, using OpenAI, Anthropic or Azure. Everything else works without a key.

Everything stays on your Mac. There is no server and no account.

- [Use it](#use-it)
- [Contribute](#contribute)
- [Privacy](docs/PRIVACY.md)

---

## Use it

You need a Mac and Chrome, Brave, Edge, Arc, Vivaldi or Chromium. No coding needed.

### 1. Download

1. Open the [latest release](https://github.com/balakrishnac998/restrack/releases/latest).
2. Under **Assets**, click **restrack-&lt;version&gt;.zip**. It downloads to your Downloads folder.

### 2. Unzip and put the folder somewhere permanent

1. Double-click the zip in Finder. You get a folder called **restrack**.
2. Move that **restrack** folder somewhere you won't delete by accident, for example an **Applications** folder inside your home folder.

> Keep this folder. The browser runs Restrack from it, so deleting or moving it later removes the extension.

### 3. Add it to your browser

1. Go to `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the **extension** folder inside **restrack**.
4. Click the puzzle-piece icon in the toolbar and pin **Restrack**.

### 4. Fill your first form

1. Click the Restrack icon, then **Profile**, and add your details: name, contact details, work authorization, salary expectations and so on.
2. Open a job application and press **Alt+Shift+R**, or click the Restrack icon.
3. In the **Fill** tab, click **Scan this application**. Your profile details go onto the page straight away. Answer the rest in the panel or on the page; the two stay in sync. Nothing is submitted for you; you always press Submit yourself.

On a site Restrack doesn't know yet, **Scan** asks the browser for access to that site once and remembers it.

### 5. Optional: turn on AI

Only needed to draft answers, write cover letters or import your resume. Your API key is stored in the macOS Keychain, not in the browser, through a small helper program.

1. Open **Terminal** and run the installer from the folder you kept. If you put it in `~/Applications`:
   ```bash
   bash ~/Applications/restrack/native-host/install.sh
   ```
2. Quit and reopen the browser.
3. In Restrack, open **Settings → AI providers**, add your provider, model and API key, and click **Test**.

### Updating

1. Download the new zip from the [latest release](https://github.com/balakrishnac998/restrack/releases/latest).
2. Replace your old **restrack** folder with the new one, in the same place.
3. In `chrome://extensions`, click the reload icon on Restrack.

Your profile, answers and applications stay; they live in the browser, not in the folder.

Uninstalling and troubleshooting: see [docs/INSTALL.md](docs/INSTALL.md), which is also inside the zip.

---

## Contribute

### Set up

Requirements: macOS, [Node 24](.nvmrc) (Vite 8 doesn't run on older versions), and the Xcode Command Line Tools if you work on the Keychain helper.

```bash
nvm use
npm install
npm run dev        # then load dist/ unpacked in chrome://extensions
```

| Task                      | Command                                                  |
| ------------------------- | -------------------------------------------------------- |
| Dev build with hot reload | `npm run dev`                                            |
| Typecheck                 | `npm run typecheck`                                      |
| Tests (Vitest + jsdom)    | `npm test`                                               |
| Lint / format             | `npm run lint` / `npm run format`                        |
| Production build          | `npm run build`                                          |
| Keychain helper           | `npm run host:build`, then `bash native-host/install.sh` |
| Release zip               | `npm run package` → `release/restrack-<version>.zip`     |

Before opening a pull request, run typecheck, lint, tests and build.

### How the code is organised

| Folder           | Responsibility                                                               | Runs in                   |
| ---------------- | ---------------------------------------------------------------------------- | ------------------------- |
| `src/shared`     | Enums, constants, domain types, message contracts, logger, small utilities   | everywhere                |
| `src/core`       | Pure domain logic: field classification, matching, money, geography, prompts | everywhere, no `chrome.*` |
| `src/providers`  | AI provider adapters behind one `LLMProvider` interface                      | service worker            |
| `src/storage`    | IndexedDB (Dexie), repositories, settings, secret stores                     | service worker            |
| `src/background` | Composition root, services, assistant tools, message handlers                | service worker            |
| `src/content`    | Field scanning and filling, job extraction, submission capture, page markers | web pages                 |
| `src/ui`         | React + Tailwind side panel and full-page app                                | extension pages           |
| `native-host`    | Swift Keychain helper and its install scripts                                | macOS                     |
| `tests`          | Unit tests mirroring `src`                                                   | Vitest                    |

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Design decisions: [docs/PLANNING.md](docs/PLANNING.md).

### Conventions

- **Layering.** `core` and `shared` never import `background`, `content` or `ui`, and `core` never touches `chrome.*`. Pages talk to the service worker only through the typed contracts in `src/shared/messaging/contracts.ts`; every new message gets a contract entry and a handler in `src/background/handlers.ts`.
- **SOLID.** Services receive their dependencies through constructors and are wired only in `src/background/container.ts`. Extend with new classes (a new `FieldHandler`, `AgentTool` or provider) rather than adding branches.
- **No magic values.** Strings go in enums or `src/shared/constants/`, numbers in `limits.ts`.
- **Errors** are `AppError(ErrorCode.X)`, each with a user-facing message in `src/shared/errors.ts`.
- **Logging** uses `Logger` at flow entry and exit, external calls, decisions and errors. Never log API keys, field values or resume text.
- **Works without AI.** Any UI action that calls a provider uses `AiButton`, so Restrack stays usable with no key.
- **Facts are never AI-generated.** Keys marked `neverAiAnswered` (work authorization, demographics and similar) must never be drafted by a model.
- **Safety.** Restrack never submits a form or ticks consent boxes. Page and job text is untrusted and is wrapped before it goes into a prompt.

### Workflow

Work on a feature branch and open a pull request into `main`. Keep changes focused, add or update tests next to the code you change, and update the docs when behaviour changes.

### Releasing

Maintainers: [docs/SHARING.md](docs/SHARING.md) covers building the zip and publishing it as a GitHub release.
