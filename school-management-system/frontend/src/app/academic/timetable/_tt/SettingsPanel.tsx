'use client';

import { useState } from 'react';
import { ApiError } from '../../_lib/api';
import { Btn, Field, Icon } from '@/app/teacher/lesson-notes/_components/ui';
import { useFeedback } from '@/app/teacher/lesson-notes/_components/feedback';
import { Meta, T } from './lib';

export default function SettingsPanel({ meta, onSaved }: { meta: Meta; onSaved: () => void }) {
    const { toast, confirm } = useFeedback();
    const s = meta.settings;
    const [maxT, setMaxT] = useState(s.max_teacher_periods);
    const [maxD, setMaxD] = useState(s.max_same_day);
    const [note, setNote] = useState(s.lock_note);
    const [busy, setBusy] = useState(false);

    const save = async (patch: Parameters<typeof T.saveSettings>[0], ok: string) => {
        setBusy(true);
        try { await T.saveSettings(patch); toast({ tone: 'success', title: ok }); onSaved(); }
        catch (e) { toast({ tone: 'error', title: 'Chưa lưu được', text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' }); } finally { setBusy(false); }
    };
    const toggleLock = async () => {
        const c = await confirm(s.locked
            ? { title: 'Mở khóa thời khóa biểu?', text: 'Giáo vụ sẽ chỉnh sửa được thời khóa biểu trở lại.', confirmLabel: 'Mở khóa', tone: 'primary' }
            : { title: 'Khóa thời khóa biểu?', text: 'Không ai chỉnh sửa được cho đến khi mở khóa. Nên khóa sau khi đã chốt và công bố thời khóa biểu chính thức.', confirmLabel: 'Khóa', tone: 'danger', input: { label: 'Lý do / hiệu lực (không bắt buộc)', initial: note, placeholder: 'Ví dụ: Chốt TKB áp dụng từ 01/12' } });
        if (c.ok) void save({ locked: !s.locked, lock_note: s.locked ? '' : c.value }, s.locked ? 'Đã mở khóa thời khóa biểu' : 'Đã khóa thời khóa biểu');
    };

    return (
        <div className="tt-settings">
            <section className="gn-panel">
                <header><h3><Icon n="lock" s={18} />Khóa thời khóa biểu</h3></header>
                <p className="gn-mu">{s.locked ? `Đang khóa${s.lock_note ? `: ${s.lock_note}` : ''}.` : 'Đang mở: giáo vụ chỉnh sửa được.'} Khóa giúp tránh sửa nhầm sau khi đã chốt thời khóa biểu.</p>
                <Btn kind={s.locked ? 'primary' : 'danger'} icon="lock" busy={busy} onClick={toggleLock}>{s.locked ? 'Mở khóa' : 'Khóa thời khóa biểu'}</Btn>
            </section>
            <section className="gn-panel">
                <header><h3><Icon n="shield" s={18} />Quy tắc xếp tiết</h3></header>
                <div className="gn-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
                    <Field label="Số tiết tối đa của một giáo viên mỗi tuần" hint="Vượt mức sẽ hiện cảnh báo quá tải"><input type="number" min={1} max={40} value={maxT} onChange={(e) => setMaxT(Number(e.target.value))} /></Field>
                    <Field label="Số tiết cùng một môn tối đa trong một ngày" hint="Vượt mức sẽ cảnh báo khi xếp"><input type="number" min={1} max={5} value={maxD} onChange={(e) => setMaxD(Number(e.target.value))} /></Field>
                </div>
                <p className="gn-mu">Quy tắc cứng, không đổi được: một giáo viên không được dạy hai lớp cùng thứ và tiết.</p>
                <Btn kind="primary" icon="save" busy={busy} onClick={() => save({ max_teacher_periods: maxT, max_same_day: maxD }, 'Đã lưu quy tắc xếp tiết')}>Lưu quy tắc</Btn>
            </section>
        </div>
    );
}