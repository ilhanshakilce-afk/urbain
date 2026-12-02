    let currentGenderScope = 'all'; // default to 'all' (both Men's & Women's Professionals)

    function toggleMobileDrawer(open) {
      const el = document.getElementById('mobile-drawer-overlay');
      if (el) el.classList.toggle('open', !!open);
    }
    window.toggleDrawer = toggleMobileDrawer;

    function toggleSearchModal(open) {
      const el = document.getElementById('search-modal-overlay');
      if (el) {
        el.classList.toggle('open', !!open);
        if (open) {
          const inp = document.getElementById('live-search-input');
          if (inp) { inp.focus(); runLiveSearch(inp.value); }
        }
      }
    }

    function toggleCartDrawer(open) {
      const el = document.getElementById('cart-drawer-overlay');
      if (el) el.classList.toggle('open', !!open);
    }

    function closeAllPopovers() {
      document.querySelectorAll('.filter-popover-box').forEach(b => b.classList.remove('open'));
      document.querySelectorAll('.filter-popover-wrap').forEach(w => w.classList.remove('open'));
      document.getElementById('sort-popover')?.classList.remove('open');
      document.querySelector('.sort-popover-wrap')?.classList.remove('open');
    }

    function toggleFilterPopover(id, btn) {
      const box = document.getElementById(id);
      const wrap = btn ? btn.closest('.filter-popover-wrap') : null;
      const isOpen = box ? box.classList.contains('open') : false;
      closeAllPopovers();
      if (!isOpen && box) {
        box.classList.add('open');
        if (wrap) wrap.classList.add('open');
      }
    }

    function toggleSortPopover(btn) {
      const box = document.getElementById('sort-popover');
      const wrap = btn ? btn.closest('.sort-popover-wrap') : null;
      const isOpen = box ? box.classList.contains('open') : false;
      closeAllPopovers();
      if (!isOpen && box) {
        box.classList.add('open');
        if (wrap) wrap.classList.add('open');
      }
    }

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.filter-popover-wrap') && !e.target.closest('.sort-popover-wrap')) {
        closeAllPopovers();
      }
    });

    // Global, Rock-Solid Grid Columns Controller (4 vs 8 items per row)
    function setGridCols(cols) {
      const grid = document.getElementById('main-products-grid');
      const btn4 = document.getElementById('grid-btn-4');
      const btn7 = document.getElementById('grid-btn-7');
      const isSeven = (String(cols) === '7' || Number(cols) === 7);

      if (grid) {
        grid.classList.remove('cols-4', 'cols-7', 'cols-3', 'cols-6');
        if (isSeven) {
          grid.classList.add('cols-7');
        } else {
          grid.classList.add('cols-4');
        }
      }

      if (btn4) {
        if (isSeven) btn4.classList.remove('active');
        else btn4.classList.add('active');
      }
      if (btn7) {
        if (isSeven) btn7.classList.add('active');
        else btn7.classList.remove('active');
      }

      try {
        localStorage.setItem('urbain_grid_cols', isSeven ? '7' : '4');
      } catch(e) {}
    }

    function parseNumericPrice(str) {
      if (!str) return 0;
      const cleaned = String(str).replace(/[^\d.]/g, '');
      return parseFloat(cleaned) || 0;
    }

    function formatNumberWithCommas(num) {
      return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function handlePriceInput(inputEl, field) {
      applyCatalogFilters();
    }

    function resetPriceFilter() {
      const minInp = document.getElementById('price-min-input');
      const maxInp = document.getElementById('price-max-input');
      if (minInp) minInp.value = '0';
      const maxDefault = (currentGenderScope === 'women') ? '3,490.00' : '4,690.00';
      if (maxInp) maxInp.value = maxDefault;
      applyCatalogFilters();
    }

    function selectSortOption(mode, element) {
      document.querySelectorAll('.sort-opt-btn, .sort-option-item').forEach(el => el.classList.remove('active'));
      if (element) element.classList.add('active');
      closeAllPopovers();
      applyCatalogSort(mode);
    }

    /* ---------------------------------------------------------
       GENDER SCOPE SELECTOR (For Men / For Women / All)
       --------------------------------------------------------- */
    function setGenderScope(scope, updateUrl = true) {
      currentGenderScope = scope;

      document.querySelectorAll('.category-tab-pill').forEach(btn => btn.classList.remove('active'));
      const activeBtn = document.getElementById('tab-scope-' + scope);
      if (activeBtn) activeBtn.classList.add('active');

      // Reset active sort option to featured when switching categories
      document.querySelectorAll('.sort-option-item').forEach(el => el.classList.remove('active'));
      document.querySelector('.sort-option-item[data-sort="featured"]')?.classList.add('active');
      applyCatalogSort('featured');

      // Update max price hint according to category
      const maxHint = document.querySelector('.price-highest-hint');
      const maxInp = document.getElementById('price-max-input');
      const highestPrice = (scope === 'women') ? '3,490.00' : '4,690.00';
      if (maxHint) maxHint.textContent = 'The highest price is Tk ' + highestPrice;
      if (maxInp && (maxInp.value === '3,490.00' || maxInp.value === '4,690.00')) {
        maxInp.value = highestPrice;
      }

      if (updateUrl) {
        const url = new URL(window.location);
        if (scope === 'all') url.searchParams.delete('gender');
        else url.searchParams.set('gender', scope);
        window.history.replaceState({}, '', url);
      }

      applyCatalogFilters();
    }

    function applyCatalogFilters() {
      const inStockChecked = document.getElementById('avail-in-stock')?.checked || false;
      const outOfStockChecked = document.getElementById('avail-out-of-stock')?.checked || false;

      const minInp = document.getElementById('price-min-input');
      const maxInp = document.getElementById('price-max-input');

      const minVal = parseNumericPrice(minInp ? minInp.value : '0');
      const rawMax = maxInp ? maxInp.value.trim() : '';
      const maxVal = (rawMax !== '') ? parseNumericPrice(rawMax) : 999999;

      const cards = Array.from(document.querySelectorAll('#main-products-grid .product-card'));
      let visibleCount = 0;

      cards.forEach(card => {
        const stock = Number(card.getAttribute('data-stock') || '1');
        const pnum = Number(card.getAttribute('data-price') || '0');
        const gender = card.getAttribute('data-gender') || 'men';

        // 1. Gender scope match
        let matchGender = true;
        if (currentGenderScope === 'men') matchGender = (gender === 'men');
        else if (currentGenderScope === 'women') matchGender = (gender === 'women');
        else matchGender = true;

        // 2. Availability filter
        let matchAvail = true;
        if (inStockChecked && !outOfStockChecked) {
          matchAvail = (stock > 0);
        } else if (!inStockChecked && outOfStockChecked) {
          matchAvail = (stock === 0);
        } else {
          matchAvail = true;
        }

        // 3. Price filter
        let matchPrice = (pnum >= minVal && pnum <= maxVal);

        const show = matchGender && matchAvail && matchPrice;
        card.style.display = show ? '' : 'none';
        if (show) visibleCount++;
      });

      const lbl = document.getElementById('items-count-label');
      if (lbl) {
        lbl.textContent = visibleCount + (visibleCount === 1 ? ' item' : ' items');
      }
    }

    /* ---------------------------------------------------------
       SORTING LOGIC
       --------------------------------------------------------- */
    function applyCatalogSort(mode) {
      const grid = document.getElementById('main-products-grid');
      if (!grid) return;
      const cards = Array.from(grid.querySelectorAll('.product-card'));

      cards.sort((a, b) => {
        const idxA = Number(a.getAttribute('data-index') || '0');
        const idxB = Number(b.getAttribute('data-index') || '0');
        const titleA = (a.getAttribute('data-title') || '').toLowerCase();
        const titleB = (b.getAttribute('data-title') || '').toLowerCase();
        const priceA = Number(a.getAttribute('data-price') || '0');
        const priceB = Number(b.getAttribute('data-price') || '0');

        if (mode === 'az') return titleA.localeCompare(titleB);
        if (mode === 'za') return titleB.localeCompare(titleA);
        if (mode === 'price_asc') return priceA - priceB;
        if (mode === 'price_desc') return priceB - priceA;
        if (mode === 'date_desc') return idxB - idxA;
        if (mode === 'date_asc') return idxA - idxB;
        return idxA - idxB;
      });

      cards.forEach(c => grid.appendChild(c));
    }

    // Robust Mega-Dropdown Controller (Hover bridge + 200ms grace period + Click-toggle)
    function initMegaDropdowns() {
      const dropdowns = document.querySelectorAll('.nav-dropdown-wrap');

      dropdowns.forEach(function(wrap) {
        const btn = wrap.querySelector('.nav-trigger-btn');
        let closeTimer = null;

        // Hover handling with 200ms grace period so moving downward into menu never closes
        wrap.addEventListener('mouseenter', function() {
          if (closeTimer) {
            clearTimeout(closeTimer);
            closeTimer = null;
          }
          dropdowns.forEach(function(w) {
            if (w !== wrap) {
              w.classList.remove('is-open');
              const ob = w.querySelector('.nav-trigger-btn');
              if (ob) ob.setAttribute('aria-expanded', 'false');
            }
          });
          wrap.classList.add('is-open');
          if (btn) btn.setAttribute('aria-expanded', 'true');
        });

        wrap.addEventListener('mouseleave', function() {
          closeTimer = setTimeout(function() {
            wrap.classList.remove('is-open');
            if (btn) btn.setAttribute('aria-expanded', 'false');
          }, 200);
        });

        // Click handling: navigate directly on desktop (hover opens dropdown); toggle on touch
        if (btn) {
          btn.addEventListener('click', function(e) {
            const targetHref = btn.getAttribute('data-href');
            const isHoverDevice = window.matchMedia && window.matchMedia('(hover: hover)').matches;
            if (targetHref && (isHoverDevice || wrap.classList.contains('is-open'))) {
              window.location.href = targetHref;
              return;
            }
            e.preventDefault();
            e.stopPropagation();
            if (closeTimer) {
              clearTimeout(closeTimer);
              closeTimer = null;
            }
            const wasOpen = wrap.classList.contains('is-open');
            dropdowns.forEach(function(w) { 
              w.classList.remove('is-open');
              const b = w.querySelector('.nav-trigger-btn');
              if (b) b.setAttribute('aria-expanded', 'false');
            });
            if (!wasOpen) {
              wrap.classList.add('is-open');
              btn.setAttribute('aria-expanded', 'true');
            }
          });
        }
      });

      // Close dropdown when clicking outside
      document.addEventListener('click', function(e) {
        if (!e.target.closest('.nav-dropdown-wrap')) {
          dropdowns.forEach(function(w) { 
            w.classList.remove('is-open');
            const b = w.querySelector('.nav-trigger-btn');
            if (b) b.setAttribute('aria-expanded', 'false');
          });
        }
      });
    }

    function handleScrollHeader() {
      const header = document.getElementById('posh-header');
      const scrollY = window.scrollY || window.pageYOffset;
      if (scrollY > 20 || window.location.search.includes('scrolled_preview=1')) {
        if (header) header.classList.add('scrolled');
        document.body.classList.add('is-scrolled');
      } else {
        if (header) header.classList.remove('scrolled');
        document.body.classList.remove('is-scrolled');
      }
    }

    window.addEventListener('scroll', handleScrollHeader, { passive: true });

    function runLiveSearch(query) {
      const container = document.getElementById('live-search-results');
      if (!container || typeof URBAIN_PRODUCTS_REGISTRY === 'undefined') return;
      container.textContent = '';
      const q = (query || '').toLowerCase().trim();

      if (!q) {
        const pEmpty = document.createElement('p');
        pEmpty.style.cssText = 'color:#777777; font-size:0.85rem;';
        pEmpty.textContent = 'Type to search all products...';
        container.appendChild(pEmpty);
        return;
      }

      const matches = Object.entries(URBAIN_PRODUCTS_REGISTRY).filter(([handle, item]) => {
        return (item.title && item.title.toLowerCase().includes(q)) ||
               (item.subtitle && item.subtitle.toLowerCase().includes(q));
      });

      if (matches.length === 0) {
        const pNone = document.createElement('p');
        pNone.style.cssText = 'color:#777777; font-size:0.85rem;';
        pNone.textContent = 'No products found.';
        container.appendChild(pNone);
        return;
      }

      matches.forEach(([handle, item]) => {
        const link = document.createElement('a');
        link.href = 'product.html?item=' + encodeURIComponent(handle);
        link.className = 'search-result-item';

        const img = document.createElement('img');
        img.src = (item.images && item.images[0]) ? item.images[0] : 'extracted_assets/urbain_monogram_icon.svg';
        img.alt = item.title;
        img.className = 'search-result-thumb';

        const info = document.createElement('div');
        const titleDiv = document.createElement('div');
        titleDiv.style.fontWeight = '600';
        titleDiv.style.fontSize = '0.85rem';
        titleDiv.textContent = item.title;

        const priceDiv = document.createElement('div');
        priceDiv.style.fontSize = '0.80rem';
        priceDiv.style.color = '#777777';
        priceDiv.textContent = item.priceFormatted || '';

        info.appendChild(titleDiv);
        info.appendChild(priceDiv);

        link.appendChild(img);
        link.appendChild(info);
        container.appendChild(link);
      });
    }

    // Initialize from URL query param
    document.addEventListener('DOMContentLoaded', () => {
      initMegaDropdowns();

      // Apply URL gender scope (?gender=men, ?gender=women, or all)
      try {
        const p = new URLSearchParams(window.location.search);
        const g = (p.get('gender') || 'all').toLowerCase().trim();
        if (g === 'women' || g === 'men') {
          setGenderScope(g, false);
        } else {
          setGenderScope('all', false);
        }
      } catch(e) {
        setGenderScope('all', false);
      }

      // Enforce user's grid column preference (default 4, or saved 7)
      try {
        const p = new URLSearchParams(window.location.search);
        const saved = localStorage.getItem('urbain_grid_cols');
        if (p.get('cols') === '7' || (!p.has('cols') && saved === '7')) {
          setGridCols(7);
        } else {
          setGridCols(4);
        }
      } catch(e) {
        setGridCols(4);
      }

      handleScrollHeader();
    });
  
