    /* =========================================================================
       PATRON APPRECIATION SPOTLIGHT (DESIGN 06 INTERACTIVE SWITCHER)
       ========================================================================= */
    (function initPatronSpotlight() {
      var quotes = [
        {
          id: 'ceo',
          quote: '\u201CThe craftsmanship rivals European leather maisons\u2014supple full-grain hide, solid hardware, and a silhouette that looks just as composed in a Dhaka boardroom as it does at Heathrow.\u201D',
          author: 'Sabbir Chowdhury',
          role: 'Verified CEO & Bagpack Owner'
        },
        {
          id: 'backpack',
          quote: '\u201CZero sagging after four months of daily Dhaka commutes\u2014rich pebbled leather, effortless zipper glide, and a padded laptop sleeve that keeps crisp edges.\u201D',
          author: 'Tanvir Ahmed',
          role: 'Verified Bagpack Owner · Gulshan'
        },
        {
          id: 'amara',
          quote: '\u201CThe brushed gold turn-lock and tactile leather grain stand out everywhere I carry it. Roomy inside yet remarkably structured\u2014feels truly bespoke.\u201D',
          author: 'Nadia Kabir',
          role: 'Verified Amara Owner · Banani'
        },
        {
          id: 'belle',
          quote: '\u201CFeatherlight on the shoulder yet stands upright beside every conference table. Velvet dust-bag packaging and clean blind embossing arrived spotless.\u201D',
          author: 'Samira Tariq',
          role: 'Verified Belle Owner · Dhanmondi'
        }
      ];

      function mountSpotlight() {
        var root = document.getElementById('patron-reviews-spotlight');
        if (!root) return;
        var quoteEl = document.getElementById('patron-spotlight-quote');
        var authorNameEl = document.getElementById('patron-spotlight-name');
        var authorRoleEl = document.getElementById('patron-spotlight-role');
        var prevBtn = document.getElementById('patron-prev-btn');
        var nextBtn = document.getElementById('patron-next-btn');
        var btns = root.querySelectorAll('.patron-piece-btn');
        if (!quoteEl || !authorNameEl || !authorRoleEl || !btns.length) return;

        var currentIdx = 0;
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
    
