import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Crown,
  Mail,
  RefreshCw,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import {
  isBootstrapOwnerEmail,
  isSupremeOwnerIdentity,
  type AdminEmailRecord,
  type AdminRecord,
  type DeveloperProfile,
  type RegisteredUserRecord,
} from '../types.ts';
import {
  fetchAdminEmails,
  fetchAdmins,
  fetchAllDeveloperProfiles,
  fetchRegisteredUsers,
} from '../services/storeService.ts';
import { resolveImageUrl } from '../utils/imageUrl.ts';

type UserRoleBadge = 'owner' | 'admin' | 'moderator' | 'developer' | 'member';

interface EnrichedUser extends RegisteredUserRecord {
  role: UserRoleBadge;
}

function getInitials(name: string, email: string): string {
  const source = (name || email || 'U').trim();
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function formatDateLabel(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '—';
  return new Date(ts).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatRelative(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDateLabel(iso);
}

function UserAvatar({ name, email, photoURL }: { name: string; email: string; photoURL: string }) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolved = photoURL && !imgFailed ? resolveImageUrl(photoURL) : '';

  if (resolved) {
    return (
      <img
        src={resolved}
        alt={name || email}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-10 h-10 rounded-full object-cover shrink-0 bg-[var(--md-surface-container-highest)] ring-1 ring-inset ring-[var(--md-outline-variant)]/35"
      />
    );
  }

  return (
    <span className="w-10 h-10 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] text-xs font-bold flex items-center justify-center shrink-0 ring-1 ring-inset ring-[var(--md-outline-variant)]/25">
      {getInitials(name, email)}
    </span>
  );
}

function RoleTag({ role }: { role: UserRoleBadge }) {
  if (role === 'owner') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#D91E18]/12 text-[#D91E18] dark:bg-[#D91E18]/20 dark:text-[#FF8A85]">
        <Crown className="w-3 h-3" />
        Owner
      </span>
    );
  }
  if (role === 'admin') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)]">
        <Shield className="w-3 h-3" />
        Admin
      </span>
    );
  }
  if (role === 'moderator') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/12 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300">
        <Shield className="w-3 h-3" />
        Moderator
      </span>
    );
  }
  if (role === 'developer') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
        <Code2 className="w-3 h-3" />
        Developer
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--md-surface-container-highest)] text-[var(--md-on-surface-variant)]">
      Member
    </span>
  );
}

export function AdminUsersTab({
  onNotify,
  onCountChange,
}: {
  onNotify: (msg: string) => void;
  onCountChange?: (count: number) => void;
}) {
  const [users, setUsers] = useState<RegisteredUserRecord[]>([]);
  const [adminEmails, setAdminEmails] = useState<AdminEmailRecord[]>([]);
  const [adminUids, setAdminUids] = useState<AdminRecord[]>([]);
  const [devProfiles, setDevProfiles] = useState<DeveloperProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRoleBadge>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [userList, emails, uids, devs] = await Promise.all([
        fetchRegisteredUsers(),
        fetchAdminEmails().catch(() => [] as AdminEmailRecord[]),
        fetchAdmins().catch(() => [] as AdminRecord[]),
        fetchAllDeveloperProfiles().catch(() => [] as DeveloperProfile[]),
      ]);
      setUsers(userList);
      setAdminEmails(emails);
      setAdminUids(uids);
      setDevProfiles(devs);
      onCountChange?.(userList.length);
    } catch {
      onNotify('Could not load registered users right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const enrichedUsers = useMemo<EnrichedUser[]>(() => {
    const emailRoles = new Map<string, AdminEmailRecord['role']>();
    for (const r of adminEmails) {
      emailRoles.set(r.email.trim().toLowerCase(), r.role);
    }
    const uidRoles = new Map<string, AdminRecord['role']>();
    for (const r of adminUids) {
      uidRoles.set(r.uid, r.role);
    }
    const approvedDevUids = new Set<string>();
    const approvedDevEmails = new Set<string>();
    for (const d of devProfiles) {
      if (d.status === 'approved') {
        approvedDevUids.add(d.uid);
        if (d.email) approvedDevEmails.add(d.email.trim().toLowerCase());
      }
    }

    return users.map((u) => {
      const cleanEmail = u.email.trim().toLowerCase();
      let role: UserRoleBadge = 'member';
      if (isSupremeOwnerIdentity(u.uid, cleanEmail) || isBootstrapOwnerEmail(cleanEmail)) {
        role = 'owner';
      } else if (uidRoles.get(u.uid) === 'admin' || emailRoles.get(cleanEmail) === 'admin') {
        role = 'admin';
      } else if (
        uidRoles.get(u.uid) === 'moderator' ||
        emailRoles.get(cleanEmail) === 'moderator'
      ) {
        role = 'moderator';
      } else if (
        uidRoles.get(u.uid) === 'developer' ||
        emailRoles.get(cleanEmail) === 'developer' ||
        approvedDevUids.has(u.uid) ||
        approvedDevEmails.has(cleanEmail)
      ) {
        role = 'developer';
      }
      return { ...u, role };
    });
  }, [users, adminEmails, adminUids, devProfiles]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedUsers.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [enrichedUsers, search, roleFilter]);

  const stats = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let staff = 0;
    let devs = 0;
    let recent = 0;
    for (const u of enrichedUsers) {
      if (u.role === 'owner' || u.role === 'admin' || u.role === 'moderator') staff++;
      if (u.role === 'developer') devs++;
      const ts = Date.parse(u.createdAt);
      if (Number.isFinite(ts) && ts >= sevenDaysAgo) recent++;
    }
    return { total: enrichedUsers.length, staff, devs, recent };
  }, [enrichedUsers]);

  const copyEmail = async (email: string, key: string) => {
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      setCopiedKey(key);
      onNotify(`Copied ${email}`);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      onNotify('Could not copy email to clipboard.');
    }
  };

  return (
    <div key="admin-users" className="space-y-6 animate-page-enter">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[var(--md-on-surface)]">
            Registered Users
          </h2>
          <p className="mt-1 text-sm text-[var(--md-on-surface-variant)]">
            Total accounts registered across the store, with each member&apos;s display name and login email.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--md-surface-container-high)] hover:bg-[var(--md-surface-container-highest)] text-xs sm:text-sm font-semibold text-[var(--md-on-surface)] transition-colors disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Total users</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--md-on-surface)]">
            {loading ? '—' : stats.total.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">New (7 days)</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--md-on-surface)]">
            {loading ? '—' : stats.recent.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Developers</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--md-on-surface)]">
            {loading ? '—' : stats.devs.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/30 p-4">
          <p className="text-xs font-medium text-[var(--md-on-surface-variant)]">Staff &amp; admins</p>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums text-[var(--md-on-surface)]">
            {loading ? '—' : stats.staff.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[var(--md-on-surface-variant)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, login email, or UID…"
            className="w-full h-10 ps-10 pe-4 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/35 text-sm text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/70 focus:outline-none focus:border-[var(--md-primary)]"
          />
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRoleBadge)}
          aria-label="Filter users by role"
          className="h-10 px-4 rounded-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)]/35 text-sm font-medium text-[var(--md-on-surface)] focus:outline-none focus:border-[var(--md-primary)]"
        >
          <option value="all">All roles ({enrichedUsers.length})</option>
          <option value="owner">Owners</option>
          <option value="admin">Admins</option>
          <option value="moderator">Moderators</option>
          <option value="developer">Developers</option>
          <option value="member">Members</option>
        </select>
      </div>

      {/* Users Table */}
      <div className="rounded-3xl border border-[var(--md-outline-variant)]/35 bg-[var(--md-surface-container-low)] overflow-hidden">
        {loading ? (
          <div className="divide-y divide-[var(--md-outline-variant)]/20">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="px-5 py-4 flex items-center gap-3.5 animate-pulse">
                <span className="w-10 h-10 rounded-full bg-[var(--md-surface-container-highest)] shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-36 rounded bg-[var(--md-surface-container-highest)]" />
                  <div className="h-3 w-52 rounded bg-[var(--md-surface-container-highest)]/70" />
                </div>
                <div className="h-5 w-16 rounded-full bg-[var(--md-surface-container-highest)]" />
              </div>
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[var(--md-surface-container-high)] text-[var(--md-on-surface-variant)] flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <p className="font-display text-base font-bold text-[var(--md-on-surface)]">
              {users.length === 0 ? 'No registered users found yet' : 'No matching users'}
            </p>
            <p className="text-xs text-[var(--md-on-surface-variant)] max-w-md mx-auto">
              {users.length === 0
                ? 'Members appear here automatically as soon as they sign in with Google or email.'
                : 'Try adjusting your search query or role filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--md-outline-variant)]/25 bg-[var(--md-surface-container)] text-[11px] font-semibold uppercase tracking-wide text-[var(--md-on-surface-variant)]">
                  <th className="py-3 ps-5 pe-3 text-start">User</th>
                  <th className="py-3 px-3 text-start">Login email</th>
                  <th className="py-3 px-3 text-start">Role</th>
                  <th className="py-3 ps-3 pe-5 text-end">Last active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--md-outline-variant)]/20">
                {filteredUsers.map((u) => {
                  const key = `${u.uid}:${u.email}`;
                  const isCopied = copiedKey === key;
                  return (
                    <tr
                      key={key}
                      className="hover:bg-[var(--md-surface-container)]/70 transition-colors"
                    >
                      <td className="py-3.5 ps-5 pe-3">
                        <div className="flex items-center gap-3 min-w-[160px]">
                          <UserAvatar name={u.displayName} email={u.email} photoURL={u.photoURL} />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--md-on-surface)] truncate">
                              {u.displayName || 'Store Member'}
                            </p>
                            <p className="text-[11px] font-mono text-[var(--md-on-surface-variant)]/80 truncate max-w-[180px]">
                              {u.uid}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5 min-w-[180px]">
                          <Mail className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] shrink-0" />
                          <span className="text-xs sm:text-sm text-[var(--md-on-surface)] truncate max-w-[260px]">
                            {u.email || '—'}
                          </span>
                          {u.email && (
                            <button
                              type="button"
                              onClick={() => void copyEmail(u.email, key)}
                              aria-label={`Copy ${u.email}`}
                              title="Copy email"
                              className="p-1 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)] hover:bg-[var(--md-surface-container-highest)] transition-colors shrink-0"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <RoleTag role={u.role} />
                      </td>

                      <td className="py-3.5 ps-3 pe-5 text-end whitespace-nowrap">
                        <p className="text-xs font-medium text-[var(--md-on-surface)] tabular-nums">
                          {formatRelative(u.updatedAt)}
                        </p>
                        <p className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
                          Joined {formatDateLabel(u.createdAt)}
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
