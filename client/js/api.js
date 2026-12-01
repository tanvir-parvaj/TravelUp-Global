/**
 * TravelUp Global - Unified API Helper Client (v3.0)
 * Dynamic origin resolution + JWT expiration handling + 8-Domain/Partner/Corporate bindings
 */
(function () {
    function resolveBaseUrl() {
        const override = localStorage.getItem('travelup_api_base');
        if (override && /^https?:\/\//i.test(override)) return override.replace(/\/+$/, '');

        const { protocol, hostname, port, origin } = window.location;
        if (protocol === 'file:') return 'http://localhost:5000';
        // When served directly from Express or reverse proxy (anything except Live Server ports)
        if (!['5500', '5501', '5502', '3000', '5173'].includes(port) && origin && origin !== 'null') {
            return origin.replace(/\/+$/, '');
        }
        return `http://${hostname || 'localhost'}:5000`;
    }

    const API = {
        BASE_URL: resolveBaseUrl(),

        isOfflinePreviewMode() {
            const urlParams = new URLSearchParams(window.location.search);
            const explicitPreview = urlParams.get('preview') === 'demo';
            const isGithubPages = window.location.hostname.endsWith('.github.io');
            return isGithubPages || explicitPreview;
        },

        getToken() {
            return localStorage.getItem('travelup_token') || localStorage.getItem('travelup_admin_token');
        },

        getHeaders(extra = {}) {
            const headers = { 'Content-Type': 'application/json', ...extra };
            const token = this.getToken();
            if (token) headers['Authorization'] = `Bearer ${token}`;
            return headers;
        },

        async request(endpoint, options = {}) {
            const url = `${this.BASE_URL}${endpoint}`;
            const isFormData = (typeof FormData !== 'undefined') && (options.body instanceof FormData);
            const defaultHeaders = isFormData ? {} : { 'Content-Type': 'application/json' };
            const token = this.getToken();
            if (token) defaultHeaders['Authorization'] = `Bearer ${token}`;

            const config = {
                ...options,
                headers: { ...defaultHeaders, ...(options.headers || {}) }
            };

            try {
                const response = await fetch(url, config);
                const text = await response.text();
                let data = {};
                try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }

                if (response.status === 401 && !endpoint.startsWith('/api/auth/login') && !endpoint.startsWith('/api/auth/pin-login')) {
                    window.dispatchEvent(new CustomEvent('tug:unauthorized', { detail: { endpoint, data } }));
                }

                if (!response.ok) {
                    const err = new Error(data.message || `Request failed (${response.status})`);
                    err.status = response.status;
                    err.data = data;
                    throw err;
                }
                return data;
            } catch (error) {
                console.error(`API Error [${endpoint}]:`, error);
                throw error;
            }
        },

        // ---------------- Auth & Security ----------------
        login(email, password, portal) {
            return this.request('/api/auth/login', {
                method: 'POST',
                body: JSON.stringify({ email, password, portal })
            });
        },
        pinLogin(email, pin, portal = 'admin') {
            return this.request('/api/auth/pin-login', {
                method: 'POST',
                body: JSON.stringify({ email, pin, portal })
            });
        },
        register(payload) {
            return this.request('/api/auth/register', {
                method: 'POST',
                body: JSON.stringify(payload)
            });
        },
        getProfile() {
            return this.request('/api/auth/profile');
        },
        updateProfile(payload) {
            return this.request('/api/auth/profile', {
                method: 'PUT',
                body: JSON.stringify(payload)
            });
        },
        changePassword(current_password, new_password) {
            return this.request('/api/auth/change-password', {
                method: 'POST',
                body: JSON.stringify({ current_password, new_password })
            });
        },
        setSecurityPin(pin, current_password) {
            return this.request('/api/auth/pin', {
                method: 'PUT',
                body: JSON.stringify({ pin, current_password })
            });
        },
        logoutAllDevices() {
            return this.request('/api/auth/logout-all', { method: 'POST' });
        },
        forgotPassword(email) {
            return this.request('/api/auth/forgot-password', {
                method: 'POST',
                body: JSON.stringify({ email })
            });
        },
        resetPassword(email, otp, new_password) {
            return this.request('/api/auth/reset-password', {
                method: 'POST',
                body: JSON.stringify({ email, otp, new_password })
            });
        },

        // ---------------- Catalog & Fleet (Unified 8 Domains) ----------------
        getDomains() { return this.request('/api/catalog/domains'); },
        upsertDomain(payload) {
            return this.request('/api/catalog/domains', { method: 'POST', body: JSON.stringify(payload) });
        },
        getOperators(params = {}) {
            const qs = new URLSearchParams(params).toString();
            return this.request(`/api/catalog/operators${qs ? '?' + qs : ''}`);
        },
        createOperator(payload) {
            return this.request('/api/catalog/operators', { method: 'POST', body: JSON.stringify(payload) });
        },
        updateOperator(id, payload) {
            return this.request(`/api/catalog/operators/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        },
        deleteOperator(id) {
            return this.request(`/api/catalog/operators/${id}`, { method: 'DELETE' });
        },
        updateOperatorStatus(id, payload) {
            return this.request(`/api/catalog/operators/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) });
        },
        getFleet(params = {}) {
            const qs = new URLSearchParams(params).toString();
            return this.request(`/api/catalog/fleet${qs ? '?' + qs : ''}`);
        },
        createFleetVehicle(payload) {
            return this.request('/api/catalog/fleet', { method: 'POST', body: JSON.stringify(payload) });
        },
        updateFleetVehicle(id, payload) {
            return this.request(`/api/catalog/fleet/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        },
        toggleFleetStatus(id) {
            return this.request(`/api/catalog/fleet/${id}/status`, { method: 'PATCH' });
        },
        deleteFleetVehicle(id) {
            return this.request(`/api/catalog/fleet/${id}`, { method: 'DELETE' });
        },
        getPreviewItem(type, id) {
            return this.request(`/api/catalog/preview/${encodeURIComponent(type)}/${encodeURIComponent(id)}`);
        },
        savePreviewDesign(type, id, design) {
            return this.request(`/api/catalog/preview/${encodeURIComponent(type)}/${encodeURIComponent(id)}/design`, {
                method: 'PUT',
                body: JSON.stringify(design)
            });
        },

        // ---------------- Partner Operator Portal ----------------
        getPartnerOverview() { return this.request('/api/partner/overview'); },
        getPartnerVehicles() { return this.request('/api/partner/vehicles'); },
        getPartnerInventory() { return this.request('/api/partner/inventory'); },
        createPartnerInventory(payload) {
            return this.request('/api/partner/inventory', { method: 'POST', body: JSON.stringify(payload) });
        },
        deletePartnerInventory(id) {
            return this.request(`/api/partner/inventory/${id}`, { method: 'DELETE' });
        },
        getPartnerBookings() { return this.request('/api/partner/bookings'); },
        verifyBoardingTicket(trip_code) {
            return this.request('/api/partner/verify-ticket', { method: 'POST', body: JSON.stringify({ trip_code }) });
        },

        // ---------------- Destinations, Packages & Planners ----------------
        getDestinations(params = {}) {
            const qs = new URLSearchParams(params).toString();
            return this.request(`/api/destinations${qs ? '?' + qs : ''}`);
        },
        getDestination(id) { return this.request(`/api/destinations/${id}`); },
        getHotels(destinationId, params = {}) {
            const qs = new URLSearchParams(params).toString();
            return this.request(`/api/destinations/${destinationId}/hotels${qs ? '?' + qs : ''}`);
        },
        getPackages() { return this.request('/api/packages'); },
        getPackage(id) { return this.request(`/api/packages/${id}`); },
        validateCoupon(code, amount = 0) {
            const qs = new URLSearchParams({ code, amount }).toString();
            return this.request(`/api/packages/coupons/validate?${qs}`);
        },
        calculateTrip(payload) {
            return this.request('/api/trip-builder/calculate', { method: 'POST', body: JSON.stringify(payload) });
        },
        getInventory() { return this.request('/api/trip-builder/inventory'); },
        saveCustomTrip(payload) {
            return this.request('/api/tour-planner/save-trip', { method: 'POST', body: JSON.stringify(payload) });
        },
        getMyTrips() { return this.request('/api/tour-planner/my-trips'); },
        holdSeat(payload) {
            return this.request('/api/tour-planner/hold-seat', { method: 'POST', body: JSON.stringify(payload) });
        },
        getHeldSeats(params = {}) {
            const qs = new URLSearchParams(params).toString();
            return this.request(`/api/tour-planner/held-seats${qs ? '?' + qs : ''}`);
        },

        // ---------------- Bookings, Split Bill & Corporate B2B ----------------
        createBooking(payload) {
            return this.request('/api/bookings', { method: 'POST', body: JSON.stringify(payload) });
        },
        getUserBookings() { return this.request('/api/bookings/my-bookings'); },
        getSplitBill(ref) { return this.request(`/api/bookings/split/${encodeURIComponent(ref)}`); },
        paySplitShare(ref, payload) {
            return this.request(`/api/bookings/split/${encodeURIComponent(ref)}/pay`, { method: 'POST', body: JSON.stringify(payload) });
        },
        generateQuotation(payload) {
            return this.request('/api/quotations/generate', { method: 'POST', body: JSON.stringify(payload) });
        },
        getMyQuotations() { return this.request('/api/quotations/my-quotations'); },
        updateQuotationStatus(id, status) {
            return this.request(`/api/quotations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
        },

        // ---------------- Alerts & Admin ----------------
        getAlerts() { return this.request('/api/alerts'); },
        broadcastAlert(payload) {
            return this.request('/api/alerts/broadcast', { method: 'POST', body: JSON.stringify(payload) });
        },
        getAdminMetrics() { return this.request('/api/admin/metrics'); },
        getAdminAnalytics(range = '30d') {
            return this.request(`/api/admin/analytics?range=${encodeURIComponent(range)}`);
        },
        getStaffList() { return this.request('/api/admin/staff'); },
        inviteStaff(payload) {
            return this.request('/api/admin/staff/invite', { method: 'POST', body: JSON.stringify(payload) });
        },
        updateStaffRole(id, payload) {
            return this.request(`/api/admin/staff/${id}/role`, { method: 'PATCH', body: JSON.stringify(payload) });
        },
        generateInviteCode(payload) {
            return this.request('/api/admin/staff/generate-code', { method: 'POST', body: JSON.stringify(payload) });
        },
        getInviteCodes() { return this.request('/api/admin/staff/active-codes'); },
        revokeInviteCode(id) {
            return this.request(`/api/admin/staff/code/${id}`, { method: 'DELETE' });
        },
        getAuditLogs() { return this.request('/api/admin/audit-logs'); },
        getAdminBookings(params = {}) {
            const qs = new URLSearchParams(params).toString();
            return this.request(`/api/admin/bookings${qs ? '?' + qs : ''}`);
        },
        updateBookingStatus(id, status) {
            return this.request(`/api/admin/bookings/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
        },
        getAdminTrips() { return this.request('/api/admin/operations/trips'); },
        updateAdminTrip(id, payload) {
            return this.request(`/api/admin/operations/trips/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        },
        getAdminSplitBills() { return this.request('/api/admin/operations/split-bills'); },
        getAdminQuotations() { return this.request('/api/admin/operations/quotations'); },
        updateAdminQuotation(id, payload) {
            return this.request(`/api/admin/operations/quotations/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        },
        getAdminVisas() { return this.request('/api/admin/operations/visas'); },
        updateAdminVisa(id, payload) {
            return this.request(`/api/admin/operations/visas/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        },
        getAdminLeadsReviews() { return this.request('/api/admin/operations/leads-reviews'); },
        updateAdminLead(id, payload) {
            return this.request(`/api/admin/operations/leads/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        },
        deleteAdminReview(id) {
            return this.request(`/api/admin/operations/reviews/${id}`, { method: 'DELETE' });
        },
        getAdminAlerts() { return this.request('/api/admin/operations/alerts'); },
        toggleAdminAlert(id) {
            return this.request(`/api/admin/operations/alerts/${id}/toggle`, { method: 'PATCH' });
        },
        getFinanceTransactions() { return this.request('/api/admin/finance/transactions'); },
        updateFinancePayment(source, id, payload) {
            return this.request(`/api/admin/finance/${encodeURIComponent(source)}/${id}/payment`, { method: 'PATCH', body: JSON.stringify(payload) });
        },
        getInventoryComponents(params = {}) {
            const qs = new URLSearchParams(params).toString();
            return this.request(`/api/admin/inventory/components${qs ? '?' + qs : ''}`);
        },
        createInventoryComponent(payload) {
            return this.request('/api/admin/inventory/components', { method: 'POST', body: JSON.stringify(payload) });
        },
        updateInventoryComponent(id, payload) {
            return this.request(`/api/admin/inventory/components/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        },
        toggleInventoryComponent(id) {
            return this.request(`/api/admin/inventory/components/${id}/toggle`, { method: 'PATCH' });
        },
        deleteInventoryComponent(id) {
            return this.request(`/api/admin/inventory/components/${id}`, { method: 'DELETE' });
        },
        listResource(resource, params = {}) {
            const qs = new URLSearchParams(params).toString();
            return this.request(`/api/admin/resources/${encodeURIComponent(resource)}${qs ? '?' + qs : ''}`);
        },
        createResource(resource, payload) {
            return this.request(`/api/admin/resources/${encodeURIComponent(resource)}`, { method: 'POST', body: JSON.stringify(payload) });
        },
        updateResource(resource, id, payload) {
            return this.request(`/api/admin/resources/${encodeURIComponent(resource)}/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        },
        deleteResource(resource, id) {
            return this.request(`/api/admin/resources/${encodeURIComponent(resource)}/${id}`, { method: 'DELETE' });
        },
        getAdminPackages() { return this.request('/api/admin/packages'); },
        createAdminPackage(payload) {
            return this.request('/api/admin/packages', { method: 'POST', body: JSON.stringify(payload) });
        },
        updateAdminPackage(id, payload) {
            return this.request(`/api/admin/packages/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        },
        toggleAdminPackage(id) {
            return this.request(`/api/admin/packages/${id}/toggle`, { method: 'PATCH' });
        },
        deleteAdminPackage(id) {
            return this.request(`/api/admin/packages/${id}`, { method: 'DELETE' });
        },
        importFleetExcel(formData, preview = false) {
            return this.request(`/api/admin/transit/import-excel${preview ? '?preview=1' : ''}`, { method: 'POST', body: formData });
        },

        // ---------------- Payments, Wishlist, Blogs, Uploads & Bulk Ops ----------------
        initiatePayment(payload) {
            return this.request('/api/payments/initiate', { method: 'POST', body: JSON.stringify(payload) });
        },
        verifyPayment(payload) {
            return this.request('/api/payments/verify', { method: 'POST', body: JSON.stringify(payload) });
        },
        getPaymentStatus(gatewayRef) {
            return this.request(`/api/payments/status/${encodeURIComponent(gatewayRef)}`);
        },
        getWishlist() {
            return this.request('/api/bookings/wishlist');
        },
        toggleWishlist(payload) {
            return this.request('/api/bookings/wishlist', { method: 'POST', body: JSON.stringify(payload) });
        },
        getBlogs() {
            return this.request('/api/catalog/blogs');
        },
        uploadImage(formData, scope = 'admin') {
            const path = scope === 'partner' ? '/api/partner/upload' : '/api/admin/upload';
            return this.request(path, { method: 'POST', body: formData });
        },
        bulkDelete(resource, ids) {
            return this.request('/api/admin/bulk-delete', { method: 'POST', body: JSON.stringify({ resource, ids }) });
        },
        getDemoSummary() {
            return this.request('/api/admin/demo-summary');
        },
        purgeDemoData(resource = 'all') {
            return this.request('/api/admin/demo-purge', { method: 'POST', body: JSON.stringify({ resource }) });
        },
        getAdminEmailLogs() {
            return this.request('/api/admin/operations/email-logs');
        }
    };

    window.API = API;
})();
