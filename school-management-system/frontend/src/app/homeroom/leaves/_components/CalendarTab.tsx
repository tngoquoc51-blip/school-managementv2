'use client';
import { useState } from 'react';
import { fmtDate, useGet } from '../_lib/lv';

const shift = (m: string, n: number) => { const d = new Date(`${m}-01T00:00:00`); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

export default function CalendarTab({ tick }: { tick: number }) {
    const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
    const [sel, setSel] = useState<string | null>(null);
    const { data, err, loading } = useGet<{ month: string; days: { date: string; approved: any[]; pending: any[] }[] }>('calendar', { month }, tick);
    const days = data?.days ?? [];
    const lead = days.length ? (new Date(`${days[0].date}T00:00:00`).getDay() + 6) % 7 : 0; // thứ 2 là cột đầu
    const today = new Date().toISOString().slice(0, 10);
    const cur = days.find((d) => d.date === sel);
    return (
        <div className="lv-card">
            <div className="lv-bar"><button className="lv-btn" onClick={() => setMonth(shift(month, -1))}>‹</button><b style={{ fontSize: 16 }}>Tháng {month.slice(5)}/{month.slice(0, 4)}</b><button className="lv-btn" onClick={() => setMonth(shift(month, 1))}>›</button>
                <button className="lv-btn sm" onClick={() => setMonth(new Date().toISOString().slice(0, 7))}>Hôm nay</button><span className="lv-grow" /><span style={{ fontSize: 12, color: '#64748b' }}><b style={{ color: '#047857' }}>●</b> đã duyệt &nbsp; <b style={{ color: '#b45309' }}>●</b> chờ duyệt</span></div>
            {err && <div className="lv-note b">{err}</div>}
            <div className="lv-cal">{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((h) => <div className="h" key={h}>{h}</div>)}
                {Array.from({ length: lead }).map((_, i) => <div key={`o${i}`} className="lv-day off" />)}
                {days.map((d) => (
                    <div key={d.date} className={`lv-day ${d.date === today ? 'today' : ''} ${sel === d.date ? 'on' : ''}`} onClick={() => setSel(d.date === sel ? null : d.date)}>
                        <b>{Number(d.date.slice(8))}</b>{d.approved.length > 0 && <span className="a">{d.approved.length} nghỉ</span>}{d.pending.length > 0 && <div className="p">{d.pending.length} chờ duyệt</div>}
                    </div>))}</div>
            {loading && !data && <div className="lv-empty">Đang tải…</div>}
            {cur && (
                <div style={{ marginTop: 16 }}><h3 className="lv-h3">Ngày {fmtDate(cur.date)}</h3>
                    {!cur.approved.length && !cur.pending.length ? <span style={{ color: '#64748b' }}>Không có học sinh nghỉ.</span> : <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {cur.approved.map((s: any) => <span key={`a${s.id}`} className="lv-pill green">{s.name}</span>)}{cur.pending.map((s: any) => <span key={`p${s.id}`} className="lv-pill amber">{s.name} (chờ duyệt)</span>)}</div>}</div>)}
        </div>
    );
}