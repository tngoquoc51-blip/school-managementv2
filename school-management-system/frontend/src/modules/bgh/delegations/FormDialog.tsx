'use client';

import { useMemo, useState } from 'react';
import { Btn, Field, Icon, Toggle } from '../../admin/settings/ui';
import { addDays, dgApi, diffDays, errMsg, fmtD, money, ROLE } from './api';
import { Dialog } from './shared';

export default function FormDialog({ meta, init, onClose, onSaved }: { meta: any; init: any; onClose: () => void; onSaved: (d: any) => void }) {
    const edit = !!init.id;
    const live = edit && init.state === 'active';
    const today = meta.today; const S = meta.settings;
    const [v, setV] = useState<any>(() => ({
        delegator_id: init.delegator_id || meta.me.id || '',
        delegate_id: init.delegate_id || '',
        from_date: init.from_date && edit ? init.from_date : today,
        to_date: init.to_date && edit ? init.to_date : addDays(today, 2),
        reason_code: init.reason_code || 'business',
        note: init.note || '',
        scope_mode: init.scope_mode || 'all',
        scopes: init.scopes || [],
        amount_limit: init.amount_limit ?? '',
        require_report: !!init.require_report,
    }));
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const set = (p: any) => setV((x: any) => ({ ...x, ...p }));

    const staff = useMemo(() => meta.staff.filter((s: any) => s.id !== Number(v.delegator_id) && S.delegate_roles.includes(s.role)), [meta, v.delegator_id, S]);
    const delegators = useMemo(() => meta.staff.filter((s: any) => S.delegator_roles.includes(s.role)), [meta, S]);
    const dgr = meta.staff.find((s: any) => s.id === Number(v.delegator_id));
    const dge = meta.staff.find((s: any) => s.id === Number(v.delegate_id));
    const days = v.from_date && v.to_date ? diffDays(v.from_date, v.to_date) + 1 : 0;
    const tooLong = days > S.max_days; const invalid = days < 1;
    const locked = (c: string) => S.locked_types.includes(c);
    const prefill = (t: any) => set({ reason_code: t.reason_code || 'other', scope_mode: t.scope_mode, scopes: t.types || [], amount_limit: t.amount_limit ?? '', note: t.note || v.note, to_date: addDays(v.from_date, Math.max(1, t.days) - 1) });
    const toggle = (c: string) => set({ scopes: v.scopes.includes(c) ? v.scopes.filter((x: string) => x !== c) : [...v.scopes, c] });

    const save = () => {
        setBusy(true); setErr('');
        const body = { ...v, amount_limit: v.amount_limit === '' ? null : Number(v.amount_limit) };
        (edit ? dgApi.update(init.id, body) : dgApi.create(body)).then(onSaved).catch((e) => setErr(errMsg(e))).finally(() => setBusy(false));
    };

    return (
        <Dialog wide title={edit ? `Sửa ủy quyền ${init.code || ''}` : init.duplicate ? 'Tạo lại ủy quyền' : 'Tạo ủy quyền phê duyệt'}
                sub={edit ? (live ? 'Ủy quyền đang hiệu lực: không đổi được ngày bắt đầu và người nhận.' : 'Ủy quyền chưa bắt đầu: sửa được mọi thông tin.') : 'Chọn người nhận, thời hạn và phạm vi. Hệ thống tự kiểm tra xung đột trước khi lưu.'}
                onClose={onClose} footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="pri" icon="check" busy={busy} disabled={invalid || tooLong} onClick={save}>{edit ? 'Lưu thay đổi' : 'Tạo ủy quyền'}</Btn></>}>
            {err && <div className="st-alert bad"><Icon name="alert" /><div>{err}</div></div>}
            <div className="dg-form">
                <div style={{ display: 'grid', gap: 14 }}>
                    {!edit && meta.templates.length > 0 && (
                        <div className="dg-sec"><h4><Icon name="star" size={15} /> Mẫu nhanh</h4>
                            <div className="dg-tpls">{meta.templates.map((t: any) => <button type="button" key={t.id} className="dg-tpl" onClick={() => prefill(t)}><b>{t.name}</b><small>{t.days} ngày · {t.scope_mode === 'all' ? 'toàn bộ' : `${t.types.length} loại`}</small></button>)}</div></div>)}

                    <div className="dg-sec">
                        <h4><Icon name="user" size={15} /> Người ủy quyền & người nhận</h4>
                        <div className="dg-row2">
                            <Field label="Người ủy quyền">
                                {meta.me.is_manager && !edit ? (
                                    <select className="st-in" value={v.delegator_id} onChange={(e) => set({ delegator_id: e.target.value })}><option value="">— chọn —</option>{delegators.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({ROLE[s.role] || s.role})</option>)}</select>
                                ) : <input className="st-in" readOnly value={dgr ? `${dgr.name} (${ROLE[dgr.role] || dgr.role})` : init.delegator_name || meta.me.name} />}
                            </Field>
                            <Field label="Người được ủy quyền *">
                                <select className="st-in" disabled={live} value={v.delegate_id} onChange={(e) => set({ delegate_id: e.target.value })}><option value="">— chọn người nhận —</option>
                                    {staff.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({ROLE[s.role] || s.role})</option>)}</select>
                            </Field>
                        </div>
                    </div>

                    <div className="dg-sec">
                        <h4><Icon name="calendar" size={15} /> Thời hạn</h4>
                        <div className="dg-row2">
                            <Field label="Từ ngày *"><input type="date" className="st-in" disabled={live} min={edit ? undefined : today} value={v.from_date} onChange={(e) => set({ from_date: e.target.value })} /></Field>
                            <Field label="Đến ngày *" error={tooLong ? `Tối đa ${S.max_days} ngày` : invalid ? 'Ngày kết thúc phải sau ngày bắt đầu' : undefined}><input type="date" className="st-in" min={v.from_date} value={v.to_date} onChange={(e) => set({ to_date: e.target.value })} /></Field>
                        </div>
                        <div className="dg-quick">{[1, 3, 5, 7, 14, 30].filter((n) => n <= S.max_days).map((n) => <button key={n} type="button" onClick={() => set({ to_date: addDays(v.from_date, n - 1) })}>{n} ngày</button>)}</div>
                        <div className="dg-row2">
                            <Field label="Lý do"><select className="st-in" value={v.reason_code} onChange={(e) => set({ reason_code: e.target.value })}>{Object.entries(meta.reasons).map(([k, l]) => <option key={k} value={k}>{l as string}</option>)}</select></Field>
                            <Field label={`Nội dung / ghi chú${S.require_reason ? ' *' : ''}`}><input className="st-in" maxLength={255} value={v.note} onChange={(e) => set({ note: e.target.value })} placeholder="Ví dụ: Đi công tác Sở GD&ĐT" /></Field>
                        </div>
                    </div>

                    <div className="dg-sec">
                        <h4><Icon name="shield" size={15} /> Phạm vi phê duyệt</h4>
                        <div className="dg-seg" style={{ width: 'fit-content' }}>
                            <button type="button" className={v.scope_mode === 'all' ? 'on' : ''} onClick={() => set({ scope_mode: 'all' })}>Toàn bộ phê duyệt</button>
                            <button type="button" className={v.scope_mode === 'types' ? 'on' : ''} onClick={() => set({ scope_mode: 'types' })}>Chọn loại hồ sơ</button>
                        </div>
                        {v.scope_mode === 'types' ? (
                            <>
                                <div className="dg-types">{meta.types.filter((t: any) => t.is_active).map((t: any) => { const on = v.scopes.includes(t.code); const off = locked(t.code); return (
                                    <button type="button" key={t.code} className={`dg-type ${on ? 'on' : ''} ${off ? 'off' : ''}`} disabled={off} onClick={() => toggle(t.code)}>
                                        <span className="ck">{on && <Icon name="check" size={12} />}</span><span><b>{t.name}</b><small>{off ? 'Quy tắc trường: không được ủy quyền' : `Cấp duyệt: ${ROLE[t.approver_role] || t.approver_role} · SLA ${t.sla_hours}h`}</small></span></button>); })}</div>
                                <div className="dg-quick"><button type="button" onClick={() => set({ scopes: meta.types.filter((t: any) => t.is_active && !locked(t.code)).map((t: any) => t.code) })}>Chọn tất cả</button><button type="button" onClick={() => set({ scopes: [] })}>Bỏ chọn</button></div>
                            </>
                        ) : <div className="dg-note">Người nhận được duyệt mọi loại hồ sơ thuộc cấp của người ủy quyền{S.locked_types.length ? `, trừ ${S.locked_types.length} loại bị khóa theo quy tắc` : ''}.</div>}
                        <div className="dg-row2">
                            <Field label="Hạn mức tiền (đ)" hint="Áp dụng cho hồ sơ có số tiền (học phí, chi mua sắm). Để trống = không giới hạn."><input type="number" min={0} step={100000} className="st-in" value={v.amount_limit} onChange={(e) => set({ amount_limit: e.target.value })} placeholder="Không giới hạn" /></Field>
                            <Field label="Báo cáo khi hết hạn"><div style={{ paddingTop: 6 }}><Toggle on={v.require_report} onChange={(x) => set({ require_report: x })} label="Yêu cầu báo cáo" /><span className="dg-note" style={{ marginLeft: 10 }}>{v.require_report ? 'Bên nhận báo cáo lại kết quả' : 'Không yêu cầu'}</span></div></Field>
                        </div>
                    </div>
                </div>

                <aside className="dg-sum">
                    <h4>Tóm tắt</h4>
                    <div className="who"><small>Người ủy quyền</small><b>{dgr?.name || init.delegator_name || '—'}</b></div>
                    <div className="who"><small>Người được ủy quyền</small><b>{dge?.name || '—'}</b></div>
                    <div className="hr" />
                    <div className="big">{invalid ? '—' : days}<span style={{ fontSize: 14, fontWeight: 600, opacity: .8 }}> ngày</span></div>
                    <div style={{ fontSize: 12.5, opacity: .9 }}>{fmtD(v.from_date)} → {fmtD(v.to_date)}</div>
                    <div className="hr" />
                    <ul>
                        <li>{v.scope_mode === 'all' ? 'Toàn bộ phê duyệt' : `${v.scopes.length} loại hồ sơ`}</li>
                        <li>Hạn mức: {money(v.amount_limit === '' ? null : Number(v.amount_limit))}</li>
                        <li>Tự hết hạn và thông báo trước {S.expiry_warn_days} ngày</li>
                        <li>Ghi nhật ký mọi thao tác</li>
                    </ul>
                    {tooLong && <div className="warn">Vượt thời hạn tối đa {S.max_days} ngày.</div>}
                    {v.scope_mode === 'types' && v.scopes.length === 0 && <div className="warn">Chưa chọn loại hồ sơ nào.</div>}
                </aside>
            </div>
        </Dialog>
    );
}