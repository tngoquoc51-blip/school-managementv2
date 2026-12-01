'use client';

import type { Employee, ListMeta, Options } from '../_lib/types';
import { CAT_COLOR, daysLeftText, dmy, STATUS_TONE } from '../_lib/util';
import { Avatar, Badge, Empty, Icon, Skel } from './ui';

interface Props { rows: Employee[]; meta: ListMeta | null; opts: Options; loading: boolean; mode: 'grid' | 'table'; page: number; onPage: (p: number) => void; onOpen: (id: number) => void; onCreate: () => void }

const Tags = ({ e, opts }: { e: Employee; opts: Options }) => (
    <>
        {e.status !== 'working' && <Badge tone={STATUS_TONE[e.status]}>{opts.statuses[e.status]}</Badge>}
        {e.on_leave && <Badge tone="warn" dot>Đang nghỉ</Badge>}
        {e.pending_leaves > 0 && <Badge tone="sky">{e.pending_leaves} đơn chờ</Badge>}
        {e.contract && e.contract.days_left !== null && e.contract.days_left <= 60 && <Badge tone={e.contract.days_left < 0 ? 'err' : 'warn'}>HĐ {daysLeftText(e.contract.days_left).toLowerCase()}</Badge>}
        {!e.contract && e.status === 'working' && <Badge tone="mut">Chưa có HĐ</Badge>}
    </>
);

export default function Directory({ rows, meta, opts, loading, mode, page, onPage, onOpen, onCreate }: Props) {
    if (loading && !rows.length) return <Skel rows={5} h={86} />;
    if (!rows.length) return <div className="hr-card"><Empty icon="users" title="Không có nhân sự phù hợp" text="Thử bỏ bớt bộ lọc hoặc thêm hồ sơ mới." action={<button className="hr-btn" onClick={onCreate}><Icon n="userplus" s={16} />Thêm nhân sự</button>} /></div>;

    return (
        <div className={loading ? 'busy' : ''}>
            {mode === 'grid' ? (
                <div className="hr-grid">
                    {rows.map((e) => (
                        <button key={e.id} className="hr-emp" style={{ ['--c' as string]: CAT_COLOR[e.category] }} onClick={() => onOpen(e.id)}>
                            <div className="hr-emp-top"><Avatar name={e.full_name} size={46} /><div><b>{e.full_name}</b><small>{e.code}{e.gender ? ` · ${e.gender}` : ''}{e.age ? ` · ${e.age} tuổi` : ''}</small></div></div>
                            <div className="hr-emp-pos"><Icon n="briefcase" s={14} />{e.position || '—'}</div>
                            <div className="hr-emp-meta"><span><Icon n="building" s={13} />{e.department || 'Chưa phân tổ'}</span>{e.subject_name && <span><Icon n="book" s={13} />{e.subject_name}</span>}</div>
                            <div className="hr-emp-meta"><span title={e.phone ?? ''}><Icon n="phone" s={13} />{e.phone || '—'}</span><span><Icon n="clock" s={13} />{e.service_years !== null ? `${e.service_years} năm` : '—'}</span></div>
                            <div className="hr-emp-foot"><div className="hr-comp" title={`Hồ sơ đầy đủ ${e.completeness}%`}><u style={{ width: `${e.completeness}%`, background: e.completeness >= 90 ? '#059669' : e.completeness >= 60 ? '#f59e0b' : '#e11d48' }} /></div><div className="hr-tags"><Tags e={e} opts={opts} /></div></div>
                        </button>
                    ))}
                </div>
            ) : (
                <div className="hr-card hr-tbl-wrap">
                    <table className="hr-tbl">
                        <thead><tr><th>Nhân sự</th><th>Chức vụ</th><th>Tổ / bộ phận</th><th>Hình thức</th><th>Vào làm</th><th>Liên hệ</th><th>Hồ sơ</th><th /></tr></thead>
                        <tbody>
                        {rows.map((e) => (
                            <tr key={e.id} onClick={() => onOpen(e.id)}>
                                <td><div className="hr-tcell"><Avatar name={e.full_name} size={32} /><div><b>{e.full_name}</b><small>{e.code}</small></div></div></td>
                                <td>{e.position || '—'}</td><td>{e.department || '—'}</td><td>{opts.employment_types[e.employment_type]}</td><td>{dmy(e.joined_at)}</td>
                                <td><small>{e.phone || '—'}<br />{e.email || ''}</small></td>
                                <td><div className="hr-comp"><u style={{ width: `${e.completeness}%`, background: e.completeness >= 90 ? '#059669' : e.completeness >= 60 ? '#f59e0b' : '#e11d48' }} /></div></td>
                                <td><div className="hr-tags"><Tags e={e} opts={opts} /></div></td>
                            </tr>
                        ))}
                        </tbody>
                    </table>
                </div>
            )}
            {meta && meta.last_page > 1 && (
                <div className="hr-pager">
                    <button className="hr-btn ghost sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><Icon n="chevL" s={15} />Trước</button>
                    <span>Trang {meta.current_page} / {meta.last_page} · {meta.total} nhân sự</span>
                    <button className="hr-btn ghost sm" disabled={page >= meta.last_page} onClick={() => onPage(page + 1)}>Sau<Icon n="chevR" s={15} /></button>
                </div>
            )}
        </div>
    );
}