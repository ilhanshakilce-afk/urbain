    function toggleDrawer(open) {
      const d = document.getElementById('urbain-drawer');
      if (open) {
        d.classList.add('active');
        document.body.style.overflow = 'hidden';
      } else {
        d.classList.remove('active');
        document.body.style.overflow = '';
      }
    }

    // Luxury Scroll Reveal Controller: Header URBAIN appears ONLY when hero URBAIN scrolls past top bar
    function initScrollReveal() {
      const header = document.getElementById('posh-header');
      const centerLockup = document.getElementById('header-center-brand');
      const heroBrand = document.getElementById('hero-center-brand');

      // Support scroll_to parameter for testing or direct deep links
      const urlParams = new URLSearchParams(window.location.search);
      const scrollToVal = urlParams.get('scroll_to');
      if (scrollToVal) {
        window.scrollTo(0, parseInt(scrollToVal, 10));
      }

      function onScroll() {
        const scrollY = window.scrollY || window.pageYOffset;
        const isForceScrolled = window.location.search.includes('scrolled_preview=1');
        
        // Header backdrop styling
        if (header) {
          if (scrollY > 25 || isForceScrolled) {
            header.classList.add('scrolled');
          } else {
            header.classList.remove('scrolled');
          }
        }

        // Scroll reveal check:
        // Header URBAIN appears ONLY when hero URBAIN hits top bar and scrolls past it
        if (heroBrand && centerLockup && header) {
          const heroWordmark = heroBrand.querySelector('.hero-wordmark-img') || heroBrand;
          const heroRect = heroWordmark.getBoundingClientRect();
          const headerHeight = header.offsetHeight || 78;

          // When hero brand hits top bar and scrolls under/past header (or force scrolled preview)
          if (heroRect.top <= headerHeight || scrollY >= 420 || isForceScrolled) {
            centerLockup.classList.add('brand-revealed');
          } else {
            centerLockup.classList.remove('brand-revealed');
          }
        } else if (centerLockup) {
          if (scrollY >= 420 || isForceScrolled) {
            centerLockup.classList.add('brand-revealed');
          } else {
            centerLockup.classList.remove('brand-revealed');
          }
        }
      }

      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      onScroll();
    }

    // 1. Editorial 17-second Video Sound Toggle
    function toggleEditorialSound() {
      const vid = document.getElementById('editorial-17s-video');
      const muteIcon = document.getElementById('sound-icon-mute');
      const unmuteIcon = document.getElementById('sound-icon-unmute');
      if (vid) {
        vid.muted = !vid.muted;
        if (muteIcon && unmuteIcon) {
          if (vid.muted) {
            muteIcon.style.display = 'inline-flex';
            unmuteIcon.style.display = 'none';
          } else {
            muteIcon.style.display = 'none';
            unmuteIcon.style.display = 'inline-flex';
          }
        }
      }
    }

    // 2. New Arrivals Carousel Slider
    function slideArrivals(dir) {
      const track = document.getElementById('arrivals-track');
      if (track) {
        const scrollAmount = Math.max(280, track.clientWidth * 0.98);
        track.scrollBy({ left: dir * scrollAmount, behavior: 'smooth' });
      }
    }

    // 3. Color Swatch Image Switcher
    function switchProductColor(productId, colorKey, btn) {
      const img = document.getElementById('img-' + productId);
      if (img && img.dataset[colorKey]) {
        img.src = img.dataset[colorKey];
      }
      const parent = btn.closest('.arrival-swatches-row');
      if (parent) {
        parent.querySelectorAll('.swatch-dot-btn').forEach(function(b) {
          b.classList.remove('active');
        });
        btn.classList.add('active');
      }
    }

    // 4. Quick-View Product Modal Controller
    const productCatalogData = {
      'amara': {
        title: 'Amara Executive Leather Bag',
        price: 'Tk 3,390.00 BDT',
        desc: 'Bespoke commuter briefcase handcrafted from full-grain drum-dyed cowhide pull-up leather. Features dual padded laptop compartment, antique solid brass hardware, and hand-painted edges.',
        colors: [
          { key: 'cognac', hex: '#7B3F00', name: 'Cognac Brown', img: 'extracted_assets/products_hd/amara_cognac.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Pitch Black', img: 'extracted_assets/products_hd/amara_black.jpg' }
        ]
      },
      'backpack': {
        title: 'URBAIN Heritage Commuter Bagpack',
        price: 'Tk 3,490.00 BDT',
        desc: 'Structured artisan bagpack tailored from premium pebbled cowhide leather. Ergonomic padded shoulder straps, hidden rear passport pocket, and heavy-duty YKK Excella zippers.',
        colors: [
          { key: 'oxblood', hex: '#4A1521', name: 'Oxblood Deep Wine', img: 'extracted_assets/products_hd/backpack_oxblood.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Raven Black', img: 'extracted_assets/products_hd/backpack_black.jpg' }
        ]
      },
      'belle': {
        title: 'Belle Minimalist Luxury Handbag',
        price: 'Tk 3,490.00 BDT',
        desc: 'Sculpted feminine silhouette with rolled artisan handles and magnetic gold crest clasp. Drum-dyed sheepskin nappa lining with reinforced structural base.',
        colors: [
          { key: 'tan', hex: '#D2B48C', name: 'Sand Tan', img: 'extracted_assets/products_hd/bella_tan.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Noir Black', img: 'extracted_assets/products_hd/bella_black.jpg' }
        ]
      },
      'ceo': {
        title: 'The Ceo Boardroom Diplomatic Bag',
        price: 'Tk 2,990.00 BDT',
        desc: 'Engineered for executive authority. Accommodates 16-inch laptops, document folios, and travel pass. Drum-dyed pull-up leather that develops rich vintage patina.',
        colors: [
          { key: 'cognac', hex: '#7B3F00', name: 'Vintage Cognac', img: 'extracted_assets/products_hd/ceo_cognac.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Executive Black', img: 'extracted_assets/products_hd/ceo_black.jpg' }
        ]
      },
      'doppkit': {
        title: 'Artisan Grooming Dopp Kit',
        price: 'Tk 1,590.00 BDT',
        desc: 'Water-resistant coated leather travel pouch for grooming essentials and grooming accoutrements. Wide-mouth zip opening with solid brass zipper pull.',
        colors: [
          { key: 'brown', hex: '#654321', name: 'Havana Brown', img: 'extracted_assets/products_hd/doppkit_brown.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Shadow Black', img: 'extracted_assets/products_hd/doppkit_black.jpg' }
        ]
      },
      'executive': {
        title: 'Executive Diplomat Briefcase',
        price: 'Tk 3,490.00 BDT',
        desc: 'Slim-line executive briefcase crafted from hand-selected calfskin leather with contrasting signature orange silk lining. Removable padded leather shoulder strap.',
        colors: [
          { key: 'tan', hex: '#C19A6B', name: 'Artisan Tan', img: 'extracted_assets/products_hd/executive_tan.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Obsidian Black', img: 'extracted_assets/products_hd/executive_black.jpg' }
        ]
      },
      'fannypack': {
        title: 'Crossbody Utility Fanny Pack',
        price: 'Tk 1,890.00 BDT',
        desc: 'Modern luxury waist-and-crossbody sling in supple milled cowhide. Front quick-access zipper pocket with custom antique brass buckle clasp.',
        colors: [
          { key: 'saddle', hex: '#8B5A2B', name: 'Saddle Tan', img: 'extracted_assets/products_hd/fannypack_saddle.jpg' },
          { key: 'espresso', hex: '#2E1D10', name: 'Dark Espresso', img: 'extracted_assets/products_hd/fannypack_espresso.jpg' }
        ]
      },
      'metro': {
        title: 'Metro Commuter Messenger Bag',
        price: 'Tk 3,490.00 BDT',
        desc: 'Refined urban briefcase messenger built for city travel and active meetings. Reinforced grab handles, trolley strap slip on back, and scratch-resistant leather grain.',
        colors: [
          { key: 'cognac', hex: '#7B3F00', name: 'Warm Cognac', img: 'extracted_assets/products_hd/metro_cognac.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/metro_black.jpg' }
        ]
      },
      'metrovault': {
        title: 'Metro Vault Executive Briefcase',
        price: 'Tk 3,190.00 BDT',
        desc: 'Secure structured commuter briefcase in drum-dyed full-grain pull-up leather with dual zip chambers and padded 15.6-inch laptop pocket.',
        colors: [
          { key: 'cognac', hex: '#8C5837', name: 'Warm Cognac', img: 'extracted_assets/products_hd/metrovault_cognac.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/metrovault_black.jpg' }
        ]
      },
      'satchel': {
        title: 'URBAIN Heritage Leather Satchel',
        price: 'Tk 3,290.00 BDT',
        desc: 'Artisan courier satchel featuring antique solid brass turn-lock closures, reinforced carry handle, and adjustable shoulder strap.',
        colors: [
          { key: 'cognac', hex: '#8C5837', name: 'Warm Cognac', img: 'extracted_assets/products_hd/satchel_cognac.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/satchel_black.jpg' }
        ]
      },
      'stash': {
        title: 'URBAIN Stash Cardholder & Coin Sleeve',
        price: 'Tk 490.00 BDT',
        desc: 'Ultra-compact minimalist cardholder engineered from supple top-grain leather with RFID shielding and hand-painted edge burnishing.',
        colors: [
          { key: 'brown', hex: '#6B4B35', name: 'Vintage Brown', img: 'extracted_assets/products_hd/stash_brown.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/stash_black.jpg' }
        ]
      },
      'sunglass': {
        title: 'URBAIN Handcrafted Sunglass Holder',
        price: 'Tk 790.00 BDT',
        desc: 'Structured hard-shell leather eyewear case with plush microfiber interior lining and magnetic brass snap button closure.',
        colors: [
          { key: 'tan', hex: '#A8794E', name: 'Artisan Tan', img: 'extracted_assets/products_hd/sunglass_tan.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/sunglass_black.jpg' }
        ]
      },
      'urbanexclusive': {
        title: 'Urban Exclusive Commuter Bagpack',
        price: 'Tk 3,590.00 BDT',
        desc: 'Flagship multi-compartment travel bagpack with water-resistant full-grain leather, luggage pass-through strap, and padded tech sleeve.',
        colors: [
          { key: 'tan', hex: '#A8794E', name: 'Artisan Tan', img: 'extracted_assets/products_hd/urbanexclusive_tan.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/urbanexclusive_black.jpg' }
        ]
      },
      'velora': {
        title: 'Velora Designer Leather Tote',
        price: 'Tk 3,390.00 BDT',
        desc: 'Spacious architectural shoulder tote crafted with premium milled cowhide leather, solid brass accents, and zippered security pockets.',
        colors: [
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/velora_black.jpg' },
          { key: 'tan', hex: '#A8794E', name: 'Artisan Tan', img: 'extracted_assets/products_hd/velora_tan.jpg' }
        ]
      },
      'victoria': {
        title: 'Victoria Structured Satchel Handbag',
        price: 'Tk 2,790.00 BDT',
        desc: 'Haute couture structured top-handle bag with detachable crossbody strap, protective metal feet, and luxury French twill interior lining.',
        colors: [
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/victoria_black.jpg' },
          { key: 'burgundy', hex: '#5C1E28', name: 'Royal Burgundy', img: 'extracted_assets/products_hd/victoria_burgundy.jpg' }
        ]
      },
      'crestpouch': {
        title: 'Crest Pouch Travel Clutch & Tech Sleeve',
        price: 'Tk 1,890.00 BDT',
        desc: 'Refined folio sleeve featuring debossed URBAIN heraldic crest, heavy-duty Excella zipper, and multipurpose organization slots.',
        colors: [
          { key: 'brown', hex: '#6B4B35', name: 'Vintage Brown', img: 'extracted_assets/products_hd/crestpouch_brown.jpg' },
          { key: 'black', hex: '#1C1D1F', name: 'Pure Black', img: 'extracted_assets/products_hd/crestpouch_black.jpg' }
        ]
      }

    };

    let activeModalProduct = null;
    let activeModalColor = null;

    function openProductModal(productId) {
      const aliasMap = {
        bella: 'belle',
        urbanexclusive: 'urban-exclusive',
        nubuckurbanexclusive: 'nubuck-urban-exclusive',
        nubuckbackpack: 'nubuck-backpack',
        doppkit: 'dopp-kit',
        fannypack: 'fanny-pack',
        metrovault: 'metro-vault',
        crestpouch: 'crest-pouch',
        horizonclutch: 'horizon-clutch',
        sunglass: 'sunglass-holder',
        sunglassholder: 'sunglass-holder'
      };
      const cleanRaw = String(productId || '').toLowerCase().trim();
      let canonical = aliasMap[cleanRaw] || cleanRaw;
      if (typeof resolveUrbainProduct === 'function') {
        const resolved = resolveUrbainProduct(canonical);
        if (resolved && resolved.handle) canonical = resolved.handle;
      }
      let selColor = '';
      try {
        const evt = window.event;
        const clickedCard = evt && evt.target && evt.target.closest ? evt.target.closest('.arrival-card-slide, .product-card') : null;
        if (clickedCard) {
          selColor = clickedCard.getAttribute('data-selected-color') || '';
        }
      } catch (err) {}
      if (window.urbainSearch && typeof window.urbainSearch.recordView === 'function') {
        try { window.urbainSearch.recordView(canonical); } catch (err2) {}
      }
      window.location.href = 'product.html?item=' + encodeURIComponent(canonical) + (selColor ? '&color=' + encodeURIComponent(selColor) : '');
    }

    function closeProductModal() {
      const modal = document.getElementById('quick-view-modal');
      modal.classList.remove('active');
      document.body.style.overflow = '';
    }

    function addModalToBag() {
      const prodObj = (activeModalProduct && productCatalogData[activeModalProduct]) ? productCatalogData[activeModalProduct] : null;
      const modalImg = document.getElementById('quick-modal-img');
      const activeSwatch = document.querySelector('#quick-modal-swatches .swatch-dot.active, #quick-modal-swatches button.active');
      const chosenColor = (activeSwatch && (activeSwatch.getAttribute('title') || activeSwatch.textContent.trim())) || 'Signature';
      closeProductModal();
      if (window.urbainCart) {
        window.urbainCart.add({
          handle: activeModalProduct || '',
          title: prodObj ? prodObj.title : 'URBAIN Piece',
          price: prodObj ? prodObj.price : 0,
          image: modalImg ? modalImg.getAttribute('src') : '',
          color: chosenColor,
          qty: 1
        });
      }
    }

    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') closeProductModal();
    });

    // Interactive Mega-Dropdown Controller for MEN and WOMEN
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

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function() {
        initMegaDropdowns();
        initScrollReveal();
      });
    } else {
      initMegaDropdowns();
      initScrollReveal();
    }
  
