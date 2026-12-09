# Installing Restrack

Restrack works on macOS with Chrome, Brave, Edge, Arc, Vivaldi or Chromium. You need your own API key from OpenAI, Anthropic or Azure.

## 1. Load the extension

1. Unzip `restrack-<version>.zip` somewhere permanent, for example `~/Applications/Restrack`. Don't delete the folder afterwards: the browser loads the extension from it.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `extension` folder.
5. Pin Restrack from the puzzle-piece menu.

## 2. Install the Keychain helper

Your API keys are stored in the macOS Keychain, not in the browser. A small helper program connects the two.

```bash
cd ~/Applications/Restrack/restrack-<version>
bash native-host/install.sh
```

Then quit and reopen the browser.

## 3. Set up

1. Click the Restrack icon and choose **Settings**. The Keychain status should say **ready**.
2. Under **AI providers**, click **Add provider**, then choose a provider, a model and your API key. Click **Test**.
3. Open **Profile → Import resume** to fill your facts and stories in one go, then review them.
4. Open a job on LinkedIn, Indeed, Greenhouse, Lever or another supported site and press **Alt+Shift+R**.

## Updating

Unzip the new version over the old folder, then click the reload icon on Restrack in `chrome://extensions`. Your data stays.

## Uninstalling

Remove the extension in `chrome://extensions`, then run:

```bash
bash native-host/uninstall.sh
```

Stored keys stay in your Keychain under **dev.restrack.provider-keys** until you delete them in Keychain Access.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| "Keychain helper is not installed" | Run `install.sh` again and restart the browser. |
| "Restrack is not active on this page" | Enable the site in **Settings → Sites**, then reload the page. |
| Touch ID prompt every time | Your browser session ended, or you pressed **Lock now**. This is expected. |
| A field was filled wrongly | Fix it on the page. Restrack records what you actually submit. |
