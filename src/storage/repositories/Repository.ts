import type { EntityTable, IDType } from 'dexie';

export interface Entity {
  readonly id: string;
}

export interface Repository<T extends Entity> {
  get(id: string): Promise<T | undefined>;
  list(): Promise<T[]>;
  put(entity: T): Promise<T>;
  putMany(entities: readonly T[]): Promise<void>;
  delete(id: string): Promise<void>;
}

export class DexieRepository<T extends Entity> implements Repository<T> {
  constructor(protected readonly table: EntityTable<T, 'id'>) {}

  get(id: string): Promise<T | undefined> {
    return this.table.get(id as IDType<T, 'id'>);
  }

  list(): Promise<T[]> {
    return this.table.toArray();
  }

  async put(entity: T): Promise<T> {
    await this.table.put(entity);
    return entity;
  }

  async putMany(entities: readonly T[]): Promise<void> {
    await this.table.bulkPut([...entities]);
  }

  async delete(id: string): Promise<void> {
    await this.table.delete(id as IDType<T, 'id'>);
  }
}
