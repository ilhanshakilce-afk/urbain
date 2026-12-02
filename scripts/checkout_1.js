    (function initLuxuryCheckout() {
      var shippingFee = 100;
      var shippingZoneName = 'Inside Dhaka';
      var verifiedEmail = '';
      var otpInterval = null;
      var appliedCouponCode = '';
      var appliedDiscountNum = 0;
      var savedAddressesCache = [];

      function formatTk(num) {
        var n = Math.max(0, Math.round(Number(num) || 0));
        return '৳' + n.toLocaleString('en-US') + '.00';
      }

      function applyWebpSrcset(imgEl, srcUrl) {
        if (!imgEl || !srcUrl) return;
        imgEl.src = srcUrl;
        if (/\.(jpe?g|png)$/i.test(srcUrl) && srcUrl.indexOf('extracted_assets/') === 0) {
          var baseW = srcUrl.replace(/\.(jpe?g|png)$/i, '');
          imgEl.srcset = baseW + '-640w.webp 640w, ' + baseW + '.webp 1200w';
          imgEl.sizes = '(max-width: 999px) 100px, 128px';
        }
      }

      // 1. Populate all 64 Bangladesh Districts in City / District dropdown
      var citySel = document.getElementById('co-city');
      var dMap = (window.urbainAccount && window.urbainAccount.districtsMap) || { Dhaka: [] };
      citySel.textContent = '';
      Object.keys(dMap).sort().forEach(function (dName) {
        var opt = document.createElement('option');
        opt.value = dName;
        opt.textContent = dName;
        if (dName === 'Dhaka') opt.selected = true;
        citySel.appendChild(opt);
      });

      // 2. Render Right-Side Large Color-Matched Product Showcase
      function getBagItems() {
        if (window.urbainCart && typeof window.urbainCart.getItems === 'function') {
          return window.urbainCart.getItems();
        }
        return [];
      }

      function sanitizeCheckoutImg(url) {
        var fallback = 'extracted_assets/urbain_store/images/backpack/img_01.jpg';
        if (!url || typeof url !== 'string') return fallback;
        var s = url.trim();
        if (/^(?:javascript|vbscript|data):/i.test(s)) return fallback;
        return (/^https:\/\//i.test(s) || /^[a-z0-9._\/-]+$/i.test(s)) ? s : fallback;
      }

      function getCanonicalUnit(it) {
        var reg = window.URBAIN_PRODUCTS_REGISTRY || {};
        var h = it && it.handle ? String(it.handle).toLowerCase().trim() : '';
        if (h && reg[h]) {
          var p = Number(reg[h].price_num || String(reg[h].price || '').replace(/[^0-9.]/g, ''));
          if (p > 0) return Math.round(p);
        }
        return Math.max(0, Math.round(Number(it && it.priceNum) || 0));
      }

      function renderOrderSummary() {
        var items = getBagItems();
        var stack = document.getElementById('co-items-stack');
        var countLbl = document.getElementById('co-item-count-lbl');
        var subEl = document.getElementById('co-subtotal-val');
        var shipLbl = document.getElementById('co-shipping-lbl');
        var shipVal = document.getElementById('co-shipping-val');
        var grandEl = document.getElementById('co-grand-total-val');

        stack.textContent = '';
        stack.classList.toggle('multi-items', items.length >= 2);

        var totalQty = 0;
        var subtotal = 0;

        if (!items.length) {
          countLbl.textContent = '0 items';
          var emp = document.createElement('div');
          emp.style.padding = '28px 20px';
          emp.style.background = '#FFFFFF';
          emp.style.borderRadius = '8px';
          emp.style.textAlign = 'center';
          emp.style.fontSize = '0.96rem';
          emp.textContent = 'Your shopping bag is currently empty. ';
          var shopA = document.createElement('a');
          shopA.href = 'bestsellers.html';
          shopA.style.fontWeight = '700';
          shopA.style.textDecoration = 'underline';
          shopA.textContent = 'Explore URBAIN Collection';
          emp.appendChild(shopA);
          stack.appendChild(emp);
          subEl.textContent = formatTk(0);
          shipVal.textContent = formatTk(0);
          grandEl.textContent = formatTk(0);
          return;
        }

        items.forEach(function (it, idx) {
          var qty = Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1));
          var unit = getCanonicalUnit(it);
          totalQty += qty;
          subtotal += unit * qty;

          var exactImg = sanitizeCheckoutImg(window.urbainAccount.resolveExactColorImage(it.handle, it.color, it.image));

          var card = document.createElement('div');
          card.className = 'co-item-showcase';

          var frame = document.createElement('div');
          frame.className = 'co-item-photo-frame';
          var img = document.createElement('img');
          img.className = 'co-item-photo';
          applyWebpSrcset(img, exactImg);
          img.alt = it.title + ' — ' + (it.color || 'Signature');
          var badge = document.createElement('span');
          badge.className = 'co-qty-pill';
          badge.textContent = String(qty);
          frame.appendChild(img);
          frame.appendChild(badge);

          var cap = document.createElement('div');
          cap.className = 'co-item-caption';
          var left = document.createElement('div');
          left.style.minWidth = '0';
          var nm = document.createElement('h3');
          nm.className = 'co-item-name';
          nm.textContent = it.title;
          var fin = document.createElement('p');
          fin.className = 'co-item-finish';
          fin.textContent = it.color || 'Signature Finish';
          left.appendChild(nm);
          left.appendChild(fin);

          var pr = document.createElement('div');
          pr.className = 'co-item-price';
          pr.textContent = formatTk(unit * qty);

          cap.appendChild(left);
          cap.appendChild(pr);

          card.appendChild(frame);
          card.appendChild(cap);
          stack.appendChild(card);
        });

        countLbl.textContent = totalQty + (totalQty === 1 ? ' item' : ' items');
        subEl.textContent = formatTk(subtotal);
        var discRow = document.getElementById('co-discount-row');
        var discVal = document.getElementById('co-discount-val');
        var discLbl = document.getElementById('co-discount-lbl');
        var activeDisc = appliedCouponCode ? Math.min(subtotal, Math.max(0, appliedDiscountNum)) : 0;
        if (discRow && discVal && discLbl) {
          if (activeDisc > 0) {
            discRow.style.display = 'flex';
            discLbl.textContent = 'Discount (' + appliedCouponCode + ')';
            discVal.textContent = '- ' + formatTk(activeDisc);
          } else {
            discRow.style.display = 'none';
          }
        }
        shipLbl.textContent = 'Shipping (' + shippingZoneName + ')';
        shipVal.textContent = formatTk(shippingFee);
        var finalTotalStr = formatTk(Math.max(0, subtotal - activeDisc) + shippingFee);
        grandEl.textContent = finalTotalStr;
        var mobTopPrice = document.getElementById('co-mob-top-price');
        var mobBotTotal = document.getElementById('co-mob-bottom-total');
        var mobBotItems = document.getElementById('co-mob-total-items');
        var mobMiniThumb = document.getElementById('co-mob-mini-thumb');
        if (mobTopPrice) mobTopPrice.textContent = finalTotalStr;
        if (mobBotTotal) mobBotTotal.textContent = finalTotalStr;
        if (mobBotItems) mobBotItems.textContent = totalQty + (totalQty === 1 ? ' item' : ' items');
        if (mobMiniThumb && items[0]) {
          var firstImg = sanitizeCheckoutImg(window.urbainAccount.resolveExactColorImage(items[0].handle, items[0].color, items[0].image));
          applyWebpSrcset(mobMiniThumb, firstImg);
          mobMiniThumb.alt = items[0].title || 'Selected URBAIN Product';
        }
      }

      // 3. Auto-fill Delivery Fields from User Record (without overwriting fields user already typed)
      function autofillDeliveryFromUser(user, overwriteExisting) {
        if (!user) return;
        var fIn = document.getElementById('co-fname');
        var lIn = document.getElementById('co-lname');
        var adIn = document.getElementById('co-address');
        var apIn = document.getElementById('co-apt');
        var phIn = document.getElementById('co-phone');

        if (user.fullName && (overwriteExisting || !fIn.value.trim())) {
          var parts = user.fullName.trim().split(/\s+/);
          fIn.value = parts[0] || '';
          if (parts.length > 1 && (overwriteExisting || !lIn.value.trim())) {
            lIn.value = parts.slice(1).join(' ');
          }
        }
        if (user.address && (overwriteExisting || !adIn.value.trim())) {
          adIn.value = user.address;
        }
        if (user.area && (overwriteExisting || !apIn.value.trim())) {
          apIn.value = user.area;
        }
        if (user.district && dMap[user.district]) {
          citySel.value = user.district;
          syncShippingToDistrict(user.district);
        }
        if (user.phone10 && (overwriteExisting || !phIn.value.trim())) {
          phIn.value = '0' + user.phone10;
        }
      }

      // 4. Contact Section: Pre-Order Auth Gate (Phone +880 OR Email OTP)
      var contactCard = document.getElementById('co-contact-card');
      var lockNoticeEl = document.getElementById('co-auth-lock-notice');
      var stopInlineWebOtp = function () {};

      function clearInlineTimer() {
        if (otpInterval) { clearInterval(otpInterval); otpInterval = null; }
        if (typeof stopInlineWebOtp === 'function') {
          stopInlineWebOtp();
          stopInlineWebOtp = function () {};
        }
      }

      function renderContactSection(forceEditEmail) {
        clearInlineTimer();
        contactCard.textContent = '';
        contactCard.classList.remove('needs-attention');

        var currentUser = window.urbainAccount.getCurrentUser();
        if (currentUser && (currentUser.accountKey || currentUser.email || currentUser.phone10) && !forceEditEmail) {
          verifiedEmail = currentUser.email || '';
          contactCard.classList.add('verified');
          if (lockNoticeEl) lockNoticeEl.style.display = 'none';

          var row = document.createElement('div');
          row.className = 'co-verified-row';

          var left = document.createElement('div');
          left.className = 'co-verified-left';

          var circle = document.createElement('span');
          circle.className = 'co-initial-circle';
          var initialSource = currentUser.fullName || currentUser.email || currentUser.phone10 || 'U';
          circle.textContent = initialSource.trim().charAt(0).toUpperCase();

          var txtWrap = document.createElement('div');
          var emP = document.createElement('p');
          emP.className = 'co-verified-email';
          var primaryLabel = currentUser.email
            ? (currentUser.phoneVerified && currentUser.phone10 ? (currentUser.email + ' · +880' + currentUser.phone10) : currentUser.email)
            : ('+880 ' + currentUser.phone10);
          emP.textContent = primaryLabel;
          var vTag = document.createElement('span');
          vTag.className = 'co-verified-tag';
          vTag.textContent = currentUser.phoneVerified && !currentUser.emailVerified
            ? '✓ Contact Verified (Mobile SMS)'
            : '✓ Contact Verified';
          txtWrap.appendChild(emP);
          txtWrap.appendChild(vTag);

          left.appendChild(circle);
          left.appendChild(txtWrap);

          var swBtn = document.createElement('button');
          swBtn.type = 'button';
          swBtn.className = 'co-switch-btn';
          swBtn.textContent = 'Switch Account';
          swBtn.onclick = function () {
            verifiedEmail = '';
            window.urbainAccount.logout();
            renderContactSection(currentUser.email || currentUser.phone10 || 'switch');
          };

          row.appendChild(left);
          row.appendChild(swBtn);
          contactCard.appendChild(row);
          return;
        }

        // Guest Inline Pre-Order Authentication (Phone +880 OR Email OTP — Preserves delivery draft!)
        verifiedEmail = '';
        contactCard.classList.remove('verified');
        if (lockNoticeEl) lockNoticeEl.style.display = 'block';

        var activeChannel = 'email';

        var tabs = document.createElement('div');
        tabs.className = 'co-auth-tabs';
        var tabEmail = document.createElement('button');
        tabEmail.type = 'button';
        tabEmail.id = 'co-auth-tab-email';
        tabEmail.className = 'co-auth-tab active';
        tabEmail.textContent = 'Email OTP';
        var tabPhone = document.createElement('button');
        tabPhone.type = 'button';
        tabPhone.id = 'co-auth-tab-phone';
        tabPhone.className = 'co-auth-tab';
        tabPhone.textContent = 'Phone (+880)';
        tabs.appendChild(tabEmail);
        tabs.appendChild(tabPhone);

        var inputRow = document.createElement('div');
        inputRow.className = 'co-inline-email-row';

        var phoneWrap = document.createElement('div');
        phoneWrap.className = 'co-phone-row';
        var phonePref = document.createElement('span');
        phonePref.className = 'co-phone-prefix';
        phonePref.textContent = '+880';
        var phoneInput = document.createElement('input');
        phoneInput.type = 'tel';
        phoneInput.inputMode = 'tel';
        phoneInput.id = 'co-contact-phone-input';
        phoneInput.className = 'co-input';
        phoneInput.placeholder = '017XXXXXXXX';
        phoneInput.autocomplete = 'tel-national';
        phoneWrap.appendChild(phonePref);
        phoneWrap.appendChild(phoneInput);

        var emWrap = document.createElement('div');
        emWrap.className = 'co-input-wrap-rel';
        var emInput = document.createElement('input');
        emInput.type = 'email';
        emInput.id = 'co-contact-email-input';
        emInput.className = 'co-input co-input-with-tip';
        emInput.placeholder = 'Email address (OTP verified before order)';
        emInput.autocomplete = 'email';
        if (typeof forceEditEmail === 'string' && forceEditEmail.indexOf('@') !== -1) {
          emInput.value = forceEditEmail;
        }
        var emTip = document.createElement('span');
        emTip.className = 'co-input-tip-btn';
        emTip.title = 'Enter your email to receive a 6-digit one-time verification code';
        emTip.textContent = '?';
        emWrap.appendChild(emInput);
        emWrap.appendChild(emTip);

        var fieldMount = document.createElement('div');
        fieldMount.style.flex = '1';
        fieldMount.style.minWidth = '0';

        var sendBtn = document.createElement('button');
        sendBtn.type = 'button';
        sendBtn.id = 'co-send-otp-btn';
        sendBtn.className = 'co-verify-btn';

        var coOtpHpInput = document.createElement('input');
        coOtpHpInput.type = 'text';
        coOtpHpInput.id = 'co-otp-website-hp';
        coOtpHpInput.name = 'website_hp';
        coOtpHpInput.tabIndex = -1;
        coOtpHpInput.autocomplete = 'off';
        coOtpHpInput.setAttribute('aria-hidden', 'true');
        coOtpHpInput.style.position = 'absolute';
        coOtpHpInput.style.left = '-9999px';
        coOtpHpInput.style.width = '1px';
        coOtpHpInput.style.height = '1px';
        coOtpHpInput.style.opacity = '0';

        inputRow.appendChild(fieldMount);
        inputRow.appendChild(sendBtn);
        inputRow.appendChild(coOtpHpInput);

        var msgP = document.createElement('p');
        msgP.style.fontSize = '0.86rem';
        msgP.style.margin = '8px 0 0 0';
        msgP.style.color = '#B42318';
        msgP.style.display = 'none';

        var otpMount = document.createElement('div');

        function syncContactChannelUI() {
          fieldMount.textContent = '';
          msgP.style.display = 'none';
          tabPhone.classList.toggle('active', activeChannel === 'phone');
          tabEmail.classList.toggle('active', activeChannel === 'email');
          if (activeChannel === 'phone') {
            fieldMount.appendChild(phoneWrap);
            sendBtn.textContent = 'Send Code';
          } else {
            fieldMount.appendChild(emWrap);
            sendBtn.textContent = 'Send Code';
          }
        }

        tabPhone.onclick = function () {
          activeChannel = 'phone';
          otpMount.textContent = '';
          syncContactChannelUI();
          setTimeout(function () { phoneInput.focus(); }, 30);
        };
        tabEmail.onclick = function () {
          activeChannel = 'email';
          otpMount.textContent = '';
          syncContactChannelUI();
          setTimeout(function () { emInput.focus(); }, 30);
        };

        function showOtpBoxes(otpRes) {
          clearInlineTimer();
          otpMount.textContent = '';
          otpMount.className = 'co-inline-otp-wrap';

          var ch = otpRes.channel || 'email';
          var dCount = Number(otpRes.digits || 6);
          var dispTarget = otpRes.displayTarget || otpRes.email || ('+880' + otpRes.phone10);
          var resendVal = ch === 'phone' ? ('0' + otpRes.phone10) : otpRes.email;
          var expiresAt = otpRes.expiresAt;

          var prompt = document.createElement('p');
          prompt.style.margin = '0 0 6px 0';
          prompt.style.fontSize = '0.86rem';
          prompt.style.fontWeight = '600';
          prompt.textContent = ch === 'phone'
            ? ('Enter ' + dCount + '-digit SMS code sent to ' + dispTarget + ':')
            : ('Enter ' + dCount + '-digit code sent from ' + window.urbainAccount.senderEmail + ' to ' + dispTarget + ':');

          var otpRow = document.createElement('div');
          otpRow.className = 'co-inline-otp-row';

          var boxes = [];
          function checkCode() {
            var code = boxes.map(function (b) { return b.value; }).join('');
            if (code.length === dCount) {
              window.urbainAccount.verifyAuthOTP(code, 'login', function (res) {
                if (!res.ok) {
                  msgP.style.display = 'block';
                  msgP.textContent = res.error || 'Invalid code.';
                  if (!res.expired) {
                    boxes.forEach(function (b) { b.value = ''; });
                    boxes[0].focus();
                  }
                  return;
                }
                msgP.style.display = 'none';
                var loggedU = window.urbainAccount.getCurrentUser();
                autofillDeliveryFromUser(loggedU, false);
                renderContactSection(false);
                loadSavedAddressesForCheckout();
              });
            }
          }

          for (var i = 0; i < dCount; i++) {
            (function (idx) {
              var b = document.createElement('input');
              b.type = 'text';
              b.inputMode = 'numeric';
              b.maxLength = 1;
              b.className = 'co-otp-box';
              if (idx === 0) b.autocomplete = 'one-time-code';
              b.setAttribute('aria-label', 'OTP digit ' + (idx + 1));
              b.addEventListener('input', function () {
                var d = b.value.replace(/\D/g, '').slice(-1);
                b.value = d;
                msgP.style.display = 'none';
                if (d && idx < dCount - 1) boxes[idx + 1].focus();
                checkCode();
              });
              b.addEventListener('keydown', function (ev) {
                if (ev.key === 'Backspace' && !b.value && idx > 0) {
                  boxes[idx - 1].focus();
                  boxes[idx - 1].value = '';
                }
              });
              b.addEventListener('paste', function (ev) {
                ev.preventDefault();
                var pasted = ((ev.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '').slice(0, dCount);
                if (!pasted) return;
                for (var k = 0; k < dCount; k++) boxes[k].value = pasted[k] || '';
                if (pasted.length === dCount) {
                  boxes[dCount - 1].focus();
                  checkCode();
                } else if (boxes[pasted.length]) {
                  boxes[pasted.length].focus();
                }
              });
              boxes.push(b);
              otpRow.appendChild(b);
            })(i);
          }

          var meta = document.createElement('div');
          meta.className = 'co-otp-meta';
          var clock = document.createElement('span');
          var resend = document.createElement('button');
          resend.type = 'button';
          resend.className = 'co-otp-resend-link';
          resend.textContent = 'Resend';
          resend.disabled = true;

          function tick() {
            var rem = Math.max(0, Math.ceil((Number(expiresAt) - Date.now()) / 1000));
            var mm = String(Math.floor(rem / 60)).padStart(2, '0');
            var ss = String(rem % 60).padStart(2, '0');
            clock.textContent = mm + ':' + ss;
            if (rem <= 0) {
              clearInlineTimer();
              resend.disabled = false;
              resend.classList.add('ready');
            }
          }
          tick();
          otpInterval = setInterval(tick, 250);

          resend.onclick = function () {
            if (resend.disabled) return;
            window.urbainAccount.requestAuthOTP(ch, resendVal, { purpose: 'login', website_hp: coOtpHpInput.value || '' }, function (r2) {
              if (r2.ok) {
                msgP.style.display = 'none';
                showOtpBoxes(r2);
              } else {
                msgP.style.display = 'block';
                msgP.textContent = r2.error || 'Please wait before requesting another code.';
              }
            });
          };

          meta.appendChild(clock);
          meta.appendChild(resend);
          otpRow.appendChild(meta);

          otpMount.appendChild(prompt);
          otpMount.appendChild(otpRow);

          var onAutoFill = function (ev) {
            if (!document.body.contains(otpRow)) {
              window.removeEventListener('urbain:autofill-otp', onAutoFill);
              return;
            }
            var dStr = String((ev.detail && ev.detail.code) || '').replace(/\D/g, '').slice(0, dCount);
            if (dStr.length === dCount) {
              for (var k = 0; k < dCount; k++) boxes[k].value = dStr[k];
              checkCode();
            }
          };
          window.addEventListener('urbain:autofill-otp', onAutoFill);
          stopInlineWebOtp = window.urbainAccount.startWebOtpListener(dCount, function (smsCode) {
            for (var k = 0; k < dCount; k++) boxes[k].value = smsCode[k] || '';
            checkCode();
          });
          setTimeout(function () { boxes[0].focus(); }, 50);
        }

        function triggerSendOtp() {
          var raw = (activeChannel === 'phone' ? phoneInput.value : emInput.value).trim();
          if (activeChannel === 'email' && /^[\+\d\s\-]{7,}$/.test(raw) && raw.indexOf('@') === -1 && window.urbainAccount.normalizeBDPhoneDigits(raw)) {
            activeChannel = 'phone';
            phoneInput.value = raw;
            syncContactChannelUI();
          }
          if (activeChannel === 'phone') {
            if (!window.urbainAccount.normalizeBDPhoneDigits(raw)) {
              msgP.style.display = 'block';
              msgP.textContent = 'Please enter a valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX).';
              phoneInput.focus();
              return;
            }
          } else if (!raw || raw.indexOf('@') === -1) {
            msgP.style.display = 'block';
            msgP.textContent = 'Please enter a valid email address to receive your verification code.';
            emInput.focus();
            return;
          }
          msgP.style.display = 'none';
          sendBtn.disabled = true;
          sendBtn.textContent = 'Sending...';
          window.urbainAccount.requestAuthOTP(activeChannel, raw, { purpose: 'login', website_hp: coOtpHpInput.value || '' }, function (res) {
            sendBtn.disabled = false;
            if (!res.ok) {
              sendBtn.textContent = 'Send Code';
              msgP.style.display = 'block';
              msgP.textContent = res.error || 'Could not send code.';
              return;
            }
            sendBtn.textContent = 'Code Sent';
            showOtpBoxes(res);
          });
        }

        sendBtn.onclick = triggerSendOtp;
        [emInput, phoneInput].forEach(function (inpEl) {
          inpEl.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
              e.preventDefault();
              triggerSendOtp();
            }
          });
        });

        contactCard.appendChild(tabs);
        contactCard.appendChild(inputRow);
        contactCard.appendChild(msgP);
        contactCard.appendChild(otpMount);
        syncContactChannelUI();
      }

      // 5. Shipping Method & City Synchronization
      function setShippingMode(mode) {
        shippingFee = mode === 'outside' ? 130 : 100;
        shippingZoneName = mode === 'outside' ? 'Outside Dhaka' : 'Inside Dhaka';
        document.querySelectorAll('#co-shipping-group .co-radio-option').forEach(function (lbl) {
          var match = lbl.getAttribute('data-ship') === mode;
          lbl.classList.toggle('selected', match);
          var r = lbl.querySelector('input[type="radio"]');
          if (r) r.checked = match;
        });
        renderOrderSummary();
      }

      function syncShippingToDistrict(distName) {
        if (distName && distName !== 'Dhaka') setShippingMode('outside');
        else setShippingMode('inside');
      }

      citySel.addEventListener('change', function () {
        syncShippingToDistrict(citySel.value);
      });

      document.querySelectorAll('#co-shipping-group input[name="shipping_zone"]').forEach(function (radio) {
        radio.addEventListener('change', function () {
          setShippingMode(radio.value);
        });
      });

      // 6. Billing Address & Payment Method Toggles
      document.querySelectorAll('#co-billing-group input[name="billing_mode"]').forEach(function (radio) {
        radio.addEventListener('change', function () {
          document.querySelectorAll('#co-billing-group .co-radio-option').forEach(function (lbl) {
            lbl.classList.toggle('selected', lbl.getAttribute('data-bill') === radio.value);
          });
          document.getElementById('co-billing-extra').classList.toggle('open', radio.value === 'different');
        });
      });

      var completeBtn = document.getElementById('co-complete-btn');
      var sslDrawer = document.getElementById('co-ssl-drawer');
      function syncPaymentSelectionUI() {
        var sel = document.querySelector('#co-payment-group input[name="payment_mode"]:checked');
        var payVal = sel ? sel.value : 'cod';
        document.querySelectorAll('#co-payment-group .co-radio-option').forEach(function (lbl) {
          lbl.classList.toggle('selected', lbl.getAttribute('data-pay') === payVal);
        });
        if (sslDrawer) {
          sslDrawer.classList.toggle('open', payVal === 'sslcommerz');
        }
        if (completeBtn && !completeBtn.disabled) {
          completeBtn.textContent = payVal === 'sslcommerz' ? 'Pay now · SSLCommerz' : 'Complete order';
        }
      }
      document.querySelectorAll('#co-payment-group input[name="payment_mode"]').forEach(function (radio) {
        radio.addEventListener('change', syncPaymentSelectionUI);
      });
      syncPaymentSelectionUI();

      function showConfirmedOrderReceipt(savedOrder) {
        try {
          localStorage.setItem('urbain_shopping_bag_v1', '[]');
          if (window.urbainCart && window.urbainCart.syncBadges) window.urbainCart.syncBadges([]);
        } catch (err) {}
        document.getElementById('co-checkout-grid').style.display = 'none';
        var succ = document.getElementById('co-success-wrap');
        succ.style.display = 'block';
        document.getElementById('co-confirmed-order-no').textContent = savedOrder.orderNo;
        var payDesc = (savedOrder.paymentStatus === 'PAID')
          ? ('Online Paid' + (savedOrder.cardType ? ' (' + savedOrder.cardType + ')' : '') + (savedOrder.tranId ? ' · Ref: ' + savedOrder.tranId : ''))
          : (savedOrder.paymentMethod || 'Cash on Delivery');
        document.getElementById('co-confirmed-summary').textContent =
          'Total: BDT ' + formatTk(savedOrder.totalNum) + ' · ' + (savedOrder.shippingZone || shippingZoneName) + ' (' + (savedOrder.etaText || '2 to 3 business days') + ') · ' + payDesc;
        var copyBtn = document.getElementById('co-copy-order-btn');
        copyBtn.onclick = function () {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(savedOrder.orderNo);
          }
          copyBtn.textContent = 'Copied: ' + savedOrder.orderNo + ' ✓';
        };
        document.getElementById('co-track-now-btn').onclick = function () {
          window.urbainAccount.openTrackOrderModal(savedOrder.orderNo);
        };
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }

      // 7. Complete Order Submission
      var orderForm = document.getElementById('co-order-form');
      var errBanner = document.getElementById('co-error-banner');

      function showFormError(msg, focusEl) {
        errBanner.textContent = msg;
        errBanner.classList.add('show');
        if (focusEl) focusEl.focus();
      }

      orderForm.addEventListener('submit', function (e) {
        e.preventDefault();
        errBanner.classList.remove('show');

        var items = getBagItems();
        if (!items.length) {
          showFormError('Your shopping bag is empty. Please add a leather piece before placing an order.');
          return;
        }

        // Enforce Pre-Order Contact Login (Phone OR Email OTP) before completing checkout!
        var activeUser = window.urbainAccount.getCurrentUser();
        if (!activeUser || (!activeUser.accountKey && !activeUser.email && !activeUser.phone10)) {
          contactCard.classList.add('needs-attention');
          document.getElementById('co-contact-section').scrollIntoView({ behavior: 'smooth', block: 'center' });
          var cInp = document.getElementById('co-contact-email-input') || document.getElementById('co-contact-phone-input');
          showFormError('Please sign in with Phone (+880) or Email OTP at Step 1 before completing your order.', cInp);
          return;
        }

        var fname = document.getElementById('co-fname').value.trim();
        var lname = document.getElementById('co-lname').value.trim();
        var fullName = (fname + (lname ? ' ' + lname : '')).trim();
        var street = document.getElementById('co-address').value.trim();
        var apt = document.getElementById('co-apt').value.trim();
        var city = citySel.value;
        var postal = document.getElementById('co-postal').value.trim();
        var phoneRaw = document.getElementById('co-phone').value.trim();
        var phone10 = window.urbainAccount.normalizeBDPhoneDigits(phoneRaw);

        if (fullName.length < 2) {
          showFormError('Please enter your name for delivery.', document.getElementById('co-fname'));
          return;
        }
        if (street.length < 4) {
          showFormError('Please enter your street / house delivery address.', document.getElementById('co-address'));
          return;
        }
        if (!phone10) {
          showFormError('Please enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX).', document.getElementById('co-phone'));
          return;
        }

        var billMode = document.querySelector('input[name="billing_mode"]:checked').value;
        var billText = 'Same as shipping address';
        if (billMode === 'different') {
          var customBill = document.getElementById('co-bill-addr').value.trim();
          if (customBill.length < 5) {
            showFormError('Please enter your billing address.', document.getElementById('co-bill-addr'));
            return;
          }
          billText = customBill;
        }

        var subtotal = items.reduce(function (s, it) {
          return s + (getCanonicalUnit(it) * Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1)));
        }, 0);

        var fullAddressParts = [street];
        if (apt) fullAddressParts.push(apt);
        if (city) fullAddressParts.push(city + (postal ? ' ' + postal : ''));
        var combinedAddr = fullAddressParts.join(', ');

        // Also save/sync profile details on the user's account for future orders
        window.urbainAccount.updateProfile({
          fullName: fullName,
          phone10: (activeUser.accountKey && activeUser.accountKey.indexOf('phone:') === 0 && activeUser.phone10) ? activeUser.phone10 : phone10,
          district: city,
          area: apt || activeUser.area || '',
          address: street
        });

        var submitBtn = orderForm.querySelector('button[type="submit"]');
        var origBtnText = submitBtn ? submitBtn.textContent : 'Complete Order';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Confirming Order...';
        }

        // Submit Order with server-authoritative pricing & session verification
        var hpInputEl = document.getElementById('co-website-hp');
        var payRadio = document.querySelector('#co-payment-group input[name="payment_mode"]:checked');
        var isSslCommerz = payRadio && payRadio.value === 'sslcommerz';
        window.urbainAccount.submitOrder({
          email: activeUser.email,
          customerName: fullName,
          phone: '0' + phone10,
          streetAddress: street,
          area: apt,
          city: city,
          deliveryAddress: combinedAddr,
          billingAddress: billText,
          shippingZone: shippingZoneName,
          shippingFee: shippingFee,
          subtotalNum: subtotal,
          couponCode: appliedCouponCode,
          totalNum: Math.max(0, subtotal - appliedDiscountNum) + shippingFee,
          paymentMethod: isSslCommerz ? 'SSLCommerz Online Payment' : 'Cash on Delivery (COD)',
          sslcommerzInit: !!isSslCommerz,
          status: isSslCommerz ? 'Awaiting SSLCommerz Payment' : 'Order Confirmed',
          dispatchStage: isSslCommerz ? 1 : 2,
          website_hp: hpInputEl ? hpInputEl.value : '',
          items: items
        }, function (orderRes) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origBtnText;
          }
          if (!orderRes || !orderRes.ok || !orderRes.order) {
            if (orderRes && orderRes.status === 401) {
              verifiedEmail = '';
              window.urbainAccount.logout();
              renderContactSection(activeUser.email);
              contactCard.classList.add('needs-attention');
              document.getElementById('co-contact-section').scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            showFormError((orderRes && orderRes.error) || 'Could not confirm your order. Please verify your details.');
            return;
          }

          if (orderRes.gatewayUrl) {
            if (submitBtn) {
              submitBtn.disabled = true;
              submitBtn.textContent = 'Redirecting to SSLCommerz...';
            }
            window.location.href = orderRes.gatewayUrl;
            return;
          }

          showConfirmedOrderReceipt(orderRes.order);
        });
      });

      function loadSavedAddressesForCheckout() {
        var wrap = document.getElementById('co-saved-addr-wrap');
        var sel = document.getElementById('co-saved-addr-sel');
        if (!wrap || !sel || !window.urbainAccount || !window.urbainAccount.apiFetch) return;
        window.urbainAccount.apiFetch('/api/account/addresses')
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (data) {
            if (!data || !data.ok || !Array.isArray(data.addresses) || !data.addresses.length) {
              wrap.style.display = 'none';
              return;
            }
            savedAddressesCache = data.addresses;
            sel.textContent = '';
            var ph = document.createElement('option');
            ph.value = '';
            ph.textContent = 'Choose a saved delivery address...';
            sel.appendChild(ph);
            data.addresses.forEach(function (a, i) {
              var opt = document.createElement('option');
              opt.value = String(i);
              opt.textContent = a.label + ' — ' + a.recipientName + ' (' + a.district + (a.area ? ', ' + a.area : '') + ')' + (a.isDefault ? ' ★ Default' : '');
              sel.appendChild(opt);
            });
            wrap.style.display = 'block';
            var defIdx = data.addresses.findIndex(function (x) { return x.isDefault; });
            if (defIdx >= 0 && !document.getElementById('co-address').value.trim()) {
              sel.value = String(defIdx);
              applySavedAddressToForm(data.addresses[defIdx]);
            }
          }).catch(function () {});
      }

      function applySavedAddressToForm(a) {
        if (!a) return;
        var parts = String(a.recipientName || '').trim().split(/\s+/);
        if (parts[0]) document.getElementById('co-fname').value = parts[0];
        if (parts.length > 1) document.getElementById('co-lname').value = parts.slice(1).join(' ');
        if (a.streetAddress) document.getElementById('co-address').value = a.streetAddress;
        if (a.area) document.getElementById('co-apt').value = a.area;
        if (a.postalCode) document.getElementById('co-postal').value = a.postalCode;
        if (a.phone10) document.getElementById('co-phone').value = '0' + a.phone10;
        if (a.district) {
          citySel.value = a.district;
          syncShippingToDistrict(a.district);
        }
      }

      var savedSel = document.getElementById('co-saved-addr-sel');
      if (savedSel) {
        savedSel.addEventListener('change', function () {
          var idx = parseInt(savedSel.value, 10);
          if (!isNaN(idx) && savedAddressesCache[idx]) applySavedAddressToForm(savedAddressesCache[idx]);
        });
      }

      var promoBtn = document.getElementById('co-apply-promo-btn');
      var promoInput = document.getElementById('co-promo-code');
      var promoFeedback = document.getElementById('co-promo-feedback');
      if (promoInput && promoBtn) {
        promoInput.addEventListener('input', function () {
          promoBtn.classList.toggle('ready', promoInput.value.trim().length > 0);
        });
      }

      // Mobile collapsible summary bar + Terms modal
      var mobTopToggle = document.getElementById('co-mob-top-toggle');
      var summaryCol = document.getElementById('co-summary-col');
      var mobBotToggle = document.getElementById('co-mob-bottom-toggle');
      var mobDiscBtn = document.getElementById('co-mob-discount-btn');
      function setMobileSummaryOpen(open) {
        if (!summaryCol || !mobTopToggle) return;
        summaryCol.classList.toggle('mob-expanded', open);
        mobTopToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      if (mobTopToggle) {
        mobTopToggle.addEventListener('click', function () {
          setMobileSummaryOpen(!summaryCol.classList.contains('mob-expanded'));
        });
      }
      if (mobBotToggle) {
        mobBotToggle.addEventListener('click', function () {
          var willOpen = !summaryCol.classList.contains('mob-expanded');
          setMobileSummaryOpen(willOpen);
          if (willOpen && summaryCol) summaryCol.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      if (mobDiscBtn) {
        mobDiscBtn.addEventListener('click', function () {
          setMobileSummaryOpen(true);
          if (promoInput) {
            promoInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(function () { promoInput.focus(); }, 200);
          }
        });
      }
      var termsBtn = document.getElementById('co-terms-btn');
      var policyModal = document.getElementById('co-policy-modal');
      var policyClose = document.getElementById('co-policy-close');
      if (termsBtn && policyModal) {
        termsBtn.addEventListener('click', function () { policyModal.classList.add('open'); });
      }
      if (policyClose && policyModal) {
        policyClose.addEventListener('click', function () { policyModal.classList.remove('open'); });
        policyModal.addEventListener('click', function (ev) {
          if (ev.target === policyModal) policyModal.classList.remove('open');
        });
      }
      if (promoBtn && promoInput) {
        promoBtn.addEventListener('click', function () {
          var code = promoInput.value.trim().toUpperCase();
          var items = getBagItems();
          if (!code) {
            appliedCouponCode = '';
            appliedDiscountNum = 0;
            promoFeedback.style.display = 'none';
            renderOrderSummary();
            return;
          }
          if (!items.length) {
            promoFeedback.style.display = 'block';
            promoFeedback.style.color = '#B42318';
            promoFeedback.textContent = 'Add items to your bag before applying a promo code.';
            return;
          }
          promoBtn.disabled = true;
          var hpPromoEl = document.getElementById('co-website-hp');
          window.urbainAccount.getSecurityTokensAsync().then(function (sec) {
            var promoPayload = {
              code: code,
              items: items.map(function (it) { return { handle: it.handle, title: it.title, qty: it.qty || 1 }; }),
              website_hp: hpPromoEl ? hpPromoEl.value : ''
            };
            if (sec && sec.cfTurnstileToken) promoPayload.cfTurnstileToken = sec.cfTurnstileToken;
            if (sec && sec.formToken) promoPayload.formToken = sec.formToken;
            return window.urbainAccount.apiFetch('/api/checkout/preview-coupon', {
              method: 'POST',
              body: JSON.stringify(promoPayload)
            });
          }).then(function (r) {
            return r.json().then(function (d) { return { ok: r.ok, data: d }; });
          }).then(function (res) {
            promoBtn.disabled = false;
            if (res.ok && res.data && res.data.ok && res.data.coupon) {
              appliedCouponCode = res.data.coupon.code;
              appliedDiscountNum = Number(res.data.coupon.discountNum || 0);
              promoFeedback.style.display = 'block';
              promoFeedback.style.color = '#1B6B41';
              promoFeedback.textContent = 'Applied ' + appliedCouponCode + ' (-' + formatTk(appliedDiscountNum) + ')';
              renderOrderSummary();
            } else {
              appliedCouponCode = '';
              appliedDiscountNum = 0;
              promoFeedback.style.display = 'block';
              promoFeedback.style.color = '#B42318';
              promoFeedback.textContent = (res.data && res.data.error) || 'Invalid promo code.';
              renderOrderSummary();
            }
          }).catch(function () {
            promoBtn.disabled = false;
            promoFeedback.style.display = 'block';
            promoFeedback.style.color = '#B42318';
            promoFeedback.textContent = 'Could not validate promo code right now.';
          });
        });
      }

      window.addEventListener('urbain:account-updated', loadSavedAddressesForCheckout);
      window.addEventListener('urbain:account-logged-in', function () {
        var u = window.urbainAccount.getCurrentUser();
        if (u) autofillDeliveryFromUser(u, false);
        renderContactSection(false);
        loadSavedAddressesForCheckout();
      });
      window.addEventListener('urbain:account-logged-out', function () {
        renderContactSection(false);
      });

      // Initialize Checkout View
      var initialUser = window.urbainAccount.getCurrentUser();
      renderContactSection(false);
      if (initialUser) {
        autofillDeliveryFromUser(initialUser, true);
        loadSavedAddressesForCheckout();
      }
      renderOrderSummary();

      // Handle SSLCommerz return callback safely (always verify server-side payment status)
      (function handleSslCommerzReturn() {
        try {
          var qs = new URLSearchParams(window.location.search);
          var sslState = qs.get('sslcommerz') || '';
          var retOrdNo = (qs.get('order_no') || '').trim().toUpperCase();
          if (!sslState) return;
          if (sslState === 'failed') {
            showFormError('SSLCommerz payment failed or declined. Your shopping bag is preserved — you may retry or select Cash on Delivery.');
            return;
          }
          if (sslState === 'cancelled') {
            showFormError('Payment was cancelled at SSLCommerz. Your items remain in your shopping bag.');
            return;
          }
          if (sslState === 'success' && retOrdNo && window.urbainAccount && window.urbainAccount.apiFetch) {
            var pollAttempts = 0;
            function pollVerifiedOrder() {
              pollAttempts += 1;
              window.urbainAccount.apiFetch('/api/payments/sslcommerz/status?order_no=' + encodeURIComponent(retOrdNo))
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (res) {
                  var ord = res && res.ok ? res.order : null;
                  if (ord && ord.paymentStatus === 'PAID') {
                    if (window.urbainAccount.persistConfirmedOrder) {
                      window.urbainAccount.persistConfirmedOrder(ord);
                    }
                    showConfirmedOrderReceipt(ord);
                    return;
                  }
                  if (pollAttempts < 6) {
                    setTimeout(pollVerifiedOrder, 500);
                  } else {
                    showFormError('Awaiting bank confirmation for order ' + retOrdNo + '. Check Purchase History in a moment.');
                  }
                }).catch(function () {});
            }
            pollVerifiedOrder();
          }
        } catch (e) {}
      })();
    })();
  
