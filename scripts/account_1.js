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

    /* =========================================================================
       MY ACCOUNT PORTAL CONTROLLER
       ========================================================================= */
    (function initAccountPortal() {
      var authMount = document.getElementById('account-auth-mount');
      var dashMount = document.getElementById('account-dashboard-mount');
      var activeChannel = 'all';
      var activeYears = 1;
      var deleteConfirmArmed = false;

      function populateDistrictDropdown(selectedDistrict, selectedArea) {
        var distSel = document.getElementById('acc-in-district');
        var areaSel = document.getElementById('acc-in-area');
        var rowWrap = document.getElementById('acc-district-area-row');
        var areaCol = document.getElementById('acc-area-col');
        if (!distSel || !areaSel) return;

        var map = (window.urbainAccount && window.urbainAccount.districtsMap) || {};
        if (distSel.options.length <= 1) {
          Object.keys(map).sort().forEach(function (dName) {
            var opt = document.createElement('option');
            opt.value = dName;
            opt.textContent = dName;
            distSel.appendChild(opt);
          });
        }

        distSel.value = selectedDistrict && map[selectedDistrict] ? selectedDistrict : '';

        function refreshAreas(chosenDist, chosenArea) {
          areaSel.textContent = '';
          var defOpt = document.createElement('option');
          defOpt.value = '';
          defOpt.textContent = 'Select Area';
          areaSel.appendChild(defOpt);

          if (chosenDist && map[chosenDist]) {
            map[chosenDist].forEach(function (aName) {
              var o = document.createElement('option');
              o.value = aName;
              o.textContent = aName;
              areaSel.appendChild(o);
            });
            areaCol.style.display = 'block';
            rowWrap.classList.remove('acc-row-single');
            areaSel.value = chosenArea || '';
          } else {
            areaCol.style.display = 'none';
            rowWrap.classList.add('acc-row-single');
          }
        }

        refreshAreas(distSel.value, selectedArea);
        distSel.onchange = function () {
          refreshAreas(distSel.value, '');
        };
      }

      function populateSimpleDistrictSelect(selId) {
        var sel = document.getElementById(selId);
        if (!sel || sel.options.length > 1) return;
        var map = (window.urbainAccount && window.urbainAccount.districtsMap) || {};
        Object.keys(map).sort().forEach(function (dName) {
          var opt = document.createElement('option');
          opt.value = dName;
          opt.textContent = dName;
          sel.appendChild(opt);
        });
      }

      function renderAddressesBook() {
        var box = document.getElementById('acc-addresses-list');
        if (!box || !window.urbainAccount || !window.urbainAccount.apiFetch) return;
        populateSimpleDistrictSelect('addr-district');
        box.textContent = '';
        window.urbainAccount.apiFetch('/api/account/addresses')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            box.textContent = '';
            var list = (d && d.ok && Array.isArray(d.addresses)) ? d.addresses : [];
            if (!list.length) {
              var emptyP = document.createElement('p');
              emptyP.style.fontSize = '0.84rem';
              emptyP.style.color = '#666';
              emptyP.textContent = 'No saved addresses yet. Add Home or Office below for faster 1-click checkout.';
              box.appendChild(emptyP);
              return;
            }
            list.forEach(function (a) {
              var card = document.createElement('div');
              card.className = 'acc-sub-card' + (a.isDefault ? ' is-default' : '');
              var top = document.createElement('div');
              var b = document.createElement('span');
              b.className = 'acc-sub-badge';
              b.textContent = a.label + (a.isDefault ? ' · Default' : '');
              var p1 = document.createElement('p');
              p1.style.margin = '8px 0 3px 0';
              p1.style.fontWeight = '700';
              p1.style.fontSize = '0.88rem';
              p1.textContent = a.recipientName + ' · +880' + a.phone10;
              var p2 = document.createElement('p');
              p2.style.margin = '0';
              p2.style.fontSize = '0.8rem';
              p2.style.color = '#555';
              p2.textContent = a.streetAddress + (a.area ? ', ' + a.area : '') + ', ' + a.district + (a.postalCode ? ' ' + a.postalCode : '');
              top.appendChild(b);
              top.appendChild(p1);
              top.appendChild(p2);

              var acts = document.createElement('div');
              acts.className = 'acc-mini-actions';
              if (!a.isDefault) {
                var defBtn = document.createElement('button');
                defBtn.type = 'button';
                defBtn.className = 'acc-mini-btn';
                defBtn.textContent = 'Set Default';
                defBtn.onclick = function () {
                  window.urbainAccount.apiFetch('/api/account/addresses', {
                    method: 'PUT',
                    body: JSON.stringify({ id: a.id })
                  }).then(function () { renderAddressesBook(); });
                };
                acts.appendChild(defBtn);
              }
              var delBtn = document.createElement('button');
              delBtn.type = 'button';
              delBtn.className = 'acc-mini-btn danger';
              delBtn.textContent = 'Remove';
              delBtn.onclick = function () {
                window.urbainAccount.apiFetch('/api/account/addresses?id=' + encodeURIComponent(a.id), {
                  method: 'DELETE',
                  body: '{}'
                }).then(function () { renderAddressesBook(); });
              };
              acts.appendChild(delBtn);

              card.appendChild(top);
              card.appendChild(acts);
              box.appendChild(card);
            });
          }).catch(function () {});
      }

      function renderActiveSessions() {
        var box = document.getElementById('acc-sessions-list');
        if (!box || !window.urbainAccount || !window.urbainAccount.apiFetch) return;
        box.textContent = '';
        window.urbainAccount.apiFetch('/api/account/sessions')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            box.textContent = '';
            var list = (d && d.ok && Array.isArray(d.sessions)) ? d.sessions : [];
            if (!list.length) {
              var emp = document.createElement('p');
              emp.style.fontSize = '0.84rem';
              emp.style.color = '#666';
              emp.textContent = 'Current verified browser session active.';
              box.appendChild(emp);
              return;
            }
            list.forEach(function (s) {
              var card = document.createElement('div');
              card.className = 'acc-sub-card' + (s.isCurrent ? ' is-default' : '');
              var badge = document.createElement('span');
              badge.className = 'acc-sub-badge';
              badge.textContent = s.isCurrent ? 'Current Device' : 'Signed-In Device';
              var title = document.createElement('p');
              title.style.margin = '8px 0 3px 0';
              title.style.fontWeight = '700';
              title.style.fontSize = '0.88rem';
              title.textContent = s.deviceLabel;
              var meta = document.createElement('p');
              meta.style.margin = '0';
              meta.style.fontSize = '0.78rem';
              meta.style.color = '#555';
              meta.textContent = 'IP: ' + s.ipMasked + ' · Signed in ' + new Date(s.createdAt * 1000).toLocaleString();
              card.appendChild(badge);
              card.appendChild(title);
              card.appendChild(meta);
              box.appendChild(card);
            });
          }).catch(function () {});
      }

      function renderSupportTickets() {
        var ordSel = document.getElementById('acc-tkt-order');
        var listBox = document.getElementById('acc-tickets-list');
        var user = window.urbainAccount && window.urbainAccount.getCurrentUser();
        if (ordSel && user) {
          var prev = ordSel.value;
          ordSel.textContent = '';
          var defOpt = document.createElement('option');
          defOpt.value = '';
          defOpt.textContent = 'Select Verified Order';
          ordSel.appendChild(defOpt);
          window.urbainAccount.getCombinedOrders(user).forEach(function (o) {
            var opt = document.createElement('option');
            opt.value = o.orderNo;
            opt.textContent = o.orderNo + ' · ' + o.dateText + ' (' + (o.totalFormatted || '') + ')';
            ordSel.appendChild(opt);
          });
          if (prev) ordSel.value = prev;
        }
        if (!listBox || !window.urbainAccount || !window.urbainAccount.apiFetch) return;
        listBox.textContent = '';
        window.urbainAccount.apiFetch('/api/account/tickets')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) {
            listBox.textContent = '';
            var tlist = (d && d.ok && Array.isArray(d.tickets)) ? d.tickets : [];
            if (!tlist.length) {
              var emp = document.createElement('p');
              emp.style.fontSize = '0.82rem';
              emp.style.color = '#666';
              emp.textContent = 'No open concierge or return requests yet.';
              listBox.appendChild(emp);
              return;
            }
            tlist.forEach(function (t) {
              var card = document.createElement('div');
              card.className = 'acc-sub-card';
              card.style.marginBottom = '10px';
              var top = document.createElement('div');
              top.style.display = 'flex';
              top.style.justifyContent = 'space-between';
              top.style.alignItems = 'center';
              var strong = document.createElement('strong');
              strong.style.fontSize = '0.85rem';
              strong.textContent = t.ticketNo + ' · ' + t.orderNo + ' (' + t.category + ')';
              var st = document.createElement('span');
              st.className = 'acc-sub-badge';
              st.textContent = t.status;
              top.appendChild(strong);
              top.appendChild(st);
              var subj = document.createElement('p');
              subj.style.margin = '4px 0';
              subj.style.fontWeight = '600';
              subj.style.fontSize = '0.84rem';
              subj.textContent = t.subject;
              var msg = document.createElement('p');
              msg.style.margin = '0';
              msg.style.fontSize = '0.8rem';
              msg.style.color = '#444';
              msg.textContent = t.message;
              card.appendChild(top);
              card.appendChild(subj);
              card.appendChild(msg);
              if (t.adminReply) {
                var rep = document.createElement('p');
                rep.style.margin = '8px 0 0 0';
                rep.style.padding = '8px 10px';
                rep.style.background = '#EFF5F1';
                rep.style.borderRadius = '3px';
                rep.style.fontSize = '0.79rem';
                rep.style.color = '#182B1F';
                rep.textContent = 'Atelier Concierge Reply: ' + t.adminReply;
                card.appendChild(rep);
              }
              listBox.appendChild(card);
            });
          }).catch(function () {});
      }

      function switchTab(tabName) {
        var btns = document.querySelectorAll('.acc-nav-btn');
        var panes = document.querySelectorAll('.acc-pane');
        for (var i = 0; i < btns.length; i++) {
          btns[i].classList.toggle('active', btns[i].getAttribute('data-acc-tab') === tabName);
        }
        for (var j = 0; j < panes.length; j++) {
          panes[j].classList.toggle('active', panes[j].id === 'acc-pane-' + tabName);
        }
        if (tabName === 'history') {
          renderPurchaseHistory();
        } else if (tabName === 'addresses') {
          renderAddressesBook();
        } else if (tabName === 'sessions') {
          renderActiveSessions();
        } else if (tabName === 'support') {
          renderSupportTickets();
        }
      }

      function refreshUserUI() {
        var user = window.urbainAccount && window.urbainAccount.getCurrentUser();
        if (!user) {
          dashMount.style.display = 'none';
          authMount.style.display = 'grid';
          window.urbainAccount.mountSplitAuthWidget(authMount, {
            onClose: function () {
              var ret = '';
              try { ret = sessionStorage.getItem('urbain_return_url') || ''; } catch (e) {}
              var safeTarget = 'urbain.html';
              if (ret && ret.indexOf('\\') === -1 && ret.indexOf('//') !== 0) {
                try {
                  var parsedRet = new URL(ret, window.location.origin);
                  if (parsedRet.origin === window.location.origin && parsedRet.pathname.indexOf('account.html') === -1) {
                    safeTarget = parsedRet.pathname + parsedRet.search + parsedRet.hash;
                  }
                } catch (e) {}
              }
              window.location.href = safeTarget;
            },
            onSuccess: function () {
              refreshUserUI();
            }
          });
          return;
        }

        authMount.style.display = 'none';
        dashMount.style.display = 'grid';

        var dispName = window.urbainAccount.getDisplayName(user);
        var dispPhone = window.urbainAccount.formatDisplayPhone(user.phone10);

        // Top-Left Sidebar Summary Card (Updates immediately on profile save!)
        var sbName = document.getElementById('acc-sidebar-name');
        var sbPhone = document.getElementById('acc-sidebar-phone');
        var sbEmail = document.getElementById('acc-sidebar-email');
        if (sbName) sbName.textContent = dispName;
        if (sbPhone) {
          sbPhone.textContent = dispPhone || user.email;
        }
        if (sbEmail) {
          sbEmail.textContent = dispPhone ? user.email : '';
        }

        // Greeting on Membership Benefits
        var helloEl = document.getElementById('acc-hello-name');
        if (helloEl) helloEl.textContent = dispName;

        // Calculate Last 1 Year Spend for Silver (8,000) / Gold (20,000) progress
        var allOrders = window.urbainAccount.getCombinedOrders(user);
        var oneYrCutoff = Date.now() - (365.25 * 24 * 60 * 60 * 1000);
        var yrSpend = 0;
        for (var i = 0; i < allOrders.length; i++) {
          if (Number(allOrders[i].timestamp || 0) >= oneYrCutoff) {
            yrSpend += Number(allOrders[i].totalNum || 0);
          }
        }
        var tierStatus = document.getElementById('acc-tier-status-label');
        var tierSpend = document.getElementById('acc-tier-spend-label');
        var tierFill = document.getElementById('acc-tier-progress-fill');
        if (tierStatus) {
          tierStatus.textContent = '';
          var stStrong = document.createElement('strong');
          stStrong.textContent = 'Current Tier: ';
          tierStatus.appendChild(stStrong);
          if (yrSpend >= 20000) {
            tierStatus.appendChild(document.createTextNode('GOLD MEMBER (10% Off Active)'));
          } else if (yrSpend >= 8000) {
            tierStatus.appendChild(document.createTextNode('SILVER MEMBER (5% Off Active)'));
          } else {
            tierStatus.appendChild(document.createTextNode('Classic Member (Tk ' + (8000 - yrSpend).toLocaleString('en-US') + ' away from Silver)'));
          }
        }
        if (tierSpend) {
          tierSpend.textContent = 'Last 1 Year Spend: ' + window.urbainAccount.formatBDT(yrSpend);
        }
        if (tierFill) {
          tierFill.style.width = Math.min(100, Math.round((yrSpend / 20000) * 100)) + '%';
        }

        // Pre-populate Account Settings Form & Verified Identifiers
        document.getElementById('acc-in-name').value = user.fullName || '';
        document.getElementById('acc-in-phone').value = user.phone10 || '';
        var emInput = document.getElementById('acc-in-email');
        var phInput = document.getElementById('acc-in-phone');
        emInput.value = user.email || '';

        var emailVerified = !!user.emailVerified && !!user.email;
        var phoneVerified = !!user.phoneVerified && !!user.phone10;
        var isPhoneKeyed = !!(user.accountKey && user.accountKey.indexOf('phone:') === 0);

        emInput.readOnly = emailVerified;
        emInput.style.background = emailVerified ? '#F4F4F0' : '#FFFFFF';
        emInput.style.color = emailVerified ? '#555' : '#161718';
        emInput.required = !isPhoneKeyed;

        phInput.readOnly = isPhoneKeyed && phoneVerified;
        phInput.style.background = (isPhoneKeyed && phoneVerified) ? '#F4F4F0' : '#FFFFFF';

        var emReq = document.getElementById('acc-email-req');
        var emPill = document.getElementById('acc-email-verified-pill');
        var emVBtn = document.getElementById('acc-verify-email-btn');
        if (emReq) emReq.style.display = isPhoneKeyed ? 'none' : 'inline';
        if (emPill) emPill.style.display = emailVerified ? 'inline-block' : 'none';
        if (emVBtn) emVBtn.style.display = emailVerified ? 'none' : 'inline-block';

        var phPill = document.getElementById('acc-phone-verified-pill');
        var phVBtn = document.getElementById('acc-verify-phone-btn');
        if (phPill) phPill.style.display = phoneVerified ? 'inline-block' : 'none';
        if (phVBtn) phVBtn.style.display = (isPhoneKeyed && phoneVerified) ? 'none' : 'inline-block';

        document.getElementById('acc-in-address').value = user.address || '';
        populateDistrictDropdown(user.district || '', user.area || '');

        renderPurchaseHistory();
      }

      function openOrderModal(order) {
        var modal = document.getElementById('acc-order-modal');
        var title = document.getElementById('acc-modal-title');
        var body = document.getElementById('acc-modal-body');
        if (!modal || !body) return;
        title.textContent = 'Order ' + order.orderNo;
        body.textContent = '';

        // 4-Stage Live Dispatch Timeline
        var stage = Number(order.dispatchStage) || 2;
        var tl = document.createElement('div');
        tl.className = 'acc-timeline';
        ['1. Confirmed', '2. Quality Check', '3. Dispatched', '4. Delivered'].forEach(function (lbl, idx) {
          var stepNo = idx + 1;
          var sEl = document.createElement('div');
          sEl.className = 'acc-tl-step' + (stepNo < stage ? ' done' : (stepNo === stage ? ' current' : ''));
          sEl.textContent = lbl;
          tl.appendChild(sEl);
        });
        body.appendChild(tl);

        var metaLines = [
          ['Date', order.dateText],
          ['Channel', order.channel === 'store' ? 'Banani Flagship Store' : 'Online Storefront'],
          ['Status', order.status || 'Confirmed'],
          ['Payment Status', (order.paymentMethod || 'Cash on Delivery') + ' (' + (order.paymentStatus || 'COD_PENDING') + ')'],
          ['Courier Ref', order.courierNote || 'Preparing at Banani Atelier'],
          ['Customer', order.customerName + (order.phone10 ? ' (+880' + order.phone10 + ')' : '')],
          ['Delivery / Pickup', order.deliveryAddress || 'Banani Flagship Studio']
        ];

        metaLines.forEach(function (pair) {
          var p = document.createElement('p');
          p.style.margin = '6px 0';
          p.style.fontSize = '0.83rem';
          var b = document.createElement('strong');
          b.textContent = pair[0] + ': ';
          p.appendChild(b);
          p.appendChild(document.createTextNode(pair[1]));
          body.appendChild(p);
        });

        if (order.items && order.items.length) {
          var hr = document.createElement('hr');
          hr.style.border = 'none';
          hr.style.borderTop = '1px solid #ECECE8';
          hr.style.margin = '14px 0';
          body.appendChild(hr);

          order.items.forEach(function (it) {
            var row = document.createElement('div');
            row.style.display = 'flex';
            row.style.justifyContent = 'space-between';
            row.style.gap = '12px';
            row.style.padding = '6px 0';
            row.style.fontSize = '0.83rem';
            var left = document.createElement('span');
            left.textContent = it.title + (it.color ? ' (' + it.color + ')' : '') + ' × ' + (it.qty || 1);
            var right = document.createElement('strong');
            right.textContent = window.urbainAccount.formatBDT((Number(it.priceNum) || 0) * (Number(it.qty) || 1));
            row.appendChild(left);
            row.appendChild(right);
            body.appendChild(row);
          });
        }

        if (Number(order.discountNum) > 0) {
          var discLine = document.createElement('div');
          discLine.style.display = 'flex';
          discLine.style.justifyContent = 'space-between';
          discLine.style.fontSize = '0.82rem';
          discLine.style.color = '#1B6B41';
          discLine.style.marginTop = '6px';
          var dl = document.createElement('span');
          dl.textContent = 'Promo (' + (order.couponCode || 'APPLIED') + ')';
          var dr = document.createElement('strong');
          dr.textContent = '- ' + window.urbainAccount.formatBDT(order.discountNum);
          discLine.appendChild(dl);
          discLine.appendChild(dr);
          body.appendChild(discLine);
        }

        if (order.tranId || order.cardType) {
          var gwLine = document.createElement('div');
          gwLine.style.fontSize = '0.78rem';
          gwLine.style.color = '#182B1F';
          gwLine.style.marginTop = '8px';
          gwLine.textContent = 'SSLCommerz Payment: ' + (order.cardType || 'Verified Online') + (order.tranId ? (' · Tran ID: ' + order.tranId) : '');
          body.appendChild(gwLine);
        }

        var totRow = document.createElement('div');
        totRow.style.marginTop = '14px';
        totRow.style.paddingTop = '12px';
        totRow.style.borderTop = '1px solid #DCDCD8';
        totRow.style.display = 'flex';
        totRow.style.justifyContent = 'space-between';
        totRow.style.fontSize = '0.92rem';
        var tlEl = document.createElement('strong');
        tlEl.textContent = 'Total Amount';
        var tr = document.createElement('strong');
        tr.textContent = order.totalFormatted || window.urbainAccount.formatBDT(order.totalNum);
        totRow.appendChild(tlEl);
        totRow.appendChild(tr);
        body.appendChild(totRow);

        var actBar = document.createElement('div');
        actBar.className = 'acc-mini-actions';
        actBar.style.marginTop = '16px';
        var invLink = document.createElement('a');
        invLink.className = 'acc-mini-btn primary';
        invLink.href = '/api/account/orders/invoice?order_no=' + encodeURIComponent(order.orderNo) + '&format=html';
        invLink.target = '_blank';
        invLink.rel = 'noopener noreferrer';
        invLink.textContent = 'Print / Download Invoice';
        var supBtn = document.createElement('button');
        supBtn.type = 'button';
        supBtn.className = 'acc-mini-btn';
        supBtn.textContent = 'Request Return / Support';
        supBtn.onclick = function () {
          modal.classList.remove('open');
          switchTab('support');
          var tSel = document.getElementById('acc-tkt-order');
          if (tSel) tSel.value = order.orderNo;
        };
        actBar.appendChild(invLink);
        actBar.appendChild(supBtn);
        body.appendChild(actBar);

        modal.classList.add('open');
      }

      function renderPurchaseHistory() {
        var tbody = document.getElementById('acc-orders-tbody');
        if (!tbody) return;
        tbody.textContent = '';

        var user = window.urbainAccount && window.urbainAccount.getCurrentUser();
        if (!user) return;

        var allOrders = window.urbainAccount.getCombinedOrders(user);
        var cutoff = Date.now() - (activeYears * 365.25 * 24 * 60 * 60 * 1000);

        var filtered = allOrders.filter(function (o) {
          if (Number(o.timestamp || 0) < cutoff) return false;
          if (activeChannel === 'online' && o.channel !== 'online') return false;
          if (activeChannel === 'store' && o.channel !== 'store') return false;
          return true;
        });

        if (!filtered.length) {
          var trEmpty = document.createElement('tr');
          var tdEmpty = document.createElement('td');
          tdEmpty.colSpan = 5;
          tdEmpty.className = 'acc-empty-orders';
          tdEmpty.textContent = 'No purchase records found for the selected filter (' +
            (activeChannel === 'all' ? 'All Purchases' : activeChannel === 'online' ? 'Online Purchase' : 'Store Purchase') +
            ' · Last ' + activeYears + (activeYears === 1 ? ' year' : ' years') + ').';
          trEmpty.appendChild(tdEmpty);
          tbody.appendChild(trEmpty);
          return;
        }

        filtered.forEach(function (ord) {
          var tr = document.createElement('tr');

          var tdDate = document.createElement('td');
          tdDate.textContent = ord.dateText || '';
          var chSub = document.createElement('span');
          chSub.className = 'acc-channel-sub';
          chSub.textContent = ord.channel === 'store' ? 'Store Purchase' : 'Online Purchase';
          tdDate.appendChild(chSub);

          var tdNo = document.createElement('td');
          var strongNo = document.createElement('strong');
          strongNo.textContent = ord.orderNo;
          tdNo.appendChild(strongNo);

          var tdStatus = document.createElement('td');
          var pill = document.createElement('span');
          pill.className = 'acc-status-pill';
          pill.textContent = ord.status || 'Confirmed';
          tdStatus.appendChild(pill);

          var tdTotal = document.createElement('td');
          tdTotal.textContent = ord.totalFormatted || window.urbainAccount.formatBDT(ord.totalNum);

          var tdAct = document.createElement('td');
          var actBtn = document.createElement('button');
          actBtn.type = 'button';
          actBtn.className = 'acc-view-order-btn';
          actBtn.textContent = 'View Details';
          actBtn.onclick = function () { openOrderModal(ord); };
          tdAct.appendChild(actBtn);

          tr.appendChild(tdDate);
          tr.appendChild(tdNo);
          tr.appendChild(tdStatus);
          tr.appendChild(tdTotal);
          tr.appendChild(tdAct);
          tbody.appendChild(tr);
        });
      }

      // Sidebar tab bindings
      document.querySelectorAll('.acc-nav-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          switchTab(btn.getAttribute('data-acc-tab'));
        });
      });

      // Top-left pencil edit shortcut -> Account Settings
      var quickEdit = document.getElementById('acc-quick-edit-btn');
      if (quickEdit) {
        quickEdit.addEventListener('click', function () {
          switchTab('settings');
          document.getElementById('acc-in-name').focus();
        });
      }

      // Channel filter buttons (All | Online Purchase | Store Purchase)
      document.querySelectorAll('.acc-ch-btn').forEach(function (b) {
        b.addEventListener('click', function () {
          document.querySelectorAll('.acc-ch-btn').forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          activeChannel = b.getAttribute('data-channel') || 'all';
          renderPurchaseHistory();
        });
      });

      // Year filter select (Last 1, 2, 3 years)
      var yrSel = document.getElementById('acc-history-years');
      if (yrSel) {
        yrSel.addEventListener('change', function () {
          activeYears = parseInt(yrSel.value, 10) || 1;
          renderPurchaseHistory();
        });
      }

      // Profile Form Submit -> Immediate update of Name, Phone, Email, District, Area, Address
      var profileForm = document.getElementById('acc-profile-form');
      var feedbackEl = document.getElementById('acc-profile-feedback');
      if (profileForm) {
        profileForm.addEventListener('submit', function (e) {
          e.preventDefault();
          var nm = document.getElementById('acc-in-name').value.trim();
          var phRaw = document.getElementById('acc-in-phone').value.trim();
          var ph10 = window.urbainAccount.normalizeBDPhoneDigits(phRaw);
          var em = document.getElementById('acc-in-email').value.trim();
          var dist = document.getElementById('acc-in-district').value;
          var areaColVisible = document.getElementById('acc-area-col').style.display !== 'none';
          var area = document.getElementById('acc-in-area').value;
          var addr = document.getElementById('acc-in-address').value.trim();
          var curUser = window.urbainAccount.getCurrentUser() || {};
          var isPhonePrimary = !!(curUser.accountKey && curUser.accountKey.indexOf('phone:') === 0);

          feedbackEl.className = 'acc-feedback-msg err';
          if (nm.length < 2) {
            feedbackEl.textContent = 'Please enter your full name.';
            document.getElementById('acc-in-name').focus();
            return;
          }
          if (!ph10) {
            feedbackEl.textContent = 'Please enter a valid 10-digit mobile number after +880 (e.g. 1712345678).';
            document.getElementById('acc-in-phone').focus();
            return;
          }
          if ((!isPhonePrimary || em) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) {
            feedbackEl.textContent = 'Please enter a valid email address.';
            document.getElementById('acc-in-email').focus();
            return;
          }
          if (!dist) {
            feedbackEl.textContent = 'Please select your District.';
            document.getElementById('acc-in-district').focus();
            return;
          }
          if (areaColVisible && !area) {
            feedbackEl.textContent = 'Please select your Area.';
            document.getElementById('acc-in-area').focus();
            return;
          }
          if (addr.length < 3) {
            feedbackEl.textContent = 'Please enter your street/house address.';
            document.getElementById('acc-in-address').focus();
            return;
          }

          window.urbainAccount.updateProfile({
            fullName: nm,
            phone10: ph10,
            email: em,
            district: dist,
            area: area,
            address: addr
          });

          refreshUserUI();
          feedbackEl.className = 'acc-feedback-msg';
          feedbackEl.textContent = 'Profile updated successfully!';
          setTimeout(function () {
            if (feedbackEl.textContent === 'Profile updated successfully!') {
              feedbackEl.textContent = '';
            }
          }, 3500);
        });
      }

      // Logout button -> resets to default guest mode
      var logoutBtn = document.getElementById('acc-logout-btn');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', function () {
          window.urbainAccount.logout();
          window.location.href = 'urbain.html';
        });
      }

      // Delete Account button (safe 2-click inline confirmation, zero raw browser alerts)
      var delBtn = document.getElementById('acc-delete-btn');
      if (delBtn) {
        delBtn.addEventListener('click', function () {
          if (!deleteConfirmArmed) {
            deleteConfirmArmed = true;
            delBtn.textContent = 'Click Again to Confirm Delete';
            setTimeout(function () {
              deleteConfirmArmed = false;
              delBtn.textContent = 'Delete Account';
            }, 4000);
            return;
          }
          window.urbainAccount.deleteAccount();
          window.location.href = 'urbain.html';
        });
      }

      // Close Order Modal
      var modClose = document.getElementById('acc-modal-close');
      var modWrap = document.getElementById('acc-order-modal');
      if (modClose && modWrap) {
        modClose.onclick = function () { modWrap.classList.remove('open'); };
        modWrap.addEventListener('click', function (e) {
          if (e.target === modWrap) modWrap.classList.remove('open');
        });
      }

      // Saved Address Form
      var addrForm = document.getElementById('acc-address-form');
      var addrFb = document.getElementById('acc-addr-feedback');
      if (addrForm) {
        addrForm.addEventListener('submit', function (e) {
          e.preventDefault();
          addrFb.className = 'acc-feedback-msg';
          addrFb.textContent = 'Saving...';
          window.urbainAccount.apiFetch('/api/account/addresses', {
            method: 'POST',
            body: JSON.stringify({
              label: document.getElementById('addr-label').value,
              recipientName: document.getElementById('addr-name').value.trim(),
              phone: document.getElementById('addr-phone').value.trim(),
              district: document.getElementById('addr-district').value,
              area: document.getElementById('addr-area').value.trim(),
              postalCode: document.getElementById('addr-postal').value.trim(),
              streetAddress: document.getElementById('addr-street').value.trim(),
              isDefault: !!document.getElementById('addr-default').checked
            })
          }).then(function (r) {
            return r.json().then(function (d) { return { ok: r.ok, data: d }; });
          }).then(function (res) {
            if (!res.ok || !res.data || !res.data.ok) {
              addrFb.className = 'acc-feedback-msg err';
              addrFb.textContent = (res.data && res.data.error) || 'Could not save address.';
              return;
            }
            addrForm.reset();
            addrFb.textContent = 'Address saved!';
            renderAddressesBook();
          }).catch(function () {
            addrFb.className = 'acc-feedback-msg err';
            addrFb.textContent = 'Failed to save address.';
          });
        });
      }

      // Revoke All Other Devices Button
      var revBtn = document.getElementById('acc-revoke-others-btn');
      var sessFb = document.getElementById('acc-sessions-feedback');
      if (revBtn) {
        revBtn.addEventListener('click', function () {
          window.urbainAccount.apiFetch('/api/account/sessions/revoke-others', {
            method: 'POST',
            body: '{}'
          }).then(function (r) { return r.json(); }).then(function (res) {
            if (res && res.ok) {
              sessFb.className = 'acc-feedback-msg';
              sessFb.textContent = 'Signed out ' + (res.revokedCount || 0) + ' other active device(s).';
              renderActiveSessions();
            }
          });
        });
      }

      // Support & Returns Ticket Form
      var tktForm = document.getElementById('acc-ticket-form');
      var tktFb = document.getElementById('acc-ticket-feedback');
      if (tktForm) {
        tktForm.addEventListener('submit', function (e) {
          e.preventDefault();
          tktFb.className = 'acc-feedback-msg';
          tktFb.textContent = 'Submitting...';
          var hpEl = document.getElementById('acc-tkt-hp');
          var tktPayload = {
            orderNo: document.getElementById('acc-tkt-order').value,
            category: document.getElementById('acc-tkt-category').value,
            subject: document.getElementById('acc-tkt-subject').value.trim(),
            message: document.getElementById('acc-tkt-message').value.trim(),
            website_hp: hpEl ? hpEl.value : ''
          };
          window.urbainAccount.getSecurityTokensAsync().then(function (sec) {
            if (sec && sec.cfTurnstileToken) tktPayload.cfTurnstileToken = sec.cfTurnstileToken;
            if (sec && sec.formToken) tktPayload.formToken = sec.formToken;
            return window.urbainAccount.apiFetch('/api/account/tickets', {
              method: 'POST',
              body: JSON.stringify(tktPayload)
            });
          }).then(function (r) {
            return r.json().then(function (d) { return { ok: r.ok, data: d }; });
          }).then(function (res) {
            if (!res.ok || !res.data || !res.data.ok) {
              tktFb.className = 'acc-feedback-msg err';
              tktFb.textContent = (res.data && res.data.error) || 'Could not submit request.';
              return;
            }
            tktForm.reset();
            tktFb.textContent = 'Support ticket ' + res.data.ticket.ticketNo + ' created!';
            renderSupportTickets();
          }).catch(function () {
            tktFb.className = 'acc-feedback-msg err';
            tktFb.textContent = 'Could not submit support ticket.';
          });
        });
      }

      // Step-Up Phone / Email Linking Verification
      var stepUpBox = document.getElementById('acc-stepup-box');
      var stepUpPrompt = document.getElementById('acc-stepup-prompt');
      var stepUpCodeIn = document.getElementById('acc-stepup-code');
      var stepUpConfirmBtn = document.getElementById('acc-stepup-confirm-btn');
      var stepUpFb = document.getElementById('acc-stepup-feedback');
      var activeStepUpPurpose = '';

      function triggerStepUpOtp(channel, rawVal, purpose) {
        if (!stepUpBox) return;
        stepUpFb.className = 'acc-feedback-msg';
        stepUpFb.textContent = 'Sending code...';
        window.urbainAccount.requestAuthOTP(channel, rawVal, purpose, function (res) {
          if (!res.ok) {
            stepUpBox.style.display = 'block';
            stepUpPrompt.textContent = channel === 'phone' ? 'Verify Phone Number' : 'Verify Email Address';
            stepUpFb.className = 'acc-feedback-msg err';
            stepUpFb.textContent = res.error || 'Could not send OTP.';
            return;
          }
          activeStepUpPurpose = purpose;
          stepUpBox.style.display = 'block';
          stepUpPrompt.textContent = 'Enter ' + (res.digits || 6) + '-digit code sent to ' + (res.displayTarget || rawVal) + ':';
          stepUpCodeIn.value = '';
          stepUpCodeIn.maxLength = Number(res.digits || 6);
          stepUpFb.className = 'acc-feedback-msg';
          stepUpFb.textContent = 'Code sent!';
          setTimeout(function () { stepUpCodeIn.focus(); }, 40);
        });
      }

      var vPhoneBtn = document.getElementById('acc-verify-phone-btn');
      if (vPhoneBtn) {
        vPhoneBtn.addEventListener('click', function () {
          var p = document.getElementById('acc-in-phone').value.trim();
          triggerStepUpOtp('phone', p, 'link_phone');
        });
      }
      var vEmailBtn = document.getElementById('acc-verify-email-btn');
      if (vEmailBtn) {
        vEmailBtn.addEventListener('click', function () {
          var eVal = document.getElementById('acc-in-email').value.trim();
          triggerStepUpOtp('email', eVal, 'link_email');
        });
      }
      if (stepUpConfirmBtn) {
        stepUpConfirmBtn.addEventListener('click', function () {
          var codeVal = stepUpCodeIn.value.trim();
          stepUpFb.className = 'acc-feedback-msg';
          stepUpFb.textContent = 'Verifying...';
          window.urbainAccount.verifyAuthOTP(codeVal, activeStepUpPurpose, function (res) {
            if (!res.ok) {
              stepUpFb.className = 'acc-feedback-msg err';
              stepUpFb.textContent = res.error || 'Invalid code.';
              return;
            }
            stepUpBox.style.display = 'none';
            feedbackEl.className = 'acc-feedback-msg';
            feedbackEl.textContent = 'Contact verified and linked to your account!';
            refreshUserUI();
          });
        });
      }
      window.addEventListener('urbain:autofill-otp', function (ev) {
        if (stepUpBox && stepUpBox.style.display !== 'none' && ev.detail && ev.detail.code) {
          stepUpCodeIn.value = String(ev.detail.code);
        }
      });

      window.addEventListener('urbain:order-recorded', renderPurchaseHistory);
      window.addEventListener('urbain:account-updated', refreshUserUI);
      window.addEventListener('urbain:account-logged-out', refreshUserUI);
      refreshUserUI();
      try {
        var tParam = new URLSearchParams(window.location.search).get('tab');
        if (tParam && document.getElementById('acc-pane-' + tParam)) switchTab(tParam);
      } catch (e) {}
    })();
  
