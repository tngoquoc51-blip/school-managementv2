'use client';

import { useCallback, useEffect, useState } from 'react';
import { hr } from '../_lib/api';
import { useFeedback } from '../_lib/feedback';
import type { EvalList, Options } from '../_lib/types';
import { RATING_COLOR, RATING_TONE } from '../_lib/util';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';

interface Props { opts: Options; tick: number; onOpen: (id: number) => void; onChanged: () => void }

export default function Evaluations({ opts, tick, onOpen, onChanged }: Props) {
    const { toast, ask } = useFeedback();
    const [year, setYear] = useState(opts.school_year);
    const [term, setTerm] = useState('CN');
    const [rating, setRating] = useState('');
    const [data, setData] = useState<EvalList | null>(null);
    const [scores, setScores] = useState<Record<number, string>>({});
    const [saving, setSaving] = useState<number | null>(null);

    const load = useCallback(() => {
        hr.evaluations({ school_year: year, term, rating }).then(setData).catch((e) => { setData(null); toast({ tone: 'error', title: 'Không tải được đánh giá', text: e.message }); });
    }, [year, term, rating, toast]);
    useEffect(load, [load, tick]);

    const save = async (id: number) => {
        const s = scores[id];
        if (s === undefined || s === '' || Number(s) < 0 || Number(s) > 10) return toast({ tone: 'warn', title: 'Điểm không hợp lệ', text: 'Nhập điểm từ 0 đến 10.' });
        setSaving(id);
        try { await hr.saveEvaluation(id, { school_year: year, term, score: Number(s) }); toast({ tone: 'success', title: 'Đã lưu đánh giá' }); setScores((o) => { const n = { ...o }; delete n[id]; return n; }); load(); onChanged(); }
        catch (e: any) { toast({ tone: 'error', title: 'Không lưu được', text: e.message }); } finally { setSaving(null); }
    };
    const remove = async (id: number, name: string) => {
        if ((await ask({ title: 'Xóa đánh giá này?', text: name, tone: 'danger', ok: 'Xóa' })) === null) return;
        try { await hr.deleteEvaluation(id); toast({ tone: 'success', title: 'Đã xóa đánh giá' }); load(); onChanged(); } catch (e: any) { toast({ tone: 'error', title: 'Không xóa được', text: e.message }); }
    };
    const total = data ? Object.values(data.distribution).reduce((a, b) => a + Number(b), 0) : 0;
    const years = opts.school_years.length ? opts.school_years : [opts.school_year];

    return (
        <div className="hr-eval">
            <div className="hr-card">
                <div className="hr-rooms-bar">
                    <select className="hr-sel" value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y}>{y}</option>)}</select>
                    <div className="hr-seg">{Object.entries(opts.terms).map(([k, l]) => <button key={k} className={term === k ? 'on' : ''} onClick={() => setTerm(k)}>{l}</button>)}</div>
                    <select className="hr-sel" value={rating} onChange={(e) => setRating(e.target.value)}><option value="">Mọi xếp loại</option>{Object.entries(opts.ratings).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    {data && <span className="hr-sum">{total} đã đánh giá · điểm TB <b>{data.avg || '—'}</b> · còn <b>{data.pending.length}</b> chưa đánh giá</span>}
                </div>
                {data && total > 0 && <div className="hr-ratebar pad"><div>{Object.keys(opts.ratings).map((k) => data.distribution[k] ? <i key={k} style={{ flex: data.distribution[k], background: RATING_COLOR[k] }} title={`${opts.ratings[k]}: ${data.distribution[k]}`} /> : null)}</div>
                    <ul className="hr-legend row">{Object.entries(opts.ratings).map(([k, l]) => <li key={k}><i style={{ background: RATING_COLOR[k] }} />{l}<b>{data.distribution[k] ?? 0}</b></li>)}</ul></div>}
            </div>

            <div className="hr-eval-grid">
                <div className="hr-card">
                    <h4 className="hr-h"><span><Icon n="award" s={17} />Đã đánh giá</span><small>{data?.rows.length ?? 0} người</small></h4>
                    {data === null ? <Skel rows={4} h={52} /> : !data.rows.length ? <Empty icon="star" title="Chưa có đánh giá" text="Nhập điểm ở khung bên phải để xếp loại nhanh." /> : (
                        <div className="hr-ev-list">{data.rows.map((e) => (
                            <div key={e.id} className="hr-ev">
                                <button onClick={() => onOpen(e.employee_id)}><Avatar name={e.full_name ?? '?'} size={34} /><span><b>{e.full_name}</b><small>{e.department || e.emp_position}</small></span></button>
                                <div className="hr-ev-score"><b>{e.score ?? '—'}</b><Badge tone={RATING_TONE[e.rating ?? '']}>{opts.ratings[e.rating ?? ''] ?? '—'}</Badge></div>
                                <button className="hr-x sm" onClick={() => remove(e.id, e.full_name ?? '')} aria-label="Xóa"><Icon n="x" s={14} /></button>
                            </div>
                        ))}</div>
                    )}
                </div>
                <div className="hr-card">
                    <h4 className="hr-h"><span><Icon n="task" s={17} />Chưa đánh giá — nhập điểm nhanh</span><small>Enter để lưu</small></h4>
                    {data === null ? <Skel rows={4} h={52} /> : !data.pending.length ? <Empty icon="check" title="Đã đánh giá đủ" text="Mọi nhân sự đang công tác đều có đánh giá kỳ này." /> : (
                        <div className="hr-ev-list">{data.pending.map((p) => (
                            <div key={p.id} className="hr-ev">
                                <button onClick={() => onOpen(p.id)}><Avatar name={p.full_name} size={34} /><span><b>{p.full_name}</b><small>{p.department || p.position}</small></span></button>
                                <input className="hr-score" type="number" min={0} max={10} step={0.1} placeholder="Điểm" value={scores[p.id] ?? ''} onChange={(e) => setScores({ ...scores, [p.id]: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') save(p.id); }} aria-label={`Điểm ${p.full_name}`} />
                                <button className="hr-btn sm" disabled={saving === p.id || !scores[p.id]} onClick={() => save(p.id)}>Lưu</button>
                            </div>
                        ))}</div>
                    )}
                </div>
            </div>
            <p className="hr-note">Xếp loại tự động theo điểm: ≥ {opts.rating_thresholds.excellent} Xuất sắc · ≥ {opts.rating_thresholds.good} Tốt · ≥ {opts.rating_thresholds.fair} Hoàn thành · dưới {opts.rating_thresholds.fair} Không hoàn thành.</p>
        </div>
    );
}