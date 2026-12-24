import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';
import { Project } from '@/db/projects';
import { formatMoney, round2 } from '@/utils/money';

export function ProjectProgress({ project }: { project: Project }) {
  const { colors } = useTheme();
  const used = project.spent / project.total_budget;
  const color = used >= 1 ? colors.danger : used >= 0.8 ? colors.warning : colors.success;
  const left = round2(project.total_budget - project.spent);

  return (
    <View>
      <AppText>{formatMoney(project.spent)} / {formatMoney(project.total_budget)}</AppText>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View style={{ height: '100%', width: `${Math.min(used, 1) * 100}%`, backgroundColor: color }} />
      </View>
      <AppText style={{ fontSize: 12, color: left < 0 ? colors.danger : colors.textMuted }}>
        {left < 0 ? `Over budget by ${formatMoney(-left)}` : `${formatMoney(left)} remaining`}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({ track: { height: 8, borderRadius: 4, overflow: 'hidden', marginVertical: 6 } });
