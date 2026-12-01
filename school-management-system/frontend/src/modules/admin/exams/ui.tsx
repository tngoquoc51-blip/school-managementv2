
'use client';

import type { ReactNode } from 'react';
import { Icon } from '@/modules/admin/components/ui/Icons';

export const Badge = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={`ex-badge ${tone}`}>{children}</span>;

export const Kpi = ({ icon, label, value, hint, tone }: { icon: string; label: string; value: ReactNode; hint?: string; tone: string }) => (
    <div className={`ex-kpi ${tone}`}>
        <div className="ex-kpi-i"><Icon name={icon} size={20} /></div>
        <div><span>{label}</span><b>{value}</b>{hint && <small>{hint}</small>}</div>
    </div>
);

export const Empty = ({ icon = 'calendar', title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) => (
    <div className="ex-empty"><div><Icon name={icon} size={30} /></div><b>{title}</b>{text && <p>{text}</p>}{action}</div>
);

export const Bar = ({ value, tone = 'indigo' }: { value: number; tone?: string }) => (
    <div className="ex-bar"><i className={tone} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>
);

export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
    <label className="ex-f"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
);

export const Spinner = () => <div className="ex-spin"><i /></div>;