// Deterministic test configuration. Keys below are test-only random values, not secrets of any environment.
(process.env as Record<string, string>).NODE_ENV = "test";
process.env.APP_ORIGIN ??= "http://localhost:3000";
process.env.DATABASE_URL ??= "postgres://postgres@localhost:5432/slss_test";
process.env.DATA_ENCRYPTION_KEY ??= "q3k7WgGq0n0v8o6m0s1r6m6y9y7a2b3c4d5e6f7g8h0=";
process.env.DATA_ENCRYPTION_KEY_ID ??= "k1";
process.env.HASH_PEPPER ??= "Zm9yLXRlc3RzLW9ubHktbm90LWEtcmVhbC1wZXBwZXI=";
process.env.EVIDENCE_STORAGE_DIR ??= "./.data/test-evidence";
delete process.env.REDIS_URL; // in-memory limiter for tests

export {};
