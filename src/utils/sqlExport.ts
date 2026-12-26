import { FIELD_PATTERNS, type Release, type StoreApp } from '../types.ts';

function sqlEscape(value: string): string {
  return `'${value.replace(/'/g, "''").replace(/\r/g, '')}'`;
}

export function generateSchemaSql(): string {
  return `-- BuildShelf Relational SQL Schema (SQLite & PostgreSQL compatible)
-- Commit this file to your GitHub repository under /database/schema.sql

CREATE TABLE IF NOT EXISTS apps (
  id              VARCHAR(80) PRIMARY KEY,
  title           VARCHAR(80) NOT NULL,
  tagline         VARCHAR(140) NOT NULL,
  description     TEXT NOT NULL,
  category        VARCHAR(16) NOT NULL CHECK (category IN ('apps', 'tools', 'games')),
  author_name     VARCHAR(80) NOT NULL,
  current_version VARCHAR(32) NOT NULL,
  release_date    DATE NOT NULL,
  file_name       VARCHAR(160) NOT NULL,
  file_size       VARCHAR(32) NOT NULL,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  license         VARCHAR(40) NOT NULL,
  platforms_csv   VARCHAR(120) NOT NULL,
  download_url    VARCHAR(500) NOT NULL DEFAULT '',
  github_repo_url VARCHAR(500) NOT NULL DEFAULT '',
  cover_url       TEXT NOT NULL DEFAULT '',
  sha256          VARCHAR(64) NOT NULL DEFAULT '',
  featured        INTEGER NOT NULL DEFAULT 0,
  status          VARCHAR(16) NOT NULL CHECK (status IN ('published', 'draft')),
  download_count  INTEGER NOT NULL DEFAULT 0,
  changelog       TEXT NOT NULL,
  package_name    VARCHAR(120) NOT NULL DEFAULT '',
  min_android     VARCHAR(32) NOT NULL DEFAULT 'Android 8.0+',
  apk_arch        VARCHAR(32) NOT NULL DEFAULT 'universal'
);

CREATE TABLE IF NOT EXISTS releases (
  id              VARCHAR(80) NOT NULL,
  app_id          VARCHAR(80) NOT NULL,
  version         VARCHAR(32) NOT NULL,
  release_date    DATE NOT NULL,
  notes           TEXT NOT NULL,
  file_name       VARCHAR(160) NOT NULL,
  file_size       VARCHAR(32) NOT NULL,
  download_url    VARCHAR(500) NOT NULL DEFAULT '',
  sha256          VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (app_id, id),
  FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS download_logs (
  id              VARCHAR(80) PRIMARY KEY,
  app_id          VARCHAR(80) NOT NULL,
  version         VARCHAR(32) NOT NULL,
  downloaded_at   VARCHAR(32) NOT NULL,
  FOREIGN KEY (app_id) REFERENCES apps(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_apps_category ON apps(category);
CREATE INDEX IF NOT EXISTS idx_apps_status ON apps(status);
CREATE INDEX IF NOT EXISTS idx_releases_app ON releases(app_id, release_date);
`;
}

export function generateSeedSql(
  apps: StoreApp[],
  releasesByApp: Record<string, Release[]>
): string {
  const timestamp = new Date().toISOString();
  const lines: string[] = [
    `-- BuildShelf Android Store SQL Dump`,
    `-- Generated: ${timestamp}`,
    `-- Total APKs: ${apps.length}`,
    `-- Commit alongside schema.sql to keep a versioned SQL backup in GitHub.`,
    '',
  ];

  for (const app of apps) {
    const platformsCsv = app.platforms.join(', ');
    lines.push(
      `INSERT INTO apps (id, title, tagline, description, category, author_name, current_version, release_date, file_name, file_size, file_size_bytes, license, platforms_csv, download_url, github_repo_url, cover_url, sha256, featured, status, download_count, changelog, package_name, min_android, apk_arch)`
    );
    lines.push(
      `VALUES (${[
        sqlEscape(app.id),
        sqlEscape(app.title),
        sqlEscape(app.tagline),
        sqlEscape(app.description),
        sqlEscape(app.category),
        sqlEscape(app.authorName),
        sqlEscape(app.currentVersion),
        sqlEscape(app.releaseDate),
        sqlEscape(app.fileName),
        sqlEscape(app.fileSize),
        String(Math.max(0, Math.floor(app.fileSizeBytes))),
        sqlEscape(app.license),
        sqlEscape(platformsCsv),
        sqlEscape(app.downloadUrl),
        sqlEscape(app.githubRepoUrl),
        sqlEscape(app.coverUrl),
        sqlEscape(app.sha256),
        app.featured ? '1' : '0',
        sqlEscape(app.status),
        String(Math.max(0, Math.floor(app.downloadCount))),
        sqlEscape(app.changelog),
        sqlEscape(app.packageName || ''),
        sqlEscape(app.minAndroid || 'Android 8.0+'),
        sqlEscape(app.apkArch || 'universal'),
      ].join(', ')});`
    );
    lines.push('');

    const rels = releasesByApp[app.id] || [];
    for (const rel of rels) {
      lines.push(
        `INSERT INTO releases (id, app_id, version, release_date, notes, file_name, file_size, download_url, sha256)`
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
    store: 'BuildShelf Android Store',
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
      sha256: app.sha256,
      featured: app.featured,
      status: app.status,
      downloadCount: app.downloadCount,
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
      return `| ${app.title} | \`${app.packageName || '—'}\` | ${app.category} | \`v${app.currentVersion}\` | ${app.minAndroid || 'Android 8.0+'} | ${app.fileSize} | ${link} |`;
    })
    .join('\n');

  return `# BuildShelf Android Store

Android APK catalog for apps, tools, and games with version history, SHA-256 verification, and GitHub Release downloads.

## Android Releases

| Name | Package | Category | Version | Min Android | Size | Download |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${rows || '| _No published APKs yet_ | — | — | — | — | — | — |'}

## Hosting & SQL Database Snapshot

- \`database/schema.sql\` defines the relational tables (\`apps\`, \`releases\`, \`download_logs\`).
- \`database/seed.sql\` contains the latest APK catalog backup exported from the BuildShelf Admin Studio.
- \`database/catalog.json\` provides a static manifest for GitHub Pages and Android updater clients.
- Upload \`.apk\` files as **GitHub Releases** assets and paste their HTTPS download links inside BuildShelf Admin Studio.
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
  if (!url) return false;
  return FIELD_PATTERNS.httpOrEmpty.test(url) && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/'));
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
    `Category: ${app.category}`,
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
