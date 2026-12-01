'use client';
// Cài đặt Phiếu chi (/accountant/payments/cai-dat) – quy định duyệt, hạn xử lý, cảnh báo ngân sách
import React, { useEffect, useState } from 'react';
import { Btn, Card, ErrorBox, Field, Loading, Switch, fmtMoneyInput, toDigits, useLoad, usePv, useTa, vc, vnd, Settings } from '../_pv';

export default function SettingsPage() {
    const { meta } = usePv(); const { toast, refresh } = useTa(); const { data, err, loading, reload } = useLoad(() => vc<Settings>('settings'), []); const [s, setS] = useState<Settings | null>(null); const [busy, setBusy] = useState(false);
    useEffect(() => { if (data) setS(data); }, [data]);
    if (loading && !s) return <Loading />; if (err || !s) return <ErrorBox msg={err || 'Không có dữ liệu'} retry={reload} />;
    const save = async () => { setBusy(true); try { await vc('settings', { method: 'PUT', body: { settings: s } }); toast('Đã lưu cấu hình phiếu chi.'); reload(); refresh(); } catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(false); } };
    return (
        <div className="ta-page">
            <div className="pv-grid2">
                <Card title="Quy định duyệt chi" sub="Áp dụng cho mọi phiếu chi mới">
                    <Switch on={!!s.allow_self_approve} onChange={(v) => setS({ ...s, allow_self_approve: v ? 1 : 0 })} label="Cho phép người lập tự duyệt" sub="Tắt để bắt buộc “hai người”: người lập khác người duyệt" />
                    <Field label="Mức giá trị lớn (đồng)" hint={`Phiếu từ ${vnd(s.high_amount)} bắt buộc ghi căn cứ khi duyệt`}><input inputMode="numeric" value={fmtMoneyInput(s.high_amount)} onChange={(e) => setS({ ...s, high_amount: toDigits(e.target.value) })} /></Field>
                    <Field label="Hạn xử lý mặc định (ngày)" hint="Tính từ lúc gửi duyệt; quá hạn sẽ hiện cảnh báo đỏ"><input type="number" min={1} max={60} value={s.sla_days} onChange={(e) => setS({ ...s, sla_days: Number(e.target.value) })} /></Field>
                </Card>
                <Card title="Chi tiền & ngân sách">
                    <Field label="Hình thức chi mặc định"><select value={s.default_method} onChange={(e) => setS({ ...s, default_method: e.target.value })}>{Object.entries(meta.methods).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
                    <Switch on={!!s.require_ref} onChange={(v) => setS({ ...s, require_ref: v ? 1 : 0 })} label="Bắt buộc mã giao dịch khi chuyển khoản" sub="Mã giao dịch phải duy nhất, chống chi trùng" />
                    <Field label="Cảnh báo khi dùng ngân sách đạt (%)"><input type="number" min={10} max={100} value={s.budget_warn_percent} onChange={(e) => setS({ ...s, budget_warn_percent: Number(e.target.value) })} /></Field>
                    <Switch on={!!s.block_over_budget} onChange={(v) => setS({ ...s, block_over_budget: v ? 1 : 0 })} label="Chặn duyệt khi vượt ngân sách danh mục" sub="Nếu tắt, hệ thống chỉ cảnh báo" />
                </Card>
            </div>
            <div className="pv-actions"><Btn tone="primary" busy={busy} onClick={save}>Lưu cấu hình</Btn></div>
        </div>
    );
}