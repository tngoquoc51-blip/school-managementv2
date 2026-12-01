// Đặt tại: frontend/src/modules/accountant/reports/views/shared.ts
import type { Filters } from '../api';
export type ViewProps = {
    f: Filters;
    meta: any;
    notify: (type: 'ok' | 'err' | 'info', text: string) => void;
    go: (tab: string, extra?: Record<string, any>) => void;
    nav?: Record<string, any>;
};