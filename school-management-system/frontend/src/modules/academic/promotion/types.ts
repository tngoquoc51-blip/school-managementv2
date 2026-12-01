export type Auto = 'pass' | 'review' | 'retain' | 'unknown';
export type Final = 'promote' | 'retake' | 'retain';
export type TabKey = 'overview' | 'classes' | 'retakes' | 'audit';

export interface Meta {
    me: { name: string; role: string; can_manage: boolean };
    years: { id: number; label: string; is_current: boolean }[];
    year_id: number;
    rule: string;
    classes: { id: number; name: string; grade: number; homeroom: string | null; homeroom_id: number | null }[];
}

export interface ClassRow {
    id: number; name: string; grade: number; homeroom: string | null; homeroom_id: number | null;
    total: number; pass: number; review: number; retain: number; unknown: number; decided: number; locked: boolean; gpa_avg: number | null;
}
export interface RiskRow {
    student_id: number; code: string; full_name: string; class_name: string; class_id: number;
    gpa: number | null; rank: string | null; conduct: string | null; auto: Auto; final: Final | null; below5: number;
}
export interface Overview {
    year_id: number;
    totals: { students: number; pass: number; review: number; retain: number; unknown: number; promote: number; retake: number; retain_final: number; undecided: number };
    grades: { grade: number; total: number; pass: number; review: number; retain: number; decided: number }[];
    classes: ClassRow[];
    ranks: Record<string, number>;
    risk: RiskRow[]; risk_total: number;
    progress: { decided: number; students: number; classes_locked: number; classes_total: number };
    retake_pending: number;
}

export interface LowSubject { subject_id: number; subject: string; year: number }
export interface SubjectScore { subject_id: number; subject: string; hk1: number | null; hk2: number | null; year: number | null }
export interface StudentRow {
    student_id: number; code: string; full_name: string; gender: string | null;
    class_id: number; class_name: string; grade: number;
    gpa: number | null; min_score: number | null; rank: string | null; conduct: string | null; below5: number; low_subjects: LowSubject[];
    auto: Auto; auto_label: string; suggest: Final | null;
    final: Final | null; final_label: string; reason: string | null; decided_by: string | null; decided_at: string | null;
    locked: boolean; class_rank?: number; class_size?: number; subjects?: SubjectScore[];
}
export interface ClassDetail {
    class: { id: number; name: string; grade: number; homeroom: string | null };
    year_id: number; students: StudentRow[];
    locked: { by: string; at: string; note: string | null } | null;
    counts: { total: number; pass: number; review: number; retain: number; decided: number };
}
export interface Retake { id: number; subject_id: number; subject: string; original_score: number | null; exam_date: string | null; score: number | null; status: 'pending' | 'passed' | 'failed' }
export interface AuditRow { action: string; from_value: string | null; to_value: string | null; note: string | null; actor: string | null; created_at: string; student?: string | null; code?: string | null; class_name?: string | null; id?: number }
export interface StudentDetail { student: StudentRow; retakes: Retake[]; audit: AuditRow[]; history: { label: string; final_result: Final; gpa: number | null }[]; year_id: number }
export interface RetakeRow { id: number; student_id: number; code: string; full_name: string; class_id: number; class_name: string; subject_id: number; subject: string; original_score: number | null; exam_date: string | null; score: number | null; status: 'pending' | 'passed' | 'failed'; updated_by: string | null }
export interface RetakeList { rows: RetakeRow[]; counts: { pending: number; passed: number; failed: number }; year_id: number }
export interface AuditPage { rows: AuditRow[]; total: number; page: number; pages: number }
export interface SearchHit { student_id: number; code: string; full_name: string; class_id: number; class_name: string }
export interface DecideResult { updated: number; skipped: string[] }