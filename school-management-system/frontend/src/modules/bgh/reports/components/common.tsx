'use client';

import { useCallback, useEffect } from 'react';
import type { ReactNode } from 'react';
import s from '../bgh.module.css';
import { download, errorMessage } from '../api';
import { useBgh } from '../ctx';
import { ErrorBox, Icon, Skeleton, useAsync, useToast } from '../ui';

/** Tải dữ liệu theo phạm vi (năm học + học kỳ) và các tham số; tự tải lại khi đổi hoặc bấm "Làm mới". */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
    const c = useBgh(); const a = useAsync<T>();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const load = useCallback(() => a.run(fn), deps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => { load(); }, [load, c.scope.year_id, c.scope.semester, c.tick]);
    return { ...a, load };
}

export function Loading({ a, h = 260, children }: { a: { data: unknown; error: string; load: () => void }; h?: number; children: ReactNode }) {
    if (a.error) return <ErrorBox message={a.error} onRetry={a.load} />;
    if (!a.data) return <div className={s.stack}><Skeleton h={90} /><Skeleton h={h} /></div>;
    return <>{children}</>;
}

/** Nút xuất CSV có thông báo lỗi. */
export function ExportBtn({ type, params, label = 'Xuất Excel (CSV)' }: { type: string; params?: Record<string, unknown>; label?: string }) {
    const c = useBgh(); const toast = useToast();
    const go = async () => { try { await download(type, { ...c.scope, ...params }, `bao-cao-${type}.csv`); toast('ok', 'Đã tải file CSV (mở được bằng Excel)'); } catch (e) { toast('err', errorMessage(e)); } };
    return <button className={s.btn} onClick={go}><Icon name="download" size={16} />{label}</button>;
}

export function ClassSelect({ value, onChange, grade, all = 'Tất cả lớp' }: { value: number; onChange: (v: number) => void; grade?: number; all?: string }) {
    const c = useBgh();
    const list = c.lk.classes.filter((x) => x.year_id === c.yearId && (!grade || x.grade === grade));
    return <select className={s.input} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Lớp"><option value={0}>{all}</option>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>;
}

export function GradeSelect({ value, onChange }: { value: number; onChange: (v: number) => void }) {
    const c = useBgh();
    return <select className={s.input} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Khối"><option value={0}>Tất cả khối</option>{c.lk.grades.map((g) => <option key={g} value={g}>Khối {g}</option>)}</select>;
}