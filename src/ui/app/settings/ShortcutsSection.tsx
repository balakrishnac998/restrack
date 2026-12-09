import { Button, ButtonVariant, Card } from '../../components/primitives';

const SHORTCUTS_URL = 'chrome://extensions/shortcuts';

const SHORTCUTS = [
  { keys: 'Alt+Shift+R', action: 'Open Restrack' },
  { keys: 'Alt+Shift+F', action: 'Fill known details on this page' },
  { keys: 'Alt+Shift+S', action: 'Save this job to the tracker' },
];

export const ShortcutsSection = () => (
  <Card
    title="Keyboard shortcuts"
    actions={
      <Button variant={ButtonVariant.Ghost} onClick={() => void chrome.tabs.create({ url: SHORTCUTS_URL })}>
        Change shortcuts
      </Button>
    }
  >
    <ul className="text-sm">
      {SHORTCUTS.map((shortcut) => (
        <li key={shortcut.keys} className="flex gap-3">
          <code className="w-28 rounded bg-slate-100 px-1">{shortcut.keys}</code>
          {shortcut.action}
        </li>
      ))}
    </ul>
  </Card>
);
