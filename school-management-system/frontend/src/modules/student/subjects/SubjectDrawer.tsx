// Đặt tại: frontend/src/modules/student/subjects/SubjectDrawer.tsx
'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from './api';
import { SEM_LABEL, fmt, rankTone, subjColor, tone } from './format';
import { Skeleton } from './ui';
import ScoresTab from './parts/ScoresTab';
import SimulatorTab from './parts/SimulatorTab';
import ProgressTab from './parts/ProgressTab';
import StudyTab from './parts/StudyTab';
import PersonalTab from './parts/PersonalTab';
import ReviewTab from './parts/ReviewTab';

type Props = {
    item: any; yearId: number; sem: number;
    notify: (t: 'ok' | 'err' | 'info', s: string) => void;
    onChanged: () => void; onClose: () => void; initialTab?: string;
};

const TABS = [
    { k: 'scores', l: '📊 Điểm số' }, { k: 'sim', l: '🧮 Mô phỏng điểm' }, { k: 'progress', l: '📈 Quá trình' },
    { k: 'study', l: '📚 Học tập' }, { k: 'personal', l: '🎯 Mục tiêu & ghi chú' }, { k: 'review', l: '📝 Xem lại điểm' },
];

export default function SubjectDrawer({ item, yearId, sem, notify, onChanged, onClose, initialTab }: Props) {
    const [d, setD] = useState<any>(null);
    const [err, setErr] = useState('');
    const [tab, setTab] = useState(initialTab ?? 'scores');
    const [tick, setTick] = useState(0);

    useEffect(() => {
        let alive = true;
        sb.detail(item.subject_id, yearId, sem).then((x) => alive && setD(x)).catch((e) => alive && setErr(e.message));
        return () => { alive = false; };
    }, [item.subject_id, yearId, sem, tick]);
    useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);

    const reload = useCallback(() => { setTick((t) => t + 1); onChanged(); }, [onChanged]);
    const color = subjColor(item.color);

    return (
        <>
            <div className="sb-bg" onClick={onClose} />
            <aside className="sb-drawer" role="dialog" aria-label={`Chi tiết môn ${item.name}`}>
                <div className="sb-dh" style={{ ['--c' as any]: color }}>
                    <div>
                        <h2>{item.name}</h2>
                        <p>{item.teacher ? `Giáo viên ${item.teacher}` : 'Chưa có giáo viên'} · {item.periods} tiết/tuần · {SEM_LABEL[sem]}{item.department ? ` · ${item.department}` : ''}</p>
                        <div className="sb-tags" style={{ marginTop: 10 }}>
                            {item.kind === 'pass'
                                ? <span className={`sb-badge ${rankTone(item.assessment)}`}>{item.assessment ?? 'Chưa đánh giá'}</span>
                                : <><span className={`sb-badge ${tone(item.tbm)}`} style={{ fontSize: 14 }}>TBM {fmt(item.tbm)}</span>{item.rank && <span className={`sb-badge ${rankTone(item.rank)}`}>{item.rank}</span>}
                                    {item.class?.rank && <span className="sb-badge mid">Hạng {item.class.rank}/{item.class.n} trong lớp</span>}</>}
                        </div>
                    </div>
                    <button className="sb-x" onClick={onClose} aria-label="Đóng">×</button>
                </div>
                <div className="sb-dtabs" role="tablist">
                    {TABS.map((t) => <button key={t.k} role="tab" aria-selected={tab === t.k} className={`sb-dtab ${tab === t.k ? 'on' : ''}`} onClick={() => setTab(t.k)}>{t.l}</button>)}
                </div>
                <div className="sb-db">
                    {err && <div className="sb-err">{err}</div>}
                    {!d && !err && <Skeleton rows={4} />}
                    {d && tab === 'scores' && <ScoresTab d={d} />}
                    {d && tab === 'sim' && (d.subject.kind === 'pass' ? <div className="sb-card"><div className="sb-empty">Môn đánh giá Đạt / Chưa đạt nên không có mô phỏng điểm.</div></div> : <SimulatorTab d={d} sem={sem} />)}
                    {d && tab === 'progress' && <ProgressTab d={d} />}
                    {d && tab === 'study' && <StudyTab d={d} />}
                    {d && tab === 'personal' && <PersonalTab d={d} sem={sem} yearId={yearId} notify={notify} reload={reload} />}
                    {d && tab === 'review' && <ReviewTab d={d} notify={notify} reload={reload} />}
                </div>
            </aside>
        </>
    );
}