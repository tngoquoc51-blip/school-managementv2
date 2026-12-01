'use client';
import { useCallback, useEffect, useState } from 'react';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { fmtDate, money, pct } from './format';
import { Bar, CampaignBadge, Empty, Field, Icon, Modal, Seg, Skeleton, useUI } from './ui';
import type { Campaign } from './types';

type Form = {
    id?: number; school_year_id: number; name: string; months: number; card_from: string; card_to: string;
    open_date: string; close_date: string; note: string; use_current_rate: boolean;
};

const addMonths = (d: string, m: number) => {
    if (!d) return '';
    const x = new Date(d + 'T00:00:00'); x.setMonth(x.getMonth() + m); x.setDate(x.getDate() - 1);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

export default function CampaignsTab() {
    const { meta, campaign, tick, refresh, reloadCampaigns, selectCampaign, canWrite, go } = useBh();
    const { toast, confirm } = useUI();
    const [list, setList] = useState<Campaign[] | null>(null);
    const [form, setForm] = useState<Form | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => bApi.campaigns().then(setList).catch((e) => toast('error', 'Không tải được danh sách đợt', errMsg(e))), [toast]);
    useEffect(() => { load(); }, [load, tick]);

    const newForm = (): Form => {
        const y = meta.years.find((x) => x.id === meta.current_year_id) || meta.years[0];
        return {
            school_year_id: y.id, name: `Bảo hiểm y tế học sinh năm học ${y.label}`, months: meta.settings.default_months || 12,
            card_from: y.start_date, card_to: addMonths(y.start_date, meta.settings.default_months || 12), open_date: y.start_date,
            close_date: '', note: '', use_current_rate: false,
        };
    };

    const edit = (c: Campaign) => setForm({
        id: c.id, school_year_id: c.school_year_id, name: c.name, months: c.months, card_from: c.card_from || '', card_to: c.card_to || '',
        open_date: c.open_date || '', close_date: c.close_date || '', note: c.note || '', use_current_rate: false,
    });

    const save = async () => {
        if (!form) return;
        setBusy(true);
        try {
            const { id, ...body } = form;
            const r = await bApi.saveCampaign({ ...body, card_from: body.card_from || null, card_to: body.card_to || null, open_date: body.open_date || null, close_date: body.close_date || null }, id);
            toast('success', id ? 'Đã lưu đợt tham gia' : 'Đã tạo đợt tham gia', id ? undefined : `Mã đợt ${r.code}. Bước tiếp theo: tạo hồ sơ cho học sinh.`);
            setForm(null);
            await reloadCampaigns(); await load();
            if (!id) selectCampaign(r.id);
            refresh();
        } catch (e) { toast('error', 'Chưa lưu được', errMsg(e)); } finally { setBusy(false); }
    };

    const generate = async (c: Campaign) => {
        const ok = await confirm({
            title: 'Tạo hồ sơ BHYT cho học sinh', okText: 'Tạo hồ sơ',
            message: `Hệ thống sẽ tạo hồ sơ cho toàn bộ học sinh đang học năm học ${c.year_label}. Học sinh có hóa đơn đầu năm chứa khoản BHYT được đặt là "đóng qua trường"; học sinh thuộc diện miễn giảm được gán nhóm đối tượng tương ứng. Học sinh đã có hồ sơ sẽ được giữ nguyên.`,
        });
        if (!ok.ok) return;
        try {
            const r = await bApi.generate(c.id);
            toast('success', `Đã tạo ${r.created} hồ sơ`, `${r.withInvoice} em có khoản BHYT trong hóa đơn, ${r.withGroup} em được gán nhóm đối tượng theo diện miễn giảm.`);
            await reloadCampaigns(); await load(); refresh();
        } catch (e) { toast('error', 'Không tạo được hồ sơ', errMsg(e)); }
    };

    const setStatus = async (c: Campaign, status: 'draft' | 'open' | 'closed') => {
        const texts = {
            open: { t: 'Mở thu BHYT', m: 'Sau khi mở, kế toán có thể lập phiếu thu BHYT cho học sinh trong đợt này.', ok: 'Mở thu' },
            closed: { t: 'Chốt đợt BHYT', m: 'Sau khi chốt, không thể lập thêm phiếu thu cho đợt này. Bạn vẫn có thể lập bảng kê và nhập thẻ. Có thể mở lại khi cần.', ok: 'Chốt đợt' },
            draft: { t: 'Chuyển về nháp', m: 'Đợt sẽ ngừng thu cho đến khi mở lại.', ok: 'Chuyển về nháp' },
        }[status];
        const ok = await confirm({ title: texts.t, message: texts.m, okText: texts.ok, danger: status === 'closed' });
        if (!ok.ok) return;
        try { await bApi.setStatus(c.id, status); toast('success', 'Đã cập nhật trạng thái đợt'); await reloadCampaigns(); await load(); refresh(); }
        catch (e) { toast('error', 'Chưa đổi được trạng thái', errMsg(e)); }
    };

    const recalc = async (c: Campaign) => {
        const ok = await confirm({ title: 'Tính lại mức đóng', message: 'Tính lại số tiền phải đóng của mọi hồ sơ "đóng qua trường" theo số tháng, mức lương cơ sở và nhóm đối tượng hiện tại của đợt.', okText: 'Tính lại' });
        if (!ok.ok) return;
        try { const r = await bApi.recalc(c.id); toast('success', 'Đã tính lại mức đóng', `${r.changed} hồ sơ thay đổi số tiền.`); await load(); refresh(); }
        catch (e) { toast('error', 'Chưa tính lại được', errMsg(e)); }
    };

    if (!list) return <div className="bh-card"><Skeleton rows={5} /></div>;

    const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
    const group70 = meta.groups.find((g) => g.code === 'HSSV');
    const monthly = Math.round(meta.settings.base_salary * meta.settings.rate_percent / 100);

    return (
        <div className="bh-stack">
            <div className="bh-bar2" style={{ marginBottom: 0 }}>
                <span className="bh-sub" style={{ flex: 1 }}>Mỗi năm học thường có một đợt chính (đầu năm) và có thể có đợt bổ sung cho học sinh mới chuyển đến.</span>
                {canWrite && <button className="bh-btn pri" onClick={() => setForm(newForm())}><Icon n="plus" /> Tạo đợt mới</button>}
            </div>

            {list.length === 0 ? (
                <div className="bh-card"><Empty icon="shield" title="Chưa có đợt tham gia BHYT nào" hint="Tạo đợt để bắt đầu: chọn năm học, số tháng thẻ và thời hạn thẻ." action={canWrite ? <button className="bh-btn pri" onClick={() => setForm(newForm())}><Icon n="plus" /> Tạo đợt đầu tiên</button> : undefined} /></div>
            ) : (
                <div className="bh-camps">
                    {list.map((c) => (
                        <article key={c.id} className={`bh-card bh-camp${campaign?.id === c.id ? ' cur' : ''}`}>
                            <header>
                                <div><h3>{c.name}</h3><span className="bh-sub"><span className="bh-code">{c.code}</span> · Năm học {c.year_label} · Thẻ {c.months} tháng</span></div>
                                <CampaignBadge s={c.status} />
                            </header>
                            <div className="meta">
                                <div><span>Hồ sơ</span><b>{c.total.toLocaleString('vi-VN')}</b></div>
                                <div><span>Đóng qua trường</span><b>{c.school.toLocaleString('vi-VN')}</b></div>
                                <div><span>Có thẻ nguồn khác</span><b>{c.other.toLocaleString('vi-VN')}</b></div>
                                <div><span>Hiệu lực thẻ</span><b>{fmtDate(c.card_from)} – {fmtDate(c.card_to)}</b></div>
                                <div><span>Thu từ – đến</span><b>{fmtDate(c.open_date)} – {fmtDate(c.close_date)}</b></div>
                                <div><span>Mức đóng/tháng</span><b>{money(c.monthly_full)}</b></div>
                            </div>
                            {c.total > 0 && <div><div className="bh-sub" style={{ marginBottom: 5 }}>Phải thu {money(c.expected)} · {c.pending} em chưa quyết định</div><Bar value={pct(c.school, c.total)} /></div>}
                            {c.note && <p className="bh-sub" style={{ margin: 0 }}>{c.note}</p>}
                            <div className="acts">
                                {campaign?.id !== c.id && <button className="bh-btn sm" onClick={() => { selectCampaign(c.id); go('overview'); }}><Icon n="grid" /> Xem đợt này</button>}
                                {canWrite && c.total === 0 && <button className="bh-btn sm pri" onClick={() => generate(c)}><Icon n="users" /> Tạo hồ sơ học sinh</button>}
                                {canWrite && c.status === 'draft' && c.total > 0 && <button className="bh-btn sm pri" onClick={() => setStatus(c, 'open')}>Mở thu</button>}
                                {canWrite && c.status === 'open' && <button className="bh-btn sm" onClick={() => setStatus(c, 'closed')}>Chốt đợt</button>}
                                {canWrite && c.status === 'closed' && <button className="bh-btn sm" onClick={() => setStatus(c, 'open')}>Mở lại</button>}
                                {canWrite && c.total > 0 && <button className="bh-btn sm" onClick={() => generate(c)} title="Thêm hồ sơ cho học sinh mới chuyển đến"><Icon n="plus" /> Bổ sung HS mới</button>}
                                {canWrite && c.total > 0 && <button className="bh-btn sm" onClick={() => recalc(c)}><Icon n="refresh" /> Tính lại mức đóng</button>}
                                {canWrite && <button className="bh-btn sm" onClick={() => edit(c)}><Icon n="edit" /> Sửa</button>}
                            </div>
                        </article>
                    ))}
                </div>
            )}

            {form && (
                <Modal title={form.id ? 'Sửa đợt tham gia BHYT' : 'Tạo đợt tham gia BHYT'} onClose={() => setForm(null)} size="lg"
                       footer={<><button className="bh-btn" onClick={() => setForm(null)}>Hủy bỏ</button><button className="bh-btn pri" disabled={busy || form.name.trim().length < 3} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu đợt'}</button></>}>
                    <div className="bh-form">
                        <Field label="Năm học *"><select className="bh-sel" value={form.school_year_id} disabled={!!form.id} onChange={(e) => set('school_year_id', Number(e.target.value))}>{meta.years.map((y) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? ' (hiện tại)' : ''}</option>)}</select></Field>
                        <Field label="Số tháng thẻ *">
                            <Seg value={String(form.months)} label="Số tháng" options={[3, 6, 9, 12].map((m) => ({ v: String(m), label: `${m} tháng` }))}
                                 onChange={(v) => { const m = Number(v); setForm((f) => (f ? { ...f, months: m, card_to: addMonths(f.card_from, m) } : f)); }} />
                        </Field>
                        <Field label="Tên đợt *" full><input className="bh-input" value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
                        <Field label="Thẻ có giá trị từ" hint="Thường là ngày đầu tháng bắt đầu năm học."><input type="date" className="bh-input" value={form.card_from} onChange={(e) => setForm((f) => (f ? { ...f, card_from: e.target.value, card_to: addMonths(e.target.value, f.months) } : f))} /></Field>
                        <Field label="Thẻ có giá trị đến"><input type="date" className="bh-input" value={form.card_to} onChange={(e) => set('card_to', e.target.value)} /></Field>
                        <Field label="Bắt đầu thu"><input type="date" className="bh-input" value={form.open_date} onChange={(e) => set('open_date', e.target.value)} /></Field>
                        <Field label="Hạn chót thu"><input type="date" className="bh-input" value={form.close_date} onChange={(e) => set('close_date', e.target.value)} /></Field>
                        <Field label="Ghi chú" full><input className="bh-input" value={form.note} maxLength={255} onChange={(e) => set('note', e.target.value)} /></Field>
                        {form.id && (
                            <label className="bh-f full" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                <input type="checkbox" checked={form.use_current_rate} onChange={(e) => set('use_current_rate', e.target.checked)} />
                                <span>Áp dụng lại lương cơ sở và tỷ lệ đóng đang cấu hình ({money(meta.settings.base_salary)}, {meta.settings.rate_percent}%) cho đợt này</span>
                            </label>
                        )}
                    </div>
                    <div className="bh-formula" style={{ marginTop: 16 }}>
                        <span>Cách tính mức đóng (theo cấu hình hiện tại)</span>
                        <span>{money(meta.settings.base_salary)} × {meta.settings.rate_percent}% = <b>{money(monthly)}</b> mỗi tháng</span>
                        <span>Học sinh phổ thông ({group70?.student_pay_percent ?? 70}%) đóng <b>{money(Math.round(monthly * form.months * (group70?.student_pay_percent ?? 70) / 100))}</b> cho {form.months} tháng.</span>
                    </div>
                </Modal>
            )}
        </div>
    );
}