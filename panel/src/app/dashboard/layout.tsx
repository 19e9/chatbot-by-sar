'use client';

import { DashboardLayout } from '@/components';

export default function DashboardLayoutPage({
    children,
}: {
    children: React.ReactNode;
}) {
    return <DashboardLayout>{children}</DashboardLayout>;
}
