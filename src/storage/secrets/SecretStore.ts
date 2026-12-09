export interface SecretStore {
  has(account: string): Promise<boolean>;
  get(account: string, reason: string): Promise<string>;
  set(account: string, secret: string, label: string): Promise<void>;
  delete(account: string): Promise<void>;
  ping(): Promise<void>;
}
