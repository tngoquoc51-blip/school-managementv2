'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { bApi, errMsg } from './api';
import { useBh } from './ctx';
import { money } from './format';
import { Field, Icon, Modal, Seg, useUI } from './ui';

/* ------------------------------------------------------------------ Nhập danh sách dán từ Excel */
const toIso = (s: string) => {
    const t = s.trim();
    const m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : t;
};
const splitLine = (line: string, max: number) => {
    const parts = line.split(/\t|;|,/).map((x) => x.trim());
    return parts.length > max ? [...parts.slice(0, max - 1), parts.slice(max - 1).join(', ')] : parts;
};

export function ImportModal({ mode, onClose, onDone }: { mode: 'info' | 'cards'; onClose: () => void; onDone: () => void }) {
    const { campaign } = useBh();
    const { toast } = useUI();
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [errs, setErrs] = useState<string[]>([]);

    const isInfo = mode === 'info';
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    const run = async () => {
        if (!campaign) return;
        setBusy(true); setErrs([]);
        try {
            let r;
            if (isInfo) {
                r = await bApi.importInfo(campaign.id, lines.map((l) => { const [student_code, citizen_id, hospital_code, hospital_name] = splitLine(l, 4); return { student_code, citizen_id: citizen_id || '', hospital_code: hospital_code || '', hospital_name: hospital_name || '' }; }));
            } else {
                r = await bApi.issueCards(campaign.id, lines.map((l) => { const [student_code, card_no, from, to] = splitLine(l, 4); return { student_code, card_no, card_from: from ? toIso(from) : undefined, card_to: to ? toIso(to) : undefined }; }));
            }
            if (r.updated) toast('success', `Đã cập nhật ${r.updated} học sinh`, r.errors.length ? `${r.errors.length} dòng bị bỏ qua, xem chi tiết trong hộp thoại.` : undefined);
            else toast('warning', 'Không có dòng nào được cập nhật', 'Kiểm tra lại định dạng từng dòng.');
            setErrs(r.errors);
            if (r.updated) onDone();
            if (!r.errors.length && r.updated) onClose();
        } catch (e) { toast('error', 'Chưa nhập được danh sách', errMsg(e)); } finally { setBusy(false); }
    };

    return (
        <Modal size="lg" title={isInfo ? 'Nhập số định danh và nơi khám chữa bệnh' : 'Nhập số thẻ do BHXH cấp'} onClose={onClose}
               footer={<><button className="bh-btn" onClick={onClose}>Đóng</button><button className="bh-btn pri" disabled={busy || lines.length === 0} onClick={run}>{busy ? 'Đang nhập…' : `Nhập ${lines.length} dòng`}</button></>}>
            <p className="bh-msg">
                {isInfo
                    ? <>Dán danh sách từ Excel, mỗi dòng một học sinh theo thứ tự: <span className="bh-code">Mã học sinh</span> · <span className="bh-code">Số định danh</span> · <span className="bh-code">Mã nơi KCB</span> · <span className="bh-code">Tên nơi KCB</span>. Cột nào bỏ trống thì giữ nguyên dữ liệu cũ.</>
                    : <>Mỗi dòng một thẻ: <span className="bh-code">Mã học sinh</span> · <span className="bh-code">Số thẻ (2 chữ cái + 13 số)</span> · <span className="bh-code">Từ ngày</span> · <span className="bh-code">Đến ngày</span>. Bỏ trống hai ngày thì lấy theo hiệu lực thẻ của đợt. Chỉ nhập được cho học sinh đã nằm trong bảng kê đã nộp BHXH.</>}
            </p>
            <textarea className="bh-area bh-paste" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false}
                      placeholder={isInfo ? 'HS250126\t001205012345\t01-001\tBệnh viện Đa khoa Xuân Mai' : 'HS250126\tHS40101234567890\t01/10/2026\t30/09/2027'} />
            {errs.length > 0 && <ul className="bh-errs">{errs.slice(0, 60).map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </Modal>
    );
}

/* ------------------------------------------------------------------ Gán nơi KCB hàng loạt */
export function HospitalModal({ ids, onClose, onDone }: { ids: number[]; onClose: () => void; onDone: () => void }) {
    const { toast } = useUI();
    const [code, setCode] = useState('');
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const ok = /^[0-9A-Za-z\-]{3,12}$/.test(code.trim());
    const run = async () => {
        setBusy(true);
        try { const r = await bApi.bulkHospital(ids, code.trim(), name.trim()); toast('success', `Đã gán nơi khám chữa bệnh cho ${r.updated} học sinh`); onDone(); onClose(); }
        catch (e) { toast('error', 'Chưa gán được', errMsg(e)); } finally { setBusy(false); }
    };
    return (
        <Modal size="sm" title={`Gán nơi khám chữa bệnh cho ${ids.length} học sinh`} onClose={onClose}
               footer={<><button className="bh-btn" onClick={onClose}>Hủy bỏ</button><button className="bh-btn pri" disabled={!ok || busy} onClick={run}>Áp dụng</button></>}>
            <div className="bh-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Mã cơ sở khám chữa bệnh *" hint="Mã do BHXH quy định (3 đến 12 ký tự)."><input className="bh-input" value={code} autoFocus onChange={(e) => setCode(e.target.value)} /></Field>
                <Field label="Tên cơ sở"><input className="bh-input" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
            </div>
        </Modal>
    );
}

/* ------------------------------------------------------------------ Nhắc phụ huynh (đẩy sang module Nhắc nợ) */
const TEMPLATES: Record<string, { subject: string; body: string; label: string }> = {
    unpaid: { label: 'Nhắc đóng tiền', subject: 'Nhắc đóng bảo hiểm y tế cho {ten_hoc_sinh}', body: 'Kính gửi phụ huynh em {ten_hoc_sinh} (lớp {lop}). Nhà trường xin nhắc gia đình hoàn thành khoản bảo hiểm y tế học sinh ({ten_dot}), số tiền còn thiếu là {so_tien}. Xin trân trọng cảm ơn.' },
    pending: { label: 'Nhắc đăng ký', subject: 'Xác nhận tham gia bảo hiểm y tế cho {ten_hoc_sinh}', body: 'Kính gửi phụ huynh em {ten_hoc_sinh} (lớp {lop}). Nhà trường đang tổng hợp danh sách tham gia bảo hiểm y tế ({ten_dot}). Xin gia đình xác nhận với giáo viên chủ nhiệm: đóng qua trường, đã có thẻ từ nguồn khác hoặc không tham gia.' },
    missing: { label: 'Nhắc bổ sung thông tin', subject: 'Bổ sung thông tin bảo hiểm y tế cho {ten_hoc_sinh}', body: 'Kính gửi phụ huynh em {ten_hoc_sinh} (lớp {lop}). Để cơ quan bảo hiểm cấp thẻ, xin gia đình bổ sung số định danh cá nhân (CCCD) và nơi đăng ký khám chữa bệnh ban đầu của em cho giáo viên chủ nhiệm.' },
};

export function RemindModal({ onClose }: { onClose: () => void }) {
    const { campaign } = useBh();
    const { toast } = useUI();
    const [target, setTarget] = useState<'unpaid' | 'pending' | 'missing'>('unpaid');
    const [subject, setSubject] = useState(TEMPLATES.unpaid.subject);
    const [body, setBody] = useState(TEMPLATES.unpaid.body);
    const [prev, setPrev] = useState<{ count: number; amount: number; sample: { full_name: string; class_name: string; due: number }[] } | null>(null);
    const [busy, setBusy] = useState(false);
    const [done, setDone] = useState<number | null>(null);

    useEffect(() => {
        if (!campaign) return;
        setPrev(null);
        bApi.reminderPreview(campaign.id, target).then(setPrev).catch((e) => toast('error', 'Không đếm được người nhận', errMsg(e)));
    }, [campaign, target, toast]);

    const pick = (t: 'unpaid' | 'pending' | 'missing') => { setTarget(t); setSubject(TEMPLATES[t].subject); setBody(TEMPLATES[t].body); };
    const send = async () => {
        if (!campaign) return;
        setBusy(true);
        try { const r = await bApi.remind({ campaign_id: campaign.id, target, subject, body }); setDone(r.count); toast('success', `Đã tạo ${r.count} nhắc nhở`, 'Gửi đi ở mục Nhắc nợ phụ huynh.'); }
        catch (e) { toast('error', 'Chưa tạo được nhắc nhở', errMsg(e)); } finally { setBusy(false); }
    };

    if (done !== null) {
        return (
            <Modal size="sm" title="Đã tạo nhắc nhở" onClose={onClose} footer={<><button className="bh-btn" onClick={onClose}>Đóng</button><Link className="bh-btn pri" href="/accountant/reminders">Mở Nhắc nợ phụ huynh</Link></>}>
                <div className="bh-callout ok"><Icon n="check" /><div>{done} nhắc nhở đang ở trạng thái <b>chờ gửi</b>. Mở mục Nhắc nợ phụ huynh để xem và gửi đi.</div></div>
            </Modal>
        );
    }

    return (
        <Modal size="lg" title="Nhắc phụ huynh về BHYT" onClose={onClose}
               footer={<><button className="bh-btn" onClick={onClose}>Hủy bỏ</button><button className="bh-btn pri" disabled={busy || !prev || prev.count === 0} onClick={send}><Icon n="bell" /> Tạo {prev?.count ?? 0} nhắc nhở</button></>}>
            <Field label="Nhắc ai?"><Seg value={target} label="Nhóm nhận" options={(Object.keys(TEMPLATES) as ('unpaid' | 'pending' | 'missing')[]).map((v) => ({ v, label: TEMPLATES[v].label }))} onChange={pick} /></Field>
            <div className={`bh-callout ${prev && prev.count === 0 ? 'ok' : ''}`} style={{ marginTop: 14 }}>
                <Icon n="users" />
                <div>{prev === null ? 'Đang đếm…' : prev.count === 0 ? 'Không có học sinh nào thuộc nhóm này.' : <><b>{prev.count}</b> phụ huynh sẽ nhận nhắc nhở{target === 'unpaid' && <>, tổng còn thiếu <b>{money(prev.amount)}</b></>}. Ví dụ: {prev.sample.map((s) => `${s.full_name} (${s.class_name})`).join(', ')}.</>}</div>
            </div>
            <div className="bh-form" style={{ gridTemplateColumns: '1fr' }}>
                <Field label="Tiêu đề"><input className="bh-input" value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} /></Field>
                <Field label="Nội dung" hint="Biến tự điền: {ten_hoc_sinh} {lop} {so_tien} {ten_dot}"><textarea className="bh-area" rows={5} value={body} maxLength={1500} onChange={(e) => setBody(e.target.value)} /></Field>
            </div>
        </Modal>
    );
}