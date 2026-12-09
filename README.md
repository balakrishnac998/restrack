# Restrack

A bring-your-own-key Chrome extension for job applications on macOS:

- **Fills application forms** on LinkedIn, Indeed, Greenhouse, Lever, Workday, Ashby and other sites, and on any site you add.
- **Drafts answers** to open questions with your own OpenAI, Anthropic or Azure key, using your profile and the job description, in the tone and style you set.
- **Remembers every question** you answer and offers your earlier answers next time.
- **Keeps facts and stories separate.** Facts are exact values, such as contact details, work authorization by country, or salary by country or region; they are never made up. Stories are your experience and projects, which the AI draws on.
- **Tracks applications:** the job, what you submitted, status, follow-up reminders, match score and cover letters.
- **Has an assistant chat** that can read your data and, with your approval, update it or fill fields.

Everything is stored locally. API keys live in the macOS Keychain behind Touch ID. There is no server.

- Install: [docs/INSTALL.md](docs/INSTALL.md)
- Privacy: [docs/PRIVACY.md](docs/PRIVACY.md)
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Releasing: [docs/SHARING.md](docs/SHARING.md)

## Development

```bash
nvm use            # Node 24
npm install
npm run dev        # then load dist/ unpacked in chrome://extensions
npm test
npm run build
```
