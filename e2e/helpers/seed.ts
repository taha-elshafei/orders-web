/**
 * E2E seed helper (T015) — creates controlled accounts DIRECTLY in the dev
 * database, bypassing the register endpoint's per-IP rate limits so the suite
 * is deterministic and re-runnable. Uses `pg` from the sibling Orders API
 * repo's node_modules (this SPA has no DB dependency by design) and
 * replicates the API's scrypt hash format ("<salt hex>:<key hex>").
 * Emails are namespaced `e2e-s2.` and cleaned up in afterAll.
 */
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const ORDERS_REPO = process.env.ORDERS_REPO ?? 'D:/Projects/Orders';

// `pg` comes from the API repo's dependencies — loaded here only as an E2E
// test seam, never shipped in the client bundle.
const requireFromOrders = createRequire(`${ORDERS_REPO}/package.json`);
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
const pg = requireFromOrders('pg') as { Client: Function };
type Client = {
  connect(): Promise<void>;
  end(): Promise<void>;
  query(sql: string, values?: unknown[]): Promise<unknown>;
};

function readOrdersEnv(): Record<string, string> {
  const raw = readFileSync(`${ORDERS_REPO}/.env`, 'utf8');
  const env: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    const key = match?.[1];
    const value = match?.[2];
    if (key !== undefined && value !== undefined) {
      env[key] = value.replace(/^"(.*)"$/, '$1');
    }
  }
  return env;
}

async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(plain, salt, 64);
  return `${salt.toString('hex')}:${derived.toString('hex')}`;
}

export type SeedUser = {
  email: string;
  password: string;
  /** sets email_verified_at when true */
  verified: boolean;
  /** sets is_active (false → AUTH_ACCOUNT_DISABLED) */
  active: boolean;
};

export async function seedUsers(users: SeedUser[]): Promise<void> {
  const env = readOrdersEnv();
  const client = new (pg.Client as new (config: object) => Client)({
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  });
  await client.connect();
  try {
    for (const seed of users) {
      const hash = await hashPassword(seed.password);
      await client.query(
        `INSERT INTO users (id, name, email, password_hash, role, email_verified_at, is_active)
         VALUES (gen_random_uuid(), $1, $2, $3, 'customer', $4, $5)`,
        [
          'E2E Seed',
          seed.email,
          hash,
          seed.verified ? new Date() : null,
          seed.active,
        ],
      );
    }
  } finally {
    await client.end();
  }
}

/** Revokes every live session for the email prefix (server-side kill —
 * used to simulate a revoked session for the FR-014 E2E path). */
export async function revokeSessions(emailPrefix: string): Promise<void> {
  const env = readOrdersEnv();
  const client = new (pg.Client as new (config: object) => Client)({
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  });
  await client.connect();
  try {
    await client.query(
      `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)`,
      [`${emailPrefix}%`],
    );
  } finally {
    await client.end();
  }
}

/**
 * Flips a catalog dish's availability (the quickstart's SC-003 step does the
 * same by hand). Ordering specs use it INSIDE the journey and always restore
 * the seeded state afterwards.
 */
export async function setDishAvailability(name: string, available: boolean): Promise<void> {
  const env = readOrdersEnv();
  const client = new (pg.Client as new (config: object) => Client)({
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  });
  await client.connect();
  try {
    await client.query('UPDATE menu_items SET is_available = $1 WHERE name = $2', [
      available,
      name,
    ]);
  } finally {
    await client.end();
  }
}

/** Deletes every seeded row by email prefix (sessions cascade via user id). */
export async function deleteSeedUsers(emailPrefix: string): Promise<void> {
  const env = readOrdersEnv();
  const client = new (pg.Client as new (config: object) => Client)({
    host: env.DB_HOST,
    port: Number(env.DB_PORT),
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
  });
  await client.connect();
  try {
    // Children reference users — clear them first (S3.5 signs the seeded
    // account in, creating live session + token rows).
    await client.query(
      `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)`,
      [`${emailPrefix}%`],
    );
    await client.query(
      `DELETE FROM auth_tokens WHERE user_id IN (SELECT id FROM users WHERE email LIKE $1)`,
      [`${emailPrefix}%`],
    );
    await client.query('DELETE FROM users WHERE email LIKE $1', [`${emailPrefix}%`]);
  } finally {
    await client.end();
  }
}
