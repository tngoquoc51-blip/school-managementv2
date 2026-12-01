export type PeriodStatus = 'draft' | 'open' | 'closed' | 'published';
export type PeriodKind = 'week' | 'month' | 'semester' | 'year';
export type GroupKey = 'study' | 'attendance' | 'discipline' | 'hygiene' | 'movement' | 'other';
export type Tier = 'excellent' | 'good' | 'pass' | 'weak';
export type EntryStatus = 'pending' | 'approved' | 'rejected';

export interface Me { user: { id: number | null; full_name: string; role: string | null; can_admin: boolean }; ready: boolean }

export interface Period {
    id: number; school_year_id: number; name: string; kind: PeriodKind; start_date: string; end_date: string;
    base_score: string | number; status: PeriodStatus; note: string | null; is_sample: number | string;
    created_by: string | null; closed_at: string | null; published_at: string | null;
    entries: number | string; pending: number | string; awards: number | string;
}

export interface Criterion {
    id: number; code: string; name: string; group_key: GroupKey; description: string | null; kind: 'plus' | 'minus';
    default_points: number; max_points: number; auto_source: 'none' | 'attendance' | 'grades'; active: number; is_system: number; sort: number; used: number;
}

export interface ClassLite { id: number; name: string; grade: number | string; homeroom_teacher_id: number | null; homeroom: string | null; students: number | string }

export interface Lookups {
    year: { id: number; label: string; start_date: string; end_date: string };
    periods: Period[]; default_period: number | null; criteria: Criterion[]; classes: ClassLite[];
    groups: Record<GroupKey, string>; tiers: Record<Tier, string>; award_types: Record<string, string>;
    settings: Record<string, string>;
}

export interface RankRow {
    id: number; name: string; grade: number; homeroom_teacher_id: number | null; homeroom: string | null; students: number;
    delta: number; plus: number; minus: number; total: number; entries: number; pending: number;
    groups: Record<GroupKey, number>; tier: Tier; rank: number; rank_grade: number;
}

export interface Overview {
    period: Period;
    kpi: { classes: number; entries: number; pending: number; avg: number | null; max: number | null; min: number | null; plus: number; minus: number };
    top: RankRow[]; bottom: RankRow[]; tiers: Record<Tier, number>;
    groups: { key: GroupKey; label: string; plus: number; minus: number; net: number }[];
    top_loss: { name: string; group_key: GroupKey; times: number; pts: number }[];
    grades: { grade: number; classes: number; avg: number; best: { id: number; name: string; total: number } | null }[];
    trend: { id: number; name: string; status: PeriodStatus; avg: number; max: number; min: number; top: string }[];
    recent: { id: number; points: number; event_date: string; note: string | null; status: EntryStatus; class_name: string; criterion: string; group_key: GroupKey }[];
}

export interface Ranking { period: Period; items: RankRow[]; total: number }

export interface EntryRow {
    id: number; period_id: number; class_id: number; criterion_id: number; points: number; event_date: string; note: string | null;
    source: 'manual' | 'auto'; status: EntryStatus; recorded_by: string | null; approved_by: string | null; approved_at: string | null;
    reject_reason: string | null; created_at: string; class_name: string; grade: number; criterion: string; code: string; group_key: GroupKey;
}
export interface EntriesPage { items: EntryRow[]; total: number; page: number; last_page: number; per_page: number; counts: { pending: number; approved: number; rejected: number }; period: Period }

export interface ClassDetail {
    class: ClassLite & { school_year_id: number; homeroom_code: string | null };
    period: Period; summary: RankRow | null; total_classes: number;
    entries: Pick<EntryRow, 'id' | 'points' | 'event_date' | 'note' | 'source' | 'status' | 'recorded_by' | 'approved_by' | 'reject_reason' | 'criterion' | 'group_key' | 'code'>[];
    history: { period_id: number; name: string; status: PeriodStatus; total: number; rank: number; of: number }[];
    awards: { id: number; title: string; award_type: string; rank_no: number | null; total: number | null; period_name: string }[];
    link: { attendance: { total: number; unexcused: number; excused: number; late: number; rate: number } | null; gpa: { avg: number; students: number } | null };
}

export interface Award {
    id: number; period_id: number; class_id: number; award_type: string; title: string; rank_no: number | null; total: number | null; note: string | null;
    auto_generated: number; decided_by: string | null; created_at: string; class_name: string; grade: number; homeroom: string | null;
}

export interface Report {
    period: Period; previous: Period | null;
    ranking: (RankRow & { prev_rank: number | null; prev_total: number | null; move: number | null })[];
    by_grade: Record<string, (RankRow & { prev_rank: number | null; move: number | null })[]>;
    tiers: Record<Tier, number>;
    criteria: { code: string; name: string; group_key: GroupKey; times: number; pts: number }[];
    awards: Award[];
}

export interface SettingRow { k: string; v: string; label: string | null }
export interface LogRow { id: number; period_id: number | null; actor: string | null; action: string; summary: string; created_at: string }