import { DEFAULT_REGIONS } from '@/shared/constants/geography';
import { AppError, ErrorCode } from '@/shared/errors';
import { DataTopic } from '@/shared/messaging/contracts';
import type { FilePayload } from '@/shared/types/fill';
import type { Address, Fact, Narrative, Persona, Region, Skill } from '@/shared/types/domain';
import { canonicalSkill } from '@/core/skills/SkillMatcher';
import { newId, now } from '@/shared/utils/ids';
import { personaFileIds } from '@/core/profile/ResumePicker';
import type { Logger } from '@/shared/logging/logger';
import type { Repository } from '@/storage/repositories/Repository';
import type { StoredFile } from '@/shared/types/domain';
import type { Broadcaster } from '../infra/Broadcaster';
import type { SettingsService } from './SettingsService';

export interface ProfileRepositories {
  readonly facts: Repository<Fact>;
  readonly addresses: Repository<Address>;
  readonly narratives: Repository<Narrative>;
  readonly skills: Repository<Skill>;
  readonly personas: Repository<Persona>;
  readonly regions: Repository<Region>;
  readonly files: Repository<StoredFile>;
}

export interface ProfileSnapshot {
  readonly facts: Fact[];
  readonly addresses: Address[];
  readonly narratives: Narrative[];
  readonly skills: Skill[];
  readonly regions: Region[];
  readonly persona?: Persona;
}

const DEFAULT_PERSONA_NAME = 'Default';

export class ProfileService {
  constructor(
    private readonly repos: ProfileRepositories,
    private readonly settings: SettingsService,
    private readonly broadcaster: Broadcaster,
    private readonly logger: Logger,
  ) {}

  async seedDefaults(): Promise<void> {
    if ((await this.repos.regions.list()).length === 0) {
      await this.repos.regions.putMany(
        DEFAULT_REGIONS.map((region) => ({ ...region, countryCodes: [...region.countryCodes] })),
      );
      this.logger.info('Seeded default regions', { count: DEFAULT_REGIONS.length });
    }
    if ((await this.repos.personas.list()).length === 0) {
      const persona: Persona = { id: newId(), name: DEFAULT_PERSONA_NAME, headline: '', isDefault: true };
      await this.repos.personas.put(persona);
      await this.settings.update({ activePersonaId: persona.id });
      this.logger.info('Seeded default persona');
    }
  }

  async snapshot(): Promise<ProfileSnapshot> {
    const [facts, addresses, narratives, skills, regions, persona] = await Promise.all([
      this.repos.facts.list(),
      this.repos.addresses.list(),
      this.repos.narratives.list(),
      this.repos.skills.list(),
      this.repos.regions.list(),
      this.activePersona(),
    ]);
    return { facts, addresses, narratives, skills, regions, ...(persona ? { persona } : {}) };
  }

  async activePersona(): Promise<Persona | undefined> {
    const { activePersonaId } = await this.settings.get();
    const personas = await this.repos.personas.list();
    return (
      personas.find((persona) => persona.id === activePersonaId) ??
      personas.find((persona) => persona.isDefault)
    );
  }

  listFacts = (): Promise<Fact[]> => this.repos.facts.list();
  listAddresses = (): Promise<Address[]> => this.repos.addresses.list();
  listNarratives = (): Promise<Narrative[]> => this.repos.narratives.list();
  listSkills = (): Promise<Skill[]> => this.repos.skills.list();
  listPersonas = (): Promise<Persona[]> => this.repos.personas.list();
  listRegions = (): Promise<Region[]> => this.repos.regions.list();

  saveFact = (fact: Fact): Promise<Fact> => this.save(this.repos.facts, { ...fact, updatedAt: now() });
  saveNarrative = (narrative: Narrative): Promise<Narrative> =>
    this.save(this.repos.narratives, { ...narrative, updatedAt: now() });
  /** Saving a persona also deletes resume files it no longer uses, such as a replaced resume. */
  async savePersona(persona: Persona): Promise<Persona> {
    const previous = await this.repos.personas.get(persona.id);
    const kept = new Set(personaFileIds(persona));
    const orphaned = personaFileIds(previous).filter((id) => !kept.has(id));
    await Promise.all(orphaned.map((id) => this.repos.files.delete(id)));
    const saved = await this.save(this.repos.personas, persona);
    this.logger.info('Persona saved', {
      countryResumes: persona.countryResumes?.length ?? 0,
      filesDeleted: orphaned.length,
    });
    return saved;
  }

  saveRegion = (region: Region): Promise<Region> =>
    this.save(this.repos.regions, {
      ...region,
      countryCodes: region.countryCodes.map((code) => code.toUpperCase()),
    });

  deleteFact = (id: string): Promise<void> => this.remove(this.repos.facts, id);
  deleteNarrative = (id: string): Promise<void> => this.remove(this.repos.narratives, id);
  deleteRegion = (id: string): Promise<void> => this.remove(this.repos.regions, id);
  deleteSkill = (id: string): Promise<void> => this.remove(this.repos.skills, id);

  async saveSkill(skill: Skill): Promise<Skill> {
    const canonical = canonicalSkill(skill.name);
    const duplicate = (await this.repos.skills.list()).find(
      (existing) => existing.id !== skill.id && canonicalSkill(existing.name) === canonical,
    );
    if (duplicate) {
      throw new AppError(
        ErrorCode.Validation,
        `${duplicate.name} is already in your skills. Edit that one instead.`,
      );
    }
    const saved = await this.save(this.repos.skills, { ...skill, name: skill.name.trim(), updatedAt: now() });
    this.logger.info('Skill saved', { hasYears: saved.years !== undefined, hasGroup: Boolean(saved.group) });
    return saved;
  }

  async saveAddress(address: Address): Promise<Address> {
    const others = (await this.repos.addresses.list()).filter((existing) => existing.id !== address.id);
    const sameCountry = others.find((existing) => existing.countryCode === address.countryCode);
    if (sameCountry) {
      throw new AppError(
        ErrorCode.Validation,
        `You already have an address for ${address.countryCode}. Edit that one instead.`,
      );
    }
    const isDefault = address.isDefault || !others.some((existing) => existing.isDefault);
    if (isDefault) {
      const demoted = others
        .filter((existing) => existing.isDefault)
        .map((existing) => ({ ...existing, isDefault: false }));
      await this.repos.addresses.putMany(demoted);
    }
    const saved = await this.save(this.repos.addresses, { ...address, isDefault, updatedAt: now() });
    this.logger.info('Address saved', {
      country: saved.countryCode,
      isDefault,
      regionIds: saved.regionIds ?? [],
    });
    return saved;
  }

  async deleteAddress(id: string): Promise<void> {
    const removed = await this.repos.addresses.get(id);
    await this.repos.addresses.delete(id);
    if (removed?.isDefault) {
      const [next] = await this.repos.addresses.list();
      if (next) await this.repos.addresses.put({ ...next, isDefault: true });
    }
    this.logger.info('Address deleted', { promotedDefault: Boolean(removed?.isDefault) });
    this.broadcaster.notify(DataTopic.Profile);
  }

  async deletePersona(id: string): Promise<void> {
    const persona = await this.repos.personas.get(id);
    await Promise.all(personaFileIds(persona).map((fileId) => this.repos.files.delete(fileId)));
    await this.remove(this.repos.personas, id);
  }

  async saveFile(payload: FilePayload): Promise<{ id: string }> {
    const id = newId();
    await this.repos.files.put({
      id,
      name: payload.name,
      mime: payload.mime,
      dataBase64: payload.dataBase64,
      createdAt: now(),
    });
    this.logger.info('Stored file', { id, mime: payload.mime });
    return { id };
  }

  async getFile(id: string): Promise<FilePayload | undefined> {
    const file = await this.repos.files.get(id);
    return file ? { name: file.name, mime: file.mime, dataBase64: file.dataBase64 } : undefined;
  }

  private async save<T extends { id: string }>(repository: Repository<T>, entity: T): Promise<T> {
    const saved = await repository.put(entity);
    this.broadcaster.notify(DataTopic.Profile);
    return saved;
  }

  private async remove<T extends { id: string }>(repository: Repository<T>, id: string): Promise<void> {
    await repository.delete(id);
    this.broadcaster.notify(DataTopic.Profile);
  }
}
