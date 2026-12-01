'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { Template } from '../_lib/types';
import { useFeedback } from './feedback';
import { Btn, Empty, Icon, Skeleton } from './ui';

const SCOPE = { system: 'Mẫu của hệ thống', school: 'Mẫu của nhà trường', mine: 'Mẫu của tôi' } as const;

export default function Templates({ refreshKey, onUse }: { refreshKey: number; onUse: (templateId: number) => void }) {
    const { toast, confirm } = useFeedback();
    const [rows, setRows] = useState<Template[] | null>(null);
    const [err, setErr] = useState('');
    const load = useCallback(() => { setErr(''); api.templates().then(setRows).catch((e) => { setRows([]); setErr(e instanceof ApiError ? e.message : 'Không tải được mẫu.'); }); }, []);
    useEffect(() => { load(); }, [load, refreshKey]);

    const del = async (t: Template) => {
        const c = await confirm({ title: 'Xóa mẫu giáo án?', text: `Mẫu “${t.name}” sẽ bị xóa. Các giáo án đã soạn từ mẫu này không bị ảnh hưởng.`, confirmLabel: 'Xóa mẫu', tone: 'danger' });
        if (!c.ok) return;
        try { await api.deleteTemplate(t.id); toast({ tone: 'success', title: 'Đã xóa mẫu giáo án' }); load(); }
        catch (e) { toast({ tone: 'error', title: 'Chưa xóa được', text: e instanceof ApiError ? e.message : '' }); }
    };

    if (rows === null) return <Skeleton rows={3} h={140} />;
    if (err) return <Empty icon="alert" title="Không tải được mẫu giáo án" text={err} action={<Btn icon="refresh" onClick={load}>Thử lại</Btn>} />;
    return (
        <div className="gn-tpls">
            {(['mine', 'school', 'system'] as const).map((sc) => {
                const list = rows.filter((t) => t.scope === sc);
                if (!list.length && sc !== 'mine') return null;
                return (
                    <section key={sc}>
                        <h3 className="gn-sub-h">{SCOPE[sc]}</h3>
                        {list.length === 0 ? <p className="gn-mu">Chưa có mẫu nào. Mở một giáo án, vào tab Trạng thái và chọn “Lưu thành mẫu”.</p> : (
                            <div className="gn-cards">
                                {list.map((t) => (
                                    <article key={t.id} className="gn-card tpl">
                                        <div className="gn-card-top"><span className="gn-chip"><Icon n="template" s={13} />{t.activity_count} hoạt động</span><span className="gn-mu">{t.minutes} phút</span></div>
                                        <h4>{t.name}</h4>
                                        <p className="gn-card-sub">{t.description || (t.subject ? `Môn ${t.subject}` : 'Dùng cho mọi môn')}</p>
                                        <ol className="gn-outline">{t.outline.map((o, i) => <li key={i}><span>{o.title}</span><em>{o.minutes}′</em></li>)}</ol>
                                        <div className="gn-card-foot"><span className="gn-mu">Đã dùng {t.uses} lần</span>
                                            <span className="gn-card-tools">{t.scope === 'mine' && <button className="gn-ic-btn del" onClick={() => del(t)} title="Xóa mẫu"><Icon n="trash" s={16} /></button>}
                                                <Btn kind="primary" size="sm" icon="plus" onClick={() => onUse(t.id)}>Dùng mẫu</Btn></span></div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>
                );
            })}
        </div>
    );
}