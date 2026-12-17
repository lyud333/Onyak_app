import { Redirect, useLocalSearchParams, router } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { deleteFamily, getFamilyProfile, patchFamilyProfile } from '../../api/family';
import QueryError from '../../components/Feedback/QueryError';
import ListSkeleton from '../../components/Skeleton/ListSkeleton';
import Text from '../../components/Typography/Text';
import { useAccountMutation } from '../../hooks/useAccountMutation';
import { useProtectedQuery } from '../../hooks/useProtectedQuery';
import { useAuth } from '../../providers/AuthProvider';
import { toFamilyPersonalInfo } from '../../utils/familyProfile';
import PersonalInfoFields from '../../components/PersonalInfo/PersonalInfoFields';
import { useResponsiveStyles } from '../../hooks/useResponsiveStyles';
import { useFamilies } from '../../providers/FamilyProvider';
import { validateFamilyInfo, validatePersonalInfo, type PersonalInfo } from '../../utils/personalInfo';

export default function FamilyEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isAuthenticated, dependentId } = useAuth();
  const { families, updateFamily } = useFamilies();
  if (!isAuthenticated) return <Redirect href={dependentId ? '/dependent' : '/login'} />;
  if (id && /^\d+$/.test(id)) return <ServerFamilyEdit key={id} id={id} />;

  const family = families.find(item => item.id === id);
  if (!family) {
    return <FamilyEditLayout><View style={baseStyles.notFound}><Text style={baseStyles.description}>가족 정보를 찾을 수 없습니다.</Text></View></FamilyEditLayout>;
  }

  return <FamilyEditForm key={family.id} profile={family.details} onSave={draft => {
    updateFamily(family.id, draft);
    router.replace('/(tabs)/family');
  }} />;
}

function ServerFamilyEdit({ id }: { id: string }) {
  const query = useCallback((token: string, signal: AbortSignal) => getFamilyProfile(id, token, signal), [id]);
  const { state, retry } = useProtectedQuery(query);
  const { busy, error, run, clearError } = useAccountMutation('가족 정보를 저장하지 못했어요.');
  if (state.status !== 'ready') {
    return (
      <FamilyEditLayout>
        {state.status === 'error' ? <QueryError message={state.message} onRetry={retry} /> : <ListSkeleton label="가족 정보 불러오는 중" />}
      </FamilyEditLayout>
    );
  }
  const profile = toFamilyPersonalInfo(state.data);

  async function save(draft: PersonalInfo) {
    const name = draft.name.trim();
    const gender = draft.gender === '남성' ? 'M' : draft.gender === '여성' ? 'F' : undefined;
    const pregnant = gender === 'M' ? false : draft.pregnancyStatusProvided ? draft.pregnant : undefined;
    const result = await run((token, signal) => patchFamilyProfile(id, {
      name: name !== profile.name ? name : undefined,
      height: draft.height && draft.height !== profile.height ? Number(draft.height) : undefined,
      weight: draft.weight && draft.weight !== profile.weight ? Number(draft.weight) : undefined,
      gender: draft.gender !== profile.gender ? gender : undefined,
      is_pregnant: pregnant !== undefined && (!profile.pregnancyStatusProvided || pregnant !== profile.pregnant) ? pregnant : undefined,
    }, token, signal));
    if (result.ok) {
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/family/[id]', params: { id } });
    }
  }

  async function remove() {
    const result = await run((token, signal) => deleteFamily(id, token, signal));
    // 삭제한 가족의 상세 화면으로 돌아가지 않도록 가족 목록으로 보낸다
    if (result.ok) router.replace('/(tabs)/family');
  }

  return <FamilyEditForm profile={profile} server busy={busy} error={error} onChange={clearError} onSave={save} onDelete={remove} />;
}

function FamilyEditForm({ profile, server, busy, error, onChange, onSave, onDelete }: {
  profile: PersonalInfo;
  server?: boolean;
  busy?: boolean;
  error?: string;
  onChange?: () => void;
  onSave: (draft: PersonalInfo) => void;
  onDelete?: () => void;
}) {
  const styles = useResponsiveStyles(baseStyles);
  const [draft, setDraft] = useState(profile);
  const [validation, setValidation] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  function save() {
    const value = { ...draft, height: draft.height.trim().replace(',', '.'), weight: draft.weight.trim().replace(',', '.') };
    const message = server ? validatePersonalInfo(value) : validateFamilyInfo(value);
    setValidation(message);
    if (!busy && !message) onSave(value);
  }

  return (
    <FamilyEditLayout busy={busy}>
      <Text style={styles.description}>{profile.name}님의 정보를 수정할 수 있습니다.</Text>
      <PersonalInfoFields value={draft} onChange={next => { setDraft(next); setValidation(''); onChange?.(); }} showAge={!server} familyLayout />
      {validation || error ? <Text accessibilityRole="alert" style={styles.error}>{validation || error}</Text> : null}
      <Pressable onPress={save} disabled={busy} accessibilityRole="button" accessibilityState={{ busy }} style={styles.saveButton}>
        <Text style={styles.saveButtonText}>{busy ? '저장 중' : '수정 완료'}</Text>
      </Pressable>
      {onDelete && (confirmingDelete ? (
        <View style={styles.deleteConfirm}>
          <Text style={styles.deleteNotice}>
            {profile.name}님의 계정을 삭제할까요? 복용 중인 약, 복용 기록, 알림이 모두 지워지고 되돌릴 수 없어요.
          </Text>
          <View style={styles.deleteActions}>
            <Pressable onPress={() => setConfirmingDelete(false)} disabled={busy} accessibilityRole="button" style={styles.deleteCancel}>
              <Text style={styles.deleteCancelText}>취소</Text>
            </Pressable>
            <Pressable onPress={onDelete} disabled={busy} accessibilityRole="button" accessibilityState={{ busy }} style={styles.deleteConfirmButton}>
              <Text style={styles.deleteConfirmText}>{busy ? '삭제 중' : '삭제'}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable onPress={() => { setConfirmingDelete(true); onChange?.(); }} disabled={busy} accessibilityRole="button" style={styles.deleteButton}>
          <Text style={styles.deleteButtonText}>가족 삭제</Text>
        </Pressable>
      ))}
    </FamilyEditLayout>
  );
}

function FamilyEditLayout({ busy, children }: { busy?: boolean; children: ReactNode }) {
  const styles = useResponsiveStyles(baseStyles);
  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/family');
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.header}>
        <Pressable onPress={close} disabled={busy} accessibilityRole="button" accessibilityLabel="가족 화면으로 돌아가기" style={styles.headerButton}><Ionicons name="chevron-back" size={22} color="#111111" /></Pressable>
        <Text style={styles.headerTitle}>가족 정보 수정</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const baseStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' }, header: { minHeight: 64, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerButton: { width: 44, minHeight: 44, justifyContent: 'center' }, headerTitle: { fontSize: 18, color: '#111111' }, headerSpacer: { width: 44 },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 30 }, description: { color: '#667085', fontSize: 15, lineHeight: 23, marginBottom: 22 },
  saveButton: { minHeight: 52, marginTop: 24, padding: 14, borderRadius: 12, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' }, saveButtonText: { color: '#FFFFFF', fontSize: 16, lineHeight: 24 }, error: { color: '#D92D20', fontSize: 13, lineHeight: 20, marginTop: 14 }, notFound: { padding: 20 },
  deleteButton: { minHeight: 48, marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: '#F1B5AE', alignItems: 'center', justifyContent: 'center' },
  deleteButtonText: { color: '#B42318', fontSize: 15, lineHeight: 22 },
  deleteConfirm: { marginTop: 12, padding: 14, borderRadius: 12, backgroundColor: '#FFF1F0', gap: 12 },
  deleteNotice: { color: '#7A271A', fontSize: 14, lineHeight: 21 },
  deleteActions: { flexDirection: 'row', gap: 10 },
  deleteCancel: { flex: 1, minHeight: 44, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D6DAE0', alignItems: 'center', justifyContent: 'center' },
  deleteCancelText: { color: '#344054', fontSize: 15 },
  deleteConfirmButton: { flex: 1, minHeight: 44, borderRadius: 10, backgroundColor: '#B42318', alignItems: 'center', justifyContent: 'center' },
  deleteConfirmText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
