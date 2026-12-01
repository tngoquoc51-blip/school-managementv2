'use client';
import { useCallback, useEffect, useState } from 'react';
import { auditService, errMsg } from './auditService';
import { actionLabel, CATEGORY, fmtDT, fmtMoney, SEV } from './constants';
import { CatBadge, MarkBadge, SevDot } from './parts';
import type { Ev, Filters, Paged, SavedView, TabProps } from './types';
import { Avatar, Empty, Field, Icon, Modal, Pager, SkelRows, useUI } from './ui';

const BLANK: Filters = { q: '', category: '', severity: '', actor: '', role: '', from: '', to: '', min_amount: '', mark: '', action: '', entity_code: '', off_hours: '', status: '' };
const toggle = (csv: string, v: string) => { const s = new Set(csv ? csv.split(',') : []); s.has(v) ? s.delete(v) : s.add(v); return [...s].join(','); };

export default function EventsTab({ meta, days, tick, filter, fresh, clearFresh, openEvent, refresh }: TabProps) {
    const { toast, confirm } = useUI();
    const [f, setF] = useState<Filters>({ ...BLANK, ...(filter ?? {}) });
    const [page, setPage] = useState(1);
    const [sort, setSort] = useState({ k: 'occurred_at', dir: 'desc' });
    const [data, setData] = useState<Paged<Ev> | null>(null);
    const [live, setLive] = useState(false);
    const [views, setViews] = useState<SavedView[]>([]);
    const [saving, setSaving] = useState(false);
    const [viewName, setViewName] = useState('');
    const [more, setMore] = useState(false);

    useEffect(() => { setF({ ...BLANK, ...(filter ?? {}) }); setPage(1); }, [filter]);
    useEffect(() => { auditService.views().then(setViews).catch(() => {}); }, []);

    const params = useCallback(() => ({ ...f, days: f.from ? '' : days, sort: sort.k, dir: sort.dir }), [f, days, sort]);
    const load = useCallback((silent = false) => {
        if (!silent) setData(null);
        auditService.events({ ...params(), page, per_page: 20 }).then((x) => { setData(x); clearFresh(); })
            .catch((e) => { toast('error', 'Không tải được nhật ký', errMsg(e)); setData({ data: [], current_page: 1, last_page: 1, total: 0, per_page: 20 }); });
    }, [params, page]);
    useEffect(() => { const t = setTimeout(() => load(), f.q ? 300 : 0); return () => clearTimeout(t); }, [load, tick]);

    // chế độ trực tiếp: tự tải lại khi có hoạt động mới
    useEffect(() => { if (live && fresh > 0 && page === 1) load(true); }, [fresh, live]);

    const set = (k: string, v: string) => { setF((s) => ({ ...s, [k]: v })); setPage(1); };
    const th = (k: string, label: string) => (
        <th style={{ cursor: 'pointer' }} onClick={() => setSort((s) => ({ k, dir: s.k === k && s.dir === 'desc' ? 'asc' : 'desc' }))}>{label}{sort.k === k ? (sort.dir === 'desc' ? ' ↓' : ' ↑') : ''}</th>
    );
    const active = Object.entries(f).filter(([, v]) => v).length;

    const saveView = async () => {
        try { await auditService.saveView(viewName.trim(), Object.fromEntries(Object.entries(f).filter(([, v]) => v))); toast('success', 'Đã lưu bộ lọc', viewName); setSaving(false); setViewName(''); auditService.views().then(setViews); }
        catch (e) { toast('error', 'Không lưu được bộ lọc', errMsg(e)); }
    };
    const exportCsv = async () => {
        if (!(await confirm({ title: 'Xuất nhật ký ra CSV?', text: 'Thao tác xuất file sẽ được ghi lại trong nhật ký giám sát (ai xuất, lúc nào, bộ lọc nào).', okLabel: 'Xuất file' }))) return;
        try { await auditService.exportCsv(params()); toast('success', 'Đã xuất file CSV'); refresh(); } catch (e) { toast('error', 'Xuất file thất bại', errMsg(e)); }
    };

    return (
        <section className="au-card">
            <div className="au-card-h">
                <h3>Nhật ký hoạt động</h3>
                <span className={`au-live ${live ? 'on' : ''}`} onClick={() => { setLive((v) => !v); toast('info', live ? 'Đã tắt chế độ trực tiếp' : 'Đã bật chế độ trực tiếp', live ? undefined : `Tự cập nhật mỗi ${meta.settings.poll_sec} giây khi có hoạt động mới`); }} role="switch" aria-checked={live}><i />Trực tiếp</span>
                <button className="au-btn sm" onClick={() => setSaving(true)} disabled={!active}><Icon n="bookmark" />Lưu bộ lọc</button>
                <button className="au-btn sm" onClick={exportCsv}><Icon n="download" />Xuất CSV</button>
            </div>

            {fresh > 0 && !live && (
                <div className="au-note info" style={{ margin: '12px 18px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Icon n="pulse" className="" /> Có <b>{fresh}</b> hoạt động mới.
                    <button className="au-btn sm primary" style={{ marginLeft: 'auto' }} onClick={() => { setPage(1); load(); }}>Tải lại danh sách</button>
                </div>)}

            {views.length > 0 && (
                <div className="au-views" style={{ padding: '12px 18px 0' }}>
                    <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 600 }}>Bộ lọc đã lưu:</span>
                    {views.map((v) => (
                        <span key={v.id} className="au-view"><button onClick={() => { setF({ ...BLANK, ...v.filters }); setPage(1); }}>{v.name}</button>
              <button className="x" aria-label="Xóa" onClick={async () => { await auditService.deleteView(v.id); setViews((s) => s.filter((y) => y.id !== v.id)); }}><Icon n="x" className="" /></button></span>))}
                </div>)}

            <div className="au-filters">
                <input className="au-input" placeholder="Tìm mô tả, mã phiếu, người thực hiện…" value={f.q} onChange={(e) => set('q', e.target.value)} />
                <select className="au-select" value={f.actor} onChange={(e) => set('actor', e.target.value)}>
                    <option value="">Mọi người thực hiện</option>{meta.actors.map((a) => <option key={a.actor_name + a.actor_role} value={a.actor_name}>{a.actor_name} ({a.n})</option>)}</select>
                <select className="au-select" value={f.mark} onChange={(e) => set('mark', e.target.value)}>
                    <option value="">Mọi trạng thái rà soát</option><option value="flagged">Cần theo dõi</option><option value="reviewed">Đã rà soát</option><option value="none">Chưa rà soát</option></select>
                <input type="date" className="au-input" style={{ width: 148 }} value={f.from} onChange={(e) => set('from', e.target.value)} title="Từ ngày" />
                <input type="date" className="au-input" style={{ width: 148 }} value={f.to} onChange={(e) => set('to', e.target.value)} title="Đến ngày" />
                <button className="au-btn sm ghost" onClick={() => setMore((m) => !m)}><Icon n="filter" />{more ? 'Thu gọn' : 'Lọc nâng cao'}</button>
                {active > 0 && <button className="au-btn sm ghost" onClick={() => { setF(BLANK); setPage(1); }}>Xóa lọc ({active})</button>}
            </div>
            <div style={{ padding: '10px 18px 0' }} className="au-chips">
                {Object.entries(CATEGORY).filter(([k]) => !['finance'].includes(k)).map(([k, c]) => (
                    <button key={k} className={`au-chip ${f.category.split(',').includes(k) ? 'on' : ''}`} onClick={() => set('category', toggle(f.category, k))}>{c.label}</button>))}
                <span style={{ width: 1, background: 'var(--line)', margin: '0 4px' }} />
                {(Object.keys(SEV) as (keyof typeof SEV)[]).map((s) => (
                    <button key={s} className={`au-chip ${f.severity.split(',').includes(s) ? 'on' : ''}`} onClick={() => set('severity', toggle(f.severity, s))}>{SEV[s].label}</button>))}
            </div>
            {more && (
                <div className="au-filters" style={{ borderBottom: 0 }}>
                    <input className="au-input" style={{ width: 170 }} type="number" placeholder="Số tiền từ…" value={f.min_amount} onChange={(e) => set('min_amount', e.target.value)} />
                    <input className="au-input" style={{ width: 170 }} placeholder="Mã đối tượng (VD PT23…)" value={f.entity_code} onChange={(e) => set('entity_code', e.target.value)} />
                    <select className="au-select" value={f.role} onChange={(e) => set('role', e.target.value)}><option value="">Mọi vai trò</option>{meta.roles.map((r) => <option key={r}>{r}</option>)}</select>
                    <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={!!f.off_hours} onChange={(e) => set('off_hours', e.target.checked ? '1' : '')} />Chỉ ngoài giờ làm việc ({meta.settings.off_start}h–{meta.settings.off_end}h)</label>
                    <label style={{ display: 'flex', gap: 7, alignItems: 'center', fontWeight: 500 }}><input type="checkbox" checked={f.status === 'failed'} onChange={(e) => set('status', e.target.checked ? 'failed' : '')} />Chỉ thao tác thất bại</label>
                </div>)}

            {!data ? <SkelRows /> : !data.data.length ? <Empty text={active ? 'Không có hoạt động khớp bộ lọc' : 'Chưa có hoạt động nào trong khoảng thời gian này'} /> : (
                <div className="au-table-wrap" style={{ marginTop: 10 }}>
                    <table className="au-table">
                        <thead><tr><th style={{ width: 28 }} />{th('occurred_at', 'Thời gian')}<th>Nhóm</th><th>Hoạt động</th><th>Người thực hiện</th>{th('amount', 'Số tiền')}<th>Rà soát</th></tr></thead>
                        <tbody>
                        {data.data.map((e) => (
                            <tr key={e.uid} className={`row ${e.mark_status === 'flagged' ? 'au-flag' : e.mark_status === 'reviewed' ? 'au-rev' : ''}`} onClick={() => openEvent(e.uid)}>
                                <td><SevDot s={e.severity} /></td>
                                <td className="au-mono" style={{ whiteSpace: 'nowrap' }}>{fmtDT(e.occurred_at)}</td>
                                <td><CatBadge c={e.category} /></td>
                                <td style={{ maxWidth: 460 }}><b style={{ fontWeight: 600 }}>{actionLabel(e.action)}</b>{e.status === 'failed' && <span className="au-badge bad" style={{ marginLeft: 6 }}>Thất bại</span>}
                                    <small style={{ display: 'block', color: 'var(--muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={e.summary}>{e.summary}</small></td>
                                <td><div className="au-cell"><Avatar name={e.actor_name} /><div>{e.actor_name}<small>{e.actor_role}{e.ip ? ` · ${e.ip}` : ''}</small></div></div></td>
                                <td className="au-money">{e.amount != null ? fmtMoney(e.amount) : ''}</td>
                                <td><MarkBadge s={e.mark_status} /></td>
                            </tr>))}
                        </tbody>
                    </table>
                </div>)}
            {data && <Pager page={data.current_page} last={data.last_page} total={data.total} onPage={setPage} />}

            {saving && (
                <Modal title="Lưu bộ lọc hiện tại" onClose={() => setSaving(false)} footer={<><button className="au-btn" onClick={() => setSaving(false)}>Hủy</button><button className="au-btn primary" disabled={viewName.trim().length < 2} onClick={saveView}>Lưu</button></>}>
                    <Field label="Tên bộ lọc" hint="VD: Phiếu bị hủy cuối tuần, Thu tiền mặt lớn…"><input className="au-input" autoFocus value={viewName} onChange={(e) => setViewName(e.target.value)} maxLength={80} /></Field>
                </Modal>)}
        </section>
    );
}