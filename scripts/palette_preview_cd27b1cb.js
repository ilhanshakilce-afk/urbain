    (function () {
      var PALETTES = [
        { id: 1, name: "Heritage Forest", sub: "Current Signature · Bottega & Mulberry", primary: "#182B1F", deep: "#122118", accent: "#CABB9F", accentStrong: "#8B7355", canvas: "#F5F4F0", ink: "#161718" },
        { id: 2, name: "Parisian Espresso", sub: "Roasted Cacao & Brushed Brass · Hermès / Polène", primary: "#2C1D16", deep: "#1D130E", accent: "#C89D66", accentStrong: "#9A6E3A", canvas: "#F7F3EE", ink: "#1A1614" },
        { id: 3, name: "Savile Oxblood", sub: "Deep Oxblood & Antique Gold · Cartier Bridle", primary: "#4A171E", deep: "#2E0D12", accent: "#D4AF6A", accentStrong: "#9E7836", canvas: "#F8F5F2", ink: "#1C1718" },
        { id: 4, name: "Milanese Noir", sub: "Jet Obsidian & Travertine · Prada / YSL Minimal", primary: "#161617", deep: "#0C0C0D", accent: "#C2B7A8", accentStrong: "#7A7064", canvas: "#F4F3F1", ink: "#141414" },
        { id: 5, name: "Midnight & Cognac", sub: "Executive Navy & Saddle Tan · Ralph Lauren Club", primary: "#142238", deep: "#0C1626", accent: "#C88A55", accentStrong: "#9B6232", canvas: "#F4F6F9", ink: "#151A22" },
        { id: 6, name: "Tuscan Olive", sub: "Quiet Luxury Moss & Raw Linen · Loro Piana", primary: "#2F3A28", deep: "#1E2619", accent: "#CEBA9B", accentStrong: "#857356", canvas: "#F6F4EE", ink: "#1D201B" },
        { id: 7, name: "Slate & Copper", sub: "Gunmetal Iron & Burnished Patina · Berluti", primary: "#26292E", deep: "#17191D", accent: "#C68357", accentStrong: "#985B34", canvas: "#F3F2F0", ink: "#17181A" },
        { id: 8, name: "Bordeaux Muse", sub: "Velvet Merlot & Rose Champagne · Celine", primary: "#3D1A24", deep: "#260F16", accent: "#DFBEB0", accentStrong: "#996F5F", canvas: "#F9F6F4", ink: "#1E1719" },
        { id: 9, name: "Nordic Pine", sub: "Fjord Teal-Pine & Brushed Silver · Scandi Luxury", primary: "#1B302B", deep: "#101E1B", accent: "#BCC5CC", accentStrong: "#647480", canvas: "#F2F5F5", ink: "#141918" },
        { id: 10, name: "Sahara Umber", sub: "Artisanal Bark & Desert Ochre · Loewe Earth", primary: "#463C33", deep: "#29231D", accent: "#D1B084", accentStrong: "#8F6E43", canvas: "#F7F5F0", ink: "#1F1C19" },
        { id: 11, name: "Royal Emerald", sub: "Deep Malachite & Vermeil Gold · Mayfair", primary: "#0E3B2E", deep: "#08241C", accent: "#D9B648", accentStrong: "#997B1E", canvas: "#F5F7F4", ink: "#121A17" },
        { id: 12, name: "Smoked Aubergine", sub: "Night Plum & Warm Greige · The Row Editorial", primary: "#31252E", deep: "#1F171D", accent: "#CBBDB2", accentStrong: "#827165", canvas: "#F6F4F3", ink: "#1A1719" },
        { id: 13, name: "Havana Tobacco", sub: "Dark Mahogany & Old Brass · Vintage Trunk", primary: "#3B2618", deep: "#24160D", accent: "#C9AA6E", accentStrong: "#8C6F39", canvas: "#F6F2EB", ink: "#1C1612" },
        { id: 14, name: "Prussian Petrol", sub: "Deep Baltic & Pale Gold · Executive Carry", primary: "#15323C", deep: "#0C1F26", accent: "#D4BE8E", accentStrong: "#8B7648", canvas: "#F3F6F7", ink: "#141C1F" },
        { id: 15, name: "Saddle Limestone", sub: "Light Gallery Stone & Rich Saddle · Jacquemus", primary: "#26221E", deep: "#181512", accent: "#B87D4B", accentStrong: "#8C582C", canvas: "#FAF7F2", ink: "#181614" }
      ];

      var CONCEPTS = [
        { idx: 0,  nav: "split",    header: "white", surface: "white",  hero: "split",     grid: "boutique", card: "minimal", font: "sans",   btn: "sharp" },
        { idx: 1,  nav: "stacked",  header: "cream", surface: "tinted", hero: "editorial", grid: "lookbook", card: "framed",  font: "serif",  btn: "sharp" },
        { idx: 3,  nav: "floating", header: "dark",  surface: "white",  hero: "cinematic", grid: "boutique", card: "framed",  font: "sans",   btn: "sharp" },
        { idx: 2,  nav: "stacked",  header: "white", surface: "tinted", hero: "editorial", grid: "lookbook", card: "framed",  font: "cinzel", btn: "sharp" },
        { idx: 5,  nav: "floating", header: "cream", surface: "tinted", hero: "split",     grid: "boutique", card: "mat",     font: "serif",  btn: "pill"  },
        { idx: 4,  nav: "split",    header: "dark",  surface: "white",  hero: "cinematic", grid: "boutique", card: "framed",  font: "serif",  btn: "sharp" }
      ];

      var state = {
        idx: 11,
        concept: -1,
        nav: "floating",
        header: "cream",
        hero: "cinematic",
        surface: "tinted",
        grid: "lookbook",
        card: "minimal",
        font: "serif",
        btn: "sharp"
      };

      var root = document.documentElement;

      function syncControlChips() {
        ["nav", "header", "hero", "surface", "grid", "card", "font", "btn"].forEach(function (group) {
          document.querySelectorAll('.ctrl-chip[data-ctrl="' + group + '"]').forEach(function (c) {
            c.classList.toggle("active", c.getAttribute("data-val") === state[group]);
          });
        });
        document.querySelectorAll(".concept-btn").forEach(function (b) {
          b.classList.toggle("active", Number(b.getAttribute("data-concept")) === state.concept);
        });
      }

      function applyDesignState() {
        var p = PALETTES[state.idx];
        root.style.setProperty("--p-primary", p.primary);
        root.style.setProperty("--p-deep", p.deep);
        root.style.setProperty("--p-accent", p.accent);
        root.style.setProperty("--p-accent-strong", p.accentStrong);
        root.style.setProperty("--p-canvas", p.canvas);
        root.style.setProperty("--p-ink", p.ink);
        root.style.setProperty("--p-surface", state.surface === "tinted" ? p.canvas : "#FFFFFF");

        if (state.header === "dark") {
          root.style.setProperty("--p-header-bg", p.deep);
          root.style.setProperty("--p-header-ink", "#FFFFFF");
        } else if (state.header === "cream") {
          root.style.setProperty("--p-header-bg", p.canvas);
          root.style.setProperty("--p-header-ink", p.ink);
        } else {
          root.style.setProperty("--p-header-bg", "#FFFFFF");
          root.style.setProperty("--p-header-ink", p.ink);
        }

        if (state.font === "serif") {
          root.style.setProperty("--p-heading-font", '"Cormorant Garamond", Georgia, serif');
        } else if (state.font === "cinzel") {
          root.style.setProperty("--p-heading-font", '"Cinzel", Georgia, serif');
        } else {
          root.style.setProperty("--p-heading-font", '"Plus Jakarta Sans", sans-serif');
        }

        root.style.setProperty("--p-btn-radius", state.btn === "pill" ? "999px" : "3px");

        // Header Architecture
        var hw = document.getElementById("sim-header-wrap");
        hw.classList.remove("nav-stacked", "nav-floating");
        if (state.nav === "stacked") hw.classList.add("nav-stacked");
        if (state.nav === "floating") hw.classList.add("nav-floating");

        // Hero Architecture
        var hero = document.getElementById("sim-hero");
        hero.classList.remove("hero-editorial", "hero-cinematic");
        if (state.hero === "editorial") hero.classList.add("hero-editorial");
        if (state.hero === "cinematic") hero.classList.add("hero-cinematic");

        // Grid Layout
        var grid = document.getElementById("sim-product-cards");
        grid.classList.toggle("grid-lookbook", state.grid === "lookbook");

        // Card Framing
        document.querySelectorAll("#sim-product-cards .sim-card").forEach(function (c) {
          c.classList.remove("card-framed", "card-mat");
          if (state.card === "framed") c.classList.add("card-framed");
          if (state.card === "mat") c.classList.add("card-mat");
        });

        // Update Top Dock Labels & Active Pill
        document.getElementById("dock-active-badge").textContent = "#" + String(p.id).padStart(2, "0") + " ACTIVE";
        document.getElementById("dock-active-name").textContent = p.name + " — " + p.sub;

        document.querySelectorAll(".pal-pill").forEach(function (el, i) {
          el.classList.toggle("active", i === state.idx);
        });

        syncControlChips();

        // Render Click-to-Copy Hex Strip
        var hexWrap = document.getElementById("active-hex-strip");
        hexWrap.textContent = "";
        [
          ["Primary", p.primary],
          ["Footer", p.deep],
          ["Accent", p.accent],
          ["Canvas", p.canvas]
        ].forEach(function (pair) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "hex-badge";
          b.title = "Click to copy " + pair[1];
          var dot = document.createElement("span");
          dot.className = "hex-dot";
          dot.style.background = pair[1];
          var txt = document.createElement("span");
          txt.textContent = pair[0] + " " + pair[1];
          b.appendChild(dot);
          b.appendChild(txt);
          b.onclick = function () {
            if (navigator.clipboard) navigator.clipboard.writeText(pair[1]);
            txt.textContent = "Copied " + pair[1] + " ✓";
            setTimeout(function () { txt.textContent = pair[0] + " " + pair[1]; }, 1400);
          };
          hexWrap.appendChild(b);
        });
      }

      // Build Top 15 Palette Selector Pills
      var row = document.getElementById("dock-palettes-row");
      PALETTES.forEach(function (p, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "pal-pill" + (idx === 0 ? " active" : "");
        btn.onclick = function () {
          state.idx = idx;
          state.concept = -1;
          setViewMode("live");
          applyDesignState();
        };

        var bars = document.createElement("div");
        bars.className = "pal-mini-bars";
        [p.primary, p.deep, p.accent, p.canvas].forEach(function (hx) {
          var s = document.createElement("span");
          s.style.background = hx;
          bars.appendChild(s);
        });

        var num = document.createElement("span");
        num.className = "pal-pill-num";
        num.textContent = "#" + String(p.id).padStart(2, "0");

        var nm = document.createElement("span");
        nm.className = "pal-pill-name";
        nm.textContent = p.name;

        btn.appendChild(bars);
        btn.appendChild(num);
        btn.appendChild(nm);
        row.appendChild(btn);
      });

      // Build All-15 Side-by-Side Comparison Cards
      var gridWrap = document.getElementById("all-grid-cards");
      PALETTES.forEach(function (p, idx) {
        var card = document.createElement("div");
        card.className = "compare-card";

        var sw = document.createElement("div");
        sw.className = "compare-swatches";
        [
          [p.primary, "#FFF"],
          [p.deep, "#FFF"],
          [p.accent, "#111"],
          [p.canvas, "#111"],
          [p.ink, "#FFF"]
        ].forEach(function (pair) {
          var c = document.createElement("div");
          c.style.background = pair[0];
          c.style.color = pair[1];
          c.textContent = pair[0];
          sw.appendChild(c);
        });

        var body = document.createElement("div");
        body.className = "compare-body";

        var top = document.createElement("div");
        var h3 = document.createElement("h3");
        h3.style.cssText = "margin:0 0 4px 0; font-size:1.08rem; color:#111;";
        h3.textContent = "#" + String(p.id).padStart(2, "0") + " · " + p.name;
        var sub = document.createElement("p");
        sub.style.cssText = "margin:0; font-size:0.82rem; color:#666;";
        sub.textContent = p.sub;
        top.appendChild(h3);
        top.appendChild(sub);

        var miniSample = document.createElement("div");
        miniSample.style.cssText = "padding:14px; border-radius:6px; display:flex; align-items:center; justify-content:space-between; background:" + p.deep + "; color:#FFF;";
        var mBrand = document.createElement("span");
        mBrand.style.cssText = "font-weight:800; letter-spacing:0.2em; font-size:0.85rem;";
        mBrand.textContent = "URBAIN";
        var mAccent = document.createElement("span");
        mAccent.style.cssText = "font-size:0.74rem; font-weight:700; letter-spacing:0.1em; color:" + p.accent + ";";
        mAccent.textContent = "ATELIER EDITION";
        miniSample.appendChild(mBrand);
        miniSample.appendChild(mAccent);

        var tryBtn = document.createElement("button");
        tryBtn.type = "button";
        tryBtn.style.cssText = "width:100%; height:40px; border:none; border-radius:5px; font-family:inherit; font-size:0.8rem; font-weight:700; cursor:pointer; background:" + p.primary + "; color:#FFF;";
        tryBtn.textContent = "Preview #" + String(p.id).padStart(2, "0") + " Full Page →";
        tryBtn.onclick = function () {
          state.idx = idx;
          state.concept = -1;
          setViewMode("live");
          applyDesignState();
          window.scrollTo({ top: 0, behavior: "smooth" });
        };

        body.appendChild(top);
        body.appendChild(miniSample);
        body.appendChild(tryBtn);
        card.appendChild(sw);
        card.appendChild(body);
        gridWrap.appendChild(card);
      });

      // 1-Click Concept Preset Buttons
      document.querySelectorAll(".concept-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var cIdx = Number(btn.getAttribute("data-concept"));
          var preset = CONCEPTS[cIdx];
          if (!preset) return;
          state.concept = cIdx;
          state.idx = preset.idx;
          state.nav = preset.nav;
          state.header = preset.header;
          state.hero = preset.hero;
          state.surface = preset.surface;
          state.grid = preset.grid;
          state.card = preset.card;
          state.font = preset.font;
          state.btn = preset.btn;
          setViewMode("live");
          applyDesignState();
        });
      });

      // Individual Style Control Chips
      document.querySelectorAll(".ctrl-chip").forEach(function (chip) {
        chip.addEventListener("click", function () {
          var group = chip.getAttribute("data-ctrl");
          var val = chip.getAttribute("data-val");
          state[group] = val;
          state.concept = -1;
          applyDesignState();
        });
      });

      function setViewMode(mode) {
        var isLive = mode === "live";
        document.getElementById("live-storefront-view").style.display = isLive ? "block" : "none";
        document.getElementById("all-grid-view").style.display = isLive ? "none" : "block";
        document.getElementById("btn-mode-live").classList.toggle("active", isLive);
        document.getElementById("btn-mode-grid").classList.toggle("active", !isLive);
      }

      document.getElementById("btn-mode-live").onclick = function () { setViewMode("live"); };
      document.getElementById("btn-mode-grid").onclick = function () { setViewMode("grid"); };

      var dock = document.getElementById("studio-dock");
      var toggleBtn = document.getElementById("btn-toggle-dock");
      toggleBtn.onclick = function () {
        var min = dock.classList.toggle("minimized");
        toggleBtn.textContent = min ? "Expand Studio ▾" : "Minimize ▴";
      };

      applyDesignState();
    })();
  
