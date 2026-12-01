export type AppStatus = 'submitted' | 'reviewing' | 'need_info' | 'recommended' | 'approved' | 'rejected' | 'withdrawn';
export type ProgramKind = 'merit' | 'need' | 'talent' | 'emergency' | 'external';
export type Method = 'wallet' | 'bank' | 'cash';

export interface Settings {
    w_gpa: number; w_conduct: number; w_need: number; approval_limit: number; review_sla_days: number;
    low_fund_pct: number; close_soon_days: number; default_method: Method;
}
export interface ProgramLite { id: number; code: string; name: string; kind: ProgramKind; status: 'draft' | 'open' | 'closed'; amount: number }
export interface Meta {
    year_id: number; server_date: string; staff: string;
    years: { id: number; label: string; is_current: number }[];
    classes: { id: number; name: string; grade: number }[];
    programs: ProgramLite[]; funds: { id: number; name: string; status: string }[];
    settings: Settings; permissions: { manage: boolean; edit: boolean };
}
export interface Usage { awards: number; committed: number; paid: number; applications: number; pending: number }
export interface Program {
    id: number; code: string; name: string; kind: ProgramKind; description: string | null; amount: number; cycle: 'semester' | 'year' | 'once';
    gpa_basis: 'sem1' | 'sem2' | 'year'; min_gpa: string | null; min_conduct: string | null; need_required: number; grades: string; quota: number; budget: number;
    fund_id: number | null; fund_name?: string | null; open_date: string | null; close_date: string | null; status: 'draft' | 'open' | 'closed'; docs: string[]; usage: Usage;
}
export interface Application {
    id: number; code: string; program_id: number; student_id: number; school_year_id: number; class_id: number; source: string; gpa: string | null; conduct: string | null;
    need_tag: string | null; score: number; reason: string | null; docs: Record<string, boolean>; status: AppStatus; proposed_amount: number | null;
    reviewer_name: string | null; reviewed_at: string | null; review_note: string | null; created_by: string; created_at: string;
    student_code?: string; student_name?: string; class_name?: string; grade?: number; program_name?: string; program_code?: string; kind?: ProgramKind; program_amount?: number;
}
export interface Paged<T> { data: T[]; current_page: number; last_page: number; total: number; per_page: number }
export interface StudentHit { id: number; code: string; full_name: string; class_name: string; grade: number; gpa: string | null; conduct: string | null; need_tag: string | null }
export interface AlertItem { key: string; level: 'info' | 'warn' | 'danger'; tab: string; filter?: Record<string, string>; count: number; title: string; message: string }
export type Filters = Record<string, string>;

export interface TabProps {
    meta: Meta; yearId: number; tick: number; refresh: () => void;
    goTab: (t: string, f?: Filters) => void; openApp: (id: number) => void; openStudent: (id: number) => void; newApp: (programId?: number, student?: StudentHit) => void;
    filter?: Filters; focusStudent?: number | null; clearFocus?: () => void;
}