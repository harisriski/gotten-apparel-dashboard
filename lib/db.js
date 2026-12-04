import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { DEFAULT_KAIN_ITEMS, DEFAULT_TOKO_ITEMS } from './inventoryDefaults.js';

class DatabaseWrapper {
    constructor(dbPath) {
        this._db = new DatabaseSync(dbPath);
    }
    exec(sql) {
        return this._db.exec(sql);
    }
    prepare(sql) {
        return this._db.prepare(sql);
    }
    pragma(sql) {
        return this._db.exec(`PRAGMA ${sql};`);
    }
    transaction(fn) {
        return (...args) => {
            this._db.exec('BEGIN');
            try {
                const result = fn(...args);
                this._db.exec('COMMIT');
                return result;
            } catch (err) {
                this._db.exec('ROLLBACK');
                throw err;
            }
        };
    }
}

const DB_PATH = process.env.GOTTEN_DB_PATH
    ? process.env.GOTTEN_DB_PATH
    : process.env.VERCEL === '1'
    ? path.join('/tmp', 'gotten.db')
    : path.join(process.cwd(), 'data', 'gotten.db');

let db;

function getDb() {
    if (!db) {
        const dir = path.dirname(DB_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

        db = new DatabaseWrapper(DB_PATH);
        db.pragma('journal_mode = WAL');
        initializeDb(db);
    }
    return db;
}

function initializeDb(database) {
    database.exec(`
        CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY,
            customer TEXT NOT NULL,
            product TEXT NOT NULL,
            qty INTEGER NOT NULL,
            price INTEGER NOT NULL,
            status TEXT NOT NULL DEFAULT 'baru',
            deadline TEXT NOT NULL,
            created_at TEXT DEFAULT (datetime('now')),
            tanggal TEXT,
            company TEXT,
            email TEXT,
            phone TEXT,
            address TEXT,
            items TEXT,
            subtotal INTEGER DEFAULT 0,
            potongan INTEGER DEFAULT 0,
            dp INTEGER DEFAULT 0,
            shipping_cost INTEGER DEFAULT 0,
            shipping_term TEXT,
            shipping_method TEXT,
            shipping_date TEXT,
            pelunasan INTEGER DEFAULT 0,
            piutang_diikhlaskan INTEGER DEFAULT 0,
            tanggal_selesai TEXT DEFAULT NULL,
            settlement_logs TEXT DEFAULT '[]',
            deleted_at TEXT DEFAULT NULL
        );

        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            company TEXT,
            phone TEXT,
            email TEXT,
            address TEXT,
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS inventory (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL,
            name TEXT NOT NULL,
            qty TEXT NOT NULL,
            unit TEXT,
            status TEXT DEFAULT 'ok',
            min_stock TEXT
        );

        CREATE TABLE IF NOT EXISTS finished_stock (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product TEXT NOT NULL,
            color TEXT NOT NULL,
            s INTEGER DEFAULT 0,
            m INTEGER DEFAULT 0,
            l INTEGER DEFAULT 0,
            xl INTEGER DEFAULT 0,
            xxl INTEGER DEFAULT 0,
            status TEXT DEFAULT 'ok'
        );

        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            description TEXT NOT NULL,
            customer TEXT DEFAULT '',
            category_group TEXT DEFAULT '',
            category TEXT NOT NULL,
            category_sub TEXT DEFAULT '',
            tx_type TEXT DEFAULT 'debit',
            amount_in INTEGER DEFAULT 0,
            amount_out INTEGER DEFAULT 0,
            order_id TEXT,
            type TEXT DEFAULT 'manual',
            hpp_details TEXT DEFAULT NULL,
            deleted_at TEXT DEFAULT NULL,
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS production (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id TEXT NOT NULL,
            title TEXT NOT NULL,
            stage TEXT NOT NULL,
            qty TEXT NOT NULL,
            deadline TEXT
        );

        CREATE TABLE IF NOT EXISTS work_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            wo_number TEXT UNIQUE NOT NULL,
            order_id TEXT NOT NULL,
            customer TEXT NOT NULL,
            team_name TEXT DEFAULT '',
            status TEXT DEFAULT 'pending',
            designs TEXT DEFAULT '[]',
            data_transaksi TEXT DEFAULT '{}',
            spesifikasi_atasan TEXT DEFAULT '{}',
            spesifikasi_celana TEXT DEFAULT '{}',
            timeline_kerja TEXT DEFAULT '[]',
            data_ukuran TEXT DEFAULT '{}',
            finishing_kemungkinan TEXT DEFAULT '{}',
            notes_produksi TEXT DEFAULT '[]',
            bahan_dibeli TEXT DEFAULT '[]',
            notes TEXT DEFAULT '',
            deleted_at TEXT DEFAULT NULL,
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            display_name TEXT NOT NULL,
            role TEXT DEFAULT 'admin',
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            token TEXT UNIQUE NOT NULL,
            user_id INTEGER NOT NULL,
            expires_at TEXT NOT NULL,
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS expense_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            starting_bank INTEGER DEFAULT 0,
            starting_cash INTEGER DEFAULT 0,
            starting_date TEXT DEFAULT '',
            updated_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            category TEXT NOT NULL,
            description TEXT DEFAULT '',
            amount INTEGER NOT NULL,
            source TEXT NOT NULL DEFAULT 'cash',
            setor_status TEXT DEFAULT 'sudah',
            roi_details TEXT DEFAULT NULL,
            source_transaction_id INTEGER DEFAULT NULL,
            source_order_id TEXT DEFAULT NULL,
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS expense_transfers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            type TEXT NOT NULL,
            bank_delta INTEGER DEFAULT 0,
            cash_delta INTEGER DEFAULT 0,
            note TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS roi_garment_types (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS roi_machines (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            investor_name TEXT NOT NULL,
            machine_name TEXT NOT NULL,
            is_active INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS roi_rates (
            machine_id INTEGER NOT NULL,
            garment_type_id INTEGER NOT NULL,
            rate INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (machine_id, garment_type_id),
            FOREIGN KEY (machine_id) REFERENCES roi_machines(id) ON DELETE CASCADE,
            FOREIGN KEY (garment_type_id) REFERENCES roi_garment_types(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS inventory_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            storage_type TEXT NOT NULL,
            name TEXT NOT NULL,
            qty REAL NOT NULL DEFAULT 0,
            unit TEXT NOT NULL DEFAULT 'Kg',
            note TEXT DEFAULT '',
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS bazaar_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            start_date TEXT DEFAULT '',
            end_date TEXT DEFAULT '',
            location TEXT DEFAULT '',
            notes TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'active',
            settled_cash INTEGER DEFAULT 0,
            settled_bank INTEGER DEFAULT 0,
            settled_date TEXT DEFAULT '',
            settlement_note TEXT DEFAULT '',
            transfer_id INTEGER DEFAULT NULL,
            created_by TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS bazaar_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            initial_qty INTEGER NOT NULL DEFAULT 0,
            price INTEGER NOT NULL DEFAULT 0,
            notes TEXT DEFAULT '',
            created_by TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (event_id) REFERENCES bazaar_events(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS bazaar_sales (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            item_id INTEGER NOT NULL,
            date TEXT NOT NULL,
            qty INTEGER NOT NULL DEFAULT 1,
            unit_price INTEGER NOT NULL DEFAULT 0,
            total_amount INTEGER NOT NULL DEFAULT 0,
            payment_method TEXT NOT NULL DEFAULT 'cash',
            notes TEXT DEFAULT '',
            created_by TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (event_id) REFERENCES bazaar_events(id) ON DELETE CASCADE,
            FOREIGN KEY (item_id) REFERENCES bazaar_items(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS bazaar_expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            date TEXT NOT NULL,
            description TEXT NOT NULL,
            amount INTEGER NOT NULL DEFAULT 0,
            source TEXT NOT NULL DEFAULT 'cash',
            notes TEXT DEFAULT '',
            created_by TEXT DEFAULT '',
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (event_id) REFERENCES bazaar_events(id) ON DELETE CASCADE
        );
    `);

    // Ensure default singleton row exists for expense_settings
    const expSettings = database.prepare('SELECT id FROM expense_settings WHERE id = 1').get();
    if (!expSettings) {
        const today = new Date().toISOString().split('T')[0];
        database.prepare(`
            INSERT INTO expense_settings (id, starting_bank, starting_cash, starting_date)
            VALUES (1, 0, 0, ?)
        `).run(today);
    }

    // Migrate existing databases: add new columns if they don't exist
    const safeAlter = (sql) => { try { database.exec(sql); } catch (e) { /* column already exists */ } };
    safeAlter("ALTER TABLE orders ADD COLUMN tanggal TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN company TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN email TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN phone TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN address TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN items TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN subtotal INTEGER DEFAULT 0");
    safeAlter("ALTER TABLE orders ADD COLUMN potongan INTEGER DEFAULT 0");
    safeAlter("ALTER TABLE orders ADD COLUMN dp INTEGER DEFAULT 0");
    safeAlter("ALTER TABLE orders ADD COLUMN shipping_cost INTEGER DEFAULT 0");
    safeAlter("ALTER TABLE orders ADD COLUMN shipping_term TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN shipping_method TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN shipping_date TEXT");
    safeAlter("ALTER TABLE orders ADD COLUMN pelunasan INTEGER DEFAULT 0");
    safeAlter("ALTER TABLE orders ADD COLUMN piutang_diikhlaskan INTEGER DEFAULT 0");
    safeAlter("ALTER TABLE orders ADD COLUMN tanggal_selesai TEXT DEFAULT NULL");
    safeAlter("ALTER TABLE orders ADD COLUMN settlement_logs TEXT DEFAULT '[]'");
    safeAlter("ALTER TABLE transactions ADD COLUMN order_id TEXT");
    safeAlter("ALTER TABLE transactions ADD COLUMN type TEXT DEFAULT 'manual'");
    safeAlter("ALTER TABLE transactions ADD COLUMN category_group TEXT DEFAULT ''");
    safeAlter("ALTER TABLE transactions ADD COLUMN category_sub TEXT DEFAULT ''");
    safeAlter("ALTER TABLE transactions ADD COLUMN tx_type TEXT DEFAULT 'debit'");
    safeAlter("ALTER TABLE transactions ADD COLUMN customer TEXT DEFAULT ''");
    safeAlter("ALTER TABLE work_orders ADD COLUMN data_transaksi TEXT DEFAULT '{}'");
    safeAlter("ALTER TABLE work_orders ADD COLUMN spesifikasi_atasan TEXT DEFAULT '{}'");
    safeAlter("ALTER TABLE work_orders ADD COLUMN spesifikasi_celana TEXT DEFAULT '{}'");
    safeAlter("ALTER TABLE work_orders ADD COLUMN timeline_kerja TEXT DEFAULT '[]'");
    safeAlter("ALTER TABLE work_orders ADD COLUMN data_ukuran TEXT DEFAULT '{}'");
    safeAlter("ALTER TABLE work_orders ADD COLUMN finishing_kemungkinan TEXT DEFAULT '{}'");
    safeAlter("ALTER TABLE work_orders ADD COLUMN notes_produksi TEXT DEFAULT '[]'");
    safeAlter("ALTER TABLE work_orders ADD COLUMN bahan_dibeli TEXT DEFAULT '[]'");
    safeAlter("ALTER TABLE orders ADD COLUMN deleted_at TEXT DEFAULT NULL");
    safeAlter("ALTER TABLE work_orders ADD COLUMN deleted_at TEXT DEFAULT NULL");
    safeAlter("ALTER TABLE transactions ADD COLUMN deleted_at TEXT DEFAULT NULL");
    safeAlter("ALTER TABLE expenses ADD COLUMN setor_status TEXT DEFAULT 'sudah'");
    safeAlter("ALTER TABLE expenses ADD COLUMN roi_details TEXT DEFAULT NULL");
    safeAlter("ALTER TABLE transactions ADD COLUMN hpp_details TEXT DEFAULT NULL");
    safeAlter("ALTER TABLE expenses ADD COLUMN source_transaction_id INTEGER DEFAULT NULL");
    safeAlter("ALTER TABLE expenses ADD COLUMN source_order_id TEXT DEFAULT NULL");

    // Seed default ROI Mesin configuration (garment types, machines, rates) if empty
    const roiGarmentCount = database.prepare('SELECT COUNT(*) as count FROM roi_garment_types').get();
    const roiMachineCount = database.prepare('SELECT COUNT(*) as count FROM roi_machines').get();
    if ((roiGarmentCount?.count || 0) === 0 && (roiMachineCount?.count || 0) === 0) {
        const seedRoiDefaults = database.transaction(() => {
            const insertGarment = database.prepare(`
                INSERT INTO roi_garment_types (name, is_active, sort_order)
                VALUES (?, 1, ?)
            `);
            const insertMachine = database.prepare(`
                INSERT INTO roi_machines (investor_name, machine_name, is_active, sort_order)
                VALUES (?, ?, 1, ?)
            `);
            const insertRate = database.prepare(`
                INSERT INTO roi_rates (machine_id, garment_type_id, rate)
                VALUES (?, ?, ?)
            `);

            const garmentMap = {};
            const defaultGarments = [
                { name: 'Jersey', order: 1 },
                { name: 'Kaos Oblong', order: 2 },
                { name: 'Celana', order: 3 },
            ];
            for (const g of defaultGarments) {
                const res = insertGarment.run(g.name, g.order);
                garmentMap[g.name] = Number(res.lastInsertRowid);
            }

            const defaultMachines = [
                {
                    investor: 'Haris',
                    machine: 'Mesin Jahit',
                    order: 1,
                    rates: { 'Jersey': 500, 'Kaos Oblong': 400, 'Celana': 300 },
                },
                {
                    investor: 'Haris',
                    machine: 'Mesin Overdeck',
                    order: 2,
                    rates: { 'Jersey': 550, 'Kaos Oblong': 450, 'Celana': 350 },
                },
                {
                    investor: 'Haris',
                    machine: 'Mesin Obras',
                    order: 3,
                    rates: { 'Jersey': 650, 'Kaos Oblong': 550, 'Celana': 450 },
                },
                {
                    investor: 'Azam',
                    machine: 'Mesin Rantai',
                    order: 4,
                    rates: { 'Jersey': 650, 'Kaos Oblong': 550, 'Celana': 550 },
                },
            ];

            for (const m of defaultMachines) {
                const res = insertMachine.run(m.investor, m.machine, m.order);
                const machineId = Number(res.lastInsertRowid);
                for (const g of defaultGarments) {
                    insertRate.run(machineId, garmentMap[g.name], m.rates[g.name] ?? 0);
                }
            }
        });
        seedRoiDefaults();
    }

    // Seed default convection inventory items (Kain & Toko) if inventory_items is empty
    const invItemsCount = database.prepare('SELECT COUNT(*) as count FROM inventory_items').get();
    if ((invItemsCount?.count || 0) === 0) {
        const seedInventoryItems = database.transaction(() => {
            const insertInvItem = database.prepare(`
                INSERT INTO inventory_items (storage_type, name, qty, unit, note, sort_order)
                VALUES (?, ?, ?, ?, ?, ?)
            `);
            DEFAULT_KAIN_ITEMS.forEach((item, idx) => {
                insertInvItem.run('kain', item.name, item.qty, item.unit, item.note, idx + 1);
            });
            DEFAULT_TOKO_ITEMS.forEach((item, idx) => {
                insertInvItem.run('toko', item.name, item.qty, item.unit, item.note, idx + 1);
            });
        });
        seedInventoryItems();
    }

    // Ensure default users (admin -> superadmin, staff -> staff) exist & migrate legacy 'admin' role
    const hashPw = (password) => {
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
        return `${salt}:${hash}`;
    };
    const insertUser = database.prepare(`
        INSERT INTO users (username, password_hash, display_name, role)
        VALUES (?, ?, ?, ?)
    `);

    const existingAdmin = database.prepare('SELECT id, role FROM users WHERE username = ?').get('admin');
    if (!existingAdmin) {
        insertUser.run('admin', hashPw('admin123'), 'Superadmin', 'superadmin');
    } else if (existingAdmin.role === 'admin') {
        database.prepare("UPDATE users SET role = 'superadmin', display_name = 'Superadmin' WHERE id = ?").run(existingAdmin.id);
    }

    const existingStaff = database.prepare('SELECT id FROM users WHERE username = ?').get('staff');
    if (!existingStaff) {
        insertUser.run('staff', hashPw('staff123'), 'Staff Gotten', 'staff');
    }

    // Seed data disabled - tables start empty
    // const orderCount = database.prepare('SELECT COUNT(*) as count FROM orders').get();
    // if (orderCount.count === 0) {
    //     seedData(database);
    // }
}

function seedData(database) {
    // Seed Orders
    const insertOrder = database.prepare(`
        INSERT INTO orders (id, customer, product, qty, price, status, deadline)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const orders = [
        ['ORD-0151', 'Band Indie Jogja', 'Kaos Band Merch', 200, 12000000, 'baru', '2026-02-28'],
        ['ORD-0150', 'Tim Futsal Garuda', 'Jersey Futsal Tim', 30, 3600000, 'baru', '2026-02-25'],
        ['ORD-0149', 'Koperasi Mahasiswa UNY', 'Kaos Raglan', 150, 9750000, 'proses', '2026-02-22'],
        ['ORD-0148', 'PT Maju Jaya', 'Kaos Polo Custom', 500, 37500000, 'baru', '2026-02-20'],
        ['ORD-0147', 'CV Berkah Textile', 'T-Shirt DTF Print', 300, 19500000, 'proses', '2026-02-14'],
        ['ORD-0146', 'Universitas Gadjah Mada', 'Kaos Oblong Event', 1000, 55000000, 'proses', '2026-02-18'],
        ['ORD-0145', 'Komunitas Running Jogja', 'Kaos Dri-Fit Running', 200, 18000000, 'proses', '2026-02-14'],
        ['ORD-0144', 'PT Sentosa Abadi', 'Kemeja Kerja', 150, 15000000, 'selesai', '2026-02-12'],
        ['ORD-0143', 'Startup Hub Yogya', 'Hoodie Custom', 100, 12500000, 'selesai', '2026-02-10'],
        ['ORD-0142', 'SMA Negeri 3 Yogyakarta', 'Kaos Angkatan', 450, 24750000, 'proses', '2026-02-14'],
        ['ORD-0141', 'Cafe Delapan', 'Apron & T-Shirt Staff', 50, 5500000, 'dikirim', '2026-02-08'],
        ['ORD-0140', 'Toko Oleh-Oleh Malioboro', 'Kaos Souvenir Jogja', 2000, 90000000, 'dikirim', '2026-02-05'],
        ['ORD-0139', 'PT Digital Kreatif', 'Kaos Company Outing', 80, 5200000, 'selesai', '2026-02-03'],
        ['ORD-0138', 'SMAN 1 Sleman', 'Seragam Olahraga', 600, 33000000, 'dikirim', '2026-01-30'],
        ['ORD-0137', 'Gereja Bethel', 'Kaos Kegiatan Rohani', 250, 13750000, 'selesai', '2026-01-28'],
    ];

    const insertMany = database.transaction((items) => {
        for (const item of items) insertOrder.run(...item);
    });
    insertMany(orders);

    // Seed Customers
    const insertCustomer = database.prepare(`
        INSERT INTO customers (name, company, phone, email, address)
        VALUES (?, ?, ?, ?, ?)
    `);
    const customers = [
        ['PT Maju Jaya', 'Distribusi Garmen', '0812-3456-7890', 'contact@majujaya.co.id', 'Jl. Malioboro No. 45, Yogyakarta'],
        ['CV Berkah Textile', 'Konveksi Partner', '0813-2345-6789', 'berkah@textile.id', 'Jl. Solo KM 8, Sleman'],
        ['Universitas Gadjah Mada', 'Institusi Pendidikan', '0274-555-123', 'humas@ugm.ac.id', 'Bulaksumur, Yogyakarta'],
        ['Komunitas Running Jogja', 'Komunitas Olahraga', '0856-4321-9876', 'runningjogja@gmail.com', 'Jl. Kaliurang KM 5, Sleman'],
        ['PT Sentosa Abadi', 'Korporasi', '0811-2233-4455', 'info@sentosa.co.id', 'Jl. Magelang No. 12, Yogyakarta'],
        ['Startup Hub Yogya', 'Co-Working Space', '0878-9876-5432', 'hello@startuphub.id', 'Jl. Gejayan No. 28, Yogyakarta'],
        ['SMA Negeri 3 Yogyakarta', 'Institusi Pendidikan', '0274-512-456', 'admin@sman3jogja.sch.id', 'Jl. Yos Sudarso No. 7, Yogyakarta'],
        ['Cafe Delapan', 'F&B', '0857-1234-5678', 'cafedelapan@gmail.com', 'Jl. Prawirotaman No. 8, Yogyakarta'],
        ['Toko Oleh-Oleh Malioboro', 'Retail Souvenir', '0812-9999-8888', 'malioborosouvenir@gmail.com', 'Jl. Malioboro No. 112, Yogyakarta'],
        ['PT Digital Kreatif', 'Digital Agency', '0877-6543-2100', 'info@digitalkreatif.id', 'Jl. Seturan No. 15, Yogyakarta'],
        ['SMAN 1 Sleman', 'Institusi Pendidikan', '0274-868-200', 'admin@sman1sleman.sch.id', 'Jl. Magelang KM 14, Sleman'],
        ['Gereja Bethel', 'Organisasi Keagamaan', '0274-515-270', 'admin@gbiyogya.org', 'Jl. Jend. Sudirman No. 32, Yogyakarta'],
        ['Band Indie Jogja', 'Komunitas Musik', '0856-1111-2222', 'baijofficials@gmail.com', 'Jl. Sosrowijayan No. 5, Yogyakarta'],
        ['Tim Futsal Garuda', 'Komunitas Olahraga', '0813-7777-8888', 'garudafutsal@gmail.com', 'Jl. Colombo No. 10, Yogyakarta'],
        ['Koperasi Mahasiswa UNY', 'Institusi Pendidikan', '0274-550-839', 'kopma@uny.ac.id', 'Kampus UNY, Karangmalang, Yogyakarta'],
    ];
    const insertCustomers = database.transaction((items) => {
        for (const item of items) insertCustomer.run(...item);
    });
    insertCustomers(customers);

    // Seed Inventory
    const insertInv = database.prepare(`
        INSERT INTO inventory (category, name, qty, unit, status, min_stock)
        VALUES (?, ?, ?, ?, ?, ?)
    `);
    const inventory = [
        ['kain', 'Cotton Combed 20s - Putih', '85', 'yard', 'ok', '30'],
        ['kain', 'Cotton Combed 24s - Putih', '42', 'yard', 'ok', '25'],
        ['kain', 'Cotton Combed 30s - Putih', '15', 'yard', 'critical', '30'],
        ['kain', 'Cotton Combed 30s - Hitam', '28', 'yard', 'low', '30'],
        ['kain', 'Dry-Fit Polyester - Putih', '55', 'yard', 'ok', '20'],
        ['kain', 'Fleece Cotton - Abu', '20', 'yard', 'low', '25'],
        ['tinta', 'Tinta Plastisol - Putih', '12', 'kg', 'ok', '5'],
        ['tinta', 'Tinta Plastisol - Hitam', '8', 'kg', 'ok', '5'],
        ['tinta', 'Tinta DTF - CMYK Set', '3', 'set', 'low', '5'],
        ['tinta', 'Tinta Rubber - Multi', '5', 'kg', 'ok', '3'],
        ['benang', 'Benang Obras - Putih', '20', 'cones', 'ok', '10'],
        ['benang', 'Benang Obras - Hitam', '15', 'cones', 'ok', '10'],
        ['benang', 'Benang Jahit - Multi', '8', 'cones', 'low', '10'],
        ['benang', 'Kancing Kemeja', '500', 'pcs', 'ok', '200'],
        ['label', 'Label Woven Gotten', '2000', 'pcs', 'ok', '500'],
        ['label', 'Hangtag Gotten', '800', 'pcs', 'low', '500'],
        ['label', 'Plastik Packaging', '3000', 'pcs', 'ok', '1000'],
        ['label', 'Kardus Box', '150', 'pcs', 'ok', '50'],
    ];
    const insertInventory = database.transaction((items) => {
        for (const item of items) insertInv.run(...item);
    });
    insertInventory(inventory);

    // Seed Finished Stock
    const insertStock = database.prepare(`
        INSERT INTO finished_stock (product, color, s, m, l, xl, xxl, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const stock = [
        ['Kaos Polos Basic', 'Hitam', 45, 60, 80, 55, 30, 'ok'],
        ['Kaos Polos Basic', 'Putih', 30, 50, 65, 40, 20, 'ok'],
        ['Kaos Polos Basic', 'Navy', 10, 15, 20, 8, 5, 'low'],
        ['Kaos Polo', 'Hitam', 5, 8, 12, 6, 3, 'low'],
        ['Hoodie Basic', 'Abu-abu', 0, 3, 5, 2, 0, 'critical'],
    ];
    const insertStocks = database.transaction((items) => {
        for (const item of items) insertStock.run(...item);
    });
    insertStocks(stock);

    // Seed Transactions
    const insertTx = database.prepare(`
        INSERT INTO transactions (date, description, category, amount_in, amount_out)
        VALUES (?, ?, ?, ?, ?)
    `);
    const transactions = [
        ['2026-02-12', 'Pembayaran ORD-0148 (DP 50%)', 'Penjualan', 18750000, 0],
        ['2026-02-11', 'Pembelian Kain Cotton 30s', 'Bahan Baku', 0, 8500000],
        ['2026-02-10', 'Gaji Karyawan Produksi', 'Operasional', 0, 15000000],
        ['2026-02-10', 'Pelunasan ORD-0143', 'Penjualan', 6250000, 0],
        ['2026-02-09', 'Pembelian Tinta DTF', 'Bahan Baku', 0, 3200000],
        ['2026-02-08', 'Pembayaran ORD-0141 (Lunas)', 'Penjualan', 5500000, 0],
        ['2026-02-07', 'Listrik & Air Workshop', 'Operasional', 0, 2800000],
        ['2026-02-06', 'Pelunasan ORD-0140 (Sisa 50%)', 'Penjualan', 45000000, 0],
    ];
    const insertTxs = database.transaction((items) => {
        for (const item of items) insertTx.run(...item);
    });
    insertTxs(transactions);

    // Seed Production Pipeline
    const insertProd = database.prepare(`
        INSERT INTO production (order_id, title, stage, qty, deadline)
        VALUES (?, ?, ?, ?, ?)
    `);
    const production = [
        ['ORD-0148', 'Kaos Polo Custom', 'desain', '500 pcs', '20 Feb'],
        ['ORD-0150', 'Jersey Futsal Tim', 'desain', '30 pcs', '25 Feb'],
        ['ORD-0151', 'Kaos Band Merch', 'desain', '200 pcs', '28 Feb'],
        ['ORD-0146', 'Kaos Oblong Event', 'cutting', '1000 pcs', '18 Feb'],
        ['ORD-0147', 'T-Shirt DTF Print', 'cutting', '300 pcs', '14 Feb'],
        ['ORD-0145', 'Kaos Dri-Fit', 'cutting', '200 pcs', '14 Feb'],
        ['ORD-0142', 'Kaos Angkatan', 'cutting', '450 pcs', '14 Feb'],
        ['ORD-0149', 'Kaos Raglan', 'sewing', '120/150', '22 Feb'],
        ['ORD-0146', 'Kaos Oblong Event', 'sewing', '400/1000', '18 Feb'],
        ['ORD-0147', 'T-Shirt DTF Print', 'sewing', '150/300', '14 Feb'],
        ['ORD-0142', 'Kaos Angkatan', 'sewing', '200/450', '14 Feb'],
        ['ORD-0146', 'Kaos Oblong Event', 'sablon', '200/1000', '18 Feb'],
        ['ORD-0142', 'Kaos Angkatan', 'sablon', '100/450', '14 Feb'],
        ['ORD-0147', 'T-Shirt DTF Print', 'sablon', '80/300', '14 Feb'],
        ['ORD-0144', 'Kemeja Kerja', 'qc', '150 pcs', '12 Feb'],
        ['ORD-0143', 'Hoodie Custom', 'qc', '100 pcs', '10 Feb'],
        ['ORD-0144', 'Kemeja Kerja', 'packing', '120/150', '12 Feb'],
        ['ORD-0143', 'Hoodie Custom', 'packing', '80/100', '10 Feb'],
    ];
    const insertProds = database.transaction((items) => {
        for (const item of items) insertProd.run(...item);
    });
    insertProds(production);
}

export default getDb;
