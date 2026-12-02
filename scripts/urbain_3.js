    /* =========================================================================
       PATRON APPRECIATION SPOTLIGHT (DESIGN 06 INTERACTIVE SWITCHER — ALL PAGES)
       ========================================================================= */
    (function initPatronSpotlight() {
      var quotes = [
        {
          id: 'ceo',
          label: 'CEO Briefcase',
          thumb: 'extracted_assets/urbain_store/images/ceo/lv_hero-640w.webp',
          quote: '\u201CThe craftsmanship rivals European leather maisons\u2014supple full-grain hide, solid hardware, and a silhouette that looks just as composed in a Dhaka boardroom as it does at Heathrow.\u201D',
          author: 'Sabbir Chowdhury',
          role: 'Verified CEO & Bagpack Owner'
        },
        {
          id: 'backpack',
          label: 'Bagpack',
          thumb: 'extracted_assets/urbain_store/images/backpack/lv_hero-640w.webp',
          quote: '\u201CZero sagging after four months of daily Dhaka commutes\u2014rich pebbled leather, effortless zipper glide, and a padded laptop sleeve that keeps crisp edges.\u201D',
          author: 'Tanvir Ahmed',
          role: 'Verified Bagpack Owner · Gulshan'
        },
        {
          id: 'amara',
          label: 'Amara',
          thumb: 'extracted_assets/urbain_store/images/amara/lv_hero-640w.webp',
          quote: '\u201CThe brushed gold turn-lock and tactile leather grain stand out everywhere I carry it. Roomy inside yet remarkably structured\u2014feels truly bespoke.\u201D',
          author: 'Nadia Kabir',
          role: 'Verified Amara Owner · Banani'
        },
        {
          id: 'belle',
          label: 'Belle',
          thumb: 'extracted_assets/urbain_store/images/belle/lv_hero-640w.webp',
          quote: '\u201CFeatherlight on the shoulder yet stands upright beside every conference table. Velvet dust-bag packaging and clean blind embossing arrived spotless.\u201D',
          author: 'Samira Tariq',
          role: 'Verified Belle Owner · Dhanmondi'
        }
      ];

      function injectPatronStyles() {
        if (document.getElementById('urbain-patron-spotlight-styles')) return;
        var st = document.createElement('style');
        st.id = 'urbain-patron-spotlight-styles';
        st.textContent = [
          '.patron-spotlight-section {',
          '  background: #FFFFFF;',
          '  padding: clamp(3.75rem, 5.8vw, 5.5rem) clamp(16px, 3vw, 48px);',
          '  text-align: center;',
          '  width: 100%;',
          '  box-sizing: border-box;',
          '}',
          '.patron-spotlight-inner {',
          '  max-width: 920px;',
          '  margin: 0 auto;',
          '}',
          '.patron-spotlight-label {',
          '  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;',
          '  font-size: 11px;',
          '  letter-spacing: 0.2em;',
          '  text-transform: uppercase;',
          '  color: #767676;',
          '  margin: 0 0 14px 0;',
          '  font-weight: 700;',
          '}',
          '.patron-spotlight-stars {',
          '  color: #141414;',
          '  font-size: 14px;',
          '  letter-spacing: 2px;',
          '  line-height: 1;',
          '}',
          '.patron-spotlight-quote {',
          '  max-width: 820px;',
          '  margin: 18px auto 26px;',
          '  font-family: "Playfair Display", "Cormorant Garamond", Georgia, "Times New Roman", serif;',
          '  font-size: clamp(1.35rem, 2.15vw, 1.95rem);',
          '  line-height: 1.42;',
          '  color: #141414;',
          '  font-weight: 400;',
          '}',
          '.patron-spotlight-author {',
          '  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;',
          '  font-size: 13px;',
          '  font-weight: 600;',
          '  color: #141414;',
          '  margin: 0 0 30px 0;',
          '}',
          '.patron-spotlight-author .patron-role {',
          '  color: #767676;',
          '  font-weight: 400;',
          '}',
          '.patron-spotlight-switcher {',
          '  display: flex;',
          '  align-items: center;',
          '  justify-content: center;',
          '  flex-wrap: wrap;',
          '  gap: 12px;',
          '}',
          '.patron-nav-btn {',
          '  width: 38px;',
          '  height: 38px;',
          '  border-radius: 50%;',
          '  background: #FFFFFF;',
          '  color: #141414;',
          '  border: 1px solid #DCDCD8;',
          '  display: inline-flex;',
          '  align-items: center;',
          '  justify-content: center;',
          '  font-size: 16px;',
          '  cursor: pointer;',
          '  transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;',
          '}',
          '.patron-piece-btn {',
          '  display: inline-flex;',
          '  align-items: center;',
          '  gap: 8px;',
          '  padding: 6px 14px 6px 6px;',
          '  border: 1px solid #E5E5E0;',
          '  border-radius: 999px;',
          '  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;',
          '  font-size: 12px;',
          '  color: #555555;',
          '  background: #FFFFFF;',
          '  cursor: pointer;',
          '  transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;',
          '}',
          '.patron-piece-btn.active {',
          '  border-color: #141414;',
          '  color: #141414;',
          '  font-weight: 600;',
          '  background: #F8F8F6;',
          '}',
          '.patron-piece-btn img {',
          '  width: 28px;',
          '  height: 28px;',
          '  border-radius: 50%;',
          '  object-fit: cover;',
          '  display: block;',
          '  flex-shrink: 0;',
          '}',
          '@media (hover: hover) and (pointer: fine) {',
          '  .patron-nav-btn:hover,',
          '  .patron-piece-btn:hover {',
          '    border-color: #141414;',
          '    color: #141414;',
          '  }',
          '}',
          '@media (max-width: 1024px) {',
          '  .patron-nav-btn { min-width: 44px; min-height: 44px; }',
          '  .patron-piece-btn { min-height: 44px; }',
          '}'
        ].join('\n');
        document.head.appendChild(st);
      }

      function buildSpotlightDom(root) {
        var inner = document.createElement('div');
        inner.className = 'patron-spotlight-inner';

        var label = document.createElement('div');
        label.className = 'patron-spotlight-label';
        label.textContent = 'Patron Appreciation \u00B7 4.9 / 5 Average';

        var stars = document.createElement('div');
        stars.className = 'patron-spotlight-stars';
        stars.setAttribute('aria-label', '5 out of 5 stars');
        stars.textContent = '\u2605\u2605\u2605\u2605\u2605';

        var blockquote = document.createElement('blockquote');
        blockquote.className = 'patron-spotlight-quote';
        blockquote.id = 'patron-spotlight-quote';
        blockquote.textContent = quotes[0].quote;

        var authorBox = document.createElement('div');
        authorBox.className = 'patron-spotlight-author';
        var nameSpan = document.createElement('span');
        nameSpan.id = 'patron-spotlight-name';
        nameSpan.textContent = quotes[0].author;
        var sepNode = document.createTextNode(' \u00A0\u00B7\u00A0 ');
        var roleSpan = document.createElement('span');
        roleSpan.className = 'patron-role';
        roleSpan.id = 'patron-spotlight-role';
        roleSpan.textContent = quotes[0].role;
        authorBox.appendChild(nameSpan);
        authorBox.appendChild(sepNode);
        authorBox.appendChild(roleSpan);

        var switcher = document.createElement('div');
        switcher.className = 'patron-spotlight-switcher';

        var prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'patron-nav-btn';
        prevBtn.id = 'patron-prev-btn';
        prevBtn.setAttribute('aria-label', 'Previous patron review');
        prevBtn.textContent = '\u2039';
        switcher.appendChild(prevBtn);

        for (var i = 0; i < quotes.length; i++) {
          var q = quotes[i];
          var pBtn = document.createElement('button');
          pBtn.type = 'button';
          pBtn.className = i === 0 ? 'patron-piece-btn active' : 'patron-piece-btn';
          pBtn.setAttribute('data-patron-idx', String(i));
          pBtn.setAttribute('aria-pressed', i === 0 ? 'true' : 'false');

          var im = document.createElement('img');
          im.src = q.thumb;
          im.alt = q.label;
          im.width = 28;
          im.height = 28;
          im.loading = 'lazy';
          im.decoding = 'async';

          var txtSpan = document.createElement('span');
          txtSpan.textContent = q.label;

          pBtn.appendChild(im);
          pBtn.appendChild(txtSpan);
          switcher.appendChild(pBtn);
        }

        var nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'patron-nav-btn';
        nextBtn.id = 'patron-next-btn';
        nextBtn.setAttribute('aria-label', 'Next patron review');
        nextBtn.textContent = '\u203A';
        switcher.appendChild(nextBtn);

        inner.appendChild(label);
        inner.appendChild(stars);
        inner.appendChild(blockquote);
        inner.appendChild(authorBox);
        inner.appendChild(switcher);
        root.appendChild(inner);
      }

      function resolveInitialIndex() {
        try {
          var params = new URLSearchParams(window.location.search);
          var raw = (params.get('item') || params.get('handle') || params.get('product') || '').toLowerCase();
          if (raw === 'backpack' || raw === 'nubuck-backpack') return 1;
          if (raw === 'amara') return 2;
          if (raw === 'belle' || raw === 'bella') return 3;
        } catch (err) {}
        return 0;
      }

      function mountSpotlight() {
        var root = document.getElementById('patron-reviews-spotlight');
        if (!root) return;

        if (window.getComputedStyle(root).textAlign !== 'center') {
          injectPatronStyles();
        }
        if (root.children.length === 0) {
          buildSpotlightDom(root);
        }

        var quoteEl = document.getElementById('patron-spotlight-quote');
        var authorNameEl = document.getElementById('patron-spotlight-name');
        var authorRoleEl = document.getElementById('patron-spotlight-role');
        var prevBtn = document.getElementById('patron-prev-btn');
        var nextBtn = document.getElementById('patron-next-btn');
        var btns = root.querySelectorAll('.patron-piece-btn');
        if (!quoteEl || !authorNameEl || !authorRoleEl || !btns.length) return;

        var currentIdx = resolveInitialIndex();
        function selectIndex(idx) {
          currentIdx = ((idx % quotes.length) + quotes.length) % quotes.length;
          var item = quotes[currentIdx];
          quoteEl.textContent = item.quote;
          authorNameEl.textContent = item.author;
          authorRoleEl.textContent = item.role;
          for (var i = 0; i < btns.length; i++) {
            var isMatch = i === currentIdx;
            btns[i].classList.toggle('active', isMatch);
            btns[i].setAttribute('aria-pressed', isMatch ? 'true' : 'false');
          }
        }

        selectIndex(currentIdx);

        for (var j = 0; j < btns.length; j++) {
          (function (index) {
            btns[index].addEventListener('click', function () {
              selectIndex(index);
            });
          })(j);
        }
        if (prevBtn) {
          prevBtn.addEventListener('click', function () {
            selectIndex(currentIdx - 1);
          });
        }
        if (nextBtn) {
          nextBtn.addEventListener('click', function () {
            selectIndex(currentIdx + 1);
          });
        }
      }

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mountSpotlight);
      } else {
        mountSpotlight();
      }
    })();
    
