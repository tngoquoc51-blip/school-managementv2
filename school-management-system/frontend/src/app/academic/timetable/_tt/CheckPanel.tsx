'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, cx, Empty, Icon, Ring, Skeleton } from '@/app/teacher/lesson-notes/_components/ui';
import { CheckData, Issue, T, WD } from './lib';

const TYPE: Record<string, string> = { clash: 'Giáo viên trùng giờ', short: 'Thiếu tiết', over: 'Thừa tiết', empty: 'Ô trống', same_day: 'Quá nhiều tiết cùng môn/ngày', gap: 'Tiết trống giữa buổi', overload: 'Giáo viên quá tải' };

export default function CheckPanel({ rk, onGo, onChecked }: { rk: number; onGo: (mode: 'class' | 'teacher', id: number, weekday?: number, period?: number) => void; onChecked?: (n: number) => void }) {
    const [d, setD] = useState<CheckData | null>(null);
    const [err, setErr] = useState('');
    const [sev, setSev] = useState<'all' | 'error' | 'warn' | 'info'>('all');
    const [loading, setLoading] = useState(false);
    const run = useCallback(() => {
        setLoading(true); setErr('');
        T.check().then((r) => { setD(r); onChecked?.(r.counts.error + r.counts.warn); }).catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kiểm tra được.')).finally(() => setLoading(false));
    }, [onChecked]);
    useEffect(() => { run(); }, [run, rk]);

    if (err) return <Empty icon="alert" title="Không kiểm tra được" text={err} action={<Btn icon="refresh" onClick={run}>Thử lại</Btn>} />;
    if (!d) return <Skeleton rows={4} h={70} />;
    const list = d.issues.filter((i) => sev === 'all' || i.severity === sev);
    const go = (i: Issue) => { if (i.teacher_id && !i.class_id) onGo('teacher', i.teacher_id); else if (i.class_id) onGo('class', i.class_id, i.weekday, i.period); };

    return (
        <div className="tt-check">
            <section className="tt-score">
                <Ring value={d.score} size={92} stroke={9} />
                <div><h3>Điểm chất lượng thời khóa biểu</h3>
                    <p>{d.counts.error === 0 ? 'Không có xung đột giáo viên.' : `${d.counts.error} xung đột giáo viên cần xử lý ngay.`} {d.counts.warn} cảnh báo, {d.counts.info} gợi ý.</p></div>
                <Btn icon="refresh" busy={loading} onClick={run}>Kiểm tra lại</Btn>
            </section>
            <div className="gn-toolbar sub">
                {(['all', 'error', 'warn', 'info'] as const).map((k) => (
                    <button key={k} className={cx('gn-pill', sev === k && 'on', k === 'error' && sev === k && 'danger')} onClick={() => setSev(k)}>
                        {k === 'all' ? `Tất cả (${d.issues.length})` : k === 'error' ? `Lỗi (${d.counts.error})` : k === 'warn' ? `Cảnh báo (${d.counts.warn})` : `Gợi ý (${d.counts.info})`}
                    </button>
                ))}
            </div>
            {list.length === 0 ? <Empty icon="check" title="Không có mục nào" text="Thời khóa biểu đang ổn ở nhóm này." /> : (
                <ul className="tt-issues">
                    {list.map((i, k) => (
                        <li key={k} className={`sev-${i.severity}`}>
                            <span className="tt-ic"><Icon n={i.severity === 'error' ? 'alert' : i.severity === 'warn' ? 'flag' : 'info'} s={17} /></span>
                            <div><b>{TYPE[i.type] ?? i.type}</b><p>{i.message}{i.weekday && i.period ? ` (${WD[i.weekday]}, tiết ${i.period})` : ''}</p></div>
                            {(i.class_id || i.teacher_id) && <Btn size="sm" icon="chevR" onClick={() => go(i)}>Đi tới</Btn>}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}