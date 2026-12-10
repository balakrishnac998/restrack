# Installing Restrack

Restrack works on macOS with Chrome, Brave, Edge, Arc, Vivaldi or Chromium. An AI key is optional: filling forms, remembered answers and tracking all work without one.

## 1. Load the extension

1. Unzip `restrack-<version>.zip`. You get a folder called **restrack**.
2. Move **restrack** somewhere permanent, for example `~/Applications/restrack`. Don't delete or move it afterwards: the browser loads the extension from it.
3. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
4. Turn on **Developer mode** (top right).
5. Click **Load unpacked** and choose the **extension** folder inside **restrack**.
6. Pin Restrack from the puzzle-piece menu.

## 2. Set up your profile

1. Click the Restrack icon and choose **Profile**.
2. Add your facts (contact details, work authorization, salary by country, notice period and so on), your addresses, skills and stories.
3. Open a job application and press **Alt+Shift+R**. In the **Fill** tab, click **Scan this application**. Your profile details go onto the page straight away; answer the rest in the panel or on the page, and they stay in sync.

## 3. Optional: turn on AI

Needed only for drafting answers, cover letters, explaining gaps, resume import and the assistant chat. Your API key is stored in the macOS Keychain, not in the browser, through a small helper program.

```bash
bash ~/Applications/restrack/native-host/install.sh
```

Then quit and reopen the browser, open **Settings → AI providers**, add your provider, model and API key, and click **Test**. **Settings → Keychain** should say **ready**.

## Updating

1. Download the new zip and unzip it.
2. Replace your old **restrack** folder with the new one, in the same place.
3. Click the reload icon on Restrack in `chrome://extensions`.

Your data stays: it lives in the browser, not in the folder. If you installed the Keychain helper, run `install.sh` again after updating.

## Uninstalling

Remove the extension in `chrome://extensions`. If you installed the Keychain helper, also run:

```bash
bash ~/Applications/restrack/native-host/uninstall.sh
```

Stored keys stay in your Keychain under **dev.restrack.provider-keys** until you delete them in Keychain Access. Then delete the **restrack** folder.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Restrack isn't enabled on this site" | Click **Scan** in the Fill tab to enable it, or add it in **Settings → Sites**. |
| "Restrack could not reach this page" | Reload the page and scan again. |
| AI buttons are greyed out | No AI provider is set up. See step 3. |
| "Keychain helper is not installed" | Run `install.sh` again and restart the browser. |
| macOS blocks the Keychain helper | Allow it in **System Settings → Privacy & Security**, then try again. |
| Touch ID prompt every time | Your browser session ended, or you pressed **Lock now**. This is expected. |
| A field was filled wrongly | Click **Undo last change**, or fix it on the page. Restrack records what you actually submit. |
