'use client';

import { useEffect, useState } from 'react';
import { academicContact } from '@/services/academicContact';
import { Icon } from '@/modules/admin/components/ui/Icons';
import { Field, Spinner } from '@/modules/admin/exams/ui';
import { useNotify } from './ui';
import { errMsg } from './lib';
import type { CtCtx } from './lib';

export default function SettingsTab({ ctx }: { ctx: CtCtx }) {
    const notify = useNotify();
    const [s, setS] = useState<{ sla_hours: number | string; signature: string } | null>(null);
    const [err, setErr] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [diag, setDiag] = useState<any[] | null>(null);
    const [running, setRunning] = useState(false);

    useEffect(() => { academicContact.settings().then((r) => setS(r.data)).catch((e) => notify('err', 'Không tải được cài đặt', errMsg(e))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
    const save = async () => {
        if (!s) return;
        setBusy(true); setErr({});
        try { await academicContact.saveSettings({ sla_hours: Number(s.sla_hours), signature: s.signature }); notify('ok', 'Đã lưu cài đặt', 'Áp dụng ngay cho cảnh báo quá hạn và chữ ký trả lời.'); ctx.bump(); }
        catch (e: any) { setErr(e?.errors || {}); notify('err', 'Không lưu được', errMsg(e)); }
        setBusy(false);
    };
    const run = async () => { setRunning(true); setDiag(await academicContact.diagnose()); setRunning(false); };

    return (
        <div className="ex-fadein ex-cols" style={{ alignItems: 'start' }}>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Cam kết phản hồi & chữ ký</h3></div>
                {!s ? <Spinner /> : (
                    <div className="ex-form">
                        <Field label="Thời hạn phản hồi (giờ)" hint={err.sla_hours || 'Tin chưa trả lời quá thời hạn này sẽ bị đánh dấu “Quá hạn” (1–168 giờ).'}><input type="number" className="ex-in" min={1} max={168} value={s.sla_hours} onChange={(e) => setS({ ...s, sla_hours: e.target.value })} /></Field>
                        <Field label="Chữ ký chèn vào cuối mẫu trả lời" hint={err.signature || 'Tối đa 300 ký tự.'}><textarea className="ex-in" maxLength={300} value={s.signature} onChange={(e) => setS({ ...s, signature: e.target.value })} /></Field>
                        <div><button className="ex-btn pri" disabled={busy} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu cài đặt'}</button></div>
                    </div>
                )}
            </div>
            <div className="ex-card">
                <div className="ex-card-h"><h3>Kiểm tra kết nối hệ thống</h3><button className="ex-btn sm pri" disabled={running} onClick={run}><Icon name="history" size={15} />{running ? 'Đang kiểm tra…' : 'Chạy kiểm tra'}</button></div>
                <p style={{ color: 'var(--ex-mut)', marginBottom: 12 }}>Dùng khi trang tải chậm hoặc báo lỗi: kiểm tra backend, đăng nhập Giáo vụ và dữ liệu hộp thư.</p>
                {!diag ? <p style={{ color: 'var(--ex-mut)' }}>Chưa chạy kiểm tra.</p> : <div className="ex-list">{diag.map((x) => <div key={x.name} className={`ct-diag ${x.ok ? 'ok' : 'bad'}`}><span style={{ fontSize: 20 }}>{x.ok ? '✓' : '✕'}</span><div style={{ flex: 1 }}><b>{x.name}</b><small>{x.detail}</small></div><small>{x.ms} ms</small></div>)}</div>}
            </div>
        </div>
    );
}