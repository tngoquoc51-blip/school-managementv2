'use client';
// Tab "Báo cáo": so sánh các lớp, hạnh kiểm, top học sinh, xuất CSV, thiết lập ngưỡng cảnh báo.
import React, { useEffect, useState } from 'react';
import { Btn, Card, Empty, ErrorBox, Field, HBars, Loading, Pill, StackBar, avgTone, cl, downloadCsv, f1, qs, useCl, useLoad, type ClassRow } from './lib';

type Rep = { year_id: number; classes: ClassRow[]; top_students: { id: number; code: string; name: string; class_name: string; avg: number }[] };

export function TabReport() {
    const { yearId, tick, meta, openClass, editable, toast, bump } = useCl();
    const L = useLoad<Rep>(() => cl(`report${qs({ year_id: yearId })}`), [yearId, tick]); const d = L.data;
    const [set, setSet] = useState({ default_capacity: 45, min_size: 30, att_warn: 95, avg_warn: 6.5 }); const [busy, setBusy] = useState(false);
    useEffect(() => { setSet({ ...meta.settings }); }, [meta.settings]);
    const [grade, setGrade] = useState('');
    if (L.err && !d) return <ErrorBox msg={L.err} retry={() => L.reload()} />; if (!d) return <Loading rows={6} />;
    const rows = d.classes.filter((c) => !grade || String(c.grade) === grade);
    const exp = () => { downloadCsv(`bao-cao-lop-${yearId}.csv`, ['Lớp', 'Khối', 'GVCN', 'Sĩ số', 'Nam', 'Nữ', 'ĐTB', 'Giỏi', 'Khá', 'TB', 'Yếu', 'Khá-giỏi %', 'Chuyên cần %', 'HK Tốt', 'HK Khá', 'HK Đạt', 'HK Chưa đạt'],
        rows.map((c) => [c.name, c.grade, c.teacher_name, c.n, c.male, c.female, c.avg, c.gioi, c.kha, c.tb, c.yeu, c.good_rate, c.att_rate, c.conduct_tot ?? 0, c.conduct_kha ?? 0, c.conduct_tb ?? 0, c.conduct_yeu ?? 0])); toast('Đã xuất báo cáo.'); };
    const save = async () => { setBusy(true); try { await cl('settings', { method: 'PUT', body: { settings: set } }); toast('Đã lưu ngưỡng cảnh báo.'); bump(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
    const withAvg = rows.filter((c) => c.avg !== null).sort((a, b) => (b.avg || 0) - (a.avg || 0));
    return (
        <div className="cl-stack-y">
            <div className="cl-grid g12">
                <div className="span7"><Card title="Điểm trung bình theo lớp" icon="chart"><HBars rows={withAvg.map((c) => ({ t: c.name, v: Math.round((c.avg || 0) * 100) / 100, c: avgTone(c.avg) === 'bad' ? '#e11d48' : avgTone(c.avg) === 'warn' ? '#f59e0b' : '#1e88d9', sub: '', onClick: () => openClass(c.id) }))} /></Card></div>
                <div className="span5"><Card title="Top 10 học sinh (ĐTB)" icon="trophy" pad={false}>{d.top_students.length ? <div className="cl-list">{d.top_students.map((s, i) => (<div key={s.id} className="cl-row static"><span className="rk">{i + 1}</span><div><b>{s.name}</b><small>Lớp {s.class_name} · {s.code}</small></div><span className="v ok">{f1(s.avg)}</span></div>))}</div> : <Empty title="Chưa có dữ liệu" />}</Card></div>
            </div>
            <Card title="Bảng so sánh các lớp" icon="list" pad={false} right={<><select value={grade} onChange={(e) => setGrade(e.target.value)} aria-label="Khối"><option value="">Mọi khối</option><option value="10">Khối 10</option><option value="11">Khối 11</option><option value="12">Khối 12</option></select><Btn icon="csv" onClick={exp}>Xuất CSV</Btn></>}>
                <div className="cl-tbl-wrap"><table className="cl-tbl"><thead><tr><th>Lớp</th><th>GVCN</th><th className="r">Sĩ số</th><th className="r">ĐTB</th><th>Học lực</th><th className="r">Chuyên cần</th><th>Hạnh kiểm</th></tr></thead>
                    <tbody>{rows.map((c) => (<tr key={c.id} className="clk" onClick={() => openClass(c.id)}><td><b>{c.name}</b></td><td>{c.teacher_name || <Pill c="bad">Chưa có</Pill>}</td><td className="r">{c.n}</td><td className="r">{f1(c.avg)}</td>
                        <td style={{ minWidth: 150 }}><StackBar parts={[{ v: c.gioi, c: '#16a34a', t: 'Giỏi' }, { v: c.kha, c: '#1e88d9', t: 'Khá' }, { v: c.tb, c: '#f59e0b', t: 'TB' }, { v: c.yeu, c: '#e11d48', t: 'Yếu' }]} /></td>
                        <td className="r">{c.att_rate === null ? '—' : `${c.att_rate}%`}</td>
                        <td style={{ minWidth: 150 }}><StackBar parts={[{ v: c.conduct_tot ?? 0, c: '#16a34a', t: 'Tốt' }, { v: c.conduct_kha ?? 0, c: '#1e88d9', t: 'Khá' }, { v: c.conduct_tb ?? 0, c: '#f59e0b', t: 'Đạt' }, { v: c.conduct_yeu ?? 0, c: '#e11d48', t: 'Chưa đạt' }]} /></td></tr>))}</tbody></table></div>
            </Card>
            {editable && (
                <Card title="Thiết lập ngưỡng cảnh báo" icon="gear">
                    <div className="cl-form">
                        <Field label="Sĩ số tối đa mặc định" span={3}><input type="number" min={20} max={60} value={set.default_capacity} onChange={(e) => setSet({ ...set, default_capacity: +e.target.value })} /></Field>
                        <Field label="Sĩ số tối thiểu (cảnh báo thiếu)" span={3}><input type="number" min={0} max={60} value={set.min_size} onChange={(e) => setSet({ ...set, min_size: +e.target.value })} /></Field>
                        <Field label="Chuyên cần cảnh báo dưới (%)" span={3}><input type="number" min={50} max={100} value={set.att_warn} onChange={(e) => setSet({ ...set, att_warn: +e.target.value })} /></Field>
                        <Field label="ĐTB cảnh báo dưới" span={3}><input type="number" step="0.1" min={0} max={10} value={set.avg_warn} onChange={(e) => setSet({ ...set, avg_warn: +e.target.value })} /></Field>
                    </div>
                    <div style={{ marginTop: 12 }}><Btn kind="primary" icon="check" onClick={save} disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thiết lập'}</Btn></div>
                </Card>)}
        </div>
    );
}