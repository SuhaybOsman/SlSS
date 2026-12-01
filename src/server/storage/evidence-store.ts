import "server-only";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "../env";
import { decryptBuffer, encryptBuffer, randomToken } from "../security/crypto";

/**
 * Private evidence storage.
 *
 * LocalEncryptedStore: files are encrypted (AES-256-GCM) and written under a
 * random name outside the web root. This is the development/pilot driver.
 *
 * PLACEHOLDER: an S3-compatible driver (government-hosted MinIO or cloud
 * object storage with SSE-KMS, private bucket, no public ACLs) needs the
 * storage credentials listed in docs/ACCESS-REQUESTS.md.
 */
export interface EvidenceStore {
  put(data: Buffer): Promise<string>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}

const KEY_RE = /^[A-Za-z0-9_-]{43}$/;

class LocalEncryptedStore implements EvidenceStore {
  private root = resolve(env().EVIDENCE_STORAGE_DIR);

  private pathFor(key: string): string {
    if (!KEY_RE.test(key)) throw new Error("Invalid storage key"); // blocks path traversal
    return join(this.root, key.slice(0, 2), key);
  }

  // Paths below are built only from a validated random key (KEY_RE) under a fixed root.
  /* eslint-disable security/detect-non-literal-fs-filename */
  async put(data: Buffer): Promise<string> {
    const key = randomToken(32);
    const p = this.pathFor(key);
    await mkdir(join(this.root, key.slice(0, 2)), { recursive: true, mode: 0o700 });
    await writeFile(p, encryptBuffer(data, `evidence:${key}`), { mode: 0o600, flag: "wx" });
    return key;
  }

  async get(key: string): Promise<Buffer> {
    return decryptBuffer(await readFile(this.pathFor(key)), `evidence:${key}`);
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }
  /* eslint-enable security/detect-non-literal-fs-filename */
}

let store: EvidenceStore | undefined;
export function evidenceStore(): EvidenceStore {
  store ??= new LocalEncryptedStore();
  return store;
}
