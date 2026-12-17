import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { WardMedicationCheck } from '../../api/medicationSafety';
import Text from '../Typography/Text';
import DrugFindings from './DrugFindings';

// compact: 약을 추가하는 화면처럼 점검이 주 목적이 아닌 곳에서는 결론만 보여 주고 상세는 접어 둔다.
type Props = { result: WardMedicationCheck; onRetry: () => void; compact?: boolean };

const interactionPreviewCount = 3;

const severityLabels: Record<string, string> = { CONTRAINDICATED: '금기', CAUTION: '주의' };

export default function MedicationPrecheckResult({ result, onRetry, compact = false }: Props) {
  const [detailsOpen, setDetailsOpen] = useState(!compact);
  const [allInteractions, setAllInteractions] = useState(false);
  const interactions = result.status === 'precheck' ? result.report.interactions : [];
  const shownInteractions = allInteractions ? interactions : interactions.slice(0, interactionPreviewCount);
  const hiddenInteractions = interactions.length - shownInteractions.length;
  const findingCount = result.findings?.length ?? 0;
  const detailCount = interactions.length + findingCount;
  const contraindicated = result.findings?.filter(item => item.severity === '금기').length ?? 0;
  const patient = result.status === 'precheck' ? result.report.patient : result.patient;
  const age = patient?.age == null ? '나이 미확인' : `만 ${patient.age}세`;
  const pregnancy = patient?.pregnant == null ? '임신 여부 미확인' : patient.pregnant ? '임신 중' : '임신 여부 해당 없음';

  return (
    <View style={styles.content}>
      <Text style={styles.detail}>{age} · {pregnancy}</Text>
      {result.status === 'dur-only' ? (
        <Text style={styles.notice}>신체정보 기준 DUR 조회 결과예요. 복용 중인 약과의 병용금기·성분 중복은 검사하지 못했어요.</Text>
      ) : (
        <>
          <Text accessibilityLiveRegion="polite" style={[
            styles.notice,
            result.report.level === 'DANGER' && styles.danger,
            result.report.level === 'CAUTION' && styles.caution,
          ]}>{result.report.headline}</Text>
          {detailsOpen && shownInteractions.map((interaction, index) => (
            <View key={`${interaction.kind}-${index}`} style={styles.interaction}>
              <Text style={styles.label}>{[severityLabels[interaction.severity], interaction.kind].filter(Boolean).join(' · ')}</Text>
              {interaction.item_names.length > 0 && <Text style={styles.detail}>{interaction.item_names.join(' · ')}</Text>}
              {interaction.detail && <Text style={styles.detail}>{interaction.detail}</Text>}
            </View>
          ))}
          {detailsOpen && interactions.length > interactionPreviewCount && (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: allInteractions }} style={styles.toggle}
              onPress={() => setAllInteractions(value => !value)}>
              <Text style={styles.toggleLabel}>{allInteractions ? '함께 먹는 약 주의 접기' : `함께 먹는 약 주의 ${hiddenInteractions}건 더보기`}</Text>
            </Pressable>
          )}
          {result.report.warnings.map((warning, index) => <Text key={`${warning}-${index}`} style={styles.detail}>{warning}</Text>)}
        </>
      )}
      {/* 접어 둔 상태에서도 금기가 있다는 사실은 가리지 않는다 */}
      {!detailsOpen && contraindicated > 0 && (
        <Text style={[styles.notice, styles.danger]}>이 약에는 금기 항목이 {contraindicated}건 있어요. 추가하기 전에 점검 내용을 확인해 주세요.</Text>
      )}
      {compact && (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: detailsOpen }} style={styles.toggle}
          onPress={() => setDetailsOpen(value => !value)}>
          <Text style={styles.toggleLabel}>
            {detailsOpen ? '점검 내용 접기' : detailCount > 0 ? `점검 내용 자세히 보기 (${detailCount}건)` : '점검 내용 자세히 보기'}
          </Text>
        </Pressable>
      )}
      {detailsOpen && <DrugFindings findings={result.findings} />}
      {detailsOpen && result.status === 'precheck' && result.report.disclaimer && <Text style={styles.detail}>{result.report.disclaimer}</Text>}
      {(result.status === 'dur-only' || result.report.level === 'UNKNOWN') && (
        <Pressable accessibilityRole="button" style={styles.retry} onPress={onRetry}>
          <Text style={styles.retryLabel}>전체 점검 다시 시도</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 10 },
  detail: { color: '#475467', fontSize: 14, lineHeight: 21 },
  notice: { color: '#344054', backgroundColor: '#F2F4F7', borderRadius: 10, padding: 12, fontSize: 14, lineHeight: 21 },
  danger: { color: '#B42318', backgroundColor: '#FFF1F0' },
  caution: { color: '#854A0E', backgroundColor: '#FFF5DB' },
  label: { color: '#171C26', fontWeight: '600', fontSize: 15 },
  interaction: { borderWidth: 1, borderRadius: 12, borderColor: '#D6DAE0', padding: 12, gap: 4 },
  retryLabel: { color: '#171C26', fontWeight: '400', fontSize: 15 },
  retry: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  toggle: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#F2F4F7' },
  toggleLabel: { color: '#344054', fontSize: 15, fontWeight: '600' },
});
