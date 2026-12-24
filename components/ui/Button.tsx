import { ActivityIndicator, StyleProp, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { AppText } from './AppText';
import { AppColors } from '@/constants/colors';
import { useThemedStyles } from '@/contexts/ThemeContext';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, onPress, variant = 'primary', loading, disabled, style }: Props) {
  const styles = useThemedStyles(makeStyles);
  const isPrimary = variant === 'primary';
  return (
    <TouchableOpacity
      style={[styles.base, styles[variant], (disabled || loading) && styles.disabled, style]}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? '#fff' : undefined} />
      ) : (
        <AppText style={[styles.text, styles[`${variant}Text` as const]]}>{title}</AppText>
      )}
    </TouchableOpacity>
  );
}

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    base: { borderRadius: 8, paddingVertical: 11, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
    primary: { backgroundColor: '#2563eb' },
    success: { backgroundColor: '#16a34a' },
    warning: { backgroundColor: '#d97706' },
    danger: { backgroundColor: '#dc2626' },
    ghost: { borderWidth: 1, borderColor: c.primary },
    disabled: { opacity: 0.6 },
    text: { fontSize: 14, textAlign: 'center', fontWeight: '600' },
    primaryText: { color: '#fff' },
    successText: { color: '#fff' },
    warningText: { color: '#fff' },
    dangerText: { color: '#fff' },
    ghostText: { color: c.primary },
  });
