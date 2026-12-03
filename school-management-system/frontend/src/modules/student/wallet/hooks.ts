'use client';

import { DependencyList, useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from './api';

export function useLoad<T>(fn: () => Promise<T>, deps: DependencyList) {
    const [data, setData] = useState<T | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const alive = useRef(0);
    const run = useCallback(() => {
        const id = ++alive.current;
        setLoading(true); setErr(null);
        fn().then((d) => { if (id === alive.current) setData(d); })
            .catch((e) => { if (id === alive.current) setErr(errorMessage(e)); })
            .finally(() => { if (id === alive.current) setLoading(false); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
    useEffect(() => { run(); return () => { alive.current++; }; }, [run]);
    return { data, err, loading, reload: run, setData };
}