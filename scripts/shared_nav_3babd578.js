        (function() {
          try {
            var p = new URLSearchParams(window.location.search);
            var saved = localStorage.getItem('urbain_grid_cols');
            var use7 = (p.get('cols') === '7' || (!p.has('cols') && saved === '7'));
            var g = document.getElementById('main-products-grid');
            if (g && use7) { g.className = 'products-grid cols-7'; }
          } catch(e) {}
        })();
      
