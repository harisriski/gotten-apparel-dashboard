import fs from 'fs';
import path from 'path';

const DESIGNS_URL_PREFIX = '/uploads/designs/';

/**
 * Extract all /uploads/designs/... URLs from a work_orders.designs JSON string or array.
 */
export function extractDesignUrls(designsField) {
    if (!designsField) return [];
    let parsed = designsField;
    if (typeof designsField === 'string') {
        try {
            parsed = JSON.parse(designsField);
        } catch {
            return [];
        }
    }
    if (!Array.isArray(parsed)) return [];

    const urls = [];
    for (const item of parsed) {
        if (typeof item === 'string' && item.startsWith(DESIGNS_URL_PREFIX)) {
            urls.push(item);
        } else if (item && typeof item === 'object') {
            const candidate = item.url || item.file_url || item.image || '';
            if (typeof candidate === 'string' && candidate.startsWith(DESIGNS_URL_PREFIX)) {
                urls.push(candidate);
            }
        }
    }
    return urls;
}

/**
 * Safely delete physical files in public/uploads/designs/ for URLs that are no longer
 * referenced by any remaining row in work_orders.
 */
export function deleteUnusedDesignFiles(db, candidateUrls) {
    if (!Array.isArray(candidateUrls) || candidateUrls.length === 0) return [];

    const uniqueUrls = Array.from(
        new Set(candidateUrls.filter(u => typeof u === 'string' && u.startsWith(DESIGNS_URL_PREFIX)))
    );
    if (uniqueUrls.length === 0) return [];

    // Collect all design URLs still referenced in work_orders (including trashed ones not yet destroyed)
    const remainingRows = db.prepare("SELECT designs FROM work_orders WHERE designs IS NOT NULL AND designs != '[]'").all();
    const stillUsed = new Set();
    for (const row of remainingRows) {
        for (const u of extractDesignUrls(row.designs)) {
            stillUsed.add(u);
        }
    }

    const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'designs');
    const deletedFiles = [];

    for (const url of uniqueUrls) {
        if (stillUsed.has(url)) continue;

        // Strictly prevent path traversal: only allow plain filename inside public/uploads/designs/
        const filename = path.basename(url);
        if (!filename || filename === '.' || filename === '..') continue;

        const fullPath = path.join(uploadDir, filename);
        try {
            if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
                deletedFiles.push(filename);
            }
        } catch (err) {
            console.error(`Failed to delete design file ${filename}:`, err);
        }
    }

    return deletedFiles;
}
