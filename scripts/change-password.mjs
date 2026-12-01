import { DatabaseSync } from 'node:sqlite';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';

const DB_PATH = process.env.GOTTEN_DB_PATH
    ? process.env.GOTTEN_DB_PATH
    : path.join(process.cwd(), 'data', 'gotten.db');

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
}

function printUsage() {
    console.log('\nCara penggunaan:');
    console.log('  node scripts/change-password.mjs <username> <password_baru>');
    console.log('  node scripts/change-password.mjs --list\n');
    console.log('Contoh:');
    console.log('  node scripts/change-password.mjs admin PasswordBaru123!');
    console.log('  node scripts/change-password.mjs staff StaffBaru456!\n');
}

const args = process.argv.slice(2);

if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    printUsage();
    process.exit(0);
}

if (!fs.existsSync(DB_PATH)) {
    console.error(`❌ Database tidak ditemukan di: ${DB_PATH}`);
    process.exit(1);
}

const db = new DatabaseSync(DB_PATH);

if (args[0] === '--list') {
    const users = db.prepare('SELECT id, username, display_name, role, created_at FROM users ORDER BY id ASC').all();
    console.log(`\nDatabase: ${DB_PATH}`);
    console.log('Daftar akun:');
    for (const u of users) {
        console.log(`  - ${u.username} (${u.display_name}) [role: ${u.role}]`);
    }
    console.log('');
    process.exit(0);
}

const [username, newPassword] = args;

if (!username || !newPassword) {
    console.error('❌ Username dan password baru wajib diisi.');
    printUsage();
    process.exit(1);
}

if (newPassword.length < 6) {
    console.error('❌ Password baru minimal harus 6 karakter.');
    process.exit(1);
}

const user = db.prepare('SELECT id, username, display_name, role FROM users WHERE username = ?').get(username);
if (!user) {
    console.error(`❌ Akun dengan username "${username}" tidak ditemukan.`);
    console.log('Jalankan "node scripts/change-password.mjs --list" untuk melihat daftar akun.');
    process.exit(1);
}

const newHash = hashPassword(newPassword);
db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, user.id);

// Logout semua sesi lama milik akun ini agar wajib login ulang pakai password baru
const cleared = db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);

console.log(`✅ Password untuk akun "${user.username}" (${user.display_name} / ${user.role}) berhasil diubah.`);
console.log(`🔒 Sesi login lama yang dikeluarkan: ${cleared.changes} sesi.`);
console.log(`📁 Database: ${DB_PATH}`);
