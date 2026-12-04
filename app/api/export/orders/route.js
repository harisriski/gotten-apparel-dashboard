import { NextResponse } from 'next/server';
import getDb from '@/lib/db';
import { requireSuperadmin } from '@/lib/auth';
import { getOrdersExportData } from '@/lib/exportData';
import { buildOrdersWorkbook } from '@/lib/exportExcel';

export const runtime = 'nodejs';

export async function GET(request) {
    try {
        const { user, errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const { searchParams } = new URL(request.url);
        const format = (searchParams.get('format') || 'json').toLowerCase();
        const year = searchParams.get('year') || '';
        const month = searchParams.get('month') || '';
        const status = searchParams.get('status') || '';
        const payment = searchParams.get('payment') || '';
        const search = searchParams.get('search') || '';

        const db = getDb();
        const data = getOrdersExportData(db, { year, month, status, payment, search, user });

        if (format === 'xlsx') {
            const buffer = await buildOrdersWorkbook(data);
            const filename = `Daftar_Pesanan_Gotten_${data.meta.filePeriodSlug}.xlsx`;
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
        console.error('GET /api/export/orders error:', error);
        return NextResponse.json({ error: error.message || 'Gagal memproses export pesanan.' }, { status: 500 });
    }
}
