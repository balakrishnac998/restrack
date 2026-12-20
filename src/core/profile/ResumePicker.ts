import type { Persona } from '@/shared/types/domain';
import { GeoScopedMatcher } from '../geography/GeoScopedMatcher';

/** Picks the persona's resume for a job: one set for its country, then for its region, then the main one. */
export const resumeFileFor = (
  persona: Persona | undefined,
  countryCode: string | undefined,
  jobRegionIds: ReadonlySet<string>,
): string | undefined =>
  new GeoScopedMatcher(persona?.countryResumes ?? [], countryCode, jobRegionIds).best()?.fileId ??
  persona?.resumeFileId;

export const personaFileIds = (persona: Persona | undefined): string[] =>
  [persona?.resumeFileId, ...(persona?.countryResumes ?? []).map((resume) => resume.fileId)].filter(
    (id): id is string => Boolean(id),
  );
