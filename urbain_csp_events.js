/* ==========================================================================
   URBAIN — Zero-Inline-Handler Event Delegation (Strict Nonce CSP Support)
   Replaces HTML onclick/onchange/oninput attributes so script-src never
   requires 'unsafe-inline' or 'unsafe-hashes'.
   ========================================================================== */
(function () {
  'use strict';

  function parseBool(val) {
    return val === 'true' || val === '1';
  }

  function invokeGlobal(name) {
    var fn = window[name];
    if (typeof fn === 'function') {
      var args = Array.prototype.slice.call(arguments, 1);
      return fn.apply(window, args);
    }
    return undefined;
  }

  document.addEventListener('click', function (e) {
    // 1. Swatch / nested triggers with stopPropagation checked first
    var stopTarget = e.target && e.target.closest ? e.target.closest('[data-u-click]') : null;
    if (stopTarget) {
      var action = stopTarget.getAttribute('data-u-click');
      var arg = stopTarget.getAttribute('data-u-arg');
      var arg2 = stopTarget.getAttribute('data-u-arg2');

      if (stopTarget.getAttribute('data-u-stop') === '1') {
        e.stopPropagation();
      }
      if (stopTarget.getAttribute('data-u-prevent') === '1' || (stopTarget.tagName === 'A' && stopTarget.getAttribute('href') === '#')) {
        e.preventDefault();
      }

      if (action === 'toggleDrawer') {
        if (typeof window.toggleDrawer === 'function') invokeGlobal('toggleDrawer', parseBool(arg));
        else invokeGlobal('toggleMobileDrawer', parseBool(arg));
      } else if (action === 'toggleMobileDrawer') {
        if (typeof window.toggleMobileDrawer === 'function') invokeGlobal('toggleMobileDrawer', parseBool(arg));
        else invokeGlobal('toggleDrawer', parseBool(arg));
      } else if (action === 'toggleCartDrawer') {
        invokeGlobal('toggleCartDrawer', parseBool(arg));
      } else if (action === 'toggleSearchModal') {
        invokeGlobal('toggleSearchModal', parseBool(arg));
      } else if (action === 'toggleConciergeDrawer') {
        invokeGlobal('toggleConciergeDrawer', parseBool(arg));
      } else if (action === 'openAccountModal') {
        if (window.urbainAccount && typeof window.urbainAccount.handleAccountIconClick === 'function') {
          window.urbainAccount.handleAccountIconClick();
        } else {
          invokeGlobal('toggleConciergeDrawer', true);
        }
      } else if (action === 'openProductModal') {
        invokeGlobal('openProductModal', arg);
      } else if (action === 'closeProductModal') {
        invokeGlobal('closeProductModal');
      } else if (action === 'addModalToBag') {
        invokeGlobal('addModalToBag');
      } else if (action === 'switchProductDualColor') {
        invokeGlobal('switchProductDualColor', arg, Number(arg2), stopTarget);
      } else if (action === 'setGridCols') {
        invokeGlobal('setGridCols', Number(arg));
      } else if (action === 'slideArrivals') {
        invokeGlobal('slideArrivals', Number(arg));
      } else if (action === 'toggleFilterPopover') {
        invokeGlobal('toggleFilterPopover', arg, stopTarget);
      } else if (action === 'toggleFilterBox') {
        invokeGlobal('toggleFilterBox', arg);
      } else if (action === 'toggleSortPopover') {
        invokeGlobal('toggleSortPopover', stopTarget);
      } else if (action === 'selectSortOption') {
        invokeGlobal('selectSortOption', arg, stopTarget);
      } else if (action === 'resetPriceFilter') {
        invokeGlobal('resetPriceFilter');
      } else if (action === 'printInvoice') {
        if (typeof window.print === 'function') window.print();
      }
      return;
    }

    // 2. Backdrop self-click closes (only when clicking the backdrop itself)
    if (e.target && e.target.getAttribute && e.target.hasAttribute('data-u-backdrop')) {
      var fnName = e.target.getAttribute('data-u-backdrop');
      if (fnName === 'closeProductModal') {
        invokeGlobal('closeProductModal');
      } else {
        invokeGlobal(fnName, false);
      }
    }
  });

  document.addEventListener('change', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-u-change]') : null;
    if (!el) return;
    var action = el.getAttribute('data-u-change');
    if (action === 'applyCatalogFilters') {
      invokeGlobal('applyCatalogFilters');
    } else if (action === 'applyCatalogSort') {
      invokeGlobal('applyCatalogSort', el.value);
    }
  });

  document.addEventListener('input', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-u-input]') : null;
    if (!el) return;
    var action = el.getAttribute('data-u-input');
    if (action === 'runLiveSearch') {
      invokeGlobal('runLiveSearch', el.value);
    } else if (action === 'handlePriceInputChange') {
      if (typeof window.handlePriceInputChange === 'function') {
        invokeGlobal('handlePriceInputChange');
      } else {
        var maxInp = document.getElementById('price-max-input');
        var slider = document.getElementById('price-slider');
        if (slider && maxInp && maxInp.value !== '') {
          var v = parseFloat(String(maxInp.value).replace(/[^0-9.]/g, ''));
          if (!isNaN(v)) slider.value = String(v);
        }
        invokeGlobal('applyCatalogFilters');
      }
    } else if (action === 'handlePriceSliderChange') {
      if (typeof window.handlePriceSliderChange === 'function') {
        invokeGlobal('handlePriceSliderChange', el.value);
      } else {
        var maxInp2 = document.getElementById('price-max-input');
        if (maxInp2) maxInp2.value = String(el.value);
        invokeGlobal('applyCatalogFilters');
      }
    }
  });

  function enableAsyncFontLinks() {
    var fontLinks = document.querySelectorAll('link[data-u-font-async]');
    for (var i = 0; i < fontLinks.length; i++) {
      if (fontLinks[i].media !== 'all') fontLinks[i].media = 'all';
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enableAsyncFontLinks);
  } else {
    enableAsyncFontLinks();
  }
})();
