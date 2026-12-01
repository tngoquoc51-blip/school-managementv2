
export type State = 'ok' | 'warn' | 'bad' | 'none';
export interface LV { label: string; value: number }

export type NoticeStatus = 'draft' | 'pending' | 'scheduled' | 'sent' | 'rejected' | 'archived';
export interface Notice {
    id: number; code: string; title: string; excerpt: string; body?: string;
    category: string; category_label: string; priority: 'normal' | 'high' | 'urgent'; status: NoticeStatus;
    to_teachers: number; to_students: number; to_parents: number; to_staff: number;
    grades: number[]; class_ids: number[]; classes?: { id: number; name: string }[]; audience_label: string;
    pinned: number; require_ack: number; links: { label: string; url: string }[];
    scheduled_at: string | null; sent_at: string | null; expires_at: string | null; expired: boolean; last_reminded_at: string | null;
    recipients_total: number; reads_count: number | null; ack_count: number | null;
    created_by: string; created_by_name: string; approved_by: string | null; approved_at: string | null; review_note: string | null;
    created_at: string; updated_at: string;
}
export interface ClassInfo { id: number; grade: number; name: string; students: number }
export interface NoticeMeta { categories: { key: string; label: string }[]; classes: ClassInfo[]; settings: Record<string, string> }
export interface Template { id: number; name: string; category: string; category_label: string; priority: string; title: string; body: string; uses: number; created_by_name: string }
export interface Audience { teachers: number; students: number; parents: number; staff: number; total: number }

export interface InboxItem {
    id: number; title: string; body: string; type: string; type_label: string; priority: string; audience: string; audience_label: string;
    sender_name: string; created_at: string; is_read: boolean; read_at: string | null; starred: boolean; archived: boolean; direction: 'in' | 'out';
}
export interface InboxCounts { all: number; unread: number; read: number; sent: number; starred: number; archived: number }

export interface HomeroomRow {
    teacher_id: number; code: string; name: string; gender: string | null; phone: string | null; email: string | null;
    class_id: number; class_name: string; grade: number; room: string | null; students: number;
    has_account: boolean; last_login_at: string | null; pending: number; pending_titles: string[]; last_read_at: string | null;
}
export interface HomeroomData {
    summary: { homeroom: number; students: number; teachers_total: number; with_pending: number; notices_considered: number; no_account: number };
    rows: HomeroomRow[];
}

export type TabKey = 'overview' | 'inbox' | 'compose' | 'notices' | 'homeroom' | 'templates' | 'stats';
export interface Prefill { title?: string; body?: string; category?: string; priority?: string; to_teachers?: boolean; to_students?: boolean; to_parents?: boolean; to_staff?: boolean; grades?: number[]; class_ids?: number[] }