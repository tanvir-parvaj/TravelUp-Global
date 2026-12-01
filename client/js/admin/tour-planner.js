/**
 * TravelUp Global — Admin Tour Planner (Category-Specific Destination Workbenches)
 * Distinct entry fields per Tour Category (Stays, Food, Activities, Permits, Guides, Destinations).
 * Single-table views, affordable defaults, explicit pricingMode & zero placeholders.
 */
(function () {
    'use strict';

    const SUBPAGE_CFG = {
        destinations: {
            title: 'Destinations',
            icon: 'public',
            slots: [],
            steps: ['1. Destination', '2. Season & Cost']
        },
        transit: {
            title: 'Travel & Transit',
            icon: 'directions_bus',
            slots: ['bus', 'coach', 'train', 'flight', 'launch', 'microbus', 'shuttle', 'taxi', 'cng', 'jeep'],
            steps: []
        },
        accommodation: {
            title: 'Stays & Fresh-up',
            icon: 'hotel',
            slots: ['hotel', 'resort', 'cottage', 'villa', 'freshup'],
            defaultImg: 'images/subcategories/sub_acc_hotel.png',
            steps: ['1. Spot & Category', '2. Rooms & Rate', '3. Amenities']
        },
        dining: {
            title: 'Food & Dining',
            icon: 'restaurant',
            slots: ['breakfast', 'lunch', 'dinner', 'bbq', 'buffet', 'cafe', 'traditionalfood'],
            defaultImg: 'images/categories/cat_food.png',
            steps: ['1. Spot & Meal', '2. Cuisine & Rate', '3. Photo']
        },
        activities: {
            title: 'Activities',
            icon: 'surfing',
            slots: ['parasailing', 'speedboat', 'scuba', 'trekking', 'lounge'],
            defaultImg: 'images/subcategories/sub_act_parasailing.png',
            steps: ['1. Spot & Activity', '2. Session & Fee', '3. Photo']
        },
        attractions: {
            title: 'Attractions & Permits',
            icon: 'confirmation_number',
            slots: ['attraction', 'permit'],
            defaultImg: 'images/subcategories/sub_att_waterfalls.png',
            steps: ['1. Spot & Pass', '2. Gate & Fee', '3. Photo']
        },
        guide_support: {
            title: 'Guides & Add-ons',
            icon: 'support_agent',
            slots: ['guide', 'honeymoon'],
            defaultImg: 'images/categories/cat_guide.png',
            steps: ['1. Spot & Role', '2. Scope & Rate', '3. Photo']
        }
    };

    const CANON_DESTS = [
        { slug: 'coxsbazar', label: "Cox's Bazar" },
        { slug: 'saintmartin', label: 'Saint Martin' },
        { slug: 'sajek', label: 'Sajek Valley' },
        { slug: 'sylhet', label: 'Sylhet' },
        { slug: 'sreemangal', label: 'Sreemangal' },
        { slug: 'bandarban', label: 'Bandarban' },
        { slug: 'sundarbans', label: 'Sundarbans' },
        { slug: 'all', label: 'All' }
    ];

    function toCanon(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (!s || s === 'all') return 'all';
        if (s.includes('cox')) return 'coxsbazar';
        if (s.includes('saint') || s.includes('martin')) return 'saintmartin';
        if (s.includes('sajek')) return 'sajek';
        if (s.includes('sreemangal')) return 'sreemangal';
        if (s.includes('sylhet')) return 'sylhet';
        if (s.includes('bandarban') || s.includes('nilgiri')) return 'bandarban';
        if (s.includes('sundarban')) return 'sundarbans';
        return s;
    }

    const state = {
        subPage: 'accommodation',
        search: '',
        slotFilter: 'all',
        destFilter: 'all',
        rows: [],
        destRows: [],
        transitRows: [],
        destinations: CANON_DESTS,
        wizardOpen: false,
        wizardStep: 1,
        editId: null,
        draft: null
    };

    function freshDraft(subPage) {
        const cfg = SUBPAGE_CFG[subPage] || SUBPAGE_CFG.accommodation;
        if (subPage === 'destinations') {
            return {
                name_en: '', slug: '', city: '', country: 'Bangladesh',
                travel_type: 'domestic', price_bdt: 4500, average_duration: '3 Days 2 Nights',
                best_season: 'Oct - Mar', climate_note: 'Dry & Pleasant', is_featured: 1,
                image_url: 'images/subcategories/sub_att_beaches.png'
            };
        }
        const defaultPrices = { accommodation: 1800, dining: 250, activities: 650, attractions: 100, guide_support: 800 };
        const defaultPModes = { accommodation: 'per_room', dining: 'per_person', activities: 'per_person', attractions: 'per_person', guide_support: 'per_group' };
        return {
            destination_slug: 'coxsbazar',
            slot_key: cfg.slots[0] || 'hotel',
            domain_key: subPage,
            name: '',
            sub: '',
            price: defaultPrices[subPage] || 500,
            has_rooms: subPage === 'accommodation' ? 1 : 0,
            img: cfg.defaultImg || 'images/categories/cat_accommodation.png',
            details: {
                pricingMode: defaultPModes[subPage] || 'per_person',
                roomType: 'AC Couple Deluxe',
                capacity: 2,
                checkTime: 'Check-in 12:00 PM',
                amenities: ['AC', 'WiFi'],
                cuisine: 'Bangladeshi',
                servingTime: 'Daily 1:00 PM - 10:00 PM',
                menuItems: 'Steamed Rice, Curry, Salad',
                activityTiming: 'Afternoon (03:00 PM)',
                duration: '45 mins',
                gearIncluded: 'Safety Jacket & Briefing',
                openHours: '09:00 AM - 05:00 PM',
                languages: 'Bangla, English'
            }
        };
    }

    const TourPlannerView = {
        async render(container, opts = {}) {
            const targetSub = opts.subPage || opts.domain;
            if (targetSub && SUBPAGE_CFG[targetSub]) {
                if (state.subPage !== targetSub) {
                    state.wizardOpen = false;
                    state.slotFilter = 'all';
                    state.destFilter = 'all';
                    state.search = '';
                }
                state.subPage = targetSub;
            }
            if (opts.openNew) {
                state.wizardOpen = true;
                state.wizardStep = 1;
                state.editId = null;
                state.draft = freshDraft(state.subPage);
            }
            this.container = container;
            await this.loadData();
        },

        async loadData() {
            try {
                const destRes = await API.listResource('destinations');
                state.destRows = destRes.rows || [];
                const merged = [...CANON_DESTS];
                state.destRows.forEach(d => {
                    const sl = toCanon(d.slug || d.name_en);
                    if (sl && !merged.some(x => x.slug === sl)) merged.push({ slug: sl, label: d.name_en });
                });
                state.destinations = merged;

                const cfg = SUBPAGE_CFG[state.subPage] || SUBPAGE_CFG.accommodation;
                if (state.subPage === 'transit') {
                    const flRes = await API.getFleet({ include_inactive: '1' });
                    state.transitRows = flRes.vehicles || [];
                } else if (state.subPage !== 'destinations') {
                    const invRes = await API.getInventoryComponents({ domain_key: state.subPage, include_inactive: '1' });
                    state.rows = (invRes.items || []).filter(r => cfg.slots.includes(r.slot_key));
                }
                this.paint();
            } catch (err) {
                if (this.container) this.container.innerHTML = `<div class="tug-card">${AdminApp.esc(err.message)}</div>`;
            }
        },

        paint() {
            const container = this.container;
            if (!container) return;
            const cfg = SUBPAGE_CFG[state.subPage] || SUBPAGE_CFG.accommodation;
            if (state.subPage === 'destinations') return this.paintDestinations(container);
            if (state.subPage === 'transit') return this.paintTransit(container);

            const q = state.search.trim().toLowerCase();
            const list = state.rows.filter(s => {
                if (state.destFilter !== 'all' && toCanon(s.destination_slug) !== state.destFilter) return false;
                if (state.slotFilter !== 'all' && s.slot_key !== state.slotFilter) return false;
                if (!q) return true;
                return `${s.name} ${s.sub} ${s.slot_key} ${s.destination_slug}`.toLowerCase().includes(q);
            });

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <i class="material-icons" style="color:var(--tug-primary);">${cfg.icon}</i>
                            <span>${AdminApp.esc(cfg.title)}</span>
                            <span class="tug-badge tug-badge-primary">${state.rows.length}</span>
                        </h1>
                    </div>
                    <div class="adm-head-actions">
                        <button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tp-tour-add-btn">
                            <i class="material-icons" style="font-size:16px;">${state.wizardOpen ? 'close' : 'add'}</i>
                            ${state.wizardOpen ? 'Close' : 'Add'}
                        </button>
                    </div>
                </div>

                ${state.wizardOpen ? this.renderWizardHtml(cfg) : ''}

                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap"><i class="material-icons">search</i><input type="text" id="tour-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search"></div>
                    <select id="tour-dest-filter" class="tug-select adm-select-sm" style="width:auto;min-width:130px;">
                        <option value="all" ${state.destFilter === 'all' ? 'selected' : ''}>All Spots</option>
                        ${state.destinations.filter(d => d.slug !== 'all').map(d => `<option value="${AdminApp.esc(d.slug)}" ${state.destFilter === d.slug ? 'selected' : ''}>${AdminApp.esc(d.label)}</option>`).join('')}
                    </select>
                    <div class="adm-filter-pills">
                        <button type="button" class="adm-filter-pill ${state.slotFilter === 'all' ? 'active' : ''}" data-tour-slot="all">All</button>
                        ${cfg.slots.map(sk => `<button type="button" class="adm-filter-pill ${state.slotFilter === sk ? 'active' : ''}" data-tour-slot="${sk}">${sk.toUpperCase()}</button>`).join('')}
                    </div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge tug-badge-success">${list.length} / ${state.rows.length}</span>
                        ${AdminApp.bulkBarHtml('tour_planner_inventory')}
                    </div>
                </div>

                <div class="tug-card">
                    ${list.length === 0 ? AdminApp.emptyState(cfg.icon, 'No items match.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead>
                                    <tr>
                                        <th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="tour_planner_inventory" aria-label="Select all"></th>
                                        <th>Name</th>
                                        <th>Category</th>
                                        <th>Destination</th>
                                        <th>Rate</th>
                                        <th>Live</th>
                                        <th style="text-align:right;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${list.map(s => {
                                        const det = s.details || {};
                                        const pTag = (det.pricingMode || (s.has_rooms ? 'per_room' : 'per_person')).replace('_', ' ').toUpperCase();
                                        return `
                                            <tr>
                                                <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="tour_planner_inventory" value="${s.id}" aria-label="Select"></td>
                                                <td>
                                                    <div style="display:flex;align-items:center;gap:10px;">
                                                        <img src="${AdminApp.esc(s.img)}" class="adm-thumb" onerror="this.src='images/logo.png'">
                                                        <div>
                                                            <div class="adm-row-title">${AdminApp.esc(s.name)}</div>
                                                            <div class="adm-row-sub">${AdminApp.esc(s.sub)}</div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td><span class="tug-badge tug-badge-primary">${AdminApp.esc(String(s.slot_key).toUpperCase())}</span></td>
                                                <td>${AdminApp.esc(s.destination_slug)}</td>
                                                <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(s.price)}<div class="adm-row-sub">${AdminApp.esc(pTag)}</div></td>
                                                <td><label class="adm-switch"><input type="checkbox" ${s.is_active ? 'checked' : ''} data-toggle-inv="${s.id}"><span class="adm-switch-track"></span></label></td>
                                                <td><div class="adm-actions-cell"><a class="adm-icon-btn" href="preview.html?type=inventory&id=${s.id}" target="_blank" title="Preview"><i class="material-icons">visibility</i></a><button type="button" class="adm-icon-btn" data-edit-inv="${s.id}"><i class="material-icons">edit</i></button><button type="button" class="adm-icon-btn danger" data-del-inv="${s.id}"><i class="material-icons">delete</i></button></div></td>
                                            </tr>`;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            `;
            this.bindServiceEvents(container, cfg);
        },

        renderWizardHtml(cfg) {
            const d = state.draft || freshDraft(state.subPage);
            const det = d.details || {};
            const sub = state.subPage;
            const step = state.wizardStep;
            let body = '';

            if (step === 1) {
                body = `
                    <div class="adm-form-2">
                        <div class="adm-field"><label class="adm-label">Destination</label><select id="tw-dest" class="tug-select">${state.destinations.map(ds => `<option value="${AdminApp.esc(ds.slug)}" ${toCanon(d.destination_slug) === ds.slug ? 'selected' : ''}>${AdminApp.esc(ds.label)}</option>`).join('')}</select></div>
                        <div class="adm-field"><label class="adm-label">Category</label><div class="adm-choice-grid">${cfg.slots.map(sk => `<button type="button" class="adm-choice-btn ${d.slot_key === sk ? 'active' : ''}" data-tw-slot="${sk}">${sk.toUpperCase()}</button>`).join('')}</div></div>
                    </div>`;
            } else if (step === 2) {
                if (sub === 'accommodation') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Property Name</label><input type="text" id="tw-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Area</label><input type="text" id="tw-sub" class="tug-input" value="${AdminApp.esc(d.sub)}"></div>
                            <div class="adm-field"><label class="adm-label">Room Tier</label><select id="tw-rtype" class="tug-select">${['Standard AC Couple', 'Sea-View Deluxe', 'Family 4-Bed Room', 'Eco Bamboo Cottage', 'Early Fresh-up 5AM-11AM'].map(r => `<option value="${r}" ${det.roomType === r ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Max Guests</label><input type="number" id="tw-cap" class="tug-input" value="${det.capacity || 2}"></div>
                            <div class="adm-field"><label class="adm-label">Charge Basis</label><select id="tw-pmode" class="tug-select"><option value="per_room" ${det.pricingMode === 'per_room' ? 'selected' : ''}>Per Room / Night</option><option value="per_person" ${det.pricingMode === 'per_person' ? 'selected' : ''}>Per Person</option></select></div>
                            <div class="adm-field"><label class="adm-label">Nightly Rate</label><div class="adm-input-unit"><input type="number" id="tw-price" value="${d.price}"><span class="adm-unit-tag">BDT</span></div></div>
                        </div>`;
                } else if (sub === 'dining') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Restaurant / Menu</label><input type="text" id="tw-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Cuisine</label><select id="tw-cuisine" class="tug-select">${['Bangladeshi', 'Coastal Seafood', 'Hill Tribal', 'Continental', 'Tea & Snacks'].map(c => `<option value="${c}" ${det.cuisine === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Included Dishes</label><input type="text" id="tw-menu" class="tug-input" value="${AdminApp.esc(det.menuItems || '')}"></div>
                            <div class="adm-field"><label class="adm-label">Serving Hours</label><input type="text" id="tw-time" class="tug-input" value="${AdminApp.esc(det.servingTime || '')}"></div>
                            <div class="adm-field"><label class="adm-label">Rate / Person</label><div class="adm-input-unit"><input type="number" id="tw-price" value="${d.price}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field"><label class="adm-label">Location Note</label><input type="text" id="tw-sub" class="tug-input" value="${AdminApp.esc(d.sub)}"></div>
                        </div>`;
                } else if (sub === 'activities') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Activity Title</label><input type="text" id="tw-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Session Timing</label><select id="tw-timing" class="tug-select">${['Sunrise (06:00 AM)', 'Morning (09:30 AM)', 'Afternoon (03:00 PM)', 'Sunset (05:00 PM)'].map(t => `<option value="${t}" ${det.activityTiming === t ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
                            <div class="adm-field"><label class="adm-label">Duration</label><input type="text" id="tw-dur" class="tug-input" value="${AdminApp.esc(det.duration || '')}"></div>
                            <div class="adm-field"><label class="adm-label">Safety Gear</label><input type="text" id="tw-gear" class="tug-input" value="${AdminApp.esc(det.gearIncluded || '')}"></div>
                            <div class="adm-field"><label class="adm-label">Fee / Person</label><div class="adm-input-unit"><input type="number" id="tw-price" value="${d.price}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field"><label class="adm-label">Spot Note</label><input type="text" id="tw-sub" class="tug-input" value="${AdminApp.esc(d.sub)}"></div>
                        </div>`;
                } else if (sub === 'attractions') {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Spot / Permit</label><input type="text" id="tw-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Gate Hours</label><input type="text" id="tw-hours" class="tug-input" value="${AdminApp.esc(det.openHours || '')}"></div>
                            <div class="adm-field"><label class="adm-label">Charge Basis</label><select id="tw-pmode" class="tug-select"><option value="per_person" ${det.pricingMode === 'per_person' ? 'selected' : ''}>Per Ticket</option><option value="per_group" ${det.pricingMode === 'per_group' ? 'selected' : ''}>Per Group</option></select></div>
                            <div class="adm-field"><label class="adm-label">Entry Fee</label><div class="adm-input-unit"><input type="number" id="tw-price" value="${d.price}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field adm-span-2"><label class="adm-label">Access Note</label><input type="text" id="tw-sub" class="tug-input" value="${AdminApp.esc(d.sub)}"></div>
                        </div>`;
                } else {
                    body = `
                        <div class="adm-form-2">
                            <div class="adm-field"><label class="adm-label">Service Title</label><input type="text" id="tw-name" class="tug-input" value="${AdminApp.esc(d.name)}"></div>
                            <div class="adm-field"><label class="adm-label">Languages / Gear</label><input type="text" id="tw-lang" class="tug-input" value="${AdminApp.esc(det.languages || '')}"></div>
                            <div class="adm-field"><label class="adm-label">Charge Basis</label><select id="tw-pmode" class="tug-select"><option value="per_group" ${det.pricingMode === 'per_group' ? 'selected' : ''}>Per Group / Day</option><option value="per_person" ${det.pricingMode === 'per_person' ? 'selected' : ''}>Per Person</option></select></div>
                            <div class="adm-field"><label class="adm-label">Rate</label><div class="adm-input-unit"><input type="number" id="tw-price" value="${d.price}"><span class="adm-unit-tag">BDT</span></div></div>
                            <div class="adm-field adm-span-2"><label class="adm-label">Coverage</label><input type="text" id="tw-sub" class="tug-input" value="${AdminApp.esc(d.sub)}"></div>
                        </div>`;
                }
            } else {
                const amList = ['AC', 'WiFi', 'Breakfast', 'Sea / Hill View', 'Pool', 'Hot Shower'];
                const activeAms = new Set(det.amenities || []);
                body = `
                    <div class="adm-form-2">
                        ${sub === 'accommodation' ? `
                            <div class="adm-field adm-span-2">
                                <label class="adm-label">Amenities</label>
                                <div class="adm-check-grid">${amList.map(a => `<label class="adm-check-pill"><input type="checkbox" class="tw-am-chk" value="${a}" ${activeAms.has(a) ? 'checked' : ''}><span>${a}</span></label>`).join('')}</div>
                            </div>
                        ` : ''}
                        <div class="adm-field adm-span-2"><label class="adm-label">Photo</label>${AdminApp.uploadFieldHtml('tw-img', d.img)}</div>
                    </div>`;
            }

            return `
                <div class="adm-wizard" id="tour-wizard">
                    <div class="adm-wizard-head">
                        <div class="adm-step-bar">
                            ${cfg.steps.map((lbl, i) => `<button type="button" class="adm-step-pill ${step === i + 1 ? 'active' : step > i + 1 ? 'done' : ''}" data-tw-jump="${i + 1}">${AdminApp.esc(lbl)}</button>`).join('')}
                        </div>
                        <span class="tug-badge">${AdminApp.esc(String(d.slot_key).toUpperCase())} • ${AdminApp.esc(d.destination_slug)}</span>
                    </div>
                    ${body}
                    <div class="adm-wizard-foot">
                        <div>${step > 1 ? `<button type="button" class="tug-btn tug-btn-sm" id="tw-prev">Back</button>` : `<button type="button" class="tug-btn tug-btn-sm" id="tw-cancel">Cancel</button>`}</div>
                        <div>${step < 3 ? `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tw-next">Next</button>` : `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="tw-save">Save</button>`}</div>
                    </div>
                </div>
            `;
        },

        syncServiceInputs() {
            const d = state.draft;
            if (!d) return;
            const det = d.details || (d.details = {});
            const g = id => document.getElementById(id);
            if (g('tw-dest')) d.destination_slug = g('tw-dest').value;
            if (g('tw-name')) d.name = g('tw-name').value.trim();
            if (g('tw-price')) d.price = parseFloat(g('tw-price').value) || 0;
            if (g('tw-sub')) d.sub = g('tw-sub').value.trim();
            if (g('tw-img')) d.img = g('tw-img').value.trim();
            if (g('tw-rtype')) det.roomType = g('tw-rtype').value;
            if (g('tw-cap')) det.capacity = parseInt(g('tw-cap').value, 10) || 2;
            if (g('tw-pmode')) {
                det.pricingMode = g('tw-pmode').value;
                d.has_rooms = det.pricingMode === 'per_room' ? 1 : 0;
            }
            if (g('tw-cuisine')) det.cuisine = g('tw-cuisine').value;
            if (g('tw-menu')) det.menuItems = g('tw-menu').value.trim();
            if (g('tw-time')) det.servingTime = g('tw-time').value.trim();
            if (g('tw-timing')) det.activityTiming = g('tw-timing').value;
            if (g('tw-dur')) det.duration = g('tw-dur').value.trim();
            if (g('tw-gear')) det.gearIncluded = g('tw-gear').value.trim();
            if (g('tw-hours')) det.openHours = g('tw-hours').value.trim();
            if (g('tw-lang')) det.languages = g('tw-lang').value.trim();
            const chks = document.querySelectorAll('.tw-am-chk');
            if (chks.length > 0) det.amenities = Array.from(chks).filter(c => c.checked).map(c => c.value);
        },

        bindServiceEvents(container, cfg) {
            document.getElementById('tp-tour-add-btn').addEventListener('click', () => {
                state.wizardOpen = !state.wizardOpen;
                state.wizardStep = 1;
                state.editId = null;
                state.draft = freshDraft(state.subPage);
                this.paint();
            });

            if (state.wizardOpen) {
                const wiz = document.getElementById('tour-wizard');
                if (wiz) AdminApp.bindUploadFields(wiz);
                container.querySelectorAll('[data-tw-slot]').forEach(btn => btn.addEventListener('click', () => {
                    this.syncServiceInputs();
                    state.draft.slot_key = btn.dataset.twSlot;
                    state.draft.has_rooms = (state.subPage === 'accommodation' && btn.dataset.twSlot !== 'freshup') ? 1 : 0;
                    if (btn.dataset.twSlot === 'freshup') state.draft.details.pricingMode = 'per_person';
                    this.paint();
                }));
                container.querySelectorAll('[data-tw-jump]').forEach(btn => btn.addEventListener('click', () => {
                    const t = parseInt(btn.dataset.twJump, 10);
                    this.syncServiceInputs();
                    if (t > 2 && (!state.draft.name || state.draft.price <= 0)) return PortalShell.toast('Name and Rate required.', 'warn');
                    state.wizardStep = t;
                    this.paint();
                }));
                const prev = document.getElementById('tw-prev');
                if (prev) prev.addEventListener('click', () => { this.syncServiceInputs(); state.wizardStep = Math.max(1, state.wizardStep - 1); this.paint(); });
                const cancel = document.getElementById('tw-cancel');
                if (cancel) cancel.addEventListener('click', () => { state.wizardOpen = false; state.editId = null; this.paint(); });
                const next = document.getElementById('tw-next');
                if (next) next.addEventListener('click', () => {
                    this.syncServiceInputs();
                    if (state.wizardStep === 2 && (!state.draft.name || state.draft.price <= 0)) return PortalShell.toast('Name and Rate required.', 'warn');
                    state.wizardStep = Math.min(3, state.wizardStep + 1);
                    this.paint();
                });
                const save = document.getElementById('tw-save');
                if (save) save.addEventListener('click', async () => {
                    this.syncServiceInputs();
                    const d = state.draft;
                    if (!d.name) return PortalShell.toast('Name required.', 'warn');
                    const payload = {
                        slot_key: d.slot_key,
                        domain_key: state.subPage,
                        destination_slug: toCanon(d.destination_slug),
                        name: d.name,
                        sub: d.sub || d.details.roomType || d.details.cuisine || d.details.duration || d.slot_key.toUpperCase(),
                        price: d.price,
                        has_rooms: d.has_rooms,
                        img: d.img || cfg.defaultImg,
                        details: d.details
                    };
                    try {
                        if (state.editId) await API.updateInventoryComponent(state.editId, payload);
                        else await API.createInventoryComponent(payload);
                        PortalShell.toast('Saved cleanly to MySQL.', 'success');
                        state.wizardOpen = false;
                        state.editId = null;
                        await this.loadData();
                    } catch (err) { PortalShell.toast(err.message, 'error'); }
                });
            }

            const sInp = document.getElementById('tour-search-inp');
            if (sInp) sInp.addEventListener('input', e => {
                state.search = e.target.value;
                this.paint();
                const el = document.getElementById('tour-search-inp');
                if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
            });
            const df = document.getElementById('tour-dest-filter');
            if (df) df.addEventListener('change', e => { state.destFilter = e.target.value; this.paint(); });
            container.querySelectorAll('[data-tour-slot]').forEach(btn => btn.addEventListener('click', () => { state.slotFilter = btn.dataset.tourSlot; this.paint(); }));
            container.querySelectorAll('[data-toggle-inv]').forEach(chk => chk.addEventListener('change', async () => {
                await API.toggleInventoryComponent(chk.dataset.toggleInv);
                PortalShell.toast('Updated.', 'success');
            }));
            container.querySelectorAll('[data-edit-inv]').forEach(btn => btn.addEventListener('click', () => {
                const row = state.rows.find(r => String(r.id) === btn.dataset.editInv);
                if (!row) return;
                const base = freshDraft(state.subPage);
                state.editId = row.id;
                state.wizardOpen = true;
                state.wizardStep = 1;
                state.draft = {
                    ...base,
                    destination_slug: toCanon(row.destination_slug || 'coxsbazar'),
                    slot_key: row.slot_key || cfg.slots[0],
                    domain_key: state.subPage,
                    name: row.name || '',
                    sub: row.sub || '',
                    price: parseFloat(row.price) || base.price,
                    has_rooms: row.has_rooms ? 1 : 0,
                    img: row.img || cfg.defaultImg,
                    details: { ...base.details, ...(row.details || {}) }
                };
                this.paint();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }));
            container.querySelectorAll('[data-del-inv]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete item?')) return;
                await API.deleteInventoryComponent(btn.dataset.delInv);
                PortalShell.toast('Deleted.', 'success');
                await this.loadData();
            }));
            AdminApp.attachBulkTable({ container, resource: 'tour_planner_inventory', onDone: () => this.loadData() });
        },

        paintTransit(container) {
            const q = state.search.trim().toLowerCase();
            const modeMap = {
                all: () => true,
                bus: m => ['bus', 'coach'].includes(m),
                train: m => m === 'train',
                flight: m => m === 'flight',
                launch: m => m === 'launch',
                local: m => ['microbus', 'shuttle', 'taxi', 'cng', 'jeep'].includes(m)
            };
            const fn = modeMap[state.slotFilter] || modeMap.all;
            const list = state.transitRows.filter(v => {
                const m = String(v.modeType || '').toLowerCase();
                if (!fn(m)) return false;
                if (!q) return true;
                return `${v.name} ${v.operator} ${v.from} ${v.to} ${v.modeType} ${v.linkedDestination || ''}`.toLowerCase().includes(q);
            });
            const modeToHash = m => {
                if (m === 'coach' || m === 'bus') return 'travel-planner/bus';
                if (['microbus', 'taxi', 'cng'].includes(m)) return 'travel-planner/first-mile';
                if (m === 'jeep') return 'travel-planner/last-mile';
                return `travel-planner/${m || 'bus'}`;
            };

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap">
                        <h1 class="adm-page-title">
                            <i class="material-icons" style="color:var(--tug-primary);">directions_bus</i>
                            <span>Travel &amp; Transit</span>
                            <span class="tug-badge tug-badge-primary">${state.transitRows.length}</span>
                        </h1>
                    </div>
                    <div class="adm-head-actions">
                        <a href="#travel-planner/bus" class="tug-btn tug-btn-primary tug-btn-sm">
                            <i class="material-icons" style="font-size:16px;">add</i> Add
                        </a>
                    </div>
                </div>
                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap"><i class="material-icons">search</i><input type="text" id="tt-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search"></div>
                    <div class="adm-filter-pills">
                        ${[['all','All'],['bus','Bus'],['train','Train'],['flight','Flight'],['launch','Launch'],['local','Local']].map(([k, lbl]) => `
                            <button type="button" class="adm-filter-pill ${state.slotFilter === k ? 'active' : ''}" data-tt-f="${k}">${lbl}</button>
                        `).join('')}
                    </div>
                    <div class="adm-toolbar-right">
                        <span class="tug-badge tug-badge-success">${list.length} / ${state.transitRows.length}</span>
                        ${AdminApp.bulkBarHtml('transit_vehicles')}
                    </div>
                </div>
                <div class="tug-card">
                    ${list.length === 0 ? AdminApp.emptyState('directions_bus', 'No transit items match.') : `
                        <div class="tug-table-wrap">
                            <table class="tug-table adm-table">
                                <thead>
                                    <tr>
                                        <th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="transit_vehicles" aria-label="Select all"></th>
                                        <th>Vehicle</th>
                                        <th>Mode</th>
                                        <th>Route</th>
                                        <th>Fare</th>
                                        <th>Live</th>
                                        <th style="text-align:right;">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${list.map(v => `
                                        <tr>
                                            <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="transit_vehicles" value="${v.id}" aria-label="Select"></td>
                                            <td>
                                                <div style="display:flex;align-items:center;gap:10px;">
                                                    <img src="${AdminApp.esc(v.photo)}" class="adm-thumb" onerror="this.src='images/logo.png'">
                                                    <div>
                                                        <div class="adm-row-title">${AdminApp.esc(v.name)}</div>
                                                        <div class="adm-row-sub">${AdminApp.esc(v.operator || '')}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td><span class="tug-badge tug-badge-primary">${AdminApp.esc(String(v.modeType || '').toUpperCase())}</span></td>
                                            <td>${AdminApp.esc(v.from)} &rarr; ${AdminApp.esc(v.to)}<div class="adm-row-sub">${AdminApp.esc(v.depTime || '')}</div></td>
                                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(v.fare)}</td>
                                            <td><label class="adm-switch"><input type="checkbox" ${v.isActive ? 'checked' : ''} data-toggle-tt-veh="${v.id}"><span class="adm-switch-track"></span></label></td>
                                            <td>
                                                <div class="adm-actions-cell">
                                                    <a class="adm-icon-btn" href="preview.html?type=transit&id=${v.id}" target="_blank" title="Preview"><i class="material-icons">visibility</i></a>
                                                    <a class="adm-icon-btn" href="#${AdminApp.esc(modeToHash(String(v.modeType || '').toLowerCase()))}" title="Edit"><i class="material-icons">edit</i></a>
                                                    <button type="button" class="adm-icon-btn danger" data-del-tt-veh="${v.id}"><i class="material-icons">delete</i></button>
                                                </div>
                                            </td>
                                        </tr>`).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </div>
            `;
            document.getElementById('tt-search-inp').addEventListener('input', e => {
                state.search = e.target.value;
                this.paintTransit(container);
                const el = document.getElementById('tt-search-inp');
                if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
            });
            container.querySelectorAll('[data-tt-f]').forEach(b => b.addEventListener('click', () => { state.slotFilter = b.dataset.ttF; this.paintTransit(container); }));
            container.querySelectorAll('[data-toggle-tt-veh]').forEach(chk => chk.addEventListener('change', async () => {
                try { await API.toggleFleetStatus(chk.dataset.toggleTtVeh); PortalShell.toast('Status updated.', 'success'); }
                catch (err) { PortalShell.toast(err.message, 'error'); chk.checked = !chk.checked; }
            }));
            container.querySelectorAll('[data-del-tt-veh]').forEach(btn => btn.addEventListener('click', async () => {
                if (!confirm('Delete from all planners and packages?')) return;
                await API.deleteFleetVehicle(btn.dataset.delTtVeh);
                PortalShell.toast('Deleted across all synced modules.', 'success');
                await this.loadData();
            }));
            AdminApp.attachBulkTable({ container, resource: 'transit_vehicles', onDone: () => this.loadData() });
        },

        paintDestinations(container) {
            const q = state.search.trim().toLowerCase();
            const list = state.destRows.filter(d => {
                if (state.slotFilter === 'featured' && !d.is_featured) return false;
                if (state.slotFilter === 'domestic' && d.travel_type !== 'domestic' && d.country !== 'Bangladesh') return false;
                if (state.slotFilter === 'international' && (d.travel_type === 'domestic' || d.country === 'Bangladesh')) return false;
                if (!q) return true;
                return `${d.name_en} ${d.slug} ${d.city} ${d.country}`.toLowerCase().includes(q);
            });
            const d = state.draft || freshDraft('destinations');

            container.innerHTML = `
                <div class="adm-page-head">
                    <div class="adm-page-title-wrap"><h1 class="adm-page-title"><i class="material-icons" style="color:var(--tug-primary);">public</i><span>Destinations</span> <span class="tug-badge tug-badge-primary">${state.destRows.length}</span></h1></div>
                    <div class="adm-head-actions"><button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="dest-toggle-wiz"><i class="material-icons" style="font-size:16px;">${state.wizardOpen ? 'close' : 'add'}</i>${state.wizardOpen ? 'Close' : 'Add'}</button></div>
                </div>
                ${state.wizardOpen ? `
                    <div class="adm-wizard" id="dest-wizard">
                        <div class="adm-wizard-head"><div class="adm-step-bar"><button type="button" class="adm-step-pill ${state.wizardStep === 1 ? 'active' : 'done'}" data-dw-step="1">1. Destination</button><button type="button" class="adm-step-pill ${state.wizardStep === 2 ? 'active' : ''}" data-dw-step="2">2. Season &amp; Cost</button></div><span class="tug-badge">${state.editId ? 'Edit' : 'New'}</span></div>
                        ${state.wizardStep === 1 ? `
                            <div class="adm-form-2">
                                <div class="adm-field"><label class="adm-label">Place Name</label><input type="text" id="dd-name" class="tug-input" value="${AdminApp.esc(d.name_en)}"></div>
                                <div class="adm-field"><label class="adm-label">Slug</label><input type="text" id="dd-slug" class="tug-input" value="${AdminApp.esc(d.slug)}"></div>
                                <div class="adm-field"><label class="adm-label">District</label><input type="text" id="dd-city" class="tug-input" value="${AdminApp.esc(d.city)}"></div>
                                <div class="adm-field"><label class="adm-label">Country</label><input type="text" id="dd-country" class="tug-input" value="${AdminApp.esc(d.country)}"></div>
                            </div>` : `
                            <div class="adm-form-2">
                                <div class="adm-field"><label class="adm-label">Budget / Person</label><div class="adm-input-unit"><input type="number" id="dd-bdt" value="${d.price_bdt}"><span class="adm-unit-tag">BDT</span></div></div>
                                <div class="adm-field"><label class="adm-label">Ideal Stay</label><input type="text" id="dd-dur" class="tug-input" value="${AdminApp.esc(d.average_duration)}"></div>
                                <div class="adm-field"><label class="adm-label">Scope</label><select id="dd-tt" class="tug-select"><option value="domestic" ${d.travel_type === 'domestic' ? 'selected' : ''}>Domestic</option><option value="international" ${d.travel_type === 'international' ? 'selected' : ''}>International</option></select></div>
                                <div class="adm-field"><label class="adm-label">Featured</label><select id="dd-feat" class="tug-select"><option value="1" ${d.is_featured ? 'selected' : ''}>Yes</option><option value="0" ${!d.is_featured ? 'selected' : ''}>No</option></select></div>
                                <div class="adm-field adm-span-2"><label class="adm-label">Cover Photo</label>${AdminApp.uploadFieldHtml('dd-img', d.image_url)}</div>
                            </div>`}
                        <div class="adm-wizard-foot"><button type="button" class="tug-btn tug-btn-sm" id="dw-back">${state.wizardStep === 2 ? 'Back' : 'Cancel'}</button>${state.wizardStep === 1 ? `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="dw-next">Next</button>` : `<button type="button" class="tug-btn tug-btn-primary tug-btn-sm" id="dw-save">Save</button>`}</div>
                    </div>` : ''}
                <div class="adm-search-shell">
                    <div class="adm-search-input-wrap"><i class="material-icons">search</i><input type="text" id="dest-search-inp" value="${AdminApp.esc(state.search)}" aria-label="Search"></div>
                    <div class="adm-filter-pills">${['all', 'featured', 'domestic', 'international'].map(f => `<button type="button" class="adm-filter-pill ${state.slotFilter === f ? 'active' : ''}" data-dest-f="${f}">${f.charAt(0).toUpperCase() + f.slice(1)}</button>`).join('')}</div>
                    <div class="adm-toolbar-right"><span class="tug-badge tug-badge-primary">${list.length} / ${state.destRows.length}</span>${AdminApp.bulkBarHtml('destinations')}</div>
                </div>
                <div class="tug-card"><div class="tug-table-wrap"><table class="tug-table adm-table">
                    <thead><tr><th style="width:32px;"><input type="checkbox" class="adm-bulk-master" data-bulk-res="destinations" aria-label="Select all"></th><th>Place</th><th>Slug</th><th>Region</th><th>Start / Person</th><th>Status</th><th style="text-align:right;">Actions</th></tr></thead>
                    <tbody>${list.map(row => `
                        <tr>
                            <td><input type="checkbox" class="adm-bulk-row" data-bulk-res="destinations" value="${row.id}" aria-label="Select"></td>
                            <td><div style="display:flex;align-items:center;gap:10px;"><img src="${AdminApp.esc(row.image_url)}" class="adm-thumb" onerror="this.src='images/logo.png'"><div class="adm-row-title">${AdminApp.esc(row.name_en)}</div></div></td>
                            <td class="tug-mono">${AdminApp.esc(row.slug || '')}</td>
                            <td>${AdminApp.esc(row.city || '')}, ${AdminApp.esc(row.country || 'Bangladesh')}</td>
                            <td class="tug-mono" style="font-weight:700;">${AdminApp.fmtTaka(row.price_bdt)}</td>
                            <td>${AdminApp.badge(row.status || 'active')}</td>
                            <td><div class="adm-actions-cell"><a class="adm-icon-btn" href="preview.html?type=destination&id=${row.id}" target="_blank" title="Preview"><i class="material-icons">visibility</i></a><button type="button" class="adm-icon-btn" data-edit-dest="${row.id}"><i class="material-icons">edit</i></button><button type="button" class="adm-icon-btn danger" data-del-dest="${row.id}"><i class="material-icons">delete</i></button></div></td>
                        </tr>`).join('')}</tbody>
                </table></div></div>
            `;
            const syncDest = () => {
                const g = id => document.getElementById(id);
                if (g('dd-name')) state.draft.name_en = g('dd-name').value.trim();
                if (g('dd-slug')) state.draft.slug = g('dd-slug').value.trim();
                if (g('dd-city')) state.draft.city = g('dd-city').value.trim();
                if (g('dd-country')) state.draft.country = g('dd-country').value.trim();
                if (g('dd-bdt')) state.draft.price_bdt = parseFloat(g('dd-bdt').value) || 0;
                if (g('dd-dur')) state.draft.average_duration = g('dd-dur').value.trim();
                if (g('dd-tt')) state.draft.travel_type = g('dd-tt').value;
                if (g('dd-feat')) state.draft.is_featured = parseInt(g('dd-feat').value, 10);
                if (g('dd-img')) state.draft.image_url = g('dd-img').value.trim();
            };
            document.getElementById('dest-toggle-wiz').addEventListener('click', () => { state.wizardOpen = !state.wizardOpen; state.wizardStep = 1; state.editId = null; state.draft = freshDraft('destinations'); this.paint(); });
            if (state.wizardOpen) {
                const dw = document.getElementById('dest-wizard'); if (dw) AdminApp.bindUploadFields(dw);
                container.querySelectorAll('[data-dw-step]').forEach(b => b.addEventListener('click', () => { syncDest(); state.wizardStep = parseInt(b.dataset.dwStep, 10); this.paint(); }));
                document.getElementById('dw-back').addEventListener('click', () => { syncDest(); if (state.wizardStep === 2) { state.wizardStep = 1; this.paint(); } else { state.wizardOpen = false; state.editId = null; this.paint(); } });
                const nxt = document.getElementById('dw-next'); if (nxt) nxt.addEventListener('click', () => { syncDest(); if (!state.draft.name_en) return PortalShell.toast('Name required.', 'warn'); state.wizardStep = 2; this.paint(); });
                const sv = document.getElementById('dw-save'); if (sv) sv.addEventListener('click', async () => { syncDest(); const payload = { ...state.draft, status: 'active', is_active: 1 }; try { if (state.editId) await API.updateResource('destinations', state.editId, payload); else await API.createResource('destinations', payload); PortalShell.toast('Saved.', 'success'); state.wizardOpen = false; state.editId = null; await this.loadData(); } catch (err) { PortalShell.toast(err.message, 'error'); } });
            }
            document.getElementById('dest-search-inp').addEventListener('input', e => { state.search = e.target.value; this.paint(); const el = document.getElementById('dest-search-inp'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });
            container.querySelectorAll('[data-dest-f]').forEach(b => b.addEventListener('click', () => { state.slotFilter = b.dataset.destF; this.paint(); }));
            container.querySelectorAll('[data-edit-dest]').forEach(btn => btn.addEventListener('click', () => {
                const r = state.destRows.find(x => String(x.id) === btn.dataset.editDest); if (!r) return;
                state.editId = r.id; state.wizardOpen = true; state.wizardStep = 1;
                state.draft = { name_en: r.name_en || '', slug: r.slug || '', city: r.city || '', country: r.country || 'Bangladesh', travel_type: r.travel_type || 'domestic', price_bdt: parseFloat(r.price_bdt) || 4500, average_duration: r.average_duration || '3 Days 2 Nights', is_featured: r.is_featured ? 1 : 0, image_url: r.image_url || 'images/subcategories/sub_att_beaches.png' };
                this.paint(); window.scrollTo({ top: 0, behavior: 'smooth' });
            }));
            container.querySelectorAll('[data-del-dest]').forEach(btn => btn.addEventListener('click', async () => { if (!confirm('Delete?')) return; await API.deleteResource('destinations', btn.dataset.delDest); await this.loadData(); }));
            AdminApp.attachBulkTable({ container, resource: 'destinations', onDone: () => this.loadData() });
        }
    };

    AdminApp.registerModule('tour-planner', TourPlannerView);
})();
