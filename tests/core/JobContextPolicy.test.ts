import { describe, expect, it } from 'vitest';
import { WorkMode } from '@/shared/constants/enums';
import { JOB_PAGE_MIN_TEXT_CHARS } from '@/shared/constants/limits';
import type { JobDetails } from '@/shared/types/domain';
import { JobContextPolicy } from '@/core/job/JobContextPolicy';

const policy = new JobContextPolicy();

const job = (overrides: Partial<JobDetails>): JobDetails => ({
  url: 'https://www.linkedin.com/jobs/view/1',
  title: 'Senior Backend Engineer',
  company: 'Acme',
  location: '',
  description: '',
  geography: { workMode: WorkMode.Unknown },
  sourceSite: 'www.linkedin.com',
  ...overrides,
});

describe('JobContextPolicy', () => {
  it('keeps the carried job on an application form without its own posting', () => {
    expect(
      policy.keepCarriedJob({ hasStructuredPosting: false, hasApplicationForm: true, textLength: 5000 }),
    ).toBe(true);
  });

  it('lets a page with a structured job posting replace the carried job', () => {
    expect(
      policy.keepCarriedJob({ hasStructuredPosting: true, hasApplicationForm: true, textLength: 5000 }),
    ).toBe(false);
  });

  it('treats a long page without a form as a new job description', () => {
    expect(
      policy.keepCarriedJob({
        hasStructuredPosting: false,
        hasApplicationForm: false,
        textLength: JOB_PAGE_MIN_TEXT_CHARS,
      }),
    ).toBe(false);
  });

  it('keeps the carried job on short interstitial pages such as sign-in steps', () => {
    expect(
      policy.keepCarriedJob({ hasStructuredPosting: false, hasApplicationForm: false, textLength: 200 }),
    ).toBe(true);
  });

  it('recognises the same job across sites by company and similar title', () => {
    const ats = job({
      url: 'https://boards.greenhouse.io/acme/jobs/9',
      company: 'Acme Inc.',
      title: 'Senior Backend Engineer (Remote)',
    });
    expect(policy.isSameJob(job({}), ats)).toBe(true);
    expect(policy.isSameJob(job({}), job({ url: 'https://x.io/2', title: 'Product Designer' }))).toBe(false);
    expect(policy.isSameJob(job({}), job({ url: 'https://x.io/3', company: 'Globex' }))).toBe(false);
  });
});
