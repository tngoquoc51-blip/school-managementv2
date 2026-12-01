'use client';
// Đặt tại: frontend/src/app/accountant/invoices/page.tsx
import { useEffect, useState } from 'react';
import '@/modules/accountant/studentFinance/studentFinance.css';
import '@/modules/accountant/invoices/invoices.css';
import { ToastHost, toast } from '@/modules/accountant/studentFinance/Toast';
import { TopBar } from '@/modules/accountant/studentFinance/ui';
import { errMsg } from '@/modules/accountant/studentFinance/service';
import InvoiceListTab from '@/modules/accountant/invoices/InvoiceList';
import { DisputesTab, PeriodsTab, ReceiptsTab } from '@/modules/accountant/invoices/Tabs';
import { invoiceApi } from '@/modules/accountant/invoices/service';
import { InvMeta } from '@/modules/accountant/invoices/types';

type Tab = 'invoices' | 'periods' | 'receipts' | 'disputes';

export default function InvoicesHubPage() {
    const [tab, setTab] = useState<Tab>('invoices');
    const [meta, setMeta] = useState<InvMeta | null>(null);
    const [year, setYear] = useState<number | undefined>();
    const [periodId, setPeriodId] = useState('');
    const [disputes, setDisputes] = useState(0);

    const refreshBadges = () =>
        invoiceApi
            .disputes({ status: 'open' })
            .then((r) => setDisputes(r?.data?.counts?.open ?? 0))
            .catch(() => {});

    useEffect(() => {
        invoiceApi
            .meta()
            .then((r) => {
                // Xử lý an toàn cả khi API trả về { data: ... } hoặc trả thẳng object
                const data = r?.data ?? r;
                if (!data || typeof data !== 'object') {
                    toast.error('Không tải được danh mục', 'Dữ liệu trả về không hợp lệ');
                    return;
                }
                setMeta(data);
                setYear(data.current_year ?? data.year ?? undefined);
            })
            .catch((e) => toast.error('Không tải được danh mục', errMsg(e)));

        refreshBadges();
    }, []);

    // Đổi năm học thì tải lại danh sách đợt thu / lớp
    useEffect(() => {
        if (year && meta && year !== meta.current_year) {
            invoiceApi
                .meta(year)
                .then((r) => {
                    const data = r?.data ?? r;
                    if (!data) return;
                    setMeta((m) =>
                        m
                            ? { ...m, periods: data.periods, classes: data.classes }
                            : data,
                    );
                })
                .catch(() => {});
        }
    }, [year]); // eslint-disable-line

    const tabs: [Tab, string, number?][] = [
        ['invoices', 'Hóa đơn'],
        ['periods', 'Đợt thu'],
        ['receipts', 'Biên lai điện tử'],
        ['disputes', 'Khiếu nại', disputes],
    ];

    return (
        <div className="sf-root">
            <ToastHost />
            <TopBar
                title="Hóa đơn / Biên lai điện tử"
                sub="Phát hành · theo dõi thanh toán · in & gửi phụ huynh · tra cứu hợp lệ"
            />
            <div className="sf-wrap">
                <div className="sf-card" style={{ marginBottom: 16 }}>
                    <div className="sf-tabs">
                        {tabs.map(([k, l, n]) => (
                            <button
                                key={k}
                                className={`sf-tab ${tab === k ? 'on' : ''}`}
                                onClick={() => setTab(k)}
                            >
                                {l}
                                {n ? <sup>{n}</sup> : null}
                            </button>
                        ))}
                    </div>
                </div>

                {tab === 'invoices' && (
                    <InvoiceListTab
                        meta={meta}
                        year={year}
                        setYear={setYear}
                        periodId={periodId}
                        setPeriodId={setPeriodId}
                    />
                )}
                {tab === 'periods' && (
                    <PeriodsTab
                        year={year}
                        onOpen={(id) => {
                            setPeriodId(String(id));
                            setTab('invoices');
                        }}
                    />
                )}
                {tab === 'receipts' && <ReceiptsTab />}
                {tab === 'disputes' && <DisputesTab onChanged={refreshBadges} />}
            </div>
        </div>
    );
}