import { useEffect, useSyncExternalStore } from 'react';
import { readStoredAccountData, writeStoredAccountData } from './accountDataStorage';

// 서버에는 알림을 '읽음'으로 바꾸는 API 가 없어서 is_read 가 계속 false 였고,
// 홈의 빨간 점이 알림 내역을 열어도 사라지지 않았다.
// 알림 내역에서 본 가장 최근 알림 id 를 기기에 기억해 두고, 그보다 새 알림이 있을 때만 점을 띄운다.
const seen = new Map<string, number>();
const loading = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function notificationSeenKey(accountId: number | null, dependentId: string | null) {
  if (dependentId) return `onyak.notifications-seen.ward-${dependentId}`;
  return accountId === null ? null : `onyak.notifications-seen.user-${accountId}`;
}

export function markNotificationsSeen(key: string | null, latestId: number) {
  if (!key || !Number.isFinite(latestId) || (seen.get(key) ?? 0) >= latestId) return;
  seen.set(key, latestId);
  void writeStoredAccountData(key, latestId);
  emit();
}

/** 마지막으로 본 알림 id. 기기에서 읽는 중이면 undefined. */
export function useSeenNotificationId(key: string | null) {
  useEffect(() => {
    if (!key || seen.has(key) || loading.has(key)) return;
    loading.add(key);
    void readStoredAccountData(key)
      .then(value => (typeof value === 'number' ? value : 0))
      .catch(() => 0)
      .then(stored => {
        loading.delete(key);
        seen.set(key, Math.max(stored, seen.get(key) ?? 0));
        emit();
      });
  }, [key]);

  return useSyncExternalStore(subscribe, () => (key ? seen.get(key) : undefined), () => undefined);
}
