'use client';

import { useEffect, useState } from 'react';
import s from '../acc.module.css';
import { accApi, errorMessage } from '../api';
import { useAcc } from '../ctx';
import { fmtDT, pct, rateTone, vnd } from '../format';
import type { Report } from '../types';
import { Card, Donut, ErrorBox, Icon, Skeleton, Chip, useAsync, useToast } from '../ui';

export default function ReportsTab() {
    const acc = useAcc(); const toast = useToast(); const st = useAsync<Report>(); const [term, setTerm] = useState('');
    const load = () => st.run(() => accApi.report(acc.yearId, term));
    useEffect(() => { load(); }, [acc.yearId, acc.tick, term]); // eslint-disable-line react-hooks/exhaustive-deps
    const target = Number(acc.lk.settings.target_rate) || 95;
    if (st.error) return <ErrorBox message={st.error} onRetry={load} />;
    const d = st.data;
    if (!d) return <Skeleton h={420} />;
    const k = d.kpi;
    const exp = async () => { try { await accApi.exportReport(acc.yearId, term); toast('ok', 'Đã xuất báo cáo theo lớp (CSV)'); } catch (e) { toast('err', errorMessage(e)); } };
    return (
        <div className={s.stack}>
            <div className={`${s.seg} ${s.noPrint}`}>
                <select className={s.input} value={term} onChange={(e) => setTerm(e.target.value)}><option value="">Cả năm học</option>{Object.entries(acc.lk.terms).map(([key, v]) => <option key={key} value={key}>{v}</option>)}</select><span className={s.grow} />
                <button className={s.btn} onClick={exp}><Icon name="download" size={15} /> Xuất CSV</button><button className={`${s.btn} ${s.primary}`} onClick={() => window.print()}><Icon name="print" size={15} /> In báo cáo</button>
            </div>
            <section className={s.report}>
                <div className={s.reportHead}><div><span>{d.school.school_name ?? 'TRƯỜNG THPT'}</span><h2>BÁO CÁO TÌNH HÌNH THU HỌC PHÍ VÀ CÁC KHOẢN THU</h2><p>Năm học {d.year?.label}{term ? ' · ' + acc.lk.terms[term] : ' · Cả năm'} · Lập lúc {fmtDT(d.generated_at)}</p></div></div>
                <div className={s.stats3}>
                    <div className={s.statPlain}><em>Tổng phải thu</em><b>{vnd(k.expected)}</b></div><div className={s.statPlain}><em>Đã thu ({pct(k.rate)})</em><b className={s.pos}>{vnd(k.collected)}</b></div><div className={s.statPlain}><em>Còn phải thu</em><b className={s.neg}>{vnd(k.balance)}</b></div>
                    <div className={s.statPlain}><em>Học sinh còn nợ</em><b>{k.owing_students}/{k.students}</b></div><div className={s.statPlain}><em>Nợ quá hạn</em><b className={s.neg}>{vnd(k.overdue)}</b></div><div className={s.statPlain}><em>Miễn giảm</em><b>{vnd(k.discount)}</b></div>
                </div>
                <h4 className={s.h4}>1. Theo khối</h4>
                <table className={s.table}><thead><tr><th>Khối</th><th className={s.r}>Số HS</th><th className={s.r}>Phải thu</th><th className={s.r}>Đã thu</th><th className={s.r}>Còn nợ</th><th className={s.r}>Tỷ lệ</th></tr></thead>
                    <tbody>{d.by_grade.map((g) => <tr key={g.grade}><td><b>Khối {g.grade}</b></td><td className={s.r}>{g.students}</td><td className={s.r}>{vnd(g.expected)}</td><td className={s.r}>{vnd(g.collected)}</td><td className={s.r}>{vnd(g.balance)}</td><td className={s.r}><Chip tone={rateTone(g.rate, target)}>{pct(g.rate)}</Chip></td></tr>)}</tbody></table>
                <h4 className={s.h4}>2. Theo kỳ thu</h4>
                <table className={s.table}><thead><tr><th>Kỳ</th><th className={s.r}>Hóa đơn</th><th className={s.r}>Phải thu</th><th className={s.r}>Đã thu</th><th className={s.r}>Còn nợ</th><th className={s.r}>Tỷ lệ</th></tr></thead>
                    <tbody>{d.by_term.map((t) => <tr key={t.term}><td><b>{t.label}</b></td><td className={s.r}>{t.invoices}</td><td className={s.r}>{vnd(t.expected)}</td><td className={s.r}>{vnd(t.collected)}</td><td className={s.r}>{vnd(t.balance)}</td><td className={s.r}><Chip tone={rateTone(t.rate, target)}>{pct(t.rate)}</Chip></td></tr>)}</tbody></table>
                <div className={s.grid2}>
                    <div><h4 className={s.h4}>3. Theo nhóm khoản</h4><table className={s.table}><thead><tr><th>Nhóm</th><th className={s.r}>Phải thu</th><th className={s.r}>Đã thu</th><th className={s.r}>Tỷ lệ</th></tr></thead><tbody>{d.by_category.map((c) => <tr key={c.key}><td>{c.label}</td><td className={s.r}>{vnd(c.expected)}</td><td className={s.r}>{vnd(c.collected)}</td><td className={s.r}>{pct(c.rate)}</td></tr>)}</tbody></table></div>
                    <div className={s.noPrint}><h4 className={s.h4}>Hình thức thanh toán</h4><Donut rows={d.by_method.map((m) => ({ label: m.label, value: m.amount }))} center={String(d.by_method.reduce((a, m) => a + m.count, 0))} sub="phiếu thu" /></div>
                </div>
                <h4 className={s.h4}>4. Theo lớp</h4>
                <table className={s.table}><thead><tr><th>Lớp</th><th>GVCN</th><th className={s.r}>Số HS</th><th className={s.r}>Phải thu</th><th className={s.r}>Đã thu</th><th className={s.r}>Còn nợ</th><th className={s.r}>HS nợ</th><th className={s.r}>Tỷ lệ</th></tr></thead>
                    <tbody>{d.classes.map((c) => <tr key={c.id}><td><b>{c.name}</b></td><td>{c.homeroom ?? '—'}</td><td className={s.r}>{c.students}</td><td className={s.r}>{vnd(c.expected)}</td><td className={s.r}>{vnd(c.collected)}</td><td className={s.r}>{vnd(c.balance)}</td><td className={s.r}>{c.owing}</td><td className={s.r}><Chip tone={rateTone(c.rate, target)}>{pct(c.rate)}</Chip></td></tr>)}</tbody></table>
                <div className={s.signRow}><div><b>{d.school.receipt_accountant ?? 'Kế toán'}</b><small>(Ký, ghi rõ họ tên)</small></div><div><b>Hiệu trưởng</b><small>(Ký, đóng dấu)</small></div></div>
            </section>
        </div>
    );
}