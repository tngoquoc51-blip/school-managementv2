'use client';

import { useCallback, useEffect, useState } from 'react';
import { scheduleApi } from './api';
import { ConfirmModal, useToast } from './Toast';
import type { Cell, Lesson, Period, TtRequest } from './types';
import { KIND_LABEL, STATUS_LABEL, colorVars, dm, dmy, isoToday } from './util';

type Preset = { cs_id: number; date: string; period: number } | null;

export function RequestModal({
                                 classId, cells, periods, preset, onClose, onSaved,
                             }: {
    classId: number; cells: Cell[]; periods: Period[]; preset: Preset; onClose: () => void; onSaved: () => void;
}) {
    const toast = useToast();
    const today = isoToday();
    const options = cells.filter((c) => c.date >= today);
    const [source, setSource] = useState<string>(preset ? `${preset.cs_id}|${preset.date}|${preset.period}` : options[0] ? `${options[0].cs_id}|${options[0].date}|${options[0].period}` : '');
    const [kind, setKind] = useState<'swap' | 'makeup' | 'room'>('swap');
    const [toDate, setToDate] = useState(today);
    const [toPeriod, setToPeriod] = useState(1);
    const [toRoom, setToRoom] = useState('');
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);

    async function submit() {
        if (!source) return toast.warn('Chọn tiết cần thay đổi');
        const [cs, date, period] = source.split('|');
        setSaving(true);
        try {
            const res = await scheduleApi.createRequest({
                class_id: classId, kind, class_subject_id: Number(cs), att_date: date, period: Number(period),
                to_date: kind === 'room' ? null : toDate, to_period: kind === 'room' ? null : toPeriod,
                to_room: kind === 'room' ? toRoom : null, reason,
            });
            toast.success('Đã gửi yêu cầu', `Mã yêu cầu #${res.id} đang chờ giáo vụ duyệt.`);
            onSaved();
        } catch (e: any) {
            toast.error('Không gửi được yêu cầu', e.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="hrs-modal-bg" onClick={onClose}>
            <div className="hrs-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
                <h3>Gửi yêu cầu thay đổi thời khóa biểu</h3>
                <div className="hrs-form">
                    <div className="hrs-seg">
                        {(['swap', 'makeup', 'room'] as const).map((k) => (
                            <button key={k} type="button" className={kind === k ? 'is-active' : ''} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>
                        ))}
                    </div>
                    <label>Tiết cần thay đổi
                        <select className="hrs-input" value={source} onChange={(e) => setSource(e.target.value)} disabled={!!preset}>
                            {preset && !options.some((c) => `${c.cs_id}|${c.date}|${c.period}` === source) && <option value={source}>Tiết đã chọn</option>}
                            {options.map((c) => (
                                <option key={`${c.cs_id}|${c.date}|${c.period}`} value={`${c.cs_id}|${c.date}|${c.period}`}>
                                    {dm(c.date)} · Tiết {c.period} · {c.subject.name}
                                </option>
                            ))}
                        </select>
                    </label>
                    {kind === 'room' ? (
                        <label>Phòng học mong muốn<input className="hrs-input" value={toRoom} onChange={(e) => setToRoom(e.target.value)} maxLength={40} placeholder="VD: Phòng thực hành Tin học" /></label>
                    ) : (
                        <div className="hrs-form__2">
                            <label>{kind === 'swap' ? 'Chuyển sang ngày' : 'Dạy bù vào ngày'}<input type="date" className="hrs-input" min={today} value={toDate} onChange={(e) => setToDate(e.target.value)} /></label>
                            <label>Tiết
                                <select className="hrs-input" value={toPeriod} onChange={(e) => setToPeriod(Number(e.target.value))}>
                                    {periods.map((p) => <option key={p.period} value={p.period}>Tiết {p.period} ({p.start}–{p.end})</option>)}
                                </select>
                            </label>
                        </div>
                    )}
                    <label>Lý do<textarea className="hrs-input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Nêu rõ lý do để giáo vụ duyệt nhanh hơn" /></label>
                </div>
                <div className="hrs-modal__foot">
                    <button className="hrs-btn" onClick={onClose} disabled={saving}>Hủy</button>
                    <button className="hrs-btn hrs-btn--primary" onClick={submit} disabled={saving}>{saving ? 'Đang gửi…' : 'Gửi yêu cầu'}</button>
                </div>
            </div>
        </div>
    );
}

export default function RequestsPanel({
                                          classId, locked, refreshKey, onNew, onChanged,
                                      }: {
    classId: number; locked: boolean; refreshKey: number; onNew: () => void; onChanged: () => void;
}) {
    const toast = useToast();
    const [rows, setRows] = useState<TtRequest[]>([]);
    const [status, setStatus] = useState('');
    const [loading, setLoading] = useState(true);
    const [cancel, setCancel] = useState<TtRequest | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setRows(await scheduleApi.requests(classId, status || undefined));
        } catch (e: any) {
            toast.error('Không tải được danh sách yêu cầu', e.message);
        } finally {
            setLoading(false);
        }
    }, [classId, status]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => { load(); }, [load, refreshKey]);

    async function doCancel() {
        if (!cancel) return;
        setBusy(true);
        try {
            await scheduleApi.cancelRequest(cancel.id);
            toast.success('Đã hủy yêu cầu');
            setCancel(null);
            await load();
            onChanged();
        } catch (e: any) {
            toast.error('Không hủy được', e.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="hrs-panel">
            <div className="hrs-panel__head">
                <div>
                    <h3>Yêu cầu thay đổi thời khóa biểu</h3>
                    <p className="hrs-muted">Đổi tiết, dạy bù, đổi phòng — gửi giáo vụ duyệt.</p>
                </div>
                <button className="hrs-btn hrs-btn--primary" onClick={onNew} disabled={locked}>+ Tạo yêu cầu</button>
            </div>
            <div className="hrs-pills">
                {[['', 'Tất cả'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Từ chối'], ['cancelled', 'Đã hủy']].map(([k, l]) => (
                    <button key={k} className={status === k ? 'is-active' : ''} onClick={() => setStatus(k)}>{l}</button>
                ))}
            </div>
            {loading ? <div className="hrs-loading"><span className="hrs-spinner" /> Đang tải…</div> : rows.length === 0 ? (
                <div className="hrs-empty">Chưa có yêu cầu nào.</div>
            ) : (
                <div className="hrs-tablewrap">
                    <table className="hrs-table">
                        <thead><tr><th>Mã</th><th>Loại</th><th>Môn</th><th>Tiết gốc</th><th>Chuyển đến</th><th>Lý do</th><th>Trạng thái</th><th /></tr></thead>
                        <tbody>
                        {rows.map((r) => (
                            <tr key={r.id}>
                                <td>#{r.id}</td>
                                <td>{KIND_LABEL[r.kind]}</td>
                                <td><span className="hrs-dot" style={colorVars(r.color)} />{r.subject}</td>
                                <td>{dmy(r.att_date)} · T{r.period}</td>
                                <td>{r.to_room ? `Phòng ${r.to_room}` : r.to_date ? `${dmy(r.to_date)} · T${r.to_period}` : '—'}</td>
                                <td className="hrs-td-reason" title={r.reason}>{r.reason}{r.review_note ? ` — Giáo vụ: ${r.review_note}` : ''}</td>
                                <td><span className={`hrs-pill hrs-pill--req-${r.status}`}>{STATUS_LABEL[r.status]}</span></td>
                                <td>{r.status === 'pending' && <button className="hrs-link hrs-link--danger" onClick={() => setCancel(r)}>Hủy</button>}</td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            )}
            {cancel && <ConfirmModal title="Hủy yêu cầu?" text={`Yêu cầu #${cancel.id} (${KIND_LABEL[cancel.kind]} – ${cancel.subject}) sẽ bị hủy.`} confirmLabel="Hủy yêu cầu" danger busy={busy} onConfirm={doCancel} onCancel={() => setCancel(null)} />}
        </section>
    );
}

export type { Lesson };