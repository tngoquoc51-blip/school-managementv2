'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { cApi, errMsg } from './api';
import { useBc } from './ctx';
import { BHYT_PART, CONDUCT_TONE, RANK, RANK_TONE, fmtDate, money, num } from './format';
import { Avatar, Badge, Empty, Icon, Skeleton, useDebounced, useUI } from './ui';
import { TransferModal } from './Modals';
import type { ClassRow, StudentRow } from './types';

export default function ClassStudents({ cls, onChanged }: { cls: ClassRow; onChanged: () => void }) {
    const { scope, tick } = useBc();
    const { toast } = useUI();
    const [q, setQ] = useState('');
    const dq = useDebounced(q, 250);
    const [rows, setRows] = useState<StudentRow[] | null>(null);
    const [sel, setSel] = useState<Set<number>>(new Set());
    const [move, setMove] = useState(false);
    const [filter, setFilter] = useState<'' | 'risk' | 'debt' | 'officer'>('');

    const load = useCallback(async () => {
        try { setRows((await cApi.students(cls.id, { semester: scope.semester, days: scope.days, q: dq })).data); }
        catch (e) { toast('error', 'Không tải được danh sách học sinh', errMsg(e)); }
    }, [cls.id, scope.semester, scope.days, dq, toast]);
    useEffect(() => { load(); }, [load, tick]);

    const shown = useMemo(() => (rows || []).filter((s) => {
        if (filter === 'risk') return (s.avg !== null && s.avg < 5) || s.absent_unexcused >= 2 || s.disc_points >= 5;
        if (filter === 'debt') return s.debt > 0;
        if (filter === 'officer') return !!s.officer || !!s.group;
        return true;
    }), [rows, filter]);
    const toggle = (id: number) => setSel((x) => { const n = new Set(x); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const all = shown.length > 0 && shown.every((s) => sel.has(s.id));
    const chosen = (rows || []).filter((s) => sel.has(s.id));

    return (
        <div>
            <div className="bc-bar2">
                <div className="bc-search"><Icon n="search" /><input className="bc-input" placeholder="Tìm học sinh theo tên hoặc mã…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm học sinh" /></div>
                {([['', 'Tất cả'], ['risk', 'Cần quan tâm'], ['debt', 'Còn nợ phí'], ['officer', 'Cán bộ lớp / tổ']] as const).map(([k, l]) => <button key={k} className={`bc-chipbtn${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
                <span style={{ flex: 1 }} />
                <button className="bc-btn" onClick={() => cApi.exportCsv('students', scope, cls.id).catch((e) => toast('error', 'Chưa xuất được file', errMsg(e)))}><Icon n="download" /> Xuất danh sách</button>
            </div>
            {sel.size > 0 && <div className="bc-bulk"><b>Đã chọn {sel.size} học sinh</b><span style={{ flex: 1 }} /><button className="bc-btn" onClick={() => setMove(true)}><Icon n="swap" /> Chuyển lớp</button><button className="bc-btn" onClick={() => setSel(new Set())}>Bỏ chọn</button></div>}
            <div className="bc-card flush">
                {!rows ? <Skeleton rows={9} /> : shown.length === 0 ? <Empty icon="users" title="Không có học sinh nào" hint="Thử đổi bộ lọc." /> : (
                    <div className="bc-tablewrap"><table className="bc-table">
                        <thead><tr><th className="ck"><input type="checkbox" checked={all} onChange={() => setSel(all ? new Set() : new Set(shown.map((s) => s.id)))} aria-label="Chọn tất cả" /></th><th>Học sinh</th><th>Ngày sinh</th><th className="bc-num">Điểm TB</th><th>Học lực</th><th className="bc-num">Vắng (CP/KP)</th><th>Hạnh kiểm</th><th className="bc-num">Vi phạm</th><th>Chức vụ / tổ</th><th>BHYT</th><th className="bc-num">Nợ phí</th></tr></thead>
                        <tbody>{shown.map((s, i) => (
                            <tr key={s.id} className={sel.has(s.id) ? 'sel' : ''}>
                                <td className="ck"><input type="checkbox" checked={sel.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Chọn ${s.full_name}`} /></td>
                                <td><div className="who"><Avatar name={s.full_name} /><div><b>{i + 1}. {s.full_name}</b><span>{s.code} · {s.gender}</span></div></div></td>
                                <td>{fmtDate(s.birth_date)}</td>
                                <td className="bc-num"><b>{num(s.avg, 2)}</b></td>
                                <td>{s.rank ? <Badge kind={RANK_TONE[s.rank]}>{RANK[s.rank]}</Badge> : '—'}</td>
                                <td className="bc-num">{s.absent_excused}/<b style={{ color: s.absent_unexcused ? 'var(--bad)' : undefined }}>{s.absent_unexcused}</b>{s.late > 0 && <span className="bc-sub"> · muộn {s.late}</span>}</td>
                                <td>{s.conduct ? <Badge kind={CONDUCT_TONE[s.conduct] || 'mute'}>{s.conduct}</Badge> : '—'}</td>
                                <td className="bc-num">{s.disc_points ? `${s.disc_points} đ` : '—'}</td>
                                <td>{s.officer_label || ''}{s.group ? <span className="bc-sub">{s.officer_label ? ' · ' : ''}Tổ {s.group}</span> : ''}</td>
                                <td>{s.bhyt ? <span className="bc-sub">{BHYT_PART[s.bhyt.participation] || s.bhyt.participation}{s.bhyt.card_status === 'issued' || s.bhyt.card_status === 'handed' ? ' · có thẻ' : ''}</span> : '—'}</td>
                                <td className="bc-num">{s.debt > 0 ? <span className="bc-chip expiring">{money(s.debt)}</span> : '—'}</td>
                            </tr>
                        ))}</tbody>
                    </table></div>
                )}
            </div>
            {move && <TransferModal from={cls} students={chosen} onClose={() => setMove(false)} onDone={() => { setSel(new Set()); onChanged(); load(); }} />}
        </div>
    );
}