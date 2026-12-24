import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ProjectCard } from '@/components/ProjectCard';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FormScrollView } from '@/components/ui/FormScrollView';
import { TextField } from '@/components/ui/TextField';
import { AppColors } from '@/constants/colors';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { addProject, getProjects, Project } from '@/db/projects';

export default function ProjectsScreen() {
  const styles = useThemedStyles(makeStyles);
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [isSadqa, setIsSadqa] = useState(false);
  const [showForm, setShowForm] = useState(false);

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
    try {
      await addProject(name.trim(), total, isSadqa);
      setName('');
      setBudget('');
      setIsSadqa(false);
      setShowForm(false);
      load();
    } catch (error) {
      console.error(error);
      Alert.alert('Could not save', 'Please try again.');
    }
  };

  return (
    <FormScrollView>
      <View style={styles.content}>
        <Button title={showForm ? 'Cancel' : '+ New Project'} variant={showForm ? 'ghost' : 'primary'} onPress={() => setShowForm(!showForm)} />
        {showForm && (
          <View style={styles.form}>
            <AppText style={styles.label}>Project name</AppText>
            <TextField style={styles.input} placeholder="e.g. House construction" value={name} onChangeText={setName} />
            <AppText style={styles.label}>Overall budget</AppText>
            <TextField style={styles.input} placeholder="0" keyboardType="decimal-pad" value={budget} onChangeText={setBudget} />
            <View style={styles.switchRow}>
              <AppText style={styles.label}>Fund from Sadqa</AppText>
              <Switch value={isSadqa} onValueChange={setIsSadqa} />
            </View>
            <AppText style={styles.hint}>Sadqa projects use your remaining Sadqa pledges. This can’t be changed later.</AppText>
            <Button title="Create project" onPress={create} />
          </View>
        )}
        {projects.length === 0 && <AppText style={styles.hint}>No projects yet.</AppText>}
        {projects.map((p) => (
          <ProjectCard key={p.id} project={p} onPress={() => router.push({ pathname: '/project/[id]', params: { id: String(p.id) } })} />
        ))}
      </View>
    </FormScrollView>
  );
}

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    content: { padding: 16, gap: 12 },
    form: { backgroundColor: c.surfaceAlt, borderRadius: 10, padding: 14, gap: 8 },
    label: { fontSize: 13, fontWeight: '600' },
    input: { borderWidth: 1, borderColor: c.border, borderRadius: 8, padding: 12, backgroundColor: c.background },
    switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    hint: { fontSize: 12, color: c.textMuted, textAlign: 'center' },
  });
