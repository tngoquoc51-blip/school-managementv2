import type { Tone } from '@/modules/accountant/dashboard/types';

export type { Tone };
export type PStatus = 'draft' | 'calculated' | 'approved' | 'paid';

export interface Me { user: { id: number; full_name: string; role: string }; can_write: boolean; can_approve: boolean }
export interface Year { id: number; label: string; is_current: boolean }
export interface AllowType { id: number; code: string; name: string; kind: 'fixed' | 'coef' | 'percent'; amount: number; taxable: boolean; auto_homeroom: boolean; active: boolean; note: string | null; used: number }
export interface Lookups {
    years: Year[]; default_year: number; months: { value: string; label: string }[]; default_month: string;
    subjects: { id: number; name: string }[]; allowance_types: AllowType[]; methods: Record<string, string>; kinds: Record<string, string>;
    teachers: { id: number; code: string; full_name: string }[];
}
export interface PeriodRow {
    id: number; month: string; school_year_id: number; status: PStatus; calculated_at: string | null; approved_by: string | null; approved_at: string | null; paid_at: string | null;
    created_by: string; created_at: string; headcount: number; gross: number; net: number; insurance: number; pit: number; paid_count: number;
}
export interface Alert { tone: Tone; title: string; text: string; tab: string }
export interface Overview {
    month: string; period: PeriodRow | null; prev: { month: string; gross: number; net: number } | null; headcount: number;
    profiles: { unverified: number; no_bank: number; inactive: number };
    trend: { month: string; gross: number; net: number; insurance: number; pit: number }[];
    by_subject: { label: string; count: number; gross: number; net: number }[];
    top: { id: number; full_name: string; subject: string | null; gross: number; net: number }[];
    structure: { basic: number; position: number; seniority: number; preferential: number; allowance: number; ot: number; bonus: number; insured: number } | null;
    alerts: Alert[]; base_salary: number;
}
export interface StaffRow {
    teacher_id: number; code: string; full_name: string; gender: string; subject: string | null; rank_code: string; step: number; coefficient: number; seniority_years: number; position_coef: number;
    dependents: number; employment: string; bank_name: string | null; bank_no: string | null; verified: boolean; active: boolean; updated_at: string | null; homeroom: string | null; basic: number;
}
export interface Paged<T> { items: T[]; total: number; page: number; per_page: number }
export interface StaffPage extends Paged<StaffRow> { summary: { total: number; unverified: number; no_bank: number; inactive: number } }
export interface TeachRow { teacher_id: number; code: string; full_name: string; subject: string | null; homeroom: string | null; classes: number; periods: number; quota: number; diff: number }
export interface Teaching { items: TeachRow[]; summary: { teachers: number; periods: number; over: number; under: number }; quota_week: number; homeroom_reduce: number }
export interface StaffDetail {
    teacher_id: number; code: string; full_name: string; gender: string; subject: string | null; rank_code: string; step: number; coefficient: number; seniority_years: number; position_coef: number;
    dependents: number; employment: string; bank_name: string | null; bank_no: string | null; verified: boolean; active: boolean; note: string | null; updated_by: string | null; updated_at: string | null; homeroom: string | null;
    allowances: { type_id: number; value: number | null; code: string; name: string; kind: string; default_amount: number }[];
    teaching: TeachRow | null; history: { slip_id: number; month: string; period_status: PStatus; gross: number; net: number; status: string }[];
}
export interface StaffInput {
    rank_code: string; step: number; coefficient: number; seniority_years: number; position_coef: number; dependents: number; employment: string; bank_name: string; bank_no: string; active: boolean; note: string;
    allowances: { type_id: number; value: number | null }[];
}
export interface SlipRow {
    id: number; teacher_id: number; code: string; full_name: string; subject: string | null; coefficient: string; gross: number; insurance: number; pit: number; other_deduct: number; net: number; ot_pay: number;
    unpaid_days: string; status: 'calculated' | 'paid'; paid_at: string | null; bank_no: string | null;
}
export interface SlipPage extends Paged<SlipRow> { sum: { gross: number; net: number; insurance: number; pit: number } }
export interface Slip {
    id: number; period_id: number; teacher_id: number; code: string; full_name: string; gender: string; subject: string | null; month: string; period_status: PStatus; rank_code: string | null; bank_name: string | null; bank_no: string | null;
    coefficient: number; base_salary: number; std_days: number; unpaid_days: number; basic: number; position_amt: number; seniority_amt: number; preferential_amt: number; allowance_amt: number;
    teach_periods: number; quota_periods: number; ot_periods: number; ot_pay: number; bonus: number; gross: number; insured_base: number; bhxh: number; bhyt: number; bhtn: number; dependents: number;
    taxable_income: number; pit: number; other_deduct: number; net: number; status: 'calculated' | 'paid'; paid_at: string | null; paid_method: string | null; paid_ref: string | null;
    lines: { kind: 'income' | 'insurance' | 'tax' | 'deduction'; name: string; amount: number }[];
    employer: { bhxh: number; bhyt: number; bhtn: number; union: number }; school_name: string;
}
export interface AdjRow { id: number; month: string; teacher_id: number; code: string; full_name: string; kind: 'bonus' | 'deduct'; name: string; amount: number; taxable: boolean; note: string | null; created_by: string; created_at: string }
export interface Adjustments { items: AdjRow[]; bonus: number; deduct: number; locked: boolean }
export interface TkRow { teacher_id: number; code: string; full_name: string; subject: string | null; unpaid_days: number; note: string | null }
export interface Timekeeping { items: TkRow[]; std_days: number; locked: boolean }
export interface Report {
    month: string; months: PeriodRow[];
    insurance: { insured: number; bhxh: number; bhyt: number; bhtn: number; pit: number; gross: number; net: number; ot: number } | null;
    employer: { bhxh: number; bhyt: number; bhtn: number; union: number; total: number } | null; total_cost: number | null;
    by_subject: { label: string; count: number; gross: number; net: number; avg_net: number }[];
}
export interface LogRow { id: number; actor: string; action: string; summary: string; created_at: string }
export type Settings = Record<string, string>;