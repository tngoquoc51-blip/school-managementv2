export type Dict = Record<string, string>;

export interface Options {
    categories: Dict; employment_types: Dict; statuses: Dict; degree_levels: string[]; positions: string[]; contract_types: Dict; contract_statuses: Dict;
    leave_types: Dict; leave_statuses: Dict; cert_types: Dict; terms: Dict; ratings: Dict; rating_thresholds: Record<string, number>;
    record_kinds: Dict; record_levels: Record<string, Dict>; periods: { standard: number; homeroom_reduce: number; head_reduce: number };
    annual_leave_days: number; departments: string[]; subjects: string[]; school_years: string[]; school_year: string;
}

export interface Employee {
    id: number; code: string; full_name: string; gender: string | null; birth_date: string | null; age: number | null; phone: string | null; email: string | null;
    category: string; position: string | null; department: string | null; subject_name: string | null; employment_type: string; status: string;
    joined_at: string | null; service_years: number | null; degree_level: string | null; teacher_id: number | null; staff_id: number | null;
    completeness: number; on_leave: boolean; pending_leaves: number;
    contract: { id: number; type: string; end_date: string | null; days_left: number | null } | null;
}
export interface Contract { id: number; employee_id: number; code: string | null; type: string; start_date: string; end_date: string | null; position: string | null; salary_coef: string | null; status: string; note: string | null; days_left: number | null; full_name?: string; emp_code?: string; emp_position?: string | null; department?: string | null }
export interface Leave { id: number; employee_id: number; type: string; from_date: string; to_date: string; days: string; reason: string | null; status: string; substitute_id: number | null; substitute_name?: string | null; reviewer_name: string | null; reviewed_at: string | null; review_note: string | null; full_name?: string; emp_code?: string; department?: string | null; emp_position?: string | null }
export interface Cert { id: number; type: string; title: string; organization: string | null; issued_year: number | null; expires_at: string | null; note: string | null }
export interface Evaluation { id: number; employee_id: number; school_year: string; term: string; score: string | null; rating: string | null; strengths: string | null; improvements: string | null; evaluator_name: string | null; full_name?: string; emp_code?: string; department?: string | null; emp_position?: string | null }
export interface RecordItem { id: number; kind: string; level: string | null; title: string; issued_date: string | null; decided_by: string | null; note: string | null }
export interface Activity { id: number; employee_id?: number | null; type: string; message: string; user_name: string | null; created_at: string; full_name?: string | null }
export interface Teaching { assignments: { class_id: number; class_name: string; grade: number; subject: string; periods: number }[]; homeroom: string[]; is_head: boolean; periods: number; quota: number; diff: number; classes: number }
export interface EmployeeDetail extends Employee {
    id_number: string | null; address: string | null; hometown: string | null; ethnicity: string | null; religion: string | null; career_start_year: number | null; major: string | null;
    salary_coef: string | null; salary_grade: number | null; emergency_contact_name: string | null; emergency_contact_phone: string | null; emergency_contact_relation: string | null;
    status_date: string | null; status_note: string | null; note: string | null; retire_date: string | null;
    contracts: Contract[]; leaves: Leave[]; certificates: Cert[]; evaluations: Evaluation[]; records: RecordItem[]; activities: Activity[];
    leave_balance: { quota: number; used: number }; account: { username: string; role: string; status: string; last_login_at: string | null } | null;
    teaching: Teaching | null; meetings: { id: number; code: string; title: string; starts_at: string; room_name: string | null; location: string | null; rsvp: string }[];
    plans: { id: number; code: string; title: string; status: string; progress: number }[];
}
export interface Stats {
    total: number; teachers: number; bgh: number; staff: number; on_leave_today: number; pending_leaves: number; contracts_expiring: number; no_contract: number; new_this_year: number;
    avg_tenure: number; completeness: number; incomplete: number; school_year: string;
    by_category: Record<string, number>; by_employment: Record<string, number>; by_department: Record<string, number>; by_gender: Record<string, number>;
    by_degree: Record<string, number>; by_age: Record<string, number>; ratings: Record<string, number>;
    absent: { id: number; full_name: string; department: string | null; type: string | null; to_date: string | null }[];
    contracts: { id: number; employee_id: number; full_name: string; position: string | null; type: string; end_date: string; days_left: number }[];
    certs: { id: number; employee_id: number; full_name: string; title: string; expires_at: string }[];
    retiring: { id: number; full_name: string; position: string | null; retire_date: string }[];
    recent: Activity[];
}
export interface Dept { name: string; color: string | null; description: string | null; total: number; teachers: number; on_leave: number; avg_periods: number | null; head: { id: number; full_name: string } | null; members: { id: number; full_name: string; position: string | null; on_leave: boolean }[]; is_group: boolean }
export interface WorkRow { id: number; code: string; full_name: string; department: string | null; subjects: string | null; classes: number; periods: number; homeroom: string | null; is_head: boolean; quota: number; diff: number; level: string; on_leave: boolean }
export interface Workload { rows: WorkRow[]; summary: { teachers: number; avg_periods: number; over: number; under: number; total_periods: number; standard: number } }
export interface ListMeta { current_page: number; last_page: number; total: number; by_category: Record<string, number> }
export interface EvalList { rows: Evaluation[]; distribution: Record<string, number>; pending: { id: number; code: string; full_name: string; position: string | null; department: string | null }[]; school_year: string; term: string; avg: number }
export interface Substitute { id: number; full_name: string; position: string | null; subject_name: string | null; periods: number | null; same_subject: boolean }
export interface Filters { q: string; category: string; department: string; employment_type: string; status: string; flag: string; sort: string }