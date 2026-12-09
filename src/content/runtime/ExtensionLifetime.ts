type Stopper = () => void;

/**
 * Tracks whether this copy of the content script can still reach the extension. After the extension
 * is reloaded or updated, the old copy stays in the page with a dead runtime (`runtime.id` turns
 * undefined). The first time that is noticed, every registered part is stopped so the old copy goes
 * quiet and leaves the page to the new one.
 */
export class ExtensionLifetime {
  private readonly runtime = chrome.runtime;
  private readonly stoppers: Stopper[] = [];
  private ended = false;

  isAlive(): boolean {
    return !this.ended && Boolean(this.runtime?.id);
  }

  onEnd(stop: Stopper): void {
    this.stoppers.push(stop);
  }

  /** True while the extension is reachable; otherwise stops everything once and returns false. */
  ensureAlive(): boolean {
    if (this.isAlive()) return true;
    if (!this.ended) {
      this.ended = true;
      for (const stop of this.stoppers) stop();
    }
    return false;
  }
}
