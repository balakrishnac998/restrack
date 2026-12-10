export const MULTI_VALUE_SEPARATOR = '\n';

export const LEGACY_SKILL_NARRATIVE_TYPE = 'skill';

export const SKILL_ALIASES: Readonly<Record<string, string>> = {
  js: 'javascript',
  ts: 'typescript',
  node: 'node.js',
  nodejs: 'node.js',
  golang: 'go',
  k8s: 'kubernetes',
  postgres: 'postgresql',
  psql: 'postgresql',
  mongo: 'mongodb',
  'amazon web services': 'aws',
  gcp: 'google cloud',
  'google cloud platform': 'google cloud',
  'microsoft azure': 'azure',
  reactjs: 'react',
  'react.js': 'react',
  vuejs: 'vue',
  'vue.js': 'vue',
  nextjs: 'next.js',
  nestjs: 'nest.js',
  springboot: 'spring boot',
  py: 'python',
  ml: 'machine learning',
  ai: 'artificial intelligence',
  'c sharp': 'c#',
  cpp: 'c++',
};

export const SKILLS_LIST_PATTERN =
  /\b(skills|skill set|skillset|tech(nology)? stack|technologies|technical expertise|competencies)\b/;
export const SKILL_YEARS_PATTERN =
  /\b(years?|yrs)\b.*\b(experience|exp|worked|using)\b|\bexperience\b.*\b(years?|yrs)\b/;
export const SKILL_HAS_PATTERN =
  /^(do|have|are|did) you\b.*\b(experience|worked|work|used|use|familiar|proficient|knowledge|skilled|know)\b/;
export const SKILL_SUBJECT_PATTERN = /.*\b(?:with|in|using|of|on)\s+([^?()]+?)\s*(?:\?|\(|$)/;
export const NON_SKILL_SUBJECT =
  /^(your|my|our|their|his|her|its|a|an|the|this|that|these|those|any|some|one|all|more|other|such)\b/;
export const GENERIC_EXPERIENCE_SUBJECT =
  /^(the )?(experience|software|engineering|development|industry|relevant|professional|total|overall|work|this (role|field|position|industry)|the field|similar roles?|a similar role|years?)\b/;
