import { APP_NAME, OVERLAY_HOST_ID } from '@/shared/constants/app';
import { userMessageFor } from '@/shared/errors';
import { AppError } from '@/shared/errors';
import type { BackgroundLink } from '../runtime/BackgroundLink';
import overlayCss from './overlay.css?inline';

const TOAST_DURATION_MS = 5_000;
const SENDER_TAB = -1;

interface MenuAction {
  readonly label: string;
  readonly run: () => Promise<string | undefined>;
}

export class Overlay {
  private shadow?: ShadowRoot;
  private host?: HTMLElement;
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor(private readonly background: BackgroundLink) {}

  mount(): void {
    document.getElementById(OVERLAY_HOST_ID)?.remove();
    const host = document.createElement('div');
    host.id = OVERLAY_HOST_ID;
    this.shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = overlayCss;
    this.shadow.append(style, this.buildLauncher());
    document.documentElement.append(host);
    this.host = host;
  }

  unmount(): void {
    clearTimeout(this.toastTimer);
    this.host?.remove();
    this.host = undefined;
    this.shadow = undefined;
  }

  toast(text: string): void {
    if (!this.shadow) this.mount();
    const shadow = this.shadow;
    if (!shadow) return;
    shadow.querySelector('.toast')?.remove();
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = text;
    shadow.append(toast);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.remove(), TOAST_DURATION_MS);
  }

  private buildLauncher(): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'launcher';
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.hidden = true;
    for (const action of this.actions()) {
      const button = document.createElement('button');
      button.textContent = action.label;
      button.addEventListener('click', () => {
        menu.hidden = true;
        action
          .run()
          .then((message) => message && this.toast(message))
          .catch((error: unknown) =>
            this.toast(error instanceof AppError ? userMessageFor(error.code, error.message) : String(error)),
          );
      });
      menu.append(button);
    }
    const toggle = document.createElement('button');
    toggle.className = 'toggle';
    toggle.title = APP_NAME;
    toggle.setAttribute('aria-label', `${APP_NAME} menu`);
    toggle.textContent = 'R';
    toggle.addEventListener('click', () => {
      menu.hidden = !menu.hidden;
    });
    wrapper.append(menu, toggle);
    return wrapper;
  }

  private actions(): MenuAction[] {
    return [
      {
        label: 'Fill known details',
        run: async () => {
          await this.background.send('fill/quick-facts', { tabId: SENDER_TAB });
          return undefined;
        },
      },
      {
        label: 'Undo last change',
        run: async () => {
          const restored = await this.background.send('fill/undo', { tabId: SENDER_TAB });
          return restored && `Put back ${restored.filter((outcome) => outcome.ok).length} field(s).`;
        },
      },
      {
        label: `Open ${APP_NAME} panel`,
        run: async () => {
          await this.background.send('ui/open-side-panel');
          return undefined;
        },
      },
    ];
  }
}
