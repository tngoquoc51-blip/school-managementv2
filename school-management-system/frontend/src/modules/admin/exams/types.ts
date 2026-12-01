export interface ExCtx {
    year: number;
    meta: any;
    /** Tăng sau mỗi thay đổi dữ liệu để các tab tự tải lại. */
    tick: number;
    bump: () => void;
    /** Kỳ thi đang chọn (dùng chung giữa các tab). */
    periodId: number | null;
    setPeriodId: (id: number | null) => void;
    go: (tab: TabKey) => void;
}

export type TabKey = 'overview' | 'periods' | 'schedule' | 'assign' | 'calendar' | 'tests' | 'activity';