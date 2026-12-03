'use client';

import { useEffect, useState } from 'react';
import s from '../hs.module.css';
import { api, errorMessage } from '../api';
import { useCtx } from '../ctx';
import { buildIcs, daysText, download, fmtDate, studyAdvice } from '../format';
import type { FlatItem } from '../types';
import { Chip, Drawer, Field, Icon, useToast } from '../ui';
import { KindTag, StatusChip, Toggle } from './bits';

/** Chi tiết một buổi thi + thao tác cá nhân: nhắc thi, đã ôn xong, ghi chú, thêm vào lịch. */
export default function ItemDrawer({ item, onClose }: { item: FlatItem; onClose: () => void }) {
    const { reload, ov } = useCtx();
    const toast = useToast();
    const live = ov.items.find((x) => x.id === item.id) || item; // luôn lấy bản mới nhất sau khi lưu
    const [note, setNote] = useState(live.my_note || '');
    const [busy, setBusy] = useState(false);
    useEffect(() => { setNote(live.my_note || ''); }, [live.id, live.my_note]);

    const save = async (p: { remind?: boolean; prepared?: boolean; note?: string | null }, ok: string) => {
        setBusy(true);
        try { await api.pref(live.id, p); await reload(); toast('ok', ok); }
        catch (e) { toast('err', errorMessage(e)); }
        finally { setBusy(false); }
    };
    const adv = studyAdvice(live.days_left, live.prepared);
    const dirty = (live.my_note || '') !== note.trim();

    return (
        <Drawer title={live.subject} sub={<><KindTag kind={live.kind} /> {live.period_name}</>} onClose={onClose}
                actions={<button className={s.btn} onClick={() => download(`lich-thi-${live.subject}.ics`, 'text/calendar', buildIcs([live], 'Lịch thi'))}><Icon name="calendar" size={15} />Thêm vào lịch</button>}>
            <div className={s.dwHero}>
                <div><em>{live.weekday}</em><b>{fmtDate(live.date)}</b></div>
                <div><em>Giờ thi</em><b>{live.start} – {live.end}</b></div>
                <div><em>Thời lượng</em><b>{live.duration} phút</b></div>
            </div>
            <div className={s.dwRow}><StatusChip status={live.status} /><Chip tone={live.days_left <= 1 && live.status !== 'done' ? 'warn' : 'mute'}>{daysText(live.days_left)}</Chip><Chip tone="mute">{live.format}</Chip></div>

            <div className={s.kvGrid}>
                <div><em>Số báo danh</em><b className={s.mono}>{live.sbd || 'Chưa có'}</b></div>
                <div><em>Phòng thi</em><b>{live.room ? live.room.code : 'Chưa xếp'}</b></div>
                <div className={s.span2}><em>Địa điểm</em><b>{live.room ? [live.room.name, live.room.building].filter(Boolean).join(' · ') : 'Nhà trường chưa xếp phòng cho kỳ này'}</b></div>
                {live.note && <div className={s.span2}><em>Ghi chú của nhà trường</em><b>{live.note}</b></div>}
            </div>

            <div className={`${s.advice} ${s['adv_' + adv.tone]}`}><Icon name="bulb" size={18} /><span>{adv.text}</span></div>

            <h4 className={s.h4}>Của riêng bạn</h4>
            <div className={s.toggles}>
                <Toggle on={live.remind} disabled={busy} label="Nhắc tôi trước giờ thi" onChange={(v) => save({ remind: v }, v ? 'Đã bật nhắc thi' : 'Đã tắt nhắc thi')} />
                <Toggle on={live.prepared} disabled={busy} label="Tôi đã ôn xong môn này" onChange={(v) => save({ prepared: v }, v ? 'Đã đánh dấu ôn xong' : 'Đã bỏ đánh dấu')} />
            </div>
            <Field label="Ghi chú ôn tập" hint={`${note.length}/500 ký tự — chỉ mình bạn xem được`}>
                <textarea className={s.input} rows={4} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ví dụ: ôn chương 3, mang máy tính Casio, xem lại đề năm trước…" />
            </Field>
            <div className={s.btnRow}>
                <button className={`${s.btn} ${s.primary}`} disabled={busy || !dirty} onClick={() => save({ note: note.trim() }, 'Đã lưu ghi chú')}>Lưu ghi chú</button>
                {live.my_note && <button className={s.btn} disabled={busy} onClick={() => { setNote(''); void save({ note: '' }, 'Đã xóa ghi chú'); }}>Xóa ghi chú</button>}
            </div>
        </Drawer>
    );
}