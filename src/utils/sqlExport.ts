import { FIELD_PATTERNS, type Release, type StoreApp } from '../types.ts';

function sqlEscape(value: string): string {
  return `'${value.replace(/'/g, "''").replace(/\r/g, '')}'`;
}

export function generateSchemaSql(): string {
  return `-- Studio Store Relational SQLite Schema
-- Commit this file or database/store.sqlite to your GitHub repository under /public/database/

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS apps (
  id                   TEXT PRIMARY KEY,
  title                TEXT NOT NULL,
  tagline              TEXT NOT NULL,
  description          TEXT NOT NULL,
  category             TEXT NOT NULL CHECK (category IN ('apps', 'tools', 'games')),
  listing_category     TEXT NOT NULL DEFAULT 'apps',
  release_availability TEXT NOT NULL DEFAULT 'available',
  country_mode         TEXT NOT NULL DEFAULT 'all',
  countries_json       TEXT NOT NULL DEFAULT '[]',
  author_name          TEXT NOT NULL,
  owner_id             TEXT NOT NULL DEFAULT 'studio-store-seed',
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
  featured_gradient    TEXT NOT NULL DEFAULT '',
  featured_order       INTEGER NOT NULL DEFAULT 0,
  sha256               TEXT NOT NULL DEFAULT '',
  featured             INTEGER NOT NULL DEFAULT 0,
  status               TEXT NOT NULL CHECK (status IN ('published', 'draft', 'pending_review', 'unpublished')),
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
  created_at           TEXT NOT NULL DEFAULT '',
  updated_at           TEXT NOT NULL DEFAULT ''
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
  owner_id     TEXT NOT NULL DEFAULT 'studio-store-seed',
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
  comment    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (app_id, user_id),
  FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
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
  updated_at           TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_apps_category ON apps(category);
CREATE INDEX IF NOT EXISTS idx_apps_status ON apps(status);
CREATE INDEX IF NOT EXISTS idx_releases_app ON releases(app_id, release_date);
CREATE INDEX IF NOT EXISTS idx_reviews_app ON reviews(app_id);
`;
}

export function generateSeedSql(
  apps: StoreApp[],
  releasesByApp: Record<string, Release[]>
): string {
  const timestamp = new Date().toISOString();
  const lines: string[] = [
    `-- Studio Store SQLite Data Dump`,
    `-- Generated: ${timestamp}`,
    `-- Total APKs: ${apps.length}`,
    `-- Tip: Export store.sqlite directly from Admin Studio and commit to public/database/store.sqlite for automatic GitHub Pages loading.`,
    '',
  ];

  for (const app of apps) {
    lines.push(
      `INSERT OR REPLACE INTO apps (id, title, tagline, description, category, listing_category, release_availability, country_mode, countries_json, author_name, owner_id, current_version, release_date, file_name, file_size, file_size_bytes, license, platforms_json, download_url, github_repo_url, cover_url, cover_preset, featured_bg_url, featured_gradient, featured_order, sha256, featured, status, download_count, changelog, package_name, min_android, apk_arch, age_rating_system, age_rating_value, screenshots_json, tags_json, review_note, updated_at)`
    );
    lines.push(
      `VALUES (${[
        sqlEscape(app.id),
        sqlEscape(app.title),
        sqlEscape(app.tagline),
        sqlEscape(app.description),
        sqlEscape(app.category),
        sqlEscape(app.listingCategory || app.category),
        sqlEscape(app.releaseAvailability || 'available'),
        sqlEscape(app.countryMode || 'all'),
        sqlEscape(JSON.stringify(app.countries || [])),
        sqlEscape(app.authorName),
        sqlEscape(app.ownerId || 'studio-store-seed'),
        sqlEscape(app.currentVersion),
        sqlEscape(app.releaseDate),
        sqlEscape(app.fileName),
        sqlEscape(app.fileSize),
        String(Math.max(0, Math.floor(app.fileSizeBytes))),
        sqlEscape(app.license),
        sqlEscape(JSON.stringify(app.platforms || ['Android'])),
        sqlEscape(app.downloadUrl),
        sqlEscape(app.githubRepoUrl),
        sqlEscape(app.coverUrl),
        sqlEscape(app.coverPreset || 'minimal-slate'),
        sqlEscape(app.featuredBgUrl || ''),
        sqlEscape(app.featuredGradient || ''),
        String(Math.max(0, Math.floor(app.featuredOrder || 0))),
        sqlEscape(app.sha256),
        app.featured ? '1' : '0',
        sqlEscape(app.status),
        String(Math.max(0, Math.floor(app.downloadCount))),
        sqlEscape(app.changelog),
        sqlEscape(app.packageName || ''),
        sqlEscape(app.minAndroid || 'Android 8.0+'),
        sqlEscape(app.apkArch || 'universal'),
        sqlEscape(app.ageRatingSystem || 'PEGI'),
        sqlEscape(app.ageRatingValue || '3'),
        sqlEscape(JSON.stringify(app.screenshots || [])),
        sqlEscape(JSON.stringify(app.tags || [])),
        sqlEscape(app.reviewNote || ''),
        sqlEscape(timestamp),
      ].join(', ')});`
    );
    lines.push('');

    const rels = releasesByApp[app.id] || [];
    for (const rel of rels) {
      lines.push(
        `INSERT OR REPLACE INTO releases (id, app_id, version, release_date, notes, file_name, file_size, download_url, sha256, owner_id)`
      );
      lines.push(
        `VALUES (${[
          sqlEscape(rel.id),
          sqlEscape(rel.appId),
          sqlEscape(rel.version),
          sqlEscape(rel.releaseDate),
          sqlEscape(rel.notes),
          sqlEscape(rel.fileName),
          sqlEscape(rel.fileSize),
          sqlEscape(rel.downloadUrl),
          sqlEscape(rel.sha256),
          sqlEscape(rel.ownerId || 'studio-store-seed'),
        ].join(', ')});`
      );
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function generateCatalogJson(
  apps: StoreApp[],
  releasesByApp: Record<string, Release[]>
): string {
  const payload = {
    store: 'Studio Store',
    exportedAt: new Date().toISOString(),
    count: apps.length,
    apps: apps.map((app) => ({
      id: app.id,
      title: app.title,
      packageName: app.packageName || '',
      minAndroid: app.minAndroid || 'Android 8.0+',
      apkArch: app.apkArch || 'universal',
      tagline: app.tagline,
      description: app.description,
      category: app.category,
      listingCategory: app.listingCategory || app.category,
      releaseAvailability: app.releaseAvailability || 'available',
      countryMode: app.countryMode || 'all',
      countries: app.countries || [],
      authorName: app.authorName,
      currentVersion: app.currentVersion,
      releaseDate: app.releaseDate,
      fileName: app.fileName,
      fileSize: app.fileSize,
      fileSizeBytes: app.fileSizeBytes,
      license: app.license,
      platforms: app.platforms,
      downloadUrl: app.downloadUrl,
      githubRepoUrl: app.githubRepoUrl,
      coverUrl: app.coverUrl,
      coverPreset: app.coverPreset,
      featuredBgUrl: app.featuredBgUrl || '',
      featuredGradient: app.featuredGradient || '',
      featuredOrder: app.featuredOrder || 0,
      sha256: app.sha256,
      featured: app.featured,
      status: app.status,
      downloadCount: app.downloadCount,
      ageRatingSystem: app.ageRatingSystem || 'PEGI',
      ageRatingValue: app.ageRatingValue || '3',
      screenshots: app.screenshots || [],
      tags: app.tags || [],
      changelog: app.changelog,
      releases: (releasesByApp[app.id] || []).map((r) => ({
        id: r.id,
        version: r.version,
        releaseDate: r.releaseDate,
        notes: r.notes,
        fileName: r.fileName,
        fileSize: r.fileSize,
        downloadUrl: r.downloadUrl,
        sha256: r.sha256,
      })),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function generateGithubReadme(apps: StoreApp[]): string {
  const rows = apps
    .filter((a) => a.status === 'published')
    .map((app) => {
      const link = app.downloadUrl
        ? `[Download APK](${app.downloadUrl})`
        : app.githubRepoUrl
        ? `[Repo](${app.githubRepoUrl})`
        : '—';
      return `| ${app.title} | \`${app.packageName || '—'}\` | ${app.listingCategory || app.category} | \`v${app.currentVersion}\` | ${app.minAndroid || 'Android 8.0+'} | ${app.fileSize} | ${link} |`;
    })
    .join('\n');

  return `# Studio Store

Independent Android APK marketplace powered by an embedded SQLite WebAssembly database (\`sql.js\` + IndexedDB) designed for standalone hosting on GitHub Pages.

## Android Releases

| Name | Package | Category | Version | Min Android | Size | Download |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${rows || '| _No published APKs yet_ | — | — | — | — | — | — |'}

## GitHub Pages SQLite Publishing

- \`public/database/store.sqlite\` — Commit the exported binary SQLite database here so every visitor automatically receives your latest catalog on load.
- \`database/schema.sql\` — Relational SQLite schema (\`apps\`, \`releases\`, \`reviews\`, \`store_config\`, etc.).
- \`database/seed.sql\` — Readable SQL backup dump exported from Studio Store Admin Studio.
- \`database/catalog.json\` — Static JSON manifest for external tools and updater clients.
- Upload \`.apk\` binaries as **GitHub Releases** assets and paste their HTTPS download links inside Studio Store Admin Studio.
`;
}

export function triggerTextDownload(filename: string, content: string, mime = 'text/plain'): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function isSafeDownloadUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed) return false;
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return true;
  }
  if (/^\/(?!\/)[a-zA-Z0-9_./%-]+(?:\?[^\s#]+)?$/.test(trimmed)) {
    const pathOnly = trimmed.split('?')[0];
    return !pathOnly.includes('..');
  }
  return false;
}

export function isSafeGithubUrl(url: string): boolean {
  return Boolean(url) && FIELD_PATTERNS.githubOrEmpty.test(url);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${idx === 0 ? value : value.toFixed(1)} ${units[idx]}`;
}

export function slugifyAppId(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export async function computeSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function buildReleaseManifestText(app: StoreApp): string {
  const lines: (string | null)[] = [
    `${app.title} v${app.currentVersion}`,
    `Category: ${app.listingCategory || app.category}`,
    `Release Date: ${app.releaseDate}`,
    `File: ${app.fileName} (${app.fileSize})`,
    `Platforms: ${app.platforms.join(', ')}`,
    `License: ${app.license}`,
    app.sha256 ? `SHA-256: ${app.sha256}` : null,
    app.githubRepoUrl ? `GitHub: ${app.githubRepoUrl}` : null,
    app.downloadUrl ? `Download URL: ${app.downloadUrl}` : null,
    '',
    'Release Notes:',
    app.changelog || 'Initial release.',
    '',
    'Description:',
    app.description,
  ];
  return lines.filter((line): line is string => line !== null).join('\n');
}
