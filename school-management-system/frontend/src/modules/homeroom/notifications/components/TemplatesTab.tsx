'use client';

import { useState } from 'react';
import s from '../notices.module.css';
import { errText, nApi } from '../api';
import { CATS, PRIOS } from '../format';
import { useNotify } from '../../students/notify';
import { Badge, Empty, Icon, Spinner } from '../../students/ui';
import type { Template } from '../types';
import { TemplateDialog } from './dialogs';

interface Props {
    templates: Template[] | null;
    error: string;
    onReload: () => void;
    onUse: (t: Template) => void;
}

export default function TemplatesTab({ templates, error, onReload, onUse }: Props) {
    const nt = useNotify();
    const [edit, setEdit] = useState<Template | null | 'new'>(null);
    const [scope, setScope] = useState<'all' | 'mine' | 'system'>('all');

    if (error && !templates) {
        return (
            <div className={s.errBox}>
                <Icon name="alert" size={26} />
                <b>Không tải được mẫu thông báo</b>
                <p>{error}</p>
                <button type="button" className={s.btnPrimary} onClick={onReload}>Thử lại</button>
            </div>
        );
    }
    if (!templates) return <Spinner label="Đang tải mẫu…" />;

    const list = templates.filter((t) => (scope === 'mine' ? t.mine : scope === 'system' ? t.system : true));

    const remove = async (t: Template) => {
        const ok = await nt.confirm({ title: 'Xóa mẫu này?', text: `Mẫu “${t.name}” sẽ bị xóa. Các thông báo đã gửi từ mẫu không bị ảnh hưởng.`, confirmLabel: 'Xóa mẫu', danger: true });
        if (!ok) return;
        try {
            const r = await nApi.deleteTemplate(t.id);
            nt.success(r.message);
            onReload();
        } catch (e) { nt.error(errText(e)); }
    };

    return (
        <div className={s.panel}>
            <section className={s.toolbar}>
                <div className={s.toolRow}>
                    <div className={s.chipRow} style={{ flex: 1 }}>
                        {([['all', 'Tất cả'], ['system', 'Mẫu của nhà trường'], ['mine', 'Mẫu của tôi']] as const).map(([k, l]) => (
                            <button key={k} type="button" className={`${s.chip} ${scope === k ? s.chipOn : ''}`} onClick={() => setScope(k)}>{l}</button>
                        ))}
                    </div>
                    <button type="button" className={s.btnPrimary} onClick={() => setEdit('new')}><Icon name="plus" size={16} />Tạo mẫu mới</button>
                </div>
            </section>

            {list.length === 0 ? (
                <div className={s.listBox}>
                    <Empty icon="layers" title="Chưa có mẫu riêng" text="Tạo mẫu cho những thông báo bạn hay gửi (nhắc đóng quỹ, lịch kiểm tra…) để lần sau chỉ cần bấm dùng." action={<button type="button" className={s.btnPrimary} onClick={() => setEdit('new')}>Tạo mẫu mới</button>} />
                </div>
            ) : (
                <div className={s.tplGrid}>
                    {list.map((t) => (
                        <article key={t.id} className={s.tpl}>
                            <header>
                                <span className={s.rowIcon}><Icon name={CATS[t.category].icon} size={18} /></span>
                                <div>
                                    <b>{t.name}</b>
                                    <small>{t.system ? 'Mẫu của nhà trường' : 'Mẫu của tôi'}</small>
                                </div>
                            </header>
                            <h5>{t.title}</h5>
                            <p>{t.body}</p>
                            <div className={s.badges}>
                                <Badge tone={CATS[t.category].tone}>{CATS[t.category].label}</Badge>
                                {t.priority !== 'normal' && <Badge tone={PRIOS[t.priority].tone}>{PRIOS[t.priority].label}</Badge>}
                                {t.require_ack && <Badge tone="violet" icon="check">Cần xác nhận</Badge>}
                            </div>
                            <footer>
                                <button type="button" className={s.btnPrimary} onClick={() => onUse(t)}><Icon name="send" size={15} />Dùng mẫu</button>
                                {t.mine && <button type="button" className={s.iconBtnSm} title="Sửa mẫu" aria-label="Sửa mẫu" onClick={() => setEdit(t)}><Icon name="edit" size={15} /></button>}
                                {t.mine && <button type="button" className={s.iconBtnSm} title="Xóa mẫu" aria-label="Xóa mẫu" onClick={() => remove(t)}><Icon name="trash" size={15} /></button>}
                            </footer>
                        </article>
                    ))}
                </div>
            )}

            {edit && <TemplateDialog template={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={onReload} />}
        </div>
    );
}