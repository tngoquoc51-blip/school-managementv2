'use client';

import { useState } from 'react';
import { api, bghApi } from '../_lib/api';
import { ApiError } from '../_lib/http';
import { Attachment } from '../_lib/types';
import { useFeedback } from './feedback';
import { Icon, sizeText, Spinner } from './ui';

/** Dòng tệp đính kèm: liên kết mở tab mới, tệp tải qua API có kiểm tra quyền (kho riêng tư, không có đường dẫn công khai). */
export default function FileLink({ a, scope = 'teacher' }: { a: Attachment; scope?: 'teacher' | 'bgh' }) {
    const { toast } = useFeedback();
    const [busy, setBusy] = useState(false);
    if (a.kind === 'link') {
        return <a href={a.href ?? '#'} target="_blank" rel="noreferrer noopener"><b>{a.title}</b><em>{a.url}</em></a>;
    }
    const go = async () => {
        setBusy(true);
        try { await (scope === 'bgh' ? bghApi : api).download(a.id, a.title); }
        catch (e) { toast({ tone: 'error', title: 'Chưa tải được tệp', text: e instanceof ApiError ? e.message : 'Vui lòng thử lại.' }); }
        finally { setBusy(false); }
    };
    return (
        <a href="#" role="button" onClick={(e) => { e.preventDefault(); if (!busy) void go(); }} title="Tải về">
            <b>{a.title}</b><em>{busy ? 'Đang tải…' : sizeText(a.size_kb)}</em>
        </a>
    );
}
export const FileGlyph = ({ a, busy }: { a: Attachment; busy?: boolean }) => (busy ? <Spinner s={16} /> : <Icon n={a.kind === 'link' ? 'link' : a.mime?.startsWith('image/') ? 'eye' : 'file'} s={18} />);