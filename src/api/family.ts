import { ApiError, requestApi } from './client';

export type FamilySummary = { ward_id: number; name: string };

export type FamilyProfile = FamilySummary & {
  birth_date?: string;
  weight?: number;
  height?: number;
  gender?: 'M' | 'F';
  is_pregnant?: boolean;
};

export function getFamilyList(accessToken: string, signal: AbortSignal) {
  return requestApi<FamilySummary[]>('/wards', { accessToken, signal, privateRequest: true });
}

export async function getFamilyProfile(id: string, accessToken: string, signal: AbortSignal) {
  const profile = await requestApi<FamilyProfile>(`/wards/${encodeURIComponent(id)}`, { accessToken, signal, privateRequest: true });
  if (!profile || String(profile.ward_id) !== id || typeof profile.name !== 'string') {
    throw new Error('가족 정보를 읽지 못했어요.');
  }
  return profile;
}

export type FamilyMedication = {
  medication_id: number;
  drug_name: string;
  drug_id: string;
  ingredients?: string[];
  dosage: string;
  push_enabled: boolean;
  start_date: string;
  end_date: string | null;
  active: boolean;
  schedule_times: string[];
};

export async function getFamilyMedications(id: string, accessToken: string, signal: AbortSignal) {
  const items = await requestApi<FamilyMedication[]>(
    `/wards/${encodeURIComponent(id)}/medications?status=all`,
    { accessToken, signal, privateRequest: true },
  );
  if (!Array.isArray(items) || items.some(item => !item || !Array.isArray(item.schedule_times))) {
    throw new Error('가족 복용 목록을 읽지 못했어요.');
  }
  return items;
}

export type FamilyMedicationInput = {
  item_seq: string;
  dosage: string;
  start_date: string;
  schedule_times: string[];
};

export function addFamilyMedication(wardId: number, input: FamilyMedicationInput, accessToken: string, signal: AbortSignal) {
  return requestApi<FamilyMedication>(`/wards/${wardId}/medications`, {
    body: input, accessToken, signal, privateRequest: true,
  });
}

export type WardProfileChanges = Partial<Pick<FamilyProfile, 'name' | 'height' | 'weight' | 'gender' | 'is_pregnant'>>;

export async function patchFamilyProfile(id: string, body: WardProfileChanges, accessToken: string, signal: AbortSignal) {
  const result = await requestApi<FamilyProfile>(`/wards/${encodeURIComponent(id)}`, {
    method: 'PATCH', body, accessToken, signal, privateRequest: true,
  });
  if (String(result?.ward_id) !== id || typeof result.name !== 'string') {
    throw new Error('저장된 가족 정보를 확인하지 못했어요.');
  }
  return result;
}

/** 가족(피보호자) 계정 삭제. 약장·복용 기록·알림까지 서버에서 함께 지워진다. */
export async function deleteFamily(id: string, accessToken: string, signal: AbortSignal) {
  try {
    await requestApi<void>(`/wards/${encodeURIComponent(id)}`, { method: 'DELETE', accessToken, signal, privateRequest: true });
  } catch (error) {
    // 삭제 API 가 없는 예전 서버는 405 를 준다
    if (error instanceof ApiError && error.status === 405) {
      throw new Error('서버가 아직 가족 삭제를 지원하지 않아요. 서버 업데이트 후 다시 시도해 주세요.');
    }
    throw error;
  }
}
