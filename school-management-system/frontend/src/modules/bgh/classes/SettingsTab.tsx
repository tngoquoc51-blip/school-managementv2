'use client';
import { useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { Field, Icon, useUI } from './ui';
import type { Settings } from './types';

export default function SettingsTab() {
    const { meta, isPrincipal, refresh, openCreate } = useBc();
    const { toast } = useUI();
    const [s, setS] = useState<Settings>(meta.settings);
    const [busy, setBusy] = useState(false);
    const dirty = JSON.stringify(s) !== JSON.stringify(meta.settings);
    const set = (k: keyof Settings, v: string) => setS((x) => ({ ...x, [k]: Number(v.replace(',', '.')) || 0 }));

    const save = async () => {
        setBusy(true);
        try { await cApi.saveSettings(s); toast('success', 'Đã lưu ngưỡng cảnh báo', 'Áp dụng ngay cho bản đồ lớp học và danh sách lớp.'); window.location.reload(); }
        catch (e) { toast('error', 'Chưa lưu được', errMsg(e)); setBusy(false); }
    };

    return (
        <div className="bc-grid bc-g2">
            <section className="bc-card">
                <h3>Ngưỡng cảnh báo</h3>
                {!isPrincipal && <div className="bc-callout"><Icon n="info" /><div>Chỉ Hiệu trưởng hoặc Quản trị được đổi ngưỡng cảnh báo.</div></div>}
                <div className="bc-form">
                    <Field label="Chuyên cần: cảnh báo dưới (%)"><input className="bc-input" disabled={!isPrincipal} inputMode="decimal" value={s.att_warn} onChange={(e) => set('att_warn', e.target.value)} /></Field>
                    <Field label="Chuyên cần: báo động dưới (%)"><input className="bc-input" disabled={!isPrincipal} inputMode="decimal" value={s.att_bad} onChange={(e) => set('att_bad', e.target.value)} /></Field>
                    <Field label="Điểm TB: cảnh báo dưới"><input className="bc-input" disabled={!isPrincipal} inputMode="decimal" value={s.avg_warn} onChange={(e) => set('avg_warn', e.target.value)} /></Field>
                    <Field label="Điểm TB: báo động dưới"><input className="bc-input" disabled={!isPrincipal} inputMode="decimal" value={s.avg_bad} onChange={(e) => set('avg_bad', e.target.value)} /></Field>
                    <Field label="Điểm vi phạm trong học kỳ: cảnh báo trên"><input className="bc-input" disabled={!isPrincipal} inputMode="numeric" value={s.disc_warn} onChange={(e) => set('disc_warn', e.target.value)} /></Field>
                    <Field label="Sĩ số tối thiểu mong muốn"><input className="bc-input" disabled={!isPrincipal} inputMode="numeric" value={s.min_size} onChange={(e) => set('min_size', e.target.value)} /></Field>
                    <Field label="Nợ phí: cảnh báo khi trên (% học sinh)"><input className="bc-input" disabled={!isPrincipal} inputMode="decimal" value={s.debt_warn_pct} onChange={(e) => set('debt_warn_pct', e.target.value)} /></Field>
                    <Field label="Số ngày tính chuyên cần mặc định"><input className="bc-input" disabled={!isPrincipal} inputMode="numeric" value={s.window_days} onChange={(e) => set('window_days', e.target.value)} /></Field>
                </div>
                {isPrincipal && <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}><button className="bc-btn pri" disabled={!dirty || busy} onClick={save}>Lưu ngưỡng cảnh báo</button></div>}
            </section>
            <section className="bc-stack">
                <div className="bc-card">
                    <h3>Cách tính các chỉ số</h3>
                    <ul className="bc-hist">
                        <li><div><b>Chuyên cần</b><span>Tỷ lệ buổi có mặt (kể cả đi muộn) trong số ngày gần nhất có điểm danh của chính lớp đó. Lớp quá 10 ngày chưa cập nhật điểm danh bị cảnh báo.</span></div></li>
                        <li><div><b>Điểm trung bình</b><span>Trung bình điểm tổng kết môn (tbm) của các học sinh trong học kỳ đang chọn.</span></div></li>
                        <li><div><b>Điểm xếp hạng</b><span>40% điểm học tập (điểm TB × 10) + 35% chuyên cần + 25% nề nếp (100 trừ 2 điểm cho mỗi điểm vi phạm). Chỉ tính khi lớp có đủ điểm và điểm danh.</span></div></li>
                        <li><div><b>Mức cảnh báo</b><span>Báo động: chưa có GVCN, vượt sĩ số, chuyên cần/điểm dưới ngưỡng báo động hoặc cờ mức 3. Cần lưu ý: dưới ngưỡng cảnh báo, vi phạm nhiều, chỉ đạo quá hạn, cờ mức 2. Các nhắc nhẹ (nợ phí, sĩ số thấp) không đổi màu lớp.</span></div></li>
                        <li><div><b>Nợ phí</b><span>Các hóa đơn đã phát hành chưa thanh toán đủ của học sinh trong lớp.</span></div></li>
                    </ul>
                </div>
                <div className="bc-card">
                    <h3>Quản lý lớp</h3>
                    <p className="bc-sub">Tạo lớp mới cho năm học đang xem. Sau khi tạo, vào hồ sơ lớp để phân công giáo viên chủ nhiệm và giáo viên bộ môn, rồi chuyển học sinh vào lớp.</p>
                    <button className="bc-btn pri" onClick={openCreate}><Icon n="plus" /> Thêm lớp mới</button>
                    <button className="bc-btn" style={{ marginLeft: 8 }} onClick={refresh}><Icon n="refresh" /> Tải lại số liệu</button>
                </div>
            </section>
        </div>
    );
}