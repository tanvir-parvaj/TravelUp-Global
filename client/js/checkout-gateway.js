/**
 * TravelUp Global — Shared Payment Gateway Checkout & Toast UI
 * Replaces blocking browser alert() dialogs with crisp floating toasts,
 * SSLCommerz / bKash / Nagad checkout modal, and printable e-voucher confirmation.
 */
(function () {
    'use strict';

    function ensureStyle() {
        if (document.getElementById('tug-pay-style')) return;
        const st = document.createElement('style');
        st.id = 'tug-pay-style';
        st.textContent = `
            #tug-toast-stack{position:fixed;right:20px;bottom:20px;z-index:99999;display:flex;flex-direction:column;gap:8px;max-width:360px;}
            .tug-toast-item{padding:11px 16px;border-radius:11px;font-family:Inter,system-ui,sans-serif;font-size:13px;font-weight:600;color:#fff;box-shadow:0 12px 28px rgba(15,23,42,.22);display:flex;align-items:center;gap:9px;animation:tugSlideIn .18s ease-out;}
            .tug-toast-info{background:#1e293b;} .tug-toast-success{background:#059669;} .tug-toast-warn{background:#d97706;} .tug-toast-error{background:#dc2626;}
            @keyframes tugSlideIn{from{opacity:0;transform:translateY(10px);}to{opacity:1;transform:none;}}
            .tug-pay-backdrop{position:fixed;inset:0;background:rgba(15,23,42,.62);backdrop-filter:blur(4px);z-index:99998;display:none;align-items:center;justify-content:center;padding:16px;}
            .tug-pay-backdrop.open{display:flex;}
            .tug-pay-card{width:100%;max-width:440px;background:#fff;color:#0f172a;border-radius:16px;box-shadow:0 24px 60px rgba(15,23,42,.28);overflow:hidden;font-family:Inter,system-ui,sans-serif;}
            .tug-pay-head{background:linear-gradient(135deg,#3d1698 0%,#290d6c 100%);color:#fff;padding:18px 20px;display:flex;align-items:center;justify-content:space-between;}
            .tug-pay-body{padding:20px;}
            .tug-pay-methods{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:14px 0;}
            .tug-pay-opt{border:1.5px solid #e2e8f0;border-radius:10px;padding:10px 8px;text-align:center;font-weight:700;font-size:12px;cursor:pointer;background:#f8fafc;transition:.15s;}
            .tug-pay-opt.active{border-color:#40189d;background:#f5f3ff;color:#40189d;}
            .tug-pay-sum{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;font-size:12.5px;display:flex;flex-direction:column;gap:5px;margin-bottom:16px;}
            .tug-pay-row{display:flex;justify-content:space-between;gap:10px;}
            .tug-pay-foot{display:flex;gap:10px;justify-content:flex-end;}
            .tug-pay-btn{border:none;border-radius:9px;padding:10px 16px;font-weight:700;font-size:13px;cursor:pointer;}
            .tug-pay-btn-sec{background:#e2e8f0;color:#334155;}
            .tug-pay-btn-pri{background:#40189d;color:#fff;flex:1;}
            .tug-pay-btn-pri:disabled{opacity:.6;cursor:wait;}
        `;
        document.head.appendChild(st);
    }

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    const TravelUpPay = {
        toast(msg, type = 'info', ms = 3800) {
            ensureStyle();
            let stack = document.getElementById('tug-toast-stack');
            if (!stack) {
                stack = document.createElement('div');
                stack.id = 'tug-toast-stack';
                document.body.appendChild(stack);
            }
            const item = document.createElement('div');
            item.className = `tug-toast-item tug-toast-${type}`;
            item.textContent = msg;
            stack.appendChild(item);
            setTimeout(() => { item.remove(); }, ms);
        },

        openGatewayModal({ gatewayRef, entityRef, amountBdt, title = 'Checkout', subtitle = '', defaultMethod = 'bKash', onVerified }) {
            ensureStyle();
            let bd = document.getElementById('tug-pay-modal');
            if (!bd) {
                bd = document.createElement('div');
                bd.id = 'tug-pay-modal';
                bd.className = 'tug-pay-backdrop';
                document.body.appendChild(bd);
            }
            let selectedMethod = defaultMethod || 'bKash';

            bd.innerHTML = `
                <div class="tug-pay-card">
                    <div class="tug-pay-head">
                        <div>
                            <div style="font-size:15px;font-weight:800;">${esc(title)}</div>
                            ${subtitle ? `<div style="font-size:12px;opacity:.85;margin-top:2px;">${esc(subtitle)}</div>` : ''}
                        </div>
                        <button type="button" id="tug-pay-close" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer;">&times;</button>
                    </div>
                    <div class="tug-pay-body">
                        <div class="tug-pay-sum">
                            <div class="tug-pay-row"><span>Ref</span><strong style="font-family:monospace;">${esc(entityRef)}</strong></div>
                            <div class="tug-pay-row"><span>Gateway TX</span><strong style="font-family:monospace;">${esc(gatewayRef)}</strong></div>
                            <div class="tug-pay-row" style="border-top:1px dashed #cbd5e1;padding-top:6px;margin-top:4px;">
                                <span>Payable Total</span><strong style="color:#40189d;font-size:15px;">BDT ${Number(amountBdt || 0).toLocaleString()}</strong>
                            </div>
                        </div>
                        <div style="font-size:12px;font-weight:700;color:#475569;">Payment Method</div>
                        <div class="tug-pay-methods">
                            ${['bKash', 'Nagad', 'SSLCommerz'].map(m => `
                                <button type="button" class="tug-pay-opt ${m === selectedMethod ? 'active' : ''}" data-pay-opt="${m}">${m}</button>
                            `).join('')}
                        </div>
                        <div class="tug-pay-foot">
                            <button type="button" class="tug-pay-btn tug-pay-btn-sec" id="tug-pay-cancel">Later</button>
                            <button type="button" class="tug-pay-btn tug-pay-btn-pri" id="tug-pay-confirm">Pay &amp; Verify</button>
                        </div>
                    </div>
                </div>
            `;

            const close = () => bd.classList.remove('open');
            bd.querySelector('#tug-pay-close').onclick = close;
            bd.querySelector('#tug-pay-cancel').onclick = close;
            bd.querySelectorAll('[data-pay-opt]').forEach(btn => {
                btn.onclick = () => {
                    selectedMethod = btn.dataset.payOpt;
                    bd.querySelectorAll('[data-pay-opt]').forEach(b => b.classList.toggle('active', b === btn));
                };
            });

            bd.querySelector('#tug-pay-confirm').onclick = async () => {
                const btn = bd.querySelector('#tug-pay-confirm');
                btn.disabled = true;
                btn.textContent = 'Verifying...';
                try {
                    const res = await API.verifyPayment({ gateway_ref: gatewayRef, method: selectedMethod });
                    close();
                    TravelUpPay.toast(`Confirmed (${entityRef}) via ${selectedMethod}`, 'success', 4800);
                    if (typeof onVerified === 'function') await onVerified(res, selectedMethod);
                } catch (err) {
                    TravelUpPay.toast(err.message || 'Verification failed', 'error');
                    btn.disabled = false;
                    btn.textContent = 'Pay & Verify';
                }
            };

            bd.classList.add('open');
        },

        openVoucherModal({ ref, title, lines = [] }) {
            ensureStyle();
            let bd = document.getElementById('tug-pay-modal');
            if (!bd) {
                bd = document.createElement('div');
                bd.id = 'tug-pay-modal';
                bd.className = 'tug-pay-backdrop';
                document.body.appendChild(bd);
            }
            bd.innerHTML = `
                <div class="tug-pay-card">
                    <div class="tug-pay-head">
                        <div>
                            <div style="font-size:15px;font-weight:800;">${esc(title)}</div>
                            <div style="font-size:12px;opacity:.9;font-family:monospace;">${esc(ref)}</div>
                        </div>
                        <button type="button" id="tug-pay-close" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer;">&times;</button>
                    </div>
                    <div class="tug-pay-body">
                        <div class="tug-pay-sum">
                            ${lines.map(([k, v]) => `<div class="tug-pay-row"><span>${esc(k)}</span><strong>${esc(v)}</strong></div>`).join('')}
                        </div>
                        <div class="tug-pay-foot">
                            <button type="button" class="tug-pay-btn tug-pay-btn-sec" id="tug-v-print">Print</button>
                            <button type="button" class="tug-pay-btn tug-pay-btn-pri" id="tug-v-ok">Done</button>
                        </div>
                    </div>
                </div>
            `;
            bd.querySelector('#tug-pay-close').onclick = () => bd.classList.remove('open');
            bd.querySelector('#tug-v-ok').onclick = () => bd.classList.remove('open');
            bd.querySelector('#tug-v-print').onclick = () => window.print();
            bd.classList.add('open');
        }
    };

    window.TravelUpPay = TravelUpPay;
})();
