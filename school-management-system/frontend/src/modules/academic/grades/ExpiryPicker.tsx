'use client';

import { useState } from 'react';

/**
 * Chọn "hạn khóa" KHÔNG dùng lịch/giờ gốc của trình duyệt (lịch gốc bị treo khi nằm trong hộp thoại).
 * value / onChange: chuỗi 'YYYY-MM-DDTHH:mm' (rỗng = không giới hạn).
 * Dùng được ở mọi trang: import ExpiryPicker from '@/modules/academic/grades/ExpiryPicker'
 */
const p2 = (n: number) => String(n).padStart(2, '0');
const toIso = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
const toDmy = (d: Date) => `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}`;
const toHm = (d: Date) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

function parse(dmy: string, hm: string): Date | null {
    const a = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(dmy.trim()); const b = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
    if (!a || !b) return null;
    const d = new Date(+a[3], +a[2] - 1, +a[1], +b[1], +b[2]);
    return d.getFullYear() === +a[3] && d.getMonth() === +a[2] - 1 && d.getDate() === +a[1] && +b[1] < 24 && +b[2] < 60 ? d : null;
}

export default function ExpiryPicker({ value, onChange, label = 'Tự động khóa lúc' }: { value: string; onChange: (v: string) => void; label?: string }) {
    const init = value ? new Date(value) : null;
    const [d, setD] = useState(init && !isNaN(+init) ? toDmy(init) : '');
    const [t, setT] = useState(init && !isNaN(+init) ? toHm(init) : '23:59');

    const apply = (nd: string, nt: string) => { setD(nd); setT(nt); if (!nd.trim()) { onChange(''); return; } const x = parse(nd, nt); onChange(x ? toIso(x) : ''); };
    const plus = (days: number) => { const x = new Date(); x.setDate(x.getDate() + days); apply(toDmy(x), '23:59'); };
    const endMonth = () => { const x = new Date(); const e = new Date(x.getFullYear(), x.getMonth() + 1, 0); apply(toDmy(e), '23:59'); };
    const x = d.trim() ? parse(d, t) : null;
    const bad = d.trim() !== '' && !x;
    const left = x ? Math.ceil((+x - Date.now()) / 86400000) : null;

    const chip = (on: boolean): any => ({ border: `1.5px solid ${on ? '#0b6fc2' : '#dbe5f1'}`, background: on ? 'rgba(11,111,194,.1)' : '#fff', color: on ? '#0b6fc2' : '#0a2540', borderRadius: 12, height: 34, padding: '0 12px', fontWeight: 700, fontSize: 13, cursor: 'pointer' });
    const inp: any = { height: 40, borderRadius: 10, border: `1.5px solid ${bad ? '#d6403a' : '#dbe5f1'}`, padding: '0 12px', fontSize: 14, fontWeight: 600, background: '#fff', color: '#0a2540', width: '100%', boxSizing: 'border-box' };
    return (
        <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: '#6a7d96', textTransform: 'uppercase', letterSpacing: '.04em' }}>{label} <span style={{ fontWeight: 500, textTransform: 'none' }}>(không bắt buộc)</span></div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" style={chip(!d.trim())} onClick={() => apply('', t)}>Không giới hạn</button>
                <button type="button" style={chip(false)} onClick={() => plus(3)}>+3 ngày</button>
                <button type="button" style={chip(false)} onClick={() => plus(7)}>+7 ngày</button>
                <button type="button" style={chip(false)} onClick={() => plus(14)}>+14 ngày</button>
                <button type="button" style={chip(false)} onClick={endMonth}>Hết tháng này</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, color: '#6a7d96' }}>Ngày (dd/mm/yyyy)<input style={inp} inputMode="numeric" placeholder="31/12/2026" value={d} onChange={(e) => apply(e.target.value, t)} /></label>
                <label style={{ display: 'grid', gap: 4, fontSize: 12, color: '#6a7d96' }}>Giờ (hh:mm)<input style={inp} inputMode="numeric" placeholder="23:59" value={t} onChange={(e) => apply(d, e.target.value)} /></label>
            </div>
            <div style={{ fontSize: 13, color: bad ? '#d6403a' : '#0a7a6d', fontWeight: 600 }}>
                {bad ? 'Nhập ngày theo dạng 31/12/2026 và giờ theo dạng 23:59' : x ? `Tự khóa lúc ${toDmy(x)} ${toHm(x)}${left != null && left >= 0 ? ` (còn khoảng ${left} ngày)` : ' — thời điểm này đã qua'}` : 'Không đặt hạn — cổng mở cho đến khi bạn tự khóa'}
            </div>
        </div>
    );
}