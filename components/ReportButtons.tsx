import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Report, shareReport } from '@/utils/reports';

export function ReportButtons({ report }: { report: Report }) {
  const [busy, setBusy] = useState(false);

  const run = async (format: 'pdf' | 'csv') => {
    setBusy(true);
    try {
      await shareReport(format, report);
    } catch (error) {
      console.error(error);
      Alert.alert('Export failed', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Button style={{ flex: 1 }} title="📄 PDF" variant="primary" disabled={busy} onPress={() => run('pdf')} />
      <Button style={{ flex: 1 }} title="📊 CSV" variant="success" disabled={busy} onPress={() => run('csv')} />
    </View>
  );
}
