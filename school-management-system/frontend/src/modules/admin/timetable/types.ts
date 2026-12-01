export type TabKey = 'overview' | 'class' | 'teacher' | 'generate' | 'check' | 'requests' | 'settings';

export interface TtCtx {
    meta: any;
    /** Tăng sau mỗi thay đổi dữ liệu để các tab tự tải lại. */
    tick: number;
    bump: () => void;
    classId: number | null;
    teacherId: number | null;
    go: (tab: TabKey, o?: { classId?: number; teacherId?: number }) => void;
}