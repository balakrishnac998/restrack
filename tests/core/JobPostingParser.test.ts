import { describe, expect, it } from 'vitest';
import { CompPeriod, WorkMode } from '@/shared/constants/enums';
import { JobPostingParser } from '@/core/job/JobPostingParser';
import { snapshot } from '../fixtures';

const parser = new JobPostingParser();

describe('JobPostingParser', () => {
  it('reads JobPosting JSON-LD including nested graphs and salary', () => {
    const job = parser.parse(
      snapshot({
        jsonLd: [
          {
            '@graph': [
              { '@type': 'Organization', name: 'Ignore me' },
              {
                '@type': 'JobPosting',
                title: 'Senior Engineer',
                description: '<p>Build things</p><ul><li>TypeScript</li></ul>',
                hiringOrganization: { name: 'Acme' },
                jobLocation: { address: { addressLocality: 'Berlin', addressCountry: 'DE' } },
                baseSalary: {
                  currency: 'eur',
                  value: { minValue: 80000, maxValue: 95000, unitText: 'YEAR' },
                },
              },
            ],
          },
        ],
      }),
    );
    expect(job).toMatchObject({
      title: 'Senior Engineer',
      company: 'Acme',
      countryCode: 'DE',
      location: 'Berlin, DE',
    });
    expect(job.description).toContain('TypeScript');
    expect(job.postedSalary).toEqual({
      min: 80000,
      max: 95000,
      currency: 'EUR',
      period: CompPeriod.Annual,
      basis: 'base',
    });
    expect(parser.isComplete(job)).toBe(true);
  });

  it('marks telecommute postings as remote', () => {
    const job = parser.parse(
      snapshot({
        jsonLd: [
          {
            '@type': 'JobPosting',
            title: 'Dev',
            jobLocationType: 'TELECOMMUTE',
            applicantLocationRequirements: { name: 'India' },
          },
        ],
      }),
    );
    expect(job.workMode).toBe(WorkMode.Remote);
    expect(job.countryCode).toBe('IN');
  });

  it('falls back to page headings and the ATS URL', () => {
    const job = parser.parse(snapshot({ headings: ['Backend Developer'], text: 'Hybrid role in London' }));
    expect(job.title).toBe('Backend Developer');
    expect(job.company.toLowerCase()).toBe('acme');
    expect(job.workMode).toBe(WorkMode.Hybrid);
  });
});
