/* ==========================================================================
   URBAIN — Unified Slide-Over Search Drawer & Recently Viewed Tracker
   Works identically across all 11 URBAIN storefront pages.
   ========================================================================== */
(function () {
  'use strict';

  var STORAGE_KEY = 'urbain_recently_viewed';
  var MAX_RECENT = 8;

  // Curated showcase order when query is empty
  var FEATURED_ORDER = [
    'amara',
    'backpack',
    'metro-vault',
    'nubuck-backpack',
    'victoria',
    'belle',
    'velora',
    'urban-exclusive',
    'nubuck-urban-exclusive',
    'metro',
    'executive',
    'ceo',
    'dopp-kit',
    'fanny-pack',
    'satchel',
    'crest-pouch',
    'horizon-clutch',
    'sunglass-holder',
    'stash'
  ];

  // Extra searchable keywords per handle (handles brand terms like gent/muse/backpack/bagpack)
  var SEARCH_SYNONYMS = {
    'backpack': ['backpack', 'bagpack', 'gent', 'men', 'bestseller', 'laptop', 'bag'],
    'nubuck-backpack': ['nubuck', 'backpack', 'bagpack', 'gent', 'men', 'suede', 'bag'],
    'nubuck-urban-exclusive': ['nubuck', 'urban', 'exclusive', 'gent', 'men', 'messenger', 'office', 'professional', 'bag'],
    'urban-exclusive': ['urban', 'exclusive', 'gent', 'men', 'messenger', 'bestseller', 'office', 'professional', 'bag'],
    'metro': ['metro', 'gent', 'men', 'briefcase', 'office', 'professional', 'laptop', 'bag'],
    'metro-vault': ['metro', 'vault', 'gent', 'men', 'briefcase', 'office', 'professional', 'laptop', 'bag'],
    'executive': ['executive', 'gent', 'men', 'briefcase', 'office', 'professional', 'laptop', 'bag'],
    'ceo': ['ceo', 'gent', 'men', 'briefcase', 'office', 'professional', 'laptop', 'bag'],
    'victoria': ['victoria', 'muse', 'women', 'tote', 'office', 'professional', 'handbag', 'bag'],
    'belle': ['belle', 'muse', 'women', 'tote', 'office', 'professional', 'handbag', 'bag'],
    'amara': ['amara', 'muse', 'women', 'backpack', 'bagpack', 'bag'],
    'velora': ['velora', 'muse', 'women', 'backpack', 'bagpack', 'bestseller', 'bag'],
    'dopp-kit': ['dopp', 'kit', 'grooming', 'travel', 'pouch', 'accessories', 'bestseller'],
    'fanny-pack': ['fanny', 'pack', 'crossbody', 'waist', 'sling', 'accessories', 'bestseller'],
    'satchel': ['satchel', 'sling', 'crossbody', 'accessories', 'bag'],
    'crest-pouch': ['crest', 'pouch', 'clutch', 'accessories'],
    'horizon-clutch': ['horizon', 'clutch', 'pouch', 'accessories'],
    'sunglass-holder': ['sunglass', 'holder', 'eyewear', 'case', 'accessories'],
    'stash': ['stash', 'cardholder', 'wallet', 'coin', 'pouch', 'accessories']
  };

  function getRegistry() {
    if (typeof URBAIN_PRODUCTS_REGISTRY !== 'undefined' && URBAIN_PRODUCTS_REGISTRY) {
      return URBAIN_PRODUCTS_REGISTRY;
    }
    if (window.URBAIN_PRODUCTS_REGISTRY) {
      return window.URBAIN_PRODUCTS_REGISTRY;
    }
    return {};
  }

  function normalizeHandle(raw) {
    if (!raw) return null;
    var reg = getRegistry();
    var clean = String(raw).toLowerCase().trim().replace(/[^a-z0-9_-]/g, '');
    if (reg[clean]) return clean;
    if (typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[clean]) {
      var aliased = URBAIN_HANDLE_ALIASES[clean];
      if (reg[aliased]) return aliased;
    }
    // Strip hyphens fallback
    var stripped = clean.replace(/-/g, '');
    if (typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[stripped]) {
      var aliased2 = URBAIN_HANDLE_ALIASES[stripped];
      if (reg[aliased2]) return aliased2;
    }
    return null;
  }

  function getRecentlyViewed() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      var reg = getRegistry();
      var seen = {};
      var result = [];
      for (var i = 0; i < parsed.length; i++) {
        var h = normalizeHandle(parsed[i]);
        if (h && reg[h] && !seen[h]) {
          seen[h] = true;
          result.push(h);
          if (result.length >= MAX_RECENT) break;
        }
      }
      return result;
    } catch (e) {
      return [];
    }
  }

  function recordRecentlyViewed(rawHandle) {
    var handle = normalizeHandle(rawHandle);
    if (!handle) return;
    try {
      var list = getRecentlyViewed().filter(function (h) { return h !== handle; });
      list.unshift(handle);
      if (list.length > MAX_RECENT) list = list.slice(0, MAX_RECENT);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      // Ignore storage quota / privacy mode errors
    }
  }

  function clearRecentlyViewed() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function getOrderedProducts() {
    var reg = getRegistry();
    var seen = {};
    var list = [];
    for (var i = 0; i < FEATURED_ORDER.length; i++) {
      var h = FEATURED_ORDER[i];
      if (reg[h] && !seen[h]) {
        seen[h] = true;
        list.push(reg[h]);
      }
    }
    var keys = Object.keys(reg);
    for (var j = 0; j < keys.length; j++) {
      if (!seen[keys[j]]) {
        seen[keys[j]] = true;
        list.push(reg[keys[j]]);
      }
    }
    return list;
  }

  function scoreProduct(product, query) {
    var q = query.trim().toLowerCase();
    if (!q) return 0;

    var title = String(product.title || '').toLowerCase();
    var handle = String(product.handle || '').toLowerCase();
    var words = title.split(/[\s\-_/]+/).filter(Boolean);
    var synonyms = (SEARCH_SYNONYMS[handle] || []).join(' ');
    var meta = [
      handle.replace(/-/g, ' '),
      product.category || '',
      product.subcategory || '',
      product.style || '',
      product.gender || '',
      (product.collections || []).join(' '),
      synonyms
    ].join(' ').toLowerCase();
    var desc = String(product.description || '').toLowerCase();

    var tokens = q.split(/\s+/).filter(Boolean);

    // Single-token scoring (handles typing 'a', 'am', 'bag', 'vic', etc.)
    if (tokens.length === 1) {
      var tok = tokens[0];
      if (title === tok) return 120;
      if (title.indexOf(tok) === 0) return 100; // Starts with query (e.g. 'a' -> Amara)
      for (var w = 0; w < words.length; w++) {
        if (words[w].indexOf(tok) === 0) return 80; // Any word in title starts with query
      }
      if (title.indexOf(tok) !== -1) return 60; // Title contains query anywhere (e.g. 'a' -> Bagpack, Satchel, Victoria...)
      if (tok.length >= 2 && meta.indexOf(tok) !== -1) return 40; // Category/synonym/handle match (e.g. 'backpack' -> Bagpack, 'gent', 'muse')
      if (tok.length >= 3 && desc.indexOf(tok) !== -1) return 20; // Description match
      return 0;
    }

    // Multi-token scoring: every token must match somewhere
    var combinedAll = title + ' ' + meta + ' ' + desc;
    var allInTitle = true;
    for (var t = 0; t < tokens.length; t++) {
      if (combinedAll.indexOf(tokens[t]) === -1) return 0;
      if (title.indexOf(tokens[t]) === -1) allInTitle = false;
    }
    if (title.indexOf(q) === 0) return 115;
    if (title.indexOf(q) !== -1) return 95;
    if (allInTitle) return 85;
    return 45;
  }

  function searchProducts(query) {
    var all = getOrderedProducts();
    var scored = [];
    for (var i = 0; i < all.length; i++) {
      var s = scoreProduct(all[i], query);
      if (s > 0) {
        scored.push({ product: all[i], score: s, idx: i });
      }
    }
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var ta = String(a.product.title || '').toLowerCase();
      var tb = String(b.product.title || '').toLowerCase();
      if (ta < tb) return -1;
      if (ta > tb) return 1;
      return a.idx - b.idx;
    });
    return scored.map(function (entry) { return entry.product; });
  }

  function injectStyles() {
    if (document.getElementById('urbain-search-drawer-styles')) return;
    var style = document.createElement('style');
    style.id = 'urbain-search-drawer-styles';
    style.textContent = [
      '/* Legacy search modal suppression */',
      '#search-modal-overlay { display: none !important; }',

      '.us-backdrop {',
      '  position: fixed; inset: 0; z-index: 100000;',
      '  background: rgba(12, 16, 14, 0.44);',
      '  backdrop-filter: blur(2px);',
      '  -webkit-backdrop-filter: blur(2px);',
      '  opacity: 0; visibility: hidden; pointer-events: none;',
      '  transition: opacity 0.28s cubic-bezier(0.22, 1, 0.36, 1), visibility 0.28s;',
      '}',
      '.us-backdrop.open {',
      '  opacity: 1; visibility: visible; pointer-events: auto;',
      '}',

      '.us-drawer {',
      '  position: fixed; top: 0; right: 0; bottom: 0; z-index: 100001;',
      '  width: min(620px, 100vw); height: 100%; height: 100dvh; overscroll-behavior: contain;',
      '  background: #FFFFFF;',
      '  color: #141414;',
      '  display: flex; flex-direction: column;',
      '  box-shadow: -12px 0 42px rgba(0, 0, 0, 0.16);',
      '  transform: translateX(100%);',
      '  transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);',
      '  font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;',
      '  -webkit-font-smoothing: antialiased;',
      '}',
      '.us-backdrop.open .us-drawer {',
      '  transform: translateX(0);',
      '}',

      '.us-header {',
      '  display: flex; align-items: center; gap: 10px;',
      '  height: 58px; padding: 0 18px 0 20px;',
      '  border-bottom: 1px solid #E9E9E9;',
      '  flex-shrink: 0; background: #FFFFFF;',
      '}',
      '.us-search-icon {',
      '  width: 17px; height: 17px; color: #555555; flex-shrink: 0;',
      '}',
      '.us-input {',
      '  flex: 1; min-width: 0; border: none; outline: none; background: transparent;',
      '  font-size: 14.5px; font-weight: 400; color: #141414;',
      '  font-family: inherit; padding: 6px 0;',
      '}',
      '.us-input::placeholder { color: #8A8A8A; }',
      '.us-input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }',

      '.us-clear-input-btn {',
      '  border: none; background: transparent; color: #777777;',
      '  font-size: 12px; font-weight: 500; cursor: pointer; padding: 4px 6px;',
      '  font-family: inherit; display: none; transition: color 0.15s;',
      '}',
      '.us-clear-input-btn:hover { color: #111111; }',
      '.us-clear-input-btn.visible { display: inline-flex; align-items: center; }',

      '.us-close-btn {',
      '  width: 32px; height: 32px; border: none; background: transparent;',
      '  color: #555555; cursor: pointer; display: inline-flex;',
      '  align-items: center; justify-content: center; border-radius: 50%;',
      '  transition: background 0.15s, color 0.15s; flex-shrink: 0;',
      '}',
      '.us-close-btn:hover { background: #F2F2F2; color: #111111; }',

      '.us-body {',
      '  flex: 1; overflow-y: auto; overscroll-behavior: contain;',
      '  padding: 16px 20px 36px;',
      '  scrollbar-width: thin;',
      '  scrollbar-color: #D4D4D4 transparent;',
      '}',
      '.us-body::-webkit-scrollbar { width: 5px; }',
      '.us-body::-webkit-scrollbar-thumb { background: #D4D4D4; border-radius: 3px; }',

      '.us-section { margin-bottom: 24px; }',
      '.us-section:last-child { margin-bottom: 0; }',
      '.us-section-head {',
      '  display: flex; align-items: center; justify-content: space-between;',
      '  margin-bottom: 10px;',
      '}',
      '.us-section-title {',
      '  font-size: 12.5px; font-weight: 500; color: #222222;',
      '  letter-spacing: 0.01em; margin: 0;',
      '}',
      '.us-section-count {',
      '  color: #888888; font-weight: 400; margin-left: 4px;',
      '}',
      '.us-action-link {',
      '  border: none; background: transparent; padding: 2px 0;',
      '  font-size: 12.5px; font-weight: 400; color: #8A8A8A;',
      '  cursor: pointer; font-family: inherit; transition: color 0.15s;',
      '}',
      '.us-action-link:hover { color: #111111; text-decoration: underline; }',

      '.us-grid {',
      '  display: grid;',
      '  grid-template-columns: repeat(2, minmax(0, 1fr));',
      '  gap: 18px 12px;',
      '}',

      '.us-card {',
      '  display: flex; flex-direction: column;',
      '  text-decoration: none !important; color: inherit;',
      '  group: true; cursor: pointer;',
      '}',
      '.us-card-img-wrap {',
      '  position: relative; width: 100%; aspect-ratio: 4 / 5;',
      '  background: #F4F5F6; overflow: hidden;',
      '  border-radius: 2px;',
      '}',
      '.us-card-img {',
      '  width: 100%; height: 100%; object-fit: cover; display: block;',
      '  transform: scale(1); transform-origin: center center;',
      '  transition: transform 0.4s cubic-bezier(0.22, 1, 0.36, 1);',
      '}',
      '.us-card:hover .us-card-img { transform: scale(1.02); }',

      '.us-card-meta {',
      '  padding: 8px 2px 2px;',
      '  display: flex; flex-direction: column; gap: 3px;',
      '}',
      '.us-card-title {',
      '  font-size: 12.5px; font-weight: 400; color: #1E1E1E;',
      '  line-height: 1.3; margin: 0;',
      '  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
      '}',
      '.us-card-title.us-italic {',
      '  font-style: italic; font-weight: 600; letter-spacing: 0.01em;',
      '}',
      '.us-card:hover .us-card-title { color: #122118; text-decoration: underline; text-underline-offset: 2px; }',
      '.us-card-price {',
      '  font-size: 12.5px; font-weight: 500; color: #4A4A4A;',
      '  line-height: 1.3; margin: 0;',
      '}',

      '.us-empty {',
      '  text-align: center; padding: 54px 20px;',
      '}',
      '.us-empty-title {',
      '  font-size: 14px; font-weight: 500; color: #1E1E1E; margin: 0 0 8px;',
      '}',
      '.us-empty-sub {',
      '  font-size: 12.5px; color: #777777; margin: 0 0 18px; line-height: 1.5;',
      '}',
      '.us-empty-btn {',
      '  border: 1px solid #122118; background: #122118; color: #FFFFFF;',
      '  padding: 9px 18px; font-size: 12px; font-weight: 500;',
      '  letter-spacing: 0.06em; text-transform: uppercase; cursor: pointer;',
      '  font-family: inherit; transition: opacity 0.2s;',
      '}',
      '.us-empty-btn:hover { opacity: 0.88; }',

      '@media (max-width: 520px) {',
      '  .us-drawer { width: 100vw; }',
      '  .us-header { padding: 0 14px 0 16px; }',
      '  .us-body { padding: 14px 16px 32px; }',
      '  .us-grid { gap: 16px 10px; }',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  var backdropEl = null;
  var inputEl = null;
  var clearInputBtn = null;
  var bodyEl = null;
  var isOpen = false;

  function createProductCard(product) {
    var a = document.createElement('a');
    a.className = 'us-card';
    a.href = 'product.html?item=' + encodeURIComponent(product.handle);
    a.setAttribute('data-urbain-handle', product.handle);

    a.addEventListener('click', function () {
      recordRecentlyViewed(product.handle);
    });

    var imgWrap = document.createElement('div');
    imgWrap.className = 'us-card-img-wrap';

    var img = document.createElement('img');
    img.className = 'us-card-img';
    img.src = (product.images && product.images[0]) ? product.images[0] : '';
    img.alt = product.title || '';
    img.loading = 'lazy';
    imgWrap.appendChild(img);

    var meta = document.createElement('div');
    meta.className = 'us-card-meta';

    var titleEl = document.createElement('div');
    var titleStr = String(product.title || '');
    var isAllCaps = titleStr.length > 3 && titleStr === titleStr.toUpperCase();
    titleEl.className = isAllCaps ? 'us-card-title us-italic' : 'us-card-title';
    titleEl.textContent = titleStr;

    var priceEl = document.createElement('div');
    priceEl.className = 'us-card-price';
    priceEl.textContent = product.price || '';

    meta.appendChild(titleEl);
    meta.appendChild(priceEl);

    a.appendChild(imgWrap);
    a.appendChild(meta);
    return a;
  }

  function buildSection(titleText, countNum, actionLabel, onAction, products) {
    var sec = document.createElement('div');
    sec.className = 'us-section';

    var head = document.createElement('div');
    head.className = 'us-section-head';

    var h = document.createElement('h3');
    h.className = 'us-section-title';
    h.textContent = titleText;
    if (typeof countNum === 'number') {
      var cnt = document.createElement('span');
      cnt.className = 'us-section-count';
      cnt.textContent = '(' + countNum + ')';
      h.appendChild(cnt);
    }
    head.appendChild(h);

    if (actionLabel && typeof onAction === 'function') {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'us-action-link';
      btn.textContent = actionLabel;
      btn.addEventListener('click', onAction);
      head.appendChild(btn);
    }

    sec.appendChild(head);

    var grid = document.createElement('div');
    grid.className = 'us-grid';
    for (var i = 0; i < products.length; i++) {
      grid.appendChild(createProductCard(products[i]));
    }
    sec.appendChild(grid);
    return sec;
  }

  function renderDrawerContent() {
    if (!bodyEl) return;
    var query = inputEl ? inputEl.value : '';
    var trimmed = query.trim();

    if (clearInputBtn) {
      if (trimmed.length > 0) {
        clearInputBtn.classList.add('visible');
      } else {
        clearInputBtn.classList.remove('visible');
      }
    }

    bodyEl.textContent = '';

    if (trimmed.length > 0) {
      var matches = searchProducts(trimmed);
      if (matches.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'us-empty';

        var et = document.createElement('p');
        et.className = 'us-empty-title';
        et.textContent = 'No products found for "' + trimmed + '"';

        var es = document.createElement('p');
        es.className = 'us-empty-sub';
        es.textContent = 'Try searching by product name like Amara, Bagpack, Metro Vault, Victoria, or Dopp Kit.';

        var eb = document.createElement('button');
        eb.type = 'button';
        eb.className = 'us-empty-btn';
        eb.textContent = 'View All Products';
        eb.addEventListener('click', function () {
          if (inputEl) {
            inputEl.value = '';
            inputEl.focus();
          }
          renderDrawerContent();
        });

        empty.appendChild(et);
        empty.appendChild(es);
        empty.appendChild(eb);
        bodyEl.appendChild(empty);
        return;
      }

      bodyEl.appendChild(
        buildSection('Products', matches.length, null, null, matches)
      );
      return;
    }

    // Empty query view: 1) Recently viewed (up to 8) + Clear, 2) Products
    var reg = getRegistry();
    var recentHandles = getRecentlyViewed();
    var recentProducts = [];
    for (var i = 0; i < recentHandles.length; i++) {
      if (reg[recentHandles[i]]) {
        recentProducts.push(reg[recentHandles[i]]);
      }
    }

    if (recentProducts.length > 0) {
      bodyEl.appendChild(
        buildSection('Recently viewed', null, 'Clear', function () {
          clearRecentlyViewed();
          renderDrawerContent();
        }, recentProducts)
      );
    }

    var allProducts = getOrderedProducts();
    if (allProducts.length > 0) {
      bodyEl.appendChild(
        buildSection('Products', null, null, null, allProducts)
      );
    }
  }

  function ensureDrawerDOM() {
    if (backdropEl) return;
    injectStyles();

    backdropEl = document.createElement('div');
    backdropEl.id = 'urbain-search-backdrop';
    backdropEl.className = 'us-backdrop';
    backdropEl.setAttribute('aria-hidden', 'true');

    backdropEl.addEventListener('click', function (e) {
      if (e.target === backdropEl) {
        toggleUrbainSearch(false);
      }
    });

    var drawer = document.createElement('aside');
    drawer.id = 'urbain-search-drawer';
    drawer.className = 'us-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', 'Search URBAIN products');

    // Header
    var header = document.createElement('div');
    header.className = 'us-header';

    var searchSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    searchSvg.setAttribute('viewBox', '0 0 24 24');
    searchSvg.setAttribute('fill', 'none');
    searchSvg.setAttribute('stroke', 'currentColor');
    searchSvg.setAttribute('stroke-width', '1.7');
    searchSvg.setAttribute('stroke-linecap', 'round');
    searchSvg.setAttribute('stroke-linejoin', 'round');
    searchSvg.setAttribute('class', 'us-search-icon');
    var circ = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circ.setAttribute('cx', '11');
    circ.setAttribute('cy', '11');
    circ.setAttribute('r', '7.5');
    var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', '20.5');
    line.setAttribute('y1', '20.5');
    line.setAttribute('x2', '16.5');
    line.setAttribute('y2', '16.5');
    searchSvg.appendChild(circ);
    searchSvg.appendChild(line);

    inputEl = document.createElement('input');
    inputEl.type = 'search';
    inputEl.id = 'urbain-search-input';
    inputEl.className = 'us-input';
    inputEl.placeholder = 'Search';
    inputEl.autocomplete = 'off';
    inputEl.setAttribute('aria-label', 'Search products');
    var inputTimer = null;
    inputEl.addEventListener('input', function () {
      if (inputTimer) clearTimeout(inputTimer);
      inputTimer = setTimeout(function () {
        renderDrawerContent();
        if (bodyEl) bodyEl.scrollTop = 0;
      }, 120);
    });
    inputEl.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var firstCard = bodyEl ? bodyEl.querySelector('.us-card') : null;
        if (firstCard && inputEl.value.trim().length > 0) {
          firstCard.click();
        }
      }
    });

    clearInputBtn = document.createElement('button');
    clearInputBtn.type = 'button';
    clearInputBtn.className = 'us-clear-input-btn';
    clearInputBtn.textContent = 'Clear';
    clearInputBtn.addEventListener('click', function () {
      inputEl.value = '';
      renderDrawerContent();
      inputEl.focus();
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'us-close-btn';
    closeBtn.setAttribute('aria-label', 'Close search');
    closeBtn.addEventListener('click', function () {
      toggleUrbainSearch(false);
    });

    var closeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    closeSvg.setAttribute('width', '18');
    closeSvg.setAttribute('height', '18');
    closeSvg.setAttribute('viewBox', '0 0 24 24');
    closeSvg.setAttribute('fill', 'none');
    closeSvg.setAttribute('stroke', 'currentColor');
    closeSvg.setAttribute('stroke-width', '1.8');
    closeSvg.setAttribute('stroke-linecap', 'round');
    var l1 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l1.setAttribute('x1', '18'); l1.setAttribute('y1', '6');
    l1.setAttribute('x2', '6'); l1.setAttribute('y2', '18');
    var l2 = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    l2.setAttribute('x1', '6'); l2.setAttribute('y1', '6');
    l2.setAttribute('x2', '18'); l2.setAttribute('y2', '18');
    closeSvg.appendChild(l1);
    closeSvg.appendChild(l2);
    closeBtn.appendChild(closeSvg);

    header.appendChild(searchSvg);
    header.appendChild(inputEl);
    header.appendChild(clearInputBtn);
    header.appendChild(closeBtn);

    // Body
    bodyEl = document.createElement('div');
    bodyEl.id = 'urbain-search-body';
    bodyEl.className = 'us-body';

    drawer.appendChild(header);
    drawer.appendChild(bodyEl);
    backdropEl.appendChild(drawer);
    document.body.appendChild(backdropEl);
  }

  function toggleUrbainSearch(open) {
    ensureDrawerDOM();
    var next = typeof open === 'boolean' ? open : !isOpen;
    isOpen = next;

    if (next) {
      renderDrawerContent();
      backdropEl.classList.add('open');
      backdropEl.setAttribute('aria-hidden', 'false');
      document.documentElement.style.overflow = 'hidden';
      setTimeout(function () {
        if (inputEl) inputEl.focus();
      }, 60);
    } else {
      backdropEl.classList.remove('open');
      backdropEl.setAttribute('aria-hidden', 'true');
      document.documentElement.style.overflow = '';
    }
  }

  // Track product clicks & product page visits automatically
  function initRecentlyViewedTracking() {
    // 1. If currently on product.html, record the viewed product immediately
    var path = (window.location.pathname || '').toLowerCase();
    if (path.indexOf('product.html') !== -1) {
      try {
        var params = new URLSearchParams(window.location.search);
        var rawParam = params.get('item') || params.get('handle') || params.get('product') || params.get('id') || params.get('style');
        if (rawParam) {
          recordRecentlyViewed(rawParam);
        }
      } catch (e) {}
    }

    // 2. Delegated click listener for any link to product.html?item=... or data-handle across all pages
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;

      // Intercept any Search icon button clicks cleanly
      var searchBtn = target.closest('.util-icon-btn[title="Search"], .header-icon-btn[title="Search"], a[href="#search"]');
      if (searchBtn) {
        e.preventDefault();
        e.stopPropagation();
        toggleUrbainSearch(true);
        return;
      }

      // Track product link clicks
      var link = target.closest('a[href*="product.html"]');
      if (link) {
        var href = link.getAttribute('href') || '';
        var qIdx = href.indexOf('?');
        if (qIdx !== -1) {
          try {
            var sp = new URLSearchParams(href.slice(qIdx));
            var h = sp.get('item') || sp.get('handle') || sp.get('product') || sp.get('id') || sp.get('style');
            if (h) recordRecentlyViewed(h);
          } catch (err) {}
        }
      }
    }, true);

    // 3. Wrap urbain.html openProductModal(key) so clicking cards on the homepage also records Recently viewed
    if (typeof window.openProductModal === 'function' && !window.openProductModal.__urbainTracked) {
      var origOpen = window.openProductModal;
      var wrappedOpen = function (key) {
        if (key) recordRecentlyViewed(key);
        return origOpen.apply(this, arguments);
      };
      wrappedOpen.__urbainTracked = true;
      window.openProductModal = wrappedOpen;
    }

    // 4. Close on Escape key
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) {
        toggleUrbainSearch(false);
      }
    });
  }

  // Expose unified global API (overrides legacy per-page toggleSearchModal cleanly)
  window.toggleSearchModal = toggleUrbainSearch;
  window.urbainSearch = {
    open: function () { toggleUrbainSearch(true); },
    close: function () { toggleUrbainSearch(false); },
    toggle: toggleUrbainSearch,
    recordView: recordRecentlyViewed,
    getRecentlyViewed: getRecentlyViewed,
    clearRecentlyViewed: clearRecentlyViewed,
    search: searchProducts
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initRecentlyViewedTracking);
  } else {
    initRecentlyViewedTracking();
  }
})();
