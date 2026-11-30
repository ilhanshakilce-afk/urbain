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
    showToast('Added "' + title + '" to your Shopping Bag');
    openBagDrawer();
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
      '  border-top: 1px solid #E8E8E8; padding: 16px 20px max(20px, calc(12px + env(safe-area-inset-bottom)));',
      '  background: #FAFAFA; flex-shrink: 0;',
      '}',
      '.ub-subtotal-row {',
      '  display: flex; justify-content: space-between; align-items: center;',
      '  margin-bottom: 6px; font-size: 0.92rem;',
      '}',
      '.ub-subtotal-label { font-weight: 500; color: #444; }',
      '.ub-subtotal-val { font-weight: 700; color: #182B1F; font-size: 1rem; }',
      '.ub-note { font-size: 0.75rem; color: #6B7280; margin: 0 0 12px; line-height: 1.45; }',

      '.ub-checkout-form { display: flex; flex-direction: column; gap: 9px; margin-bottom: 12px; }',
      '.ub-field {',
      '  width: 100%; box-sizing: border-box; padding: 10px 12px;',
      '  border: 1px solid #D8D8D8; border-radius: 4px; font-size: 0.85rem;',
      '  font-family: inherit; color: #141414; background: #FFFFFF;',
      '}',
      '.ub-field:focus { outline: none; border-color: #182B1F; }',
      '.ub-err { font-size: 0.76rem; color: #B91C1C; margin: 0; min-height: 16px; }',

      '.ub-primary-btn {',
      '  width: 100%; padding: 13px 18px; border: none; border-radius: 3px;',
      '  background: #182B1F; color: #FFFFFF; font-size: 0.8rem; font-weight: 700;',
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
      '.ub-toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }'
    ].join('\n');
    document.head.appendChild(style);
  }

  var bagBackdrop = null;
  var bagBody = null;
  var bagFooter = null;
  var conciergeBackdrop = null;
  var toastEl = null;
  var toastTimer = null;
  var checkoutStep = false;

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

    var subRow = document.createElement('div');
    subRow.className = 'ub-subtotal-row';
    var sl = document.createElement('span');
    sl.className = 'ub-subtotal-label';
    sl.textContent = 'Estimated Subtotal';
    var sv = document.createElement('span');
    sv.className = 'ub-subtotal-val';
    sv.textContent = formatBDT(subtotal);
    subRow.appendChild(sl);
    subRow.appendChild(sv);
    bagFooter.appendChild(subRow);

    var note = document.createElement('p');
    note.className = 'ub-note';
    note.textContent = 'Dhaka delivery, nationwide courier, or Banani Flagship Studio pickup confirmed via Concierge.';
    bagFooter.appendChild(note);

    if (!checkoutStep) {
      var proceedBtn = document.createElement('button');
      proceedBtn.type = 'button';
      proceedBtn.className = 'ub-primary-btn';
      proceedBtn.textContent = 'Proceed to Order Checkout';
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

    // Escape key closes either drawer
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeBagDrawer();
        closeConciergeDrawer();
      }
    });

    // Delegated capture click handler for Shopping Bag & Account/Concierge icons across ALL 11 pages
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;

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
        'a[href="#account"], .util-icon-btn[title*="Account"], .header-icon-btn[title*="Account"], .header-icon-btn[title*="Concierge"]'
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
    // Mount floating Concierge AI button cleanly on storefront pages
    var pagePath = String(window.location.pathname || '').toLowerCase();
    if (pagePath.indexOf('checkout.html') === -1 && pagePath.indexOf('admin.html') === -1 && !document.getElementById('urbain-concierge-fab')) {
      injectStyles();
      var fab = document.createElement('button');
      fab.type = 'button';
      fab.id = 'urbain-concierge-fab';
      fab.className = 'ub-concierge-fab';
      fab.setAttribute('aria-label', 'Open URBAIN Client Concierge Chat');
      fab.textContent = 'Concierge AI';
      fab.addEventListener('click', openConciergeDrawer);
      document.body.appendChild(fab);
    }
  }

  window.urbainCart = {
    open: openBagDrawer,
    close: closeBagDrawer,
    openConcierge: openConciergeDrawer,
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
