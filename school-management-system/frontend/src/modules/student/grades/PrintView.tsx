'use client';
import React from 'react';
import { download, get, qs } from './api';
import { ErrorBox, SEM_LABEL, Skeleton, fmt, useLoad, useToast } from './ui';

export default function PrintView({ ctx }: { ctx: any }) {
    const toast = useToast();
    const sem = ctx.sem as number;
    const { data, loading, error, reload } = useLoad(() => get('/grades' + qs({ year_id: ctx.yearId, semester: sem })), [ctx.yearId, sem]);
    const d: any = data?.data; const t = d?.term; const st = ctx.meta?.student;
    const csv = async () => { try { await download('/export' + qs({ year_id: ctx.yearId, semester: sem }), 'bang-diem.csv'); toast('Đã xuất CSV', 'ok'); } catch (e: any) { toast(e.message, 'err'); } };
    return (
        <div className="sg-grid">
            <div className="sg-card sg-row sg-noprint" style={{ justifyContent: 'space-between' }}>
                <div className="sg-seg">{[1, 2, 0].map((s) => <button key={s} className={sem === s ? 'on' : ''} onClick={() => ctx.setSem(s)}>{SEM_LABEL[s]}</button>)}</div>
                <div className="sg-row"><button className="sg-btn" onClick={csv}>⬇ Xuất CSV (Excel)</button><button className="sg-btn primary" onClick={() => window.print()}>🖨 In / Lưu PDF</button></div>
            </div>
            {loading ? <Skeleton h={400} /> : error ? <ErrorBox msg={error} onRetry={reload} /> : d ? (
                <div className="sg-printarea"><div className="sg-paper">
                    <div style={{ textAlign: 'center' }}><div style={{ fontWeight: 700 }}>TRƯỜNG THPT NGÔ SỸ LIÊN</div><div style={{ fontSize: 20, fontWeight: 700, margin: '8px 0' }}>PHIẾU ĐIỂM — {SEM_LABEL[sem].toUpperCase()}</div><div>Năm học {d.year}</div></div>
                    <div style={{ marginTop: 14 }}>Học sinh: <b>{st?.name}</b> · Mã: <b>{st?.code}</b> · Lớp: <b>{d.class.name}</b> · GVCN: <b>{d.class.homeroom || '—'}</b></div>
                    <table><thead>{sem === 0 ? <tr><th>Môn học</th><th>HK1</th><th>HK2</th><th>Cả năm</th><th>Xếp loại</th></tr> : <tr><th>Môn học</th><th>TX1</th><th>TX2</th><th>TX3</th><th>TX4</th><th>GK</th><th>CK</th><th>TBM</th><th>Xếp loại</th></tr>}</thead>
                        <tbody>{d.rows.map((x: any) => sem === 0 ? (
                            <tr key={x.subject_id}><td>{x.name}</td><td>{x.kind === 'pass' ? x.hk1.assessment : fmt(x.hk1.tbm)}</td><td>{x.kind === 'pass' ? x.hk2.assessment : fmt(x.hk2.tbm)}</td><td>{x.kind === 'pass' ? x.view.assessment : fmt(x.view.tbm)}</td><td>{x.level || ''}</td></tr>
                        ) : (
                            <tr key={x.subject_id}><td>{x.name}</td>{[0, 1, 2, 3].map((i) => <td key={i}>{i < x.tx_count ? fmt(x['hk' + sem].tx[i]) : ''}</td>)}<td>{x.kind === 'pass' ? '' : fmt(x['hk' + sem].gk)}</td><td>{x.kind === 'pass' ? '' : fmt(x['hk' + sem].ck)}</td><td>{x.kind === 'pass' ? x['hk' + sem].assessment : fmt(x['hk' + sem].tbm)}</td><td>{x.level || ''}</td></tr>
                        ))}</tbody></table>
                    <div>Điểm trung bình các môn: <b>{fmt(t.avg)}</b> · Xếp loại học lực: <b>{t.level || '—'}</b> · Hạnh kiểm: <b>{t.conduct || '—'}</b>{t.rank ? <> · Xếp hạng: <b>{t.rank}/{t.ranked}</b></> : null}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 40 }}><div>Xác nhận của GVCN<br /><br /><br /></div><div>Ngày ...... tháng ...... năm ......<br />Học sinh / Phụ huynh ký</div></div>
                    <div style={{ fontSize: 12, marginTop: 10, color: '#555' }}>In từ hệ thống quản lý nhà trường ngày {new Date().toLocaleDateString('vi-VN')}. Số liệu mang tính tham khảo, giá trị pháp lý theo học bạ của nhà trường.</div>
                </div></div>
            ) : null}
        </div>
    );
}