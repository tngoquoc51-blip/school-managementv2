// Kiểu dữ liệu trả về từ /api/gv/teacher/dash/summary (khai báo lỏng để khớp mọi thay đổi nhỏ của backend)
export type Dash = {
    generated_at: string; today: string; weekday: number; school_year: string | null; semester: number;
    teacher: { id: number; code: string; full_name: string; position: string; subject: string | null } | null;
    homeroom: null | { class_id: number; name: string; room: string | null; students: number; male: number; female: number; gpa: number | null;
        today: null | { present: number; unexcused: number; excused: number; total: number } };
    kpi: {
        classes: number; students: number; periods_today: number; periods_left: number; periods_week: number;
        gpa: number | null; good_pct: number | null; weak_pct: number | null; grade_missing_groups: number;
        missing_att: number; missing_log: number; notices_unread: number; leaves_pending: number;
    };
    today_schedule: any[]; week_load: number[]; classes: any[];
    grade_window: null | { status: string; opened_at: string | null; closes_at: string | null; note: string | null };
    attendance_trend: { date: string; present: number; late: number; excused: number; unexcused: number }[];
    missing_attendance: any[]; missing_logs: any[];
    watch: { low_grade: any[]; absent: any[] };
    plans: { count: Record<string, number>; recent: any[] };
    homework: null | { open: number; soon: number; total: number };
    leaves: any[]; tt_requests: Record<string, number>;
    notices: { unread: number; items: any[] };
    meetings: any[]; observations: any[];
    todo: { key: string; level: 'high' | 'mid' | 'low'; title: string; meta: string; href: string }[];
    personal_todos: { id: number; title: string; due_date: string | null; priority: string; done: boolean }[];
};