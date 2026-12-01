export type Cat = 'general' | 'study' | 'attendance' | 'exam' | 'event' | 'fee' | 'discipline' | 'health';
export type Prio = 'normal' | 'important' | 'urgent';
export type Aud = 'class' | 'selected' | 'flagged' | 'low_att' | 'weak';
export type Status = 'draft' | 'scheduled' | 'sent' | 'cancelled';
export type TabKey = 'notices' | 'alerts' | 'inbox' | 'templates';

export interface NStats {
    total: number;
    read: number;
    unread: number;
    acked: number;
    pending_ack: number;
}

export interface Notice {
    id: number;
    title: string;
    body: string;
    category: Cat;
    priority: Prio;
    audience: Aud;
    require_ack: boolean;
    deadline: string | null;
    status: Status;
    pinned: boolean;
    archived: boolean;
    scheduled_at: string | null;
    sent_at: string | null;
    created_at: string | null;
    updated_at: string | null;
    stats: NStats;
}

export interface Recipient {
    student_id: number;
    code: string;
    full_name: string;
    read_at: string | null;
    ack_at: string | null;
    ack_by: 'student' | 'parent' | 'teacher' | null;
    ack_note: string | null;
    remind_count: number;
    reminded_at: string | null;
}

export interface NoticeDetail {
    notice: Notice;
    recipients: Recipient[];
}

export interface ListMeta {
    total: number;
    page: number;
    per_page: number;
    pages: number;
}

export interface ListCounts {
    all: number;
    draft: number;
    scheduled: number;
    sent: number;
    ack: number;
    archived: number;
}

export interface ListResponse {
    data: Notice[];
    meta: ListMeta;
    counts: ListCounts;
}

export interface ListQuery {
    q: string;
    status: string;
    category: string;
    priority: string;
    page: number;
    per_page: number;
}

export interface Overview {
    class: { id: number; name: string; grade: number | string };
    year: string;
    teacher: string;
    summary: {
        sent_30d: number;
        read_rate: number | null;
        pending_ack: number;
        drafts: number;
        scheduled: number;
        inbox_unread: number;
        students: number;
    };
}

export interface MiniStudent {
    id: number;
    code: string;
    full_name: string;
}

export interface AlertRow {
    key: string;
    tone: 'ok' | 'info' | 'warn' | 'bad' | 'mut' | 'violet';
    icon: string;
    count: number;
    title: string;
    text: string;
    students: MiniStudent[];
    href: string | null;
    href_label: string | null;
    notice_id?: number;
    compose: { audience: Aud; template: string | null; student_ids: number[] } | null;
}

export interface InboxRow {
    id: number;
    title: string;
    body: string;
    type: string;
    priority: string;
    sender_name: string;
    created_at: string | null;
    read: boolean;
}

export interface Template {
    id: number;
    name: string;
    title: string;
    body: string;
    category: Cat;
    priority: Prio;
    require_ack: boolean;
    system: boolean;
    mine: boolean;
}

/** Dữ liệu của form soạn thông báo */
export interface Draft {
    id?: number;
    title: string;
    body: string;
    category: Cat;
    priority: Prio;
    audience: Aud;
    student_ids: number[];
    require_ack: boolean;
    deadline: string;
    schedule: boolean;
    scheduled_at: string;
}