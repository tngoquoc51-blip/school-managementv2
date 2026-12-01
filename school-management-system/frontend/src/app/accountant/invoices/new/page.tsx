'use client';
// Đặt tại: frontend/src/app/accountant/invoices/new/page.tsx
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import '@/modules/accountant/studentFinance/studentFinance.css';
import '@/modules/accountant/invoices/invoices.css';
import { ToastHost, toast } from '@/modules/accountant/studentFinance/Toast';
import { Avatar, Field, TopBar } from '@/modules/accountant/studentFinance/ui';
import { errMsg } from '@/modules/accountant/studentFinance/service';
import { fmtMoney } from '@/modules/accountant/studentFinance/types';
import { invoiceApi } from '@/modules/accountant/invoices/service';
import { CATEGORY_LABEL, InvMeta, LookupStudent } from '@/modules/accountant/invoices/types';

interface Line { key: number; fee_item_id: number | null; category: string; description: string; quantity: number; unit_price: number; discount: number }
const iso = (d: Date) => d.toISOString().slice(0, 10);
let k = 0;

export default function NewInvoicePage() {
    const router = useRouter();
    const [meta, setMeta] = useState<InvMeta | null>(null);
    const [year, setYear] = useState<number | undefined>();
    const [q, setQ] = useState(''); const [results, setResults] = useState<LookupStudent[]>([]); const [searching, setSearching] = useState(false);
    const [stu, setStu] = useState<LookupStudent | null>(null);
    const [term, setTerm] = useState('HK1'); const [title, setTitle] = useState('');
    const [issue, setIssue] = useState(iso(new Date())); const [due, setDue] = useState(iso(new Date(Date.now() + 30 * 864e5)));
    const [note, setNote] = useState(''); const [dup, setDup] = useState(false);
    const [lines, setLines] = useState<Line[]>([]);
    const [useWaiver, setUseWaiver] = useState(false);
    const [busy, setBusy] = useState(false);
    const yearLabel = meta?.years.find((y) => y.id === year)?.label ?? '';

    useEffect(() => { invoiceApi.meta().then((r) => { setMeta(r.data); setYear(r.data.current_year); }).catch((e) => toast.error('Không tải được danh mục', errMsg(e))); }, []);
    useEffect(() => { // tiêu đề gợi ý theo kỳ
        const t = { YEAR: 'Các khoản thu đầu năm học', HK1: 'Học phí và các khoản thu học kỳ 1', HK2: 'Học phí và các khoản thu học kỳ 2' }[term];
        setTitle(`${t} ${yearLabel}`.trim());
    }, [term, yearLabel]);

    const timer = useRef<any>();
    useEffect(() => {
        clearTimeout(timer.current);
        if (q.trim().length < 2 || stu) { setResults([]); return; }
        timer.current = setTimeout(async () => {
            setSearching(true);
            try { setResults((await invoiceApi.lookup(q.trim(), year)).data); } catch (e) { toast.error('Không tìm được học sinh', errMsg(e)); } finally { setSearching(false); }
        }, 350);
    }, [q, year, stu]);

    const addItem = (id: string) => {
        const it = meta?.fee_items.find((x) => x.id === Number(id)); if (!it) return;
        setLines((p) => [...p, { key: ++k, fee_item_id: it.id, category: it.category, description: it.name, quantity: 1, unit_price: it.amount,
            discount: useWaiver && stu && it.category === 'tuition' ? Math.round((it.amount * stu.waiver_percent) / 100) : 0 }]);
    };
    const upd = (key: number, patch: Partial<Line>) => setLines((p) => p.map((l) => (l.key === key ? { ...l, ...patch } : l)));

    // Áp dụng miễn giảm (% của diện cao nhất) cho các dòng học phí
    useEffect(() => {
        if (!stu) return;
        setLines((p) => p.map((l) => l.category === 'tuition' ? { ...l, discount: useWaiver ? Math.round((l.quantity * l.unit_price * stu.waiver_percent) / 100) : 0 } : l));
    }, [useWaiver, stu]); // eslint-disable-line

    const sub = useMemo(() => lines.reduce((a, l) => a + l.quantity * l.unit_price, 0), [lines]);
    const disc = useMemo(() => lines.reduce((a, l) => a + l.discount, 0), [lines]);
    const badLine = lines.some((l) => !l.description.trim() || l.quantity < 1 || l.unit_price < 0 || l.discount < 0 || l.discount > l.quantity * l.unit_price);
    const canSave = !!stu && lines.length > 0 && !badLine && sub > 0 && title.trim() && issue && due && due >= issue;

    const save = async () => {
        if (!stu || !year) return; setBusy(true);
        try {
            const r = await invoiceApi.create({ student_code: stu.code, school_year_id: year, term, title, issue_date: issue, due_date: due, note: note || null, allow_duplicate: dup,
                items: lines.map((l) => ({ fee_item_id: l.fee_item_id, description: l.description, quantity: l.quantity, unit_price: l.unit_price, discount: l.discount })) });
            toast.success('Đã lập hóa đơn', `${r.data.code} – ${fmtMoney(r.data.total)}`);
            router.push(`/accountant/invoices/${r.data.code}`);
        } catch (e) { toast.error('Lập hóa đơn thất bại', errMsg(e)); setBusy(false); }
    };

    const items = (meta?.fee_items || []).filter((f) => !stu || !f.grade || f.grade === stu.grade);

    return (
        <div className="sf-root">
            <ToastHost />
            <TopBar title="Lập hóa đơn mới" sub="Phát hành hóa đơn lẻ cho một học sinh" back={{ href: '/accountant/invoices', label: 'Danh sách' }} />
            <div className="sf-wrap">
                <div className="iv-layout">
                    <div style={{ display: 'grid', gap: 16 }}>
                        <div className="sf-card"><div className="sf-pane" style={{ display: 'grid', gap: 12 }}>
                            <h3 style={{ margin: 0, color: '#12327a' }}>1. Chọn học sinh</h3>
                            <div className="sf-2c"><Field label="Năm học"><select className="sf-sel" style={{ width: '100%' }} value={year ?? ''} disabled={!!stu} onChange={(e) => setYear(Number(e.target.value))}>{meta?.years.map((y) => <option key={y.id} value={y.id}>{y.label}</option>)}</select></Field>
                                {!stu && <Field label="Tìm theo tên hoặc mã học sinh"><input className="sf-in" placeholder="VD: Nguyễn Văn A hoặc HS250001" value={q} onChange={(e) => setQ(e.target.value)} /></Field>}</div>
                            {searching && <div className="sf-skel" />}
                            {!stu && results.map((s) => <div key={s.id} className="iv-pick" onClick={() => { setStu(s); setQ(''); setResults([]); setUseWaiver(false); }}>
                                <Avatar name={s.full_name} /><div style={{ flex: 1 }}><b>{s.full_name}</b><div style={{ color: '#64748b', fontSize: 12 }}>{s.code} · {s.class_name}</div></div>
                                {s.waiver_percent > 0 && <span className="sf-badge info">Miễn giảm {s.waiver_percent}%</span>}</div>)}
                            {!stu && q.trim().length >= 2 && !searching && results.length === 0 && <div className="sf-empty" style={{ padding: 14 }}>Không tìm thấy học sinh trong năm học này.</div>}
                            {stu && <div className="iv-pick on"><Avatar name={stu.full_name} /><div style={{ flex: 1 }}><b>{stu.full_name}</b><div style={{ color: '#64748b', fontSize: 12 }}>{stu.code} · {stu.class_name} · đã có {stu.invoice_count} hóa đơn</div></div>
                                <button className="sf-btn ghost sm" onClick={() => { setStu(null); setLines([]); }}>Đổi học sinh</button></div>}
                        </div></div>

                        <div className="sf-card"><div className="sf-pane" style={{ display: 'grid', gap: 12 }}>
                            <h3 style={{ margin: 0, color: '#12327a' }}>2. Thông tin hóa đơn</h3>
                            <div className="sf-2c"><Field label="Kỳ thu"><select className="sf-sel" style={{ width: '100%' }} value={term} onChange={(e) => setTerm(e.target.value)}><option value="YEAR">Đầu năm</option><option value="HK1">Học kỳ 1</option><option value="HK2">Học kỳ 2</option></select></Field>
                                <Field label="Nội dung hóa đơn"><input className="sf-in" maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
                                <Field label="Ngày lập"><input type="date" className="sf-in" value={issue} onChange={(e) => setIssue(e.target.value)} /></Field>
                                <Field label="Hạn nộp"><input type="date" className="sf-in" min={issue} value={due} onChange={(e) => setDue(e.target.value)} /></Field></div>
                            <Field label="Ghi chú (tùy chọn)"><input className="sf-in" maxLength={255} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
                        </div></div>

                        <div className="sf-card"><div className="sf-pane">
                            <h3 style={{ margin: '0 0 10px', color: '#12327a' }}>3. Các khoản thu</h3>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                                <select className="sf-sel" value="" onChange={(e) => addItem(e.target.value)}><option value="">＋ Thêm khoản thu từ danh mục...</option>
                                    {items.map((f) => <option key={f.id} value={f.id}>{CATEGORY_LABEL[f.category] || f.category} – {f.name} ({fmtMoney(f.amount)})</option>)}</select>
                                <button className="sf-btn ghost" onClick={() => setLines((p) => [...p, { key: ++k, fee_item_id: null, category: 'other', description: '', quantity: 1, unit_price: 0, discount: 0 }])}>＋ Khoản tự nhập</button>
                                {stu && stu.waiver_percent > 0 && <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={useWaiver} onChange={(e) => setUseWaiver(e.target.checked)} />Áp dụng miễn giảm {stu.waiver_percent}% cho học phí</label>}
                            </div>
                            {lines.length === 0 && <div className="sf-empty" style={{ padding: 24 }}>Chưa có khoản thu nào. Chọn từ danh mục hoặc thêm khoản tự nhập.</div>}
                            {lines.length > 0 && <div className="iv-line" style={{ fontSize: 12, color: '#64748b', textTransform: 'uppercase' }}><span>Khoản thu</span><span>SL</span><span>Đơn giá</span><span>Giảm</span><span>Thành tiền</span><span /></div>}
                            {lines.map((l) => <div key={l.key} className="iv-line">
                                <input className="sf-in" value={l.description} onChange={(e) => upd(l.key, { description: e.target.value })} placeholder="Tên khoản thu" />
                                <input type="number" className="sf-in" min={1} value={l.quantity} onChange={(e) => upd(l.key, { quantity: Math.max(1, Number(e.target.value)) })} />
                                <input type="number" className="sf-in" min={0} step={1000} value={l.unit_price} onChange={(e) => upd(l.key, { unit_price: Math.max(0, Number(e.target.value)) })} />
                                <input type="number" className="sf-in" min={0} step={1000} value={l.discount} style={l.discount > l.quantity * l.unit_price ? { borderColor: '#dc2626' } : undefined} onChange={(e) => upd(l.key, { discount: Math.max(0, Number(e.target.value)) })} />
                                <b style={{ textAlign: 'right' }}>{fmtMoney(l.quantity * l.unit_price - l.discount)}</b>
                                <button className="iv-x" onClick={() => setLines((p) => p.filter((x) => x.key !== l.key))} aria-label="Xóa">×</button></div>)}
                        </div></div>
                    </div>

                    <div className="iv-side iv-sticky">
                        <div className="sf-card"><div className="sf-pane">
                            <h3 style={{ margin: '0 0 8px', color: '#12327a' }}>Tóm tắt hóa đơn</h3>
                            <div className="iv-total"><span>Học sinh</span><b>{stu?.full_name ?? '—'}</b></div>
                            <div className="iv-total"><span>Số khoản thu</span><b>{lines.length}</b></div>
                            <div className="iv-total"><span>Tổng tiền hàng</span><b>{fmtMoney(sub)}</b></div>
                            <div className="iv-total"><span>Giảm giá</span><b>− {fmtMoney(disc)}</b></div>
                            <div className="iv-total big"><span>Tổng phải thu</span><span>{fmtMoney(sub - disc)}</span></div>
                            <label style={{ display: 'flex', gap: 6, alignItems: 'center', margin: '12px 0', fontSize: 13 }}><input type="checkbox" checked={dup} onChange={(e) => setDup(e.target.checked)} />Cho phép lập trùng (cùng kỳ & nội dung)</label>
                            <button className="sf-btn" style={{ width: '100%', justifyContent: 'center' }} disabled={!canSave || busy} onClick={save}>{busy ? 'Đang lập...' : 'Phát hành hóa đơn'}</button>
                            {!canSave && <small style={{ color: '#64748b', display: 'block', marginTop: 8 }}>Cần chọn học sinh, thêm ít nhất một khoản thu hợp lệ và hạn nộp không trước ngày lập.</small>}
                        </div></div>
                    </div>
                </div>
            </div>
        </div>
    );
}