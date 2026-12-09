export interface DefaultSite {
  readonly label: string;
  readonly pattern: string;
}

export const DEFAULT_SITES: readonly DefaultSite[] = [
  { label: 'LinkedIn', pattern: 'https://*.linkedin.com/*' },
  { label: 'Indeed', pattern: 'https://*.indeed.com/*' },
  { label: 'Greenhouse', pattern: 'https://*.greenhouse.io/*' },
  { label: 'Lever', pattern: 'https://*.lever.co/*' },
  { label: 'Workday', pattern: 'https://*.myworkdayjobs.com/*' },
  { label: 'Ashby', pattern: 'https://*.ashbyhq.com/*' },
  { label: 'SmartRecruiters', pattern: 'https://*.smartrecruiters.com/*' },
  { label: 'iCIMS', pattern: 'https://*.icims.com/*' },
  { label: 'Workable', pattern: 'https://*.workable.com/*' },
  { label: 'Jobvite', pattern: 'https://*.jobvite.com/*' },
  { label: 'BambooHR', pattern: 'https://*.bamboohr.com/*' },
  { label: 'Naukri', pattern: 'https://*.naukri.com/*' },
  { label: 'Wellfound', pattern: 'https://*.wellfound.com/*' },
];

export const PROVIDER_HOST_PATTERNS: readonly string[] = [
  'https://api.openai.com/*',
  'https://api.anthropic.com/*',
  'https://*.openai.azure.com/*',
  'https://*.services.ai.azure.com/*',
  'https://*.cognitiveservices.azure.com/*',
];

export const CUSTOM_SITE_PERMISSION_PATTERNS: readonly string[] = ['https://*/*', 'http://localhost/*'];
