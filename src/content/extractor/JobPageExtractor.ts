import { PAGE_TEXT_MAX_CHARS } from '@/shared/constants/limits';
import type { PageJobSnapshot } from '@/shared/types/fill';
import { truncate } from '@/shared/utils/text';
import { textOf } from '../dom/domUtils';

const MAX_HEADINGS = 3;

const metaContent = (property: string): string =>
  document
    .querySelector<HTMLMetaElement>(`meta[property="${property}"], meta[name="${property}"]`)
    ?.content.trim() ?? '';

export class JobPageExtractor {
  snapshot(): PageJobSnapshot {
    return {
      url: location.href,
      hostname: location.hostname,
      jsonLd: this.jsonLd(),
      title: document.title,
      ogTitle: metaContent('og:title'),
      ogSiteName: metaContent('og:site_name'),
      headings: [...document.querySelectorAll('h1')]
        .map((heading) => textOf(heading))
        .filter(Boolean)
        .slice(0, MAX_HEADINGS),
      text: truncate(textOf(document.body), PAGE_TEXT_MAX_CHARS),
    };
  }

  private jsonLd(): unknown[] {
    const blocks: unknown[] = [];
    for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        blocks.push(JSON.parse(script.textContent ?? ''));
      } catch {
        continue;
      }
    }
    return blocks;
  }
}
