'use client';

import { useState } from 'react';
import { Icon, Modal } from './ui';

export interface Field {
    key: string; label?: string; type?: 'text' | 'date' | 'number' | 'select' | 'textarea' | 'section'; options?: [string, string][]; required?: boolean; full?: boolean;
    placeholder?: string; step?: string; list?: string[]; max?: number;
}
interface Props { title: string; sub?: string; fields: Field[]; initial?: Record<string, string>; ok?: string; wide?: boolean; onClose: () => void; onSubmit: (v: Record<string, string>) => Promise<void> }

/** Hộp thoại nhập liệu dùng chung (cấu hình bằng danh sách trường) – dùng cho hợp đồng, nghỉ phép, chứng chỉ, đánh giá, hồ sơ… */
export default function FieldsModal({ title, sub, fields, initial = {}, ok = 'Lưu', wide, onClose, onSubmit }: Props) {
    const [v, setV] = useState<Record<string, string>>(() => {
        const o: Record<string, string> = {};
        fields.forEach((f) => { if (f.type !== 'section') o[f.key] = initial[f.key] ?? (f.type === 'select' && f.options?.length && f.required ? f.options[0][0] : ''); });
        return o;
    });
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async () => {
        const miss = fields.find((f) => f.required && f.type !== 'section' && !String(v[f.key] ?? '').trim());
        if (miss) return setErr(`Vui lòng nhập: ${miss.label}`);
        setBusy(true); setErr(null);
        try { await onSubmit(v); } catch (e: any) { setErr(e.message || 'Không lưu được'); } finally { setBusy(false); }
    };

    return (
        <Modal wide={wide} title={title} sub={sub} onClose={onClose} foot={<><button className="hr-btn ghost" onClick={onClose}>Hủy</button><button className="hr-btn" disabled={busy} onClick={submit}>{busy ? 'Đang lưu…' : ok}</button></>}>
            {err && <div className="hr-alert err"><Icon n="alert" s={17} />{err}</div>}
            <div className="hr-fs grid2">
                {fields.map((f) => f.type === 'section' ? <h5 key={f.key} className="hr-sec full">{f.label}</h5> : (
                    <label key={f.key} className={`hr-fld${f.full || f.type === 'textarea' ? ' full' : ''}`}>{f.label}{f.required && <em>*</em>}
                        {f.type === 'select' ? (
                            <select value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })}>{!f.required && <option value="">— Chọn —</option>}{f.options?.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                        ) : f.type === 'textarea' ? (
                            <textarea rows={3} value={v[f.key]} maxLength={f.max} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
                        ) : (
                            <input type={f.type ?? 'text'} step={f.step} list={f.list ? `hr-dl-${f.key}` : undefined} value={v[f.key]} maxLength={f.max} placeholder={f.placeholder} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} />
                        )}
                        {f.list && <datalist id={`hr-dl-${f.key}`}>{f.list.map((o) => <option key={o} value={o} />)}</datalist>}
                    </label>
                ))}
            </div>
        </Modal>
    );
}