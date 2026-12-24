import { StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/contexts/ThemeContext';
import { formatMoney } from '@/utils/money';

export const SLICE_COLORS = ['#2563eb', '#16a34a', '#ea580c', '#7c3aed', '#0891b2', '#db2777', '#888888'];
/** Data must be sorted largest first. The top 6 get their own colour; the rest share "Others". */
export const sliceColor = (index: number) => SLICE_COLORS[Math.min(index, 6)];

export function DonutChart({ values, onPress }: { values: number[]; onPress?: () => void }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const size = Math.min(width - 64, 260);
  const stroke = size * 0.16;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const total = values.reduce((sum, v) => sum + v, 0);
  const rest = values.slice(6).reduce((sum, v) => sum + v, 0);
  const slices = rest > 0 ? [...values.slice(0, 6), rest] : values.slice(0, 6);
  let used = 0;

  return (
    <TouchableOpacity style={styles.wrap} onPress={onPress} disabled={!onPress}>
      <Svg width={size} height={size}>
        <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
          {slices.map((value, i) => {
            const part = total > 0 ? (value / total) * length : 0;
            const offset = -used;
            used += part;
            return (
              <Circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={sliceColor(i)}
                strokeWidth={stroke} strokeDasharray={`${part} ${length - part}`} strokeDashoffset={offset} />
            );
          })}
        </G>
      </Svg>
      <View style={[styles.center, { paddingHorizontal: stroke + 24 }]} pointerEvents="none">
        <AppText style={{ color: colors.textMuted, fontSize: 12 }}>Total</AppText>
        <AppText numberOfLines={1} adjustsFontSizeToFit style={styles.total}>{formatMoney(total)}</AppText>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', marginVertical: 8 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  total: { fontSize: 20, fontWeight: '800' },
});
