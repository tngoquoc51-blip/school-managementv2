// Đặt tại: frontend/src/modules/student/subjects/parts/SimulatorTab.tsx
'use client';
import { useEffect, useMemo, useState } from 'react';
import { calcTbm, fmt, needFor, rankOf, tone } from '../format';
import { Card } from '../ui';

const SLIDER = (v: number | null) => (v === null ? 7 : v);

export default function SimulatorTab({ d, sem }: { d: any; sem: number }) {
    const [semV, setSemV] = useState<number>(sem === 1 ? 1 : 2);
    const s = d.semesters[semV - 1];
    const goalSaved = d.goals.find((g: any) => g.semester === semV)?.target;
    const [tx, setTx] = useState<(number | null)[]>([]);
    const [gk, setGk] = useState<number | null>(null);
    const [ck, setCk] = useState<number | null>(null);
    const [target, setTarget] = useState<number>(goalSaved ?? 8);

    useEffect(() => { setTx([0, 1, 2, 3].map((i) => s.tx[i] ?? null)); setGk(s.gk); setCk(s.ck); }, [semV, d]); // eslint-disable-line
    useEffect(() => { if (goalSaved !== undefined) setTarget(goalSaved); }, [goalSaved]);

    const w = d.weights;
    const sim = useMemo(() => calcTbm(tx, gk, ck, w), [tx, gk, ck, w]);
    const real = s.tbm;
    const diff = sim !== null && real !== null ? Math.round((sim - real) * 10) / 10 : null;
    const needCk = needFor(target, tx, gk, null, w, 'ck');
    const needGk = needFor(target, tx, null, ck, w, 'gk');
    const hk1 = d.semesters[0].tbm;
    const needHk2 = hk1 !== null ? Math.max(0, Math.ceil(((3 * (target - 0.05) - hk1) / 2) * 10) / 10) : null;

    const row = (label: string, hint: string, val: number | null, orig: number | null, set: (v: number | null) => void) => (
        <div className="sb-sl" key={label}>
            <div className="sb-sl-h"><span>{label} <small className="sb-meta">{hint}</small></span>
                <span><b className={`sb-score ${tone(val)}`} style={{ fontSize: 20 }}>{val === null ? '—' : val.toFixed(1)}</b>{' '}
                    {orig === null ? <span className="sb-tag w">giả định</span> : <span className="sb-tag g">điểm thật {orig.toFixed(1)}</span>}</span></div>
            <input type="range" min={0} max={10} step={0.1} value={SLIDER(val)} onChange={(e) => set(Number(e.target.value))} aria-label={label} />
            {val !== orig && <button className="sb-btn sm" style={{ justifySelf: 'start' }} onClick={() => set(orig)}>{orig === null ? 'Bỏ giả định' : 'Trả về điểm thật'}</button>}
        </div>
    );

    return (
        <>
            <Card title="Mô phỏng điểm trung bình môn" right={<div className="sb-seg">{[1, 2].map((x) => <button key={x} className={semV === x ? 'on' : ''} onClick={() => setSemV(x)}>Học kỳ {x}</button>)}</div>}>
                <p className="sb-meta" style={{ marginBottom: 12 }}>Kéo thanh trượt để thử “nếu mình được … điểm thì trung bình môn là bao nhiêu”. Đây chỉ là tính thử, không thay đổi điểm thật của bạn.</p>
                <div className="sb-sim">
                    <div className="sb-rows">
                        {[0, 1, 2, 3].map((i) => row(`Thường xuyên ${i + 1}`, `hệ số ${w.tx}`, tx[i] ?? null, s.tx[i] ?? null, (v) => setTx((p) => p.map((x, k) => (k === i ? v : x)))))}
                        {row('Giữa kỳ', `hệ số ${w.gk}`, gk, s.gk, setGk)}
                        {row('Cuối kỳ', `hệ số ${w.ck}`, ck, s.ck, setCk)}
                    </div>
                    <div className="sb-rows" style={{ alignContent: 'start' }}>
                        <div className="sb-big"><span>Điểm trung bình môn (mô phỏng)</span><b>{fmt(sim)}</b><span>{rankOf(sim) ?? '—'}</span></div>
                        <div className="sb-row"><div><b>Điểm thật hiện tại</b><span className="s">{rankOf(real) ?? 'Chưa có'}</span></div><b className={`sb-score ${tone(real)}`} style={{ fontSize: 28 }}>{fmt(real)}</b></div>
                        {diff !== null && <div className={diff >= 0 ? 'sb-ok' : 'sb-err'}>{diff === 0 ? 'Bằng điểm thật.' : diff > 0 ? `Cao hơn điểm thật ${diff.toFixed(1)} điểm.` : `Thấp hơn điểm thật ${Math.abs(diff).toFixed(1)} điểm.`}</div>}
                    </div>
                </div>
            </Card>

            <Card title="Cần bao nhiêu điểm để đạt mục tiêu?">
                <div className="sb-sl" style={{ marginBottom: 12 }}>
                    <div className="sb-sl-h"><span>Mục tiêu trung bình môn học kỳ {semV}</span><b>{target.toFixed(1)} <small className="sb-meta">({rankOf(target)})</small></b></div>
                    <input type="range" min={5} max={10} step={0.1} value={target} onChange={(e) => setTarget(Number(e.target.value))} aria-label="Mục tiêu" />
                </div>
                <div className="sb-rows">
                    <div className="sb-need">
                        Điểm <b>cuối kỳ</b> cần đạt: <b>{needCk! > 10 ? 'không thể (cần trên 10)' : `≥ ${needCk!.toFixed(1)}`}</b> (với các điểm thường xuyên và giữa kỳ đang chọn ở trên).
                        <br />Điểm <b>giữa kỳ</b> cần đạt: <b>{needGk! > 10 ? 'không thể (cần trên 10)' : `≥ ${needGk!.toFixed(1)}`}</b> (nếu giữ nguyên các điểm khác).
                    </div>
                    {needHk2 !== null && <div className="sb-note">Để điểm <b>cả năm ≥ {target.toFixed(1)}</b> khi HK1 là {hk1!.toFixed(1)}, trung bình môn <b>học kỳ 2</b> cần đạt <b>{needHk2 > 10 ? 'trên 10 (không thể)' : `≥ ${needHk2.toFixed(1)}`}</b>.</div>}
                </div>
            </Card>
        </>
    );
}