'use client';

import { useEffect, useState } from 'react';
import { errMsg, trackApi } from '@/modules/homeroom/progress/service';
import type { IntegrityData, ViewProps } from '@/modules/homeroom/progress/types';
import { Icon, Skeleton } from '@/app/bgh/rewards/ui';

const ST: Record<string, { l: string; icon: string }> = { ok: { l: 'Đạt', icon: 'check' }, warn: { l: 'Cần xem lại', icon: 'alert' }, bad: { l: 'Lỗi dữ liệu', icon: 'x' } };

/** Chứng minh dữ liệu từng học sinh là riêng biệt, không bị trùng hay lẫn với học sinh khác */
export default function Integrity({ classId, rev }: ViewProps) {
    const [d, setD] = useState<IntegrityData | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => {
        setD(null); setErr('');
        trackApi.integrity(classId).then(setD).catch((e) => setErr(errMsg(e)));
    }, [classId, rev]);

    if (err) return <div className="rw-err"><Icon n="alert" />{err}</div>;
    if (!d) return <Skeleton h={320} />;
    const good = d.summary.bad === 0 && d.summary.warn === 0;

    return (
        <div className="rw-stack">
            <section className="pt-hero" style={good ? undefined : { background: 'linear-gradient(120deg, #6b2418, #a8381f)' }}>
                <div><div className="big" style={{ fontSize: 40 }}>{good ? 'Hợp lệ' : 'Cần xem lại'}</div><div className="cap">Kiểm tra {d.students} học sinh · {d.rows.toLocaleString('vi-VN')} dòng điểm</div></div>
                <span className="ln" />
                <div><h2>Dữ liệu theo dõi học lực chỉ thuộc về từng học sinh</h2>
                    <p>Mỗi học sinh một bộ điểm riêng: không có dòng điểm lặp, không hai học sinh nào có bộ điểm giống hệt, điểm luôn gắn đúng lớp và đúng công thức. Giáo viên chủ nhiệm chỉ truy cập được học sinh của lớp mình.</p></div>
                <div className="chips"><div className="chip"><b>{d.summary.ok}</b><span>Đạt</span></div><div className="chip"><b>{d.summary.warn}</b><span>Cần xem lại</span></div><div className="chip"><b>{d.summary.bad}</b><span>Lỗi</span></div></div>
            </section>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {d.checks.map((c) => (
                    <div key={c.key} className={`pt-ck ${c.status}`}>
                        <span className={`pt-lv ${c.status === 'ok' ? 'good' : c.status === 'warn' ? 'warn' : 'bad'}`}><Icon n={ST[c.status].icon} s={14} />{ST[c.status].l}</span>
                        <div style={{ flex: 1 }}>
                            <b>{c.label}</b>{c.count > 0 && <span className="muted"> · {c.count} trường hợp</span>}
                            {c.detail.length > 0 && <ul style={{ margin: '6px 0 0 18px', fontSize: 12.5, lineHeight: 1.6 }}>{c.detail.map((x, i) => <li key={i}>{x}</li>)}</ul>}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}