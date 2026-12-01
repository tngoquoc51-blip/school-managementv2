'use client';

import { useEffect, useState } from 'react';
import { Badge, Btn, Card, Empty, Icon, Modal, Skeleton } from '../../admin/settings/ui';
import { Bars, Donut, Kpi } from '../../admin/reports/charts';
import { levelOf, nf, pct, trApi, TabProps, useData } from './api';

const LV: Record<string, any> = { 'Giỏi': 'ok', 'Khá': 'pri', 'Trung bình': 'warn', 'Yếu': 'bad', 'Kém': 'bad' };
const cls = (v: any, lo = 5, hi = 8) => (v == null ? '' : v < lo ? 'low' : v >= hi ? 'hi' : '');

function Stack({ r }: { r: any }) {
    const t = Math.max(1, r.scored);
    const seg: [number, string][] = [[r.gioi, '#16a34a'], [r.kha, '#0b63ce'], [r.tb, '#f59e0b'], [r.yeu, '#f97316'], [r.kem, '#e11d48']];
    return <div className="tr-stack" title={`Giỏi ${r.gioi} · Khá ${r.kha} · TB ${r.tb} · Yếu ${r.yeu} · Kém ${r.kem}`}>{seg.map(([v, c], i) => <i key={i} style={{ width: `${(v / t) * 100}%`, background: c }} />)}</div>;
}

function Detail({ csId, f, onClose }: { csId: number; f: any; onClose: () => void }) {
    const { data: d, loading, err } = useData(() => trApi.resultDetail(csId, f), [csId]);
    const [q, setQ] = useState(''); const [only, setOnly] = useState('');
    const rows = (d?.students || []).filter((s: any) => (!q || (s.name + s.code).toLowerCase().includes(q.toLowerCase())) && (!only || (only === 'weak' ? s.tbm != null && s.tbm < 5 : only === 'top' ? s.tbm != null && s.tbm >= 8 : s.tbm == null)));
    const sc = (v: any) => <td className={`tr-sc ${cls(v)}`}>{v ?? '—'}</td>;
    return (
        <div className="tr-modal-wide">
            <Modal title={d ? `Bảng điểm lớp ${d.cs.class_name} · ${d.cs.subject_name}` : 'Bảng điểm'} onClose={onClose}
                   footer={<><Btn onClick={onClose}>Đóng</Btn><Btn icon="download" kind="pri" onClick={() => trApi.download('grades', { ...f, cs_id: csId })}>Xuất CSV lớp này</Btn></>}>
                {loading && <Skeleton rows={3} />}
                {err && <div className="st-alert bad"><Icon name="alert" /> {err}</div>}
                {d && (
                    <>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                            <input className="st-in" style={{ maxWidth: 240 }} placeholder="Tìm học sinh…" value={q} onChange={(e) => setQ(e.target.value)} />
                            <select className="st-in" style={{ maxWidth: 220 }} value={only} onChange={(e) => setOnly(e.target.value)}>
                                <option value="">Tất cả học sinh</option><option value="weak">Cần quan tâm (TBM &lt; 5)</option><option value="top">Xuất sắc (TBM ≥ 8)</option><option value="none">Chưa có điểm TBM</option></select>
                            <span className="rp-note" style={{ alignSelf: 'center' }}>{rows.length}/{d.students.length} học sinh</span>
                        </div>
                        <div className="st-tw"><table className="st-table">
                            <thead><tr><th>Học sinh</th><th>TX1</th><th>TX2</th><th>TX3</th><th>TX4</th><th>GK</th><th>CK</th><th>TBM</th><th>Xếp loại</th><th>Vắng</th></tr></thead>
                            <tbody>{rows.map((s: any) => (
                                <tr key={s.id}><td><b>{s.name}</b><div className="rp-note">{s.code}</div></td>{sc(s.tx1)}{sc(s.tx2)}{sc(s.tx3)}{sc(s.tx4)}{sc(s.gk)}{sc(s.ck)}
                                    <td className={`tr-sc ${cls(s.tbm)}`}><b>{s.tbm ?? '—'}</b></td>
                                    <td>{s.level ? <Badge kind={LV[s.level]}>{s.level}</Badge> : '—'}</td>
                                    <td>{s.absent ? <span title={`${s.unexcused} không phép`}>{s.absent}{s.unexcused ? <b style={{ color: 'var(--st-bad)' }}> ({s.unexcused})</b> : ''}</span> : '0'}</td></tr>))}</tbody></table></div>
                        {rows.length === 0 && <Empty text="Không có học sinh phù hợp" />}
                    </>
                )}
            </Modal>
        </div>
    );
}

export default function Results({ f, tick, focus }: TabProps) {
    const { data: d, loading, err } = useData(() => trApi.results(f), [f.year, f.semester, f.teacher_id, tick]);
    const [open, setOpen] = useState<number | null>(null);
    useEffect(() => { if (focus?.cs_id) setOpen(Number(focus.cs_id)); }, [focus]);
    if (loading && !d) return <Skeleton rows={4} />;
    if (err || !d) return <div className="st-alert bad"><Icon name="alert" /> {err || 'Không tải được dữ liệu'}</div>;
    const rows = d.rows;
    if (!rows.length) return <Card><Empty icon="school" text="Chưa có lớp nào được phân công." /></Card>;
    const tot = rows.reduce((a: any, r: any) => ({ g: a.g + r.gioi, k: a.k + r.kha, t: a.t + r.tb, y: a.y + r.yeu, m: a.m + r.kem }), { g: 0, k: 0, t: 0, y: 0, m: 0 });
    const weak = rows.filter((r: any) => r.yeu + r.kem > 0).reduce((a: number, r: any) => a + r.yeu + r.kem, 0);

    return (
        <>
            <div className="rp-kpis">
                <Kpi label="Học sinh có điểm TBM" value={nf(rows.reduce((a: number, r: any) => a + r.scored, 0))} sub={`trên ${nf(rows.reduce((a: number, r: any) => a + r.students, 0))} học sinh`} />
                <Kpi label="Giỏi + Khá" value={nf(tot.g + tot.k)} sub={`${nf(tot.g)} giỏi · ${nf(tot.k)} khá`} color="var(--st-ok)" />
                <Kpi label="Trung bình" value={nf(tot.t)} color="var(--st-warn)" />
                <Kpi label="Yếu + Kém" value={nf(weak)} sub="cần kế hoạch phụ đạo" color="var(--st-bad)" />
            </div>

            <div className="rp-grid2">
                <Card icon="clipboard" title="Phổ điểm TBM" desc="Số học sinh theo từng khoảng điểm"><Bars data={d.hist} height={210} fmt={(v) => nf(v)} color="var(--st-accent)" /></Card>
                <Card icon="award" title="Xếp loại tổng hợp"><Donut data={[{ label: 'Giỏi', value: tot.g }, { label: 'Khá', value: tot.k }, { label: 'Trung bình', value: tot.t }, { label: 'Yếu', value: tot.y }, { label: 'Kém', value: tot.m }]} /></Card>
            </div>

            <Card icon="school" title="Kết quả từng lớp" desc="So sánh với điểm TB toàn trường cùng môn. Bấm một dòng để xem bảng điểm học sinh." flush
                  actions={<Btn icon="download" onClick={() => trApi.download('grades', f)}>Xuất bảng điểm</Btn>}>
                <div className="st-tw"><table className="st-table">
                    <thead><tr><th>Lớp – Môn</th><th>Sĩ số</th><th>Điểm TB</th><th>TB trường</th><th>HK1 → HK2</th><th>Phân bố</th><th>% đạt</th><th>% nhập điểm</th></tr></thead>
                    <tbody>{rows.map((r: any) => {
                        const diff = r.avg != null && r.bench != null ? r.avg - r.bench : null;
                        return (
                            <tr key={r.cs_id} className="rp-click" onClick={() => setOpen(r.cs_id)}>
                                <td><b>{r.class}</b><div className="rp-note">{r.subject} · {levelOf(r.avg)}</div></td><td>{r.students}</td>
                                <td><b className={`tr-sc ${cls(r.avg, 5, 8)}`}>{nf(r.avg, 2)}</b>{diff != null && <small style={{ marginLeft: 6, color: diff >= 0 ? 'var(--st-ok)' : 'var(--st-bad)' }}>{diff >= 0 ? '▲' : '▼'}{nf(Math.abs(diff), 2)}</small>}</td>
                                <td>{nf(r.bench, 2)}</td><td>{nf(r.avg_hk1, 2)} → {nf(r.avg_hk2, 2)}</td>
                                <td><Stack r={r} /></td><td>{pct(r.pass_rate)}</td>
                                <td><Badge kind={r.fill >= 90 ? 'ok' : r.fill >= 70 ? 'warn' : 'bad'}>{r.fill}%</Badge></td></tr>);
                    })}</tbody></table></div>
                <div className="rp-note" style={{ padding: '10px 18px' }}>Phân bố: xanh lá giỏi · xanh dương khá · vàng trung bình · cam yếu · đỏ kém. % nhập điểm tính trên các cột TX1, TX2, GK, CK.</div>
            </Card>
            {open != null && <Detail csId={open} f={f} onClose={() => setOpen(null)} />}
        </>
    );
}