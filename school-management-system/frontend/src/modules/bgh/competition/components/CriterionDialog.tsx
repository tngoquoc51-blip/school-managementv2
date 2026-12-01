'use client';

import { useState } from 'react';
import s from '../../logs/logs.module.css';
import c from '../competition.module.css';
import { useToast } from '../../logs/components/ui';
import { cpApi } from '../api';
import { GROUP, GROUP_KEYS } from '../format';
import type { Criterion, GroupKey } from '../types';
import { Dialog, Field, errText } from './bits';

export default function CriterionDialog({ criterion, onClose, onSaved }: { criterion?: Criterion; onClose: () => void; onSaved: () => void }) {
    const toast = useToast();
    const auto = criterion && criterion.auto_source !== 'none';
    const [code, setCode] = useState(criterion?.code ?? '');
    const [name, setName] = useState(criterion?.name ?? '');
    const [group, setGroup] = useState<GroupKey>(criterion?.group_key ?? 'discipline');
    const [kind, setKind] = useState<'plus' | 'minus'>(criterion?.kind ?? 'minus');
    const [def, setDef] = useState(String(criterion?.default_points ?? -1));
    const [max, setMax] = useState(String(criterion?.max_points ?? 10));
    const [desc, setDesc] = useState(criterion?.description ?? '');
    const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

    const chooseKind = (k: 'plus' | 'minus') => { setKind(k); setDef(k === 'plus' ? '1' : '-1'); };
    const save = async () => {
        setBusy(true); setErr('');
        try {
            const body = { code, name, group_key: group, kind, default_points: Number(def), max_points: Number(max), description: desc, sort: criterion?.sort ?? 100 };
            const res = await cpApi.saveCriterion(criterion?.id ?? null, body);
            toast('ok', res.message || 'Đã lưu');
            onSaved();
        } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
    };

    return (
        <Dialog title={criterion ? `Sửa tiêu chí ${criterion.code}` : 'Thêm tiêu chí thi đua'} onClose={onClose} busy={busy}
                footer={<><button className={s.btn} onClick={onClose} disabled={busy}>Huỷ</button><button className={`${s.btn} ${s.primary}`} onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu tiêu chí'}</button></>}>
            <div className={c.form}>
                {auto && <div className={c.note}>Tiêu chí này được <b>tính tự động</b> từ {criterion!.auto_source === 'attendance' ? 'điểm danh' : 'sổ điểm'}. Tham số tự động chỉnh ở mục Cài đặt; ở đây chỉ chỉnh tên, nhóm và mức tối đa.</div>}
                <div className={c.fg2}>
                    <Field label="Mã tiêu chí" required hint="Chữ và số, ví dụ KL05"><input className={c.input} value={code} maxLength={20} disabled={!!criterion} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
                    <Field label="Nhóm" required>
                        <select className={c.input} value={group} onChange={(e) => setGroup(e.target.value as GroupKey)}>{GROUP_KEYS.map((g) => <option key={g} value={g}>{GROUP[g].label}</option>)}</select>
                    </Field>
                </div>
                <Field label="Tên tiêu chí" required><input className={c.input} value={name} maxLength={160} onChange={(e) => setName(e.target.value)} /></Field>
                {!auto && (
                    <>
                        <Field label="Loại">
                            <div className={c.chipPick}>
                                <button type="button" className={`${c.chipBtn} ${kind === 'plus' ? c.on : ''}`} onClick={() => chooseKind('plus')} disabled={!!criterion && criterion.used > 0}>Cộng điểm</button>
                                <button type="button" className={`${c.chipBtn} ${kind === 'minus' ? c.on : ''}`} onClick={() => chooseKind('minus')} disabled={!!criterion && criterion.used > 0}>Trừ điểm</button>
                            </div>
                        </Field>
                        <div className={c.fg2}>
                            <Field label="Điểm mặc định" required hint={kind === 'minus' ? 'Số âm, ví dụ −2' : 'Số dương, ví dụ 2'}><input className={c.input} type="number" step="0.5" value={def} onChange={(e) => setDef(e.target.value)} /></Field>
                            <Field label="Tối đa mỗi lần" required><input className={c.input} type="number" step="0.5" min={0.5} value={max} onChange={(e) => setMax(e.target.value)} /></Field>
                        </div>
                    </>
                )}
                {auto && <Field label="Mức tối đa (±)" required><input className={c.input} type="number" step="0.5" min={0.5} value={max} onChange={(e) => setMax(e.target.value)} /></Field>}
                <Field label="Mô tả"><input className={c.input} value={desc} maxLength={255} onChange={(e) => setDesc(e.target.value)} placeholder="Khi nào dùng tiêu chí này" /></Field>
                {err && <div className={c.errLine}>{err}</div>}
            </div>
        </Dialog>
    );
}