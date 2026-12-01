'use client';

import { useEffect, useState } from 'react';
import s from '@/modules/accountant/dashboard/acc.module.css';
import { Card, Chip, Empty, ErrorBox, Icon, Pager, Skeleton, useAsync, useToast } from '@/modules/accountant/dashboard/ui';
import { errorMessage, payApi } from '../api';
import { usePay } from '../ctx';
import { num } from '../format';
import type { StaffPage } from '../types';

const PER = 15;
const STATES = [{ k: '', l: 'Tất cả' }, { k: 'unverified', l: 'Chưa đối chiếu' }, { k: 'verified', l: 'Đã đối chiếu' }, { k: 'no_bank', l: 'Thiếu số tài khoản' }, { k: 'inactive', l: 'Tạm dừng' }];

export default function StaffTab() {
    const pay = usePay(); const toast = useToast(); const st = useAsync<StaffPage>();
    const [q, setQ] = useState(''); const [subject, setSubject] = useState(''); const [state, setState] = useState(pay.tabFilter?.tab === 'staff' ? pay.tabFilter.value : ''); const [page, setPage] = useState(1); const [pick, setPick] = useState<number[]>([]);
    const load = () => st.run(() => payApi.staff(pay.yearId, { q, subject_id: subject, state }, page, PER));
    useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [q, subject, state, page, pay.yearId, pay.tick]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { setPage(1); setPick([]); }, [q, subject, state]);
    const d = st.data; const can = pay.me.can_write;
    const sync = async () => { try { const r = await payApi.syncStaff(); toast('ok', r.message); pay.reload(); } catch (e) { toast('err', errorMessage(e)); } };
    const verify = async () => { try { const r = await payApi.verifyStaff(pick); toast('ok', r.message); setPick([]); pay.reload(); } catch (e) { toast('err', errorMessage(e)); } };
    const toggle = (id: number) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

    return (
        <div className={s.stack}>
            {d && <div className={s.stats3}>
                <div className={s.statPlain}><em>Tổng hồ sơ</em><b>{d.summary.total}</b></div>
                <div className={s.statPlain}><em>Chưa đối chiếu</em><b className={d.summary.unverified ? s.neg : s.pos}>{d.summary.unverified}</b></div>
                <div className={s.statPlain}><em>Thiếu số tài khoản</em><b>{d.summary.no_bank}</b></div>
                <div className={s.statPlain}><em>Tạm dừng hưởng lương</em><b>{d.summary.inactive}</b></div>
            </div>}
            <Card title="Hồ sơ lương giáo viên" sub="Hệ số, thâm niên, chức vụ, người phụ thuộc và tài khoản nhận lương. Dữ liệu giáo viên lấy từ danh sách giáo viên của trường."
                  right={can ? <div className={s.btnRow} style={{ marginTop: 0 }}>{pick.length > 0 && <button className={`${s.btn} ${s.primary}`} onClick={verify}><Icon name="check" size={15} /> Đã đối chiếu ({pick.length})</button>}<button className={s.btn} onClick={sync}><Icon name="refresh" size={15} /> Đồng bộ danh sách</button></div> : undefined}>
                <div className={s.filters}>
                    <div className={s.searchBox}><Icon name="search" size={16} /><input className={s.input} placeholder="Tìm tên hoặc mã giáo viên…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                    <select className={s.input} value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Tổ bộ môn"><option value="">Tất cả bộ môn</option>{pay.lk.subjects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                </div>
                <div className={s.statusTabs} style={{ marginBottom: 12 }}>{STATES.map((x) => <button key={x.k} className={state === x.k ? s.stOn : ''} onClick={() => setState(x.k)}><span>{x.l}</span></button>)}</div>
                {st.error ? <ErrorBox message={st.error} onRetry={load} /> : !d ? <Skeleton h={340} /> : d.items.length === 0 ? <Empty icon="users" title="Không có giáo viên phù hợp" /> : (<>
                    <div className={s.tableWrap}><table className={s.table}>
                        <thead><tr>{can && <th />}<th>Giáo viên</th><th>Chức danh</th><th className={s.r}>Hệ số</th><th className={s.r}>Lương theo hệ số</th><th className={s.r}>Thâm niên</th><th className={s.r}>Phụ thuộc</th><th>Tài khoản</th><th>Tình trạng</th></tr></thead>
                        <tbody>{d.items.map((r) => (
                            <tr key={r.teacher_id} className={s.click} onClick={() => pay.openStaff(r.teacher_id)}>
                                {can && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={pick.includes(r.teacher_id)} onChange={() => toggle(r.teacher_id)} aria-label={`Chọn ${r.full_name}`} /></td>}
                                <td><b>{r.full_name}</b><small className={s.sub}>{r.code} · {r.subject ?? '—'}{r.homeroom ? ` · GVCN ${r.homeroom}` : ''}</small></td>
                                <td>{r.rank_code}<small className={s.sub}>Bậc {r.step}{r.position_coef > 0 ? ` · CV ${String(r.position_coef).replace('.', ',')}` : ''}</small></td>
                                <td className={s.r}>{String(r.coefficient).replace('.', ',')}</td><td className={s.r}>{num(r.basic)}đ</td><td className={s.r}>{r.seniority_years} năm</td><td className={s.r}>{r.dependents}</td>
                                <td>{r.bank_no ? <>{r.bank_name ?? ''}<small className={s.sub}>{r.bank_no}</small></> : <Chip tone="warn">Chưa có</Chip>}</td>
                                <td>{!r.active ? <Chip tone="mute">Tạm dừng</Chip> : r.verified ? <Chip tone="ok">Đã đối chiếu</Chip> : <Chip tone="warn">Chưa đối chiếu</Chip>}</td>
                            </tr>))}</tbody>
                    </table></div>
                    <Pager page={page} per={PER} total={d.total} onPage={setPage} />
                </>)}
            </Card>
        </div>
    );
}