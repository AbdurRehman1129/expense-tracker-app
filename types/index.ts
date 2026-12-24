export interface Category {
  id: number;
  name: string;
  icon: string;
  is_default: number;
}

export interface Expense {
  project_id?: number | null;
  id: number;
  amount: number;
  category_id: number;
  date: string;
  note: string | null;
  payment_method: string | null;
  source: 'manual' | 'donation';
  linked_donation_id: number | null;
  created_at: string;
  updated_at?: string | null;
}

export interface Income {
  id: number;
  amount: number;
  source: string | null;
  date: string;
  note: string | null;
  created_at: string;
  updated_at?: string | null;
}

export type DonationType = 'zakat' | 'sadqa' ;

export interface Donation {
  project_id?: number | null;
  id: number;
  type: DonationType;
  recipient: string | null;
  amount: number;
  date: string;
  note: string | null;
  linked_income_id: number | null;
  linked_expense_id: number | null;
  created_at: string;
  updated_at?: string | null;
}

export interface Budget {
  id: number;
  category_id: number;
  monthly_limit: number;
}

export interface DonationDue {
  id: number;
  type: DonationType;
  amount: number;
  date: string;
  note: string | null;
  linked_income_id: number | null;
  created_at: string;
  updated_at?: string | null;
}

export type RecurringFrequency = 'daily' | 'weekly' | 'monthly';

export interface RecurringExpense {
  id: number;
  amount: number;
  category_id: number;
  frequency: RecurringFrequency;
  payment_method: string | null;
  note: string | null;
  next_due_date: string;
  /** Day of month (1-31) the item started on; used to clamp month-ends. May be null on older rows. */
  anchor_day: number | null;
  last_notified_date: string | null;
  is_active: number;
  created_at: string;
}