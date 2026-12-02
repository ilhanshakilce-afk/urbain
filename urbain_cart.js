/* ==========================================================================
   URBAIN — Unified Persistent Shopping Bag, Express Checkout & Concierge Drawer
   Works identically across all 11 URBAIN storefront pages via localStorage.
   ========================================================================== */
(function () {
  'use strict';

  var BAG_STORAGE_KEY = 'urbain_shopping_bag_v1';
  var WHATSAPP_NUMBER = '8801774041984';

  function getRegistry() {
    if (typeof URBAIN_PRODUCTS_REGISTRY !== 'undefined' && URBAIN_PRODUCTS_REGISTRY) {
      return URBAIN_PRODUCTS_REGISTRY;
    }
    if (window.URBAIN_PRODUCTS_REGISTRY) return window.URBAIN_PRODUCTS_REGISTRY;
    return {};
  }

  function normalizeHandle(raw) {
    if (!raw) return null;
    var reg = getRegistry();
    var clean = String(raw).toLowerCase().trim().replace(/[^a-z0-9_-]/g, '');
    if (reg[clean]) return clean;
    if (typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[clean]) {
      return URBAIN_HANDLE_ALIASES[clean];
    }
    var stripped = clean.replace(/-/g, '');
    if (typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[stripped]) {
      return URBAIN_HANDLE_ALIASES[stripped];
    }
    return null;
  }

  function parsePriceNum(val) {
    if (typeof val === 'number' && !isNaN(val)) return val;
    var s = String(val || '').replace(/[^0-9.]/g, '');
    var n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  }

  function formatBDT(amount) {
    var num = Math.max(0, Math.round(Number(amount) || 0));
    return 'Tk ' + num.toLocaleString('en-US') + '.00 BDT';
  }

  function sanitizeAssetUrl(url) {
    var fallback = 'extracted_assets/urbain_store/images/backpack/img_01.jpg';
    if (!url || typeof url !== 'string') return fallback;
    var trimmed = url.trim();
    if (/^(?:javascript|vbscript|data):/i.test(trimmed)) return fallback;
    if (/^https:\/\//i.test(trimmed) || /^[a-z0-9._\/-]+$/i.test(trimmed)) return trimmed;
    return fallback;
  }

  function resolveCanonicalUnitPrice(handle, fallbackPrice) {
    var h = normalizeHandle(handle);
    var reg = getRegistry();
    var regItem = h ? reg[h] : null;
    if (regItem) {
      var cp = parsePriceNum(regItem.price_num || regItem.price);
      if (cp > 0) return cp;
    }
    return Math.max(0, parsePriceNum(fallbackPrice));
  }

  function loadBag() {
    try {
      var raw = localStorage.getItem(BAG_STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item) {
        return item && typeof item.title === 'string' && Number(item.qty) > 0;
      }).map(function (item) {
        var normHandle = normalizeHandle(item.handle);
        return {
          key: String(item.key || ''),
          handle: normHandle || String(item.handle || ''),
          title: item.title,
          color: item.color || 'Signature',
          priceNum: resolveCanonicalUnitPrice(normHandle || item.handle, item.priceNum),
          image: sanitizeAssetUrl(item.image),
          qty: Math.max(1, Math.min(20, parseInt(item.qty, 10) || 1))
        };
      });
    } catch (e) {
      return [];
    }
  }

  function saveBag(items) {
    try {
      localStorage.setItem(BAG_STORAGE_KEY, JSON.stringify(items));
    } catch (e) {}
    syncAllBadges(items);
  }

  function getTotalCount(items) {
    return items.reduce(function (sum, it) { return sum + (Number(it.qty) || 0); }, 0);
  }

  function getSubtotal(items) {
    return items.reduce(function (sum, it) { return sum + (parsePriceNum(it.priceNum) * (Number(it.qty) || 0)); }, 0);
  }

  function syncAllBadges(items) {
    var count = getTotalCount(items || loadBag());
    var badges = document.querySelectorAll('.cart-count, #cart-counter, #header-bag-count, #cart-count-badge, .bag-count-badge, .bag-badge, #prod-cart-count');
    for (var i = 0; i < badges.length; i++) {
      badges[i].textContent = String(count);
    }
  }

  function addItemToBag(payload) {
    var items = loadBag();
    var reg = getRegistry();
    var handle = normalizeHandle(payload && (payload.handle || payload.id));
    var regItem = handle ? reg[handle] : null;

    var title = (regItem && regItem.title) || (payload && payload.title) || 'URBAIN Piece';
    var priceNum = resolveCanonicalUnitPrice(handle, payload && (payload.priceNum || payload.price));
    var color = (payload && payload.color) || 'Signature';
    var rawImage = (payload && payload.image) || (regItem && regItem.images && regItem.images[0]) || '';
    var resolvedImage = (window.urbainAccount && typeof window.urbainAccount.resolveExactColorImage === 'function')
      ? window.urbainAccount.resolveExactColorImage(handle, color, rawImage)
      : rawImage;
    var image = sanitizeAssetUrl(resolvedImage);
    var qty = Math.max(1, Math.min(20, parseInt((payload && payload.qty) || 1, 10) || 1));
    var key = (handle || title.toLowerCase()) + '::' + color.toLowerCase();

    var found = false;
    for (var i = 0; i < items.length; i++) {
      if (items[i].key === key) {
        items[i].qty = Math.min(20, (Number(items[i].qty) || 0) + qty);
        found = true;
        break;
      }
    }
    if (!found) {
      items.push({
        key: key,
        handle: handle || '',
        title: title,
        color: color,
        priceNum: priceNum,
        image: image,
        qty: qty
      });
    }
    saveBag(items);
    if (!payload || !payload.skipDrawer) {
      showToast('Added "' + title + '" to your Shopping Bag');
      openBagDrawer();
    }
  }

  function updateItemQty(key, delta) {
    var items = loadBag();
    for (var i = 0; i < items.length; i++) {
      if (items[i].key === key) {
        var next = (Number(items[i].qty) || 1) + delta;
        if (next <= 0) {
          items.splice(i, 1);
        } else {
          items[i].qty = Math.min(20, next);
        }
        break;
      }
    }
    saveBag(items);
    renderBagBody();
  }

  function removeItem(key) {
    var items = loadBag().filter(function (it) { return it.key !== key; });
    saveBag(items);
    renderBagBody();
  }

  function injectStyles() {
    if (document.getElementById('urbain-bag-concierge-styles')) return;
    var style = document.createElement('style');
    style.id = 'urbain-bag-concierge-styles';
    style.textContent = [
      '/* Suppress legacy duplicate cart overlays */',
      '#cart-drawer-overlay { display: none !important; }',

      '.ub-backdrop {',
      '  position: fixed; inset: 0; z-index: 100010;',
      '  background: rgba(12, 16, 14, 0.48);',
      '  backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px);',
      '  opacity: 0; visibility: hidden; pointer-events: none;',
      '  transition: opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.28s;',
      '}',
      '.ub-backdrop.open { opacity: 1; visibility: visible; pointer-events: auto; }',

      '.ub-drawer {',
      '  position: fixed; top: 0; right: 0; bottom: 0; z-index: 100011;',
      '  width: min(460px, 100vw); height: 100%; height: 100dvh; background: #FFFFFF; color: #141414;',
      '  display: flex; flex-direction: column; overscroll-behavior: contain;',
      '  box-shadow: -12px 0 42px rgba(0, 0, 0, 0.18);',
      '  transform: translateX(100%);',
      '  transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);',
      '  font-family: "Plus Jakarta Sans", "Inter", -apple-system, BlinkMacSystemFont, sans-serif;',
      '}',
      '.ub-backdrop.open .ub-drawer { transform: translateX(0); }',

      '.ub-header {',
      '  display: flex; align-items: center; justify-content: space-between;',
      '  height: 60px; padding: 0 20px; border-bottom: 1px solid #EAEAEA; flex-shrink: 0;',
      '}',
      '.ub-title {',
      '  font-size: 0.88rem; font-weight: 700; letter-spacing: 0.14em;',
      '  text-transform: uppercase; color: #182B1F; margin: 0;',
      '}',
      '.ub-close-btn {',
      '  width: 34px; height: 34px; border: none; background: transparent;',
      '  color: #444; cursor: pointer; display: inline-flex; align-items: center;',
      '  justify-content: center; border-radius: 50%; transition: background 0.15s;',
      '}',
      '.ub-close-btn:hover { background: #F2F2F2; color: #111; }',

      '.ub-body {',
      '  flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 18px 20px 28px;',
      '}',

      '.ub-item {',
      '  display: grid; grid-template-columns: 76px 1fr; gap: 14px;',
      '  padding: 14px 0; border-bottom: 1px solid #EFEFEF; align-items: start;',
      '}',
      '.ub-item-img {',
      '  width: 76px; height: 92px; object-fit: cover; border-radius: 3px;',
      '  background: #F4F5F6; display: block;',
      '}',
      '.ub-item-head {',
      '  display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;',
      '}',
      '.ub-item-title {',
      '  font-size: 0.9rem; font-weight: 600; color: #141414; text-decoration: none;',
      '  line-height: 1.3;',
      '}',
      '.ub-item-title:hover { text-decoration: underline; }',
      '.ub-remove-btn {',
      '  border: none; background: none; color: #888; font-size: 0.75rem;',
      '  cursor: pointer; padding: 2px 4px; font-family: inherit;',
      '}',
      '.ub-remove-btn:hover { color: #B91C1C; text-decoration: underline; }',
      '.ub-item-meta { font-size: 0.78rem; color: #666; margin: 3px 0 8px; }',
      '.ub-item-foot {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 10px;',
      '}',
      '.ub-qty-box {',
      '  display: inline-flex; align-items: center; border: 1px solid #DCDCDC; border-radius: 3px;',
      '}',
      '.ub-qty-btn {',
      '  width: 28px; height: 28px; border: none; background: transparent;',
      '  color: #141414; font-size: 0.95rem; cursor: pointer; display: inline-flex;',
      '  align-items: center; justify-content: center;',
      '}',
      '.ub-qty-btn:hover { background: #F4F4F4; }',
      '.ub-qty-val {',
      '  min-width: 26px; text-align: center; font-size: 0.82rem; font-weight: 600;',
      '}',
      '.ub-item-price { font-size: 0.86rem; font-weight: 600; color: #182B1F; }',

      '.ub-footer {',
      '  border-top: 1px solid #EFEFEF; padding: 14px 16px max(18px, calc(12px + env(safe-area-inset-bottom)));',
      '  background: #FFFFFF; flex-shrink: 0;',
      '}',
      '.ub-rec-wrap { margin-bottom: 12px; }',
      '.ub-rec-toggle {',
      '  width: 100%; display: flex; align-items: center; justify-content: space-between;',
      '  background: #F5F5F4; border: none; border-radius: 14px; padding: 10px 14px;',
      '  cursor: pointer; font-family: inherit; color: #141414; margin-bottom: 10px;',
      '  transition: background 0.16s ease;',
      '}',
      '.ub-rec-toggle:hover { background: #ECECE9; }',
      '.ub-rec-heading {',
      '  font-size: 0.78rem; font-weight: 700; letter-spacing: 0.06em;',
      '  text-transform: uppercase; color: #1A1A1A; display: inline-flex; align-items: flex-start; gap: 4px;',
      '}',
      '.ub-rec-count { font-size: 0.62rem; font-weight: 600; color: #555555; line-height: 1; }',
      '.ub-rec-chevron {',
      '  width: 28px; height: 28px; border-radius: 50%; background: #FFFFFF;',
      '  color: #141414; display: inline-flex; align-items: center; justify-content: center;',
      '  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.07); transition: transform 0.24s ease;',
      '  flex-shrink: 0;',
      '}',
      '.ub-rec-toggle.is-collapsed .ub-rec-chevron { transform: rotate(180deg); }',
      '.ub-rec-toggle.is-collapsed { margin-bottom: 0; }',
      '.ub-rec-panel {',
      '  overflow: hidden; max-height: 220px; opacity: 1;',
      '  transition: max-height 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease;',
      '}',
      '.ub-rec-panel.is-collapsed { max-height: 0; opacity: 0; }',
      '.ub-rec-track {',
      '  display: flex; gap: 8px; overflow-x: auto; scroll-snap-type: x proximity;',
      '  scrollbar-width: none; padding: 2px 2px 4px; overscroll-behavior-x: contain;',
      '}',
      '.ub-rec-track::-webkit-scrollbar { display: none; }',
      '.ub-rec-card {',
      '  flex: 0 0 calc((100% - 24px) / 3.75); min-width: 92px; max-width: 112px;',
      '  text-decoration: none; color: #141414; display: flex; flex-direction: column;',
      '  scroll-snap-align: start;',
      '}',
      '.ub-rec-thumb {',
      '  width: 100%; aspect-ratio: 4 / 5; background: #EFEFED; border-radius: 10px;',
      '  overflow: hidden; margin-bottom: 6px; display: block;',
      '}',
      '.ub-rec-thumb img {',
      '  width: 100%; height: 100%; object-fit: cover; display: block;',
      '  transition: transform 0.28s ease;',
      '}',
      '.ub-rec-card:hover .ub-rec-thumb img { transform: scale(1.04); }',
      '.ub-rec-title {',
      '  font-size: 0.74rem; font-weight: 600; color: #141414; line-height: 1.25;',
      '  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 2px;',
      '}',
      '.ub-rec-price {',
      '  font-size: 0.72rem; font-weight: 500; color: #333333; font-variant-numeric: tabular-nums;',
      '}',
      '.ub-sub-card {',
      '  background: #F5F5F4; border-radius: 16px; padding: 16px 18px; margin-bottom: 12px;',
      '}',
      '.ub-subtotal-row {',
      '  display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;',
      '  margin-bottom: 10px;',
      '}',
      '.ub-subtotal-label {',
      '  font-size: 1.55rem; font-weight: 500; color: #111111; letter-spacing: -0.02em;',
      '  line-height: 1.1; display: block;',
      '}',
      '.ub-sub-items-count {',
      '  font-size: 0.82rem; font-weight: 400; color: #555555; margin-top: 3px; display: block;',
      '}',
      '.ub-subtotal-val {',
      '  background: #EFE75A; color: #111111; font-weight: 700; font-size: 1.05rem;',
      '  padding: 4px 10px; border-radius: 4px; font-variant-numeric: tabular-nums;',
      '  white-space: nowrap; line-height: 1.25;',
      '}',
      '.ub-note { font-size: 0.82rem; color: #333333; margin: 0; line-height: 1.4; }',

      '.ub-checkout-form { display: flex; flex-direction: column; gap: 9px; margin-bottom: 12px; }',
      '.ub-field {',
      '  width: 100%; box-sizing: border-box; padding: 10px 12px;',
      '  border: 1px solid #D8D8D8; border-radius: 4px; font-size: 0.85rem;',
      '  font-family: inherit; color: #141414; background: #FFFFFF;',
      '}',
      '.ub-field:focus { outline: none; border-color: #182B1F; }',
      '.ub-err { font-size: 0.76rem; color: #B91C1C; margin: 0; min-height: 16px; }',

      '.ub-primary-btn {',
      '  width: 100%; height: 60px; padding: 0 24px; border: none; border-radius: 999px;',
      '  background: #000000; color: #FFFFFF; font-size: 0.84rem; font-weight: 600;',
      '  letter-spacing: 0.14em; text-transform: uppercase; cursor: pointer;',
      '  font-family: inherit; transition: opacity 0.2s;',
      '}',
      '.ub-primary-btn:hover { opacity: 0.9; }',
      '.ub-secondary-btn {',
      '  width: 100%; padding: 11px 16px; border: 1px solid #182B1F; border-radius: 3px;',
      '  background: transparent; color: #182B1F; font-size: 0.78rem; font-weight: 600;',
      '  letter-spacing: 0.1em; text-transform: uppercase; cursor: pointer;',
      '  font-family: inherit; text-decoration: none; display: inline-block; text-align: center;',
      '  box-sizing: border-box; margin-top: 8px;',
      '}',

      '.ub-empty { text-align: center; padding: 56px 16px; }',
      '.ub-empty-h { font-size: 1rem; font-weight: 600; color: #182B1F; margin: 0 0 8px; }',
      '.ub-empty-p { font-size: 0.84rem; color: #666; margin: 0 0 20px; line-height: 1.5; }',

      '.ub-concierge-card {',
      '  border: 1px solid #E8E8E8; border-radius: 6px; padding: 16px;',
      '  margin-bottom: 14px; background: #FAFAFA;',
      '}',
      '.ub-concierge-label {',
      '  font-size: 0.72rem; font-weight: 700; letter-spacing: 0.14em;',
      '  text-transform: uppercase; color: #8B7355; margin: 0 0 6px;',
      '}',
      '.ub-concierge-text { font-size: 0.88rem; color: #1C1D1F; margin: 0; line-height: 1.55; }',
      '.ub-concierge-link {',
      '  display: flex; align-items: center; justify-content: space-between;',
      '  padding: 13px 15px; border: 1px solid #E5E5E5; border-radius: 5px;',
      '  text-decoration: none; color: #141414; font-size: 0.86rem; font-weight: 600;',
      '  margin-bottom: 10px; transition: border-color 0.2s, background 0.2s;',
      '}',
      '.ub-concierge-link:hover { border-color: #182B1F; background: #F7F9F7; }',
      '.ub-chat-shield {',
      '  background: #F1F6F2; border: 1px solid #C6DEC9; color: #182B1F;',
      '  border-radius: 5px; padding: 10px 12px; font-size: 0.78rem; line-height: 1.45;',
      '  margin-bottom: 10px; font-weight: 600;',
      '}',
      '.ub-chat-log {',
      '  display: flex; flex-direction: column; gap: 10px; padding: 12px;',
      '  min-height: 210px; max-height: 310px; overflow-y: auto; overscroll-behavior: contain;',
      '  background: #F8F7F4; border: 1px solid #E5E4DE; border-radius: 6px; margin-bottom: 10px;',
      '}',
      '.ub-chat-msg {',
      '  padding: 10px 12px; border-radius: 6px; font-size: 0.85rem; line-height: 1.5;',
      '  white-space: pre-wrap; word-break: break-word; max-width: 92%;',
      '}',
      '.ub-chat-msg.user { align-self: flex-end; background: #182B1F; color: #FFFFFF; }',
      '.ub-chat-msg.bot { align-self: flex-start; background: #FFFFFF; color: #1C1D1F; border: 1px solid #E4E3DD; }',
      '.ub-chat-msg.flagged { align-self: flex-start; background: #FEF6EE; color: #9A3412; border: 1px solid #F9DBAF; }',
      '.ub-chat-links { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }',
      '.ub-chat-link-chip {',
      '  display: inline-flex; align-items: center; padding: 5px 10px; border-radius: 999px;',
      '  border: 1px solid #182B1F; color: #182B1F; background: #FFFFFF; text-decoration: none;',
      '  font-size: 0.76rem; font-weight: 700;',
      '}',
      '.ub-chat-quick-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }',
      '.ub-chat-quick-btn {',
      '  border: 1px solid #DAD8D0; background: #FFFFFF; color: #182B1F;',
      '  border-radius: 999px; padding: 6px 10px; font-size: 0.74rem; font-weight: 600;',
      '  cursor: pointer; font-family: inherit;',
      '}',
      '.ub-chat-form { display: flex; gap: 8px; margin-bottom: 16px; position: relative; }',
      '.ub-chat-input {',
      '  flex: 1; min-width: 0; height: 44px; padding: 0 12px; border: 1.5px solid #D5D3CA;',
      '  border-radius: 5px; font-family: inherit; font-size: 16px; color: #141414;',
      '}',
      '.ub-chat-send-btn {',
      '  height: 44px; padding: 0 16px; border: none; border-radius: 5px;',
      '  background: #182B1F; color: #FFFFFF; font-family: inherit;',
      '  font-size: 0.78rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; cursor: pointer;',
      '}',
      '.ub-chat-send-btn:disabled { opacity: 0.6; cursor: wait; }',
      '.ub-concierge-fab {',
      '  position: fixed; right: 18px; bottom: max(18px, env(safe-area-inset-bottom)); z-index: 99940;',
      '  height: 44px; padding: 0 16px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.22);',
      '  background: #182B1F; color: #FFFFFF; font-family: "Plus Jakarta Sans", sans-serif;',
      '  font-size: 0.76rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase;',
      '  box-shadow: 0 10px 26px rgba(18, 33, 24, 0.28); cursor: pointer;',
      '  display: inline-flex; align-items: center; gap: 8px;',
      '}',
      '@media (hover: hover) and (pointer: fine) { .ub-concierge-fab:hover { background: #233E2D; } }',

      '.ub-toast {',
      '  position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%) translateY(24px);',
      '  background: #182B1F; color: #FFFFFF; padding: 11px 20px; border-radius: 4px;',
      '  font-size: 0.82rem; font-weight: 500; letter-spacing: 0.02em;',
      '  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22); z-index: 100020;',
      '  opacity: 0; pointer-events: none;',
      '  transition: opacity 0.25s ease, transform 0.25s ease;',
      '  font-family: "Plus Jakarta Sans", sans-serif; max-width: 90vw; text-align: center;',
      '}',
      '.ub-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }',
      '.ub-policy-modal {',
      '  position: fixed; inset: 0; z-index: 100030; background: rgba(12, 16, 14, 0.54);',
      '  display: flex; align-items: center; justify-content: center; padding: 18px;',
      '  opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 0.22s ease, visibility 0.22s;',
      '}',
      '.ub-policy-modal.open { opacity: 1; visibility: visible; pointer-events: auto; }',
      '.ub-policy-card {',
      '  width: 100%; max-width: 560px; max-height: 84dvh; overflow-y: auto; overscroll-behavior: contain;',
      '  background: #FFFFFF; color: #111111; border-radius: 10px; padding: 24px 24px 26px;',
      '  box-shadow: 0 24px 56px rgba(0, 0, 0, 0.22); font-family: "Plus Jakarta Sans", -apple-system, sans-serif;',
      '}',
      '.ub-policy-head {',
      '  display: flex; align-items: center; justify-content: space-between; gap: 12px;',
      '  padding-bottom: 12px; border-bottom: 1px solid #EAEAEA; margin-bottom: 14px;',
      '}',
      '.ub-policy-title { margin: 0; font-size: 1rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #111111; }',
      '.ub-policy-list { margin: 10px 0 0 0; padding-left: 18px; display: flex; flex-direction: column; gap: 8px; font-size: 0.88rem; line-height: 1.55; color: #333333; }',
      '.ub-policy-para { margin: 0 0 10px 0; font-size: 0.88rem; line-height: 1.62; color: #333333; }',
      '.ub-policy-actions { margin-top: 16px; display: flex; flex-wrap: wrap; gap: 10px; }',
      '.ub-policy-link-btn {',
      '  display: inline-flex; align-items: center; justify-content: center; height: 38px; padding: 0 14px;',
      '  border-radius: 6px; font-size: 0.78rem; font-weight: 600; text-decoration: none; cursor: pointer;',
      '  background: #111111; color: #FFFFFF; border: 1px solid #111111;',
      '}',
      '.ub-policy-link-btn.secondary { background: #F4F2EC; color: #182B1F; border-color: #DCD8CE; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  var bagBackdrop = null;
  var bagBody = null;
  var bagFooter = null;
  var conciergeBackdrop = null;
  var policyBackdrop = null;
  var policyTitleEl = null;
  var policyBodyEl = null;
  var toastEl = null;
  var toastTimer = null;
  var checkoutStep = false;
  var recsCollapsed = false;

  var CURATED_REC_HANDLES = [
    'backpack', 'nubuck-backpack', 'amara', 'velora',
    'urban-exclusive', 'victoria', 'belle', 'ceo',
    'executive', 'dopp-kit', 'fanny-pack', 'satchel',
    'stash', 'horizon-clutch', 'crest-pouch'
  ];

  var FALLBACK_REC_ITEMS = [
    { handle: 'backpack', title: 'Bagpack', price_num: 3490, images: ['extracted_assets/urbain_store/images/backpack/img_01.jpg'] },
    { handle: 'nubuck-backpack', title: 'NUBUCK BAGPACK', price_num: 4490, images: ['extracted_assets/urbain_store/images/nubuck-backpack/img_01.jpg'] },
    { handle: 'amara', title: 'Amara', price_num: 3390, images: ['extracted_assets/urbain_store/images/amara/img_01.jpg'] },
    { handle: 'velora', title: 'Velora', price_num: 3390, images: ['extracted_assets/urbain_store/images/velora/img_01.jpg'] },
    { handle: 'urban-exclusive', title: 'Urban Exclusive', price_num: 3590, images: ['extracted_assets/urbain_store/images/urban-exclusive/img_01.jpg'] },
    { handle: 'victoria', title: 'Victoria', price_num: 2790, images: ['extracted_assets/urbain_store/images/victoria/img_01.jpg'] },
    { handle: 'belle', title: 'Belle', price_num: 3490, images: ['extracted_assets/urbain_store/images/belle/img_01.jpg'] },
    { handle: 'dopp-kit', title: 'Dopp Kit', price_num: 1590, images: ['extracted_assets/urbain_store/images/dopp-kit/img_01.jpg'] },
    { handle: 'ceo', title: 'Ceo', price_num: 3690, images: ['extracted_assets/urbain_store/images/ceo/img_01.jpg'] }
  ];

  function formatDrawerBDT(amount) {
    var num = Math.max(0, Math.round(Number(amount) || 0));
    return num.toLocaleString('en-US') + '\u09F3';
  }

  function makeChevronUpIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.1');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    poly.setAttribute('points', '18 15 12 9 6 15');
    svg.appendChild(poly);
    return svg;
  }

  function getCartRecProducts(bagItems, maxCount) {
    var reg = getRegistry();
    var inBag = {};
    for (var i = 0; i < (bagItems || []).length; i++) {
      var h = normalizeHandle(bagItems[i].handle) || String(bagItems[i].handle || '').toLowerCase();
      if (h) inBag[h] = true;
    }
    var out = [];
    var seen = {};
    for (var j = 0; j < CURATED_REC_HANDLES.length; j++) {
      var cand = CURATED_REC_HANDLES[j];
      var item = reg[cand];
      if (!item || inBag[cand] || seen[cand]) continue;
      seen[cand] = true;
      out.push({
        handle: cand,
        title: item.title || cand,
        priceNum: parsePriceNum(item.price_num || item.price),
        image: sanitizeAssetUrl((item.images && item.images[0]) || '')
      });
      if (out.length >= maxCount) return out;
    }
    var keys = Object.keys(reg);
    for (var k = 0; k < keys.length; k++) {
      var rk = keys[k];
      if (inBag[rk] || seen[rk]) continue;
      seen[rk] = true;
      var ri = reg[rk];
      if (!ri) continue;
      out.push({
        handle: rk,
        title: ri.title || rk,
        priceNum: parsePriceNum(ri.price_num || ri.price),
        image: sanitizeAssetUrl((ri.images && ri.images[0]) || '')
      });
      if (out.length >= maxCount) return out;
    }
    for (var f = 0; f < FALLBACK_REC_ITEMS.length; f++) {
      var fi = FALLBACK_REC_ITEMS[f];
      if (inBag[fi.handle] || seen[fi.handle]) continue;
      seen[fi.handle] = true;
      out.push({
        handle: fi.handle,
        title: fi.title,
        priceNum: fi.price_num,
        image: sanitizeAssetUrl(fi.images[0])
      });
      if (out.length >= maxCount) return out;
    }
    return out;
  }

  function showToast(msg) {
    injectStyles();
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'ub-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, 2600);
  }

  function makeCloseIcon() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.9');
    svg.setAttribute('stroke-linecap', 'round');
    var l1 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6'); l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
    var l2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6'); l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
    svg.appendChild(l1); svg.appendChild(l2);
    return svg;
  }

  function ensureBagDOM() {
    if (bagBackdrop) return;
    injectStyles();

    bagBackdrop = document.createElement('div');
    bagBackdrop.id = 'urbain-bag-backdrop';
    bagBackdrop.className = 'ub-backdrop';
    bagBackdrop.setAttribute('aria-hidden', 'true');
    bagBackdrop.addEventListener('click', function (e) {
      if (e.target === bagBackdrop) closeBagDrawer();
    });

    var drawer = document.createElement('aside');
    drawer.id = 'urbain-bag-drawer';
    drawer.className = 'ub-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', 'URBAIN Shopping Bag');

    var header = document.createElement('div');
    header.className = 'ub-header';
    var h = document.createElement('h2');
    h.className = 'ub-title';
    h.id = 'urbain-bag-heading';
    h.textContent = 'Shopping Bag';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ub-close-btn';
    closeBtn.setAttribute('aria-label', 'Close shopping bag');
    closeBtn.appendChild(makeCloseIcon());
    closeBtn.addEventListener('click', closeBagDrawer);
    header.appendChild(h);
    header.appendChild(closeBtn);

    bagBody = document.createElement('div');
    bagBody.className = 'ub-body';

    bagFooter = document.createElement('div');
    bagFooter.className = 'ub-footer';

    drawer.appendChild(header);
    drawer.appendChild(bagBody);
    drawer.appendChild(bagFooter);
    bagBackdrop.appendChild(drawer);
    document.body.appendChild(bagBackdrop);
  }

  function renderBagBody() {
    ensureBagDOM();
    var items = loadBag();
    var count = getTotalCount(items);
    var heading = document.getElementById('urbain-bag-heading');
    if (heading) heading.textContent = 'Shopping Bag (' + count + ')';

    bagBody.textContent = '';
    bagFooter.textContent = '';

    if (items.length === 0) {
      checkoutStep = false;
      var empty = document.createElement('div');
      empty.className = 'ub-empty';
      var eh = document.createElement('p');
      eh.className = 'ub-empty-h';
      eh.textContent = 'Your shopping bag is empty';
      var ep = document.createElement('p');
      ep.className = 'ub-empty-p';
      ep.textContent = 'Explore handcrafted full-grain leather briefcases, bagpacks, and everyday accessories.';
      var shopLink = document.createElement('a');
      shopLink.href = 'bestsellers.html';
      shopLink.className = 'ub-secondary-btn';
      shopLink.textContent = 'Explore Bestsellers';
      empty.appendChild(eh);
      empty.appendChild(ep);
      empty.appendChild(shopLink);
      bagBody.appendChild(empty);
      bagFooter.style.display = 'none';
      return;
    }

    bagFooter.style.display = 'block';

    for (var i = 0; i < items.length; i++) {
      (function (it) {
        var row = document.createElement('div');
        row.className = 'ub-item';

        var img = document.createElement('img');
        img.className = 'ub-item-img';
        img.src = sanitizeAssetUrl(it.image);
        img.alt = it.title;

        var info = document.createElement('div');
        var head = document.createElement('div');
        head.className = 'ub-item-head';

        var titleLink = document.createElement('a');
        titleLink.className = 'ub-item-title';
        titleLink.href = it.handle ? ('product.html?item=' + encodeURIComponent(it.handle)) : 'bags.html';
        titleLink.textContent = it.title;

        var remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'ub-remove-btn';
        remBtn.textContent = 'Remove';
        remBtn.addEventListener('click', function () { removeItem(it.key); });

        head.appendChild(titleLink);
        head.appendChild(remBtn);

        var meta = document.createElement('div');
        meta.className = 'ub-item-meta';
        meta.textContent = 'Finish: ' + (it.color || 'Signature');

        var foot = document.createElement('div');
        foot.className = 'ub-item-foot';

        var qtyBox = document.createElement('div');
        qtyBox.className = 'ub-qty-box';
        var minus = document.createElement('button');
        minus.type = 'button';
        minus.className = 'ub-qty-btn';
        minus.setAttribute('aria-label', 'Decrease quantity');
        minus.textContent = '−';
        minus.addEventListener('click', function () { updateItemQty(it.key, -1); });

        var qv = document.createElement('span');
        qv.className = 'ub-qty-val';
        qv.textContent = String(it.qty);

        var plus = document.createElement('button');
        plus.type = 'button';
        plus.className = 'ub-qty-btn';
        plus.setAttribute('aria-label', 'Increase quantity');
        plus.textContent = '+';
        plus.addEventListener('click', function () { updateItemQty(it.key, 1); });

        qtyBox.appendChild(minus);
        qtyBox.appendChild(qv);
        qtyBox.appendChild(plus);

        var pr = document.createElement('div');
        pr.className = 'ub-item-price';
        pr.textContent = formatBDT(parsePriceNum(it.priceNum) * (Number(it.qty) || 1));

        foot.appendChild(qtyBox);
        foot.appendChild(pr);

        info.appendChild(head);
        info.appendChild(meta);
        info.appendChild(foot);

        row.appendChild(img);
        row.appendChild(info);
        bagBody.appendChild(row);
      })(items[i]);
    }

    var subtotal = getSubtotal(items);
    var recs = getCartRecProducts(items, 7);

    if (recs.length && !checkoutStep) {
      var recWrap = document.createElement('div');
      recWrap.className = 'ub-rec-wrap';

      var recToggle = document.createElement('button');
      recToggle.type = 'button';
      recToggle.id = 'ub-rec-toggle';
      recToggle.className = recsCollapsed ? 'ub-rec-toggle is-collapsed' : 'ub-rec-toggle';
      recToggle.setAttribute('aria-expanded', recsCollapsed ? 'false' : 'true');
      recToggle.setAttribute('aria-controls', 'ub-rec-panel');

      var recHead = document.createElement('span');
      recHead.className = 'ub-rec-heading';
      recHead.appendChild(document.createTextNode('YOU MAY ALSO LIKE'));
      var recCount = document.createElement('span');
      recCount.className = 'ub-rec-count';
      recCount.textContent = String(recs.length);
      recHead.appendChild(recCount);

      var recChev = document.createElement('span');
      recChev.className = 'ub-rec-chevron';
      recChev.setAttribute('aria-hidden', 'true');
      recChev.appendChild(makeChevronUpIcon());

      recToggle.appendChild(recHead);
      recToggle.appendChild(recChev);

      var recPanel = document.createElement('div');
      recPanel.id = 'ub-rec-panel';
      recPanel.className = recsCollapsed ? 'ub-rec-panel is-collapsed' : 'ub-rec-panel';

      var recTrack = document.createElement('div');
      recTrack.className = 'ub-rec-track';

      for (var rIdx = 0; rIdx < recs.length; rIdx++) {
        (function (rec) {
          var card = document.createElement('a');
          card.className = 'ub-rec-card';
          card.href = 'product.html?item=' + encodeURIComponent(rec.handle);

          var thumb = document.createElement('span');
          thumb.className = 'ub-rec-thumb';
          var rImg = document.createElement('img');
          rImg.src = rec.image;
          rImg.alt = rec.title;
          rImg.loading = 'lazy';
          rImg.decoding = 'async';
          thumb.appendChild(rImg);

          var rt = document.createElement('span');
          rt.className = 'ub-rec-title';
          rt.textContent = rec.title;

          var rp = document.createElement('span');
          rp.className = 'ub-rec-price';
          rp.textContent = Math.max(0, Math.round(rec.priceNum)).toLocaleString('en-US');

          card.appendChild(thumb);
          card.appendChild(rt);
          card.appendChild(rp);
          recTrack.appendChild(card);
        })(recs[rIdx]);
      }

      recPanel.appendChild(recTrack);
      recToggle.addEventListener('click', function () {
        recsCollapsed = !recsCollapsed;
        recToggle.classList.toggle('is-collapsed', recsCollapsed);
        recToggle.setAttribute('aria-expanded', recsCollapsed ? 'false' : 'true');
        recPanel.classList.toggle('is-collapsed', recsCollapsed);
      });

      recWrap.appendChild(recToggle);
      recWrap.appendChild(recPanel);
      bagFooter.appendChild(recWrap);
    }

    var subCard = document.createElement('div');
    subCard.className = 'ub-sub-card';

    var subRow = document.createElement('div');
    subRow.className = 'ub-subtotal-row';
    var subLeft = document.createElement('div');
    var sl = document.createElement('span');
    sl.className = 'ub-subtotal-label';
    sl.textContent = 'Subtotal';
    var sc = document.createElement('span');
    sc.className = 'ub-sub-items-count';
    sc.textContent = count === 1 ? '1 item' : (count + ' items');
    subLeft.appendChild(sl);
    subLeft.appendChild(sc);

    var sv = document.createElement('span');
    sv.className = 'ub-subtotal-val';
    sv.textContent = formatDrawerBDT(subtotal);
    subRow.appendChild(subLeft);
    subRow.appendChild(sv);
    subCard.appendChild(subRow);

    var note = document.createElement('p');
    note.className = 'ub-note';
    note.textContent = 'Shipping and taxes calculated at checkout';
    subCard.appendChild(note);
    bagFooter.appendChild(subCard);

    if (!checkoutStep) {
      var proceedBtn = document.createElement('button');
      proceedBtn.type = 'button';
      proceedBtn.className = 'ub-primary-btn';
      proceedBtn.textContent = 'CHECK OUT';
      proceedBtn.addEventListener('click', function () {
        closeBagDrawer();
        window.location.href = 'checkout.html';
      });
      bagFooter.appendChild(proceedBtn);
    } else {
      var form = document.createElement('form');
      form.className = 'ub-checkout-form';
      form.noValidate = true;

      var loggedUser = (window.urbainAccount && typeof window.urbainAccount.getCurrentUser === 'function')
        ? window.urbainAccount.getCurrentUser()
        : null;

      if (!loggedUser) {
        var authGate = document.createElement('div');
        authGate.style.padding = '10px 12px';
        authGate.style.borderRadius = '4px';
        authGate.style.border = '1px solid #E5DFD0';
        authGate.style.background = '#FAF8F3';
        authGate.style.marginBottom = '10px';
        var gateMsg = document.createElement('p');
        gateMsg.style.margin = '0 0 8px 0';
        gateMsg.style.fontSize = '0.82rem';
        gateMsg.style.color = '#122118';
        gateMsg.style.fontWeight = '600';
        gateMsg.textContent = 'Sign in with Phone (+880) or Email OTP before completing your order.';
        var gateBtn = document.createElement('button');
        gateBtn.type = 'button';
        gateBtn.className = 'ub-primary-btn';
        gateBtn.textContent = 'Sign In / Verify Code';
        gateBtn.addEventListener('click', function () {
          closeBagDrawer();
          if (window.urbainAccount && typeof window.urbainAccount.openLoginModal === 'function') {
            window.urbainAccount.openLoginModal({
              onSuccess: function () { openBagDrawer(true); }
            });
          } else {
            window.location.href = 'checkout.html';
          }
        });
        authGate.appendChild(gateMsg);
        authGate.appendChild(gateBtn);
        bagFooter.appendChild(authGate);
        return;
      }

      var nameIn = document.createElement('input');
      nameIn.className = 'ub-field';
      nameIn.type = 'text';
      nameIn.placeholder = 'Full Name *';
      nameIn.required = true;
      nameIn.maxLength = 80;
      if (loggedUser && loggedUser.fullName) nameIn.value = loggedUser.fullName;

      var phoneIn = document.createElement('input');
      phoneIn.className = 'ub-field';
      phoneIn.type = 'tel';
      phoneIn.placeholder = 'Mobile Number (e.g. 017XXXXXXXX) *';
      phoneIn.required = true;
      phoneIn.maxLength = 20;
      if (loggedUser && loggedUser.phone10) phoneIn.value = '0' + loggedUser.phone10;

      var addrIn = document.createElement('input');
      addrIn.className = 'ub-field';
      addrIn.type = 'text';
      addrIn.placeholder = 'Delivery Address (or Banani Studio Pickup) *';
      addrIn.required = true;
      addrIn.maxLength = 200;
      if (loggedUser && loggedUser.address) {
        var addrParts = [loggedUser.address];
        if (loggedUser.area) addrParts.push(loggedUser.area);
        if (loggedUser.district) addrParts.push(loggedUser.district);
        addrIn.value = addrParts.join(', ');
      }

      var paySel = document.createElement('select');
      paySel.className = 'ub-field';
      ['Cash on Delivery (Dhaka / Nationwide)', 'bKash / Nagad (Confirm on WhatsApp)', 'Banani Flagship Studio Pickup'].forEach(function (optText) {
        var o = document.createElement('option');
        o.value = optText;
        o.textContent = optText;
        paySel.appendChild(o);
      });

      var errP = document.createElement('p');
      errP.className = 'ub-err';

      var submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'ub-primary-btn';
      submitBtn.textContent = 'Confirm Order via WhatsApp';

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!window.urbainAccount || !window.urbainAccount.isLoggedIn || !window.urbainAccount.isLoggedIn()) {
          errP.textContent = 'Please sign in with Phone or Email OTP before placing an order.';
          if (window.urbainAccount && typeof window.urbainAccount.openLoginModal === 'function') {
            window.urbainAccount.openLoginModal({ onSuccess: function () { openBagDrawer(true); } });
          }
          return;
        }
        var nm = nameIn.value.trim();
        var ph = phoneIn.value.trim().replace(/[\s\-]/g, '');
        var ad = addrIn.value.trim();
        if (nm.length < 2) {
          errP.textContent = 'Please enter your full name.';
          nameIn.focus();
          return;
        }
        if (!/^(\+?88)?01[3-9]\d{8}$/.test(ph)) {
          errP.textContent = 'Please enter a valid Bangladesh mobile number (01XXXXXXXXX).';
          phoneIn.focus();
          return;
        }
        if (ad.length < 5) {
          errP.textContent = 'Please enter your delivery address or pickup note.';
          addrIn.focus();
          return;
        }
        errP.textContent = '';

        // Automatically record order in logged-in account & per-phone 3-year Purchase History DB
        var recordedOrd = null;
        if (window.urbainAccount && typeof window.urbainAccount.recordOrder === 'function') {
          recordedOrd = window.urbainAccount.recordOrder({
            customerName: nm,
            phone: ph,
            deliveryAddress: ad,
            paymentMethod: paySel.value,
            totalNum: subtotal,
            status: 'Confirmed',
            items: items.map(function (it) {
              return {
                handle: it.handle,
                title: it.title,
                color: it.color,
                priceNum: parsePriceNum(it.priceNum),
                qty: Number(it.qty) || 1
              };
            })
          });
        }

        var lines = [
          '*URBAIN OFFICIAL ORDER REQUEST*' + (recordedOrd ? ' (' + recordedOrd.orderNo + ')' : ''),
          '━━━━━━━━━━━━━━━━━━━━'
        ];
        for (var k = 0; k < items.length; k++) {
          var x = items[k];
          lines.push((k + 1) + '. *' + x.title + '* (' + x.color + ') × ' + x.qty + ' — ' + formatBDT(parsePriceNum(x.priceNum) * x.qty));
        }
        lines.push('━━━━━━━━━━━━━━━━━━━━');
        lines.push('*Subtotal:* ' + formatBDT(subtotal));
        lines.push('*Customer:* ' + nm);
        lines.push('*Phone:* ' + ph);
        lines.push('*Delivery:* ' + ad);
        lines.push('*Payment:* ' + paySel.value);

        var waUrl = 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(lines.join('\n'));
        window.open(waUrl, '_blank', 'noopener,noreferrer');
        saveBag([]);
        closeBagDrawer();
        showToast(recordedOrd ? ('Order ' + recordedOrd.orderNo + ' saved to your Purchase History!') : 'Order summary prepared for WhatsApp Concierge');
      });

      form.appendChild(nameIn);
      form.appendChild(phoneIn);
      form.appendChild(addrIn);
      form.appendChild(paySel);
      form.appendChild(errP);
      form.appendChild(submitBtn);
      bagFooter.appendChild(form);
    }
  }

  function openBagDrawer(showCheckout) {
    ensureBagDOM();
    closeConciergeDrawer();
    checkoutStep = !!showCheckout;
    renderBagBody();
    bagBackdrop.classList.add('open');
    bagBackdrop.setAttribute('aria-hidden', 'false');
    document.documentElement.style.overflow = 'hidden';
  }

  function closeBagDrawer() {
    if (!bagBackdrop) return;
    bagBackdrop.classList.remove('open');
    bagBackdrop.setAttribute('aria-hidden', 'true');
    document.documentElement.style.overflow = '';
    checkoutStep = false;
  }

  var _SAFE_REL_CHAT_PATHS = {
    '/': 1, '/index.html': 1, '/urbain.html': 1, '/product.html': 1,
    '/checkout.html': 1, '/account.html': 1, '/bags.html': 1, '/backpacks.html': 1,
    '/wallets.html': 1, '/bestsellers.html': 1, '/women.html': 1,
    '/accessories.html': 1, '/women-accessories.html': 1, '/jackets.html': 1, '/professionals.html': 1
  };
  var _SAFE_ABS_CHAT_HOSTS = {
    'urbain.com.bd': 1, 'www.urbain.com.bd': 1,
    'urbain-bd.com': 1, 'www.urbain-bd.com': 1
  };

  function isSafeUrbainChatUrl(rawHref) {
    var s = String(rawHref || '').trim();
    if (!s || s.length > 300 || s.indexOf('..') !== -1 || s.indexOf('\\') !== -1) return false;
    var low = s.toLowerCase();
    if (low.indexOf('javascript:') === 0 || low.indexOf('data:') === 0 || low.indexOf('vbscript:') === 0) return false;
    if (low === 'https://wa.me/8801774041984' || low === 'https://instagram.com/urbain_dhaka' || low === 'tel:+8801774041984') return true;
    if (s.charAt(0) === '/') {
      if (s.charAt(1) === '/' || s.indexOf('@') !== -1) return false;
      var qIdx = s.indexOf('?');
      var relPath = (qIdx !== -1 ? s.slice(0, qIdx) : s).toLowerCase();
      return !!_SAFE_REL_CHAT_PATHS[relPath];
    }
    try {
      var u = new URL(s);
      if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
      var host = String(u.hostname || '').toLowerCase();
      if (!host || host.indexOf('xn--') !== -1) return false;
      return !!_SAFE_ABS_CHAT_HOSTS[host];
    } catch (e) {
      return false;
    }
  }

  function ensureConciergeDOM() {
    if (conciergeBackdrop) return;
    injectStyles();

    conciergeBackdrop = document.createElement('div');
    conciergeBackdrop.id = 'urbain-concierge-backdrop';
    conciergeBackdrop.className = 'ub-backdrop';
    conciergeBackdrop.setAttribute('aria-hidden', 'true');
    conciergeBackdrop.addEventListener('click', function (e) {
      if (e.target === conciergeBackdrop) closeConciergeDrawer();
    });

    var drawer = document.createElement('aside');
    drawer.id = 'urbain-concierge-drawer';
    drawer.className = 'ub-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', 'URBAIN Client Concierge');

    var header = document.createElement('div');
    header.className = 'ub-header';
    var h = document.createElement('h2');
    h.className = 'ub-title';
    h.textContent = 'Client Concierge';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ub-close-btn';
    closeBtn.setAttribute('aria-label', 'Close concierge');
    closeBtn.appendChild(makeCloseIcon());
    closeBtn.addEventListener('click', closeConciergeDrawer);
    header.appendChild(h);
    header.appendChild(closeBtn);

    var body = document.createElement('div');
    body.className = 'ub-body';

    var shield = document.createElement('div');
    shield.id = 'ub-chat-shield-banner';
    shield.className = 'ub-chat-shield';
    shield.textContent = 'Verified URBAIN AI Shield · We never ask for OTP codes, bKash/Nagad PINs, or third-party payment links.';
    body.appendChild(shield);

    var chatLog = document.createElement('div');
    chatLog.id = 'ub-chat-log';
    chatLog.className = 'ub-chat-log';
    chatLog.setAttribute('aria-live', 'polite');
    body.appendChild(chatLog);

    var chatHistory = [];

    function appendChatBubble(kind, text, links) {
      var msgEl = document.createElement('div');
      msgEl.className = 'ub-chat-msg ' + kind;
      msgEl.textContent = String(text || '');
      if (Array.isArray(links) && links.length) {
        var linksWrap = document.createElement('div');
        linksWrap.className = 'ub-chat-links';
        for (var li = 0; li < links.length; li++) {
          var item = links[li];
          if (!item || !item.href || !isSafeUrbainChatUrl(item.href)) continue;
          var chipA = document.createElement('a');
          chipA.className = 'ub-chat-link-chip';
          chipA.href = item.href;
          chipA.textContent = String(item.label || 'Open');
          if (item.href.indexOf('https://wa.me/') === 0 || item.href.indexOf('https://instagram.com/') === 0) {
            chipA.target = '_blank';
            chipA.rel = 'noopener noreferrer';
          }
          linksWrap.appendChild(chipA);
        }
        if (linksWrap.children.length) msgEl.appendChild(linksWrap);
      }
      chatLog.appendChild(msgEl);
      chatLog.scrollTop = chatLog.scrollHeight;
    }

    appendChatBubble(
      'bot',
      'Welcome to URBAIN Client Concierge. Ask about handcrafted leather pieces, shipping fees, Banani Studio, or your signed-in order status.',
      [{ label: 'Explore Best Sellers', href: '/bestsellers.html' }]
    );

    var quickRow = document.createElement('div');
    quickRow.className = 'ub-chat-quick-row';
    [
      'Tell me about the Bagpack',
      'Delivery fees & Dhaka time',
      'Check my order status',
      'Banani Studio address'
    ].forEach(function (qText) {
      var qb = document.createElement('button');
      qb.type = 'button';
      qb.className = 'ub-chat-quick-btn';
      qb.textContent = qText;
      qb.addEventListener('click', function () {
        chatIn.value = qText;
        submitChatPrompt();
      });
      quickRow.appendChild(qb);
    });
    body.appendChild(quickRow);

    var chatForm = document.createElement('form');
    chatForm.id = 'ub-chat-form';
    chatForm.className = 'ub-chat-form';
    chatForm.noValidate = true;

    var hpIn = document.createElement('input');
    hpIn.type = 'text';
    hpIn.id = 'ub-chat-hp';
    hpIn.name = 'website_hp';
    hpIn.tabIndex = -1;
    hpIn.autocomplete = 'off';
    hpIn.setAttribute('aria-hidden', 'true');
    hpIn.style.position = 'absolute';
    hpIn.style.left = '-9999px';
    hpIn.style.width = '1px';
    hpIn.style.height = '1px';
    hpIn.style.opacity = '0';

    var chatIn = document.createElement('input');
    chatIn.type = 'text';
    chatIn.id = 'ub-chat-input';
    chatIn.className = 'ub-chat-input';
    chatIn.placeholder = 'Ask URBAIN Concierge...';
    chatIn.maxLength = 500;
    chatIn.autocomplete = 'off';

    var sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.id = 'ub-chat-send-btn';
    sendBtn.className = 'ub-chat-send-btn';
    sendBtn.textContent = 'Send';

    chatForm.appendChild(hpIn);
    chatForm.appendChild(chatIn);
    chatForm.appendChild(sendBtn);
    body.appendChild(chatForm);

    function submitChatPrompt() {
      var text = String(chatIn.value || '').trim();
      if (!text || sendBtn.disabled) return;
      chatIn.value = '';
      appendChatBubble('user', text);
      sendBtn.disabled = true;
      sendBtn.textContent = '...';

      var reqPayload = {
        message: text,
        conversationHistory: chatHistory.slice(-4),
        website_hp: hpIn.value || ''
      };
      var tokProm = (window.urbainAccount && typeof window.urbainAccount.getSecurityTokensAsync === 'function')
        ? window.urbainAccount.getSecurityTokensAsync()
        : Promise.resolve({});

      tokProm.then(function (sec) {
        if (sec && sec.cfTurnstileToken) reqPayload.cfTurnstileToken = sec.cfTurnstileToken;
        if (sec && sec.formToken) reqPayload.formToken = sec.formToken;
        if (window.urbainAccount && typeof window.urbainAccount.apiFetch === 'function') {
          return window.urbainAccount.apiFetch('/api/chat', {
            method: 'POST',
            body: JSON.stringify(reqPayload)
          });
        }
        return fetch('/api/chat', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(reqPayload)
        });
      }).then(function (resp) {
        return resp.json().catch(function () { return null; }).then(function (data) {
          return { ok: resp.ok, status: resp.status, data: data };
        });
      }).then(function (res) {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send';
        var data = res && res.data;
        if (res && res.ok && data && data.ok) {
          var bKind = data.flagged ? 'flagged' : 'bot';
          appendChatBubble(bKind, data.reply, data.links || []);
          chatHistory.push({ role: 'user', content: text.slice(0, 300) });
          chatHistory.push({ role: 'assistant', content: String(data.reply || '').slice(0, 300) });
          if (chatHistory.length > 6) chatHistory = chatHistory.slice(-6);
        } else {
          appendChatBubble(
            'flagged',
            (data && data.error) || 'Concierge request could not be completed. Please try again shortly.'
          );
        }
      }).catch(function () {
        sendBtn.disabled = false;
        sendBtn.textContent = 'Send';
        appendChatBubble(
          'bot',
          'URBAIN Banani Studio is open daily (01774-041984 · House 142, Road 12, Banani, Dhaka).',
          [{ label: 'Official WhatsApp Concierge', href: 'https://wa.me/8801774041984' }]
        );
      });
    }

    chatForm.addEventListener('submit', function (e) {
      e.preventDefault();
      submitChatPrompt();
    });

    var studioCard = document.createElement('div');
    studioCard.className = 'ub-concierge-card';
    var sl = document.createElement('p');
    sl.className = 'ub-concierge-label';
    sl.textContent = 'Banani Flagship Studio';
    var st = document.createElement('p');
    st.className = 'ub-concierge-text';
    st.textContent = 'Stitches BD, House 142, Road 12, Banani, Dhaka. Visit in person for leather inspections, corporate gifting, or studio pickup.';
    studioCard.appendChild(sl);
    studioCard.appendChild(st);
    body.appendChild(studioCard);

    var links = [
      { label: 'WhatsApp Order & Support (+880 1774-041984)', href: 'https://wa.me/8801774041984', ext: true },
      { label: 'Call Concierge Desk (01774-041984)', href: 'tel:+8801774041984', ext: false },
      { label: 'Email: urbaindhaka@gmail.com', href: 'mailto:urbaindhaka@gmail.com', ext: false },
      { label: 'Follow @urbain_dhaka on Instagram', href: 'https://instagram.com/urbain_dhaka', ext: true },
      { label: 'RAW Corporation Corporate Atelier', href: 'index.html', ext: false }
    ];
    for (var i = 0; i < links.length; i++) {
      var a = document.createElement('a');
      a.className = 'ub-concierge-link';
      a.href = links[i].href;
      if (links[i].ext) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      var sp1 = document.createElement('span');
      sp1.textContent = links[i].label;
      var sp2 = document.createElement('span');
      sp2.textContent = '→';
      a.appendChild(sp1);
      a.appendChild(sp2);
      body.appendChild(a);
    }

    drawer.appendChild(header);
    drawer.appendChild(body);
    conciergeBackdrop.appendChild(drawer);
    document.body.appendChild(conciergeBackdrop);
  }

  function openConciergeDrawer() {
    ensureConciergeDOM();
    closeBagDrawer();
    conciergeBackdrop.classList.add('open');
    conciergeBackdrop.setAttribute('aria-hidden', 'false');
    document.documentElement.style.overflow = 'hidden';
  }

  function closeConciergeDrawer() {
    if (!conciergeBackdrop) return;
    conciergeBackdrop.classList.remove('open');
    conciergeBackdrop.setAttribute('aria-hidden', 'true');
    document.documentElement.style.overflow = '';
  }

  function initCartBindings() {
    syncAllBadges();

    // Sync across tabs & bfcache back/forward restoration
    window.addEventListener('storage', function (e) {
      if (e.key === BAG_STORAGE_KEY) syncAllBadges();
    });
    window.addEventListener('pageshow', function (e) {
      if (e && e.persisted) syncAllBadges();
    });

    // Escape key closes drawer or policy modal
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeBagDrawer();
        closeConciergeDrawer();
        closePolicyModal();
      }
    });

    // Delegated capture click handler for Shopping Bag, Account/Concierge & Footer Policies across ALL URBAIN pages
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;

      var polBtn = target.closest('a[data-u-policy], button[data-u-policy]');
      if (polBtn) {
        e.preventDefault();
        e.stopPropagation();
        openPolicyModal(polBtn.getAttribute('data-u-policy'));
        return;
      }

      var bagBtn = target.closest(
        'a[href="#bag"], .util-icon-btn[title="Shopping Bag"], .header-icon-btn[title="Shopping Bag"], [aria-label="Shopping Bag"]'
      );
      if (bagBtn) {
        e.preventDefault();
        e.stopPropagation();
        openBagDrawer();
        return;
      }

      var acctBtn = target.closest(
        'a[href="#account"], .util-signin-btn, .util-icon-btn[title*="Account"], .util-icon-btn[title*="Sign In"], .header-icon-btn[title*="Account"], .header-icon-btn[title*="Concierge"]'
      );
      if (acctBtn) {
        e.preventDefault();
        e.stopPropagation();
        if (window.urbainAccount && typeof window.urbainAccount.handleAccountIconClick === 'function') {
          window.urbainAccount.handleAccountIconClick();
        } else {
          openConciergeDrawer();
        }
        return;
      }
    }, true);

    // Override legacy alert-based cart functions cleanly
    window.toggleCartDrawer = function (open) {
      if (open === false) closeBagDrawer();
      else openBagDrawer();
    };
    window.toggleConciergeDrawer = function (open) {
      if (open === false) {
        closeConciergeDrawer();
      } else if (window.urbainAccount && typeof window.urbainAccount.handleAccountIconClick === 'function') {
        window.urbainAccount.handleAccountIconClick();
      } else {
        openConciergeDrawer();
      }
    };
    window.quickAddToCart = function (handle, title, price, img) {
      addItemToBag({ handle: handle, title: title, price: price, image: img, qty: 1 });
    };
    window.addToCartFromProduct = function () {
      var params = new URLSearchParams(window.location.search);
      var rawParam = params.get('item') || params.get('handle') || params.get('product') || params.get('id') || params.get('style') || 'ceo';
      var handle = normalizeHandle(rawParam) || 'ceo';
      var reg = getRegistry();
      var p = reg[handle];
      var qtyEl = document.getElementById('prod-qty') || document.getElementById('qty-input');
      var qtyVal = qtyEl ? (parseInt(qtyEl.value || qtyEl.textContent, 10) || 1) : 1;
      var activeColor = document.querySelector('.color-swatch.active, .swatch-btn.active');
      var colorName = (activeColor && (activeColor.getAttribute('title') || activeColor.getAttribute('data-color'))) || 'Signature';
      addItemToBag({
        handle: handle,
        title: (p && p.title) || (document.querySelector('h1') && document.querySelector('h1').textContent.trim()) || 'URBAIN Piece',
        priceNum: p ? p.price_num : 0,
        image: (p && p.images && p.images[0]) || '',
        color: colorName,
        qty: qtyVal
      });
    };
  }

  var FOOTER_POLICY_DOCS = {
    'shipping': {
      title: 'Shipping Policy',
      paragraphs: ['URBAIN dispatches handcrafted orders daily from our Banani Flagship Atelier in Dhaka with protective dust bags and tamper-evident packaging.'],
      bullets: [
        'Inside Dhaka Metro: ৳100 · Express doorstep delivery within 24–48 hours.',
        'Outside Dhaka (Nationwide Bangladesh): ৳130 · Insured courier delivery within 2–4 business days.',
        'Banani Studio Pickup (Complimentary): Collect in person at Stitches BD, House 142, Road 12, Banani, Dhaka.',
        'Same-day priority coordination available through our concierge (+8801774-041984).'
      ]
    },
    'returns': {
      title: 'Exchanges and Returns',
      paragraphs: ['Your confidence in our leathercraft matters above all else.'],
      bullets: [
        '7-Day Exchange Guarantee: Unused pieces in original condition with tags and dust bag may be exchanged within 7 days of delivery.',
        'Inspection Support: If an item arrives with transit damage or a hardware issue, contact our concierge immediately for complimentary repair or replacement.',
        'Custom blind-embossed monogram pieces are tailored specifically to your initials and cannot be exchanged unless faulty.'
      ]
    },
    'terms': {
      title: 'Terms of Service',
      paragraphs: ['By placing an order on URBAIN (a division of RAW Corporation), you agree to our transparent verification and fulfillment standards.'],
      bullets: [
        'All prices are listed in Bangladeshi Taka (BDT) and verified authoritatively on the server at checkout.',
        'Phone (+880) or Email OTP sign-in verification protects every order against impersonation or accidental placement.',
        'We reserve the right to contact customers for address confirmation before dispatching high-value Cash on Delivery parcels.'
      ]
    },
    'privacy': {
      title: 'Privacy Policy',
      paragraphs: ['URBAIN collects only the details needed to authenticate your account securely and deliver your leather goods.'],
      bullets: [
        'Account sign-in uses short-lived single-use hashed OTPs or verified Google OAuth with HttpOnly Secure session cookies.',
        'Delivery addresses, order invoices, and concierge messages remain strictly isolated to your authenticated session.',
        'You can export orders, manage saved addresses, revoke active devices, or delete your account anytime in /account.html.'
      ]
    },
    'size-guide': {
      title: 'Size Guide & Dimensions',
      paragraphs: ['All dimensions below follow our architectural full-grain leather cuts and laptop-sleeve capacities:'],
      bullets: [
        'Bagpack & Nubuck Bagpack: 11″ W × 17″ H × 5.5″ D · Dedicated padded sleeve fits up to 15.6″ Laptop.',
        'Professionals Briefcases (Urban Exclusive, Executive, Metro, The CEO): 16″–17″ W × 11″–11.6″ H × 2.6″–3.5″ D · Fits up to 16″ MacBook Pro.',
        'Muse Silhouettes: Belle (15″ × 10.5″ · 13″–14″ Laptop), Velora (10″ × 14″ · 13″ Laptop), Amara (10″ × 12″), Victoria (10″ × 8″).',
        'Small Leather Goods: Horizon Clutch (12″ × 8″ · 11″ iPad), Crest Pouch (10″ × 6.5″), Fanny Pack (9.5″ × 5.2″), Satchel & Dopp Kit (8″ × 4.5″), Sunglass Holder (6.8″ × 3″).'
      ]
    },
    'care-guide': {
      title: 'Leather Care Guide',
      paragraphs: ['Full-grain cowhide and buffed top-grain Nubuck leather naturally develop a richer patina with everyday carry when cared for thoughtfully:'],
      bullets: [
        'Weekly Care: Gently brush dust away with a soft dry cotton cloth; for Nubuck, use a soft suede brush in one direction.',
        'Conditioning: Apply a pea-sized drop of neutral, wax-free leather balm every 4–6 months on smooth or tumbled cowhide (never apply wet polish to velvet Nubuck).',
        'Moisture & Storage: Avoid prolonged heavy rain or direct sunlight; let wet leather air-dry naturally at room temperature and store stuffed upright in the URBAIN cotton dust bag.'
      ]
    },
    'contact': {
      title: 'Contact & Flagship Atelier',
      paragraphs: ['Visit our Banani Flagship Atelier in person to inspect leathers, arrange corporate gifting, or collect an order:'],
      bullets: [
        'Address: Stitches BD, House 142, Road 12, Banani, Dhaka',
        'Phone & WhatsApp Concierge: +880 1774-041984',
        'Email: urbaindhaka@gmail.com',
        'Atelier Division: A Haute Couture Diffusion Trademark of RAW Corporation'
      ],
      actions: [
        { label: 'WhatsApp Concierge', href: 'https://wa.me/8801774041984', external: true },
        { label: 'Visit RAW Atelier', href: 'https://ilhanshakilce-afk.github.io/raw-corporation/', external: true, secondary: true }
      ]
    },
    'about': {
      title: 'About URBAIN',
      paragraphs: [
        'URBAIN blends architectural restraint with artisanal Dhaka leathercraft. Founded under RAW Corporation, our atelier sculpts structured briefcases, everyday commuter backpacks, Muse silhouettes, and small leather goods exclusively from full-grain drum-dyed and top-grain Nubuck hides.',
        'Every seam, turned edge, solid brass zipper, and complimentary blind-embossed monogram is finished to endure decades of boardroom commutes and international travel.'
      ],
      bullets: [
        '19 Signature Silhouettes across Gent, Muse, Professionals, Bagpack, and Accessories.',
        'Small-batch quality control at Stitches BD, Banani, Dhaka.'
      ]
    }
  };

  function closePolicyModal() {
    if (!policyBackdrop) return;
    policyBackdrop.classList.remove('open');
    policyBackdrop.setAttribute('aria-hidden', 'true');
  }

  function openPolicyModal(key) {
    injectStyles();
    var doc = FOOTER_POLICY_DOCS[key] || FOOTER_POLICY_DOCS['contact'];
    if (!policyBackdrop) {
      policyBackdrop = document.createElement('div');
      policyBackdrop.id = 'urbain-policy-modal';
      policyBackdrop.className = 'ub-policy-modal';
      policyBackdrop.setAttribute('role', 'dialog');
      policyBackdrop.setAttribute('aria-modal', 'true');
      policyBackdrop.setAttribute('aria-hidden', 'true');
      policyBackdrop.addEventListener('click', function (e) {
        if (e.target === policyBackdrop) closePolicyModal();
      });

      var card = document.createElement('div');
      card.className = 'ub-policy-card';

      var head = document.createElement('div');
      head.className = 'ub-policy-head';
      policyTitleEl = document.createElement('h3');
      policyTitleEl.className = 'ub-policy-title';
      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'ub-close-btn';
      closeBtn.setAttribute('aria-label', 'Close dialog');
      closeBtn.appendChild(makeCloseIcon());
      closeBtn.addEventListener('click', closePolicyModal);

      head.appendChild(policyTitleEl);
      head.appendChild(closeBtn);
      policyBodyEl = document.createElement('div');

      card.appendChild(head);
      card.appendChild(policyBodyEl);
      policyBackdrop.appendChild(card);
      document.body.appendChild(policyBackdrop);
    }

    policyTitleEl.textContent = doc.title;
    policyBodyEl.textContent = '';

    (doc.paragraphs || []).forEach(function (txt) {
      var p = document.createElement('p');
      p.className = 'ub-policy-para';
      p.textContent = txt;
      policyBodyEl.appendChild(p);
    });

    if (doc.bullets && doc.bullets.length) {
      var ul = document.createElement('ul');
      ul.className = 'ub-policy-list';
      doc.bullets.forEach(function (line) {
        var li = document.createElement('li');
        li.textContent = line;
        ul.appendChild(li);
      });
      policyBodyEl.appendChild(ul);
    }

    if (doc.actions && doc.actions.length) {
      var actWrap = document.createElement('div');
      actWrap.className = 'ub-policy-actions';
      doc.actions.forEach(function (a) {
        var link = document.createElement('a');
        link.className = a.secondary ? 'ub-policy-link-btn secondary' : 'ub-policy-link-btn';
        link.href = a.href;
        if (a.external) {
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
        }
        link.textContent = a.label;
        actWrap.appendChild(link);
      });
      policyBodyEl.appendChild(actWrap);
    }

    policyBackdrop.classList.add('open');
    policyBackdrop.setAttribute('aria-hidden', 'false');
  }

  window.urbainCart = {
    open: openBagDrawer,
    close: closeBagDrawer,
    openConcierge: openConciergeDrawer,
    openPolicy: openPolicyModal,
    isSafeUrl: isSafeUrbainChatUrl,
    add: addItemToBag,
    getItems: loadBag,
    syncBadges: syncAllBadges
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCartBindings);
  } else {
    initCartBindings();
  }
})();
