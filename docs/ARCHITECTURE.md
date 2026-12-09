# Restrack architecture

This describes the code as built. For the reasoning and the decisions behind it, see [PLANNING.md](PLANNING.md).

## Runtime pieces

```
 Job site tab (every frame of an enabled site)          Extension pages
 ┌──────────────────────────────────────────┐          ┌───────────────────────────────┐
 │ content script                           │          │ Side panel: Fill · Job · Chat │
 │  FieldScanner → FieldHandlers → Filler   │          │ App page: Tracker · Profile · │
 │  JobPageExtractor · SubmissionWatcher    │          │           Settings            │
 │  Overlay (top frame, closed shadow DOM)  │          └──────────────┬────────────────┘
 └──────────────┬───────────────────────────┘                         │ callBackground
                │ content/* contracts                                 │ (typed contracts)
                ▼                                                     ▼
 ┌────────────────────────────────────────────────────────────────────────────────────┐
 │ Service worker: MessageRouter → handlers → services (wired in container.ts)        │
 │  Fill · Answer · Prompt · Job · Application · QuestionMemory · Profile · Insights   │
 │  Resume · Reminder · Backup · Usage · Settings · SiteAccess · Provider · Agent     │
 │  PageAccess · FieldMarker · Badge · ContextMenu                                    │
 │        │ Dexie (IndexedDB)    │ chrome.storage        │ LLMProvider adapters       │
 └────────┼──────────────────────┼───────────────────────┼────────────────────────────┘
          ▼                      ▼                       ▼
     profile, answers,     settings, session      OpenAI / Anthropic / Azure APIs
     applications, files   key cache, drafts                 ▲
                                                             │ key from
 ┌──────────────────────────────────────┐                    │
 │ restrack-keychain-host (Swift)       │◄── native messaging┘
 │ macOS Keychain + Touch ID            │
 └──────────────────────────────────────┘
```

## Main flows

**Fill a form** (`FillService`)
1. `TabGateway` finds every frame running the content script and calls `content/scan` in each.
2. Each field goes through `FieldClassifier`, which sorts it into a fact, question, resume upload or skip.
3. Facts resolve through `ScopedFactResolver`, using the job geography from `JobService`. Questions are matched against memory by `QuestionMatcher`. Unmatched questions become "needs draft".
4. The side panel shows the plan. The user drafts answers (`AnswerService` → `PromptService` → provider), edits them, and chooses what to fill.
5. `fill/apply` sends instructions to each frame. `FieldFiller` sets the values and returns an outcome per field.
6. On submit, `SubmissionWatcher` captures the values. `ApplicationService.recordSubmission` stores them, and every answered question is remembered.

**Job context per tab** (`JobService.context`, `TabJobStore`). Each tab remembers the job it is working on, in `chrome.storage.session`. When the description and the application form are on different pages, the job carries over: in the same tab, or to a new tab through `openerTabId`. `JobContextPolicy` keeps the carried job on pages that have an application form or very little text. A page with its own structured `JobPosting`, or a long page with no form, replaces it. A tracked job attached by hand stays on the page it was attached on. Submissions on the form page update the same tracked application, and that application is left out of the duplicate warnings. Edits made in the Job tab (`job/update`), including the description, are pinned to the page they were made on (`editedOnUrl`) and carry on to the application form. Page jobs are cached per URL only once the description is long enough, so a page that was still loading is read again next time. The side panel follows the active tab of its own window. It keeps the Fill and Job views of recently used tabs mounted, so switching tabs doesn't lose a scan.

**Address book** (`AddressBook`, `ProfileService.saveAddress`). Addresses are kept like an e-commerce address book: one card per country, each with its own phone number, and one default. Address fields (lines 1 and 2, city, state, postal code, country, current location and phone) come only from `AddressBook.current()`, never from facts. That is the address for the job's country, otherwise the default. Country and current location follow the address in use. If the address in use leaves a field blank, the field is skipped. If there is no address at all, the Fill tab shows one "Your address" card. Dexie version 2 moved older address facts into a default "Home" address.

**Skills** (`SkillMatcher`, `SkillFieldPlanner`). Skills are a list with one entry per skill. Each can have a group, years of experience and a level. Before the usual fact or question handling, `FillService` asks `SkillFieldPlanner` about each field:
- A skills field (text, multi-select or tag combobox) gets the skills the job mentions first.
- A "years with X" question gets that skill's years, matched to range options by `NumericOptionMatcher`.
- A "Do you know X?" question gets Yes.
- If the skill or its years are missing, the field becomes "needs input". The planner never guesses.

`ContextBuilder` gives drafts only the skills that the job text mentions. Matching handles aliases (for example postgres and PostgreSQL). Dexie version 3 split the old "skill" stories into individual skills, and backup import does the same for old backups.

**Dropdowns.** `OptionMatcher` only accepts an exact match, a unique yes/no/decline match, or a single option that contains the value as whole words. It never makes a fuzzy guess. After a submit, choices in dropdown-type fields are remembered, including fields filled from profile facts. The next plan uses a remembered option when the profile value matches no option, and sends remembered choices as `fallbacks` with each instruction. Geography-sensitive facts only reuse choices made for the same country. Handlers try the value and then the fallbacks. A combobox with no matching option is cleared and reported, never left with typed text.

**Multi-step forms and required fields.** `FormStepWatcher` in each frame reports `form/changed` when the visible field set changes. The background passes it to the side panel as `broadcast/form-changed` for that tab. If the Fill tab already has a plan, it rescans and keeps the answers the user typed or drafted. Values from earlier steps are still kept by `WizardDraftStore` until the final submit. Fields are required when the `required` or `aria-required` attribute is set, or when the label ends in `*` or "(required)". Required fields are listed first; optional ones are grouped at the end.

**Draft an answer.** `PromptComposer` builds the system prompt from fixed guardrails, the user's behaviour settings and region instructions. It builds the user prompt from the relevant facts and stories, the job (wrapped as untrusted text) and the task. `InstrumentedProvider` logs the call and records token usage.

**Assistant chat** (`AgentService`). This is a manual tool loop over `ToolRegistry`. Read tools run straight away. Write tools (save a fact, a story or an answer, change a status, fill a field) stop the loop until the user approves. The pending state is saved on the `ChatSession`, so a service-worker restart loses nothing.

**API keys** (`ProviderService`). The session cache (`SessionSecretCache`, in `chrome.storage.session` with an 8-hour TTL) is checked first. On a miss, `KeychainSecretStore` asks the native helper, which shows Touch ID.

## Storage

| Store | Contents |
| --- | --- |
| IndexedDB `restrack` (Dexie) | facts, addresses, skills, narratives, personas, regions, files (resumes), questions, answers, applications, usage, chatSessions |
| `chrome.storage.local` | settings (sites, behaviour, active provider and persona), provider profiles without keys |
| Service-worker memory | logs ring buffer (last 500 entries, cleared when the worker stops) |
| `chrome.storage.session` | cached API keys (TTL), multi-step form drafts, per-URL job cache, per-tab job context |
| macOS Keychain | API keys, service `dev.restrack.provider-keys` |

## Extending

| To add… | Do this |
| --- | --- |
| A provider | Add a `ProviderKind` value, a `PROVIDERS` descriptor and a creator in `ProviderFactory` |
| A form widget type | Implement `FieldHandler` and register it in `createFieldHandlers` |
| A fact | Add a `FactKey`, a `FACT_DEFINITIONS` entry and, if labels vary, a `FACT_RULES` pattern |
| An agent tool | Extend `AgentTool`, set its `ToolEffect`, and register it in the container |
| A message | Add it to `BackgroundContracts` and map it in `handlers.ts` |
| A default site | Add it to `DEFAULT_SITES`; the manifest picks it up at build time |
