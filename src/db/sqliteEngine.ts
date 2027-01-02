import initSqlJs, { type Database, type SqlJsStatic, type SqlValue } from 'sql.js';
import {
  BOOTSTRAP_OWNER_EMAILS,
  BOOTSTRAP_OWNER_UID,
  DEFAULT_STORE_CONFIG,
  type AppCategory,
  type StoreConfig,
} from '../types.ts';

const IDB_NAME = 'studiostore-sqlite-v2';
const LEGACY_IDB_NAME = 'studiostore-sqlite-v1';
const IDB_STORE = 'databases';
const IDB_KEY = 'main';
const SQLITE_MAGIC = 'SQLite format 3\0';
const CURRENT_SCHEMA_VERSION = '6';

let sqlModulePromise: Promise<SqlJsStatic> | null = null;
let dbInstancePromise: Promise<Database> | null = null;
let dbInstance: Database | null = null;
let persistQueue: Promise<void> = Promise.resolve();
let persistenceAvailable = true;

export type DatabaseSource = 'indexeddb' | 'repo' | 'fresh' | 'imported';

let currentDbSource: DatabaseSource = 'fresh';

export interface DatabaseStats {
  source: DatabaseSource;
  sizeBytes: number;
  persistenceAvailable: boolean;
  counts: {
    apps: number;
    publishedApps: number;
    releases: number;
    reviews: number;
    reports: number;
    developers: number;
    users: number;
    downloads: number;
    bookmarks: number;
    diamondClaims: number;
  };
}

function resolveBaseAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanRel = relativePath.replace(/^\/+/, '');
  return `${cleanBase}${cleanRel}`;
}

function hasSqliteMagic(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 16) return false;
  for (let i = 0; i < 16; i += 1) {
    if (bytes[i] !== SQLITE_MAGIC.charCodeAt(i)) return false;
  }
  return true;
}

function deleteLegacyIdb(): void {
  try {
    if (typeof indexedDB !== 'undefined') {
      indexedDB.deleteDatabase(LEGACY_IDB_NAME);
    }
  } catch {
    // Ignore legacy cleanup errors
  }
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function readDbBytesFromIdb(): Promise<Uint8Array | null> {
  try {
    const idb = await openIdb();
    return await new Promise<Uint8Array | null>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof Uint8Array) {
          resolve(val);
        } else if (val instanceof ArrayBuffer) {
          resolve(new Uint8Array(val));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => idb.close();
    });
  } catch {
    persistenceAvailable = false;
    return null;
  }
}

async function writeDbBytesToIdb(bytes: Uint8Array): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
      tx.oncomplete = () => {
        idb.close();
        persistenceAvailable = true;
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        reject(tx.error || new Error('IndexedDB write failed'));
      };
    });
  } catch (err) {
    persistenceAvailable = false;
    console.warn('Studio Store SQLite running in memory (IndexedDB unavailable):', err);
  }
}

async function fetchRepoSqliteBytes(): Promise<Uint8Array | null> {
  const candidates = [
    resolveBaseAssetUrl('database/store.sqlite'),
    './database/store.sqlite',
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      const bytes = new Uint8Array(buf);
      if (hasSqliteMagic(bytes)) {
        return bytes;
      }
    } catch {
      // Optional file — absent repo DB is normal
    }
  }
  return null;
}

function isValidWasmBinary(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 8 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x61 &&
    bytes[2] === 0x73 &&
    bytes[3] === 0x6d
  );
}

async function fetchValidatedWasmBinary(): Promise<ArrayBuffer | undefined> {
  const candidates = [
    resolveBaseAssetUrl('sql-wasm-browser.wasm'),
    resolveBaseAssetUrl('sql-wasm.wasm'),
    './sql-wasm-browser.wasm',
    './sql-wasm.wasm',
  ];
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      if (isValidWasmBinary(new Uint8Array(buf))) {
        return buf;
      }
    } catch {
      // Try next WASM candidate URL
    }
  }
  return undefined;
}

async function loadSqlModule(): Promise<SqlJsStatic> {
  if (!sqlModulePromise) {
    sqlModulePromise = (async () => {
      const wasmBinary = await fetchValidatedWasmBinary();
      if (!wasmBinary) {
        throw new Error(
          'SQLite WebAssembly runtime could not be loaded. Refresh the page or clear site cache.'
        );
      }
      return initSqlJs({
        wasmBinary,
        locateFile: (file: string) => resolveBaseAssetUrl(file),
      });
    })().catch((err) => {
      sqlModulePromise = null;
      throw err;
    });
  }
  return sqlModulePromise;
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS store_config (
  id                   TEXT PRIMARY KEY,
  announcement_enabled INTEGER NOT NULL DEFAULT 0,
  announcement_text    TEXT NOT NULL DEFAULT '',
  featured_ids_json    TEXT NOT NULL DEFAULT '[]',
  section_order_json   TEXT NOT NULL DEFAULT '["featured","trending","suggested","apps","tools","games","recent"]',
  categories_json      TEXT NOT NULL DEFAULT '["apps","tools","games"]',
  default_tags_json    TEXT NOT NULL DEFAULT '[]',
  trending_items_json  TEXT NOT NULL DEFAULT '[]',
  offers_json          TEXT NOT NULL DEFAULT '[]',
  hide_default_catalog INTEGER NOT NULL DEFAULT 0,
  hidden_default_app_ids_json TEXT NOT NULL DEFAULT '[]',
  updated_at           TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS apps (
  id                   TEXT PRIMARY KEY,
  title                TEXT NOT NULL,
  tagline              TEXT NOT NULL,
  description          TEXT NOT NULL,
  category             TEXT NOT NULL CHECK (category IN ('apps','tools','games')),
  listing_category     TEXT NOT NULL DEFAULT 'apps',
  release_availability TEXT NOT NULL DEFAULT 'available',
  country_mode         TEXT NOT NULL DEFAULT 'all',
  countries_json       TEXT NOT NULL DEFAULT '[]',
  author_name          TEXT NOT NULL,
  owner_id             TEXT NOT NULL DEFAULT 'system',
  current_version      TEXT NOT NULL,
  release_date         TEXT NOT NULL,
  file_name            TEXT NOT NULL,
  file_size            TEXT NOT NULL,
  file_size_bytes      INTEGER NOT NULL DEFAULT 0,
  license              TEXT NOT NULL,
  platforms_json       TEXT NOT NULL DEFAULT '["Android"]',
  download_url         TEXT NOT NULL DEFAULT '',
  github_repo_url      TEXT NOT NULL DEFAULT '',
  cover_url            TEXT NOT NULL DEFAULT '',
  cover_preset         TEXT NOT NULL DEFAULT 'minimal-slate',
  featured_bg_url      TEXT NOT NULL DEFAULT '',
  promo_video_url      TEXT NOT NULL DEFAULT '',
  featured_gradient    TEXT NOT NULL DEFAULT '',
  featured_order       INTEGER NOT NULL DEFAULT 0,
  sha256               TEXT NOT NULL DEFAULT '',
  featured             INTEGER NOT NULL DEFAULT 0,
  status               TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','draft','pending_review','unpublished')),
  download_count       INTEGER NOT NULL DEFAULT 0,
  changelog            TEXT NOT NULL DEFAULT '',
  package_name         TEXT NOT NULL DEFAULT '',
  min_android          TEXT NOT NULL DEFAULT 'Android 8.0+',
  apk_arch             TEXT NOT NULL DEFAULT 'universal',
  age_rating_system    TEXT NOT NULL DEFAULT 'PEGI',
  age_rating_value     TEXT NOT NULL DEFAULT '3',
  screenshots_json     TEXT NOT NULL DEFAULT '[]',
  tags_json            TEXT NOT NULL DEFAULT '[]',
  review_note          TEXT NOT NULL DEFAULT '',
  diamond_price            INTEGER NOT NULL DEFAULT 0,
  download_reward_diamonds INTEGER NOT NULL DEFAULT 0,
  in_studio_pass           INTEGER NOT NULL DEFAULT 0,
  pass_exclusive           INTEGER NOT NULL DEFAULT 0,
  created_at               TEXT NOT NULL DEFAULT '',
  updated_at               TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS studio_pass_subscriptions (
  user_id    TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS releases (
  id           TEXT NOT NULL,
  app_id       TEXT NOT NULL,
  version      TEXT NOT NULL,
  release_date TEXT NOT NULL,
  notes        TEXT NOT NULL DEFAULT '',
  file_name    TEXT NOT NULL,
  file_size    TEXT NOT NULL,
  download_url TEXT NOT NULL DEFAULT '',
  sha256       TEXT NOT NULL DEFAULT '',
  owner_id     TEXT NOT NULL DEFAULT 'system',
  created_at   TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (app_id, id),
  FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reviews (
  id         TEXT NOT NULL,
  app_id     TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  user_name  TEXT NOT NULL,
  user_photo TEXT NOT NULL DEFAULT '',
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment            TEXT NOT NULL DEFAULT '',
  is_pass_subscriber INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (app_id, user_id),
  FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reports (
  id              TEXT PRIMARY KEY,
  app_id          TEXT NOT NULL,
  app_title       TEXT NOT NULL,
  app_owner_id    TEXT NOT NULL DEFAULT '',
  reporter_id     TEXT NOT NULL,
  reporter_email  TEXT NOT NULL DEFAULT '',
  reason          TEXT NOT NULL,
  details         TEXT NOT NULL DEFAULT '',
  status          TEXT NOT NULL DEFAULT 'open',
  resolution_note TEXT NOT NULL DEFAULT '',
  reviewed_by     TEXT NOT NULL DEFAULT '',
  created_at      TEXT NOT NULL DEFAULT '',
  updated_at      TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS developer_profiles (
  uid           TEXT PRIMARY KEY,
  email         TEXT NOT NULL,
  display_name  TEXT NOT NULL,
  studio_name   TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  website       TEXT NOT NULL DEFAULT '',
  bio           TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'pending',
  admin_note    TEXT NOT NULL DEFAULT '',
  reviewed_by   TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT '',
  updated_at    TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS users (
  uid           TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  display_name  TEXT NOT NULL,
  photo_url     TEXT NOT NULL DEFAULT '',
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_owner      INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT '',
  updated_at    TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS staff_emails (
  email          TEXT PRIMARY KEY,
  role           TEXT NOT NULL CHECK (role IN ('admin','moderator','developer')),
  added_by       TEXT NOT NULL DEFAULT '',
  added_by_email TEXT NOT NULL DEFAULT '',
  created_at     TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS admins (
  uid        TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  role       TEXT NOT NULL CHECK (role IN ('admin','moderator','developer')),
  added_by   TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS user_downloads (
  id            TEXT PRIMARY KEY,
  app_id        TEXT NOT NULL,
  app_title     TEXT NOT NULL,
  version       TEXT NOT NULL,
  category      TEXT NOT NULL,
  user_id       TEXT NOT NULL,
  downloaded_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS user_bookmarks (
  user_id    TEXT NOT NULL,
  app_id     TEXT NOT NULL,
  app_title  TEXT NOT NULL,
  category   TEXT NOT NULL,
  version    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, app_id)
);

CREATE TABLE IF NOT EXISTS reward_summaries (
  user_id            TEXT PRIMARY KEY,
  diamonds           INTEGER NOT NULL DEFAULT 0,
  total_earned       INTEGER NOT NULL DEFAULT 0,
  downloads_rewarded INTEGER NOT NULL DEFAULT 0,
  last_claim_id      TEXT NOT NULL DEFAULT '',
  created_at         TEXT NOT NULL DEFAULT '',
  updated_at         TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS diamond_claims (
  id         TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  app_id     TEXT NOT NULL,
  app_title  TEXT NOT NULL,
  version    TEXT NOT NULL,
  amount     INTEGER NOT NULL DEFAULT 0,
  claimed_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, id)
);

CREATE TABLE IF NOT EXISTS user_offer_states (
  user_id    TEXT NOT NULL,
  offer_id   TEXT NOT NULL,
  saved      INTEGER NOT NULL DEFAULT 0,
  is_read    INTEGER NOT NULL DEFAULT 0,
  dismissed  INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, offer_id)
);

CREATE TABLE IF NOT EXISTS user_unlocked_apps (
  user_id     TEXT NOT NULL,
  app_id      TEXT NOT NULL,
  price_paid  INTEGER NOT NULL DEFAULT 0,
  unlocked_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, app_id)
);

CREATE TABLE IF NOT EXISTS pre_registrations (
  user_id           TEXT NOT NULL,
  app_id            TEXT NOT NULL,
  app_title         TEXT NOT NULL,
  package_name      TEXT NOT NULL DEFAULT '',
  created_at        TEXT NOT NULL DEFAULT '',
  auto_triggered_at TEXT NOT NULL DEFAULT '',
  notified          INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, app_id)
);

CREATE TABLE IF NOT EXISTS app_daily_downloads (
  app_id TEXT NOT NULL,
  day    TEXT NOT NULL,
  count  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (app_id, day)
);

CREATE INDEX IF NOT EXISTS idx_apps_category ON apps(category);
CREATE INDEX IF NOT EXISTS idx_apps_status ON apps(status);
CREATE INDEX IF NOT EXISTS idx_apps_owner ON apps(owner_id);
CREATE INDEX IF NOT EXISTS idx_releases_app ON releases(app_id, release_date);
CREATE INDEX IF NOT EXISTS idx_reviews_app ON reviews(app_id);
CREATE INDEX IF NOT EXISTS idx_reports_owner ON reports(app_owner_id);
CREATE INDEX IF NOT EXISTS idx_downloads_user ON user_downloads(user_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON user_bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_claims_user ON diamond_claims(user_id);
CREATE INDEX IF NOT EXISTS idx_offer_states_user ON user_offer_states(user_id);
CREATE INDEX IF NOT EXISTS idx_unlocked_user ON user_unlocked_apps(user_id);
CREATE INDEX IF NOT EXISTS idx_prereg_user ON pre_registrations(user_id);
`;

function ensureColumn(db: Database, table: string, column: string, definition: string): void {
  const info = db.exec(`PRAGMA table_info(${table})`);
  const cols = info[0]?.values.map((row) => String(row[1])) || [];
  if (!cols.includes(column)) {
    db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function ensureSchema(db: Database): void {
  db.run(SCHEMA_SQL);
  // Forward-compatible column checks for older imported .sqlite files
  ensureColumn(db, 'apps', 'listing_category', "TEXT NOT NULL DEFAULT 'apps'");
  ensureColumn(db, 'apps', 'release_availability', "TEXT NOT NULL DEFAULT 'available'");
  ensureColumn(db, 'apps', 'country_mode', "TEXT NOT NULL DEFAULT 'all'");
  ensureColumn(db, 'apps', 'countries_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'apps', 'featured_bg_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'apps', 'promo_video_url', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'apps', 'featured_gradient', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'apps', 'featured_order', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'apps', 'cover_preset', "TEXT NOT NULL DEFAULT 'minimal-slate'");
  ensureColumn(db, 'apps', 'age_rating_system', "TEXT NOT NULL DEFAULT 'PEGI'");
  ensureColumn(db, 'apps', 'age_rating_value', "TEXT NOT NULL DEFAULT '3'");
  ensureColumn(db, 'apps', 'screenshots_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'apps', 'tags_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'apps', 'review_note', "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, 'apps', 'diamond_price', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'apps', 'download_reward_diamonds', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'apps', 'in_studio_pass', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'apps', 'pass_exclusive', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'reviews', 'is_pass_subscriber', 'INTEGER NOT NULL DEFAULT 0');
  db.run(`
    CREATE TABLE IF NOT EXISTS studio_pass_subscriptions (
      user_id    TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  db.run(`
    CREATE TABLE IF NOT EXISTS pre_registrations (
      user_id           TEXT NOT NULL,
      app_id            TEXT NOT NULL,
      app_title         TEXT NOT NULL,
      package_name      TEXT NOT NULL DEFAULT '',
      created_at        TEXT NOT NULL DEFAULT '',
      auto_triggered_at TEXT NOT NULL DEFAULT '',
      notified          INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, app_id)
    )
  `);
  ensureColumn(db, 'store_config', 'trending_items_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'store_config', 'offers_json', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, 'store_config', 'hide_default_catalog', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'store_config', 'hidden_default_app_ids_json', "TEXT NOT NULL DEFAULT '[]'");
  db.run("DELETE FROM releases WHERE owner_id = 'studio-store-seed'");
  db.run("DELETE FROM apps WHERE owner_id = 'studio-store-seed'");
}

function scalarCount(db: Database, sql: string): number {
  const res = db.exec(sql);
  const val = res[0]?.values[0]?.[0];
  return typeof val === 'number' ? val : Number(val || 0);
}

function seedStarterCatalog(db: Database, force = false): void {
  const seededRow = db.exec("SELECT value FROM meta WHERE key = 'seeded'");
  const alreadySeeded = seededRow[0]?.values[0]?.[0] === '1';
  if (!force && alreadySeeded) return;

  const now = new Date().toISOString();
  db.run('BEGIN TRANSACTION');
  try {
    ensureMainStoreConfigRow(db, now);
    db.run(
      `INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', '1'), ('schema_version', '${CURRENT_SCHEMA_VERSION}'), ('store_name', 'Studio Store')`
    );
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

function ensureMainStoreConfigRow(db: Database, _now = new Date().toISOString()): void {
  const cfgCount = scalarCount(db, "SELECT COUNT(*) FROM store_config WHERE id = 'main'");
  if (cfgCount === 0) {
    db.run(
      `INSERT INTO store_config (
        id, announcement_enabled, announcement_text, featured_ids_json,
        section_order_json, categories_json, default_tags_json,
        trending_items_json, offers_json, hide_default_catalog,
        hidden_default_app_ids_json, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        'main',
        DEFAULT_STORE_CONFIG.announcementEnabled ? 1 : 0,
        DEFAULT_STORE_CONFIG.announcementText,
        '[]',
        JSON.stringify(DEFAULT_STORE_CONFIG.sectionOrder),
        JSON.stringify(DEFAULT_STORE_CONFIG.categories),
        JSON.stringify(DEFAULT_STORE_CONFIG.defaultTags),
        JSON.stringify(DEFAULT_STORE_CONFIG.trendingItems || []),
        '[]',
        1,
        '[]',
        '',
      ]
    );
  }
}

function seedCommunityDiamondsMigration(db: Database): boolean {
  const migRow = db.exec("SELECT value FROM meta WHERE key = 'diamonds_ranking_v1'");
  if (migRow[0]?.values[0]?.[0] === '1') return false;

  const now = new Date().toISOString();
  const starterCollectors = [
    { uid: 'seed_collector_elena', email: 'elena@studiostore.local', name: 'Elena Vance', diamonds: 640, total: 640, rewarded: 24 },
    { uid: 'seed_collector_tariq', email: 'tariq@studiostore.local', name: 'Tariq Mansour', diamonds: 345, total: 345, rewarded: 13 },
    { uid: 'seed_collector_kaito', email: 'kaito@studiostore.local', name: 'Kaito Sato', diamonds: 185, total: 185, rewarded: 7 },
    { uid: 'seed_collector_maya', email: 'maya@studiostore.local', name: 'Maya Lin', diamonds: 75, total: 75, rewarded: 3 },
  ];

  db.run('BEGIN TRANSACTION');
  try {
    for (const c of starterCollectors) {
      db.run(
        `INSERT OR IGNORE INTO users (
          uid, email, display_name, photo_url, password_salt, password_hash, is_owner, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?)`,
        [c.uid, c.email, c.name, '', '', '', 0, now, now]
      );
      db.run(
        `INSERT OR IGNORE INTO reward_summaries (
          user_id, diamonds, total_earned, downloads_rewarded, last_claim_id, created_at, updated_at
        ) VALUES (?,?,?,?,?,?,?)`,
        [c.uid, c.diamonds, c.total, c.rewarded, 'starter-rank', now, now]
      );
    }

    db.run("INSERT OR REPLACE INTO meta (key, value) VALUES ('diamonds_ranking_v1', '1')");
    db.run('COMMIT');
    return true;
  } catch (err) {
    db.run('ROLLBACK');
    console.warn('Diamonds ranking migration skipped:', err);
    return false;
  }
}

export function syncOwnerSqliteRecords(db: Database): boolean {
  const now = new Date().toISOString();
  const ownerSet = new Set(BOOTSTRAP_OWNER_EMAILS.map((e) => e.toLowerCase()));
  let changed = false;

  const emailRows = db.exec('SELECT email, role FROM staff_emails');
  const existingEmailRows = emailRows[0]?.values || [];
  for (const row of existingEmailRows) {
    const email = String(row[0] || '').trim().toLowerCase();
    const role = String(row[1] || '');
    if (!ownerSet.has(email)) {
      db.run('DELETE FROM staff_emails WHERE LOWER(email) = ?', [email]);
      changed = true;
    } else if (role !== 'admin') {
      db.run("UPDATE staff_emails SET role = 'admin' WHERE LOWER(email) = ?", [email]);
      changed = true;
    }
  }

  for (const ownerEmail of ownerSet) {
    const found = db.exec(`SELECT role FROM staff_emails WHERE LOWER(email) = '${ownerEmail.replace(/'/g, "''")}'`);
    if (!found[0]?.values?.length) {
      db.run(
        `INSERT OR REPLACE INTO staff_emails (email, role, added_by, added_by_email, created_at)
         VALUES (?,?,?,?,?)`,
        [ownerEmail, 'admin', BOOTSTRAP_OWNER_UID, ownerEmail, now]
      );
      changed = true;
    }
  }

  const adminRows = db.exec('SELECT uid, email, role FROM admins');
  const existingAdmins = adminRows[0]?.values || [];
  for (const row of existingAdmins) {
    const uid = String(row[0] || '').trim();
    const email = String(row[1] || '').trim().toLowerCase();
    const role = String(row[2] || '');
    if (uid !== BOOTSTRAP_OWNER_UID && !ownerSet.has(email)) {
      db.run('DELETE FROM admins WHERE uid = ?', [uid]);
      changed = true;
    } else if (role !== 'admin') {
      db.run("UPDATE admins SET role = 'admin' WHERE uid = ?", [uid]);
      changed = true;
    }
  }

  const userRows = db.exec('SELECT uid, email, is_owner FROM users');
  for (const row of userRows[0]?.values || []) {
    const uid = String(row[0] || '').trim();
    const email = String(row[1] || '').trim().toLowerCase();
    const isOwnerFlag = Number(row[2] || 0) === 1;
    const shouldBeOwner = uid === BOOTSTRAP_OWNER_UID || ownerSet.has(email);
    if (isOwnerFlag !== shouldBeOwner) {
      db.run('UPDATE users SET is_owner = ? WHERE uid = ?', [shouldBeOwner ? 1 : 0, uid]);
      changed = true;
    }
  }

  return changed;
}

export async function getSqliteDb(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (!dbInstancePromise) {
    dbInstancePromise = (async () => {
      const SQL = await loadSqlModule();

      // Clean up legacy v1 browser SQLite store so v2 initializes cleanly
      deleteLegacyIdb();

      // 1. Prefer user's persisted browser SQLite database in IndexedDB (v2)
      let db: Database | null = null;
      const savedBytes = await readDbBytesFromIdb();
      if (savedBytes && hasSqliteMagic(savedBytes)) {
        try {
          db = new SQL.Database(savedBytes);
          currentDbSource = 'indexeddb';
        } catch (err) {
          console.warn('Persisted SQLite DB was corrupted; attempting clean recovery:', err);
          db = null;
        }
      }

      // 2. Otherwise check if the GitHub repository includes a committed /database/store.sqlite
      if (!db) {
        const repoBytes = await fetchRepoSqliteBytes();
        if (repoBytes) {
          try {
            db = new SQL.Database(repoBytes);
            currentDbSource = 'repo';
          } catch (err) {
            console.warn('Repository database/store.sqlite failed to load:', err);
            db = null;
          }
        }
      }

      // 3. Otherwise initialize a fresh standalone SQLite database
      if (!db) {
        db = new SQL.Database();
        currentDbSource = 'fresh';
      }

      ensureSchema(db);
      ensureMainStoreConfigRow(db);
      const migratedRanking = seedCommunityDiamondsMigration(db);
      const syncedOwners = syncOwnerSqliteRecords(db);
      dbInstance = db;

      if (currentDbSource === 'fresh' || currentDbSource === 'repo' || migratedRanking || syncedOwners) {
        await persistSqliteDb();
      }

      return db;
    })().catch((err) => {
      dbInstancePromise = null;
      throw err;
    });
  }
  return dbInstancePromise;
}

export async function persistSqliteDb(): Promise<void> {
  const db = dbInstance;
  if (!db) return;
  const snapshot = db.export();
  persistQueue = persistQueue.then(() => writeDbBytesToIdb(snapshot));
  await persistQueue;
}

export function queryRows<T extends Record<string, SqlValue>>(
  db: Database,
  sql: string,
  params: SqlValue[] = []
): T[] {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export function queryOne<T extends Record<string, SqlValue>>(
  db: Database,
  sql: string,
  params: SqlValue[] = []
): T | null {
  const rows = queryRows<T>(db, sql, params);
  return rows[0] || null;
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function exportSqliteBytes(): Promise<Uint8Array> {
  const db = await getSqliteDb();
  return db.export();
}

export async function downloadSqliteDatabaseFile(filename = 'store.sqlite'): Promise<void> {
  const bytes = await exportSqliteBytes();
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([buffer], { type: 'application/x-sqlite3' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importSqliteBytes(bytes: Uint8Array): Promise<DatabaseStats> {
  if (!hasSqliteMagic(bytes)) {
    throw new Error('Selected file is not a valid SQLite 3 database (.sqlite / .db).');
  }
  const SQL = await loadSqlModule();
  const candidate = new SQL.Database(bytes);
  try {
    ensureSchema(candidate);
    // Smoke-test read
    candidate.exec('SELECT COUNT(*) FROM apps');
  } catch (err) {
    candidate.close();
    throw new Error(
      err instanceof Error ? `Invalid SQLite database: ${err.message}` : 'Invalid SQLite database.'
    );
  }

  const prev = dbInstance;
  dbInstance = candidate;
  dbInstancePromise = Promise.resolve(candidate);
  currentDbSource = 'imported';
  await persistSqliteDb();
  if (prev) {
    try {
      prev.close();
    } catch {
      // Ignore close errors
    }
  }
  return getDatabaseStats();
}

export async function syncFromRepositoryDatabase(): Promise<{ loaded: boolean; stats: DatabaseStats }> {
  const repoBytes = await fetchRepoSqliteBytes();
  if (!repoBytes) {
    return { loaded: false, stats: await getDatabaseStats() };
  }
  const stats = await importSqliteBytes(repoBytes);
  currentDbSource = 'repo';
  return { loaded: true, stats };
}

export async function resetSqliteDatabase(includeStarterCatalog = true): Promise<DatabaseStats> {
  deleteLegacyIdb();
  const SQL = await loadSqlModule();
  const fresh = new SQL.Database();
  ensureSchema(fresh);
  if (includeStarterCatalog) {
    seedStarterCatalog(fresh, true);
  } else {
    const now = new Date().toISOString();
    fresh.run(
      `INSERT INTO store_config (
        id, announcement_enabled, announcement_text, featured_ids_json,
        section_order_json, categories_json, default_tags_json,
        trending_items_json, offers_json, hide_default_catalog,
        hidden_default_app_ids_json, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        'main',
        0,
        '',
        '[]',
        JSON.stringify(DEFAULT_STORE_CONFIG.sectionOrder),
        JSON.stringify(DEFAULT_STORE_CONFIG.categories as AppCategory[]),
        JSON.stringify(DEFAULT_STORE_CONFIG.defaultTags),
        '[]',
        '[]',
        1,
        '[]',
        now,
      ]
    );
    fresh.run(
      `INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded', '1'), ('schema_version', '${CURRENT_SCHEMA_VERSION}'), ('store_name', 'Studio Store')`
    );
  }

  syncOwnerSqliteRecords(fresh);

  const prev = dbInstance;
  dbInstance = fresh;
  dbInstancePromise = Promise.resolve(fresh);
  currentDbSource = 'fresh';
  await persistSqliteDb();
  if (prev) {
    try {
      prev.close();
    } catch {
      // Ignore
    }
  }
  return getDatabaseStats();
}

export async function destroyAndRebuildSqliteDatabase(): Promise<DatabaseStats> {
  return resetSqliteDatabase(false);
}

export async function getDatabaseStats(): Promise<DatabaseStats> {
  const db = await getSqliteDb();
  const bytes = db.export();
  return {
    source: currentDbSource,
    sizeBytes: bytes.byteLength,
    persistenceAvailable,
    counts: {
      apps: scalarCount(db, 'SELECT COUNT(*) FROM apps'),
      publishedApps: scalarCount(db, "SELECT COUNT(*) FROM apps WHERE status = 'published'"),
      releases: scalarCount(db, 'SELECT COUNT(*) FROM releases'),
      reviews: scalarCount(db, 'SELECT COUNT(*) FROM reviews'),
      reports: scalarCount(db, 'SELECT COUNT(*) FROM reports'),
      developers: scalarCount(db, 'SELECT COUNT(*) FROM developer_profiles'),
      users: scalarCount(db, 'SELECT COUNT(*) FROM users'),
      downloads: scalarCount(db, 'SELECT COUNT(*) FROM user_downloads'),
      bookmarks: scalarCount(db, 'SELECT COUNT(*) FROM user_bookmarks'),
      diamondClaims: scalarCount(db, 'SELECT COUNT(*) FROM diamond_claims'),
    },
  };
}

export function readStoreConfigRow(db: Database): StoreConfig {
  const row = queryOne<Record<string, SqlValue>>(
    db,
    "SELECT * FROM store_config WHERE id = 'main'"
  );
  if (!row) return { ...DEFAULT_STORE_CONFIG };
  const sectionOrder = safeJsonParse<StoreConfig['sectionOrder']>(
    row.section_order_json,
    DEFAULT_STORE_CONFIG.sectionOrder
  );
  const categories = safeJsonParse<StoreConfig['categories']>(
    row.categories_json,
    DEFAULT_STORE_CONFIG.categories
  );
  const parsedOffers = safeJsonParse<NonNullable<StoreConfig['offers']>>(
    row.offers_json,
    []
  );
  const updatedAtStr = typeof row.updated_at === 'string' ? row.updated_at : '';
  return {
    announcementEnabled: Number(row.announcement_enabled) === 1,
    announcementText: typeof row.announcement_text === 'string' ? row.announcement_text : '',
    featuredIds: safeJsonParse<string[]>(row.featured_ids_json, []),
    sectionOrder: sectionOrder.length > 0 ? sectionOrder : DEFAULT_STORE_CONFIG.sectionOrder,
    categories: categories.length > 0 ? categories : DEFAULT_STORE_CONFIG.categories,
    defaultTags: safeJsonParse<string[]>(row.default_tags_json, DEFAULT_STORE_CONFIG.defaultTags),
    trendingItems: safeJsonParse<NonNullable<StoreConfig['trendingItems']>>(
      row.trending_items_json,
      []
    ),
    offers: parsedOffers,
    hideDefaultCatalog: true,
    hiddenDefaultAppIds: safeJsonParse<string[]>(row.hidden_default_app_ids_json, []),
    updatedAt: updatedAtStr || undefined,
  };
}

// ---------------------------------------------------------
// Web Crypto PBKDF2-SHA-256 Password Hashing (Local SQLite Auth)
// ---------------------------------------------------------
function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : '';
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function hashPassword(password: string, existingSaltHex?: string): Promise<{
  saltHex: string;
  hashHex: string;
}> {
  const salt = existingSaltHex
    ? hexToBytes(existingSaltHex)
    : crypto.getRandomValues(new Uint8Array(16));
  const saltBuffer = salt.buffer.slice(salt.byteOffset, salt.byteOffset + salt.byteLength) as ArrayBuffer;
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return {
    saltHex: bytesToHex(salt),
    hashHex: bytesToHex(new Uint8Array(derived)),
  };
}

export async function verifyPassword(
  password: string,
  saltHex: string,
  expectedHashHex: string
): Promise<boolean> {
  if (!saltHex || !expectedHashHex) return false;
  const { hashHex } = await hashPassword(password, saltHex);
  return timingSafeEqualHex(hashHex, expectedHashHex);
}
