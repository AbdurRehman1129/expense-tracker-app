import { getDatabase, runInTransaction } from './database';
import { getRawRemaining } from './donationDues';
import { toCents } from '@/utils/money';

export type Project = {
  id: number;
  name: string;
  total_budget: number;
  status: 'active' | 'completed';
  is_sadqa: number;
  notes: string | null;
  /** All-time total of this project's expenses (never resets monthly). */
  spent: number;
};

const SELECT = `SELECT p.*, COALESCE((SELECT SUM(amount) FROM expenses WHERE project_id = p.id), 0) AS spent
                FROM projects p`;

export async function getProjects(): Promise<Project[]> {
  const db = await getDatabase();
  return db.getAllAsync<Project>(`${SELECT} ORDER BY p.status, p.id DESC`);
}

export async function getProject(id: number): Promise<Project | null> {
  const db = await getDatabase();
  return db.getFirstAsync<Project>(`${SELECT} WHERE p.id = ?`, [id]);
}

export async function addProject(name: string, totalBudget: number, isSadqa = false): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('INSERT INTO projects (name, total_budget, is_sadqa) VALUES (?, ?, ?)', [name, totalBudget, isSadqa ? 1 : 0]);
}

export async function setProjectStatus(id: number, status: Project['status']): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?', [status, new Date().toISOString(), id]);
}

export async function updateProject(id: number, name: string, totalBudget: number): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('UPDATE projects SET name = ?, total_budget = ?, updated_at = ? WHERE id = ?', [
    name, totalBudget, new Date().toISOString(), id,
  ]);
  await db.runAsync('UPDATE donations SET recipient = ? WHERE project_id = ?', [name, id]);
}

/**
 * Switches Sadqa funding on or off and converts the project's existing expenses,
 * all or nothing. Returns false if there is not enough Sadqa remaining.
 */
export async function setProjectSadqa(id: number, on: boolean): Promise<boolean> {
  return runInTransaction(async () => {
    const db = await getDatabase();
    const project = await getProject(id);
    if (!project || !!project.is_sadqa === on) return true;

    if (on) {
      if (toCents(project.spent) > toCents(await getRawRemaining('sadqa'))) return false;
      const expenses = await db.getAllAsync<{ id: number; amount: number; date: string; note: string | null }>(
        'SELECT id, amount, date, note FROM expenses WHERE project_id = ?', [id]
      );
      for (const e of expenses) {
        const result = await db.runAsync(
          `INSERT INTO donations (type, recipient, amount, date, note, linked_expense_id, project_id)
           VALUES ('sadqa', ?, ?, ?, ?, ?, ?)`,
          [project.name, e.amount, e.date, e.note, e.id, id]
        );
        await db.runAsync("UPDATE expenses SET source = 'donation', linked_donation_id = ? WHERE id = ?", [result.lastInsertRowId, e.id]);
      }
    } else {
      await db.runAsync("UPDATE expenses SET source = 'manual', linked_donation_id = NULL WHERE project_id = ?", [id]);
      await db.runAsync('DELETE FROM donations WHERE project_id = ?', [id]);
    }
    await db.runAsync('UPDATE projects SET is_sadqa = ?, updated_at = ? WHERE id = ?', [on ? 1 : 0, new Date().toISOString(), id]);
    return true;
  });
}

/** Only a project without expenses can be deleted. Returns false if it was kept. */
export async function deleteProject(id: number): Promise<boolean> {
  const db = await getDatabase();
  const result = await db.runAsync(
    'DELETE FROM projects WHERE id = ? AND NOT EXISTS (SELECT 1 FROM expenses WHERE project_id = ?)',
    [id, id]
  );
  return result.changes > 0;
}

export async function getProjectExpenses(id: number) {
  const db = await getDatabase();
  return db.getAllAsync<import('@/types').Expense & { category_name: string }>(
    `SELECT e.*, c.name AS category_name FROM expenses e JOIN categories c ON c.id = e.category_id
     WHERE e.project_id = ? ORDER BY e.date DESC, e.id DESC`,
    [id]
  );
}
