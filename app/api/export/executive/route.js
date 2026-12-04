import { NextResponse } from 'next/server';
import getDb from '@/lib/db';
import { requireSuperadmin } from '@/lib/auth';
import { getExecutiveReportData } from '@/lib/exportData';
import { buildExecutiveWorkbook } from '@/lib/exportExcel';

export const runtime = 'nodejs';

export async function GET(request) {
    try {
        const { user, errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const { searchParams } = new URL(request.url);
        const format = (searchParams.get('format') || 'json').toLowerCase();
        const year = searchParams.get('year') || '';
        const month = searchParams.get('month') || '';

        const db = getDb();
        const data = getExecutiveReportData(db, { year, month, user });

        if (format === 'xlsx') {
            const buffer = await buildExecutiveWorkbook(data);
            const filename = `Laporan_Eksekutif_Gotten_${data.meta.filePeriodSlug}.xlsx`;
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
        console.error('GET /api/export/executive error:', error);
        return NextResponse.json({ error: error.message || 'Gagal memproses export laporan eksekutif.' }, { status: 500 });
    }
}
