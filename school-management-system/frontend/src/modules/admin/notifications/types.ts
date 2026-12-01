import type { Meta } from '@/modules/admin/categories/types';

export type { Meta };

export type NoticeStatus = 'draft' | 'scheduled' | 'sent' | 'recalled';
export type Priority = 'low' | 'normal' | 'high' | 'urgent';
export type AudienceType = 'all' | 'all_students' | 'all_teachers' | 'homeroom_teachers' | 'grade' | 'class' | 'students' | 'at_risk';
export type Risk = 'none' | 'watch' | 'high';
export type Follow = 'none' | 'open' | 'contacted' | 'resolved';
export type Level = 'Tốt' | 'Khá' | 'Đạt' | 'Chưa đạt';

export interface Audience {
    type: AudienceType;
    grades?: number[];
    class_ids?: number[];
    student_ids?: number[];
    teacher_ids?: number[];
    include_homeroom?: boolean;
    risk_levels?: ('high' | 'watch')[];
    semester?: number;
}

export interface Notice {
    id: number; code: string; title: string; body: string; category: string; priority: Priority; status: NoticeStatus;
    audience_type: AudienceType; audience_filter: Audience | null; school_year_id: number | null;
    recipients_count: number; read_count: number; ack_count: number; read_rate: number;
    scheduled_at: string | null; sent_at: string | null; expires_at: string | null;
    is_pinned: boolean; require_ack: boolean; template_id: number | null; remind_count: number; last_reminded_at: string | null;
    sender_name: string | null; created_at: string; updated_at: string;
}

export interface NoticeDetail extends Notice {
    by_class: { class_id: number; class_name: string; total: number; read: number; ack: number }[];
    by_type: { type: 'student' | 'teacher'; total: number; read: number }[];
}

export interface Recipient {
    id: number; recipient_type: 'student' | 'teacher'; recipient_id: number; name: string; code: string; class_name: string | null; class_id: number | null;
    delivered_at: string; read_at: string | null; ack_at: string | null;
}

export interface Template {
    id: number; code: string; name: string; category: string; priority: Priority; title_tpl: string; body_tpl: string; is_system: boolean; is_active: boolean;
}

export interface Overview {
    counts: Record<NoticeStatus, number>; sent_30d: number; read_rate: number; deliveries: number; ack: { total: number; done: number };
    by_category: { key: string; label: string; count: number }[];
    daily: { date: string; count: number }[];
    low_classes: { class_id: number; name: string; rate: number; total: number }[];
    attention: Notice[]; upcoming: Notice[]; recent: Notice[];
}

export interface ClassLite { id: number; name: string; grade: number; teacher_id: number | null; teacher_name: string | null }
export interface Lookups {
    year_id: number; years: { id: number; label: string; is_current: boolean }[]; classes: ClassLite[]; templates: Template[];
    categories: Record<string, string>; priorities: Record<string, string>; statuses: Record<string, string>;
}

export interface AudiencePreview { total: number; students: number; teachers: number; classes: number; sample: string[] }

export interface LearningSummary {
    year_id: number; semester: number; tracked: number; enrolled: number; avg: number | null;
    levels: { label: Level; count: number }[]; risk: Record<Risk, number>; follow: Record<Follow, number>;
    by_grade: { grade: number; students: number; avg: number; high: number }[]; computed_at: string | null;
}

export interface HomeroomCard {
    class_id: number; class_name: string; grade: number; students: number;
    teacher_id: number | null; teacher_name: string | null; teacher_code: string | null; teacher_gender: string | null; teacher_subject: string | null;
    tracked: number; avg: number | null; levels: Record<Level, number>; high: number; watch: number; following: number; untouched: number;
    notices: number; read_rate: number | null;
}

export interface TrackRow {
    student_id: number; code: string; full_name: string; gender: 'Nam' | 'Nữ'; class_id: number; class_name: string; grade: number;
    tracking_id: number | null; avg_score: number | null; academic_level: Level | null; conduct: string | null;
    class_rank: number | null; grade_rank: number | null; school_rank: number | null;
    weak_subjects: number; failing_subjects: number; subjects_count: number; trend: number | null;
    risk_level: Risk; follow_status: Follow; follow_note: string | null; followed_by: string | null; followed_at: string | null;
}

export interface ClassTracking {
    class: { id: number; name: string; grade: number; year_id: number; teacher_id: number | null; teacher_name: string | null; teacher_code: string | null };
    students: TrackRow[];
    subject_avg: { subject: string; avg: number; weak: number }[];
}

export interface SubjectScore {
    subject: string; kind: string; class_avg1: number | null; class_avg2: number | null;
    sem1?: { tx: number[]; gk: number | null; ck: number | null; tbm: number | null; assessment: string | null };
    sem2?: { tx: number[]; gk: number | null; ck: number | null; tbm: number | null; assessment: string | null };
}

export interface StudentLearning {
    student: { id: number; code: string; full_name: string; gender: 'Nam' | 'Nữ'; birth_date: string };
    class: { class_id: number; class_name: string; grade: number; teacher_name: string | null; teacher_code: string | null } | null;
    tracking: TrackRow | null;
    subjects: SubjectScore[];
    history: { year_label: string; school_year_id: number; semester: number; avg_score: number | null; academic_level: Level | null; conduct: string | null; class_rank: number | null; risk_level: Risk }[];
    notices: { id: number; code: string; title: string; category: string; priority: Priority; sent_at: string; read_at: string | null; ack_at: string | null }[];
}

export interface Integrity {
    ok: boolean; students_enrolled: number; students_tracked: number; rows: number; duplicate_groups: number; duplicate_keys: number; missing: number; checked_at: string;
    duplicates: { semester: number; students: { id: number; code: string; full_name: string }[] }[];
}

export interface SyncResult { rows: number; students: number; integrity: Integrity }