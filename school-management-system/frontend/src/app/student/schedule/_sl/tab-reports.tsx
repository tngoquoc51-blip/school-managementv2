'use client';
// Tab "Báo sai lịch": học sinh báo sai thời khóa biểu cho Giáo vụ và theo dõi phản hồi.
import React from 'react';
import { Btn, Card, Empty, ErrorBox, Loading, Pill, REPORT_K, REPORT_S, ReportRow, ago, sl, useLoad, useSl } from './lib';

export function TabReports() {
    const { tick, openReport, meta } = useSl(); const L = useLoad<{ data: ReportRow[] }>(() => sl('reports'), [tick]); const d = L.data;
    return (
        <div className="sl-stack-y">
            <Card title="Báo sai thời khóa biểu" icon="flag" right={<Btn kind="primary" icon="plus" onClick={() => openReport(null)}>Gửi báo cáo</Btn>}>
                <p className="sl-note-t" style={{ margin: 0 }}>Nếu lịch học của lớp {meta.class?.name} có sai sót (sai môn, thiếu tiết, sai phòng, sai giáo viên…), hãy báo cho Giáo vụ. Phản hồi sẽ hiện tại đây và trong mục Thông báo.</p>
            </Card>
            {L.err && !d ? <ErrorBox msg={L.err} retry={() => L.reload()} /> : !d ? <Loading rows={3} /> : d.data.length === 0 ? <Card><Empty icon="flag" title="Bạn chưa gửi báo cáo nào" /></Card> : (
                <Card pad={false}><div className="sl-list">{d.data.map((r) => (
                    <div key={r.id} className="sl-row static"><span className="rk">{r.id}</span><div><b>{REPORT_K[r.kind] || r.kind}{r.wd ? ` · ${r.wd}` : ''}{r.period ? ` · Tiết ${r.period}` : ''}</b><small>{r.content}</small>{r.reply && <small className="reply">Giáo vụ trả lời: {r.reply}</small>}<small>{ago(r.created_at)}</small></div>
                        <Pill c={REPORT_S[r.status]?.c || 'mute'}>{REPORT_S[r.status]?.t || r.status}</Pill></div>))}</div></Card>)}
        </div>
    );
}