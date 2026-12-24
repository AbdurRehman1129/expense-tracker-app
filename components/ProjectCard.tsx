import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Project } from '@/db/projects';
import { formatMoney, round2 } from '@/utils/money';

/** Solid colour card like the Dashboard ones: blue for normal projects, cyan for Sadqa. */
export function ProjectCard({ project, onPress }: { project: Project; onPress?: () => void }) {
  const used = project.spent / project.total_budget;
  const left = round2(project.total_budget - project.spent);
  const background = project.status === 'completed' ? '#6b7280' : project.is_sadqa ? '#0891b2' : '#2563eb';
  const fill = used >= 1 ? '#dc2626' : used >= 0.8 ? '#f59e0b' : '#ffffff';
  const tag = [project.is_sadqa ? 'Sadqa' : '', project.status === 'completed' ? 'Completed' : ''].filter(Boolean).join(' · ');

  return (
    <TouchableOpacity style={[styles.card, { backgroundColor: background }]} onPress={onPress} disabled={!onPress}>
      <View style={styles.row}>
        <AppText style={styles.name}>{project.name}</AppText>
        {tag ? <AppText style={styles.small}>{tag}</AppText> : null}
      </View>
      <AppText style={styles.small}>{left < 0 ? 'Over budget by' : 'Remaining'}</AppText>
      <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.big}>{formatMoney(Math.abs(left))}</AppText>
      <View style={styles.track}>
        <View style={{ height: '100%', width: `${Math.min(used, 1) * 100}%`, backgroundColor: fill }} />
      </View>
      <View style={styles.row}>
        <AppText style={styles.small}>Spent {formatMoney(project.spent)}</AppText>
        <AppText style={styles.small}>Budget {formatMoney(project.total_budget)}</AppText>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 10, padding: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { color: '#fff', fontSize: 16, fontWeight: '700', flex: 1, marginBottom: 8 },
  small: { color: '#fff', fontSize: 12 },
  big: { color: '#fff', fontSize: 26, fontWeight: '800' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', marginVertical: 10, backgroundColor: 'rgba(255,255,255,0.3)' },
});
