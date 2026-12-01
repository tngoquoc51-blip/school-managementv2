export type Status = 'draft' | 'submitted' | 'approved' | 'returned';
export type Visibility = 'private' | 'group' | 'school';
export type ActKind = 'start' | 'learn' | 'practice' | 'apply' | 'custom';

export interface Subject { id: number; name: string; code: string; color: string }
export interface ClassRef { class_id: number; name: string; grade: number; subject_id: number }
export interface HeadGroup { id: number; name: string; code: string; color: string }

export interface Meta {
    teacher: { id: number; name: string };
    year: { id: number; label: string };
    semesters: { code: number; name: string }[];
    current: { semester: number; week: number };
    subjects: Subject[];
    classes: ClassRef[];
    grades: number[];
    statuses: { key: Status; label: string }[];
    is_head: boolean;
    head_groups: HeadGroup[];
    limits: { upload_mb: number };
}

/** Một dòng trong danh sách giáo án. */
export interface NoteRow {
    id: number; code: string; title: string; unit_name: string | null;
    subject_id: number; subject: string; subject_color: string;
    grade: number; semester: number; week_no: number; lesson_no: number | null; periods: number;
    planned_date: string | null; status: Status; status_label: string; visibility: Visibility;
    is_taught: boolean; taught_at: string | null; is_starred: boolean; version: number; completeness: number;
    review_note: string | null; reviewer_name: string | null; reviewer_role: 'head' | 'bgh' | null; submitted_at: string | null; reviewed_at: string | null;
    updated_at: string; deleted_at: string | null; tags: string | null;
    class_count: number; file_count: number; act_count: number;
    owner_name?: string; owner_code?: string;
}

export interface Activity {
    uid: string;                 // khóa phía trình duyệt, không lưu DB
    kind: ActKind; title: string; minutes: number;
    goal: string; content: string; teacher_action: string; student_action: string; product: string; method: string;
}

export interface NoteClass { class_id: number; name?: string; grade?: number; taught_on: string | null; period: number | null; remark: string | null }
export interface Attachment { id: number; kind: 'file' | 'link'; title: string; href: string | null; url: string | null; mime: string | null; size_kb: number; created_at: string }
export interface EventRow { id: number; actor_id: number | null; actor_name: string; action: string; note: string | null; created_at: string }
export interface VersionRow { version_no: number; change_note: string | null; created_by_name: string | null; created_at: string }

export interface NoteDetail extends NoteRow {
    owner_name: string;
    obj_knowledge: string | null; obj_competence: string | null; obj_quality: string | null;
    equipment: string | null; assessment: string | null; homework: string | null; reflection: string | null;
    activities: (Omit<Activity, 'uid'> & { id: number })[];
    classes: NoteClass[]; attachments: Attachment[]; events: EventRow[]; versions: VersionRow[];
    access: 'owner' | 'reviewer' | 'viewer' | 'bgh'; can_edit: boolean; can_review: boolean;
}

/** Dữ liệu đang soạn trong trình soạn thảo. */
export interface Draft {
    title: string; unit_name: string; subject_id: number; grade: number; semester: number; week_no: number;
    lesson_no: string; periods: number; planned_date: string;
    obj_knowledge: string; obj_competence: string; obj_quality: string;
    equipment: string; assessment: string; homework: string; reflection: string; tags: string;
    activities: Activity[]; classes: NoteClass[];
}

export interface Overview {
    total: number; taught: number; avg_completeness: number; overdue: number; pending_review: number; starred: number;
    by_status: Record<Status, number>;
    by_week: { week_no: number; total: number; taught: number }[];
    by_subject: { subject: string; color: string; total: number; taught: number }[];
    attention: NoteRow[]; recent: NoteRow[]; upcoming: NoteRow[];
    activity: { id: number; action: string; note: string | null; actor_name: string; created_at: string; title: string; note_id: number }[];
    current: { semester: number; week: number };
}

export interface Template {
    id: number; scope: 'system' | 'school' | 'mine'; name: string; description: string | null; uses: number;
    subject_id: number | null; subject: string | null; activity_count: number; minutes: number;
    outline: { title: string; minutes: number }[];
}

export interface ListMeta { total: number; page: number; per_page: number; last_page: number }
export interface Filters { q: string; subject_id: string; grade: string; semester: string; week_no: string; status: string; starred: boolean; taught: string; sort: string }

export const STATUS_LABEL: Record<Status, string> = { draft: 'Bản nháp', submitted: 'Chờ duyệt', approved: 'Đã duyệt', returned: 'Cần chỉnh sửa' };
export const VIS_LABEL: Record<Visibility, string> = { private: 'Riêng tư', group: 'Tổ chuyên môn', school: 'Toàn trường' };
export const KIND_LABEL: Record<ActKind, string> = { start: 'Mở đầu', learn: 'Hình thành kiến thức', practice: 'Luyện tập', apply: 'Vận dụng', custom: 'Hoạt động khác' };
export const ACTION_LABEL: Record<string, string> = {
    created: 'đã tạo giáo án', saved: 'đã lưu phiên bản', submitted: 'đã nộp để duyệt', approved: 'đã duyệt', returned: 'đã trả lại để chỉnh sửa',
    reopened: 'đã mở lại giáo án', cloned: 'đã nhân bản', comment: 'đã trao đổi', restored: 'đã khôi phục', shared: 'đã đổi phạm vi chia sẻ', taught: 'đã cập nhật tiến độ dạy',
};

export const reviewerLabel = (role: 'head' | 'bgh' | null | undefined, name?: string | null) =>
    `${role === 'bgh' ? 'Ban giám hiệu' : role === 'head' ? 'Tổ trưởng' : 'Người duyệt'}${name ? ` ${name}` : ''}`;

/* ---------- lịch dạy theo thời khóa biểu ---------- */
export interface SlotNote { id: number; title: string; status: Status; completeness: number; is_taught: boolean }
export interface AgendaSlot {
    period: number; start: string | null; end: string | null; class_id: number; class_name: string; grade: number;
    subject_id: number; subject: string; date: string; late: boolean; note: SlotNote | null;
}
export interface Agenda {
    week: { no: number; semester: number; from: string; to: string };
    days: { weekday: number; label: string; date: string; is_today: boolean; slots: AgendaSlot[] }[];
    stats: { slots: number; linked: number; missing: number };
    candidates: { id: number; title: string; subject_id: number; grade: number; status: Status }[];
}

/* ---------- Ban giám hiệu ---------- */
export interface BghMeta { year: { id: number; label: string }; subjects: { id: number; name: string }[]; groups: { id: number; name: string }[]; grades: number[] }
export interface BghOverview {
    total: number; by_status: { submitted: number; approved: number; returned: number }; waiting_3d: number; avg_completeness: number;
    teachers_with_notes: number; teachers_total: number; taught: number;
    by_subject: { subject: string; total: number; approved: number; pending: number }[]; oldest_pending: NoteRow[];
}