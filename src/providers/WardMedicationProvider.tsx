import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { getFamilyMedications } from '../api/family';
import { checkFamilyMedication, getWardMedicationChecks } from '../api/medications';
import type { Medicine } from '../components/Search/types';
import { useMedicationMutation } from '../hooks/useMedicationMutation';
import { useProtectedQuery } from '../hooks/useProtectedQuery';
import { useStoredAccountData } from '../hooks/useStoredAccountData';
import { emptyCheckedDoses, readCheckedDoses } from '../utils/medicationStorage';
import { useWardCalendar } from '../hooks/useWardCalendar';
import { getMedicationServerClock } from '../utils/familyMedication';
import { getLocalDateKey, getTodayDoses, type MedicationSchedule } from '../utils/medicationSchedule';
import { MedicationContext } from './MedicationContext';

const unchanged = () => {};
const everyDay = [0, 1, 2, 3, 4, 5, 6];

export default function WardMedicationProvider({ wardId, children }: { wardId: string; children: ReactNode }) {
  const [clock, setClock] = useState(getMedicationServerClock);
  const { data: checked, update: updateChecked } = useStoredAccountData(`onyak.ward-checked.${wardId}`, emptyCheckedDoses, readCheckedDoses);
  const query = useCallback((token: string, signal: AbortSignal) => getFamilyMedications(wardId, token, signal), [wardId]);
  const { state, retry, refresh } = useProtectedQuery(query, true, 'dependent');
  const calendar = useWardCalendar(wardId, clock.date, 'dependent', clock.date.getTime());
  // 보호자가 대신 체크했거나 앱을 다시 설치해도 '복용 완료'가 유지되도록 서버 기록도 함께 본다.
  const todayKey = getLocalDateKey(clock.date);
  const checksQuery = useCallback(
    (token: string, signal: AbortSignal) => getWardMedicationChecks(wardId, todayKey, token, signal),
    [wardId, todayKey],
  );
  const { state: serverChecks, refresh: refreshChecks } = useProtectedQuery(checksQuery, true, 'dependent');
  const mutation = useMedicationMutation();

  useEffect(() => {
    const timer = setInterval(() => setClock(getMedicationServerClock()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // 보호자가 다른 기기에서 약을 추가·중단·삭제해도 피보호자 화면에 반영되도록,
  // 앱으로 돌아올 때와 켜져 있는 동안 1분마다 복용 목록을 다시 받아온다.
  useEffect(() => {
    const reload = () => {
      refresh();
      refreshChecks();
    };
    const timer = setInterval(reload, 60_000);
    const app = AppState.addEventListener('change', next => {
      if (next === 'active') reload();
    });
    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, [refresh, refreshChecks]);

  const records = state.status === 'ready' ? state.data : [];
  const active = records.filter(item => item.active);
  const medicines: Medicine[] = active.map(item => ({
    id: String(item.medication_id),
    name: item.drug_name,
    kind: '',
    ingredient: '',
    category: '의약품',
  }));
  const medicineIds = medicines.map(item => item.id);
  const schedules: MedicationSchedule[] = active.flatMap(item => item.schedule_times.map(time => ({
    id: `${item.medication_id}:${time}`,
    medicineId: String(item.medication_id),
    daysOfWeek: everyDay,
    time,
    startDate: item.start_date,
    endDate: item.end_date ?? undefined,
  })));

  const dateKey = todayKey;
  const serverChecked = new Set(serverChecks.status === 'ready' ? serverChecks.data ?? [] : []);
  const todayRecord = calendar.state.status === 'ready' ? calendar.state.data.find(day => day.date === dateKey) : undefined;
  const todayDoses = getTodayDoses(medicineIds, schedules, clock.date).map(dose => ({
    ...dose,
    completed: checked.includes(dose.doseId) || serverChecked.has(`${dose.medicineId}:${dose.time}`),
  }));

  async function toggleDose(doseId: string) {
    const dose = todayDoses.find(item => item.doseId === doseId);
    if (!dose || dose.completed || dateKey !== getLocalDateKey(getMedicationServerClock().date)) return;
    const saved = await mutation.run((token, signal) => checkFamilyMedication(Number(dose.medicineId), dose.time, token, signal));
    if (!saved) return;
    updateChecked(current => [...new Set([...current.filter(id => id.startsWith(dateKey + ':')), doseId])]);
    calendar.retry();
  }

  return (
    <MedicationContext.Provider value={{
      medicines,
      medicineIds,
      schedules,
      todayDoses,
      toggleDose: id => void toggleDose(id),
      toggleMedicine: unchanged,
      rememberMedicine: unchanged,
      saveMedicationSchedule: unchanged,
      ward: {
        id: wardId,
        records,
        loading: state.status === 'loading',
        loadError: state.status === 'error' ? state.message : undefined,
        retry: () => {
          retry();
          calendar.retry();
        },
        checkBusy: mutation.busy,
        checkError: mutation.error,
        todayRecord,
        todayRecordLoading: calendar.state.status === 'loading',
        todayRecordError: calendar.state.status === 'error' ? calendar.state.message : undefined,
        retryTodayRecord: calendar.retry,
      },
    }}>
      {children}
    </MedicationContext.Provider>
  );
}
