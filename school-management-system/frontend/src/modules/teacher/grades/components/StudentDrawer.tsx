'use client';

import { useEffect, useState } from 'react';
import { errMsg, gradeApi } from '../gradesService';
import type { StudentCard } from '../types';
import { Drawer, Empty, Ic, Skeleton, bandOf, cx, dt, fmt1 } from '../ui';

export default function StudentDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const [d, setD] = useState<StudentCard | null>(null);
    const [err, setErr] = useState('');
    useEffect(() => { let live = true; gradeApi.student(id).then((x) => live && setD(x)).catch((e) => live && setErr(errMsg(e))); return () => { live = false; }; }, [id]);

    const scored = d?.subjects.filter((s) => s.kind === 'score') ?? [];
    const avgOf = (k: '1' | '2' | 'y') => {
        const xs = scored.map((s) => (k === 'y' ? s.year : s.sem[k]?.tbm ?? null)).filter((x): x is number => x !== null);
        return xs.length === scored.length && xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    };

    return (
        <Drawer onClose={onClose} header={<>
            <div className="gr-cls-av" style={{ background: 'rgba(255,255,255,.18)' }}><Ic n="user" s={22} /></div>
            <div><div style={{ fontWeight: 800, fontSize: 17 }}>{d?.student.full_name ?? 'Đang tải…'}</div>
                <div style={{ fontSize: 12.5, opacity: .85 }}>{d ? `${d.student.code} · Lớp ${d.student.class_name}` : ''}</div></div></>}>
            {err && <Empty icon="alert" title="Không xem được hồ sơ" text={err} />}
            {!d && !err && <Skeleton h={90} n={4} />}
            {d && <>
                <div className="gr-stats">
                    {(['1', '2', 'y'] as const).map((k) => <div key={k} className="gr-card gr-stat" style={{ ['--c' as string]: k === 'y' ? '#6d5bf6' : '#1769e0' }}>
                        <small>{k === 'y' ? 'Cả năm' : `ĐTB HK${k}`}</small><strong>{fmt1(avgOf(k))}</strong><em>{d.scope === 'all' ? 'mọi môn tính điểm' : 'các môn bạn dạy'}</em></div>)}
                </div>
                <div className="gr-card" style={{ overflow: 'hidden' }}>
                    <table className="gr-table" style={{ fontSize: 13 }}>
                        <thead><tr><th className="l" style={{ position: 'static' }}>Môn</th><th style={{ position: 'static' }}>HK1</th><th style={{ position: 'static' }}>HK2</th><th style={{ position: 'static' }}>Cả năm</th></tr></thead>
                        <tbody>{d.subjects.map((s) => (
                            <tr key={s.subject_id}><td className="l gr-b">{s.name}</td>
                                {(['1', '2'] as const).map((k) => <td key={k}>{s.kind === 'pass'
                                    ? <span className={cx('gr-chip', s.sem[k]?.assessment === 'Đạt' ? 'ok' : s.sem[k]?.assessment ? 'bad' : 'mute')}>{s.sem[k]?.assessment ?? '–'}</span>
                                    : <span className={cx('gr-cell', `gr-b-${bandOf(s.sem[k]?.tbm)}`)}>{fmt1(s.sem[k]?.tbm)}</span>}</td>)}
                                <td>{s.kind === 'pass' ? '–' : <span className={cx('gr-cell', `gr-b-${bandOf(s.year)}`)}>{fmt1(s.year)}</span>}</td></tr>))}</tbody>
                    </table>
                </div>
                <div className="gr-card gr-pad">
                    <h3 className="gr-h2"><Ic n="history" />Điều chỉnh điểm gần đây</h3>
                    {d.changes.length === 0 ? <p className="gr-muted" style={{ margin: 0 }}>Chưa có điều chỉnh nào được ghi.</p> : d.changes.map((c, i) => (
                        <div key={i} style={{ padding: '9px 0', borderBottom: '1px solid var(--line)', fontSize: 13 }}>
                            <div className="gr-row"><b>{c.subject_name} · HK{c.semester} · {c.column_label}</b><span><span className="gr-chip mute">{c.old_value ?? '–'}</span> → <span className="gr-chip info">{c.new_value ?? '–'}</span></span></div>
                            <div className="gr-sm gr-muted">{c.account_name} · {dt(c.created_at)}{c.reason ? ` · “${c.reason}”` : ''}</div></div>))}
                </div>
                {d.scope === 'mine' && <p className="gr-sm gr-muted" style={{ margin: 0 }}>Bạn chỉ xem được điểm các môn mình dạy. Giáo viên chủ nhiệm xem được toàn bộ.</p>}
            </>}
        </Drawer>
    );
}