import { NextResponse } from 'next/server';
import getDb from '@/lib/db';
import { requireSuperadmin } from '@/lib/auth';
import { getWorkOrdersExportData } from '@/lib/exportData';
import { buildWorkOrdersWorkbook } from '@/lib/exportExcel';

export const runtime = 'nodejs';

export async function GET(request) {
    try {
        const { user, errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const { searchParams } = new URL(request.url);
        const format = (searchParams.get('format') || 'json').toLowerCase();
        const year = searchParams.get('year') || '';
        const month = searchParams.get('month') || '';
        const day = searchParams.get('day') || '';
        const search = searchParams.get('search') || '';

        const db = getDb();
        const data = getWorkOrdersExportData(db, { year, month, day, search, user });

        if (format === 'xlsx') {
            const buffer = await buildWorkOrdersWorkbook(data);
            const filename = `Rekap_Work_Order_Gotten_${data.meta.filePeriodSlug}.xlsx`;
            return new NextResponse(buffer, {
                status: 200,
                headers: {
                    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    'Content-Disposition': `attachment; filename="${filename}"`,
                    'Cache-Control': 'no-store',
                },
            });
        }

        return NextResponse.json(data, {
            headers: { 'Cache-Control': 'no-store' },
        });
    } catch (error) {
        console.error('GET /api/export/work-orders error:', error);
        return NextResponse.json({ error: error.message || 'Gagal memproses export work order.' }, { status: 500 });
    }
}
