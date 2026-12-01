/**
 * Shared Canonical Destination Slug Normalizer & Alias Expander
 * Ensures Travel Planner, Tour Planner, Destinations & Admin always match 1-to-1.
 */
const SLUG_ALIASES = {
    coxsbazar: ['coxsbazar', 'cox-s-bazar', 'coxs-bazar', 'coxs-bazar-inani'],
    saintmartin: ['saintmartin', 'saint-martin', 'saint-martins-island'],
    sajek: ['sajek', 'sajek-valley'],
    sylhet: ['sylhet'],
    sreemangal: ['sreemangal'],
    bandarban: ['bandarban', 'bandarban-nilgiri-cloud-resort'],
    sundarbans: ['sundarbans', 'sundarban'],
    jaflong: ['jaflong'],
    tetulia: ['tetulia'],
    kuakata: ['kuakata']
};

function normalizeSlug(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s || s === 'all') return s || 'all';
    for (const [canon, aliases] of Object.entries(SLUG_ALIASES)) {
        if (aliases.includes(s) || s.includes(canon)) return canon;
    }
    if (s.includes('cox')) return 'coxsbazar';
    if (s.includes('saint') || s.includes('martin')) return 'saintmartin';
    if (s.includes('sajek') || s.includes('khagrach')) return 'sajek';
    if (s.includes('sreemangal')) return 'sreemangal';
    if (s.includes('sylhet')) return 'sylhet';
    if (s.includes('bandarban') || s.includes('nilgiri')) return 'bandarban';
    if (s.includes('sundarban')) return 'sundarbans';
    return s;
}

function expandSlugAliases(raw) {
    const canon = normalizeSlug(raw);
    if (!canon || canon === 'all') return [];
    const list = new Set([String(raw || '').trim().toLowerCase(), canon, ...(SLUG_ALIASES[canon] || [])]);
    return Array.from(list).filter(Boolean);
}

module.exports = { normalizeSlug, expandSlugAliases, SLUG_ALIASES };
