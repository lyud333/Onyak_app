import { ApiError, requestApi } from './client';
import type { FamilyMedication } from './family';

export type MedicationOptions = { schedule_times: string[]; push_enabled: boolean };
export type MedicationCalendarDay = { date: string; scheduled: number; completed: number; rate: number | null };
type MedicationCalendar = { ward_id: number; month: string; days: MedicationCalendarDay[] };

export function getFamilyMedication(id: number, accessToken: string, signal: AbortSignal) {
  return requestApi<FamilyMedication>(`/medications/${id}`, { accessToken, signal, privateRequest: true });
}

export function updateFamilyMedication(id: number, input: { active?: boolean; dosage?: string }, accessToken: string, signal: AbortSignal) {
  return requestApi<FamilyMedication>(`/medications/${id}`, { method: 'PATCH', body: input, accessToken, signal, privateRequest: true });
}

export function getFamilyMedicationSchedule(id: number, accessToken: string, signal: AbortSignal) {
  return requestApi<MedicationOptions>(`/medications/${id}/schedule`, { accessToken, signal, privateRequest: true });
}

export function deleteFamilyMedication(id: number, accessToken: string, signal: AbortSignal) {
  return requestApi<void>(`/medications/${id}`, { method: 'DELETE', accessToken, signal, privateRequest: true });
}

export function updateFamilyMedicationSchedule(id: number, input: MedicationOptions, accessToken: string, signal: AbortSignal) {
  return requestApi<MedicationOptions>(`/medications/${id}/schedule`, { method: 'PATCH', body: input, accessToken, signal, privateRequest: true });
}

export async function checkFamilyMedication(id: number, time: string, accessToken: string, signal: AbortSignal) {
  try {
    await requestApi<unknown>(`/medications/${id}/check`, { body: { schedule_time: time }, accessToken, signal, privateRequest: true });
  } catch (error) {
    if (!(error instanceof ApiError) || (error.status !== 409 || error.code !== 'CHECK_ALREADY_DONE')) throw error;
  }
}

/**
 * 그날 서버에 기록된 복용 완료 목록을 `약ID:시각` 형태로 돌려준다.
 * 서버가 아직 이 API 를 모르면(404·405·5xx) null — 그때는 기기에 저장해 둔 기록만 쓴다.
 */
export async function getWardMedicationChecks(wardId: string, date: string, accessToken: string, signal: AbortSignal) {
  try {
    const rows = await requestApi<unknown>(
      `/wards/${encodeURIComponent(wardId)}/medication-checks?date=${encodeURIComponent(date)}`,
      { accessToken, signal, privateRequest: true },
    );
    if (!Array.isArray(rows)) return null;
    return rows.flatMap(row => {
      const record = row as { medication_id?: unknown; schedule_time?: unknown } | null;
      return typeof record?.medication_id === 'number' && typeof record.schedule_time === 'string'
        ? [`${record.medication_id}:${record.schedule_time}`]
        : [];
    });
  } catch (error) {
    if (error instanceof ApiError && ([404, 405].includes(error.status) || error.status >= 500)) return null;
    throw error;
  }
}

export async function getMedicationCalendar(wardId: string, month: string, accessToken: string, signal: AbortSignal) {
  const calendar = await requestApi<MedicationCalendar>(`/wards/${encodeURIComponent(wardId)}/calendar?month=${encodeURIComponent(month)}`, { accessToken, signal, privateRequest: true });
  if (String(calendar?.ward_id) !== wardId || calendar.month !== month || !Array.isArray(calendar.days)) {
    throw new Error('복약 달력 데이터를 읽지 못했어요.');
  }
  return calendar.days;
}
