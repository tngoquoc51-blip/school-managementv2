'use client';

import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { PlError } from './http';

interface Res<T> { data: T; meta?: Record<string, any> }

/** Tải dữ liệu một báo cáo; tự bỏ kết quả cũ khi bộ lọc đổi nhanh, có trạng thái loading/error/reload. */
export function useReport<T>(loader: () => Promise<Res<T>>, deps: DependencyList, enabled = true) {
    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(enabled);
    const [error, setError] = useState<string | null>(null);
    const [warnings, setWarnings] = useState<string[]>([]);
    const seq = useRef(0);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const run = useCallback(async () => {
        const id = ++seq.current;
        setLoading(true);
        setError(null);
        try {
            const res = await loader();
            if (id !== seq.current) return;
            setData(res.data);
            setWarnings((res.meta?.warnings as string[]) || []);
        } catch (e) {
            if (id !== seq.current) return;
            setError(e instanceof PlError || e instanceof Error ? e.message : 'Không tải được dữ liệu.');
        } finally {
            if (id === seq.current) setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    useEffect(() => {
        if (enabled) run();
    }, [run, enabled]);

    return { data, loading, error, warnings, reload: run, setData };
}