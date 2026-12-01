
export type Severity = 'info' | 'notice' | 'warning' | 'critical';
export type MarkStatus = 'reviewed' | 'flagged';

export interface Ev {
    uid: string; src: string; src_id: number; occurred_at: string; category: string; action: string; severity: Severity; status: string;
    actor_name: string; actor_role: string | null; summary: string; entity_type: string | null; entity_code: string | null;
    student_id: number | null; amount: number | null; ip: string | null;
    mark_status?: MarkStatus | null; mark_note?: string | null; marked_by?: string | null; marked_at?: string | null;
}
export interface Paged<T> { data: T[]; current_page: number; last_page: number; total: number; per_page: number }
export interface Settings {
    big_amount: number; off_start: number; off_end: number; pending_days: number; burst_count: number;
    burst_minutes: number; recon_days: number; dispute_days: number; window_days: number; poll_sec: number;
}
export interface Meta {
    settings: Settings; server_time: string;
    actors: { actor_name: string; actor_role: string | null; n: number }[];
    range: { first_at: string | null; last_at: string | null };
    roles: string[]; marks: { flagged: number; reviewed: number };
    permissions: { mark: boolean; manage: boolean };
}
export interface RiskItem { uid: string | null; label: string; detail: string; amount: number | null; at: string | null; actor: string | null; entity_code?: string }
export interface RiskCheck { key: string; title: string; description: string; severity: Severity; count: number; items: RiskItem[] }
export interface AlertRow {
    id: number; severity: string; title: string; detail: string | null; actor_label: string | null; ip: string | null; status: 'open' | 'ack' | 'resolved';
    created_at: string; ack_by: string | null; ack_at: string | null; resolved_by: string | null; resolved_at: string | null; resolve_note: string | null;
    rule_code: string | null; rule_name: string | null; ref_summary: string | null;
}
export interface ActorRow {
    name: string; role: string | null; events: number; first_at: string; last_at: string; active_days: number; confirmed: number; money: number;
    rejected: number; critical: number; warning: number; off_hours: number; risk_score: number; risk: 'low' | 'medium' | 'high';
}
export interface SavedView { id: number; name: string; filters: Record<string, string> }
export type Filters = Record<string, string>;

export interface TabProps {
    meta: Meta; days: number; tick: number; refresh: () => void;
    goTab: (t: string, f?: Filters) => void; openEvent: (uid: string) => void; filter?: Filters;
    fresh: number; clearFresh: () => void;
}