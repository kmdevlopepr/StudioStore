import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2, FileJson, FileText } from 'lucide-react';
import type { Release, StoreApp } from '../types.ts';
import { fetchAppReleases } from '../services/storeService.ts';
import { SHOWCASE_RELEASES } from '../data/showcaseCatalog.ts';
import {
  generateCatalogJson,
  generateGithubReadme,
  generateSchemaSql,
  generateSeedSql,
  triggerTextDownload,
} from '../utils/sqlExport.ts';

type ExportTab = 'seed' | 'schema' | 'json' | 'readme';

interface GitHubSqlExportPanelProps {
  apps: StoreApp[];
  onNotify: (message: string) => void;
}

export function GitHubSqlExportPanel({ apps, onNotify }: GitHubSqlExportPanelProps) {
  const [activeTab, setActiveTab] = useState<ExportTab>('seed');
  const [releasesByApp, setReleasesByApp] = useState<Record<string, Release[]>>({});
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadAllReleases() {
      setLoading(true);
      const map: Record<string, Release[]> = {};
      await Promise.all(
        apps.slice(0, 30).map(async (app) => {
          if (app.isSamplePreview) {
            map[app.id] = SHOWCASE_RELEASES[app.id] || [];
            return;
          }
          try {
            map[app.id] = await fetchAppReleases(app.id);
          } catch {
            map[app.id] = [];
          }
        })
      );
      if (active) {
        setReleasesByApp(map);
        setLoading(false);
      }
    }
    loadAllReleases();
    return () => {
      active = false;
    };
  }, [apps]);

  const exportsMap = useMemo(() => {
    return {
      schema: {
        filename: 'schema.sql',
        mime: 'application/sql',
        label: 'SQL Schema',
        content: generateSchemaSql(),
      },
      seed: {
        filename: 'seed.sql',
        mime: 'application/sql',
        label: 'SQL Data Dump',
        content: generateSeedSql(apps, releasesByApp),
      },
      json: {
        filename: 'catalog.json',
        mime: 'application/json',
        label: 'Catalog JSON',
        content: generateCatalogJson(apps, releasesByApp),
      },
      readme: {
        filename: 'README.md',
        mime: 'text/markdown',
        label: 'GitHub README',
        content: generateGithubReadme(apps),
      },
    };
  }, [apps, releasesByApp]);

  const current = exportsMap[activeTab];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(current.content);
      setCopied(true);
      onNotify(`${current.filename} copied to clipboard.`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Unable to copy in this browser.');
    }
  };

  const handleDownload = () => {
    triggerTextDownload(current.filename, current.content, current.mime);
    onNotify(`Downloaded ${current.filename}.`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          SQL Backup &amp; GitHub Export
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
          GitHub hosts static files, code, and release binaries rather than a live SQL server. Export your relational SQL snapshot and release manifest here to commit directly inside your repository alongside your app installers on GitHub Releases.
        </p>
      </div>

      {/* Quick 3-step Hosting Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-y border-slate-200 dark:border-slate-800 py-5">
        <div>
          <p className="text-xs font-mono font-medium text-slate-500 dark:text-slate-400">
            01. Store binaries
          </p>
          <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            Upload .zip, .exe, .dmg, or .apk files to GitHub Releases.
          </p>
        </div>
        <div>
          <p className="text-xs font-mono font-medium text-slate-500 dark:text-slate-400">
            02. Link inside Admin
          </p>
          <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            Paste the Release asset URL and checksum into Upload App.
          </p>
        </div>
        <div>
          <p className="text-xs font-mono font-medium text-slate-500 dark:text-slate-400">
            03. Commit SQL snapshot
          </p>
          <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
            Download schema.sql and seed.sql into your repo&apos;s /database folder.
          </p>
        </div>
      </div>

      {/* Segmented File Tabs + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {(
            [
              { id: 'seed', label: 'seed.sql', icon: FileCode2 },
              { id: 'schema', label: 'schema.sql', icon: FileCode2 },
              { id: 'json', label: 'catalog.json', icon: FileJson },
              { id: 'readme', label: 'README.md', icon: FileText },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#111827] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="px-4 py-2 text-xs font-semibold rounded-full bg-[#D91E18] hover:bg-[#B31410] text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download {current.filename}
          </button>
        </div>
      </div>

      {/* Output Viewer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-hidden">
        <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400 font-mono">
          <span>database/{current.filename}</span>
          <span className="tabular-nums">
            {loading ? 'Syncing releases...' : `${current.content.split('\n').length} lines`}
          </span>
        </div>
        <pre className="p-4 text-xs font-mono leading-relaxed overflow-x-auto max-h-[420px] overflow-y-auto">
          <code>{current.content}</code>
        </pre>
      </div>
    </div>
  );
}
