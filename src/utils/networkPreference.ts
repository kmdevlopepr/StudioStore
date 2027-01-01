import type { PendingWifiDownload, StoreApp } from '../types.ts';
import { getNativeNetworkType } from './nativeInstalledApps.ts';

export type DeviceNetworkKind = 'wifi' | 'cellular' | 'offline';

const PENDING_WIFI_QUEUE_KEY = 'studiostore-pending-wifi-v1';

interface NavigatorConnectionLike {
  type?: string;
  effectiveType?: string;
}

/**
 * Detect whether the device is currently on Wi-Fi, mobile cellular data, or offline.
 * Prefers the Android native ConnectivityManager bridge when available, falling back
 * to the browser Network Information API (and treating desktop browsers as Wi-Fi).
 */
export function getDeviceNetworkType(): DeviceNetworkKind {
  const nativeType = getNativeNetworkType();
  if (nativeType === 'wifi') return 'wifi';
  if (nativeType === 'cellular') return 'cellular';
  if (nativeType === 'none') return 'offline';

  if (typeof navigator !== 'undefined') {
    if (navigator.onLine === false) return 'offline';
    const navWithConn = navigator as Navigator & {
      connection?: NavigatorConnectionLike;
      mozConnection?: NavigatorConnectionLike;
      webkitConnection?: NavigatorConnectionLike;
    };
    const conn =
      navWithConn.connection || navWithConn.mozConnection || navWithConn.webkitConnection;
    const rawType = String(conn?.type || '').trim().toLowerCase();
    if (rawType === 'wifi' || rawType === 'ethernet') return 'wifi';
    if (rawType === 'cellular' || rawType === 'wimax') return 'cellular';
    if (rawType === 'none') return 'offline';
  }

  return 'wifi';
}

export function loadPendingWifiQueue(): PendingWifiDownload[] {
  try {
    const raw = localStorage.getItem(PENDING_WIFI_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PendingWifiDownload =>
          Boolean(item) &&
          typeof item.appId === 'string' &&
          item.appId.trim().length > 0 &&
          typeof item.appTitle === 'string'
      )
      .map((item) => ({
        appId: item.appId.trim(),
        appTitle: item.appTitle.trim() || item.appId.trim(),
        addedAt: typeof item.addedAt === 'number' ? item.addedAt : Date.now(),
      }));
  } catch {
    return [];
  }
}

export function savePendingWifiQueue(queue: PendingWifiDownload[]): void {
  try {
    localStorage.setItem(PENDING_WIFI_QUEUE_KEY, JSON.stringify(queue.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

export function addPendingWifiDownload(app: Pick<StoreApp, 'id' | 'title'>): PendingWifiDownload[] {
  const current = loadPendingWifiQueue().filter((item) => item.appId !== app.id);
  const next: PendingWifiDownload[] = [
    {
      appId: app.id,
      appTitle: app.title || app.id,
      addedAt: Date.now(),
    },
    ...current,
  ];
  savePendingWifiQueue(next);
  return next;
}

export function removePendingWifiDownload(appId: string): PendingWifiDownload[] {
  const next = loadPendingWifiQueue().filter((item) => item.appId !== appId);
  savePendingWifiQueue(next);
  return next;
}
