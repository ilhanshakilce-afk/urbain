/* ==========================================================================
   URBAIN — 5/8-Col Exact 4:5 Studio Cards, Multi-Photo Cursor Scrub &
   Interactive Active-Ring Color Swatches Across ALL URBAIN Pages
   ========================================================================== */
(function () {
  'use strict';

  // Visually verified ground-truth color variants & per-photo color tags for all 19 products
  var PRODUCT_COLOR_MAP = {
    'backpack': {
      variants: [
        { key: 'black', label: 'Obsidian Black', hex: '#1C1D1F', firstIdx: 0 },
        { key: 'brown', label: 'Chestnut Brown', hex: '#6B442A', firstIdx: 1 }
      ],
      photoColors: ['black', 'brown', 'black', 'black', 'black', 'black', 'brown', 'brown', 'brown']
    },
    'nubuck-urban-exclusive': {
      variants: [
        { key: 'brown', label: 'Nubuck Brown', hex: '#6B442A', firstIdx: 0 }
      ],
      photoColors: ['brown', 'brown', 'brown', 'brown', 'brown']
    },
    'nubuck-backpack': {
      variants: [
        { key: 'brown', label: 'Nubuck Brown', hex: '#6B442A', firstIdx: 0 },
        { key: 'black', label: 'Nubuck Black', hex: '#1C1D1F', firstIdx: 1 }
      ],
      photoColors: ['brown', 'black', 'brown', 'brown', 'black', 'black', 'black', 'black', 'brown']
    },
    'metro': {
      variants: [
        { key: 'brown', label: 'Saddle Brown', hex: '#7B4B2A', firstIdx: 0 },
        { key: 'black', label: 'Midnight Black', hex: '#1C1D1F', firstIdx: 1 }
      ],
      photoColors: ['brown', 'black', 'brown', 'black', 'black', 'brown', 'brown', 'black', 'brown', 'black', 'black']
    },
    'crest-pouch': {
      variants: [
        { key: 'brown', label: 'Nubuck Brown', hex: '#6B442A', firstIdx: 0 },
        { key: 'black', label: 'Nubuck Black', hex: '#1C1D1F', firstIdx: 3 }
      ],
      photoColors: ['brown', 'brown', 'brown', 'black', 'black', 'brown', 'black', 'brown']
    },
    'horizon-clutch': {
      variants: [
        { key: 'black', label: 'Nubuck Black', hex: '#1C1D1F', firstIdx: 0 },
        { key: 'brown', label: 'Nubuck Brown', hex: '#6B442A', firstIdx: 1 }
      ],
      photoColors: ['black', 'brown', 'brown', 'brown', 'black', 'black', 'brown']
    },
    'executive': {
      variants: [
        { key: 'black', label: 'Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'black', 'black', 'black', 'black', 'black']
    },
    'urban-exclusive': {
      variants: [
        { key: 'black', label: 'Matte Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'black']
    },
    'ceo': {
      variants: [
        { key: 'brown', label: 'Espresso Brown', hex: '#7B4B2A', firstIdx: 0 },
        { key: 'black', label: 'Jet Black', hex: '#1C1D1F', firstIdx: 1 }
      ],
      photoColors: ['brown', 'black', 'black', 'brown', 'brown', 'black', 'black', 'brown', 'black', 'brown', 'brown', 'black']
    },
    'satchel': {
      variants: [
        { key: 'black', label: 'Obsidian Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black']
    },
    'metro-vault': {
      variants: [
        { key: 'black', label: 'Jet Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black']
    },
    'dopp-kit': {
      variants: [
        { key: 'black', label: 'Jet Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black']
    },
    'sunglass-holder': {
      variants: [
        { key: 'black', label: 'Dark Espresso', hex: '#2A1E1A', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'black', 'black']
    },
    'fanny-pack': {
      variants: [
        { key: 'black', label: 'Obsidian Black', hex: '#1C1D1F', firstIdx: 0 },
        { key: 'brown', label: 'Saddle Brown', hex: '#6B442A', firstIdx: 1 }
      ],
      photoColors: ['black', 'brown', 'black', 'black', 'brown', 'brown']
    },
    'stash': {
      variants: [
        { key: 'dark', label: 'Forest Obsidian', hex: '#1D3329', firstIdx: 0 },
        { key: 'brown', label: 'Saddle Brown', hex: '#6B442A', firstIdx: 1 }
      ],
      photoColors: ['dark', 'brown', 'dark', 'brown', 'brown', 'dark', 'dark', 'dark', 'brown']
    },
    'victoria': {
      variants: [
        { key: 'black', label: 'Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'black']
    },
    'belle': {
      variants: [
        { key: 'black', label: 'Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black']
    },
    'amara': {
      variants: [
        { key: 'black', label: 'Raven Black', hex: '#1C1D1F', firstIdx: 0 },
        { key: 'brown', label: 'Chestnut Brown', hex: '#5C3A2E', firstIdx: 5 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'brown', 'brown', 'brown', 'brown', 'black', 'black']
    },
    'velora': {
      variants: [
        { key: 'black', label: 'Onyx Black', hex: '#1C1D1F', firstIdx: 0 },
        { key: 'brown', label: 'Chestnut Brown', hex: '#6B442A', firstIdx: 1 }
      ],
      photoColors: ['black', 'brown', 'black', 'brown', 'brown', 'brown', 'black', 'brown', 'brown']
    }
  };

  function getRegistry() {
    if (typeof URBAIN_PRODUCTS_REGISTRY !== 'undefined' && URBAIN_PRODUCTS_REGISTRY) {
      return URBAIN_PRODUCTS_REGISTRY;
    }
    if (window.URBAIN_PRODUCTS_REGISTRY) return window.URBAIN_PRODUCTS_REGISTRY;
    return {};
  }

  function resolveCanonicalHandle(raw) {
    if (!raw) return '';
    var clean = String(raw).toLowerCase().trim().replace(/[^a-z0-9_-]/g, '');
    if (PRODUCT_COLOR_MAP[clean]) return clean;
    if (typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[clean]) {
      return URBAIN_HANDLE_ALIASES[clean];
    }
    var stripped = clean.replace(/-/g, '');
    if (typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[stripped]) {
      return URBAIN_HANDLE_ALIASES[stripped];
    }
    return clean;
  }

  function injectCatalogGalleryStyles() {
    if (document.getElementById('urbain-gallery-scrub-styles')) return;
    var style = document.createElement('style');
    style.id = 'urbain-gallery-scrub-styles';
    style.textContent = [
      '/* === 5-Per-Row (Default) & 8-Per-Row (Dense) Exact Native 4:5 Studio Cards === */',
      '.collection-main-section {',
      '  max-width: 100% !important;',
      '  margin: 0 auto !important;',
      '  padding: 1.5rem clamp(14px, 1.8vw, 28px) 90px !important;',
      '}',
      '.products-grid.cols-4 {',
      '  grid-template-columns: repeat(5, minmax(0, 1fr)) !important;',
      '  column-gap: 16px !important;',
      '  row-gap: 38px !important;',
      '}',
      '.products-grid.cols-7 {',
      '  grid-template-columns: repeat(8, minmax(0, 1fr)) !important;',
      '  column-gap: 12px !important;',
      '  row-gap: 28px !important;',
      '}',
      '.products-grid.cols-7 .product-title { font-size: 0.8rem !important; }',
      '.products-grid.cols-7 .product-price { font-size: 0.74rem !important; }',
      '.product-card-visual-wrap {',
      '  aspect-ratio: 4 / 5 !important;',
      '  position: relative !important;',
      '  overflow: hidden !important;',
      '  background: #F4F3F0 !important;',
      '  cursor: pointer;',
      '}',
      '/* Disable legacy 2-photo-only hover overlay so multi-photo scrub controls cleanly */',
      '.product-card-visual-wrap.ugs-enhanced .product-img-hover {',
      '  display: none !important;',
      '}',
      '.product-card-visual-wrap .product-img,',
      '.product-card-visual-wrap.ugs-enhanced .product-img {',
      '  transform: scale(1) !important;',
      '  transform-origin: center center !important;',
      '  object-fit: cover !important;',
      '  object-position: center center !important;',
      '  transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1) !important;',
      '  opacity: 1 !important;',
      '}',
      '.product-card:hover .product-card-visual-wrap .product-img,',
      '.product-card:hover .product-card-visual-wrap.ugs-enhanced .product-img {',
      '  transform: scale(1.02) !important;',
      '}',
      '.product-title { font-size: 0.96rem !important; font-weight: 500 !important; }',
      '.product-price { font-size: 0.9rem !important; }',

      '/* === Interactive Color Swatch Dots (Wider Spacing + Crisp White Active Ring) === */',
      '.product-swatches-row,',
      '.arrival-swatches-row {',
      '  display: flex !important;',
      '  align-items: center !important;',
      '  gap: 11px !important;',
      '  margin-top: 8px !important;',
      '  padding: 3px 2px !important;',
      '}',
      '.ugs-swatch-btn {',
      '  width: 16px !important;',
      '  height: 16px !important;',
      '  min-width: 16px !important;',
      '  min-height: 16px !important;',
      '  border-radius: 50% !important;',
      '  border: 1px solid rgba(0, 0, 0, 0.22) !important;',
      '  padding: 0 !important;',
      '  margin: 0 !important;',
      '  cursor: pointer !important;',
      '  position: relative !important;',
      '  transition: transform 0.18s ease, box-shadow 0.18s ease !important;',
      '  box-shadow: none !important;',
      '  outline: none !important;',
      '}',
      '.ugs-swatch-btn:hover {',
      '  transform: scale(1.12);',
      '}',
      '.ugs-swatch-btn.active {',
      '  border-color: rgba(255, 255, 255, 0.95) !important;',
      '  box-shadow: inset 0 0 0 2px #FFFFFF, 0 0 0 1.5px #182B1F !important;',
      '  transform: scale(1.08);',
      '}',

      '/* Product page balanced 1.25x hero gallery on desktop */',
      '@media (min-width: 1025px) {',
      '  .product-main-section .container { max-width: 1340px !important; }',
      '  .product-grid { grid-template-columns: 1.22fr 0.82fr !important; gap: 3.75rem !important; }',
      '  .gallery-column { padding: 1.65rem !important; }',
      '  .gallery-master-frame { aspect-ratio: 4 / 5 !important; }',
      '  .gallery-master-img { transform: scale(1) !important; transform-origin: center center !important; }',
      '  .thumb-btn { flex: 0 0 78px !important; height: 78px !important; }',
      '}',

      '/* Tablet & Phone sizing */',
      '@media (max-width: 1080px) {',
      '  .products-grid, .products-grid.cols-4, .products-grid.cols-7 {',
      '    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;',
      '    column-gap: 14px !important;',
      '    row-gap: 30px !important;',
      '    padding: 16px 14px 52px !important;',
      '  }',
      '}',
      '@media (max-width: 640px) {',
      '  .collection-main-section { padding: 0.75rem 0 48px !important; }',
      '  .products-grid, .products-grid.cols-4, .products-grid.cols-7 {',
      '    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;',
      '    column-gap: 10px !important;',
      '    row-gap: 24px !important;',
      '    padding: 10px 10px 44px !important;',
      '  }',
      '  .product-card-visual-wrap { aspect-ratio: 4 / 5 !important; }',
      '}',

      '/* === Multi-Photo Segmented Indicator + Counter + Micro-Arrows === */',
      '.ugs-bars {',
      '  position: absolute; left: 8px; right: 8px; bottom: 8px; z-index: 4;',
      '  display: flex; gap: 3px; pointer-events: none;',
      '  opacity: 0; transition: opacity 0.2s ease;',
      '}',
      '.product-card-visual-wrap:hover .ugs-bars,',
      '.product-card-visual-wrap.ugs-active .ugs-bars {',
      '  opacity: 1;',
      '}',
      '.ugs-bar {',
      '  flex: 1; height: 2.5px; border-radius: 2px;',
      '  background: rgba(255, 255, 255, 0.45);',
      '  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);',
      '  transition: background 0.15s ease;',
      '}',
      '.ugs-bar.active { background: #FFFFFF; }',

      '.ugs-counter {',
      '  position: absolute; top: 10px; right: 10px; z-index: 4;',
      '  background: rgba(18, 33, 24, 0.72); color: #FFFFFF;',
      '  font-family: "Plus Jakarta Sans", sans-serif;',
      '  font-size: 0.68rem; font-weight: 600; letter-spacing: 0.06em;',
      '  padding: 3px 8px; border-radius: 999px; pointer-events: none;',
      '  opacity: 0; transition: opacity 0.2s ease;',
      '  backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);',
      '}',
      '.product-card-visual-wrap:hover .ugs-counter,',
      '.product-card-visual-wrap.ugs-active .ugs-counter {',
      '  opacity: 1;',
      '}',

      '.ugs-arrow {',
      '  position: absolute; top: 50%; transform: translateY(-50%); z-index: 5;',
      '  width: 28px; height: 28px; border-radius: 50%;',
      '  border: none; background: rgba(255, 255, 255, 0.86); color: #182B1F;',
      '  display: inline-flex; align-items: center; justify-content: center;',
      '  cursor: pointer; opacity: 0; transition: opacity 0.2s ease, background 0.15s;',
      '  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14); padding: 0;',
      '}',
      '.ugs-arrow:hover { background: #FFFFFF; }',
      '.ugs-arrow.prev { left: 8px; }',
      '.ugs-arrow.next { right: 8px; }',
      '.product-card-visual-wrap:hover .ugs-arrow { opacity: 1; }',
      '@media (max-width: 768px) { .ugs-arrow { display: none !important; } }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function buildSwatchesRow(rowEl, colorCfg, onSelectVariant) {
    if (!rowEl || !colorCfg || !colorCfg.variants) return [];
    rowEl.textContent = '';
    var btns = [];
    for (var i = 0; i < colorCfg.variants.length; i++) {
      (function (variant, vIdx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = vIdx === 0 ? 'ugs-swatch-btn active' : 'ugs-swatch-btn';
        btn.style.backgroundColor = variant.hex;
        btn.title = variant.label;
        btn.setAttribute('aria-label', variant.label);
        btn.setAttribute('data-color-key', variant.key);
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          onSelectVariant(variant);
        });
        rowEl.appendChild(btn);
        btns.push(btn);
      })(colorCfg.variants[i], i);
    }
    return btns;
  }

  function setActiveSwatchKey(btns, colorKey) {
    if (!btns || !btns.length) return;
    var matched = false;
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-color-key') === colorKey) {
        btns[i].classList.add('active');
        matched = true;
      } else {
        btns[i].classList.remove('active');
      }
    }
    if (!matched) btns[0].classList.add('active');
  }

  // Enhance catalog .product-card (multi-photo scrub + interactive active-ring swatches)
  function enhanceCatalogCard(card, reg) {
    if (card.closest('#new-arrivals, #bestsellers-showcase, .arrivals-carousel-track')) return;

    var handle = resolveCanonicalHandle(card.getAttribute('data-handle'));
    var product = reg[handle];
    var colorCfg = PRODUCT_COLOR_MAP[handle];
    if (!product || !Array.isArray(product.images) || product.images.length === 0) return;

    var wrap = card.querySelector('.product-card-visual-wrap');
    var img = wrap ? wrap.querySelector('.product-img') : null;
    if (!wrap || !img || wrap.classList.contains('ugs-enhanced')) return;

    var images = product.images.slice();
    var currentIdx = 0;
    var pinnedIdx = 0; // Remember selected color's hero image so mouseleave stays on chosen color!
    var preloaded = false;
    var lockedByClickOrSwipe = false;

    wrap.classList.add('ugs-enhanced');
    img.setAttribute('draggable', 'false');

    // Segmented progress bar & counter
    var barsWrap = document.createElement('div');
    barsWrap.className = 'ugs-bars';
    var barEls = [];
    for (var i = 0; i < images.length; i++) {
      var b = document.createElement('span');
      b.className = i === 0 ? 'ugs-bar active' : 'ugs-bar';
      barsWrap.appendChild(b);
      barEls.push(b);
    }

    var counter = document.createElement('span');
    counter.className = 'ugs-counter';
    counter.textContent = '1 / ' + images.length;

    function makeArrow(dir) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ugs-arrow ' + (dir < 0 ? 'prev' : 'next');
      btn.setAttribute('aria-label', dir < 0 ? 'Previous photo' : 'Next photo');
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '14');
      svg.setAttribute('height', '14');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2.2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      var poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.setAttribute('points', dir < 0 ? '15 18 9 12 15 6' : '9 18 15 12 9 6');
      svg.appendChild(poly);
      btn.appendChild(svg);
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        preloadAll();
        lockedByClickOrSwipe = true;
        var next = (currentIdx + dir + images.length) % images.length;
        setIndex(next);
      });
      return btn;
    }

    if (images.length > 1) {
      wrap.appendChild(barsWrap);
      wrap.appendChild(counter);
      wrap.appendChild(makeArrow(-1));
      wrap.appendChild(makeArrow(1));
    }

    // Build accurate interactive color swatches below the product
    var swatchRow = card.querySelector('.product-swatches-row');
    if (!swatchRow) {
      var infoBox = card.querySelector('.product-card-info');
      if (infoBox) {
        swatchRow = document.createElement('div');
        swatchRow.className = 'product-swatches-row';
        infoBox.appendChild(swatchRow);
      }
    }

    var swatchBtns = buildSwatchesRow(swatchRow, colorCfg, function (variant) {
      preloadAll();
      pinnedIdx = Math.min(images.length - 1, Math.max(0, variant.firstIdx || 0));
      setIndex(pinnedIdx);
      setActiveSwatchKey(swatchBtns, variant.key);
      // Update card links so clicking opens product.html with this color pre-selected
      var cardLinks = card.querySelectorAll('a[href*="product.html"]');
      for (var li = 0; li < cardLinks.length; li++) {
        cardLinks[li].href = 'product.html?item=' + encodeURIComponent(handle) + '&color=' + encodeURIComponent(variant.key);
      }
    });

    // Ensure initial active ring matches photo 0's true color
    if (colorCfg && colorCfg.photoColors && colorCfg.photoColors[0]) {
      setActiveSwatchKey(swatchBtns, colorCfg.photoColors[0]);
    }

    function preloadAll() {
      if (preloaded) return;
      preloaded = true;
      for (var k = 1; k < images.length; k++) {
        var pre = new Image();
        pre.src = images[k];
      }
    }

    function setIndex(idx) {
      var clamped = Math.max(0, Math.min(images.length - 1, idx));
      if (clamped !== currentIdx) {
        currentIdx = clamped;
        img.src = images[currentIdx];
        counter.textContent = (currentIdx + 1) + ' / ' + images.length;
        for (var j = 0; j < barEls.length; j++) {
          if (j === currentIdx) barEls[j].classList.add('active');
          else barEls[j].classList.remove('active');
        }
      }
      if (colorCfg && colorCfg.photoColors && colorCfg.photoColors[currentIdx]) {
        setActiveSwatchKey(swatchBtns, colorCfg.photoColors[currentIdx]);
      }
    }

    // Cursor scrub across all photos (live-syncs active white ring to current photo's color!)
    wrap.addEventListener('mouseenter', function () {
      preloadAll();
      lockedByClickOrSwipe = false;
    });

    wrap.addEventListener('mousemove', function (e) {
      if (lockedByClickOrSwipe || images.length < 2) return;
      preloadAll();
      var rect = wrap.getBoundingClientRect();
      if (!rect.width) return;
      var relX = (e.clientX - rect.left) / rect.width;
      relX = Math.max(0, Math.min(0.9999, relX));
      var targetIdx = Math.floor(relX * images.length);
      setIndex(targetIdx);
    });

    wrap.addEventListener('mouseleave', function () {
      lockedByClickOrSwipe = false;
      wrap.classList.remove('ugs-active');
      setIndex(pinnedIdx);
    });

    // Mobile touch swipe
    var touchStartX = 0, touchStartY = 0, touchSwiped = false;
    wrap.addEventListener('touchstart', function (e) {
      if (!e.touches || !e.touches[0]) return;
      preloadAll();
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchSwiped = false;
    }, { passive: true });

    wrap.addEventListener('touchend', function (e) {
      if (!e.changedTouches || !e.changedTouches[0]) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      var dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        touchSwiped = true;
        wrap.classList.add('ugs-active');
        if (dx < 0) setIndex(Math.min(images.length - 1, currentIdx + 1));
        else setIndex(Math.max(0, currentIdx - 1));
      }
    }, { passive: true });

    wrap.addEventListener('click', function (e) {
      if (touchSwiped) {
        e.preventDefault();
        e.stopPropagation();
        touchSwiped = false;
      }
    }, true);
  }

  // Enhance homepage New Arrivals & Introducing our Bestsellers swatches ONLY (NO photo scrub!)
  function enhanceCarouselCardSwatches(card, reg) {
    var handle = resolveCanonicalHandle(card.getAttribute('data-product'));
    var product = reg[handle];
    var colorCfg = PRODUCT_COLOR_MAP[handle];
    if (!product || !colorCfg || !Array.isArray(product.images)) return;

    var img = card.querySelector('.arrival-slide-img');
    var row = card.querySelector('.arrival-swatches-row');
    if (!img || !row) return;

    // Detect which image is currently shown so initial white ring matches it accurately
    var curSrc = img.getAttribute('src') || '';
    var initialIdx = 0;
    for (var i = 0; i < product.images.length; i++) {
      if (curSrc.indexOf(product.images[i]) !== -1) {
        initialIdx = i;
        break;
      }
    }

    var btns = buildSwatchesRow(row, colorCfg, function (variant) {
      var targetIdx = Math.min(product.images.length - 1, Math.max(0, variant.firstIdx || 0));
      img.src = product.images[targetIdx];
      card.setAttribute('data-selected-color', variant.key);
      setActiveSwatchKey(btns, variant.key);
    });

    if (colorCfg.photoColors && colorCfg.photoColors[initialIdx]) {
      setActiveSwatchKey(btns, colorCfg.photoColors[initialIdx]);
    }
  }

  function init() {
    injectCatalogGalleryStyles();
    var reg = getRegistry();

    var catalogCards = document.querySelectorAll('.product-card[data-handle]');
    for (var i = 0; i < catalogCards.length; i++) {
      enhanceCatalogCard(catalogCards[i], reg);
    }

    var carouselCards = document.querySelectorAll('#new-arrivals .arrival-card-slide, #bestsellers-showcase .arrival-card-slide');
    for (var j = 0; j < carouselCards.length; j++) {
      enhanceCarouselCardSwatches(carouselCards[j], reg);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
