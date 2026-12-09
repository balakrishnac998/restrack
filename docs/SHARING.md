# Sharing Restrack with friends

This is for the maintainer: how to build a release zip and what to tell people who use it.

## Build a release

Requirements: macOS, Node 24 (`nvm use`), and working Xcode Command Line Tools (`xcode-select -p` should print a path, and `swiftc --version` should work).

```bash
npm install
npm run package
```

This runs the typecheck, tests and build. It compiles the universal Keychain helper, then writes `release/restrack-<version>.zip` containing:

```
restrack-<version>/
  INSTALL.md            ← send people here
  extension/            ← "Load unpacked" target
  native-host/          ← install.sh, uninstall.sh, prebuilt helper, Swift source
```

Upload the zip to a GitHub release on your personal account. Bump `version` in `package.json` for each release.

### If the helper won't compile

The Swift error `redefinition of module 'SwiftBridging'` means the Command Line Tools install is broken (two copies of a module map). Reinstall the tools:

```bash
sudo rm -rf /Library/Developer/CommandLineTools
xcode-select --install
```

## Things to tell users

- **It's their own key and their own bill.** Restrack shows estimated costs in Settings → Usage, but the provider's bill is what counts.
- **The extension ID is fixed** by the manifest key, so the Keychain helper keeps working across updates. Don't change `key` in `src/manifest.ts`.
- **The helper is ad-hoc signed, not notarized.** `install.sh` clears the quarantine flag on the copy it installs. If macOS still blocks it, allow it in System Settings → Privacy & Security.
- **Job sites' terms.** Some sites, LinkedIn in particular, restrict automated tools. Restrack only acts when the user clicks, never submits, and never browses on its own, but people should know the risk and decide for themselves.
- **Always review before submitting.** AI drafts can be wrong, and site markup changes can make a field fill wrongly.
- **Moving to a new Mac:** use Settings → Backup to export. API keys aren't included; re-enter them on the new machine.
