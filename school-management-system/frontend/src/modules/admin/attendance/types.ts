export type TabKey = 'overview' | 'sheet' | 'homeroom' | 'lessons' | 'students' | 'leaves' | 'alerts' | 'report' | 'settings';

export interface AtCtx {
    meta: any;
    date: string;
    setDate: (d: string) => void;
    /** Tăng sau mỗi thay đổi dữ liệu để các tab tự tải lại. */
    tick: number;
    bump: () => void;
    classId: number | null;
    studentId: number | null;
    go: (tab: TabKey, o?: { classId?: number; studentId?: number; date?: string }) => void;
}