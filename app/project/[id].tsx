import { useCallback, useState } from 'react';
import { Alert, ScrollView, Switch, View } from 'react-native';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import ExpenseListItem from '@/components/ExpenseListItem';
import { ProjectCard } from '@/components/ProjectCard';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/contexts/ThemeContext';
import { getRemaining } from '@/db/donationDues';
import { formatMoney, round2 } from '@/utils/money';
import { ReportButtons } from '@/components/ReportButtons';
import { deleteExpense } from '@/db/expenses';
import { deleteProject, getProject, getProjectExpenses, Project, setProjectSadqa, setProjectStatus, updateProject } from '@/db/projects';
import { confirmDelete, handleBalanceError } from '@/utils/dialogs';
import { openExpenseEditor } from '@/utils/navigation';
import { scheduleDailyReminder } from '@/utils/notifications';

export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof getProjectExpenses>>>([]);

  const { colors } = useTheme();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [budget, setBudget] = useState('');
  const [sadqa, setSadqa] = useState(false);

  const load = useCallback(() => {
    Promise.all([getProject(Number(id)), getProjectExpenses(Number(id))])
      .then(([p, list]) => {
        setProject(p);
        setRows(list);
      })
      .catch(console.error);
  }, [id]);
  useFocusEffect(load);

  if (!project) return null;
  const field = { borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 12 };

  const saveEdit = async () => {
    const total = Number(budget);
    if (!name.trim() || !(total > 0)) {
      Alert.alert('Missing details', 'Enter a name and a budget above 0.');
      return;
    }
    try {
      if (!(await setProjectSadqa(project.id, sadqa))) {
        const left = await getRemaining('sadqa');
        Alert.alert('Not enough Sadqa', `This project has spent ${formatMoney(project.spent)} but Sadqa remaining is ${formatMoney(left)}.`);
        return;
      }
      await updateProject(project.id, name.trim(), total);
      setEditing(false);
      load();
    } catch (error) {
      console.error(error);
      Alert.alert('Could not save', 'Please try again.');
    }
  };
  const active = project.status === 'active';

  const removeExpense = (expenseId: number) =>
    confirmDelete('Delete expense', 'This cannot be undone.', async () => {
      try {
        await deleteExpense(expenseId);
        load();
        scheduleDailyReminder().catch(console.error);
      } catch (error) {
        if (!handleBalanceError(error)) console.error(error);
      }
    });

  const removeProject = () =>
    confirmDelete('Delete project', project.name, async () => {
      if (await deleteProject(project.id)) router.back();
      else Alert.alert('Cannot delete', 'This project has expenses. Mark it completed instead.');
    });

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}>
      <Stack.Screen options={{ title: project.name }} />
      <ProjectCard project={project} />
      {active && (
        <Button title="+ Add expense" variant="success" onPress={() => router.push({ pathname: '/project/add/[id]', params: { id } })} />
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          style={{ flex: 1 }}
          title={editing ? 'Cancel' : 'Edit'}
          variant={editing ? 'ghost' : 'primary'}
          onPress={() => {
            setName(project.name);
            setBudget(String(project.total_budget));
            setSadqa(!!project.is_sadqa);
            setEditing(!editing);
          }}
        />
        <Button
          style={{ flex: 1 }}
          title={active ? 'Complete' : 'Reopen'}
          variant="warning"
          onPress={() => setProjectStatus(project.id, active ? 'completed' : 'active').then(load).catch(console.error)}
        />
        <Button style={{ flex: 1 }} title="Delete" variant="danger" onPress={removeProject} />
      </View>
      {editing && (
        <View style={{ gap: 8 }}>
          <TextField style={field} value={name} onChangeText={setName} placeholder="Project name" />
          <TextField style={field} value={budget} onChangeText={setBudget} placeholder="Overall budget" keyboardType="decimal-pad" />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <AppText>Fund from Sadqa</AppText>
            <Switch value={sadqa} onValueChange={setSadqa} />
          </View>
          <Button title="Save changes" variant="success" onPress={saveEdit} />
        </View>
      )}
      <ReportButtons
        report={{
          title: `Project ${project.name}`,
          subtitle: project.is_sadqa ? 'Sadqa funded' : 'All time',
          summary: [['Budget', project.total_budget], ['Spent', project.spent], ['Remaining', round2(project.total_budget - project.spent)]],
          headers: ['Date', 'Category', 'Note', 'Amount'],
          rows: [...rows].reverse().map((e) => [e.date, e.category_name, e.note ?? '', e.amount]),
        }}
      />
      <View>
        {rows.length === 0 ? (
          <AppText>No expenses yet.</AppText>
        ) : (
          rows.map((e) => (
            <ExpenseListItem key={e.id} expense={e} categoryName={e.category_name} onEdit={openExpenseEditor} onDelete={removeExpense} />
          ))
        )}
      </View>
    </ScrollView>
  );
}
