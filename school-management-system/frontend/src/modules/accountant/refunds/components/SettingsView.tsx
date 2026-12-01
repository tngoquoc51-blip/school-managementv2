'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/modules/homeroom/awards/components/Toast';
import { Field } from '@/modules/homeroom/awards/components/ui';
import { errMsg, refundApi } from '../refundService';
import type { Ctx, Settings } from '../types';
import R from './ricons';
import { vnd } from './shared';

export default function SettingsView({ ctx }: { ctx: Ctx }) {
    const { meta, refresh, reloadMeta } = ctx;
    const toast = useToast();
    const [s, setS] = useState<Settings>(meta.settings);
    const [saving, setSaving] = useState(false);
    const can = meta.actor.is_approver;
    useEffect(() => setS(meta.settings), [meta.settings]);

    const save = async () => {
        setSaving(true);
        try { await refundApi.saveSettings(s); toast.success('Đã lưu cấu hình hoàn trả'); reloadMeta(); refresh(); }
        catch (e) { toast.error('Không lưu được', errMsg(e)); }
        finally { setSaving(false); }
    };

    const field = (k: keyof Settings, label: string, hint: string, suffix?: string) => (
        <Field label={label} hint={hint}><div className="emu-row"><input type="number" className="emu-input" min={0} disabled={!can} value={s[k]} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} />{suffix && <span className="emu-muted">{suffix}</span>}</div></Field>
    );

    return (
        <div className="emu-page" style={{ maxWidth: 860 }}>
            {!can && <div className="rf-alert"><R name="lock" /> Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị mới được thay đổi cấu hình.</div>}
            <div className="emu-card">
                <div className="emu-card-h"><h3>Quy tắc kiểm soát hoàn trả</h3></div>
                <div className="emu-card-b emu-col" style={{ gap: 18 }}>
                    {field('approval_threshold', 'Ngưỡng cần Ban giám hiệu duyệt (đ)', `Phiếu từ ${vnd(s.approval_threshold)} trở lên chỉ Hiệu trưởng / Phó hiệu trưởng được duyệt. Dưới mức này kế toán khác người lập có thể duyệt.`, 'đ')}
                    {field('max_single_refund', 'Trần một phiếu hoàn trả (đ)', 'Không cho lập phiếu vượt mức này, hãy tách nhỏ để dễ kiểm soát.', 'đ')}
                    {field('evidence_required_over', 'Bắt buộc ghi minh chứng từ mức (đ)', 'Phiếu từ mức này bắt buộc nhập số biên lai, văn bản xin hoàn hoặc quyết định.', 'đ')}
                    {field('sla_days', 'Thời hạn xử lý phiếu chờ duyệt', 'Quá số ngày này, phiếu bị đánh dấu quá hạn và hiện cảnh báo ở Tổng quan.', 'ngày')}
                    <div><button className="emu-btn primary" disabled={!can || saving} onClick={save}><R name="save" size={15} /> {saving ? 'Đang lưu…' : 'Lưu cấu hình'}</button></div>
                </div>
            </div>
            <div className="emu-card">
                <div className="emu-card-h"><h3>Nguyên tắc nghiệp vụ đang áp dụng</h3></div>
                <div className="emu-card-b emu-col" style={{ gap: 10, fontSize: 13.5 }}>
                    {['Người lập phiếu không được tự duyệt phiếu của mình (trừ Quản trị hệ thống).',
                        'Chỉ hoàn được phần nộp thừa của hóa đơn (đã nộp − phải nộp − đã hoàn), hoặc số dư ví khả dụng.',
                        'Hình thức chi ví: cộng tiền vào ví học sinh và ghi giao dịch. Bù trừ: tạo phiếu thu vào hóa đơn còn nợ.',
                        'Chi tiền kiểm tra lại số dư/nộp thừa tại thời điểm chi và ghi sổ trong một giao dịch, tránh chi trùng.',
                        'Mọi thao tác (lập, gửi, duyệt, từ chối, chi, hủy) đều được lưu vết trong dòng thời gian của phiếu.'].map((t) => <div key={t} className="emu-row" style={{ alignItems: 'flex-start' }}><R name="check" size={16} className="emu-pos" /><span>{t}</span></div>)}
                </div>
            </div>
        </div>
    );
}