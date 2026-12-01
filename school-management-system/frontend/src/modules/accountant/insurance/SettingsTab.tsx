'use client';
import { useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { WAIVER_KINDS, money } from './format';
import { Empty, Field, Icon, Modal, useUI } from './ui';
import type { Group, Settings } from './types';

export default function SettingsTab() {
    const { meta, canWrite, refresh, reloadMeta } = useBh();
    const { toast } = useUI();
    const [s, setS] = useState<Settings>(meta.settings);
    const [busy, setBusy] = useState(false);
    const [grp, setGrp] = useState<Partial<Group> | null>(null);

    const monthly = Math.round(s.base_salary * s.rate_percent / 100);
    const dirty = JSON.stringify(s) !== JSON.stringify(meta.settings);
    const num = (k: keyof Settings, v: string) => setS((x) => ({ ...x, [k]: Number(v.replace(',', '.')) || 0 }));

    const save = async () => {
        setBusy(true);
        try { await bApi.saveSettings(s); toast('success', 'Đã lưu cấu hình mức đóng', 'Áp dụng cho các đợt tạo mới. Đợt cũ giữ nguyên cho đến khi bạn chọn áp dụng lại trong mục Sửa đợt.'); await reloadMeta(); refresh(); }
        catch (e) { toast('error', 'Chưa lưu được', errMsg(e)); } finally { setBusy(false); }
    };
    const toggle = async (g: Group) => {
        try { await bApi.toggleGroup(g.id); toast('success', g.is_active ? 'Đã tắt nhóm đối tượng' : 'Đã bật nhóm đối tượng', g.label); await reloadMeta(); }
        catch (e) { toast('error', 'Chưa đổi được', errMsg(e)); }
    };
    const saveGroup = async () => {
        if (!grp) return;
        setBusy(true);
        try {
            await bApi.saveGroup({ code: grp.code, label: grp.label, description: grp.description, student_pay_percent: Number(grp.student_pay_percent ?? 100), proof_docs: grp.proof_docs, waiver_kind: grp.waiver_kind || null, sort_order: grp.sort_order ?? 0 }, grp.id);
            toast('success', grp.id ? 'Đã lưu nhóm đối tượng' : 'Đã thêm nhóm đối tượng'); setGrp(null); await reloadMeta();
        } catch (e) { toast('error', 'Chưa lưu được nhóm', errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <div className="bh-stack">
            <div className="bh-grid bh-g2">
                <section className="bh-card">
                    <h3>Tham số tính mức đóng</h3>
                    <div className="bh-form">
                        <Field label="Mức lương cơ sở (₫)"><input className="bh-input" inputMode="numeric" disabled={!canWrite} value={s.base_salary.toLocaleString('vi-VN')} onChange={(e) => num('base_salary', e.target.value.replace(/\D/g, ''))} /></Field>
                        <Field label="Tỷ lệ đóng BHYT (%)"><input className="bh-input" inputMode="decimal" disabled={!canWrite} value={s.rate_percent} onChange={(e) => num('rate_percent', e.target.value)} /></Field>
                        <Field label="Số tháng mặc định"><select className="bh-sel" disabled={!canWrite} value={s.default_months} onChange={(e) => num('default_months', e.target.value)}>{[3, 6, 9, 12].map((m) => <option key={m} value={m}>{m} tháng</option>)}</select></Field>
                        <Field label="Cảnh báo thẻ sắp hết hạn trước (ngày)"><input className="bh-input" inputMode="numeric" disabled={!canWrite} value={s.card_warn_days} onChange={(e) => num('card_warn_days', e.target.value)} /></Field>
                        <Field label="Tỷ lệ nhà trường trích lại (%)" hint="Phần được giữ lại theo quy định/thỏa thuận với BHXH. Để 0 nếu không có." full><input className="bh-input" inputMode="decimal" disabled={!canWrite} value={s.retain_percent} onChange={(e) => num('retain_percent', e.target.value)} /></Field>
                    </div>
                    <div className="bh-formula" style={{ marginTop: 14 }}>
                        <span>{money(s.base_salary)} × {s.rate_percent}% = <b>{money(monthly)}</b> mỗi tháng (mức đầy đủ)</span>
                        {meta.groups.filter((g) => g.is_active).slice(0, 3).map((g) => <span key={g.id}>{g.label}: đóng {g.student_pay_percent}% → <b>{money(Math.round(monthly * 12 * g.student_pay_percent / 100))}</b>/12 tháng</span>)}
                    </div>
                    {canWrite && <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}><button className="bh-btn pri" disabled={!dirty || busy} onClick={save}>Lưu cấu hình</button></div>}
                </section>
                <section className="bh-card">
                    <h3>Liên kết với các chức năng khác</h3>
                    <ul className="bh-hist">
                        <li><div><b>Hóa đơn học phí</b><span>Khoản “BHYT” trong hóa đơn đầu năm được đối chiếu với số phải đóng theo hồ sơ; tiền đã thanh toán hóa đơn được tính vào BHYT theo tỷ lệ.</span></div></li>
                        <li><div><b>Miễn giảm học phí</b><span>Học sinh hộ nghèo, cận nghèo, con người có công được gợi ý nhóm đối tượng tương ứng khi tạo hồ sơ.</span></div></li>
                        <li><div><b>Nhắc nợ phụ huynh</b><span>Nhắc đóng tiền, nhắc đăng ký, nhắc bổ sung thông tin được tạo thành lô nhắc nợ để gửi đi.</span></div></li>
                        <li><div><b>Hồ sơ tài chính học sinh</b><span>Mỗi hồ sơ BHYT có liên kết mở thẳng hồ sơ tài chính của học sinh.</span></div></li>
                        <li><div><b>Thông báo hệ thống</b><span>Mở/chốt đợt, nộp BHXH, nhận thẻ, hủy phiếu thu đều gửi thông báo cho nhân sự.</span></div></li>
                    </ul>
                    <div className="bh-callout warn"><Icon n="info" /><div>Mức lương cơ sở, tỷ lệ đóng và phần ngân sách hỗ trợ có thể thay đổi theo quy định. Nhà trường nên đối chiếu với cơ quan BHXH trước mỗi đợt thu.</div></div>
                </section>
            </div>

            <section className="bh-card flush">
                <div className="hd" style={{ padding: '16px 18px 0' }}><h3>Nhóm đối tượng tham gia</h3>{canWrite && <button className="bh-btn pri sm" onClick={() => setGrp({ student_pay_percent: 100, sort_order: meta.groups.length + 1 })}><Icon n="plus" /> Thêm nhóm</button>}</div>
                {meta.groups.length === 0 ? <Empty icon="users" title="Chưa có nhóm đối tượng" /> : (
                    <div className="bh-tablewrap"><table className="bh-table">
                        <thead><tr><th>Mã</th><th>Nhóm đối tượng</th><th className="bh-num">Học sinh đóng</th><th>Liên kết miễn giảm</th><th>Hồ sơ minh chứng</th><th>Trạng thái</th><th /></tr></thead>
                        <tbody>{meta.groups.map((g) => (
                            <tr key={g.id} style={g.is_active ? undefined : { opacity: 0.55 }}>
                                <td><b className="bh-code">{g.code}</b></td>
                                <td><b>{g.label}</b><div className="bh-sub">{g.description}</div></td>
                                <td className="bh-num"><b>{g.student_pay_percent}%</b></td>
                                <td>{WAIVER_KINDS[g.waiver_kind || ''] || g.waiver_kind}</td>
                                <td className="bh-sub">{g.proof_docs || '—'}</td>
                                <td>{g.is_active ? <span className="bh-chip okc">Đang dùng</span> : <span className="bh-chip expiring">Đã tắt</span>}</td>
                                <td className="bh-num">{canWrite && <><button className="bh-btn sm" onClick={() => setGrp(g)}>Sửa</button> <button className="bh-btn sm" onClick={() => toggle(g)}>{g.is_active ? 'Tắt' : 'Bật'}</button></>}</td>
                            </tr>
                        ))}</tbody>
                    </table></div>
                )}
            </section>

            {grp && (
                <Modal title={grp.id ? 'Sửa nhóm đối tượng' : 'Thêm nhóm đối tượng'} onClose={() => setGrp(null)} footer={<><button className="bh-btn" onClick={() => setGrp(null)}>Hủy bỏ</button><button className="bh-btn pri" disabled={busy || !grp.code || !grp.label} onClick={saveGroup}>Lưu nhóm</button></>}>
                    <div className="bh-form">
                        <Field label="Mã nhóm *"><input className="bh-input" value={grp.code || ''} maxLength={30} onChange={(e) => setGrp({ ...grp, code: e.target.value.toUpperCase() })} /></Field>
                        <Field label="% học sinh phải đóng *" hint="0 = ngân sách/nguồn khác đóng toàn bộ."><input className="bh-input" inputMode="numeric" value={grp.student_pay_percent ?? ''} onChange={(e) => setGrp({ ...grp, student_pay_percent: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) })} /></Field>
                        <Field label="Tên nhóm *" full><input className="bh-input" value={grp.label || ''} maxLength={120} onChange={(e) => setGrp({ ...grp, label: e.target.value })} /></Field>
                        <Field label="Mô tả" full><input className="bh-input" value={grp.description || ''} maxLength={255} onChange={(e) => setGrp({ ...grp, description: e.target.value })} /></Field>
                        <Field label="Gợi ý tự động theo miễn giảm" full><select className="bh-sel" value={grp.waiver_kind || ''} onChange={(e) => setGrp({ ...grp, waiver_kind: e.target.value })}>{Object.entries(WAIVER_KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
                        <Field label="Hồ sơ minh chứng" full><input className="bh-input" value={grp.proof_docs || ''} maxLength={255} onChange={(e) => setGrp({ ...grp, proof_docs: e.target.value })} /></Field>
                    </div>
                </Modal>
            )}
        </div>
    );
}