import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../providers/AuthProvider';

type QueryState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string; httpStatus?: number };

export function useProtectedQuery<T>(
  query: (accessToken: string, signal: AbortSignal) => Promise<T>,
  enabled = true,
  role: 'guardian' | 'dependent' = 'guardian',
  revision?: number,
) {
  const { isAuthenticated, dependentId, withSession } = useAuth();
  const canQuery = enabled && (role === 'guardian' ? isAuthenticated : dependentId !== null);
  const [snapshot, setSnapshot] = useState<{ query: typeof query; attempt: number; revision?: number; result: QueryState<T> } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // 화면에 데이터를 그대로 둔 채 다시 받아오는 횟수. attempt 와 달리 로딩 상태로 바꾸지 않는다.
  const [refreshCount, setRefreshCount] = useState(0);
  const silent = useRef(false);

  useEffect(() => {
    if (!canQuery) return;
    const controller = new AbortController();
    const background = silent.current;
    silent.current = false;
    void withSession(token => query(token, controller.signal), controller.signal).then(data => {
      if (!controller.signal.aborted) setSnapshot({ query, attempt, revision, result: { status: 'ready', data } });
    }).catch(error => {
      // 백그라운드 새로고침이 실패하면 보이던 목록을 에러 화면으로 바꾸지 않고 그대로 둔다.
      if (background) return;
      if (!controller.signal.aborted) {
        setSnapshot({ query, attempt, revision, result: {
          status: 'error',
          httpStatus: error instanceof ApiError ? error.status : undefined,
          message: error instanceof Error ? error.message : '정보를 불러오지 못했어요.',
        } });
      }
    });

    return () => controller.abort();
  }, [attempt, canQuery, query, refreshCount, revision, withSession]);

  function retry() {
    setAttempt(current => current + 1);
  }

  /** 보이는 데이터를 유지한 채 서버에서 다시 받아온다 (화면 복귀·앱 복귀·주기 갱신용). */
  const refresh = useCallback(() => {
    silent.current = true;
    setRefreshCount(current => current + 1);
  }, []);

  const state: QueryState<T> = canQuery && snapshot?.query === query && snapshot.attempt === attempt && snapshot.revision === revision
    ? snapshot.result
    : { status: 'loading' };
  return { state, retry, refresh };
}
