'use client';
// Tab "Danh mục & cài đặt": loại văn bản, danh bạ cơ quan, mẫu soạn sẵn, cấu hình sổ công văn.
import React, { useState } from 'react';
import { Btn, Card, Empty, Field, Ico, Modal, Pill, Seg, dc, useDc, type Agency, type Cat, type Tpl } from './lib';

const KIND: Record<string, string> = { superior: 'Cấp trên', local: 'Địa phương', school: 'Trường bạn', union: 'Đoàn thể', parent: 'Phụ huynh', other: 'Khác' };

function CatModal({ item, onClose, done }: { item: Partial<Cat> | null; onClose: () => void; done: () => void }) {
    const { toast } = useDc(); const [f, setF] = useState<any>(item || {}); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    if (!item) return null;
    const save = async () => { setBusy(true); setErr(''); try { await dc(f.id ? `categories/${f.id}` : 'categories', { method: f.id ? 'PUT' : 'POST', body: { code: f.code, name: f.name, symbol: f.symbol, color: f.color || '#1e88d9', is_active: f.is_active !== false } }); toast('Đã lưu loại văn bản.'); done(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
    return <Modal open onClose={onClose} title={f.id ? 'Sửa loại văn bản' : 'Thêm loại văn bản'} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" onClick={save} disabled={busy}>Lưu</Btn></>}>
        {err && <div className="dc-warnbox" style={{ marginBottom: 10 }}><Ico n="warn" s={16} /><span>{err}</span></div>}
        <div className="dc-form"><Field label="Mã" req span={2}><input value={f.code || ''} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field><Field label="Tên loại" req span={4}><input value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Ký hiệu trong số văn bản" req span={3}><input value={f.symbol || ''} onChange={(e) => setF({ ...f, symbol: e.target.value })} placeholder="TB, QĐ, KH…" /></Field><Field label="Màu" span={2}><input type="color" value={f.color || '#1e88d9'} onChange={(e) => setF({ ...f, color: e.target.value })} /></Field>
            <label className="dc-chk"><input type="checkbox" checked={f.is_active !== false} onChange={(e) => setF({ ...f, is_active: e.target.checked })} />Đang sử dụng</label></div></Modal>;
}
function AgModal({ item, onClose, done }: { item: Partial<Agency> | null; onClose: () => void; done: () => void }) {
    const { toast } = useDc(); const [f, setF] = useState<any>(item || {}); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    if (!item) return null;
    const save = async () => { setBusy(true); setErr(''); try { await dc(f.id ? `agencies/${f.id}` : 'agencies', { method: f.id ? 'PUT' : 'POST', body: { code: f.code, name: f.name, short_name: f.short_name, kind: f.kind || 'other', address: f.address, phone: f.phone, email: f.email, is_active: f.is_active !== false } }); toast('Đã lưu cơ quan.'); done(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
    const s = (k: string) => ({ value: f[k] || '', onChange: (e: any) => setF({ ...f, [k]: e.target.value }) });
    return <Modal open onClose={onClose} wide title={f.id ? 'Sửa cơ quan' : 'Thêm cơ quan'} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" onClick={save} disabled={busy}>Lưu</Btn></>}>
        {err && <div className="dc-warnbox" style={{ marginBottom: 10 }}><Ico n="warn" s={16} /><span>{err}</span></div>}
        <div className="dc-form"><Field label="Mã" req span={2}><input value={f.code || ''} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field><Field label="Tên đầy đủ" req span={4}><input {...s('name')} /></Field>
            <Field label="Tên viết tắt" span={2}><input {...s('short_name')} /></Field><Field label="Nhóm" span={2}><select value={f.kind || 'other'} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field><Field label="Điện thoại" span={2}><input {...s('phone')} /></Field>
            <Field label="Email" span={3}><input {...s('email')} /></Field><Field label="Địa chỉ" span={3}><input {...s('address')} /></Field></div></Modal>;
}
function TplModal({ item, onClose, done }: { item: Partial<Tpl> | null; onClose: () => void; done: () => void }) {
    const { toast, meta } = useDc(); const [f, setF] = useState<any>(item || {}); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    if (!item) return null;
    const save = async () => { setBusy(true); setErr(''); try { await dc(f.id ? `templates/${f.id}` : 'templates', { method: f.id ? 'PUT' : 'POST', body: { code: f.code, name: f.name, direction: f.direction || 'out', category_code: f.category_code, title_tpl: f.title_tpl, body_tpl: f.body_tpl, is_active: f.is_active !== false } }); toast('Đã lưu mẫu.'); done(); } catch (e: any) { setErr(e.message); } finally { setBusy(false); } };
    return <Modal open onClose={onClose} wide title={f.id ? 'Sửa mẫu văn bản' : 'Thêm mẫu văn bản'} foot={<><Btn onClick={onClose}>Hủy</Btn><Btn kind="primary" onClick={save} disabled={busy}>Lưu</Btn></>}>
        {err && <div className="dc-warnbox" style={{ marginBottom: 10 }}><Ico n="warn" s={16} /><span>{err}</span></div>}
        <div className="dc-form"><Field label="Mã mẫu" req span={2}><input value={f.code || ''} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field><Field label="Tên mẫu" req span={4}><input value={f.name || ''} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Hướng" span={2}><select value={f.direction || 'out'} onChange={(e) => setF({ ...f, direction: e.target.value })}><option value="out">Văn bản đi</option><option value="internal">Nội bộ</option></select></Field>
            <Field label="Loại văn bản" span={4}><select value={f.category_code || ''} onChange={(e) => setF({ ...f, category_code: e.target.value })}><option value="">—</option>{meta.categories.map((c) => <option key={c.id} value={c.code}>{c.name}</option>)}</select></Field>
            <Field label="Trích yếu mẫu" req span={6} hint="Có thể dùng {{trường}}, {{năm}}, {{năm học}}."><input value={f.title_tpl || ''} onChange={(e) => setF({ ...f, title_tpl: e.target.value })} /></Field>
            <Field label="Nội dung mẫu" span={6}><textarea rows={8} value={f.body_tpl || ''} onChange={(e) => setF({ ...f, body_tpl: e.target.value })} /></Field></div></Modal>;
}

export function TabCatalog() {
    const { meta, toast, bump } = useDc(); const [sec, setSec] = useState<'cat' | 'ag' | 'tpl' | 'set'>('cat');
    const [cm, setCm] = useState<Partial<Cat> | null>(null); const [am, setAm] = useState<Partial<Agency> | null>(null); const [tm, setTm] = useState<Partial<Tpl> | null>(null);
    const [st, setSt] = useState<Record<string, string>>({ ...meta.settings }); const [busy, setBusy] = useState(false);
    const saveSet = async () => { setBusy(true); try { await dc('settings', { method: 'PUT', body: { settings: st } }); toast('Đã lưu cài đặt.'); bump(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
    const delTpl = async (t: Tpl) => { if (!confirm(`Xóa mẫu “${t.name}”?`)) return; try { await dc(`templates/${t.id}`, { method: 'DELETE' }); toast('Đã xóa mẫu.'); bump(); } catch (e: any) { toast(e.message, 'err'); } };
    const tg = (k: string, l: string, h?: string) => <label className="dc-chk" style={{ gridColumn: '1 / -1' }}><input type="checkbox" checked={st[k] === '1'} onChange={(e) => setSt({ ...st, [k]: e.target.checked ? '1' : '0' })} /><span>{l}{h && <small>{h}</small>}</span></label>;
    return (
        <div className="dc-stack-y">
            <Seg value={sec} onChange={setSec} options={[{ v: 'cat', t: 'Loại văn bản', n: meta.categories.length }, { v: 'ag', t: 'Cơ quan', n: meta.agencies.length }, { v: 'tpl', t: 'Mẫu soạn sẵn', n: meta.templates.length }, { v: 'set', t: 'Cài đặt sổ' }]} />
            {sec === 'cat' && <Card title="Loại văn bản" icon="tag" pad={false} right={<Btn kind="primary" icon="plus" onClick={() => setCm({})}>Thêm loại</Btn>}><div className="dc-tbl-wrap"><table className="dc-tbl"><thead><tr><th>Loại</th><th>Mã</th><th>Ký hiệu</th><th>Trạng thái</th><th /></tr></thead><tbody>{meta.categories.map((c) => <tr key={c.id}><td><span className="dc-cat" style={{ ['--c' as any]: c.color }}><i /><b>{c.name}</b></span></td><td>{c.code}</td><td>{c.symbol}</td><td>{c.is_active ? <Pill c="ok">Đang dùng</Pill> : <Pill>Tạm ngưng</Pill>}</td><td className="r"><Btn kind="soft" icon="edit" onClick={() => setCm(c)}>Sửa</Btn></td></tr>)}</tbody></table></div></Card>}
            {sec === 'ag' && <Card title="Danh bạ cơ quan" icon="book" pad={false} right={<Btn kind="primary" icon="plus" onClick={() => setAm({})}>Thêm cơ quan</Btn>}><div className="dc-tbl-wrap"><table className="dc-tbl"><thead><tr><th>Cơ quan</th><th>Nhóm</th><th>Liên hệ</th><th>Trạng thái</th><th /></tr></thead><tbody>{meta.agencies.map((a) => <tr key={a.id}><td><b>{a.short_name || a.name}</b><small>{a.short_name ? a.name : a.code}</small></td><td>{KIND[a.kind] || a.kind}</td><td><small>{a.phone || ''} {a.email || ''}</small></td><td>{a.is_active ? <Pill c="ok">Đang dùng</Pill> : <Pill>Tạm ngưng</Pill>}</td><td className="r"><Btn kind="soft" icon="edit" onClick={() => setAm(a)}>Sửa</Btn></td></tr>)}</tbody></table></div></Card>}
            {sec === 'tpl' && <Card title="Mẫu văn bản soạn sẵn" icon="file" pad={false} right={<Btn kind="primary" icon="plus" onClick={() => setTm({})}>Thêm mẫu</Btn>}>{meta.templates.length === 0 ? <Empty title="Chưa có mẫu" /> : <div className="dc-tbl-wrap"><table className="dc-tbl"><thead><tr><th>Mẫu</th><th>Hướng</th><th>Trích yếu</th><th /></tr></thead><tbody>{meta.templates.map((t) => <tr key={t.id}><td><b>{t.name}</b><small>{t.code}</small></td><td>{t.direction === 'internal' ? 'Nội bộ' : 'Văn bản đi'}</td><td><small>{t.title_tpl}</small></td><td className="r" style={{ whiteSpace: 'nowrap' }}><Btn kind="soft" icon="edit" onClick={() => setTm(t)}>Sửa</Btn> <Btn kind="danger" icon="trash" onClick={() => delTpl(t)} /></td></tr>)}</tbody></table></div>}</Card>}
            {sec === 'set' && <Card title="Cài đặt sổ công văn" icon="gear" right={<Btn kind="primary" onClick={saveSet} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu cài đặt'}</Btn>}>
                <div className="dc-form">
                    <Field label="Tên trường" span={3}><input value={st.org_name || ''} onChange={(e) => setSt({ ...st, org_name: e.target.value })} /></Field><Field label="Cơ quan chủ quản" span={3}><input value={st.parent_org || ''} onChange={(e) => setSt({ ...st, parent_org: e.target.value })} /></Field>
                    <Field label="Ký hiệu cơ quan (trong số văn bản đi)" span={2} hint="Ví dụ: số 12/TB-NSL"><input value={st.org_symbol || ''} onChange={(e) => setSt({ ...st, org_symbol: e.target.value })} /></Field>
                    <Field label="Số ngày xử lý mặc định" span={2}><input type="number" min={0} max={60} value={st.default_days || ''} onChange={(e) => setSt({ ...st, default_days: e.target.value })} /></Field>
                    <Field label="Cảnh báo trước hạn (ngày)" span={2}><input type="number" min={0} max={60} value={st.warn_days || ''} onChange={(e) => setSt({ ...st, warn_days: e.target.value })} /></Field>
                    {tg('allow_self_approve', 'Cho phép người soạn tự ký duyệt văn bản của mình', 'Tắt nếu nhà trường yêu cầu người duyệt khác người soạn.')}
                    {tg('notify_on_issue', 'Gửi thông báo cho giáo viên khi phát hành văn bản', 'Thông báo hiện trong mục Thông báo của từng giáo viên.')}
                </div><small style={{ marginTop: 10 }}>Chỉ Hiệu trưởng / Phó hiệu trưởng / Quản trị mới lưu được cài đặt.</small></Card>}
            <CatModal item={cm} onClose={() => setCm(null)} done={() => { setCm(null); bump(); }} /><AgModal item={am} onClose={() => setAm(null)} done={() => { setAm(null); bump(); }} /><TplModal item={tm} onClose={() => setTm(null)} done={() => { setTm(null); bump(); }} />
        </div>
    );
}