'use client';

import { useCallback, useEffect, useState } from 'react';
import c from '@/modules/admin/categories/categories.module.css';
import { useFeedback } from '@/modules/admin/categories/components/Feedback';
import { Badge, Modal, Switch } from '@/modules/admin/categories/components/ui';
import s from '../cashbook.module.css';
import { cashApi, errorMessage, fieldErrors, type AccountInput } from '../cashApi';
import { fmtDate, moneyInput, parseMoney, today, vnd } from '../format';
import type { Account, BudgetRow, Category, Lookups } from '../types';
import CIcon from '../components/CIcon';
import { ACCOUNT_ICON, Card, RateBar } from '../components/Bits';

type Sub = 'accounts' | 'categories' | 'budgets';
interface Props { lookups: Lookups; refreshKey: number; onChanged: () => void }
const BLANK: AccountInput = { code: '', name: '', type: 'cash', bank_name: '', account_no: '', account_holder: '', methods: [], opening_balance: 0, opening_date: today(), color: '#0b6aa2', note: '', is_active: true };
const COLORS = ['#059669', '#0b6aa2', '#7c3aed', '#db2777', '#d97706', '#0d9488', '#dc2626', '#64748b'];

export default function MastersView({ lookups, refreshKey, onChanged }: Props) {
    const fb = useFeedback();
    const [sub, setSub] = useState<Sub>('accounts');
    const [edit, setEdit] = useState<{ id: number | null; f: AccountInput } | null>(null);
    const [cat, setCat] = useState<{ id: number | null; name: string; direction: 'in' | 'out'; color: string; is_active: boolean } | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [month, setMonth] = useState(today().slice(0, 7));
    const [budgets, setBudgets] = useState<BudgetRow[]>([]);
    const [limits, setLimits] = useState<Record<number, string>>({});
    const [busy, setBusy] = useState(false);

    const loadBudgets = useCallback(() => {
        cashApi.budgets(month).then((r) => { setBudgets(r.items); setLimits(Object.fromEntries(r.items.map((b) => [b.category_id, b.limit ? moneyInput(String(b.limit)) : '']))); }).catch((e) => fb.error('Không tải được hạn mức', errorMessage(e)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [month]);
    useEffect(() => { if (sub === 'budgets') loadBudgets(); }, [sub, loadBudgets, refreshKey]);

    const saveAccount = async () => {
        if (!edit) return;
        setBusy(true); setErrors({});
        try {
            if (edit.id) await cashApi.updateAccount(edit.id, edit.f); else await cashApi.createAccount(edit.f);
            fb.success('Đã lưu tài khoản quỹ'); setEdit(null); onChanged();
        } catch (e) { setErrors(fieldErrors(e)); fb.error('Không lưu được', errorMessage(e)); } finally { setBusy(false); }
    };
    const toggle = async (a: Account) => {
        try { await cashApi.toggleAccount(a.id); fb.success(a.is_active ? 'Đã tắt quỹ' : 'Đã bật quỹ'); onChanged(); } catch (e) { fb.error('Không thực hiện được', errorMessage(e)); }
    };
    const saveCat = async () => {
        if (!cat) return;
        setBusy(true);
        try {
            if (cat.id) await cashApi.updateCategory(cat.id, { name: cat.name, color: cat.color, is_active: cat.is_active }); else await cashApi.createCategory({ name: cat.name, direction: cat.direction, color: cat.color, is_active: cat.is_active });
            fb.success('Đã lưu hạng mục'); setCat(null); onChanged();
        } catch (e) { fb.error('Không lưu được', errorMessage(e)); } finally { setBusy(false); }
    };
    const delCat = async (k: Category) => {
        if (!(await fb.confirm({ title: `Xóa hạng mục “${k.name}”?`, tone: 'danger', confirmLabel: 'Xóa' }))) return;
        try { await cashApi.deleteCategory(k.id); fb.success('Đã xóa hạng mục'); onChanged(); } catch (e) { fb.error('Không xóa được', errorMessage(e)); }
    };
    const saveBudgets = async () => {
        setBusy(true);
        try { await cashApi.saveBudgets(month, budgets.map((b) => ({ category_id: b.category_id, limit: parseMoney(limits[b.category_id] ?? '') }))); fb.success('Đã lưu hạn mức chi'); loadBudgets(); onChanged(); }
        catch (e) { fb.error('Không lưu được', errorMessage(e)); } finally { setBusy(false); }
    };

    const f = edit?.f;
    const setF = (p: Partial<AccountInput>) => setEdit((e) => (e ? { ...e, f: { ...e.f, ...p } } : e));
    const err = (k: string) => errors[k] && <small style={{ color: '#dc2626' }}>{errors[k]}</small>;

    return (
        <>
            <div className={s.actionRow}>
                <div className={s.seg}>
                    {([['accounts', 'Tài khoản quỹ', 'wallet'], ['categories', 'Hạng mục thu – chi', 'layers'], ['budgets', 'Hạn mức chi', 'target']] as const).map(([k, l, ic]) => (
                        <button key={k} type="button" className={sub === k ? s.segOn : ''} onClick={() => setSub(k)}><CIcon name={ic} size={16} />{l}</button>
                    ))}
                </div>
                <span style={{ flex: 1 }} />
                {sub === 'accounts' && <button className={c.btnPrimary} onClick={() => { setErrors({}); setEdit({ id: null, f: BLANK }); }}><CIcon name="plus" size={16} /> Thêm tài khoản quỹ</button>}
                {sub === 'categories' && <button className={c.btnPrimary} onClick={() => setCat({ id: null, name: '', direction: 'out', color: '#0b6aa2', is_active: true })}><CIcon name="plus" size={16} /> Thêm hạng mục</button>}
                {sub === 'budgets' && <><input type="month" className={c.select} value={month} onChange={(e) => setMonth(e.target.value)} /><button className={c.btnPrimary} disabled={busy} onClick={saveBudgets}>Lưu hạn mức</button></>}
            </div>

            {sub === 'accounts' && (
                <div className={s.accGrid} style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
                    {lookups.accounts.map((a) => (
                        <div key={a.id} className={s.acc} style={{ ['--c' as string]: a.color ?? '#0b6aa2', opacity: a.is_active ? 1 : 0.6 }}>
                            <span className={s.ic}><CIcon name={ACCOUNT_ICON[a.type]} size={20} /></span>
                            <h4>{a.name} {!a.is_active && <Badge>Đã tắt</Badge>}</h4>
                            <small>{a.code} · {lookups.account_types[a.type]}{a.account_no ? ` · ${a.account_no}` : ''}</small>
                            <strong>{vnd(a.balance)}</strong>
                            <small>Số dư đầu kỳ {vnd(a.opening_balance)} từ {fmtDate(a.opening_date)} · {a.entries.toLocaleString('vi-VN')} dòng sổ</small>
                            <div className={s.actionRow} style={{ margin: '8px 0' }}>{a.methods.length ? a.methods.map((m) => <span key={m} className={`${s.pill} ${s.pillAuto}`}>{lookups.methods[m] ?? m}</span>) : <span className={s.muted}>Không nhận học phí tự động</span>}</div>
                            <div className={s.actionRow}>
                                <button className={c.btnSoft} onClick={() => { setErrors({}); setEdit({ id: a.id, f: { name: a.name, type: a.type, bank_name: a.bank_name, account_no: a.account_no, account_holder: a.account_holder, methods: a.methods, opening_balance: a.opening_balance, opening_date: a.opening_date, color: a.color, note: a.note, sort_order: a.sort_order, is_active: a.is_active } }); }}>Sửa</button>
                                <button className={a.is_active ? c.btnDangerSoft : c.btnPrimary} onClick={() => toggle(a)}>{a.is_active ? 'Tắt' : 'Bật'}</button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {sub === 'categories' && (
                <div className={s.grid2} style={{ gridTemplateColumns: '1fr 1fr' }}>
                    {(['in', 'out'] as const).map((d) => (
                        <Card key={d} title={d === 'in' ? 'Hạng mục thu' : 'Hạng mục chi'} icon={d === 'in' ? 'arrowIn' : 'arrowOut'}>
                            {lookups.categories.filter((k) => k.direction === d).map((k) => (
                                <div key={k.id} className={s.rowItem} style={{ opacity: k.is_active ? 1 : 0.55 }}>
                                    <span className={s.dot} style={{ background: k.color ?? '#64748b', width: 14, height: 14, borderRadius: 4 }} />
                                    <div><b>{k.name}</b><small>{k.code} · {k.vouchers} phiếu{k.is_system ? ' · hệ thống' : ''}</small></div>
                                    <button className={c.btnSoft} onClick={() => setCat({ id: k.id, name: k.name, direction: k.direction, color: k.color ?? '#0b6aa2', is_active: k.is_active })}>Sửa</button>
                                    {!k.is_system && <button className={c.btnDangerSoft} onClick={() => delCat(k)}>Xóa</button>}
                                </div>
                            ))}
                        </Card>
                    ))}
                </div>
            )}

            {sub === 'budgets' && (
                <section className={c.panel}>
                    <div className={c.tableWrap}><table className={c.table}>
                        <thead><tr><th>Hạng mục chi</th><th style={{ width: 220 }}>Hạn mức tháng (₫)</th><th>Đã chi</th><th style={{ width: 220 }}>Mức sử dụng</th></tr></thead>
                        <tbody>{budgets.map((b) => {
                            const lim = parseMoney(limits[b.category_id] ?? '');
                            const pct = lim ? (b.spent / lim) * 100 : 0;
                            return (
                                <tr key={b.category_id}>
                                    <td><span className={s.chipDot} style={{ background: b.color ?? '#64748b' }} /><b>{b.name}</b></td>
                                    <td><input className={c.select} style={{ width: '100%', textAlign: 'right', fontWeight: 800 }} inputMode="numeric" value={limits[b.category_id] ?? ''} onChange={(e) => setLimits((p) => ({ ...p, [b.category_id]: moneyInput(e.target.value) }))} placeholder="Không giới hạn" /></td>
                                    <td><span className={`${s.money} ${s.out}`}>{vnd(b.spent)}</span></td>
                                    <td>{lim ? <><RateBar value={pct} color={pct > 100 ? '#dc2626' : pct > 80 ? '#d97706' : '#059669'} /><small className={s.muted}>{Math.round(pct)}%{pct > 100 ? ' · vượt hạn mức' : ''}</small></> : <small className={s.muted}>—</small>}</td>
                                </tr>
                            );
                        })}</tbody>
                    </table></div>
                </section>
            )}

            <Modal open={!!edit} title={edit?.id ? 'Sửa tài khoản quỹ' : 'Thêm tài khoản quỹ'} onClose={() => setEdit(null)} wide>
                {f && (
                    <>
                        <div className={c.formGrid}>
                            {!edit?.id && <div className={c.field}><label>Mã quỹ <em>*</em></label><input value={f.code ?? ''} onChange={(e) => setF({ code: e.target.value.toUpperCase() })} placeholder="VD: NH-02" />{err('code')}</div>}
                            <div className={c.field}><label>Tên quỹ <em>*</em></label><input value={f.name} onChange={(e) => setF({ name: e.target.value })} />{err('name')}</div>
                            <div className={c.field}><label>Loại</label><select value={f.type} onChange={(e) => setF({ type: e.target.value })}>{Object.entries(lookups.account_types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                            <div className={c.field}><label>Ngân hàng / đơn vị</label><input value={f.bank_name ?? ''} onChange={(e) => setF({ bank_name: e.target.value })} /></div>
                            <div className={c.field}><label>Số tài khoản</label><input value={f.account_no ?? ''} onChange={(e) => setF({ account_no: e.target.value })} /></div>
                            <div className={c.field}><label>Chủ tài khoản</label><input value={f.account_holder ?? ''} onChange={(e) => setF({ account_holder: e.target.value })} /></div>
                            <div className={c.field}><label>Số dư đầu kỳ (₫)</label><input inputMode="numeric" value={moneyInput(String(f.opening_balance))} onChange={(e) => setF({ opening_balance: parseMoney(e.target.value) })} />{err('opening_balance')}</div>
                            <div className={c.field}><label>Tính sổ từ ngày <em>*</em></label><input type="date" value={f.opening_date} onChange={(e) => setF({ opening_date: e.target.value })} /><small className={s.muted}>Giao dịch trước ngày này không vào sổ của quỹ.</small></div>
                            <div className={`${c.field} ${c.fieldWide}`}><label>Học phí nộp bằng hình thức nào sẽ tự vào quỹ này?</label>
                                <div className={c.chips}>{Object.entries(lookups.methods).map(([k, v]) => (
                                    <button key={k} type="button" className={`${c.chip} ${f.methods.includes(k) ? c.chipOn : ''}`} onClick={() => setF({ methods: f.methods.includes(k) ? f.methods.filter((x) => x !== k) : [...f.methods, k] })}>{v}</button>
                                ))}</div></div>
                            <div className={`${c.field} ${c.fieldWide}`}><label>Màu nhận diện</label><div className={s.actionRow}>{COLORS.map((col) => <button key={col} type="button" aria-label={col} onClick={() => setF({ color: col })} style={{ width: 30, height: 30, borderRadius: 8, background: col, border: f.color === col ? '3px solid #0a2236' : '2px solid #fff', boxShadow: '0 0 0 1px #b7cde0' }} />)}</div></div>
                            <div className={c.field}><label>Đang hoạt động</label><Switch checked={!!f.is_active} onChange={(v) => setF({ is_active: v })} label="Hoạt động" /></div>
                        </div>
                        <div className={c.dialogActions}><button className={c.btnGhost} onClick={() => setEdit(null)}>Hủy</button><button className={c.btnPrimary} disabled={busy || !f.name} onClick={saveAccount}>Lưu</button></div>
                    </>
                )}
            </Modal>

            <Modal open={!!cat} title={cat?.id ? 'Sửa hạng mục' : 'Thêm hạng mục'} onClose={() => setCat(null)}>
                {cat && (
                    <>
                        <div className={c.formGrid}>
                            <div className={`${c.field} ${c.fieldWide}`}><label>Tên hạng mục <em>*</em></label><input value={cat.name} onChange={(e) => setCat({ ...cat, name: e.target.value })} /></div>
                            {!cat.id && <div className={c.field}><label>Loại</label><select value={cat.direction} onChange={(e) => setCat({ ...cat, direction: e.target.value as 'in' | 'out' })}><option value="in">Thu</option><option value="out">Chi</option></select></div>}
                            <div className={c.field}><label>Đang dùng</label><Switch checked={cat.is_active} onChange={(v) => setCat({ ...cat, is_active: v })} label="Đang dùng" /></div>
                            <div className={`${c.field} ${c.fieldWide}`}><label>Màu</label><div className={s.actionRow}>{COLORS.map((col) => <button key={col} type="button" aria-label={col} onClick={() => setCat({ ...cat, color: col })} style={{ width: 30, height: 30, borderRadius: 8, background: col, border: cat.color === col ? '3px solid #0a2236' : '2px solid #fff', boxShadow: '0 0 0 1px #b7cde0' }} />)}</div></div>
                        </div>
                        <div className={c.dialogActions}><button className={c.btnGhost} onClick={() => setCat(null)}>Hủy</button><button className={c.btnPrimary} disabled={busy || !cat.name} onClick={saveCat}>Lưu</button></div>
                    </>
                )}
            </Modal>
        </>
    );
}