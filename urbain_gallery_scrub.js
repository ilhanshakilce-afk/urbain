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
        { key: 'brown', label: 'Chestnut Brown', hex: '#6B442A', firstIdx: 0 },
        { key: 'black', label: 'Obsidian Black', hex: '#1C1D1F', firstIdx: 1 }
      ],
      photoColors: ['brown', 'black', 'black', 'black', 'black', 'black', 'brown', 'brown', 'brown']
    },
    'nubuck-urban-exclusive': {
      variants: [
        { key: 'brown', label: 'Nubuck Espresso Brown', hex: '#6B442A', firstIdx: 0 }
      ],
      photoColors: ['brown', 'brown', 'brown', 'brown', 'brown']
    },
    'nubuck-backpack': {
      variants: [
        { key: 'brown', label: 'Nubuck Saddle Brown', hex: '#6B442A', firstIdx: 0 },
        { key: 'black', label: 'Nubuck Velvet Black', hex: '#1C1D1F', firstIdx: 2 }
      ],
      photoColors: ['brown', 'brown', 'black', 'brown', 'brown', 'black', 'black', 'black', 'black', 'brown']
    },
    'metro': {
      variants: [
        { key: 'brown', label: 'Saddle Brown', hex: '#7B4B2A', firstIdx: 0 },
        { key: 'black', label: 'Midnight Black', hex: '#1C1D1F', firstIdx: 2 }
      ],
      photoColors: ['brown', 'brown', 'black', 'brown', 'black', 'black', 'brown', 'black', 'brown', 'black', 'black']
    },
    'crest-pouch': {
      variants: [
        { key: 'brown', label: 'Nubuck Chestnut', hex: '#6B442A', firstIdx: 0 },
        { key: 'black', label: 'Nubuck Black', hex: '#1C1D1F', firstIdx: 3 }
      ],
      photoColors: ['brown', 'brown', 'brown', 'black', 'black', 'brown', 'black', 'brown']
    },
    'horizon-clutch': {
      variants: [
        { key: 'brown', label: 'Nubuck Chestnut', hex: '#6B442A', firstIdx: 0 },
        { key: 'black', label: 'Nubuck Black', hex: '#1C1D1F', firstIdx: 1 }
      ],
      photoColors: ['brown', 'black', 'brown', 'brown', 'brown', 'black', 'black', 'brown']
    },
    'executive': {
      variants: [
        { key: 'black', label: 'Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'black', 'black', 'black', 'black', 'black']
    },
    'urban-exclusive': {
      variants: [
        { key: 'black', label: 'Matte Black / Signature Accent', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'black']
    },
    'ceo': {
      variants: [
        { key: 'brown', label: 'Cognac Brown', hex: '#7B4B2A', firstIdx: 0 },
        { key: 'black', label: 'Jet Black', hex: '#1C1D1F', firstIdx: 2 }
      ],
      photoColors: ['brown', 'brown', 'black', 'black', 'brown', 'brown', 'black', 'black', 'brown', 'black', 'brown', 'black']
    },
    'satchel': {
      variants: [
        { key: 'black', label: 'Black / Sunset Contrast', hex: '#1C1D1F', firstIdx: 0 }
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
        { key: 'black', label: 'Pebbled Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black']
    },
    'sunglass-holder': {
      variants: [
        { key: 'black', label: 'Dark Espresso Saddle', hex: '#2A1E1A', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'black', 'black']
    },
    'fanny-pack': {
      variants: [
        { key: 'black', label: 'Obsidian Black', hex: '#1C1D1F', firstIdx: 0 },
        { key: 'brown', label: 'Rich Mahogany Brown', hex: '#6B442A', firstIdx: 1 }
      ],
      photoColors: ['black', 'brown', 'black', 'black', 'brown', 'brown']
    },
    'stash': {
      variants: [
        { key: 'dark', label: 'Forest Obsidian & Brass', hex: '#1D3329', firstIdx: 0 },
        { key: 'brown', label: 'Saddle Brown & Brass', hex: '#6B442A', firstIdx: 1 }
      ],
      photoColors: ['dark', 'brown', 'dark', 'brown', 'brown', 'dark', 'dark', 'dark', 'brown']
    },
    'victoria': {
      variants: [
        { key: 'black', label: 'Structured Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black', 'black']
    },
    'belle': {
      variants: [
        { key: 'black', label: 'Saffiano Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
      ],
      photoColors: ['black', 'black', 'black', 'black', 'black']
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

  function applyCardImageSource(img, targetSrc) {
    if (!img || !targetSrc) return;
    if (/\.(jpe?g|png)$/i.test(targetSrc) && targetSrc.indexOf('extracted_assets/') === 0) {
      var baseW = targetSrc.replace(/\.(jpe?g|png)$/i, '');
      img.srcset = baseW + '-640w.webp 640w, ' + baseW + '.webp 960w';
    } else {
      img.removeAttribute('srcset');
    }
    img.src = targetSrc;
  }

  function normalizeBasePath(url) {
    if (!url) return '';
    return String(url)
      .split('?')[0]
      .replace(/-(?:640w|480w)\.webp$/i, '')
      .replace(/\.(?:webp|jpe?g|png)$/i, '');
  }

  function resolveInitialImageIndex(img, images) {
    if (!img || !Array.isArray(images) || !images.length) return 0;
    var cur = img.currentSrc || img.getAttribute('src') || '';
    var curNorm = normalizeBasePath(cur);
    if (!curNorm) return 0;
    for (var i = 0; i < images.length; i++) {
      var imgNorm = normalizeBasePath(images[i]);
      if (curNorm.slice(-imgNorm.length) === imgNorm) return i;
    }
    return 0;
  }

  function injectCatalogGalleryStyles() {
    if (document.getElementById('urbain-gallery-scrub-styles')) return;
    var style = document.createElement('style');
    style.id = 'urbain-gallery-scrub-styles';
    style.textContent = [
      '/* === Disable legacy 2-photo hover overlay so multi-photo scrub controls cleanly === */',
      '.product-card-visual-wrap.ugs-enhanced .product-img-hover {',
      '  display: none !important;',
      '}',
      '.ugs-enhanced {',
      '  position: relative;',
      '  overflow: hidden;',
      '}',

      '/* === Interactive Color Swatch Dots (Crushed-Sharp Spacing + Crisp White Active Ring) === */',
      '.product-swatches-row,',
      '.arrival-swatches-row,',
      '.pdp-rel-swatches {',
      '  display: flex !important;',
      '  align-items: center !important;',
      '  gap: 10px !important;',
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

      '/* === Multi-Photo Segmented Indicator + Counter + Micro-Arrows Across All Pages === */',
      '.ugs-bars {',
      '  position: absolute; left: 8px; right: 8px; bottom: 8px; z-index: 4;',
      '  display: flex; gap: 3px; pointer-events: none;',
      '  opacity: 0; transition: opacity 0.18s ease;',
      '}',
      '.pdp-rel-card-media .ugs-bars {',
      '  left: 46px; right: 10px; bottom: 15px;',
      '}',
      '.product-card-visual-wrap:hover .ugs-bars,',
      '.product-card-visual-wrap.ugs-active .ugs-bars,',
      '.arrival-slide-img-frame:hover .ugs-bars,',
      '.arrival-slide-img-frame.ugs-active .ugs-bars,',
      '.pdp-rel-card-media:hover .ugs-bars,',
      '.pdp-rel-card-media.ugs-active .ugs-bars,',
      '.us-card-img-wrap:hover .ugs-bars,',
      '.us-card-img-wrap.ugs-active .ugs-bars {',
      '  opacity: 1;',
      '}',
      '.ugs-bar {',
      '  flex: 1; height: 2.5px; border-radius: 2px;',
      '  background: rgba(255, 255, 255, 0.45);',
      '  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);',
      '  transition: background 0.12s ease;',
      '}',
      '.ugs-bar.active { background: #FFFFFF; }',

      '.ugs-counter {',
      '  position: absolute; top: 10px; right: 10px; z-index: 4;',
      '  background: rgba(18, 33, 24, 0.72); color: #FFFFFF;',
      '  font-family: "Plus Jakarta Sans", sans-serif;',
      '  font-size: 0.68rem; font-weight: 600; letter-spacing: 0.06em;',
      '  padding: 3px 8px; border-radius: 999px; pointer-events: none;',
      '  opacity: 0; transition: opacity 0.18s ease;',
      '  backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);',
      '}',
      '.pdp-rel-card-media .ugs-counter {',
      '  left: 10px; right: auto;',
      '}',
      '.us-card-img-wrap .ugs-counter {',
      '  font-size: 0.6rem; padding: 2px 6px;',
      '}',
      '.product-card-visual-wrap:hover .ugs-counter,',
      '.product-card-visual-wrap.ugs-active .ugs-counter,',
      '.arrival-slide-img-frame:hover .ugs-counter,',
      '.arrival-slide-img-frame.ugs-active .ugs-counter,',
      '.pdp-rel-card-media:hover .ugs-counter,',
      '.pdp-rel-card-media.ugs-active .ugs-counter,',
      '.us-card-img-wrap:hover .ugs-counter,',
      '.us-card-img-wrap.ugs-active .ugs-counter {',
      '  opacity: 1;',
      '}',

      '.ugs-arrow {',
      '  position: absolute; top: 50%; transform: translateY(-50%); z-index: 5;',
      '  width: 28px; height: 28px; border-radius: 50%;',
      '  border: none; background: rgba(255, 255, 255, 0.86); color: #182B1F;',
      '  display: inline-flex; align-items: center; justify-content: center;',
      '  cursor: pointer; opacity: 0; transition: opacity 0.18s ease, background 0.15s;',
      '  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.14); padding: 0;',
      '}',
      '.ugs-arrow:hover { background: #FFFFFF; }',
      '.ugs-arrow.prev { left: 8px; }',
      '.ugs-arrow.next { right: 8px; }',
      '.product-card-visual-wrap:hover .ugs-arrow,',
      '.arrival-slide-img-frame:hover .ugs-arrow,',
      '.pdp-rel-card-media:hover .ugs-arrow {',
      '  opacity: 1;',
      '}',
      '.us-card-img-wrap .ugs-arrow { display: none !important; }',
      '@media (max-width: 768px), (hover: none) { .ugs-arrow { display: none !important; } }'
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

  function attachImageScrubber(opts) {
    var mediaEl = opts.mediaEl;
    var img = opts.img;
    var images = opts.images;
    var colorCfg = opts.colorCfg;
    var swatchBtns = opts.swatchBtns || [];
    if (!mediaEl || !img || !Array.isArray(images) || !images.length || mediaEl.classList.contains('ugs-enhanced')) {
      return null;
    }

    var currentIdx = Math.max(0, Math.min(images.length - 1, opts.initialIdx || 0));
    var pinnedIdx = currentIdx;
    var preloaded = false;
    var lockedByArrowX = null;

    mediaEl.classList.add('ugs-enhanced');
    img.setAttribute('draggable', 'false');

    var barsWrap = document.createElement('div');
    barsWrap.className = 'ugs-bars';
    var barEls = [];
    for (var i = 0; i < images.length; i++) {
      var b = document.createElement('span');
      b.className = i === currentIdx ? 'ugs-bar active' : 'ugs-bar';
      barsWrap.appendChild(b);
      barEls.push(b);
    }

    var counter = document.createElement('span');
    counter.className = 'ugs-counter';
    counter.textContent = (currentIdx + 1) + ' / ' + images.length;

    function preloadAll() {
      if (preloaded) return;
      preloaded = true;
      var rectWidth = mediaEl.getBoundingClientRect().width || 320;
      var dpr = window.devicePixelRatio || 1;
      var useFullWebp = (rectWidth * dpr > 640) || window.innerWidth > 768;
      for (var k = 0; k < images.length; k++) {
        var pre = new Image();
        var raw = images[k];
        if (/\.(jpe?g|png)$/i.test(raw) && raw.indexOf('extracted_assets/') === 0) {
          var baseW = raw.replace(/\.(jpe?g|png)$/i, '');
          pre.src = baseW + (useFullWebp ? '.webp' : '-640w.webp');
        } else {
          pre.src = raw;
        }
      }
    }

    function setIndex(idx) {
      var clamped = Math.max(0, Math.min(images.length - 1, idx));
      if (clamped !== currentIdx) {
        currentIdx = clamped;
        applyCardImageSource(img, images[currentIdx]);
        counter.textContent = (currentIdx + 1) + ' / ' + images.length;
        for (var j = 0; j < barEls.length; j++) {
          if (j === currentIdx) barEls[j].classList.add('active');
          else barEls[j].classList.remove('active');
        }
      }
      if (colorCfg && colorCfg.photoColors && colorCfg.photoColors[currentIdx] && swatchBtns.length) {
        setActiveSwatchKey(swatchBtns, colorCfg.photoColors[currentIdx]);
      }
    }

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
        lockedByArrowX = e.clientX;
        var next = (currentIdx + dir + images.length) % images.length;
        setIndex(next);
      });
      return btn;
    }

    if (images.length > 1) {
      mediaEl.appendChild(barsWrap);
      mediaEl.appendChild(counter);
      if (!opts.hideArrows) {
        mediaEl.appendChild(makeArrow(-1));
        mediaEl.appendChild(makeArrow(1));
      }
    }

    mediaEl.addEventListener('mouseenter', function () {
      preloadAll();
      lockedByArrowX = null;
    });

    mediaEl.addEventListener('mousemove', function (e) {
      if (images.length < 2) return;
      var track = mediaEl.closest('.arrivals-carousel-track, .pdp-related-track');
      if (track && track.classList.contains('is-dragging')) return;
      if (lockedByArrowX !== null) {
        if (Math.abs(e.clientX - lockedByArrowX) < 12) return;
        lockedByArrowX = null;
      }
      preloadAll();
      var rect = mediaEl.getBoundingClientRect();
      if (!rect.width) return;
      var relX = (e.clientX - rect.left) / rect.width;
      relX = Math.max(0, Math.min(0.9999, relX));
      var targetIdx = Math.floor(relX * images.length);
      mediaEl.classList.add('ugs-active');
      setIndex(targetIdx);
    });

    mediaEl.addEventListener('mouseleave', function () {
      lockedByArrowX = null;
      mediaEl.classList.remove('ugs-active');
      setIndex(pinnedIdx);
    });

    if (!opts.disableTouchSwipe) {
      var touchStartX = 0, touchStartY = 0, touchSwiped = false;
      mediaEl.addEventListener('touchstart', function (e) {
        if (!e.touches || !e.touches[0]) return;
        preloadAll();
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchSwiped = false;
      }, { passive: true });

      mediaEl.addEventListener('touchend', function (e) {
        if (!e.changedTouches || !e.changedTouches[0]) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        var dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          touchSwiped = true;
          mediaEl.classList.add('ugs-active');
          if (dx < 0) setIndex(Math.min(images.length - 1, currentIdx + 1));
          else setIndex(Math.max(0, currentIdx - 1));
        }
      }, { passive: true });

      mediaEl.addEventListener('click', function (e) {
        if (touchSwiped) {
          e.preventDefault();
          e.stopPropagation();
          touchSwiped = false;
        }
      }, true);
    }

    return {
      setPinnedAndShow: function (idx, explicitColorKey) {
        preloadAll();
        pinnedIdx = Math.max(0, Math.min(images.length - 1, idx || 0));
        setIndex(pinnedIdx);
        if (explicitColorKey && swatchBtns.length) {
          setActiveSwatchKey(swatchBtns, explicitColorKey);
        }
      },
      bindSwatchButtons: function (newBtns) {
        swatchBtns = newBtns || [];
      }
    };
  }

  // Enhance catalog .product-card (multi-photo scrub + interactive active-ring swatches)
  function enhanceCatalogCard(card, reg) {
    if (card.closest('#new-arrivals, #bestsellers-showcase, .arrivals-carousel-track')) return;
    var handle = resolveCanonicalHandle(card.getAttribute('data-handle'));
    var product = reg[handle];
    var colorCfg = PRODUCT_COLOR_MAP[handle];
    if (!product || !Array.isArray(product.images) || !product.images.length) return;

    var wrap = card.querySelector('.product-card-visual-wrap');
    var img = wrap ? wrap.querySelector('.product-img') : null;
    if (!wrap || !img || wrap.classList.contains('ugs-enhanced')) return;

    var swatchRow = card.querySelector('.product-swatches-row');
    if (!swatchRow) {
      var infoBox = card.querySelector('.product-card-info');
      if (infoBox) {
        swatchRow = document.createElement('div');
        swatchRow.className = 'product-swatches-row';
        infoBox.appendChild(swatchRow);
      }
    }

    var ctrl = null;
    var swatchBtns = buildSwatchesRow(swatchRow, colorCfg, function (variant) {
      var idx = Math.min(product.images.length - 1, Math.max(0, variant.firstIdx || 0));
      if (ctrl) ctrl.setPinnedAndShow(idx, variant.key);
      var cardLinks = card.querySelectorAll('a[href*="product.html"]');
      for (var li = 0; li < cardLinks.length; li++) {
        cardLinks[li].href = 'product.html?item=' + encodeURIComponent(handle) + '&color=' + encodeURIComponent(variant.key);
      }
    });

    var initIdx = resolveInitialImageIndex(img, product.images);
    if (colorCfg && colorCfg.photoColors && colorCfg.photoColors[initIdx]) {
      setActiveSwatchKey(swatchBtns, colorCfg.photoColors[initIdx]);
    }

    ctrl = attachImageScrubber({
      mediaEl: wrap,
      img: img,
      images: product.images,
      colorCfg: colorCfg,
      swatchBtns: swatchBtns,
      initialIdx: initIdx
    });
  }

  // Enhance homepage New Arrivals & Introducing our Bestsellers (full cursor photo scrub + synced swatches)
  function enhanceCarouselCard(card, reg) {
    var handle = resolveCanonicalHandle(card.getAttribute('data-product'));
    var product = reg[handle];
    var colorCfg = PRODUCT_COLOR_MAP[handle];
    if (!product || !Array.isArray(product.images) || !product.images.length) return;

    var frame = card.querySelector('.arrival-slide-img-frame');
    var img = frame ? frame.querySelector('.arrival-slide-img') : card.querySelector('.arrival-slide-img');
    var row = card.querySelector('.arrival-swatches-row');
    if (!frame || !img || frame.classList.contains('ugs-enhanced')) return;

    var initIdx = resolveInitialImageIndex(img, product.images);
    var ctrl = null;
    var btns = buildSwatchesRow(row, colorCfg, function (variant) {
      var targetIdx = Math.min(product.images.length - 1, Math.max(0, variant.firstIdx || 0));
      card.setAttribute('data-selected-color', variant.key);
      if (ctrl) ctrl.setPinnedAndShow(targetIdx, variant.key);
    });

    if (colorCfg && colorCfg.photoColors && colorCfg.photoColors[initIdx]) {
      setActiveSwatchKey(btns, colorCfg.photoColors[initIdx]);
    }

    ctrl = attachImageScrubber({
      mediaEl: frame,
      img: img,
      images: product.images,
      colorCfg: colorCfg,
      swatchBtns: btns,
      initialIdx: initIdx,
      disableTouchSwipe: true
    });
  }

  // Enhance product.html "You may also like" / "Shop all" / "Recently viewed" cards
  function enhanceRelatedCard(card, reg) {
    var rawHandle = card.getAttribute('data-handle');
    if (!rawHandle) {
      var a = card.querySelector('a[href*="item="]');
      if (a) {
        var m = a.getAttribute('href').match(/[?&]item=([^&]+)/);
        if (m) rawHandle = decodeURIComponent(m[1]);
      }
    }
    var handle = resolveCanonicalHandle(rawHandle);
    var product = reg[handle];
    var colorCfg = PRODUCT_COLOR_MAP[handle];
    if (!product || !Array.isArray(product.images) || !product.images.length) return;

    var mediaBox = card.querySelector('.pdp-rel-card-media');
    var img = mediaBox ? mediaBox.querySelector('.pdp-rel-img') : null;
    if (!mediaBox || !img || mediaBox.classList.contains('ugs-enhanced')) return;

    var existingBtns = Array.prototype.slice.call(card.querySelectorAll('.pdp-rel-swatches .ugs-swatch-btn'));
    var ctrl = attachImageScrubber({
      mediaEl: mediaBox,
      img: img,
      images: product.images,
      colorCfg: colorCfg,
      swatchBtns: existingBtns,
      initialIdx: resolveInitialImageIndex(img, product.images),
      disableTouchSwipe: true
    });

    if (ctrl && existingBtns.length) {
      existingBtns.forEach(function (sb) {
        sb.addEventListener('click', function () {
          var firstIdx = parseInt(sb.getAttribute('data-first-idx') || '0', 10) || 0;
          var colorKey = sb.getAttribute('data-color-key') || '';
          ctrl.setPinnedAndShow(firstIdx, colorKey);
        });
      });
    }
  }

  // Enhance search drawer product cards
  function enhanceSearchCard(card, reg) {
    var handle = resolveCanonicalHandle(card.getAttribute('data-urbain-handle'));
    var product = reg[handle];
    if (!product || !Array.isArray(product.images) || !product.images.length) return;
    var wrap = card.querySelector('.us-card-img-wrap');
    var img = wrap ? wrap.querySelector('.us-card-img') : null;
    if (!wrap || !img || wrap.classList.contains('ugs-enhanced')) return;
    attachImageScrubber({
      mediaEl: wrap,
      img: img,
      images: product.images,
      colorCfg: PRODUCT_COLOR_MAP[handle],
      initialIdx: resolveInitialImageIndex(img, product.images),
      hideArrows: true,
      disableTouchSwipe: true
    });
  }

  function scanAll() {
    var reg = getRegistry();

    var catalogCards = document.querySelectorAll('.product-card[data-handle]');
    for (var i = 0; i < catalogCards.length; i++) {
      enhanceCatalogCard(catalogCards[i], reg);
    }

    var carouselCards = document.querySelectorAll('#new-arrivals .arrival-card-slide, #bestsellers-showcase .arrival-card-slide');
    for (var j = 0; j < carouselCards.length; j++) {
      enhanceCarouselCard(carouselCards[j], reg);
    }

    var relatedCards = document.querySelectorAll('#pdp-related-section .pdp-rel-card');
    for (var k = 0; k < relatedCards.length; k++) {
      enhanceRelatedCard(relatedCards[k], reg);
    }

    var searchCards = document.querySelectorAll('.us-card[data-urbain-handle]');
    for (var m = 0; m < searchCards.length; m++) {
      enhanceSearchCard(searchCards[m], reg);
    }
  }

  function observeDynamicCards() {
    if (typeof MutationObserver === 'undefined' || !document.body) return;
    var scheduled = false;
    var observer = new MutationObserver(function (mutations) {
      if (scheduled) return;
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        if (!added || !added.length) continue;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (node.nodeType === 1 && (
            (node.matches && node.matches('.pdp-rel-card, .us-card, .product-card, .arrival-card-slide')) ||
            (node.querySelector && node.querySelector('.pdp-rel-card, .us-card, .product-card, .arrival-card-slide'))
          )) {
            scheduled = true;
            requestAnimationFrame(function () {
              scheduled = false;
              scanAll();
            });
            return;
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.urbainEnhanceGalleryCards = scanAll;

  function init() {
    injectCatalogGalleryStyles();
    scanAll();
    observeDynamicCards();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
