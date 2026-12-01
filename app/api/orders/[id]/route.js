import getDb from '@/lib/db';
import { NextResponse } from 'next/server';
import { getRequestUser, requireSuperadmin } from '@/lib/auth';

export async function GET(request, { params }) {
    try {
        const db = getDb();
        const { id } = await params;
        const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
        if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
        return NextResponse.json(order);
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function PUT(request, { params }) {
    try {
        const user = getRequestUser(request);
        if (!user) {
            return NextResponse.json({ error: 'Sesi tidak valid. Silakan login kembali.' }, { status: 401 });
        }

        const db = getDb();
        const { id } = await params;
        const body = await request.json();

        const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
        if (!existing) return NextResponse.json({ error: 'Order not found' }, { status: 404 });

        // Admin / Staff hanya diizinkan mengubah Status Pesanan saja
        if (user.role !== 'superadmin') {
            const validStatuses = ['baru', 'proses', 'selesai', 'dikirim'];
            if (!body.status || !validStatuses.includes(body.status)) {
                return NextResponse.json(
                    { error: 'Akses ditolak. Staff hanya diizinkan mengubah Status Pesanan.' },
                    { status: 403 }
                );
            }
            const nextTanggalSelesai =
                (body.status === 'selesai' || body.status === 'dikirim')
                    ? (existing.tanggal_selesai || new Date().toISOString().split('T')[0])
                    : null;

            db.prepare('UPDATE orders SET status = ?, tanggal_selesai = ? WHERE id = ?').run(
                body.status,
                nextTanggalSelesai,
                id
            );
            const updatedStatusOnly = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
            return NextResponse.json(updatedStatusOnly);
        }

        // Validate deadline not before order date
        const checkTanggal = body.tanggal ?? existing.tanggal;
        const checkShippingDate = body.shipping_date ?? existing.shipping_date;
        if (checkShippingDate && checkTanggal && checkShippingDate < checkTanggal) {
            return NextResponse.json(
                { error: 'Tanggal pengiriman (deadline) tidak boleh sebelum tanggal pesanan.' },
                { status: 400 }
            );
        }

        // Validate items: QTY (1 - 1.000.000) and Unit Price (0 - 999.000.000.000.000 / 15 digit)
        if (body.items !== undefined) {
            let itemsList = body.items;
            if (typeof itemsList === 'string') {
                try { itemsList = JSON.parse(itemsList); } catch { itemsList = []; }
            }
            if (Array.isArray(itemsList)) {
                for (const item of itemsList) {
                    const q = Number(item.qty);
                    if (isNaN(q) || q < 1 || q > 1000000) {
                        return NextResponse.json(
                            { error: `Qty produk "${item.description || 'Item'}" harus antara 1 sampai 1.000.000 pcs dan tidak boleh minus.` },
                            { status: 400 }
                        );
                    }
                    const p = Number(item.unit_price);
                    if (isNaN(p) || p < 0 || p > 999999999999999) {
                        return NextResponse.json(
                            { error: `Harga satuan produk "${item.description || 'Item'}" tidak boleh minus dan maksimal 15 digit (Rp 999 Triliun).` },
                            { status: 400 }
                        );
                    }
                }
            }
        }

        // Validate non-negative financial fields
        if (body.potongan !== undefined && (Number(body.potongan) < 0 || Number(body.potongan) > 999999999999999)) {
            return NextResponse.json({ error: 'Nilai potongan tidak boleh minus dan maksimal 15 digit.' }, { status: 400 });
        }
        if (body.shipping_cost !== undefined && (Number(body.shipping_cost) < 0 || Number(body.shipping_cost) > 999999999999999)) {
            return NextResponse.json({ error: 'Biaya pengiriman tidak boleh minus dan maksimal 15 digit.' }, { status: 400 });
        }
        if (body.dp !== undefined && (Number(body.dp) < 0 || Number(body.dp) > 999999999999999)) {
            return NextResponse.json({ error: 'Down Payment (DP) tidak boleh minus dan maksimal 15 digit.' }, { status: 400 });
        }

        const nextStatus = body.status ?? existing.status;
        let nextTanggalSelesai = existing.tanggal_selesai;
        if ((nextStatus === 'selesai' || nextStatus === 'dikirim') && !existing.tanggal_selesai) {
            nextTanggalSelesai = new Date().toISOString().split('T')[0];
        }

        const stmt = db.prepare(`
            UPDATE orders SET 
                customer=?, product=?, qty=?, price=?, status=?, deadline=?,
                tanggal=?, company=?, email=?, phone=?, address=?, items=?, subtotal=?, potongan=?, dp=?,
                shipping_cost=?, shipping_term=?, shipping_method=?, shipping_date=?, tanggal_selesai=?
            WHERE id=?
        `);

        stmt.run(
            body.customer ?? existing.customer,
            body.product ?? existing.product,
            body.qty ?? existing.qty,
            body.price ?? existing.price,
            body.status ?? existing.status,
            body.deadline ?? existing.deadline,
            body.tanggal ?? existing.tanggal,
            body.company ?? existing.company,
            body.email ?? existing.email,
            body.phone ?? existing.phone,
            body.address ?? existing.address,
            body.items ? JSON.stringify(body.items) : existing.items,
            body.subtotal ?? existing.subtotal,
            body.potongan ?? existing.potongan,
            body.dp ?? existing.dp,
            body.shipping_cost ?? existing.shipping_cost,
            body.shipping_term ?? existing.shipping_term,
            body.shipping_method ?? existing.shipping_method,
            body.shipping_date ?? existing.shipping_date,
            nextTanggalSelesai,
            id
        );

        const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);

        // Sync DP / Full-payment transaction
        const newDp = parseInt(body.dp ?? existing.dp) || 0;
        const orderPrice = parseInt(updated.price) || 0;
        const existingPelunasan = parseInt(updated.pelunasan) || 0;
        const isFullPaidViaDp = existingPelunasan === 0 && orderPrice > 0 && newDp >= orderPrice;
        const targetTxType = isFullPaidViaDp ? 'pelunasan' : 'dp';
        const targetDesc = isFullPaidViaDp
            ? `Pelunasan Pesanan ${id} - ${updated.customer}`
            : `DP Pesanan ${id} - ${updated.customer}`;

        let existingDpTx = db.prepare("SELECT * FROM transactions WHERE order_id = ? AND type = 'dp' AND deleted_at IS NULL").get(id);
        if (!existingDpTx && existingPelunasan === 0) {
            // Check if a previous full-DP transaction was saved as 'pelunasan'
            existingDpTx = db.prepare("SELECT * FROM transactions WHERE order_id = ? AND type = 'pelunasan' AND deleted_at IS NULL").get(id);
        }

        if (newDp > 0) {
            if (existingDpTx) {
                db.prepare("UPDATE transactions SET amount_in = ?, description = ?, date = ?, type = ? WHERE id = ?").run(
                    newDp,
                    targetDesc,
                    updated.tanggal || existingDpTx.date,
                    targetTxType,
                    existingDpTx.id
                );
            } else {
                db.prepare(`
                    INSERT INTO transactions (date, description, category_group, category, amount_in, amount_out, order_id, type)
                    VALUES (?, ?, 'Pendapatan', 'Penjualan', ?, 0, ?, ?)
                `).run(
                    updated.tanggal || new Date().toISOString().split('T')[0],
                    targetDesc,
                    newDp,
                    id,
                    targetTxType
                );
            }
        } else if (existingDpTx) {
            db.prepare("DELETE FROM transactions WHERE id = ?").run(existingDpTx.id);
        }

        return NextResponse.json(updated);
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(request, { params }) {
    try {
        const { errorResponse } = requireSuperadmin(request);
        if (errorResponse) return errorResponse;

        const db = getDb();
        const { id } = await params;
        const existing = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
        if (!existing) return NextResponse.json({ error: 'Order not found' }, { status: 404 });

        const customerName = existing.customer ? existing.customer.trim() : '';

        // Soft delete: tandai deleted_at dengan timestamp ISO standar (UTC) pada transaksi, work order, dan pesanan
        const nowIso = new Date().toISOString();
        db.prepare("UPDATE transactions SET deleted_at = ? WHERE order_id = ?").run(nowIso, id);
        db.prepare("UPDATE work_orders SET deleted_at = ? WHERE order_id = ?").run(nowIso, id);
        db.prepare("UPDATE orders SET deleted_at = ? WHERE id = ?").run(nowIso, id);

        // Auto-cleanup customer: jika pelanggan tidak memiliki pesanan aktif lain, hapus dari tabel customers
        if (customerName) {
            const remaining = db.prepare(`
                SELECT COUNT(*) as count 
                FROM orders 
                WHERE LOWER(TRIM(customer)) = LOWER(TRIM(?))
                  AND deleted_at IS NULL
            `).get(customerName);

            if (!remaining || remaining.count === 0) {
                db.prepare(`
                    DELETE FROM customers 
                    WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
                `).run(customerName);
            }
        }
        return NextResponse.json({ message: 'Order moved to trash', id });
    } catch (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
