    function toggleMobileDrawer(open) {
      var el = document.getElementById('mobile-drawer-overlay');
      if (el) el.classList.toggle('open', !!open);
    }
    window.toggleDrawer = toggleMobileDrawer;

    (function initHeaderDropdowns() {
      var dropdowns = document.querySelectorAll('.nav-dropdown-wrap');
      dropdowns.forEach(function (wrap) {
        var btn = wrap.querySelector('.nav-trigger-btn');
        var closeTimer = null;
        wrap.addEventListener('mouseenter', function () {
          if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
          dropdowns.forEach(function (w) { if (w !== wrap) w.classList.remove('is-open'); });
          wrap.classList.add('is-open');
        });
        wrap.addEventListener('mouseleave', function () {
          closeTimer = setTimeout(function () { wrap.classList.remove('is-open'); }, 200);
        });
        if (btn) {
          btn.addEventListener('click', function (e) {
            var targetHref = btn.getAttribute('data-href');
            var isHoverDevice = window.matchMedia && window.matchMedia('(hover: hover)').matches;
            if (targetHref && (isHoverDevice || wrap.classList.contains('is-open'))) {
              window.location.href = targetHref;
              return;
            }
            e.preventDefault();
            e.stopPropagation();
            var wasOpen = wrap.classList.contains('is-open');
            dropdowns.forEach(function (w) { w.classList.remove('is-open'); });
            if (!wasOpen) wrap.classList.add('is-open');
          });
        }
      });
      document.addEventListener('click', function (e) {
        if (!e.target.closest('.nav-dropdown-wrap')) {
          dropdowns.forEach(function (w) { w.classList.remove('is-open'); });
        }
      });
    })();
  
