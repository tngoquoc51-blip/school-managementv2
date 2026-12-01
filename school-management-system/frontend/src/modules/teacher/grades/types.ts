export type ColKey = 'tx1' | 'tx2' | 'tx3' | 'tx4' | 'gk' | 'ck';
export const COLS: ColKey[] = ['tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck'];
export const COL_LABEL: Record<string, string> = {
    tx1: 'ĐĐGtx 1', tx2: 'ĐĐGtx 2', tx3: 'ĐĐGtx 3', tx4: 'ĐĐGtx 4', gk: 'Giữa kỳ', ck: 'Cuối kỳ', tbm: 'TB môn', assessment: 'Nhận xét',
};

export type Assignment = {
    cs_id: number; class_id: number; class_name: string; grade: number;
    subject_id: number; subject_name: string; kind: 'score' | 'pass'; periods_per_week: number; color: string; required_tx: number;
};
export type HomeroomClass = { class_id: number; class_name: string; grade: number };
export type WindowInfo = { semester: number; open: boolean; status: string; opened_at: string | null; closes_at: string | null; note: string | null };
export type Band = { key: string; label: string; min: number };

export type Meta = {
    teacher: { id: number; code: string; full_name: string; main_subject: string | null };
    is_admin: boolean; read_only: boolean;
    school_year: { id: number; label: string };
    semesters: { code: number; name: string; is_current: boolean }[];
    current_semester: number;
    assignments: Assignment[]; homeroom: HomeroomClass[]; windows: WindowInfo[];
    columns: Record<string, string>; bands: Band[]; formula: string; server_time: string;
};

export type Lock = { open: boolean; mode: 'window' | 'exception' | 'closed'; closes_at: string | null; expires_at: string | null; message: string; note?: string | null };

export type GradeVals = { id: number | null; version: string | null; tx1: number | null; tx2: number | null; tx3: number | null; tx4: number | null; gk: number | null; ck: number | null; tbm: number | null; assessment: string | null };
export type SheetRow = { no: number; student_id: number; code: string; full_name: string; gender: string; birth_date: string; grade: GradeVals; complete: boolean };
export type Sheet = {
    class: { id: number; name: string; grade: number };
    subject: { id: number; name: string; kind: 'score' | 'pass'; color: string; required_tx: number };
    semester: number; teaches: boolean; can_edit: boolean; lock: Lock; rows: SheetRow[];
    stats: { total: number; done: number; avg: number | null; max: number | null; min: number | null; distribution: Record<string, number>; pass: Record<string, number> };
};

export type SaveRow = { student_id: number; version: string | null; assessment?: string | null } & Partial<Record<ColKey, number | null>>;
export type SaveResult = { saved: number; changes: number; conflicts: { student_id: number; full_name: string }[] };

export type OverviewItem = Assignment & {
    total: number; done: number; percent: number; avg: number | null; below: number; last_at: string | null; lock: Lock;
};
export type RecentChange = { id: number; full_name: string; class_name: string; subject_name: string; column_label: string; old_value: string | null; new_value: string | null; created_at: string };
export type Overview = {
    semester: number; items: OverviewItem[];
    homeroom: (HomeroomClass & { students: number; subjects: number; percent: number; avg: number | null })[];
    recent: RecentChange[];
    totals: { done: number; total: number; percent: number; classes: number; open: number; locked: number; pending_requests: number };
};

export type HistoryRow = { id: number; student_id: number; full_name: string; code: string; column_name: string; column_label: string; old_value: string | null; new_value: string | null; reason: string | null; account_name: string | null; created_at: string };

export type HomeroomSubject = { id: number; name: string; code: string; kind: 'score' | 'pass'; color: string; teacher: string | null };
export type HomeroomRow = {
    student_id: number; code: string; full_name: string; cells: Record<string, { tbm: number | null; a: string | null }>;
    avg: number | null; rank: string | null; complete: boolean; position: number | null;
};
export type Homeroom = {
    class: { id: number; name: string; grade: number }; semester: number; subjects: HomeroomSubject[]; rows: HomeroomRow[];
    missing: Record<string, number>;
    summary: { students: number; avg: number | null; ranks: Record<string, number>; complete: number };
};

export type StudentCard = {
    student: { id: number; code: string; full_name: string; gender: string; birth_date: string; class_id: number; class_name: string };
    scope: 'all' | 'mine';
    subjects: { subject_id: number; name: string; kind: string; color: string; year: number | null; sem: Record<string, (Omit<GradeVals, 'id' | 'version'>) | null> }[];
    changes: { subject_name: string; semester: number; column_label: string; old_value: string | null; new_value: string | null; reason: string | null; account_name: string | null; created_at: string }[];
};

export type UnlockRequest = {
    id: number; semester: number; class_id: number; class_name: string; subject_id: number; subject_name: string; reason: string;
    status: 'pending' | 'approved' | 'rejected' | 'cancelled'; decided_by_name: string | null; decision_note: string | null;
    expires_at: string | null; decided_at: string | null; created_at: string;
};