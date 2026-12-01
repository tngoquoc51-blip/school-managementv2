'use client';

import ParentLayout from '@/layouts/ParentLayout';
import ParentPortalPage from '@/modules/parent/portal/ParentPortalPage';

export default function ParentDashboardPage() {
    return (
        <ParentLayout>
            <ParentPortalPage />
        </ParentLayout>
    );
}