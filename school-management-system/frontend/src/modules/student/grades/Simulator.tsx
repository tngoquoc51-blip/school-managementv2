'use client';
import React, { useMemo, useState } from 'react';
import { get, post, qs } from './api';
import { Badge, ErrorBox, Empty, SEM_LABEL, Skeleton, fmt, scoreColor, signed, useLoad, useToast } from './ui';

const KEYS = ['tx1', 'tx2', 'tx3', 'tx4', 'gk', 'ck'];

export default function Simulator({ ctx }: { ctx: any }) {
    const toast = useToast();
    const [sem, setSem] = useState<number>(ctx.sem === 2 ? 2 : 1);
    const { data, loading, error, reload } = useLoad(() => get('/grades' + qs({ year_id: ctx.yearId, semester: sem })), [ctx.yearId, sem]);
    const [vals, setVals] = useState<Record<string, string>>({});
    const [res, setRes] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const rows: any[] = (data?.data?.rows || []).filter((r: any) => r.kind === 'score');

    const base = (r: any, k: string) => {
        const h = r['hk' + sem];
        if (k.startsWith('tx')) return h.tx[Number(k[2]) - 1];
        return h[k];
    };
    const changed = useMemo(() => Object.keys(vals).filter((k) => vals[k] !== '' && vals[k] !== undefined).length, [vals]);

    const run = async () => {
        const by: Record<number, any> = {};
        Object.entries(vals as any).forEach(([key, v0]: any) => {
            const v = String(v0 ?? '');
            if (v === '' || v === undefined) return;
            const [sid, f] = key.split(':');
            (by[Number(sid)] = by[Number(sid)] || { subject_id: Number(sid) })[f] = v.replace(',', '.');
        });
        setBusy(true);
        try {
            const r = await post('/simulate', { year_id: ctx.yearId, semester: sem, changes: Object.values(by) });
            setRes(r.data);
            toast('Đã tính xong — kết quả chỉ để tham khảo', 'info');
        } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
    };
    const fillMissing = (v: string) => {
        const n: Record<string, string> = { ...vals };
        rows.forEach((r) => { ['gk', 'ck'].forEach((k) => { if (base(r, k) === null) n[`${r.subject_id}:${k}`] = v; }); });
        setVals(n); setRes(null);
        toast('Đã điền ' + v + ' vào các ô giữa kỳ / cuối kỳ còn trống', 'info');
    };
    const reset = () => { setVals({}); setRes(null); };

    return (
        <div className="sg-grid sg-g21">
            <div className="sg-grid">
                <div className="sg-card">
                    <h3>🧮 Giả lập điểm — "nếu em được … điểm thì sao?"</h3>
                    <div className="sg-muted" style={{ marginBottom: 12 }}>Nhập điểm giả định vào các ô còn trống (ô xanh là bạn đã nhập). Hệ thống tính lại ĐTB, xếp loại và thứ hạng ước tính. Không lưu vào điểm thật.</div>
                    <div className="sg-row">
                        <div className="sg-seg">{[1, 2].map((s) => <button key={s} className={sem === s ? 'on' : ''} onClick={() => { setSem(s); reset(); }}>{SEM_LABEL[s]}</button>)}</div>
                        <span className="sg-muted">Điền nhanh các ô trống:</span>
                        {['6.5', '8.0', '9.0'].map((v) => <button key={v} className="sg-btn sm" onClick={() => fillMissing(v)}>{v}</button>)}
                        <button className="sg-btn sm ghost" onClick={reset}>Xoá giả lập</button>
                    </div>
                </div>
                {loading ? <Skeleton h={360} /> : error ? <ErrorBox msg={error} onRetry={reload} /> : !rows.length ? <Empty title="Chưa có môn để giả lập" /> : (
                    <div className="sg-tablewrap">
                        <table className="sg-table">
                            <thead><tr><th>Môn</th>{['TX1', 'TX2', 'TX3', 'TX4', 'GK', 'CK'].map((h) => <th key={h}>{h}</th>)}<th>TBM thật</th><th>TBM giả lập</th></tr></thead>
                            <tbody>
                            {rows.map((r) => {
                                const s = res?.subjects?.find((x: any) => x.subject_id === r.subject_id);
                                return (
                                    <tr key={r.subject_id}>
                                        <td><div className="sg-sub"><span className="sg-dot" style={{ background: r.color?.startsWith('#') ? r.color : '#0b6fc2' }} />{r.name}</div></td>
                                        {KEYS.map((k, i) => {
                                            const b = base(r, k); const id = r.subject_id + ':' + k; const off = k.startsWith('tx') && i >= r.tx_count;
                                            return (
                                                <td key={k}>{off ? '' : b !== null && b !== undefined ? <b style={{ color: scoreColor(b) }}>{fmt(b)}</b> : (
                                                    <input className={'sg-sim-in' + (vals[id] ? ' chg' : '')} inputMode="decimal" placeholder="—" value={vals[id] || ''}
                                                           onChange={(e) => { setVals({ ...vals, [id]: e.target.value }); }} />)}</td>
                                            );
                                        })}
                                        <td className="sg-tbm" style={{ color: scoreColor(r['hk' + sem].tbm) }}>{fmt(r['hk' + sem].tbm)}</td>
                                        <td className="sg-tbm" style={{ color: s && s.changed ? '#0b6fc2' : '#8aa0b8' }}>{s ? fmt(s.new) : '—'}</td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            <div className="sg-grid" style={{ alignContent: 'start' }}>
                <div className="sg-card">
                    <h3>Kết quả giả lập</h3>
                    <button className="sg-btn primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy || !changed} onClick={run}>
                        {busy ? 'Đang tính…' : changed ? `Tính kết quả (${changed} ô giả định)` : 'Nhập điểm giả định để tính'}
                    </button>
                    {res ? (
                        <div style={{ marginTop: 16 }}>
                            <div className="sg-grid sg-g2">
                                <div className="sg-kpi"><div className="l">ĐTB hiện tại</div><div className="v">{fmt(res.avg_old)}</div></div>
                                <div className="sg-kpi"><div className="l">ĐTB giả lập</div><div className="v" style={{ color: scoreColor(res.avg_new) }}>{fmt(res.avg_new)}</div>
                                    {res.avg_old !== null && res.avg_new !== null ? <div className={'d ' + (res.avg_new >= res.avg_old ? 'sg-up' : 'sg-down')}>{signed(Math.round((res.avg_new - res.avg_old) * 10) / 10)}</div> : null}</div>
                            </div>
                            <div style={{ margin: '10px 0' }}>Xếp loại: <Badge text={res.level_new} /></div>
                            <div style={{ margin: '10px 0' }}>Hạng ước tính: <b>{res.rank_old ?? '—'}</b> → <b style={{ color: '#0b6fc2' }}>{res.rank_new ?? '—'}</b> / {res.class_size}</div>
                            {res.year_avg_new !== null ? <div style={{ margin: '10px 0' }}>ĐTB cả năm dự kiến: <b>{fmt(res.year_avg_new)}</b> <Badge text={res.year_level_new} /></div> : null}
                            <div className="sg-muted" style={{ fontSize: 13 }}>Thứ hạng so với ĐTB hiện tại của các bạn trong lớp; chỉ mang tính tham khảo.</div>
                        </div>
                    ) : <div className="sg-muted" style={{ marginTop: 14 }}>Chưa có kết quả.</div>}
                </div>
                <div className="sg-card"><h3>🔗 Liên kết</h3>
                    <div className="sg-row"><button className="sg-btn sm" onClick={() => ctx.go('goals')}>Mục tiêu</button><button className="sg-btn sm" onClick={() => ctx.go('grades', sem)}>Bảng điểm thật</button></div></div>
            </div>
        </div>
    );
}