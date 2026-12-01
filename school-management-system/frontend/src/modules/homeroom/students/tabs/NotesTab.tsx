'use client';

import { useState } from 'react';
import s from '../students.module.css';
import { ago, dtvn, NOTE_CATS } from '../format';
import { errText, hrApi } from '../api';
import { useNotify } from '../notify';
import type { NoteRow, StudentDetail } from '../types';
import { Badge, Empty, Icon } from '../ui';

interface Props {
    d: StudentDetail;
    onAdd: () => void;
    onEdit: (n: NoteRow) => void;
    onChanged: () => void;
}

export default function NotesTab({ d, onAdd, onEdit, onChanged }: Props) {
    const nt = useNotify();
    const [cat, setCat] = useState('');
    const list = d.notes.filter((n) => !cat || n.category === cat);

    const togglePin = async (n: NoteRow) => {
        try {
            await hrApi.updateNote(n.id, { pinned: !n.pinned });
            nt.info(n.pinned ? 'Đã bỏ ghim ghi chú.' : 'Đã ghim ghi chú lên đầu.');
            onChanged();
        } catch (e) { nt.error(errText(e)); }
    };

    const remove = async (n: NoteRow) => {
        const ok = await nt.confirm({ title: 'Xóa ghi chú?', text: 'Ghi chú này sẽ bị xóa vĩnh viễn và không thể khôi phục.', confirmLabel: 'Xóa ghi chú', danger: true });
        if (!ok) return;
        try {
            const r = await hrApi.deleteNote(n.id);
            nt.success(r.message || 'Đã xóa ghi chú.');
            onChanged();
        } catch (e) { nt.error(errText(e)); }
    };

    return (
        <div className={s.colWide}>
            <section className={s.block}>
                <div className={s.blockHead}>
                    <h4><Icon name="note" size={16} />Ghi chú của giáo viên chủ nhiệm <span className={s.count}>{d.notes.length}</span></h4>
                    <button type="button" className={s.btnPrimary} onClick={onAdd}><Icon name="plus" size={15} />Thêm ghi chú</button>
                </div>

                {d.notes.length > 0 && (
                    <div className={s.chipRow}>
                        <button type="button" className={`${s.chip} ${cat === '' ? s.chipOn : ''}`} onClick={() => setCat('')}>Tất cả</button>
                        {Object.entries(NOTE_CATS).map(([k, v]) => {
                            const n = d.notes.filter((x) => x.category === k).length;
                            if (!n) return null;
                            return <button type="button" key={k} className={`${s.chip} ${cat === k ? s.chipOn : ''}`} onClick={() => setCat(k)}>{v.label} ({n})</button>;
                        })}
                    </div>
                )}

                {list.length === 0 ? (
                    <Empty icon="note" title={d.notes.length ? 'Không có ghi chú trong mục này' : 'Chưa có ghi chú nào'} text="Ghi chú chỉ mình bạn (giáo viên chủ nhiệm) xem được, không hiện cho học sinh hay phụ huynh." />
                ) : (
                    <ul className={s.notes}>
                        {list.map((n) => (
                            <li key={n.id} className={n.pinned ? s.notePinned : ''}>
                                <div className={s.noteHead}>
                                    <Badge tone={NOTE_CATS[n.category]?.tone ?? 'mut'}>{NOTE_CATS[n.category]?.label ?? 'Khác'}</Badge>
                                    {n.pinned && <span className={s.pinTag}><Icon name="pin" size={13} />Đã ghim</span>}
                                    <span className={s.noteBtns}>
                                        <button type="button" className={s.iconBtnSm} onClick={() => togglePin(n)} aria-label={n.pinned ? 'Bỏ ghim' : 'Ghim'} title={n.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}><Icon name="pin" size={14} /></button>
                                        <button type="button" className={s.iconBtnSm} onClick={() => onEdit(n)} aria-label="Sửa" title="Sửa"><Icon name="edit" size={14} /></button>
                                        <button type="button" className={s.iconBtnSm} onClick={() => remove(n)} aria-label="Xóa" title="Xóa"><Icon name="trash" size={14} /></button>
                                    </span>
                                </div>
                                <p>{n.content}</p>
                                <small>{dtvn(n.created_at)} ({ago(n.created_at)}){n.updated_at && n.updated_at !== n.created_at ? ' · đã chỉnh sửa' : ''}</small>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}