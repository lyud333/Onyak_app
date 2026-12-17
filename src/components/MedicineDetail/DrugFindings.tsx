import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { DrugFinding } from '../../api/drugs';
import Text from '../Typography/Text';

// 금기·주의가 수십 건인 약은 목록이 화면을 다 차지해서 아래 버튼까지 내려가기 어려웠다.
// 금기를 앞에 두고 처음 몇 건만 보여 준 뒤 나머지는 '더보기'로 펼친다.
const previewCount = 3;

export default function DrugFindings({ findings }: { findings?: DrugFinding[] }) {
  const [expanded, setExpanded] = useState(false);
  const ordered = findings && [...findings].sort((a, b) => Number(b.severity === '금기') - Number(a.severity === '금기'));
  const hiddenCount = ordered ? Math.max(0, ordered.length - previewCount) : 0;
  const visible = expanded ? ordered : ordered?.slice(0, previewCount);
  const contraindicated = ordered?.filter(item => item.severity === '금기').length ?? 0;

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>서버 금기·주의 정보</Text>
      {!ordered?.length && <Text style={styles.body}>{ordered ? '서버가 반환한 금기·주의 항목이 없어요.' : '금기·주의 결과를 확인할 수 없어요.'}</Text>}
      {ordered && ordered.length > previewCount && (
        <Text style={styles.body}>
          총 {ordered.length}건{contraindicated > 0 ? ` · 금기 ${contraindicated}건` : ''}
        </Text>
      )}
      {visible?.map(({ label, severity, details }, index) => (
        <View key={`${label}-${index}`} style={styles.finding}>
          <Text style={styles.title}>{severity ? `${severity} · ${label}` : label}</Text>
          {details.length > 0 && <Text style={styles.body}>{details.join('\n')}</Text>}
        </View>
      ))}
      {hiddenCount > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={styles.more}
          onPress={() => setExpanded(value => !value)}
        >
          <Text style={styles.moreLabel}>{expanded ? '접기' : `${hiddenCount}건 더보기`}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 10, borderRadius: 14, borderWidth: 1, borderColor: '#D6DAE0', padding: 14 },
  title: { color: '#171C26', fontWeight: '600', fontSize: 15 },
  body: { color: '#475467', fontSize: 14, lineHeight: 21 },
  finding: { gap: 4 },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#F2F4F7' },
  moreLabel: { color: '#344054', fontSize: 15, fontWeight: '600' },
});
