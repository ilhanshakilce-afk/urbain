/* ==========================================================================
   URBAIN — Member Account, 60-Second Email OTP Auth & Per-User Purchase DB
   (urbain_account.js)
   - Zero forced login popups: guests browse freely; login opens ONLY when
     clicking the top-right Human/Account icon (or visiting account.html).
   - Email-only 1-time verification code (from urbaindhaka@gmail.com) with
     strict 60-second (01:00 -> 00:00) countdown & 4-digit OTP boxes.
   - Multi-user isolated profile & 3-year Purchase History DB keyed by
     Email + linked Bangladesh Phone Number (+880...).
   ========================================================================== */
(function () {
  'use strict';

  var DB_KEY = 'urbain_accounts_db_v1';
  var PHONE_ORDERS_KEY = 'urbain_phone_orders_db_v1';
  var GLOBAL_ORDERS_KEY = 'urbain_global_orders_v1';
  var SESSION_KEY = 'urbain_active_session_v1';
  var OTP_STATE_KEY = 'urbain_pending_otp_v1';
  var SENDER_EMAIL = 'urbaindhaka@gmail.com';
  var OTP_TTL_MS = 60 * 1000; // Strict 1-minute (60 seconds) verification window
  var DEFAULT_OTP_DIGITS = 6;
  var YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

  // Exact first photo index per color key across all 19 URBAIN products
  var COLOR_PHOTO_INDEX = {
    'backpack': { black: 0, brown: 1 },
    'nubuck-urban-exclusive': { brown: 0 },
    'nubuck-backpack': { brown: 0, black: 1 },
    'metro': { brown: 0, black: 1 },
    'crest-pouch': { brown: 0, black: 3 },
    'horizon-clutch': { black: 0, brown: 1 },
    'executive': { black: 0 },
    'urban-exclusive': { black: 0 },
    'ceo': { brown: 0, black: 1 },
    'satchel': { black: 0 },
    'metro-vault': { black: 0 },
    'dopp-kit': { black: 0 },
    'sunglass-holder': { black: 0 },
    'fanny-pack': { black: 0, brown: 1 },
    'stash': { dark: 0, black: 0, brown: 1 },
    'victoria': { black: 0 },
    'belle': { black: 0 },
    'amara': { black: 0, brown: 5 },
    'velora': { black: 0, brown: 1 }
  };

  function resolveExactColorImage(handle, colorLabel, fallbackImg) {
    var reg = (typeof URBAIN_PRODUCTS_REGISTRY !== 'undefined' && URBAIN_PRODUCTS_REGISTRY) || window.URBAIN_PRODUCTS_REGISTRY || {};
    var h = String(handle || '').toLowerCase().trim();
    if (!reg[h] && typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[h]) {
      h = URBAIN_HANDLE_ALIASES[h];
    }
    var prod = reg[h];
    if (!prod || !Array.isArray(prod.images) || !prod.images.length) {
      return fallbackImg || 'extracted_assets/urbain_store/images/backpack/img_01.jpg';
    }
    var cLow = String(colorLabel || '').toLowerCase();
    var map = COLOR_PHOTO_INDEX[h] || {};
    var chosenKey = null;
    if (cLow.indexOf('brown') !== -1 || cLow.indexOf('chestnut') !== -1 || cLow.indexOf('cognac') !== -1 || cLow.indexOf('saddle') !== -1 || cLow.indexOf('mahogany') !== -1 || cLow.indexOf('espresso') !== -1) {
      if (typeof map.brown === 'number') chosenKey = 'brown';
    } else if (cLow.indexOf('black') !== -1 || cLow.indexOf('onyx') !== -1 || cLow.indexOf('obsidian') !== -1 || cLow.indexOf('midnight') !== -1 || cLow.indexOf('raven') !== -1) {
      if (typeof map.black === 'number') chosenKey = 'black';
      else if (typeof map.dark === 'number') chosenKey = 'dark';
    } else if (cLow.indexOf('dark') !== -1 || cLow.indexOf('forest') !== -1) {
      if (typeof map.dark === 'number') chosenKey = 'dark';
    }
    if (chosenKey !== null && prod.images[map[chosenKey]]) {
      return prod.images[map[chosenKey]];
    }
    return fallbackImg || prod.images[0];
  }

  // All 64 Districts of Bangladesh + Major Areas for Account Settings
  var BD_DISTRICTS_AREAS = {
    'Dhaka': ['Banani', 'Gulshan 1', 'Gulshan 2', 'Baridhara', 'Bashundhara R/A', 'Dhanmondi', 'Uttara', 'Wari', 'Mirpur', 'Mohammadpur', 'Lalmatia', 'Motijheel', 'Badda', 'Rampura', 'Khilgaon', 'Tejgaon', 'Cantonment', 'Old Dhaka', 'Savar', 'Keraniganj'],
    'Chattogram': ['Agrabad', 'Nasirabad', 'Khulshi', 'GEC Circle', 'Panchlaish', 'Halishahar', 'Chawkbazar', 'Kotwali', 'Patenga'],
    'Sylhet': ['Zindabazar', 'Amberkhana', 'Upashahar', 'Subidbazar', 'Shibganj', 'South Surma'],
    'Rajshahi': ['Shaheb Bazar', 'Boalia', 'Motihar', 'Rajpara', 'Uposhohor'],
    'Khulna': ['Sonadanga', 'Khalishpur', 'Boyra', 'Daulatpur', 'Khan Jahan Ali'],
    'Barishal': ['Sadar Road', 'Nathullabad', 'Rupatali', 'Kawnia'],
    'Rangpur': ['Jahaj Company More', 'Dhap', 'Mahiganj', 'Modern More'],
    'Mymensingh': ['Ganginarpar', 'Charpara', 'Kachijhuli', 'Town Hall'],
    'Cumilla': ['Kandirpar', 'Tomsom Bridge', 'Racecourse', 'Paduar Bazar'],
    'Gazipur': ['Tongi', 'Joydebpur', 'Chowrasta', 'Board Bazar', 'Kaliakair'],
    'Narayanganj': ['Chashara', 'Fatullah', 'Siddhirganj', 'Bandar', 'Sonargaon'],
    'Bogura': ['Satmatha', 'Jaleswaritola', 'Thanthania', 'Shajahanpur'],
    'Cox\'s Bazar': ['Kalatoli', 'Laboni Point', 'Chakaria', 'Teknaf'],
    'Jashore': ['Daratana', 'Chanchra', 'Abhaynagar', 'Benapole'],
    'Dinajpur': ['Munshipara', 'Kalitola', 'Birganj'],
    'Tangail': ['Nirala More', 'Santosh', 'Mirzapur', 'Madhupur'],
    'Faridpur': ['Goalchamot', 'Jhiltuli', 'Bhanga'],
    'Brahmanbaria': ['Kawtoli', 'Paikpara', 'Ashuganj'],
    'Noakhali': ['Maijdee', 'Chowmuhani', 'Companiganj'],
    'Feni': ['Trunk Road', 'Mohipal', 'Daganbhuiyan'],
    'Pabna': ['Abdul Hamid Road', 'Ishwardi', 'Santhia'],
    'Kushtia': ['Majampur', 'Court Para', 'Kumarkhali'],
    'Narsingdi': ['Velanagar', 'Madhabdi', 'Shibpur'],
    'Manikganj': ['Manikganj Sadar', 'Singair', 'Saturia'],
    'Munshiganj': ['Munshiganj Sadar', 'Sreenagar', 'Lohajang'],
    'Kishoreganj': ['Rathkhola', 'Bhairab', 'Bajitpur'],
    'Jamalpur': ['Jamalpur Sadar', 'Sarishabari', 'Melandaha'],
    'Sherpur': ['Sherpur Sadar', 'Nalitabari'],
    'Netrokona': ['Netrokona Sadar', 'Mohanganj'],
    'Chandpur': ['Chandpur Sadar', 'Hajiganj', 'Matlab'],
    'Lakshmipur': ['Lakshmipur Sadar', 'Raipur', 'Ramganj'],
    'Khagrachhari': ['Khagrachhari Sadar', 'Matiranga'],
    'Rangamati': ['Rangamati Sadar', 'Kaptai'],
    'Bandarban': ['Bandarban Sadar', 'Lama'],
    'Moulvibazar': ['Moulvibazar Sadar', 'Sreemangal', 'Kulaura'],
    'Habiganj': ['Habiganj Sadar', 'Madhabpur', 'Nabiganj'],
    'Sunamganj': ['Sunamganj Sadar', 'Chhatak', 'Jagannathpur'],
    'Sirajganj': ['Sirajganj Sadar', 'Ullapara', 'Shahjadpur'],
    'Natore': ['Natore Sadar', 'Singra', 'Baraigram'],
    'Naogaon': ['Naogaon Sadar', 'Mahadebpur'],
    'Chapainawabganj': ['Sadar', 'Shibganj'],
    'Joypurhat': ['Joypurhat Sadar', 'Panchbibi'],
    'Satkhira': ['Satkhira Sadar', 'Kalaroa'],
    'Bagerhat': ['Bagerhat Sadar', 'Mongla'],
    'Jhenaidah': ['Jhenaidah Sadar', 'Kaliganj'],
    'Magura': ['Magura Sadar', 'Mohammadpur'],
    'Narail': ['Narail Sadar', 'Lohagara'],
    'Chuadanga': ['Chuadanga Sadar', 'Alamdanga'],
    'Meherpur': ['Meherpur Sadar', 'Gangni'],
    'Gopalganj': ['Gopalganj Sadar', 'Tungipara'],
    'Madaripur': ['Madaripur Sadar', 'Shibchar'],
    'Rajbari': ['Rajbari Sadar', 'Goalanda'],
    'Shariatpur': ['Shariatpur Sadar', 'Zajira'],
    'Patuakhali': ['Patuakhali Sadar', 'Kuakata', 'Kalapara'],
    'Bhola': ['Bhola Sadar', 'Char Fasson'],
    'Pirojpur': ['Pirojpur Sadar', 'Bhandaria'],
    'Jhalokati': ['Jhalokati Sadar', 'Nalchity'],
    'Barguna': ['Barguna Sadar', 'Amtali'],
    'Kurigram': ['Kurigram Sadar', 'Ulipur'],
    'Gaibandha': ['Gaibandha Sadar', 'Gobindaganj'],
    'Nilphamari': ['Nilphamari Sadar', 'Saidpur'],
    'Lalmonirhat': ['Lalmonirhat Sadar', 'Patgram'],
    'Panchagarh': ['Panchagarh Sadar', 'Tetulia'],
    'Thakurgaon': ['Thakurgaon Sadar', 'Pirganj']
  };

  var SHOWCASE_SLIDES = [
    { src: 'extracted_assets/urbain_store/images/urban-exclusive/img_01.jpg', caption: 'URBAN EXCLUSIVE · HANDCRAFTED FULL-GRAIN LEATHER' },
    { src: 'extracted_assets/urbain_store/images/amara/img_06.jpg', caption: 'AMARA · MUSE SIGNATURE TURN-LOCK BAGPACK' },
    { src: 'extracted_assets/urbain_store/images/ceo/img_01.jpg', caption: 'THE CEO · ARCHITECTURAL BOARDROOM BRIEFCASE' },
    { src: 'extracted_assets/urbain_store/images/victoria/img_02.jpg', caption: 'VICTORIA · TIMELESS EXECUTIVE SILHOUETTE' }
  ];

  // ---------- Storage & Normalization Helpers ----------
  function isValidEmail(str) {
    var s = String(str || '').trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
  }

  function normalizeEmail(str) {
    return String(str || '').trim().toLowerCase();
  }

  // Normalizes BD mobile input ("01712345678", "+8801712345678", "1712345678") -> "1712345678" (10 digits after +880)
  function normalizeBDPhoneDigits(raw) {
    var digits = String(raw || '').replace(/\D/g, '');
    if (digits.indexOf('880') === 0 && digits.length === 13) {
      return digits.slice(3);
    }
    if (digits.indexOf('0') === 0 && digits.length === 11) {
      return digits.slice(1);
    }
    if (digits.length === 10 && /^1[3-9]\d{8}$/.test(digits)) {
      return digits;
    }
    return '';
  }

  function formatDisplayPhone(tenDigits) {
    var clean = normalizeBDPhoneDigits(tenDigits);
    return clean ? ('+ 880' + clean) : '';
  }

  function formatBDT(amount) {
    var num = Math.max(0, Math.round(Number(amount) || 0));
    return 'Tk ' + num.toLocaleString('en-US') + '.00 BDT';
  }

  function loadAccountsDB() {
    try {
      var raw = localStorage.getItem(DB_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveAccountsDB(db) {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch (e) {}
  }

  function loadPhoneOrdersDB() {
    try {
      var raw = localStorage.getItem(PHONE_ORDERS_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function savePhoneOrdersDB(pdb) {
    try {
      localStorage.setItem(PHONE_ORDERS_KEY, JSON.stringify(pdb));
    } catch (e) {}
  }

  function pruneThreeYearOrders(orders) {
    if (!Array.isArray(orders)) return [];
    var cutoff = Date.now() - (3 * YEAR_MS);
    return orders.filter(function (o) {
      return o && Number(o.timestamp || 0) >= cutoff;
    });
  }

  function getSessionKey(parsed) {
    if (!parsed || typeof parsed !== 'object') return '';
    if (parsed.accountKey && String(parsed.accountKey).trim()) {
      return String(parsed.accountKey).trim().toLowerCase();
    }
    if (parsed.email && isValidEmail(parsed.email)) {
      return normalizeEmail(parsed.email);
    }
    var p10 = normalizeBDPhoneDigits(parsed.phone10 || '');
    if (p10) return 'phone:+880' + p10;
    return '';
  }

  function getSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var key = getSessionKey(parsed);
      if (!key) return null;
      parsed.accountKey = key;
      if (!parsed.email) parsed.email = '';
      if (!parsed.phone10 && key.indexOf('phone:') === 0) {
        parsed.phone10 = normalizeBDPhoneDigits(key.replace('phone:', ''));
      }
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function getOrCreateUserRecord(accountKey) {
    var rawKey = String(accountKey || '').trim().toLowerCase();
    if (!rawKey) return null;
    var isPhoneKey = rawKey.indexOf('phone:') === 0;
    var derivedP10 = isPhoneKey ? normalizeBDPhoneDigits(rawKey.replace('phone:', '')) : '';
    var db = loadAccountsDB();
    if (!db[rawKey]) {
      db[rawKey] = {
        accountKey: rawKey,
        email: isPhoneKey ? '' : rawKey,
        fullName: '',
        phone10: derivedP10,
        emailVerified: !isPhoneKey,
        phoneVerified: isPhoneKey,
        district: '',
        area: '',
        address: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        orders: [],
        vouchers: []
      };
      saveAccountsDB(db);
    } else {
      db[rawKey].accountKey = db[rawKey].accountKey || rawKey;
      db[rawKey].orders = pruneThreeYearOrders(db[rawKey].orders || []);
    }
    return db[rawKey];
  }

  function getCurrentUser() {
    var sess = getSession();
    if (!sess) return null;
    var rec = getOrCreateUserRecord(sess.accountKey);
    if (rec && sess.emailVerified) rec.emailVerified = true;
    if (rec && sess.phoneVerified) rec.phoneVerified = true;
    return rec;
  }

  function getDisplayName(user) {
    if (!user) return 'URBAIN Member';
    if (user.fullName && user.fullName.trim()) return user.fullName.trim();
    if (user.email) return user.email;
    if (user.phone10) return '+880 ' + user.phone10;
    return 'URBAIN Member';
  }

  // Merge orders belonging to this user's email AND their linked phone number (isolated per phone/email, max 3 years)
  function getUserCombinedOrders(user) {
    if (!user) return [];
    var map = {};
    var list = [];
    var own = pruneThreeYearOrders(user.orders || []);
    for (var i = 0; i < own.length; i++) {
      if (own[i] && own[i].orderNo && !map[own[i].orderNo]) {
        map[own[i].orderNo] = true;
        list.push(own[i]);
      }
    }
    var p10 = user.phoneVerified ? normalizeBDPhoneDigits(user.phone10) : '';
    if (p10) {
      var pdb = loadPhoneOrdersDB();
      var pOrders = pruneThreeYearOrders(pdb[p10] || []);
      for (var j = 0; j < pOrders.length; j++) {
        if (pOrders[j] && pOrders[j].orderNo && !map[pOrders[j].orderNo]) {
          map[pOrders[j].orderNo] = true;
          list.push(pOrders[j]);
        }
      }
    }
    list.sort(function (a, b) { return (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0); });
    return list;
  }

  function hasDynamicBackend() {
    var proto = window.location.protocol;
    var host = window.location.hostname || '';
    if (proto === 'file:' || /\.github\.io$/i.test(host) || /\.netlify\.app$/i.test(host) || /\.vercel\.app$/i.test(host) || /\.pages\.dev$/i.test(host)) {
      return false;
    }
    return true;
  }

  function updateProfile(fields) {
    var sess = getSession();
    if (!sess || !sess.accountKey) return null;
    var key = sess.accountKey;
    var db = loadAccountsDB();
    var rec = db[key] || getOrCreateUserRecord(key);
    if (typeof fields.fullName === 'string') rec.fullName = fields.fullName.trim();
    if (typeof fields.phone10 === 'string') {
      var nextP10 = normalizeBDPhoneDigits(fields.phone10);
      if (key.indexOf('phone:') !== 0 || nextP10 === rec.phone10) {
        if (nextP10 !== rec.phone10) rec.phoneVerified = false;
        rec.phone10 = nextP10;
      }
    }
    if (typeof fields.email === 'string' && isValidEmail(fields.email)) {
      var nextEmail = normalizeEmail(fields.email);
      if (key.indexOf('phone:') !== 0 && nextEmail !== key) {
        var existing = db[nextEmail];
        rec.email = nextEmail;
        rec.accountKey = nextEmail;
        if (existing && existing.orders) {
          rec.orders = pruneThreeYearOrders((rec.orders || []).concat(existing.orders));
        }
        db[nextEmail] = rec;
        delete db[key];
        key = nextEmail;
        sess.accountKey = nextEmail;
        sess.email = nextEmail;
        try { localStorage.setItem(SESSION_KEY, JSON.stringify(sess)); } catch (e) {}
      }
    }
    if (typeof fields.district === 'string') rec.district = fields.district.trim();
    if (typeof fields.area === 'string') rec.area = fields.area.trim();
    if (typeof fields.address === 'string') rec.address = fields.address.trim();
    rec.updatedAt = Date.now();
    db[key] = rec;
    saveAccountsDB(db);
    syncHeaderAccountIcons();
    window.dispatchEvent(new CustomEvent('urbain:account-updated', { detail: rec }));
    if (!hasDynamicBackend()) return rec;
    fetch('/api/account/profile', {
      method: 'PUT',
      headers: apiHeaders(),
      body: JSON.stringify({
        fullName: rec.fullName,
        phone10: rec.phone10,
        email: rec.email || '',
        district: rec.district,
        area: rec.area,
        address: rec.address
      })
    }).catch(function () {});
    return rec;
  }

  var API_TOKEN_KEY = 'urbain_api_token_v1';

  function apiHeaders() {
    var h = { 'Content-Type': 'application/json', 'X-Urbain-Requested-With': 'fetch' };
    try {
      var tok = sessionStorage.getItem(API_TOKEN_KEY) || '';
      if (tok) h['Authorization'] = 'Bearer ' + tok;
    } catch (e) {}
    return h;
  }

  function apiFetch(url, opts) {
    var cfg = Object.assign({}, opts || {});
    cfg.headers = Object.assign({}, apiHeaders(), cfg.headers || {});
    return fetch(url, cfg);
  }

  function applyCloudUserToLocal(cloudUser) {
    if (!cloudUser) return null;
    var key = String(cloudUser.accountKey || cloudUser.email || (cloudUser.phone10 ? ('phone:+880' + cloudUser.phone10) : '')).toLowerCase();
    if (!key) return null;
    var db = loadAccountsDB();
    var rec = db[key] || getOrCreateUserRecord(key);
    rec.accountKey = key;
    if (typeof cloudUser.email === 'string') rec.email = cloudUser.email;
    if (cloudUser.fullName) rec.fullName = cloudUser.fullName;
    if (cloudUser.phone10) rec.phone10 = cloudUser.phone10;
    if (typeof cloudUser.emailVerified === 'boolean') rec.emailVerified = cloudUser.emailVerified;
    if (typeof cloudUser.phoneVerified === 'boolean') rec.phoneVerified = cloudUser.phoneVerified;
    if (cloudUser.district) rec.district = cloudUser.district;
    if (cloudUser.area) rec.area = cloudUser.area;
    if (cloudUser.address) rec.address = cloudUser.address;
    db[key] = rec;
    saveAccountsDB(db);
    try {
      var prev = getSession() || {};
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        accountKey: key,
        email: rec.email || '',
        phone10: rec.phone10 || '',
        emailVerified: !!rec.emailVerified,
        phoneVerified: !!rec.phoneVerified,
        loggedInAt: prev.loggedInAt || Date.now()
      }));
    } catch (e) {}
    return rec;
  }

  function pullCloudAccountData() {
    if (!hasDynamicBackend()) return;
    var sess = getSession();
    if (!sess || !sess.accountKey) return;
    fetch('/api/account/me', { headers: apiHeaders() })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return;
        if (d.loggedIn === false) {
          clearLocalAuthStorage();
          syncHeaderAccountIcons();
          window.dispatchEvent(new CustomEvent('urbain:account-logged-out'));
          return;
        }
        if (!d.loggedIn || !d.user) return;
        var rec = applyCloudUserToLocal(d.user);
        syncHeaderAccountIcons();
        window.dispatchEvent(new CustomEvent('urbain:account-updated', { detail: rec }));
      }).catch(function () {});

    fetch('/api/account/orders?years=3', { headers: apiHeaders() })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !Array.isArray(d.orders)) return;
        var cur = getSession();
        if (!cur || !cur.accountKey) return;
        var db = loadAccountsDB();
        var rec = db[cur.accountKey] || getOrCreateUserRecord(cur.accountKey);
        rec.orders = pruneThreeYearOrders(d.orders);
        db[cur.accountKey] = rec;
        saveAccountsDB(db);
        var gdb = loadGlobalOrdersDB();
        d.orders.forEach(function (o) { if (o && o.orderNo) gdb[o.orderNo] = o; });
        saveGlobalOrdersDB(gdb);
        window.dispatchEvent(new CustomEvent('urbain:order-recorded', {}));
      }).catch(function () {});
  }

  function loadGlobalOrdersDB() {
    try {
      var raw = localStorage.getItem(GLOBAL_ORDERS_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveGlobalOrdersDB(gdb) {
    try {
      localStorage.setItem(GLOBAL_ORDERS_KEY, JSON.stringify(gdb));
    } catch (e) {}
  }

  function generateUniqueOrderNo(gdb) {
    for (var attempt = 0; attempt < 20; attempt++) {
      var num6 = 100000 + Math.floor(Math.random() * 900000);
      if (window.crypto && window.crypto.getRandomValues) {
        var u = new Uint32Array(1);
        window.crypto.getRandomValues(u);
        num6 = 100000 + (u[0] % 900000);
      }
      var candidate = 'URB-' + String(num6);
      if (!gdb[candidate]) return candidate;
    }
    return 'URB-' + String(Date.now()).slice(-6);
  }

  function normalizeOrderLookupKey(raw) {
    var clean = String(raw || '').toUpperCase().trim().replace(/^#/, '').replace(/\s+/g, '');
    if (/^\d{6}$/.test(clean)) return 'URB-' + clean;
    return clean;
  }

  function lookupOrderByNumber(rawOrderNo) {
    var key = normalizeOrderLookupKey(rawOrderNo);
    if (!key) return null;
    var gdb = loadGlobalOrdersDB();
    if (gdb[key]) return gdb[key];

    var adb = loadAccountsDB();
    var emails = Object.keys(adb);
    for (var i = 0; i < emails.length; i++) {
      var ords = (adb[emails[i]] && adb[emails[i]].orders) || [];
      for (var j = 0; j < ords.length; j++) {
        if (ords[j] && String(ords[j].orderNo || '').toUpperCase() === key) {
          return ords[j];
        }
      }
    }
    return null;
  }

  function getRecentTrackedOrders(limit) {
    var gdb = loadGlobalOrdersDB();
    var list = Object.keys(gdb).map(function (k) { return gdb[k]; }).filter(Boolean);
    list.sort(function (a, b) { return (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0); });
    return list.slice(0, limit || 4);
  }

  function buildOrderApiBody(payload, orderNoFallback, timestampFallback) {
    var p10 = normalizeBDPhoneDigits(payload.phone || '');
    var sess = getSession();
    var acctKey = sess ? sess.accountKey : '';
    var targetEmail = normalizeEmail(payload.email || (sess ? sess.email : ''));
    var user = acctKey ? getOrCreateUserRecord(acctKey) : (targetEmail ? getOrCreateUserRecord(targetEmail) : null);
    if (!p10 && user && user.phone10) p10 = user.phone10;
    var channel = payload.channel === 'store' ? 'store' : 'online';
    if (payload.paymentMethod && String(payload.paymentMethod).toLowerCase().indexOf('studio pickup') !== -1) {
      channel = 'store';
    }
    var shippingFee = Math.max(0, Math.round(Number(payload.shippingFee) || 0));
    var subtotalNum = Math.max(0, Math.round(Number(payload.subtotalNum) || (Number(payload.totalNum || 0) - shippingFee)));
    var totalNum = Math.max(0, Math.round(Number(payload.totalNum) || (subtotalNum + shippingFee)));
    var shippingZone = payload.shippingZone || (shippingFee === 130 ? 'Outside Dhaka' : 'Inside Dhaka');
    var enrichedItems = (Array.isArray(payload.items) ? payload.items : []).map(function (it) {
      return {
        handle: it.handle || '',
        title: it.title || 'URBAIN Piece',
        color: it.color || 'Signature',
        priceNum: Math.max(0, Math.round(Number(it.priceNum) || 0)),
        qty: Math.max(1, Number(it.qty) || 1),
        image: resolveExactColorImage(it.handle, it.color, it.image)
      };
    });
    return {
      orderNo: orderNoFallback,
      timestamp: timestampFallback,
      channel: channel,
      status: payload.status || 'Order Confirmed',
      dispatchStage: Number(payload.dispatchStage) || 2,
      shippingZone: shippingZone,
      shippingFee: shippingFee,
      subtotalNum: subtotalNum,
      totalNum: totalNum,
      customerName: payload.customerName || (user ? user.fullName : '') || 'URBAIN Client',
      phone: p10 ? ('0' + p10) : '',
      email: targetEmail,
      city: payload.city || (user ? user.district : '') || '',
      area: payload.area || '',
      streetAddress: payload.streetAddress || '',
      deliveryAddress: payload.deliveryAddress || '',
      billingAddress: payload.billingAddress || 'Same as shipping address',
      paymentMethod: payload.paymentMethod || 'Cash on Delivery (COD)',
      couponCode: payload.couponCode ? String(payload.couponCode).trim().toUpperCase() : '',
      items: enrichedItems
    };
  }

  function persistLocalOrderRecord(orderObj, payloadMeta) {
    if (!orderObj || !orderObj.orderNo) return orderObj;
    var gdb = loadGlobalOrdersDB();
    gdb[orderObj.orderNo] = orderObj;
    saveGlobalOrdersDB(gdb);

    var sess = getSession();
    var activeKey = sess ? sess.accountKey : '';
    var targetEmail = normalizeEmail(orderObj.email || '');
    var p10 = normalizeBDPhoneDigits(orderObj.phone10 || '');
    var storeKey = activeKey || targetEmail || (p10 ? ('phone:+880' + p10) : '');
    if (storeKey) {
      var db = loadAccountsDB();
      var rec = db[storeKey] || getOrCreateUserRecord(storeKey);
      rec.orders = pruneThreeYearOrders([orderObj].concat(
        (rec.orders || []).filter(function (o) { return o && o.orderNo !== orderObj.orderNo; })
      ));
      if (!rec.fullName && orderObj.customerName && orderObj.customerName !== 'URBAIN Client') rec.fullName = String(orderObj.customerName).trim();
      if (!rec.phone10 && p10) rec.phone10 = p10;
      if (!rec.district && orderObj.city) rec.district = String(orderObj.city).trim();
      if (payloadMeta && !rec.area && payloadMeta.area) rec.area = String(payloadMeta.area).trim();
      if (payloadMeta && !rec.address && payloadMeta.streetAddress) rec.address = String(payloadMeta.streetAddress).trim();
      else if (!rec.address && orderObj.deliveryAddress) rec.address = String(orderObj.deliveryAddress).trim();
      db[storeKey] = rec;
      saveAccountsDB(db);
    }

    if (p10) {
      var pdb = loadPhoneOrdersDB();
      pdb[p10] = pruneThreeYearOrders([orderObj].concat(
        (pdb[p10] || []).filter(function (o) { return o && o.orderNo !== orderObj.orderNo; })
      ));
      savePhoneOrdersDB(pdb);
    }

    window.dispatchEvent(new CustomEvent('urbain:order-recorded', { detail: orderObj }));
    return orderObj;
  }

  // Record a new purchase (online or store) into Global Order Tracker, logged-in account & isolated phone database
  function recordOrder(payload) {
    if (!payload) return null;
    var gdb = loadGlobalOrdersDB();
    var now = payload.timestamp ? Number(payload.timestamp) : Date.now();
    var d = new Date(now);
    var orderNo = payload.orderNo ? String(payload.orderNo).toUpperCase() : generateUniqueOrderNo(gdb);

    var dateFormatted = d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    var apiBody = buildOrderApiBody(payload, orderNo, now);
    var p10 = normalizeBDPhoneDigits(apiBody.phone);
    var etaText = apiBody.shippingZone === 'Outside Dhaka' ? '3 to 4 business days' : '2 to 3 business days';

    var orderObj = {
      orderNo: orderNo,
      timestamp: now,
      dateText: dateFormatted,
      channel: apiBody.channel,
      status: apiBody.status,
      dispatchStage: apiBody.dispatchStage,
      dispatched: Boolean(payload.dispatched || Number(apiBody.dispatchStage) >= 3),
      shippingZone: apiBody.shippingZone,
      shippingFee: apiBody.shippingFee,
      subtotalNum: apiBody.subtotalNum,
      etaText: etaText,
      totalNum: apiBody.totalNum,
      totalFormatted: formatBDT(apiBody.totalNum),
      customerName: apiBody.customerName,
      phone10: p10,
      email: apiBody.email,
      city: apiBody.city,
      deliveryAddress: apiBody.deliveryAddress,
      billingAddress: apiBody.billingAddress,
      paymentMethod: apiBody.paymentMethod,
      items: apiBody.items
    };

    persistLocalOrderRecord(orderObj, payload);

    // Sync to backend when available
    if (hasDynamicBackend()) {
      fetch('/api/orders', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify(apiBody),
        keepalive: true
      }).then(function (r) {
        return r.ok ? r.json() : null;
      }).then(function (res) {
        if (res && res.ok && res.order) {
          persistLocalOrderRecord(res.order, payload);
        }
      }).catch(function () {});
    }

    return orderObj;
  }

  // Strict server-first order submission for Checkout (rejects on HTTP 400/401/403/429 instead of faking success)
  function submitOrder(payload, onResult) {
    if (!payload) {
      if (onResult) onResult({ ok: false, error: 'Invalid order payload.' });
      return;
    }
    if (!hasDynamicBackend()) {
      var localOnly = recordOrder(payload);
      if (onResult) onResult({ ok: true, order: localOnly });
      return;
    }

    var gdb = loadGlobalOrdersDB();
    var now = payload.timestamp ? Number(payload.timestamp) : Date.now();
    var orderNo = payload.orderNo ? String(payload.orderNo).toUpperCase() : generateUniqueOrderNo(gdb);
    var apiBody = buildOrderApiBody(payload, orderNo, now);

    var endpoint = payload.sslcommerzInit ? '/api/payments/sslcommerz/init' : '/api/orders';
    var reqId = payload.clientRequestId || generateClientRequestId();
    var sendBody = Object.assign({}, apiBody, { clientRequestId: reqId });
    if (payload.website_hp !== undefined) sendBody.website_hp = String(payload.website_hp || '');
    Promise.all([getTurnstileTokenAsync(), fetchFormChallengeToken()]).then(function (tokens) {
      var cfTok = tokens[0];
      var fTok = payload.formToken || tokens[1];
      if (cfTok) sendBody.cfTurnstileToken = cfTok;
      if (fTok) sendBody.formToken = fTok;
      return fetch(endpoint, {
        method: 'POST',
        headers: Object.assign({}, apiHeaders(), { 'Idempotency-Key': reqId }),
        body: JSON.stringify(sendBody)
      });
    }).then(function (resp) {
      var ctype = (resp.headers && resp.headers.get && resp.headers.get('content-type')) || '';
      var isJson = ctype.indexOf('application/json') !== -1;
      if (!isJson && (resp.status === 404 || resp.status === 405 || resp.status === 501)) {
        throw new Error('__STATIC_SERVER__');
      }
      return resp.json().catch(function () { return null; }).then(function (data) {
        return { status: resp.status, ok: resp.ok, data: data };
      });
    }).then(function (res) {
      var data = res && res.data;
      if (res && res.ok && data && data.ok && data.order) {
        if (payload.sslcommerzInit && data.gatewayUrl) {
          var gwUrl = String(data.gatewayUrl || '').trim();
          var safeGw = (
            gwUrl.indexOf('https://sandbox.sslcommerz.com/') === 0 ||
            gwUrl.indexOf('https://securepay.sslcommerz.com/') === 0 ||
            gwUrl.indexOf('/api/payments/sslcommerz/dev-gateway') === 0
          );
          if (!safeGw) {
            if (onResult) onResult({ ok: false, status: 400, error: 'Untrusted payment redirect URL rejected.' });
            return;
          }
          if (onResult) onResult({ ok: true, order: data.order, tranId: data.tranId || '', gatewayUrl: gwUrl });
          return;
        }
        persistLocalOrderRecord(data.order, payload);
        if (onResult) onResult({ ok: true, order: data.order });
      } else {
        if (onResult) {
          onResult({
            ok: false,
            status: res ? res.status : 400,
            error: (data && data.error) || 'Unable to confirm your order. Please verify your details and try again.'
          });
        }
      }
    }).catch(function (err) {
      if (err && err.message === '__STATIC_SERVER__') {
        var fallbackOrd = recordOrder(payload);
        if (onResult) onResult({ ok: true, order: fallbackOrd });
        return;
      }
      if (onResult) onResult({ ok: false, error: 'Order service temporarily unreachable. Please try again.' });
    });
  }

  function clearLocalAuthStorage() {
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(API_TOKEN_KEY);
      sessionStorage.removeItem(API_TOKEN_KEY);
      sessionStorage.removeItem(OTP_STATE_KEY);
    } catch (e) {}
  }

  function logoutUser() {
    if (hasDynamicBackend()) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: apiHeaders(),
        body: '{}',
        keepalive: true
      }).catch(function () {});
    }
    clearLocalAuthStorage();
    syncHeaderAccountIcons();
    window.dispatchEvent(new CustomEvent('urbain:account-logged-out'));
  }

  function deleteCurrentAccount() {
    if (hasDynamicBackend()) {
      fetch('/api/account/me', {
        method: 'DELETE',
        headers: apiHeaders(),
        body: '{}',
        keepalive: true
      }).catch(function () {});
    }
    var sess = getSession();
    if (sess && sess.accountKey) {
      var db = loadAccountsDB();
      var rec = db[sess.accountKey];
      if (rec && rec.phone10) {
        var pdb = loadPhoneOrdersDB();
        delete pdb[rec.phone10];
        savePhoneOrdersDB(pdb);
      }
      delete db[sess.accountKey];
      saveAccountsDB(db);
    }
    clearLocalAuthStorage();
    syncHeaderAccountIcons();
    window.dispatchEvent(new CustomEvent('urbain:account-logged-out'));
  }

  // ---------- Signed Form-Timing Challenge & Idempotency Tokens ----------
  var _formTokenPromise = null;
  function fetchFormChallengeToken(forceRefresh) {
    if (!hasDynamicBackend()) return Promise.resolve('');
    if (!forceRefresh && _formTokenPromise) return _formTokenPromise;
    _formTokenPromise = fetch('/api/security/challenge')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return (d && d.formToken) ? String(d.formToken).trim() : ''; })
      .catch(function () { return ''; });
    return _formTokenPromise;
  }

  function generateClientRequestId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
    } catch (e) {}
    return 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
  }

  function getSecurityTokensAsync() {
    return Promise.all([getTurnstileTokenAsync(), fetchFormChallengeToken()]).then(function (res) {
      return { cfTurnstileToken: res[0] || '', formToken: res[1] || '' };
    });
  }

  // ---------- Optional Cloudflare Turnstile Token Loader (Active only when TURNSTILE_SITE_KEY is configured) ----------
  var _turnstileSiteKeyPromise = null;
  function fetchTurnstileSiteKey() {
    if (!hasDynamicBackend()) return Promise.resolve('');
    if (_turnstileSiteKeyPromise) return _turnstileSiteKeyPromise;
    _turnstileSiteKeyPromise = fetch('/api/health')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { return (d && d.turnstileSiteKey) ? String(d.turnstileSiteKey).trim() : ''; })
      .catch(function () { return ''; });
    return _turnstileSiteKeyPromise;
  }

  function getTurnstileTokenAsync() {
    return fetchTurnstileSiteKey().then(function (siteKey) {
      if (!siteKey) return '';
      return new Promise(function (resolve) {
        function executeWithApi() {
          try {
            var mountId = 'urbain-cf-turnstile-mount';
            var mount = document.getElementById(mountId);
            if (!mount) {
              mount = document.createElement('div');
              mount.id = mountId;
              mount.style.position = 'fixed';
              mount.style.bottom = '0';
              mount.style.right = '0';
              mount.style.zIndex = '-1';
              mount.style.opacity = '0';
              mount.style.pointerEvents = 'none';
              document.body.appendChild(mount);
            }
            mount.textContent = '';
            window.turnstile.render(mount, {
              sitekey: siteKey,
              size: 'invisible',
              callback: function (tok) { resolve(tok || ''); },
              'error-callback': function () { resolve(''); },
              'expired-callback': function () { resolve(''); }
            });
          } catch (e) {
            resolve('');
          }
        }
        if (window.turnstile && typeof window.turnstile.render === 'function') {
          executeWithApi();
          return;
        }
        var existing = document.querySelector('script[data-u-turnstile="1"]');
        if (!existing) {
          existing = document.createElement('script');
          existing.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
          existing.async = true;
          existing.defer = true;
          existing.setAttribute('data-u-turnstile', '1');
          document.head.appendChild(existing);
        }
        var tries = 0;
        var poll = setInterval(function () {
          tries += 1;
          if (window.turnstile && typeof window.turnstile.render === 'function') {
            clearInterval(poll);
            executeWithApi();
          } else if (tries > 40) {
            clearInterval(poll);
            resolve('');
          }
        }, 100);
      });
    });
  }

  // ---------- Cryptographic Dual-Channel (Phone SMS OR Email) OTP Engine ----------
  function generateSecureOTP(digitCount) {
    var len = digitCount === 4 ? 4 : DEFAULT_OTP_DIGITS;
    var minV = len === 4 ? 1000 : 100000;
    var span = len === 4 ? 9000 : 900000;
    if (window.crypto && window.crypto.getRandomValues) {
      var arr = new Uint32Array(1);
      window.crypto.getRandomValues(arr);
      return String(minV + (arr[0] % span));
    }
    return String(minV + Math.floor(Math.random() * span));
  }

  function resolveAuthTarget(channel, rawIdentifier) {
    var ch = String(channel || '').trim().toLowerCase();
    var raw = String(rawIdentifier || '').trim();
    if (ch !== 'phone' && ch !== 'email') {
      ch = (/^[\+\d\s\-]{7,}$/.test(raw) && raw.indexOf('@') === -1) ? 'phone' : 'email';
    }
    if (ch === 'phone') {
      var p10 = normalizeBDPhoneDigits(raw);
      if (!p10) {
        return { ok: false, error: 'Please enter a valid 11-digit Bangladesh mobile number (e.g. 017XXXXXXXX).' };
      }
      return {
        ok: true,
        channel: 'phone',
        target: 'phone:+880' + p10,
        displayTarget: '+880' + p10,
        phone10: p10,
        email: ''
      };
    }
    var em = normalizeEmail(raw);
    if (!isValidEmail(em)) {
      return { ok: false, error: 'Please enter a valid email address (e.g. name@example.com).' };
    }
    return {
      ok: true,
      channel: 'email',
      target: em,
      displayTarget: em,
      phone10: '',
      email: em
    };
  }

  function startWebOtpListener(digitCount, onFill) {
    try {
      if (!('OTPCredential' in window) || !navigator.credentials || typeof navigator.credentials.get !== 'function' || typeof AbortController === 'undefined') {
        return function () {};
      }
      var ac = new AbortController();
      var timer = setTimeout(function () { try { ac.abort(); } catch (e) {} }, OTP_TTL_MS);
      navigator.credentials.get({ otp: { transport: ['sms'] }, signal: ac.signal })
        .then(function (otp) {
          clearTimeout(timer);
          var c = otp && otp.code ? String(otp.code).replace(/\D/g, '').slice(0, digitCount) : '';
          if (c.length === digitCount && typeof onFill === 'function') onFill(c);
        })
        .catch(function () { clearTimeout(timer); });
      return function () {
        clearTimeout(timer);
        try { ac.abort(); } catch (e) {}
      };
    } catch (e) {
      return function () {};
    }
  }

  function issueLocalOTP(resolved, purpose, onResult) {
    var code = generateSecureOTP(DEFAULT_OTP_DIGITS);
    var expiresAt = Date.now() + OTP_TTL_MS;
    try {
      sessionStorage.setItem(OTP_STATE_KEY, JSON.stringify({
        channel: resolved.channel,
        target: resolved.target,
        displayTarget: resolved.displayTarget,
        phone10: resolved.phone10,
        email: resolved.email,
        purpose: purpose || 'login',
        digits: DEFAULT_OTP_DIGITS,
        serverManaged: false,
        code: code,
        expiresAt: expiresAt
      }));
    } catch (e) {}
    showSimulatedEmailBanner(resolved.channel, resolved.displayTarget, code, OTP_TTL_MS);
    onResult({
      ok: true,
      channel: resolved.channel,
      email: resolved.email,
      phone10: resolved.phone10,
      target: resolved.target,
      displayTarget: resolved.displayTarget,
      digits: DEFAULT_OTP_DIGITS,
      ttlMs: OTP_TTL_MS,
      expiresAt: expiresAt,
      code: code,
      deliveredViaSMTP: false
    });
  }

  function requestAuthOTP(channel, rawIdentifier, purposeOrCb, maybeCb) {
    var extraOpts = (purposeOrCb && typeof purposeOrCb === 'object') ? purposeOrCb : {};
    var purpose = typeof purposeOrCb === 'string'
      ? purposeOrCb
      : (extraOpts.purpose || 'login');
    var onResult = typeof purposeOrCb === 'function' ? purposeOrCb : maybeCb;
    if (typeof onResult !== 'function') onResult = function () {};

    var resolved = resolveAuthTarget(channel, rawIdentifier);
    if (!resolved.ok) {
      onResult({ ok: false, error: resolved.error });
      return;
    }

    if (!hasDynamicBackend()) {
      issueLocalOTP(resolved, purpose, onResult);
      return;
    }

    Promise.all([getTurnstileTokenAsync(), fetchFormChallengeToken()]).then(function (tokens) {
      var cfTok = tokens[0];
      var fTok = extraOpts.formToken || tokens[1];
      var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timeoutId = controller ? setTimeout(function () { controller.abort(); }, 10000) : null;
      var payload = {
        channel: resolved.channel,
        identifier: resolved.channel === 'phone' ? ('0' + resolved.phone10) : resolved.email,
        purpose: purpose
      };
      if (resolved.channel === 'phone') payload.phone = '0' + resolved.phone10;
      else payload.email = resolved.email;
      if (cfTok) payload.cfTurnstileToken = cfTok;
      if (fTok) payload.formToken = fTok;
      if (extraOpts.website_hp !== undefined) payload.website_hp = String(extraOpts.website_hp || '');

      return fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      }).then(function (resp) {
        if (timeoutId) clearTimeout(timeoutId);
        var ctype = (resp.headers && resp.headers.get && resp.headers.get('content-type')) || '';
        var isJson = ctype.indexOf('application/json') !== -1;
        if (!isJson && (resp.status === 404 || resp.status === 405 || resp.status === 501)) {
          throw new Error('__STATIC_SERVER__');
        }
        return resp.json().catch(function () { return null; }).then(function (data) {
          return { status: resp.status, ok: resp.ok, data: data };
        });
      }).catch(function (err) {
        if (timeoutId) clearTimeout(timeoutId);
        throw err;
      });
    }).then(function (res) {
      var data = res && res.data;
      if (res && res.ok && data && data.ok) {
        var digits = Number(data.digits || DEFAULT_OTP_DIGITS);
        var ttlMs = Math.min(60000, Math.max(10000, Number(data.ttl || 60) * 1000));
        var expiresAt = Date.now() + ttlMs;
        var disp = data.displayTarget || resolved.displayTarget;
        try {
          sessionStorage.setItem(OTP_STATE_KEY, JSON.stringify({
            channel: resolved.channel,
            target: resolved.target,
            displayTarget: disp,
            phone10: resolved.phone10,
            email: resolved.email,
            purpose: purpose,
            digits: digits,
            serverManaged: true,
            code: data.previewCode || null,
            expiresAt: expiresAt
          }));
        } catch (e) {}
        if (data.previewCode) {
          showSimulatedEmailBanner(resolved.channel, disp, data.previewCode, ttlMs);
        }
        onResult({
          ok: true,
          channel: resolved.channel,
          email: resolved.email,
          phone10: resolved.phone10,
          target: resolved.target,
          displayTarget: disp,
          digits: digits,
          ttlMs: ttlMs,
          expiresAt: expiresAt,
          deliveredViaSMTP: !data.previewCode
        });
      } else {
        onResult({
          ok: false,
          error: (data && data.error) || 'Unable to send verification code. Please wait a moment and try again.'
        });
      }
    }).catch(function (err) {
      if (err && err.message === '__STATIC_SERVER__') {
        issueLocalOTP(resolved, purpose, onResult);
        return;
      }
      onResult({ ok: false, error: 'Verification service temporarily unreachable. Please try again.' });
    });
  }

  function requestEmailOTP(rawEmail, onResult) {
    requestAuthOTP('email', rawEmail, 'login', onResult);
  }

  function requestPhoneOTP(rawPhone, onResult) {
    requestAuthOTP('phone', rawPhone, 'login', onResult);
  }

  function verifyAuthOTP(enteredCode, purposeOrCb, maybeCb) {
    var purposeOverride = typeof purposeOrCb === 'string' ? purposeOrCb : '';
    var onResult = typeof purposeOrCb === 'function' ? purposeOrCb : maybeCb;
    if (typeof onResult !== 'function') onResult = function () {};

    var cleanCode = String(enteredCode || '').replace(/\D/g, '');
    var state = null;
    try {
      state = JSON.parse(sessionStorage.getItem(OTP_STATE_KEY) || 'null');
    } catch (e) {}

    var expectedLen = (state && Number(state.digits)) || DEFAULT_OTP_DIGITS;
    if (cleanCode.length !== expectedLen) {
      onResult({ ok: false, error: 'Please enter the ' + expectedLen + '-digit verification code.' });
      return;
    }
    if (!state || (!state.target && !state.email)) {
      onResult({ ok: false, error: 'Verification session expired. Please request a new code.' });
      return;
    }
    if (Date.now() > Number(state.expiresAt || 0)) {
      onResult({ ok: false, expired: true, error: 'Verification code expired. Please click Resend.' });
      return;
    }

    var channel = state.channel || (state.phone10 ? 'phone' : 'email');
    var purpose = purposeOverride || state.purpose || 'login';

    if (state.serverManaged) {
      var payload = {
        channel: channel,
        identifier: channel === 'phone' ? ('0' + state.phone10) : (state.email || state.target),
        code: cleanCode,
        purpose: purpose
      };
      if (channel === 'phone') payload.phone = '0' + state.phone10;
      else payload.email = state.email || state.target;

      fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify(payload)
      }).then(function (r) { return r.json(); }).then(function (res) {
        if (res && res.ok) {
          try {
            localStorage.removeItem(API_TOKEN_KEY);
            if (res.token) sessionStorage.setItem(API_TOKEN_KEY, res.token);
            sessionStorage.removeItem(OTP_STATE_KEY);
          } catch (e) {}
          var rec = res.user ? applyCloudUserToLocal(res.user) : null;
          completeLoginSession(res.user || state, !!res.linked);
          pullCloudAccountData();
          onResult({
            ok: true,
            linked: !!res.linked,
            channel: channel,
            email: (rec && rec.email) || state.email || '',
            phone10: (rec && rec.phone10) || state.phone10 || '',
            accountKey: (rec && rec.accountKey) || state.target || '',
            user: rec || res.user
          });
        } else {
          onResult({ ok: false, expired: !!(res && res.expired), error: (res && res.error) || 'Invalid verification code.' });
        }
      }).catch(function () {
        onResult({ ok: false, error: 'Unable to verify code. Please try again.' });
      });
      return;
    }

    if (cleanCode !== String(state.code)) {
      onResult({ ok: false, error: 'Incorrect verification code. Please check your code and try again.' });
      return;
    }

    completeLoginSession(state, purpose === 'link_phone' || purpose === 'link_email');
    onResult({
      ok: true,
      channel: channel,
      email: state.email || '',
      phone10: state.phone10 || '',
      accountKey: state.target || state.email || ''
    });
  }

  function verifyEmailOTP(enteredCode, onResult) {
    verifyAuthOTP(enteredCode, onResult);
  }

  function completeLoginSession(userOrState, isLinkedOnly) {
    var rec = null;
    if (userOrState && typeof userOrState === 'object' && (userOrState.accountKey || userOrState.phone10 || userOrState.email)) {
      var uObj = Object.assign({}, userOrState);
      if (!uObj.accountKey) {
        uObj.accountKey = uObj.email || (uObj.phone10 ? ('phone:+880' + uObj.phone10) : uObj.target);
      }
      rec = applyCloudUserToLocal(uObj);
    } else if (typeof userOrState === 'string') {
      rec = getOrCreateUserRecord(userOrState);
      if (rec) {
        try {
          localStorage.setItem(SESSION_KEY, JSON.stringify({
            accountKey: rec.accountKey,
            email: rec.email || '',
            phone10: rec.phone10 || '',
            emailVerified: !!rec.emailVerified,
            phoneVerified: !!rec.phoneVerified,
            loggedInAt: Date.now()
          }));
        } catch (e) {}
      }
    }
    try {
      sessionStorage.removeItem(OTP_STATE_KEY);
    } catch (e) {}
    dismissSimulatedEmailBanner();
    syncHeaderAccountIcons();
    window.dispatchEvent(new CustomEvent(isLinkedOnly ? 'urbain:account-updated' : 'urbain:account-logged-in', { detail: rec || {} }));
  }

  // ---------- Sleek One-Time Preview Toast (Loopback Dev / Static Mode Only) ----------
  var mailBannerEl = null;
  var mailBannerTimer = null;

  function dismissSimulatedEmailBanner() {
    if (mailBannerTimer) { clearTimeout(mailBannerTimer); mailBannerTimer = null; }
    if (mailBannerEl && mailBannerEl.parentNode) {
      mailBannerEl.parentNode.removeChild(mailBannerEl);
    }
    mailBannerEl = null;
  }

  function showSimulatedEmailBanner(channelOrEmail, toTargetOrCode, maybeCode, ttlMs) {
    var isPhone = channelOrEmail === 'phone';
    var toTarget = maybeCode ? toTargetOrCode : channelOrEmail;
    var code = maybeCode || toTargetOrCode;
    var validSec = Math.max(60, Math.round((ttlMs || OTP_TTL_MS) / 1000));

    injectAuthStyles();
    dismissSimulatedEmailBanner();

    var box = document.createElement('div');
    box.className = 'ua-mail-toast';
    box.id = 'urbain-otp-mail-preview';

    var top = document.createElement('div');
    top.className = 'ua-mail-toast-head';
    var fromSpan = document.createElement('span');
    fromSpan.textContent = isPhone ? 'NEW SMS · URBAIN' : ('NEW MAIL · ' + SENDER_EMAIL);
    var closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.className = 'ua-mail-toast-close';
    closeX.textContent = '×';
    closeX.onclick = dismissSimulatedEmailBanner;
    top.appendChild(fromSpan);
    top.appendChild(closeX);

    var toLine = document.createElement('p');
    toLine.className = 'ua-mail-toast-to';
    toLine.textContent = 'To: ' + toTarget;

    var codeWrap = document.createElement('div');
    codeWrap.className = 'ua-mail-toast-code-row';
    var codeLbl = document.createElement('span');
    codeLbl.textContent = 'One-Time Passcode (valid ' + validSec + 's):';
    var codeStrong = document.createElement('strong');
    codeStrong.className = 'ua-mail-toast-digits';
    codeStrong.textContent = code;
    codeWrap.appendChild(codeLbl);
    codeWrap.appendChild(codeStrong);

    var fillBtn = document.createElement('button');
    fillBtn.type = 'button';
    fillBtn.className = 'ua-mail-autofill-btn';
    fillBtn.textContent = 'Tap to Auto-Fill ' + code;
    fillBtn.onclick = function () {
      window.dispatchEvent(new CustomEvent('urbain:autofill-otp', { detail: { code: code } }));
    };

    box.appendChild(top);
    box.appendChild(toLine);
    box.appendChild(codeWrap);
    box.appendChild(fillBtn);
    document.body.appendChild(box);
    mailBannerEl = box;

    mailBannerTimer = setTimeout(dismissSimulatedEmailBanner, ttlMs || OTP_TTL_MS);
  }

  // ---------- Full-Screen Split Login & 60s OTP Interface Builder ----------
  function injectAuthStyles() {
    if (document.getElementById('urbain-account-auth-styles')) return;
    var st = document.createElement('style');
    st.id = 'urbain-account-auth-styles';
    st.textContent = [
      /* Header logged-in dot */
      '.util-icon-btn.ua-logged-in::after, .header-icon-btn.ua-logged-in::after {',
      '  content: ""; position: absolute; top: -1px; right: -2px;',
      '  width: 7px; height: 7px; border-radius: 50%; background: #1B8A4E; border: 1.5px solid #FFFFFF;',
      '}',

      /* Fullscreen Split-Screen Login Overlay */
      '.ua-login-overlay {',
      '  position: fixed; inset: 0; z-index: 100080; background: #FFFFFF;',
      '  display: grid; grid-template-columns: 1.08fr 0.92fr;',
      '  opacity: 0; visibility: hidden; pointer-events: none;',
      '  transition: opacity 0.28s ease, visibility 0.28s ease;',
      '  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;',
      '}',
      '.ua-login-overlay.open { opacity: 1; visibility: visible; pointer-events: auto; }',
      '.ua-login-overlay.ua-inline-page {',
      '  position: relative; inset: auto; z-index: 1;',
      '  min-height: calc(100dvh - 64px); opacity: 1; visibility: visible; pointer-events: auto;',
      '}',

      /* Left Product Visual Showcase */
      '.ua-login-visual {',
      '  position: relative; width: 100%; height: 100%; min-height: 540px;',
      '  background: #ECEAE5; overflow: hidden;',
      '}',
      '.ua-login-visual img {',
      '  position: absolute; inset: 0; width: 100%; height: 100%;',
      '  object-fit: cover; opacity: 0; transition: opacity 0.8s ease, transform 5s ease;',
      '  transform: scale(1.03);',
      '}',
      '.ua-login-visual img.active { opacity: 1; transform: scale(1); }',
      '.ua-login-visual::after {',
      '  content: ""; position: absolute; inset: 0;',
      '  background: linear-gradient(to top, rgba(18, 33, 24, 0.62) 0%, rgba(18, 33, 24, 0.08) 38%, transparent 70%);',
      '  pointer-events: none;',
      '}',
      '.ua-visual-caption-box {',
      '  position: absolute; left: 36px; bottom: 34px; right: 36px; z-index: 2; color: #FFFFFF;',
      '}',
      '.ua-visual-kicker {',
      '  font-size: 0.72rem; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase;',
      '  color: #E2CFA9; margin: 0 0 6px 0;',
      '}',
      '.ua-visual-caption {',
      '  font-size: 1.05rem; font-weight: 500; letter-spacing: 0.04em; margin: 0;',
      '}',

      /* Right White Auth Panel */
      '.ua-login-panel {',
      '  position: relative; background: #FFFFFF;',
      '  display: flex; flex-direction: column; align-items: center; justify-content: center;',
      '  padding: 48px clamp(24px, 5vw, 68px); overflow-y: auto;',
      '}',
      '.ua-close-btn {',
      '  position: absolute; top: 22px; right: 24px;',
      '  width: 38px; height: 38px; border: none; background: transparent;',
      '  color: #444; font-size: 1.65rem; line-height: 1; cursor: pointer;',
      '  display: inline-flex; align-items: center; justify-content: center; border-radius: 50%;',
      '  transition: background 0.18s ease, color 0.18s ease;',
      '}',
      '.ua-close-btn:hover { background: #F3F3F1; color: #111; }',

      '.ua-form-card {',
      '  width: 100%; max-width: 410px; text-align: center;',
      '}',
      '.ua-brand-wordmark {',
      '  font-size: 2.15rem; font-weight: 800; letter-spacing: 0.24em;',
      '  color: #122118; text-transform: uppercase; margin: 0 0 16px 0;',
      '}',
      '.ua-welcome-copy {',
      '  font-size: 0.86rem; line-height: 1.65; color: #525558;',
      '  margin: 0 auto 30px auto; max-width: 38ch;',
      '}',
      '.ua-field-heading {',
      '  font-size: 0.92rem; font-weight: 700; color: #161718;',
      '  margin: 0 0 12px 0; letter-spacing: 0.01em;',
      '}',
      '.ua-privilege-note {',
      '  font-size: 0.77rem; line-height: 1.55; color: #6B6E72;',
      '  margin: 0 auto 20px auto; max-width: 40ch;',
      '}',
      '.ua-auth-tabs {',
      '  display: grid; grid-template-columns: 1fr 1fr; gap: 6px;',
      '  background: #F4F4F1; padding: 4px; border-radius: 4px; margin-bottom: 14px;',
      '}',
      '.ua-auth-tab {',
      '  height: 38px; border: none; border-radius: 3px; background: transparent;',
      '  color: #5A5E62; font-family: inherit; font-size: 0.78rem; font-weight: 700;',
      '  letter-spacing: 0.04em; cursor: pointer; transition: all 0.16s ease;',
      '}',
      '.ua-auth-tab.active {',
      '  background: #FFFFFF; color: #122118; box-shadow: 0 1px 4px rgba(0,0,0,0.08);',
      '}',
      '.ua-phone-row {',
      '  display: flex; align-items: stretch; margin-bottom: 14px;',
      '  border: 1px solid #D9D9D6; border-radius: 2px; overflow: hidden; background: #FFFFFF;',
      '}',
      '.ua-phone-row:focus-within { border-color: #182B1F; }',
      '.ua-phone-prefix {',
      '  display: inline-flex; align-items: center; padding: 0 13px;',
      '  background: #F7F6F2; border-right: 1px solid #E5E4DE;',
      '  font-size: 0.9rem; font-weight: 700; color: #182B1F; white-space: nowrap;',
      '}',
      '.ua-phone-row .ua-email-input {',
      '  border: none; margin-bottom: 0; border-radius: 0; flex: 1;',
      '}',
      '.ua-email-input {',
      '  width: 100%; height: 48px; padding: 0 16px;',
      '  border: 1px solid #D9D9D6; border-radius: 2px;',
      '  font-family: inherit; font-size: max(16px, 0.96rem); color: #161718; background: #FFFFFF;',
      '  outline: none; transition: border-color 0.2s ease;',
      '  margin-bottom: 14px;',
      '}',
      '.ua-email-input:focus { border-color: #182B1F; }',
      '.ua-submit-btn {',
      '  width: 100%; height: 48px; border: none; border-radius: 2px;',
      '  background: #182B1F; color: #FFFFFF;',
      '  font-family: inherit; font-size: 0.84rem; font-weight: 700;',
      '  letter-spacing: 0.16em; text-transform: uppercase; cursor: pointer;',
      '  transition: background 0.2s ease, opacity 0.2s ease;',
      '}',
      '.ua-submit-btn:hover { background: #233E2D; }',
      '.ua-submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }',
      '.ua-auth-err {',
      '  min-height: 18px; font-size: 0.8rem; color: #B42318;',
      '  margin: 10px 0 0 0; line-height: 1.4;',
      '}',

      /* Step 2: 6-Digit Responsive Underline OTP View */
      '.ua-otp-slots {',
      '  display: flex; align-items: center; justify-content: center;',
      '  gap: 12px; margin: 30px 0 24px 0;',
      '}',
      '.ua-otp-digit {',
      '  width: 44px; height: 52px; border: none; border-bottom: 2px solid #B5B5B2;',
      '  background: transparent; text-align: center;',
      '  font-family: inherit; font-size: max(16px, 1.45rem); font-weight: 600; color: #122118;',
      '  outline: none; border-radius: 0; padding: 0;',
      '  transition: border-color 0.18s ease;',
      '}',
      '.ua-otp-digit:focus { border-bottom-color: #122118; }',
      '.ua-otp-title {',
      '  font-size: 1rem; font-weight: 500; color: #161718; margin: 0 0 8px 0;',
      '}',
      '.ua-otp-sent-to {',
      '  font-size: 0.78rem; color: #666; margin: 0 0 20px 0;',
      '}',
      '.ua-change-email-btn {',
      '  border: none; background: none; color: #182B1F; font-weight: 600;',
      '  text-decoration: underline; cursor: pointer; font-family: inherit; font-size: 0.78rem; padding: 0 4px;',
      '}',
      '.ua-otp-timer-row {',
      '  display: inline-flex; align-items: center; justify-content: center; gap: 16px;',
      '  margin-top: 4px;',
      '}',
      '.ua-otp-clock {',
      '  font-size: 1rem; font-weight: 700; color: #111111; font-variant-numeric: tabular-nums;',
      '}',
      '.ua-otp-resend {',
      '  border: none; background: none; font-family: inherit; font-size: 0.98rem;',
      '  font-weight: 500; color: #9A9A98; cursor: not-allowed; padding: 0;',
      '  transition: color 0.18s ease;',
      '}',
      '.ua-otp-resend.ready {',
      '  color: #182B1F; font-weight: 700; cursor: pointer; text-decoration: underline;',
      '}',

      /* Simulated One-Time Email Toast Banner */
      '.ua-mail-toast {',
      '  position: fixed; top: 18px; right: 18px; z-index: 100120;',
      '  width: min(355px, calc(100vw - 32px));',
      '  background: #122118; color: #FFFFFF; border: 1px solid rgba(202, 187, 159, 0.45);',
      '  border-radius: 6px; padding: 14px 16px;',
      '  box-shadow: 0 16px 42px rgba(0, 0, 0, 0.32);',
      '  font-family: "Plus Jakarta Sans", sans-serif;',
      '}',
      '.ua-mail-toast-head {',
      '  display: flex; align-items: center; justify-content: space-between;',
      '  font-size: 0.68rem; font-weight: 700; letter-spacing: 0.12em; color: #CABB9F;',
      '  text-transform: uppercase; margin-bottom: 4px;',
      '}',
      '.ua-mail-toast-close {',
      '  border: none; background: none; color: rgba(255,255,255,0.7); font-size: 1.2rem;',
      '  line-height: 1; cursor: pointer; padding: 0;',
      '}',
      '.ua-mail-toast-to { font-size: 0.76rem; color: rgba(255,255,255,0.78); margin: 0 0 8px 0; }',
      '.ua-mail-toast-code-row {',
      '  display: flex; align-items: center; justify-content: space-between;',
      '  background: rgba(255,255,255,0.08); padding: 8px 11px; border-radius: 4px;',
      '  font-size: 0.8rem; margin-bottom: 9px;',
      '}',
      '.ua-mail-toast-digits {',
      '  font-size: 1.2rem; letter-spacing: 0.22em; color: #FFFFFF; font-weight: 800;',
      '}',
      '.ua-mail-autofill-btn {',
      '  width: 100%; height: 32px; border: 1px solid rgba(202,187,159,0.55);',
      '  background: rgba(202,187,159,0.16); color: #F5E9D0; border-radius: 3px;',
      '  font-family: inherit; font-size: 0.75rem; font-weight: 600; cursor: pointer;',
      '}',
      '.ua-mail-autofill-btn:hover { background: rgba(202,187,159,0.28); }',
      '.ua-oauth-divider {',
      '  display: flex; align-items: center; gap: 12px; margin: 18px 0 14px;',
      '  font-size: 0.72rem; font-weight: 600; letter-spacing: 0.14em; color: #7B7E82; text-transform: uppercase;',
      '}',
      '.ua-oauth-divider::before, .ua-oauth-divider::after {',
      '  content: ""; flex: 1; height: 1px; background: #E3E2DD;',
      '}',
      '.ua-google-btn {',
      '  width: 100%; height: 48px; display: inline-flex; align-items: center; justify-content: center; gap: 10px;',
      '  background: #FFFFFF; color: #191919; border: 1px solid #CFCBC2; border-radius: 999px;',
      '  font-family: inherit; font-size: 0.84rem; font-weight: 600; cursor: pointer; text-decoration: none;',
      '  transition: background 0.18s ease, border-color 0.18s ease;',
      '}',
      '.ua-google-btn:hover { background: #F7F7F4; border-color: #191919; }',

      '@media (max-width: 900px) {',
      '  .ua-login-overlay { grid-template-columns: 1fr; }',
      '  .ua-login-visual { display: none; }',
      '  .ua-login-panel { min-height: 100dvh; padding: 56px 22px 36px; }',
      '  .ua-login-overlay.ua-inline-page .ua-login-panel { min-height: calc(100dvh - 64px); }',
      '  .ua-otp-slots { gap: 8px; }',
      '  .ua-otp-digit { width: 38px; height: 48px; }',
      '}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function mountSplitAuthWidget(containerEl, opts) {
    injectAuthStyles();
    opts = opts || {};
    containerEl.textContent = '';

    // Left Visual Showcase
    var visual = document.createElement('div');
    visual.className = 'ua-login-visual';
    var slideImgs = [];
    var capText = document.createElement('p');
    capText.className = 'ua-visual-caption';

    SHOWCASE_SLIDES.forEach(function (sl, idx) {
      var im = document.createElement('img');
      im.src = sl.src;
      im.alt = sl.caption;
      if (idx === 0) im.className = 'active';
      visual.appendChild(im);
      slideImgs.push(im);
    });

    var capBox = document.createElement('div');
    capBox.className = 'ua-visual-caption-box';
    var kicker = document.createElement('p');
    kicker.className = 'ua-visual-kicker';
    kicker.textContent = 'URBAIN PRIVATE ATELIER';
    capText.textContent = SHOWCASE_SLIDES[0].caption;
    capBox.appendChild(kicker);
    capBox.appendChild(capText);
    visual.appendChild(capBox);

    var curSlide = 0;
    var slideInterval = setInterval(function () {
      if (!document.body.contains(visual)) {
        clearInterval(slideInterval);
        return;
      }
      slideImgs[curSlide].classList.remove('active');
      curSlide = (curSlide + 1) % slideImgs.length;
      slideImgs[curSlide].classList.add('active');
      capText.textContent = SHOWCASE_SLIDES[curSlide].caption;
    }, 4500);

    // Right Auth Form Panel
    var panel = document.createElement('div');
    panel.className = 'ua-login-panel';

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ua-close-btn';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.textContent = '×';
    closeBtn.onclick = function () {
      if (typeof opts.onClose === 'function') opts.onClose();
    };
    panel.appendChild(closeBtn);

    var card = document.createElement('div');
    card.className = 'ua-form-card';
    panel.appendChild(card);

    var otpTimerId = null;
    var stopWebOtp = function () {};
    function clearOtpTimer() {
      if (otpTimerId) {
        clearInterval(otpTimerId);
        otpTimerId = null;
      }
      if (typeof stopWebOtp === 'function') {
        stopWebOtp();
        stopWebOtp = function () {};
      }
    }

    function renderIdentifierStep(initialChannel, prefillVal) {
      clearOtpTimer();
      card.textContent = '';

      var activeChannel = initialChannel === 'phone' ? 'phone' : 'email';

      var brand = document.createElement('h2');
      brand.className = 'ua-brand-wordmark';
      brand.textContent = 'URBAIN';

      var welcome = document.createElement('p');
      welcome.className = 'ua-welcome-copy';
      welcome.textContent = 'Step inside the URBAIN Private Circle — sign in with your Phone Number or Email to place orders, track deliveries, and unlock member privileges.';

      var heading = document.createElement('h3');
      heading.className = 'ua-field-heading';

      var note = document.createElement('p');
      note.className = 'ua-privilege-note';

      var tabs = document.createElement('div');
      tabs.className = 'ua-auth-tabs';
      var tabPhone = document.createElement('button');
      tabPhone.type = 'button';
      tabPhone.className = 'ua-auth-tab ua-auth-tab-phone';
      tabPhone.textContent = 'Phone (+880)';
      var tabEmail = document.createElement('button');
      tabEmail.type = 'button';
      tabEmail.className = 'ua-auth-tab ua-auth-tab-email';
      tabEmail.textContent = 'Email';
      tabs.appendChild(tabPhone);
      tabs.appendChild(tabEmail);

      var form = document.createElement('form');
      form.noValidate = true;

      var inputSlot = document.createElement('div');
      var phoneRow = document.createElement('div');
      phoneRow.className = 'ua-phone-row';
      var phonePrefix = document.createElement('span');
      phonePrefix.className = 'ua-phone-prefix';
      phonePrefix.textContent = '+880';
      var phoneInput = document.createElement('input');
      phoneInput.type = 'tel';
      phoneInput.inputMode = 'tel';
      phoneInput.className = 'ua-email-input ua-phone-input';
      phoneInput.placeholder = '017XXXXXXXX';
      phoneInput.autocomplete = 'tel-national';
      phoneRow.appendChild(phonePrefix);
      phoneRow.appendChild(phoneInput);

      var emailInput = document.createElement('input');
      emailInput.type = 'email';
      emailInput.className = 'ua-email-input';
      emailInput.placeholder = 'name@example.com';
      emailInput.autocomplete = 'email';

      if (activeChannel === 'phone') phoneInput.value = prefillVal || '';
      else emailInput.value = prefillVal || '';

      // Subtle honeypot field invisible to real buyers
      var hpInput = document.createElement('input');
      hpInput.type = 'text';
      hpInput.name = 'website_hp';
      hpInput.tabIndex = -1;
      hpInput.autocomplete = 'off';
      hpInput.setAttribute('aria-hidden', 'true');
      hpInput.style.position = 'absolute';
      hpInput.style.left = '-9999px';
      hpInput.style.width = '1px';
      hpInput.style.height = '1px';
      hpInput.style.opacity = '0';

      var btn = document.createElement('button');
      btn.type = 'submit';
      btn.className = 'ua-submit-btn';
      btn.textContent = 'SEND VERIFICATION CODE';

      var errP = document.createElement('p');
      errP.className = 'ua-auth-err';

      function syncModeUI() {
        inputSlot.textContent = '';
        errP.textContent = '';
        tabPhone.classList.toggle('active', activeChannel === 'phone');
        tabEmail.classList.toggle('active', activeChannel === 'email');
        if (activeChannel === 'phone') {
          heading.textContent = 'Continue with Mobile Number';
          note.textContent = 'Receive a 6-digit SMS one-time verification code on your Bangladesh mobile number (+880).';
          inputSlot.appendChild(phoneRow);
          setTimeout(function () { phoneInput.focus(); }, 40);
        } else {
          heading.textContent = 'Continue with Email Address';
          note.textContent = 'Receive a 6-digit one-time verification code directly in your inbox.';
          inputSlot.appendChild(emailInput);
          setTimeout(function () { emailInput.focus(); }, 40);
        }
      }

      tabPhone.addEventListener('click', function () {
        activeChannel = 'phone';
        syncModeUI();
      });
      tabEmail.addEventListener('click', function () {
        activeChannel = 'email';
        syncModeUI();
      });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var raw = (activeChannel === 'phone' ? phoneInput.value : emailInput.value).trim();
        if (!raw) {
          errP.textContent = activeChannel === 'phone'
            ? 'Please enter your Bangladesh mobile number (e.g. 017XXXXXXXX).'
            : 'Please enter your email address.';
          (activeChannel === 'phone' ? phoneInput : emailInput).focus();
          return;
        }
        if (activeChannel === 'email' && /^[\+\d\s\-]{7,}$/.test(raw) && raw.indexOf('@') === -1 && normalizeBDPhoneDigits(raw)) {
          activeChannel = 'phone';
          phoneInput.value = raw;
          syncModeUI();
        }
        errP.textContent = '';
        btn.disabled = true;
        btn.textContent = 'SENDING CODE...';

        requestAuthOTP(activeChannel, raw, { purpose: 'login', website_hp: hpInput.value || '' }, function (res) {
          btn.disabled = false;
          btn.textContent = 'SEND VERIFICATION CODE';
          if (!res.ok) {
            errP.textContent = res.error || 'Could not send verification code.';
            return;
          }
          renderOtpStep(res);
        });
      });

      form.appendChild(hpInput);
      form.appendChild(inputSlot);
      form.appendChild(btn);
      form.appendChild(errP);

      var oauthDivider = document.createElement('div');
      oauthDivider.className = 'ua-oauth-divider';
      oauthDivider.textContent = 'OR';

      var googleLink = document.createElement('a');
      googleLink.href = '/api/auth/google';
      googleLink.id = 'ua-google-oauth-btn';
      googleLink.className = 'ua-google-btn';
      googleLink.textContent = 'G  Continue with Google (OAuth 2.0)';

      try {
        var qsErr = new URLSearchParams(window.location.search).get('auth_error');
        if (qsErr) errP.textContent = qsErr;
      } catch (_qErr) {}

      card.appendChild(brand);
      card.appendChild(welcome);
      card.appendChild(tabs);
      card.appendChild(heading);
      card.appendChild(note);
      card.appendChild(form);
      card.appendChild(oauthDivider);
      card.appendChild(googleLink);
      syncModeUI();
    }

    function renderOtpStep(otpRes) {
      clearOtpTimer();
      card.textContent = '';

      var channel = otpRes.channel || 'email';
      var digitCount = Number(otpRes.digits || DEFAULT_OTP_DIGITS);
      var displayTarget = otpRes.displayTarget || otpRes.email || ('+880' + otpRes.phone10);
      var expiresAt = otpRes.expiresAt;
      var resendRawVal = channel === 'phone' ? ('0' + otpRes.phone10) : otpRes.email;

      var brand = document.createElement('h2');
      brand.className = 'ua-brand-wordmark';
      brand.textContent = 'URBAIN';

      var slotsRow = document.createElement('div');
      slotsRow.className = 'ua-otp-slots';

      var inputs = [];
      var errP = document.createElement('p');
      errP.className = 'ua-auth-err';

      function collectCode() {
        return inputs.map(function (el) { return el.value; }).join('');
      }

      function attemptVerifyIfComplete() {
        var c = collectCode();
        if (c.length === digitCount) {
          verifyAuthOTP(c, function (res) {
            if (!res.ok) {
              errP.textContent = res.error || 'Invalid verification code.';
              if (!res.expired) {
                inputs.forEach(function (el) { el.value = ''; });
                inputs[0].focus();
              }
              return;
            }
            clearOtpTimer();
            if (typeof opts.onSuccess === 'function') {
              opts.onSuccess(res.user || res);
            }
          });
        }
      }

      for (var i = 0; i < digitCount; i++) {
        (function (idx) {
          var inp = document.createElement('input');
          inp.type = 'text';
          inp.inputMode = 'numeric';
          inp.maxLength = 1;
          inp.className = 'ua-otp-digit';
          if (idx === 0) inp.autocomplete = 'one-time-code';
          inp.setAttribute('aria-label', 'Verification digit ' + (idx + 1));

          inp.addEventListener('input', function () {
            var digit = inp.value.replace(/\D/g, '').slice(-1);
            inp.value = digit;
            errP.textContent = '';
            if (digit && idx < digitCount - 1) {
              inputs[idx + 1].focus();
            }
            attemptVerifyIfComplete();
          });

          inp.addEventListener('keydown', function (e) {
            if (e.key === 'Backspace' && !inp.value && idx > 0) {
              inputs[idx - 1].focus();
              inputs[idx - 1].value = '';
            }
          });

          inp.addEventListener('paste', function (e) {
            e.preventDefault();
            var pasted = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '').slice(0, digitCount);
            if (!pasted) return;
            for (var k = 0; k < digitCount; k++) {
              inputs[k].value = pasted[k] || '';
            }
            if (pasted.length === digitCount) {
              inputs[digitCount - 1].focus();
              attemptVerifyIfComplete();
            } else if (inputs[pasted.length]) {
              inputs[pasted.length].focus();
            }
          });

          inputs.push(inp);
          slotsRow.appendChild(inp);
        })(i);
      }

      var title = document.createElement('p');
      title.className = 'ua-otp-title';
      title.textContent = 'Enter ' + digitCount + '-digit verification code';

      var sentTo = document.createElement('p');
      sentTo.className = 'ua-otp-sent-to';
      var viaLabel = channel === 'phone' ? 'Sent via SMS to ' : ('Sent from ' + SENDER_EMAIL + ' to ');
      sentTo.appendChild(document.createTextNode(viaLabel + displayTarget + ' '));
      var changeBtn = document.createElement('button');
      changeBtn.type = 'button';
      changeBtn.className = 'ua-change-email-btn';
      changeBtn.textContent = '(Change)';
      changeBtn.onclick = function () {
        dismissSimulatedEmailBanner();
        renderIdentifierStep(channel, resendRawVal);
      };
      sentTo.appendChild(changeBtn);

      var timerRow = document.createElement('div');
      timerRow.className = 'ua-otp-timer-row';

      var clockSpan = document.createElement('span');
      clockSpan.className = 'ua-otp-clock';

      var resendBtn = document.createElement('button');
      resendBtn.type = 'button';
      resendBtn.className = 'ua-otp-resend';
      resendBtn.textContent = 'Resend';
      resendBtn.disabled = true;

      function tickClock() {
        var remMs = Math.max(0, Number(expiresAt) - Date.now());
        var secs = Math.ceil(remMs / 1000);
        var mm = String(Math.floor(secs / 60)).padStart(2, '0');
        var ss = String(secs % 60).padStart(2, '0');
        clockSpan.textContent = mm + ':' + ss;
        if (secs <= 0) {
          clearOtpTimer();
          resendBtn.disabled = false;
          resendBtn.classList.add('ready');
          if (!errP.textContent) {
            errP.textContent = 'Verification code expired. Click Resend for a new code.';
          }
        }
      }

      resendBtn.onclick = function () {
        if (resendBtn.disabled) return;
        errP.textContent = '';
        resendBtn.disabled = true;
        resendBtn.classList.remove('ready');
        requestAuthOTP(channel, resendRawVal, 'login', function (res) {
          if (res.ok) {
            renderOtpStep(res);
          } else {
            errP.textContent = res.error || 'Could not resend code.';
          }
        });
      };

      timerRow.appendChild(clockSpan);
      timerRow.appendChild(resendBtn);

      card.appendChild(brand);
      card.appendChild(slotsRow);
      card.appendChild(title);
      card.appendChild(sentTo);
      card.appendChild(timerRow);
      card.appendChild(errP);

      tickClock();
      otpTimerId = setInterval(tickClock, 250);

      var onAutoFill = function (ev) {
        if (!document.body.contains(slotsRow)) {
          window.removeEventListener('urbain:autofill-otp', onAutoFill);
          return;
        }
        var digits = String((ev.detail && ev.detail.code) || '').replace(/\D/g, '').slice(0, digitCount);
        if (digits.length === digitCount) {
          for (var m = 0; m < digitCount; m++) inputs[m].value = digits[m];
          attemptVerifyIfComplete();
        }
      };
      window.addEventListener('urbain:autofill-otp', onAutoFill);
      stopWebOtp = startWebOtpListener(digitCount, function (smsCode) {
        for (var m = 0; m < digitCount; m++) inputs[m].value = smsCode[m] || '';
        attemptVerifyIfComplete();
      });

      setTimeout(function () { inputs[0].focus(); }, 60);
    }

    containerEl.appendChild(visual);
    containerEl.appendChild(panel);
    renderIdentifierStep(opts.initialChannel || 'email', '');
  }

  // ---------- Global Modal Instance for Storefront Pages ----------
  var globalOverlay = null;

  function openLoginModal(customOpts) {
    injectAuthStyles();
    customOpts = customOpts || {};
    if (!globalOverlay) {
      globalOverlay = document.createElement('div');
      globalOverlay.className = 'ua-login-overlay';
      globalOverlay.id = 'urbain-global-login-modal';
      document.body.appendChild(globalOverlay);
    }
    mountSplitAuthWidget(globalOverlay, {
      initialChannel: customOpts.initialChannel || 'email',
      onClose: function () {
        closeLoginModal();
        if (typeof customOpts.onClose === 'function') customOpts.onClose();
      },
      onSuccess: function (user) {
        closeLoginModal();
        if (typeof customOpts.onSuccess === 'function') {
          customOpts.onSuccess(user);
        } else {
          window.location.href = 'account.html';
        }
      }
    });
    globalOverlay.classList.add('open');
    document.documentElement.style.overflow = 'hidden';
  }

  function closeLoginModal() {
    dismissSimulatedEmailBanner();
    if (globalOverlay) {
      globalOverlay.classList.remove('open');
    }
    document.documentElement.style.overflow = '';
  }

  function handleAccountIconClick() {
    var user = getCurrentUser();
    if (user) {
      if (window.location.pathname.indexOf('account.html') === -1) {
        window.location.href = 'account.html';
      }
    } else {
      if (window.location.pathname.indexOf('account.html') !== -1) {
        return; // Already on account.html inline login view
      }
      try {
        sessionStorage.setItem('urbain_return_url', window.location.href);
      } catch (e) {}
      openLoginModal();
    }
  }

  function syncHeaderAccountIcons() {
    injectAuthStyles();
    var user = getCurrentUser();
    var icons = document.querySelectorAll(
      'a[href="#account"], .util-signin-btn, .util-icon-btn[title*="Account"], .util-icon-btn[title*="Sign In"], .header-icon-btn[title*="Account"], .header-icon-btn[title*="Concierge"]'
    );
    for (var i = 0; i < icons.length; i++) {
      var lbl = icons[i].querySelector('.util-signin-label');
      if (user) {
        icons[i].classList.add('ua-logged-in');
        icons[i].setAttribute('title', 'My Account — ' + getDisplayName(user));
        icons[i].setAttribute('aria-label', 'My Account');
        if (lbl) lbl.textContent = 'Account';
      } else {
        icons[i].classList.remove('ua-logged-in');
        icons[i].setAttribute('title', 'Sign In / My Account');
        icons[i].setAttribute('aria-label', 'Sign In');
        if (lbl) lbl.textContent = 'Sign In';
      }
    }
  }

  // ---------- "Find My Order" (Track My Order) Modal ----------
  var trackOverlay = null;

  function injectTrackOrderStyles() {
    if (document.getElementById('urbain-track-order-styles')) return;
    var st = document.createElement('style');
    st.id = 'urbain-track-order-styles';
    st.textContent = [
      '.ut-backdrop {',
      '  position: fixed; inset: 0; z-index: 100095;',
      '  background: rgba(12, 18, 15, 0.56); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px);',
      '  display: flex; align-items: center; justify-content: center; padding: 18px;',
      '  opacity: 0; visibility: hidden; pointer-events: none;',
      '  transition: opacity 0.24s ease, visibility 0.24s ease;',
      '  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif;',
      '}',
      '.ut-backdrop.open { opacity: 1; visibility: visible; pointer-events: auto; }',
      '.ut-box {',
      '  width: 100%; max-width: 620px; max-height: 90vh; max-height: 90dvh; overflow-y: auto; overscroll-behavior: contain;',
      '  background: #FFFFFF; border-radius: 6px; padding: 30px 32px;',
      '  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.28); position: relative;',
      '}',
      '.ut-close {',
      '  position: absolute; top: 18px; right: 20px; width: 36px; height: 36px;',
      '  border: none; background: transparent; font-size: 1.6rem; color: #555;',
      '  cursor: pointer; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;',
      '}',
      '.ut-close:hover { background: #F2F2EF; color: #111; }',
      '.ut-kicker {',
      '  font-size: 0.74rem; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase;',
      '  color: #8B7355; margin: 0 0 6px 0;',
      '}',
      '.ut-title {',
      '  font-size: 1.6rem; font-weight: 700; color: #122118; margin: 0 0 8px 0;',
      '}',
      '.ut-sub {',
      '  font-size: 0.92rem; line-height: 1.55; color: #555; margin: 0 0 20px 0;',
      '}',
      '.ut-search-row {',
      '  display: flex; gap: 10px; margin-bottom: 12px;',
      '}',
      '.ut-input {',
      '  flex: 1; height: 50px; padding: 0 16px; border: 1.5px solid #D6D6D2;',
      '  border-radius: 4px; font-family: inherit; font-size: 0.98rem; font-weight: 600;',
      '  letter-spacing: 0.04em; color: #141516; outline: none; text-transform: uppercase;',
      '}',
      '.ut-input::placeholder { text-transform: none; font-weight: 400; letter-spacing: 0; color: #8A8D91; }',
      '.ut-input:focus { border-color: #182B1F; }',
      '.ut-btn {',
      '  height: 50px; padding: 0 24px; border: none; border-radius: 4px;',
      '  background: #182B1F; color: #FFFFFF; font-family: inherit;',
      '  font-size: 0.88rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase;',
      '  cursor: pointer; white-space: nowrap; transition: background 0.18s ease;',
      '}',
      '.ut-btn:hover { background: #233E2D; }',
      '.ut-recent-chips {',
      '  display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 14px;',
      '}',
      '.ut-recent-lbl { font-size: 0.78rem; color: #666; }',
      '.ut-chip {',
      '  border: 1px solid #DDDCD7; background: #F7F6F3; color: #182B1F;',
      '  font-family: inherit; font-size: 0.78rem; font-weight: 700; padding: 4px 10px;',
      '  border-radius: 999px; cursor: pointer;',
      '}',
      '.ut-chip:hover { border-color: #182B1F; background: #ECEAE3; }',
      '.ut-err {',
      '  font-size: 0.88rem; color: #B42318; background: #FEF3F2; border: 1px solid #FECDCA;',
      '  padding: 12px 14px; border-radius: 4px; margin-top: 12px;',
      '}',
      '.ut-result-card {',
      '  margin-top: 18px; border: 1px solid #E5E4DF; border-radius: 6px;',
      '  background: #FAF9F6; padding: 20px 22px;',
      '}',
      '.ut-res-head {',
      '  display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap;',
      '  gap: 10px; padding-bottom: 14px; border-bottom: 1px solid #E6E5E0; margin-bottom: 18px;',
      '}',
      '.ut-ord-num { font-size: 1.12rem; font-weight: 800; color: #122118; margin: 0 0 4px 0; }',
      '.ut-ord-date { font-size: 0.82rem; color: #666; margin: 0; }',
      '.ut-badge {',
      '  display: inline-flex; align-items: center; gap: 6px; padding: 6px 13px;',
      '  border-radius: 999px; font-size: 0.8rem; font-weight: 700;',
      '}',
      '.ut-badge.dispatched { background: #E7F6EC; color: #0F6E38; }',
      '.ut-badge.preparing { background: #FDF4E3; color: #8F5B0A; }',

      /* 4-Stage Stepper */
      '.ut-steps {',
      '  display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 18px;',
      '}',
      '.ut-step {',
      '  position: relative; padding-top: 12px;',
      '}',
      '.ut-step-bar {',
      '  height: 5px; border-radius: 999px; background: #E1E0DB; margin-bottom: 8px;',
      '}',
      '.ut-step.done .ut-step-bar { background: #182B1F; }',
      '.ut-step.current .ut-step-bar { background: #C59B27; }',
      '.ut-step-label {',
      '  font-size: 0.76rem; font-weight: 700; color: #777; line-height: 1.35;',
      '}',
      '.ut-step.done .ut-step-label, .ut-step.current .ut-step-label { color: #141516; }',

      '.ut-dispatch-banner {',
      '  background: #FFFFFF; border: 1px solid #E6E5E0; border-radius: 4px;',
      '  padding: 12px 14px; font-size: 0.86rem; color: #222; line-height: 1.5; margin-bottom: 16px;',
      '}',
      '.ut-item-row {',
      '  display: flex; align-items: center; gap: 14px; padding: 10px 0;',
      '  border-top: 1px solid #EAE9E4;',
      '}',
      '.ut-item-img {',
      '  width: 62px; height: 76px; object-fit: cover; border-radius: 4px; background: #EFECE6; flex-shrink: 0;',
      '}',
      '.ut-item-info { flex: 1; min-width: 0; }',
      '.ut-item-title { font-size: 0.94rem; font-weight: 700; color: #141516; margin: 0 0 3px 0; }',
      '.ut-item-meta { font-size: 0.8rem; color: #666; margin: 0; }',
      '.ut-item-price { font-size: 0.9rem; font-weight: 700; color: #141516; white-space: nowrap; }',
      '.ut-total-row {',
      '  display: flex; justify-content: space-between; align-items: center;',
      '  padding-top: 12px; margin-top: 6px; border-top: 1px solid #DCDCD6;',
      '  font-size: 0.98rem; font-weight: 800; color: #122118;',
      '}',

      '@media (max-width: 600px) {',
      '  .ut-box { padding: 24px 18px; }',
      '  .ut-search-row { flex-direction: column; }',
      '  .ut-steps { grid-template-columns: 1fr 1fr; row-gap: 12px; }',
      '}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function closeTrackOrderModal() {
    if (trackOverlay) trackOverlay.classList.remove('open');
    document.documentElement.style.overflow = '';
  }

  function openTrackOrderModal(prefillOrderNo) {
    injectTrackOrderStyles();
    if (!trackOverlay) {
      trackOverlay = document.createElement('div');
      trackOverlay.className = 'ut-backdrop';
      trackOverlay.id = 'urbain-track-order-modal';
      trackOverlay.addEventListener('click', function (e) {
        if (e.target === trackOverlay) closeTrackOrderModal();
      });
      document.body.appendChild(trackOverlay);
    }

    trackOverlay.textContent = '';
    var box = document.createElement('div');
    box.className = 'ut-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Find My Order');

    var closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.className = 'ut-close';
    closeX.setAttribute('aria-label', 'Close');
    closeX.textContent = '×';
    closeX.onclick = closeTrackOrderModal;

    var kicker = document.createElement('p');
    kicker.className = 'ut-kicker';
    kicker.textContent = 'URBAIN · TRACK MY ORDER';

    var title = document.createElement('h2');
    title.className = 'ut-title';
    title.textContent = 'Find My Order';

    var sub = document.createElement('p');
    sub.className = 'ut-sub';
    sub.textContent = 'Enter your unique Order Tracking Number below to check whether your order has been dispatched and view its live delivery status.';

    var form = document.createElement('form');
    form.className = 'ut-search-row';
    form.noValidate = true;

    var inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'ut-input';
    inp.id = 'urbain-track-order-input';
    inp.placeholder = 'Enter Unique Order No (e.g. URB-482916)';
    inp.value = prefillOrderNo || '';

    var btn = document.createElement('button');
    btn.type = 'submit';
    btn.className = 'ut-btn';
    btn.textContent = 'Track Order';

    form.appendChild(inp);
    form.appendChild(btn);

    var recentWrap = document.createElement('div');
    recentWrap.className = 'ut-recent-chips';
    var recents = getRecentTrackedOrders(3);
    if (recents.length) {
      var rLbl = document.createElement('span');
      rLbl.className = 'ut-recent-lbl';
      rLbl.textContent = 'Recent on this device:';
      recentWrap.appendChild(rLbl);
      recents.forEach(function (ro) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ut-chip';
        chip.textContent = ro.orderNo;
        chip.onclick = function () {
          inp.value = ro.orderNo;
          renderTrackingResult(ro.orderNo);
        };
        recentWrap.appendChild(chip);
      });
    }

    var resultMount = document.createElement('div');
    resultMount.id = 'urbain-track-result-mount';

    function renderOrderCardIntoMount(ord) {
      resultMount.textContent = '';
      var ageHours = (Date.now() - Number(ord.timestamp || Date.now())) / (1000 * 60 * 60);
      var stage = Number(ord.dispatchStage) || 2;
      if (ord.status && String(ord.status).toLowerCase() === 'completed') stage = 4;
      else if (ord.dispatched || ageHours >= 18) stage = Math.max(stage, 3);

      var isDispatched = stage >= 3;

      var card = document.createElement('div');
      card.className = 'ut-result-card';

      var head = document.createElement('div');
      head.className = 'ut-res-head';

      var leftH = document.createElement('div');
      var oNum = document.createElement('p');
      oNum.className = 'ut-ord-num';
      oNum.textContent = 'Order #' + ord.orderNo;
      var oDate = document.createElement('p');
      oDate.className = 'ut-ord-date';
      oDate.textContent = 'Placed on ' + (ord.dateText || 'Today') + ' · ' + (ord.shippingZone || 'Inside Dhaka');
      leftH.appendChild(oNum);
      leftH.appendChild(oDate);

      var badge = document.createElement('span');
      badge.className = 'ut-badge ' + (isDispatched ? 'dispatched' : 'preparing');
      badge.textContent = stage === 4
        ? 'Delivered ✓'
        : isDispatched
          ? 'Dispatched ✓'
          : 'Preparing for Dispatch';

      head.appendChild(leftH);
      head.appendChild(badge);
      card.appendChild(head);

      var stepLabels = [
        '1. Order Confirmed',
        '2. Atelier Quality Check',
        '3. Dispatched to Courier',
        '4. Delivered'
      ];
      var stepsGrid = document.createElement('div');
      stepsGrid.className = 'ut-steps';
      for (var s = 1; s <= 4; s++) {
        var stDiv = document.createElement('div');
        stDiv.className = 'ut-step' + (s < stage ? ' done' : (s === stage ? ' current' : ''));
        var bar = document.createElement('div');
        bar.className = 'ut-step-bar';
        var lbl = document.createElement('div');
        lbl.className = 'ut-step-label';
        lbl.textContent = stepLabels[s - 1];
        stDiv.appendChild(bar);
        stDiv.appendChild(lbl);
        stepsGrid.appendChild(stDiv);
      }
      card.appendChild(stepsGrid);

      var banner = document.createElement('div');
      banner.className = 'ut-dispatch-banner';
      var bStrong = document.createElement('strong');
      var cNote = ord.courierNote ? (' · Courier: ' + ord.courierNote) : '';
      if (stage === 4) {
        bStrong.textContent = 'Dispatch Status: Delivered — ';
        banner.appendChild(bStrong);
        banner.appendChild(document.createTextNode('Your URBAIN parcel has been delivered successfully' + cNote + '.'));
      } else if (isDispatched) {
        bStrong.textContent = 'Dispatch Status: Dispatched ✓ — ';
        banner.appendChild(bStrong);
        banner.appendChild(document.createTextNode('Your parcel has left our Banani Atelier and is on its way via courier' + cNote + '. Estimated arrival: ' + (ord.etaText || '2 to 3 business days') + '.'));
      } else {
        bStrong.textContent = 'Dispatch Status: Not Yet Dispatched (In Atelier Inspection) — ';
        banner.appendChild(bStrong);
        banner.appendChild(document.createTextNode('Your leather piece is undergoing final quality inspection & packaging at our Banani Flagship Studio' + cNote + '. Expected delivery: ' + (ord.etaText || '2 to 3 business days') + ' (' + (ord.paymentMethod || 'Cash on Delivery') + ').'));
      }
      card.appendChild(banner);

      (ord.items || []).forEach(function (it) {
        var row = document.createElement('div');
        row.className = 'ut-item-row';

        var im = document.createElement('img');
        im.className = 'ut-item-img';
        im.src = resolveExactColorImage(it.handle, it.color, it.image);
        im.alt = it.title;

        var inf = document.createElement('div');
        inf.className = 'ut-item-info';
        var t = document.createElement('p');
        t.className = 'ut-item-title';
        t.textContent = it.title;
        var m = document.createElement('p');
        m.className = 'ut-item-meta';
        m.textContent = 'Color: ' + (it.color || 'Signature') + ' · Qty: ' + (it.qty || 1);
        inf.appendChild(t);
        inf.appendChild(m);

        var pr = document.createElement('div');
        pr.className = 'ut-item-price';
        pr.textContent = formatBDT((Number(it.priceNum) || 0) * (Number(it.qty) || 1));

        row.appendChild(im);
        row.appendChild(inf);
        row.appendChild(pr);
        card.appendChild(row);
      });

      var totRow = document.createElement('div');
      totRow.className = 'ut-total-row';
      var tl = document.createElement('span');
      tl.textContent = 'Total' + (ord.shippingFee ? ' (incl. Tk ' + ord.shippingFee + ' shipping)' : '');
      var tv = document.createElement('span');
      tv.textContent = ord.totalFormatted || formatBDT(ord.totalNum);
      totRow.appendChild(tl);
      totRow.appendChild(tv);
      card.appendChild(totRow);

      resultMount.appendChild(card);
    }

    function renderTrackingResult(query) {
      resultMount.textContent = '';
      var q = String(query || '').trim();
      if (!q) {
        var emptyErr = document.createElement('div');
        emptyErr.className = 'ut-err';
        emptyErr.textContent = 'Please enter your unique Order Tracking Number (for example: URB-482916).';
        resultMount.appendChild(emptyErr);
        return;
      }

      function renderLocalTrackingFallback() {
        var localOrd = lookupOrderByNumber(q);
        if (!localOrd) {
          var notFound = document.createElement('div');
          notFound.className = 'ut-err';
          notFound.textContent = 'No order found with tracking number "' + q.toUpperCase() + '". Please double-check the unique number from your order confirmation.';
          resultMount.appendChild(notFound);
          return;
        }
        renderOrderCardIntoMount(localOrd);
      }

      if (!hasDynamicBackend()) {
        renderLocalTrackingFallback();
        return;
      }

      // Query Central SQLite Production Server first (/api/orders/track), fallback to local cache if offline
      fetch('/api/orders/track?order_no=' + encodeURIComponent(q))
        .then(function (r) {
          if (!r.ok) throw new Error('not_on_server');
          return r.json();
        })
        .then(function (data) {
          if (data && data.ok && data.order) {
            var gdb = loadGlobalOrdersDB();
            gdb[data.order.orderNo] = data.order;
            saveGlobalOrdersDB(gdb);
            renderOrderCardIntoMount(data.order);
          } else {
            throw new Error('empty');
          }
        })
        .catch(renderLocalTrackingFallback);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      renderTrackingResult(inp.value);
    });

    box.appendChild(closeX);
    box.appendChild(kicker);
    box.appendChild(title);
    box.appendChild(sub);
    box.appendChild(form);
    if (recents.length) box.appendChild(recentWrap);
    box.appendChild(resultMount);
    trackOverlay.appendChild(box);

    trackOverlay.classList.add('open');
    document.documentElement.style.overflow = 'hidden';

    if (prefillOrderNo) {
      renderTrackingResult(prefillOrderNo);
    } else {
      setTimeout(function () { inp.focus(); }, 60);
    }
  }

  function initSmartVideoObserver() {
    if (!('IntersectionObserver' in window)) return;
    var vids = document.querySelectorAll('video');
    if (!vids.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (ent) {
        var v = ent.target;
        if (ent.isIntersecting) {
          if (v.muted && v.paused && (v.getAttribute('autoplay') !== null || v.getAttribute('data-smart-autoplay') === '1')) {
            if (v.preload === 'none') v.preload = 'metadata';
            v.play().catch(function () {});
          }
        } else if (!v.paused) {
          v.pause();
        }
      });
    }, { rootMargin: '250px 0px' });
    for (var i = 0; i < vids.length; i++) {
      io.observe(vids[i]);
    }
  }

  function initGlobalAccountBindings() {
    var fontLinks = document.querySelectorAll('link[data-u-font-async]');
    for (var fIdx = 0; fIdx < fontLinks.length; fIdx++) {
      if (fontLinks[fIdx].media !== 'all') fontLinks[fIdx].media = 'all';
    }
    syncHeaderAccountIcons();
    pullCloudAccountData();
    initSmartVideoObserver();

    window.addEventListener('storage', function (e) {
      if (e.key === SESSION_KEY || e.key === DB_KEY) {
        syncHeaderAccountIcons();
      }
    });
    window.addEventListener('pageshow', function (e) {
      if (e && e.persisted) {
        syncHeaderAccountIcons();
        pullCloudAccountData();
      }
    });

    // Delegated click handler for ORDER -> Find My Order across ALL URBAIN pages
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var orderTrigger = t.closest('a[href="#track-order"], [data-open-track-order]');
      if (orderTrigger) {
        e.preventDefault();
        e.stopPropagation();
        var pre = orderTrigger.getAttribute('data-order-no') || '';
        openTrackOrderModal(pre);
      }
    }, true);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (globalOverlay && globalOverlay.classList.contains('open')) closeLoginModal();
        if (trackOverlay && trackOverlay.classList.contains('open')) closeTrackOrderModal();
      }
    });

    // Auto-open Find My Order if URL has ?track=URB-...
    try {
      var params = new URLSearchParams(window.location.search);
      var trk = params.get('track');
      if (trk) {
        setTimeout(function () { openTrackOrderModal(trk); }, 120);
      }
    } catch (e) {}

    // Pre-warm signed timing challenge on page load
    if (hasDynamicBackend()) {
      fetchFormChallengeToken();
    }
  }

  window.urbainAccount = {
    isLoggedIn: function () { return !!getCurrentUser(); },
    getCurrentUser: getCurrentUser,
    getDisplayName: getDisplayName,
    getCombinedOrders: getUserCombinedOrders,
    updateProfile: updateProfile,
    recordOrder: recordOrder,
    persistConfirmedOrder: persistLocalOrderRecord,
    submitOrder: submitOrder,
    lookupOrder: lookupOrderByNumber,
    openTrackOrderModal: openTrackOrderModal,
    closeTrackOrderModal: closeTrackOrderModal,
    resolveExactColorImage: resolveExactColorImage,
    requestAuthOTP: requestAuthOTP,
    requestPhoneOTP: requestPhoneOTP,
    requestEmailOTP: requestEmailOTP,
    verifyAuthOTP: verifyAuthOTP,
    verifyEmailOTP: verifyEmailOTP,
    applyCloudUserToLocal: applyCloudUserToLocal,
    startWebOtpListener: startWebOtpListener,
    logout: logoutUser,
    deleteAccount: deleteCurrentAccount,
    openLoginModal: openLoginModal,
    closeLoginModal: closeLoginModal,
    handleAccountIconClick: handleAccountIconClick,
    mountSplitAuthWidget: mountSplitAuthWidget,
    districtsMap: BD_DISTRICTS_AREAS,
    apiFetch: apiFetch,
    fetchFormChallengeToken: fetchFormChallengeToken,
    generateClientRequestId: generateClientRequestId,
    getSecurityTokensAsync: getSecurityTokensAsync,
    normalizeBDPhoneDigits: normalizeBDPhoneDigits,
    formatDisplayPhone: formatDisplayPhone,
    formatBDT: formatBDT,
    senderEmail: SENDER_EMAIL
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGlobalAccountBindings);
  } else {
    initGlobalAccountBindings();
  }
})();
