'use client';

import { useState } from 'react';
import { Btn, Field, Icon, useToast } from '../../admin/settings/ui';
import { addDays, dgApi, errMsg, fmtD } from './api';
import { Dialog, Flow } from './shared';

export function RevokeDialog({ d, onClose, onDone }: { d: any; onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const [why, setWhy] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const go = () => {
        setBusy(true); setErr('');
        dgApi.revoke(d.id, why).then(() => { toast('ok', 'Đã thu hồi ủy quyền', `${d.code || ''} · ${d.delegate_name} không còn quyền duyệt thay`); onDone(); })
            .catch((e) => setErr(errMsg(e))).finally(() => setBusy(false));
    };
    return (
        <Dialog title="Thu hồi ủy quyền" sub={`${d.code || ''} · hiệu lực ngay khi xác nhận`} onClose={onClose}
                footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="danger" icon="undo" busy={busy} onClick={go}>Thu hồi ngay</Btn></>}>
            {err && <div className="st-alert bad"><Icon name="alert" /> {err}</div>}
            <Flow a={d} b={d} />
            <div className="st-alert warn"><Icon name="info" /> Người nhận sẽ mất quyền duyệt thay ngay lập tức và nhận thông báo. Các hồ sơ đã duyệt vẫn được giữ nguyên.</div>
            <Field label="Lý do thu hồi *" hint="Ghi rõ để lưu vào nhật ký">
                <textarea className="dg-ta" autoFocus value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Ví dụ: Đã trở lại làm việc, không cần ủy quyền nữa" />
            </Field>
        </Dialog>
    );
}

export function ExtendDialog({ d, max, onClose, onDone }: { d: any; max: number; onClose: () => void; onDone: () => void }) {
    const toast = useToast();
    const [to, setTo] = useState(addDays(d.to_date, 3)); const [why, setWhy] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
    const limit = addDays(d.from_date, max - 1);
    const go = () => {
        setBusy(true); setErr('');
        dgApi.extend(d.id, { to_date: to, reason: why }).then(() => { toast('ok', 'Đã gia hạn ủy quyền', `${d.code || ''} đến ${fmtD(to)}`); onDone(); })
            .catch((e) => setErr(errMsg(e))).finally(() => setBusy(false));
    };
    return (
        <Dialog title="Gia hạn ủy quyền" sub={`${d.code || ''} · hiện hết hạn ${fmtD(d.to_date)}`} onClose={onClose}
                footer={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="pri" icon="check" busy={busy} onClick={go}>Gia hạn</Btn></>}>
            {err && <div className="st-alert bad"><Icon name="alert" /> {err}</div>}
            <Flow a={d} b={d} />
            <div className="dg-quick">{[1, 3, 7, 14].map((n) => <button key={n} type="button" onClick={() => setTo(addDays(d.to_date, n))}>+{n} ngày</button>)}</div>
            <Field label="Ngày kết thúc mới" hint={`Tối đa đến ${fmtD(limit)} theo quy tắc của trường (${max} ngày)`}><input type="date" className="st-in" min={addDays(d.to_date, 1)} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
            <Field label="Lý do gia hạn"><input className="st-in" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Ví dụ: Kéo dài thời gian công tác" /></Field>
        </Dialog>
    );
}