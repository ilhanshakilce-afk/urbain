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

    /* ---------------------------------------------------------
       POPOVER CONTROLS (Availability, Price, Sort)
       --------------------------------------------------------- */
    function toggleFilterPopover(popoverId, btn) {
      const target = document.getElementById(popoverId);
      const isAlreadyOpen = target && target.classList.contains('open');

      closeAllPopovers();

      if (!isAlreadyOpen && target) {
        target.classList.add('open');
        if (btn) btn.classList.add('open');
      }
    }

    function toggleSortPopover(btn) {
      const popover = document.getElementById('sort-popover');
      const isAlreadyOpen = popover && popover.classList.contains('open');

      closeAllPopovers();

      if (!isAlreadyOpen && popover) {
        popover.classList.add('open');
        if (btn) btn.classList.add('open');
      }
    }

    function closeAllPopovers() {
      document.querySelectorAll('.filter-popover-box, .sort-popover-box').forEach(el => el.classList.remove('open'));
      document.querySelectorAll('.filter-dropdown-btn, .sort-dropdown-btn').forEach(btn => btn.classList.remove('open'));
    }

    // Close on click outside popovers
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

    /* ---------------------------------------------------------
       DYNAMIC PRICE FILTER & AVAILABILITY LOGIC
       --------------------------------------------------------- */
    function parseNumericPrice(val) {
      if (!val) return 0;
      const cleaned = String(val).replace(/[^0-9.]/g, '');
      return parseFloat(cleaned) || 0;
    }

    function handlePriceInput(inputEl, type) {
      initMegaDropdowns();
      applyCatalogFilters();
    }

    function resetPriceFilter() {
      const minInp = document.getElementById('price-min-input');
      const maxInp = document.getElementById('price-max-input');
      if (minInp) minInp.value = '0';
      if (maxInp) maxInp.value = '4,690.00';
      initMegaDropdowns();
      applyCatalogFilters();
    }

    function selectSortOption(mode, element) {
      document.querySelectorAll('.sort-opt-btn, .sort-option-item').forEach(el => el.classList.remove('active'));
      if (element) element.classList.add('active');
      closeAllPopovers();
      applyCatalogSort(mode);
    }

    function applyCatalogFilters() {
      const inStockChecked = document.getElementById('avail-in-stock')?.checked || false;
      const outOfStockChecked = document.getElementById('avail-out-of-stock')?.checked || false;

      const minInp = document.getElementById('price-min-input');
      const maxInp = document.getElementById('price-max-input');

      const minVal = parseNumericPrice(minInp ? minInp.value : '0');
      // If user clears max input, treat as unbounded; otherwise strictly enforce entered max price
      const rawMax = maxInp ? maxInp.value.trim() : '';
      const maxVal = (rawMax !== '') ? parseNumericPrice(rawMax) : 999999;

      const params = new URLSearchParams(window.location.search);
      const genderParam = (params.get('gender') || '').toLowerCase().trim();

      const cards = Array.from(document.querySelectorAll('#main-products-grid .product-card'));
      let visibleCount = 0;

      cards.forEach(card => {
        const stock = Number(card.getAttribute('data-stock') || '1');
        const pnum = Number(card.getAttribute('data-price') || '0');
        const cols = (card.getAttribute('data-collections') || '').split(',');
        const isDefaultHidden = card.getAttribute('data-default-hidden') === '1';

        // 1. Gender / Scope Filter
        let matchGender = true;
        if (genderParam === 'women') {
          matchGender = cols.includes('women');
        } else if (genderParam === 'men') {
          matchGender = cols.includes('men');
        } else {
          matchGender = !isDefaultHidden;
        }

        // 2. Availability Filter
        let matchAvail = true;
        if (inStockChecked && !outOfStockChecked) {
          matchAvail = (stock > 0);
        } else if (!inStockChecked && outOfStockChecked) {
          matchAvail = (stock === 0);
        } else {
          matchAvail = true; // Both checked or neither checked: show all
        }

        // 3. Price Filter: Strict Min & Max cutoff
        // If max is 3490, anything > 3490 (e.g. 3590, 3990, 4490, 4690) is hidden!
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
        // 'featured', 'relevant', 'bestselling'
        return idxA - idxB;
      });

      cards.forEach(c => grid.appendChild(c));
    }

    function runLiveSearch(query) {
      const container = document.getElementById('live-search-results');
      if (!container || typeof URBAIN_PRODUCTS_REGISTRY === 'undefined') return;
      container.textContent = '';
      const q = (query || '').toLowerCase().trim();
      const entries = Object.entries(URBAIN_PRODUCTS_REGISTRY);

      entries.forEach(([handle, item]) => {
        if (!q || item.title.toLowerCase().includes(q) || (item.category || '').toLowerCase().includes(q)) {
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
          titleDiv.style.fontSize = '0.84rem';
          titleDiv.textContent = item.title;

          const priceDiv = document.createElement('div');
          priceDiv.style.fontSize = '0.78rem';
          priceDiv.style.color = '#666666';
          priceDiv.textContent = item.price;

          info.appendChild(titleDiv);
          info.appendChild(priceDiv);
          link.appendChild(img);
          link.appendChild(info);
          container.appendChild(link);
        }
      });
    }

    // Robust Mega-Dropdown Controller (Hover bridge + 200ms grace period + Click-toggle)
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

    document.addEventListener('DOMContentLoaded', () => {
      initMegaDropdowns();
      applyCatalogFilters();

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
  
