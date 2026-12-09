import { JOB_PAGE_MIN_TEXT_CHARS, SAME_JOB_TITLE_THRESHOLD } from '@/shared/constants/limits';
import type { JobDetails } from '@/shared/types/domain';
import { normalizeCompany, textSimilarity } from '@/shared/utils/text';

export interface PageJobSignals {
  readonly hasStructuredPosting: boolean;
  readonly hasApplicationForm: boolean;
  readonly textLength: number;
}

export class JobContextPolicy {
  keepCarriedJob(signals: PageJobSignals): boolean {
    if (signals.hasStructuredPosting) return false;
    if (signals.hasApplicationForm) return true;
    return signals.textLength < JOB_PAGE_MIN_TEXT_CHARS;
  }

  isSameJob(left: JobDetails, right: JobDetails): boolean {
    if (left.url === right.url) return true;
    const sameCompany = normalizeCompany(left.company) === normalizeCompany(right.company);
    return sameCompany && textSimilarity(left.title, right.title) >= SAME_JOB_TITLE_THRESHOLD;
  }
}
