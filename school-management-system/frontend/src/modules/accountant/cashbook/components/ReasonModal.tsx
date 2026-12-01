'use client';

import { useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { Modal } from '@/modules/admin/categories/components/ui';

interface Props { open: boolean; title: string; label: string; confirm: string; danger?: boolean; busy?: boolean; onClose: () => void; onSubmit: (reason: string) => void }

export default function ReasonModal({ open, title, label, confirm, danger, busy, onClose, onSubmit }: Props) {
    const [v, setV] = useState('');
    useEffect(() => { if (open) setV(''); }, [open]);

    return (
        <Modal open={open} title={title} onClose={onClose}>
            <div className={c.formGrid}>
                <div className={`${c.field} ${c.fieldWide}`}>
                    <label>{label} <em>*</em></label>
                    <textarea rows={4} value={v} onChange={(e) => setV(e.target.value)} autoFocus maxLength={255} />
                </div>
            </div>
            <div className={c.dialogActions}>
                <button className={c.btnGhost} onClick={onClose}>Hủy</button>
                <button className={danger ? c.btnDangerSoft : c.btnPrimary} disabled={busy || v.trim().length < 3} onClick={() => onSubmit(v.trim())}>{confirm}</button>
            </div>
        </Modal>
    );
}