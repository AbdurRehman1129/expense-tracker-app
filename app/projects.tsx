import { useCallback, useState } from 'react';
import { Alert, TouchableOpacity, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ProjectProgress } from '@/components/ProjectProgress';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FormScrollView } from '@/components/ui/FormScrollView';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/contexts/ThemeContext';
import { addProject, getProjects, Project } from '@/db/projects';

export default function ProjectsScreen() {
  const { colors } = useTheme();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [saving, setSaving] = useState(false);
  const field = { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12 };

  const load = useCallback(() => {
    getProjects().then(setProjects).catch(console.error);
  }, []);
  useFocusEffect(load);

  const create = async () => {
    const total = Number(budget);
    if (!name.trim() || !(total > 0)) {
      Alert.alert('Missing details', 'Enter a project name and a budget above 0.');
      return;
    }
    setSaving(true);
    try {
      await addProject(name.trim(), total);
      setName('');
      setBudget('');
      load();
    } catch (error) {
      console.error(error);
      Alert.alert('Could not save', 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScrollView>
      <View style={{ padding: 16, gap: 12 }}>
        <TextField style={field} placeholder="Project name" value={name} onChangeText={setName} />
        <TextField style={field} placeholder="Overall budget" keyboardType="decimal-pad" value={budget} onChangeText={setBudget} />
        <Button title="Create project" onPress={create} loading={saving} />

        {projects.map((p) => (
          <TouchableOpacity
            key={p.id}
            style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 12 }}
            onPress={() => router.push({ pathname: '/project/[id]', params: { id: String(p.id) } })}
          >
            <AppText style={{ fontWeight: '700', marginBottom: 4 }}>
              {p.name}{p.status === 'completed' ? ' (completed)' : ''}
            </AppText>
            <ProjectProgress project={p} />
          </TouchableOpacity>
        ))}
      </View>
    </FormScrollView>
  );
}
