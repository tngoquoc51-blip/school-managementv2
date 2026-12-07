'use client';

import s from '../bgh.module.css';
import { bghApi } from '../api';
import { Columns } from '../components/bits';
import { ExportBtn, Loading, useLoad } from '../components/common';
import { useBgh } from '../ctx';
import { GRADE_COLORS, METHOD, money, num, pc, TERM } from '../format';
import { Bar, Card, Chip, Icon, Stat } from '../ui';

const WAIVER: Record<string, string> = { near_poor: 'Hộ cận nghèo', policy_family: 'Gia đình chính sách', poor_household: 'Hộ nghèo', sibling: 'Anh chị em' };

export default function FinanceTab() {
    const c = useBgh(); const a = useLoad(() => bghApi.finance(c.scope), [c.scope.year_id]); const d = a.data; const t = d?.totals;
    return (
        <Loading a={a} h={420}>
            {d && t && (
                <div className={s.stack}>
                    <div className={s.filters}><span className={s.muted}>Học phí tính theo cả năm học (không chia theo học kỳ). Chỉ tính phiếu thu đã xác nhận.</span><span className={s.grow} /><ExportBtn type="finance" label="Xuất danh sách còn nợ" /></div>
                    <div className={s.stats}>
                        <Stat icon="receipt" tone="info" label="Phải thu" value={money(t.due)} sub={`${num(t.invoices)} khoản thu`} />
                        <Stat icon="wallet" tone="ok" label="Đã thu" value={money(t.paid)} sub={pc(t.pct)} />
                        <Stat icon="coin" tone="warn" label="Còn phải thu" value={money(t.remain)} sub={`${num(t.debtors)} học sinh còn nợ`} />
                        <Stat icon="clock" tone="mute" label="Chờ xác nhận" value={money(t.pending)} sub="Phiếu thu đang chờ kế toán" />
                    </div>
                    <div className={s.grid2}>
                        <Card title="Tiến độ thu theo khối" flush>
                            <ul className={s.hitList} style={{ border: 0, borderRadius: 0 }}>{d.by_grade.map((g) => <li key={g.grade} className={s.rowLine}><span className={s.gradeTag} style={{ ['--gc' as string]: GRADE_COLORS[g.grade] }}>Khối {g.grade}</span><div className={s.hbar} style={{ flex: 1 }}><Bar value={g.pct} tone={g.pct >= 85 ? 'ok' : g.pct >= 70 ? 'warn' : 'danger'} /><b>{pc(g.pct)}</b></div><span className={s.muted}>Còn {money(g.remain)} · {g.debtors} HS</span></li>)}</ul>
                        </Card>
                        <Card title="Theo kỳ thu" flush>
                            <ul className={s.hitList} style={{ border: 0, borderRadius: 0 }}>{d.by_term.map((x) => <li key={x.term} className={s.rowLine}><b>{TERM[x.term] ?? x.term}</b><div className={s.hbar} style={{ flex: 1 }}><Bar value={x.due ? (x.paid * 100) / x.due : 0} tone="info" /></div><span>{money(x.paid)} / {money(x.due)}</span></li>)}</ul>
                        </Card>
                    </div>
                    <div className={s.grid2}>
                        <Card title="Thu theo tháng" sub="Tổng tiền phiếu thu đã xác nhận">{d.months.length ? <Columns data={d.months.map((m) => ({ label: m.month.slice(5) + '/' + m.month.slice(2, 4), value: m.amount }))} fmt={money} /> : <span className={s.muted}>Chưa có phiếu thu.</span>}</Card>
                        <Card title="Hình thức thanh toán" flush>
                            <ul className={s.hitList} style={{ border: 0, borderRadius: 0 }}>{d.methods.map((m) => <li key={m.method} className={s.rowLine}><b>{METHOD[m.method] ?? m.method}</b><span className={s.muted}>{num(m.n)} phiếu</span><b>{money(m.amount)}</b></li>)}</ul>
                            {d.waivers.length > 0 && <div style={{ padding: '10px 18px' }} className={s.muted}>Miễn giảm: {d.waivers.map((w) => `${WAIVER[w.kind] ?? w.kind} (${w.n})`).join(' · ')}</div>}
                        </Card>
                    </div>
                    <Card title="Thu học phí theo lớp" sub="Bấm vào lớp để xem; lớp thu dưới 85% có nút Đôn đốc gửi GVCN" flush>
                        <div className={s.tableWrap} style={{ border: 0 }}><table className={s.table}><thead><tr><th>Lớp</th><th>GVCN</th><th className={s.r}>HS nợ</th><th className={s.r}>Phải thu</th><th className={s.r}>Đã thu</th><th>% Thu</th><th /></tr></thead><tbody>
                        {[...d.by_class].sort((x, y) => x.collect_pct - y.collect_pct).map((x) => <tr key={x.id} className={s.click} onClick={() => c.openClass(x.id)}><td><b>{x.name}</b></td><td>{x.homeroom ?? '—'}</td><td className={s.r}>{x.debtors}/{x.size}</td><td className={s.r}>{money(x.due)}</td><td className={s.r}>{money(x.paid)}</td><td style={{ minWidth: 150 }}><div className={s.hbar}><Bar value={x.collect_pct} tone={x.collect_pct >= 85 ? 'ok' : x.collect_pct >= 70 ? 'warn' : 'danger'} /><b>{pc(x.collect_pct)}</b></div></td>
                            <td className={s.actions}>{c.me.can_admin && x.collect_pct < 85 && <button className={s.btnSm} onClick={(e) => { e.stopPropagation(); c.openNotify(x.id, { title: `Đôn đốc học phí lớp ${x.name}`, message: `Lớp ${x.name} mới thu ${pc(x.collect_pct)} học phí (${x.debtors} học sinh còn nợ). Đề nghị GVCN nhắc phụ huynh hoàn thành đúng hạn.` }); }}><Icon name="send" size={12} /> Đôn đốc</button>}</td></tr>)}</tbody></table></div>
                    </Card>
                    <Card title={`Học sinh còn nợ nhiều nhất (${num(d.debtors_total)})`} sub="Hiển thị 60 em đầu" flush>
                        <div className={s.tableWrap} style={{ border: 0, maxHeight: 460, overflowY: 'auto' }}><table className={s.table}><thead><tr><th>Học sinh</th><th>Lớp</th><th>GVCN</th><th className={s.r}>Phải thu</th><th className={s.r}>Còn nợ</th><th className={s.r}>Quá hạn</th><th /></tr></thead><tbody>
                        {d.debtors.map((x) => <tr key={x.id}><td><button className={s.nameCell} onClick={() => c.openStudent(x.id)}>{x.name}<small>{x.code}</small></button></td><td>{x.class_name}</td><td>{x.homeroom ?? '—'}</td><td className={s.r}>{num(x.due)}</td><td className={`${s.r} ${s.neg}`}><b>{num(x.debt)}</b></td><td className={s.r}>{x.overdue ? <Chip tone="danger">{x.overdue} khoản</Chip> : '—'}</td>
                            <td className={s.actions}>{c.me.can_admin && !x.watching && <button className={s.btnSm} onClick={() => c.openWatch(x.id, 'hoc_phi')}><Icon name="eye" size={12} /> Theo dõi</button>}</td></tr>)}</tbody></table></div>
                    </Card>
                </div>
            )}
        </Loading>
    );
}