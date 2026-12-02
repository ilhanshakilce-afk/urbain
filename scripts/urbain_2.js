/* =========================================================================
       ARRIVALS PROGRESS TRACK & SCROLL SYNC
       ========================================================================= */
    (function initArrivalsScrollbar() {
      const track = document.getElementById('arrivals-track');
      const progressFill = document.getElementById('arrivals-progress-fill');
      const progressTrack = document.getElementById('arrivals-progress-track');
      if (!track || !progressFill) return;

      function updateProgress() {
        const maxScroll = track.scrollWidth - track.clientWidth;
        if (maxScroll <= 0) {
          progressFill.style.width = '100%';
          progressFill.style.left = '0%';
          return;
        }
        const visibleRatio = track.clientWidth / track.scrollWidth;
        const fillWidthPct = Math.max(12, Math.min(100, visibleRatio * 100));
        const scrollPct = track.scrollLeft / maxScroll;
        const maxLeft = 100 - fillWidthPct;
        progressFill.style.width = fillWidthPct + '%';
        progressFill.style.left = (scrollPct * maxLeft) + '%';
      }

      track.addEventListener('scroll', updateProgress, { passive: true });
      window.addEventListener('resize', updateProgress, { passive: true });
      updateProgress();

      if (progressTrack) {
        progressTrack.addEventListener('click', (e) => {
          const rect = progressTrack.getBoundingClientRect();
          const clickX = e.clientX - rect.left;
          const ratio = Math.min(1, Math.max(0, clickX / rect.width));
          const maxScroll = track.scrollWidth - track.clientWidth;
          track.scrollTo({ left: ratio * maxScroll, behavior: 'smooth' });
        });
      }
    })();

    /* =========================================================================
       LUXURY VIDEO PLAYER CONTROLS (FULLSCREEN, VOLUME, PAUSE/PLAY, TIMESTAMP)
       ========================================================================= */
    (function initLuxuryVideoPlayers() {
      function formatTime(seconds) {
        if (isNaN(seconds) || seconds < 0) return '00:00';
        const mins = Math.floor(seconds / 60);
        const secs = Math.floor(seconds % 60);
        return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
      }

      document.querySelectorAll('.video-luxury-controls').forEach(controls => {
        const videoId = controls.getAttribute('data-player');
        const video = document.getElementById(videoId);
        if (!video) return;

        const container = controls.closest('.video-player-container') || video.parentElement;
        const btnPlayPause = controls.querySelector('.btn-play-pause');
        const iconPlay = controls.querySelector('.v-icon-play');
        const iconPause = controls.querySelector('.v-icon-pause');
        const timelineWrapper = controls.querySelector('.v-timeline-wrapper');
        const timelineProgress = controls.querySelector('.v-timeline-progress');
        const timeCurrent = controls.querySelector('.v-time-current');
        const timeTotal = controls.querySelector('.v-time-total');
        const btnMute = controls.querySelector('.btn-mute');
        const iconUnmuted = controls.querySelector('.v-icon-unmuted');
        const iconMuted = controls.querySelector('.v-icon-muted');
        const volumeSlider = controls.querySelector('.v-volume-slider');
        const btnFullscreen = controls.querySelector('.btn-fullscreen');

        // Initial Duration
        video.addEventListener('loadedmetadata', () => {
          if (timeTotal) timeTotal.textContent = formatTime(video.duration);
        });
        if (video.duration && timeTotal) {
          timeTotal.textContent = formatTime(video.duration);
        }

        // Time Update
        video.addEventListener('timeupdate', () => {
          if (timeCurrent) timeCurrent.textContent = formatTime(video.currentTime);
          if (timeTotal && video.duration && (timeTotal.textContent === '00:00' || timeTotal.textContent === '00:17')) {
            timeTotal.textContent = formatTime(video.duration);
          }
          if (timelineProgress && video.duration) {
            const pct = (video.currentTime / video.duration) * 100;
            timelineProgress.style.width = pct + '%';
          }
        });

        // Play / Pause
        function updatePlayPauseIcons() {
          if (video.paused) {
            if (iconPlay) iconPlay.style.display = 'block';
            if (iconPause) iconPause.style.display = 'none';
          } else {
            if (iconPlay) iconPlay.style.display = 'none';
            if (iconPause) iconPause.style.display = 'block';
          }
        }
        if (btnPlayPause) {
          btnPlayPause.addEventListener('click', (e) => {
            e.stopPropagation();
            if (video.paused) {
              video.play();
            } else {
              video.pause();
            }
            updatePlayPauseIcons();
          });
        }
        video.addEventListener('play', updatePlayPauseIcons);
        video.addEventListener('pause', updatePlayPauseIcons);

        // Timeline Seek
        if (timelineWrapper) {
          timelineWrapper.addEventListener('click', (e) => {
            e.stopPropagation();
            const rect = timelineWrapper.getBoundingClientRect();
            const clickPos = (e.clientX - rect.left) / rect.width;
            if (video.duration) {
              video.currentTime = Math.min(video.duration, Math.max(0, clickPos * video.duration));
            }
          });
        }

        // Volume & Mute Controls
        function updateVolumeUI() {
          const isMuted = video.muted || video.volume === 0;
          if (iconUnmuted && iconMuted) {
            if (isMuted) {
              iconUnmuted.style.display = 'none';
              iconMuted.style.display = 'block';
            } else {
              iconUnmuted.style.display = 'block';
              iconMuted.style.display = 'none';
            }
          }
          if (volumeSlider) {
            volumeSlider.value = isMuted ? 0 : video.volume;
          }
        }

        if (btnMute) {
          btnMute.addEventListener('click', (e) => {
            e.stopPropagation();
            if (video.muted) {
              video.muted = false;
              if (video.volume === 0) video.volume = 0.75;
            } else {
              video.muted = true;
            }
            updateVolumeUI();
          });
        }

        if (volumeSlider) {
          volumeSlider.addEventListener('input', (e) => {
            e.stopPropagation();
            const val = parseFloat(volumeSlider.value);
            video.volume = val;
            video.muted = (val === 0);
            updateVolumeUI();
          });
        }
        video.addEventListener('volumechange', updateVolumeUI);
        updateVolumeUI();

        // Fullscreen Toggle
        if (btnFullscreen) {
          btnFullscreen.addEventListener('click', (e) => {
            e.stopPropagation();
            const target = container || video;
            if (!document.fullscreenElement) {
              if (target.requestFullscreen) target.requestFullscreen();
              else if (target.webkitRequestFullscreen) target.webkitRequestFullscreen();
              else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
            } else {
              if (document.exitFullscreen) document.exitFullscreen();
              else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
            }
          });
        }
      });
    })();
  
  /* ==========================================================================
     URBAIN INTERACTIVE ENGINE (COLOR SWAP, QUICK ADD, IG LIGHTBOX, AUTOPLAY)
     ========================================================================== */
  
  // Instagram Posts Registry
  const IG_POSTS_REGISTRY = [
    {
      type: 'image',
      src: 'extracted_assets/products_hd/ig_hd_01.jpg',
      title: 'Sunglass Case',
      caption: 'A little luxury for the things you never leave behind.\nCrafted in supple saddle leather with brass hardware and soft velvet lining.\nProtect your shades in style.\n\n#Urbain #LeatherGoods #SunglassCase #Artisan #EverydayLuxury',
      date: 'July 30'
    },
    {
      type: 'image',
      src: 'extracted_assets/products_hd/ig_hd_02.jpg',
      title: 'Executive Briefcase',
      caption: 'Carries deadlines, documents and a 16″ laptop.\nStill manages to look better than everyone in the meeting.\nThe NUBUCK URBAN EXCLUSIVE combines polished structure, generous space and rich Nubuck texture made to elevate even the simplest look.\n\n#EXCLUSIVE #UrbainPremium #lifestyle #TimelessStyle #ModernEssentials',
      date: 'July 28'
    },
    {
      type: 'image',
      src: 'extracted_assets/products_hd/ig_hd_03.jpg',
      title: 'Nubuck Bagpack',
      caption: 'Your favourite Urbain bagpack just entered its premium era.\nThe same best-selling design, now crafted in rich Nubuck leather ready for workdays, casual plans and wherever the weekend takes you.\n\nNUBUCK BAGPACK\nAvailable in Black & Brown.\n#Bagpack #LeatherBagpack #luxury #nubuck #urbain',
      date: 'July 21'
    },
    {
      type: 'image',
      src: 'extracted_assets/products_hd/ig_hd_04.jpg',
      title: 'Horizon Clutch',
      caption: 'Still carrying a large bag just for your iPad and a few essentials?\nThe HORIZON Clutch gives you the space you need without the unnecessary bulk. Sleek from the outside, surprisingly spacious enough for an iPad/tab, charger, wallet along with daily accessories, and finished in premium Nubuck leather.\nAvailable in Black and Brown.\n\nNow, what would you carry in yours?\n#HorizonClutch #UrbainPremium #CarryWithEase #TimelessStyle',
      date: 'July 20'
    },
    {
      type: 'image',
      src: 'extracted_assets/products_hd/ig_hd_05.jpg',
      title: 'Crest Pouch',
      caption: 'Some accessories simply carry your things.\nOthers change how you carry yourself.\nCrafted from Nubuck top-grain leather, the Crest Pouch combines a rich hand touch feel with the space your everyday essentials actually need.\nA small detail that makes the whole look feel complete.\n\n#UrbainDhaka #CrestPouch #NubuckLeather #PremiumCollection #EverydayLuxury',
      date: 'July 19'
    },
    {
      type: 'video',
      src: 'extracted_assets/urbain_instagram/ig_reel_2_nubuck_backpack.mp4',
      poster: 'extracted_assets/products_hd/ig_hd_06.jpg',
      title: 'Nubuck Bagpack Reel',
      caption: 'Try not to pause.\nYou can’t.\nBecause nubuck hits different up close.\nUrbain Nubuck Bagpack 🤎\n\n#Nubuck #NubuckLeather #NubuckBagpack #LeatherBagpack #LeatherGoods',
      date: 'March 3'
    },
    {
      type: 'video',
      src: 'extracted_assets/urbain_instagram/ig_reel_5_crest_pouch.mp4',
      poster: 'extracted_assets/products_hd/ig_hd_07.jpg',
      title: 'Crest Pouch Velvet',
      caption: 'Crest Pouch — crafted in nubuck leather for that soft, velvety touch you can’t stop feeling.\nMatte finish, rich texture, and a luxury look that stays low-key but loud.\nBuilt for your daily essentials—wallet, phone, keys, documents—without the bulk.\nThis is Urbain’s Premium Collection. 🖤\n\n#UrbainDhaka #CrestPouch #NubuckLeather #PremiumCollection #EverydayLuxury',
      date: 'February 20'
    },
    {
      type: 'video',
      src: 'extracted_assets/urbain_instagram/ig_reel_6_backpack.mp4',
      poster: 'extracted_assets/products_hd/ig_hd_08.jpg',
      title: 'Everyday Coffee Runs',
      caption: 'From meetings to coffee runs—this is the bagpack that doesn’t try too hard.\nNubuck leather gives it that soft, rich, “always classy” vibe.\nNew collection.\nIf you loved our regular bagpack, this one’s your “grown-up” version.\n\n#Urbain #UrbainDhaka #NubuckBagpack #BagpackBangladesh #LeatherBagpack',
      date: 'February 23'
    }
  ];

  // Open Instagram Modal Lightbox
  function openIgModal(idx) {
    const post = IG_POSTS_REGISTRY[idx];
    if (!post) return;
    
    const modal = document.getElementById('ig-lightbox-modal');
    const mediaWrap = document.getElementById('ig-modal-media-wrap');
    const captionBody = document.getElementById('ig-modal-caption-body');
    const postDate = document.getElementById('ig-modal-post-date');
    
    mediaWrap.textContent = '';
    if (post.type === 'video') {
      const vid = document.createElement('video');
      vid.src = post.src;
      vid.autoplay = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.controls = true;
      vid.style.cssText = 'width:100%; height:100%; object-fit:contain; background:#000;';
      mediaWrap.appendChild(vid);
    } else {
      const im = document.createElement('img');
      im.src = post.src;
      im.alt = post.title || 'URBAIN Instagram';
      im.style.cssText = 'width:100%; height:100%; object-fit:contain; background:#000;';
      mediaWrap.appendChild(im);
    }
    
    captionBody.textContent = post.caption;
    postDate.textContent = post.date;
    
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  }

  // Close Instagram Modal Lightbox
  function closeIgModal(e) {
    if (e && e.target && e.target.closest && e.target.closest('.ig-modal-dialog') && !e.target.classList.contains('ig-modal-close')) {
      return;
    }
    const modal = document.getElementById('ig-lightbox-modal');
    if (modal) {
      modal.classList.remove('active');
      const mediaWrap = document.getElementById('ig-modal-media-wrap');
      if (mediaWrap) mediaWrap.textContent = '';
      document.body.style.overflow = '';
    }
  }

  // Dual-color switcher for all 16 New Arrivals products
  function switchProductDualColor(handle, colorIdx, btn) {
    const card = btn ? btn.closest('.arrival-card-slide') : null;
    const imgElem = (card && card.querySelector('.arrival-slide-img')) || document.getElementById('img-' + handle);
    if (!imgElem) return;
    
    const src1 = imgElem.getAttribute('data-c1');
    const src2 = imgElem.getAttribute('data-c2');
    const targetSrc = (colorIdx === 1 && src1) ? src1 : ((colorIdx === 2 && src2) ? src2 : '');
    if (targetSrc) {
      if (/\.(jpe?g|png)$/i.test(targetSrc) && targetSrc.indexOf('extracted_assets/') === 0) {
        const baseW = targetSrc.replace(/\.(jpe?g|png)$/i, '');
        imgElem.srcset = baseW + '-640w.webp 640w, ' + baseW + '.webp 960w';
      } else {
        imgElem.removeAttribute('srcset');
      }
      imgElem.src = targetSrc;
    }
    
    // Update active swatch state
    if (card) {
      card.querySelectorAll('.swatch-dot-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    }
  }

  // Silky-smooth physics-based mouse click-and-drag carousel (New Arrivals & Bestsellers)
  (function initSmoothCarouselDrag() {
    if (!document.getElementById('urbain-carousel-drag-css')) {
      const st = document.createElement('style');
      st.id = 'urbain-carousel-drag-css';
      st.textContent = [
        '.arrivals-carousel-track { cursor: grab !important; user-select: none !important; -webkit-user-select: none !important; }',
        '.arrivals-carousel-track .arrival-card-slide { cursor: grab !important; }',
        '.arrivals-carousel-track img { -webkit-user-drag: none !important; user-drag: none !important; pointer-events: auto; }',
        '.arrivals-carousel-track.is-dragging, .arrivals-carousel-track.is-dragging * { cursor: grabbing !important; }',
        '.arrivals-carousel-track.is-dragging, .arrivals-carousel-track.is-gliding { scroll-snap-type: none !important; scroll-behavior: auto !important; }'
      ].join('\n');
      document.head.appendChild(st);
    }

    document.querySelectorAll('.arrivals-carousel-track').forEach(function (track) {
      // Prevent native browser ghost-image dragging on all product images
      track.querySelectorAll('img').forEach(function (img) {
        img.setAttribute('draggable', 'false');
      });
      track.addEventListener('dragstart', function (e) { e.preventDefault(); });

      let isDown = false;
      let dragged = false;
      let startX = 0;
      let scrollStart = 0;
      let lastX = 0;
      let lastTime = 0;
      let velocity = 0; // px per ms
      let rafId = null;
      let suppressClickUntil = 0;

      function stopGlide() {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        track.classList.remove('is-gliding');
      }

      function snapToNearestCard() {
        const firstCard = track.querySelector('.arrival-card-slide');
        if (!firstCard) {
          track.classList.remove('is-gliding');
          return;
        }
        const cardW = firstCard.getBoundingClientRect().width;
        if (!cardW) {
          track.classList.remove('is-gliding');
          return;
        }
        const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
        const target = Math.min(maxScroll, Math.max(0, Math.round(track.scrollLeft / cardW) * cardW));
        const startPos = track.scrollLeft;
        const delta = target - startPos;
        if (Math.abs(delta) < 1) {
          track.classList.remove('is-gliding');
          return;
        }
        const duration = 260;
        const t0 = performance.now();
        function animateSnap(now) {
          const p = Math.min(1, (now - t0) / duration);
          // Ease out cubic
          const eased = 1 - Math.pow(1 - p, 3);
          track.scrollLeft = startPos + delta * eased;
          if (p < 1) {
            rafId = requestAnimationFrame(animateSnap);
          } else {
            rafId = null;
            track.classList.remove('is-gliding');
          }
        }
        rafId = requestAnimationFrame(animateSnap);
      }

      track.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return; // Left mouse button only
        if (e.target.closest('button')) return; // Allow color swatch clicks
        stopGlide();
        isDown = true;
        dragged = false;
        startX = e.clientX;
        lastX = e.clientX;
        lastTime = performance.now();
        scrollStart = track.scrollLeft;
        velocity = 0;
        e.preventDefault(); // Prevent text selection & ghost drag immediately
      });

      window.addEventListener('mousemove', function (e) {
        if (!isDown) return;
        const dxTotal = e.clientX - startX;
        if (!dragged && Math.abs(dxTotal) > 5) {
          dragged = true;
          track.classList.add('is-dragging');
        }
        if (dragged) {
          e.preventDefault();
          const now = performance.now();
          const dt = Math.max(1, now - lastTime);
          const dxStep = e.clientX - lastX;
          // Smoothed velocity (px/ms)
          velocity = velocity * 0.4 + (-dxStep / dt) * 0.6;
          lastX = e.clientX;
          lastTime = now;

          const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
          const nextLeft = Math.min(maxScroll, Math.max(0, scrollStart - dxTotal));
          track.scrollLeft = nextLeft;
        }
      });

      function endDrag() {
        if (!isDown) return;
        isDown = false;
        track.classList.remove('is-dragging');

        if (!dragged) return;
        suppressClickUntil = Date.now() + 180;

        // Momentum inertia glide then smooth snap to nearest card
        track.classList.add('is-gliding');
        let v = velocity * 16; // px per ~16ms frame
        const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);

        function stepMomentum() {
          if (Math.abs(v) < 0.6) {
            rafId = null;
            snapToNearestCard();
            return;
          }
          const next = track.scrollLeft + v;
          if (next <= 0 || next >= maxScroll) {
            track.scrollLeft = Math.min(maxScroll, Math.max(0, next));
            rafId = null;
            snapToNearestCard();
            return;
          }
          track.scrollLeft = next;
          v *= 0.91;
          rafId = requestAnimationFrame(stepMomentum);
        }

        if (Math.abs(v) > 1.2) {
          rafId = requestAnimationFrame(stepMomentum);
        } else {
          snapToNearestCard();
        }
      }

      window.addEventListener('mouseup', endDrag);
      window.addEventListener('blur', endDrag);

      // Block accidental product modal click immediately after dragging
      track.addEventListener('click', function (e) {
        if (Date.now() < suppressClickUntil) {
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
    });
  })();

  // Quick Add To Cart function
  function quickAddToCart(handle, title, price, img) {
    if (window.urbainCart) window.urbainCart.add({ handle: handle, title: title, price: price, image: img, qty: 1 });
  }

  // Continuous Autoplay Enforcer for Main Videos
  document.addEventListener('DOMContentLoaded', () => {
    const vFeature = document.getElementById('editorial-17s-video');
    const vHandbag = document.getElementById('handbag-classic-video');
    
    [vFeature, vHandbag].forEach(v => {
      if (v) {
        v.muted = true;
        v.playsInline = true;
        v.loop = true;
        const playPromise = v.play();
        if (playPromise !== undefined) {
          playPromise.catch(() => {
            // Autoplay policy fallback: re-trigger on first interaction
            window.addEventListener('click', () => { v.play(); }, { once: true });
            window.addEventListener('scroll', () => { v.play(); }, { once: true });
          });
        }
      }
    });

    // Close modal on Escape key
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeIgModal();
    });
  });
