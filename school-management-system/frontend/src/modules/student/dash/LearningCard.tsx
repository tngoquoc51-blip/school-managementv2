'use client';

import { CONDUCT_TONE, RANK_TONE, gradeColor, num } from './format';
import { LineChart, ScoreRow } from './charts';
import { sd } from './api';
import type { SectionProps } from './types';
import { Badge, Drawer, Empty, ErrorBox, Icon, Loading, Progress, useFetch } from './ui';

export function LearningCard({ d, openSubject }: SectionProps) {
    const a = d.academic;
    const list: any[] = a.subjects;
    const name = (id: number) => list.find((s) => s.id === id)?.name;
    const trend = [
        ...a.history.map((h: any) => ({ label: h.label.replace(/\s/g, ''), value: h.avg })),
        { label: 'HK1', value: a.avg1 }, { label: 'HK2', value: a.avg2 },
    ];
    return (
        <div className="sd-card">
            <h2><span>Kết quả học tập của em</span>{a.rank_label && <Badge tone={RANK_TONE[a.rank_label]}>Học lực {a.rank_label}</Badge>}</h2>
            {list.length === 0 ? <Empty icon="book" title="Chưa có điểm">Điểm sẽ hiện khi giáo viên nhập vào sổ điểm.</Empty> : (
                <div className="sd-two" style={{ alignItems: 'start' }}>
                    <div>
                        <div className="sd-grid sd-g4" style={{ gridTemplateColumns: 'repeat(3,1fr)', marginBottom: '.9em' }}>
                            <div><small className="sd-muted">HK1</small><div className="sd-big" style={{ color: gradeColor(a.avg1) }}>{num(a.avg1, 2)}</div></div>
                            <div><small className="sd-muted">HK2</small><div className="sd-big" style={{ color: gradeColor(a.avg2) }}>{num(a.avg2, 2)}</div></div>
                            <div><small className="sd-muted">Cả năm</small><div className="sd-big" style={{ color: gradeColor(a.avg_year) }}>{num(a.avg_year, 2)}</div></div>
                        </div>
                        <div className="sd-chip-row" style={{ marginBottom: '.8em' }}>
                            <span className="sd-chip">Trung bình lớp <b>{num(a.class_avg, 2)}</b></span><span className="sd-chip">Trung bình khối <b>{num(a.grade_avg, 2)}</b></span>
                            {a.delta !== null && <span className="sd-chip" style={{ color: a.delta >= 0 ? 'var(--sd-ok)' : 'var(--sd-bad)' }}>{a.delta >= 0 ? '▲ Tiến bộ' : '▼ Giảm'} {num(Math.abs(a.delta), 2)} điểm (HK1→HK2)</span>}
                            {a.conduct && <span className="sd-chip">Hạnh kiểm: <Badge tone={CONDUCT_TONE[a.conduct.year || a.conduct.hk2 || a.conduct.hk1]}>{a.conduct.year || a.conduct.hk2 || a.conduct.hk1}</Badge></span>}
                        </div>
                        <h3 className="sd-sec-title">Diễn biến điểm trung bình</h3>
                        <LineChart points={trend} />
                        <div className="sd-note" style={{ marginTop: '.8em' }}><Icon name="info" size={18} /><span>
                            {a.strong.length > 0 && <>Môn nổi bật: <b>{a.strong.map(name).join(', ')}</b>. </>}{a.weak.length > 0 && <>Cần cố gắng thêm: <b>{a.weak.map(name).join(', ')}</b>.</>}</span></div>
                    </div>
                    <div>
                        <h3 className="sd-sec-title">Điểm từng môn (vạch đen: trung bình lớp) · bấm để xem chi tiết</h3>
                        <div className="sd-stack" style={{ gap: '.35em' }}>
                            {list.map((s) => <ScoreRow key={s.id} name={s.name} score={s.year} classAvg={s.class_avg} onClick={() => openSubject?.(s.id)} hint={s.rank ? `Hạng ${s.rank}/${s.rank_of} trong lớp` : undefined} />)}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export function SubjectDrawer({ id, onClose }: { id: number; onClose: () => void }) {
    const { data, loading, err, reload } = useFetch(() => sd.subject(id), [id]);
    const Sem = ({ title, s }: { title: string; s: any }) => (
        <div className="sd-card" style={{ boxShadow: 'none' }}>
            <h2><span>{title}</span>{s?.tbm !== null && s?.tbm !== undefined && <b style={{ color: gradeColor(Number(s.tbm)) }}>{num(s.tbm, 1)}</b>}</h2>
            {!s ? <p className="sd-muted" style={{ margin: 0 }}>Chưa có điểm.</p> : (
                <>
                    <dl className="sd-kv"><dt>Điểm thường xuyên</dt><dd>{s.tx.length ? s.tx.join(' · ') : '—'}</dd><dt>Giữa kỳ</dt><dd>{s.gk ?? '—'}</dd><dt>Cuối kỳ</dt><dd>{s.ck ?? '—'}</dd>
                        <dt>Trung bình lớp</dt><dd>{num(s.class_avg, 2)}</dd><dt>Thứ hạng trong lớp</dt><dd>{s.rank ? `${s.rank}/${s.rank_of}` : '—'}</dd><dt>Cao nhất / thấp nhất lớp</dt><dd>{num(s.class_max, 1)} / {num(s.class_min, 1)}</dd></dl>
                    {s.tbm !== null && s.class_avg !== null && <div style={{ marginTop: '.6em' }}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.9em' }}><span>Em</span><b>{num(s.tbm, 1)}</b></div><Progress value={Number(s.tbm) * 10} tone={Number(s.tbm) >= s.class_avg ? 'ok' : 'warn'} /></div>}
                </>
            )}
        </div>
    );
    return (
        <Drawer title={data ? data.subject.name : 'Chi tiết môn học'} sub={data?.teacher ? `Giáo viên: ${data.teacher}` : undefined} onClose={onClose}>
            {err ? <ErrorBox msg={err} retry={reload} /> : loading || !data ? <Loading rows={6} /> : (
                <>
                    <Sem title="Học kỳ 1" s={data.hk1} /><Sem title="Học kỳ 2" s={data.hk2} />
                    <div><h4 className="sd-sec-title">Bài tập gần đây của môn</h4>
                        {data.homework.length === 0 ? <p className="sd-muted">Chưa có bài tập.</p> : <div className="sd-stack">{data.homework.map((h: any) => (
                            <div key={h.id} className="sd-row"><div><b>{h.title}</b><small>Hạn {String(h.due_at).slice(0, 10).split('-').reverse().join('/')}</small></div>
                                {h.sub_status === 'graded' ? <Badge tone="ok">{h.score}/{h.max_score}</Badge> : h.sub_status ? <Badge tone="info">Đã nộp</Badge> : <Badge tone="warn">Chưa nộp</Badge>}</div>
                        ))}</div>}</div>
                </>
            )}
        </Drawer>
    );
}