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

    function toggleFilterBox(boxId) {
      document.querySelectorAll('.filter-popover-box').forEach(b => {
        if (b.id === boxId) b.classList.toggle('open');
        else b.classList.remove('open');
      });
    }

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.filter-popover-wrap')) {
        document.querySelectorAll('.filter-popover-box').forEach(b => b.classList.remove('open'));
      }
    });

    function setGridCols(cols) {
      const grid = document.getElementById('main-products-grid');
      if (!grid) return;
      grid.classList.toggle('cols-3', cols === 3);
      document.getElementById('grid-btn-5')?.classList.toggle('active', cols !== 3);
      document.getElementById('grid-btn-3')?.classList.toggle('active', cols === 3);
    }

    function applyCatalogFilters() {
      const avail = document.querySelector('input[name="avail_filter"]:checked')?.value || 'all';
      const price = document.querySelector('input[name="price_filter"]:checked')?.value || 'all';
      const params = new URLSearchParams(window.location.search);
      const genderParam = (params.get('gender') || '').toLowerCase().trim();

      const cards = Array.from(document.querySelectorAll('#main-products-grid .product-card'));
      let visibleCount = 0;

      cards.forEach(card => {
        const stock = Number(card.getAttribute('data-stock') || '1');
        const pnum = Number(card.getAttribute('data-price') || '0');
        const cols = (card.getAttribute('data-collections') || '').split(',');
        const isDefaultHidden = card.getAttribute('data-default-hidden') === '1';

        let matchGender = true;
        if (genderParam === 'women') {
          matchGender = cols.includes('women');
        } else if (genderParam === 'men') {
          matchGender = cols.includes('men');
        } else {
          matchGender = !isDefaultHidden;
        }

        let matchAvail = true;
        if (avail === 'instock') matchAvail = stock > 0;
        else if (avail === 'outofstock') matchAvail = stock === 0;

        let matchPrice = true;
        if (price === 'under2500') matchPrice = pnum < 2500;
        else if (price === '2500plus') matchPrice = pnum >= 2500;

        const show = matchGender && matchAvail && matchPrice;
        card.style.display = show ? '' : 'none';
        if (show) visibleCount++;
      });

      const lbl = document.getElementById('items-count-label');
      if (lbl) lbl.textContent = visibleCount + (visibleCount === 1 ? ' item' : ' items');
    }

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

    document.addEventListener('DOMContentLoaded', () => {
      applyCatalogFilters();
    });
  
