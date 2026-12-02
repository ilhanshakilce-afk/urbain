/* ==========================================================================
   URBAIN — Bespoke Product Page Controller (urbain_product_page.js)
   Drives:
     1. Flush 2-Column Editorial Folder Photo Grid + Fullscreen Lightbox
     2. Sticky Right Atelier Panel (Large Title/Price, Exact Color Swatches,
        Optional Monogramming, Add to Cart, Structured Specs & Accordions)
     3. Product-Matched Large Atelier Video Reels ("In Motion")
     4. Smart Category-Aware Related Items Draggable Carousel (Gent, Muse & Accessories)
     5. Bottom 4-Tile Category Discovery Strip
   ========================================================================== */
(function () {
  'use strict';

  // Exact visually verified color variants & photo indices for all 19 products
  var COLOR_MAP = {
    'backpack': [
      { key: 'black', label: 'Obsidian Black', hex: '#1C1D1F', firstIdx: 0 },
      { key: 'brown', label: 'Chestnut Brown', hex: '#6B442A', firstIdx: 1 }
    ],
    'nubuck-urban-exclusive': [
      { key: 'brown', label: 'Nubuck Espresso Brown', hex: '#6B442A', firstIdx: 0 }
    ],
    'nubuck-backpack': [
      { key: 'brown', label: 'Nubuck Saddle Brown', hex: '#6B442A', firstIdx: 0 },
      { key: 'black', label: 'Nubuck Velvet Black', hex: '#1C1D1F', firstIdx: 1 }
    ],
    'metro': [
      { key: 'brown', label: 'Saddle Brown', hex: '#7B4B2A', firstIdx: 0 },
      { key: 'black', label: 'Midnight Black', hex: '#1C1D1F', firstIdx: 1 }
    ],
    'crest-pouch': [
      { key: 'brown', label: 'Nubuck Chestnut', hex: '#6B442A', firstIdx: 0 },
      { key: 'black', label: 'Nubuck Black', hex: '#1C1D1F', firstIdx: 3 }
    ],
    'horizon-clutch': [
      { key: 'black', label: 'Nubuck Black', hex: '#1C1D1F', firstIdx: 0 },
      { key: 'brown', label: 'Nubuck Chestnut', hex: '#6B442A', firstIdx: 1 }
    ],
    'executive': [
      { key: 'black', label: 'Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
    ],
    'urban-exclusive': [
      { key: 'black', label: 'Matte Black / Signature Accent', hex: '#1C1D1F', firstIdx: 0 }
    ],
    'ceo': [
      { key: 'brown', label: 'Cognac Brown', hex: '#7B4B2A', firstIdx: 0 },
      { key: 'black', label: 'Jet Black', hex: '#1C1D1F', firstIdx: 1 }
    ],
    'satchel': [
      { key: 'black', label: 'Black / Sunset Contrast', hex: '#1C1D1F', firstIdx: 0 }
    ],
    'metro-vault': [
      { key: 'black', label: 'Jet Black', hex: '#1C1D1F', firstIdx: 0 }
    ],
    'dopp-kit': [
      { key: 'black', label: 'Pebbled Black', hex: '#1C1D1F', firstIdx: 0 }
    ],
    'sunglass-holder': [
      { key: 'black', label: 'Dark Espresso Saddle', hex: '#2A1E1A', firstIdx: 0 }
    ],
    'fanny-pack': [
      { key: 'black', label: 'Obsidian Black', hex: '#1C1D1F', firstIdx: 0 },
      { key: 'brown', label: 'Rich Mahogany Brown', hex: '#6B442A', firstIdx: 1 }
    ],
    'stash': [
      { key: 'dark', label: 'Forest Obsidian & Brass', hex: '#1D3329', firstIdx: 0 },
      { key: 'brown', label: 'Saddle Brown & Brass', hex: '#6B442A', firstIdx: 1 }
    ],
    'victoria': [
      { key: 'black', label: 'Structured Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
    ],
    'belle': [
      { key: 'black', label: 'Saffiano Onyx Black', hex: '#1C1D1F', firstIdx: 0 }
    ],
    'amara': [
      { key: 'black', label: 'Raven Black', hex: '#1C1D1F', firstIdx: 0 },
      { key: 'brown', label: 'Chestnut Brown', hex: '#5C3A2E', firstIdx: 5 }
    ],
    'velora': [
      { key: 'black', label: 'Onyx Black', hex: '#1C1D1F', firstIdx: 0 },
      { key: 'brown', label: 'Chestnut Brown', hex: '#6B442A', firstIdx: 1 }
    ]
  };

  // Curated luxury editorial copy & architectural specs for all 19 URBAIN pieces
  var EDITORIAL_SPECS = {
    'backpack': {
      badge: 'BESTSELLER · GENT BAGPACK',
      categoryGroup: 'bagpack',
      pills: ['Fits 15.6″ Laptop', 'Cow-Milled Leather', 'Breathable Padded Back'],
      lead: 'Designed for days that move seamlessly between the boardroom, university, and weekend travel, the URBAIN Bagpack delivers generous capacity inside a clean, composed architectural silhouette.',
      sublead: 'Crafted from substantial cow-milled full-grain leather, its naturally tumbled grain develops a deeper character over years of daily carry while keeping laptops, documents, and daily essentials effortlessly organized.',
      headline: 'Built for Daily Commutes & Short Journeys',
      specs: [
        ['Dimensions', '11″ Width × 17″ Height × 5.5″ Depth'],
        ['Body Material', '100% Full-Grain Cow-Milled Leather'],
        ['Device Fit', 'Dedicated Padded Sleeve up to 15.6″ Laptop'],
        ['Exterior Layout', 'Front Zippered Pocket + Dual Side Slip Pockets'],
        ['Carry Comfort', 'Breathable Mesh Back Panel & Reinforced Straps']
      ],
      bullets: [
        ['Effortless Organization', 'Spacious main compartment houses laptops, chargers, folios, and travel essentials without losing shape.'],
        ['All-Day Ergonomics', 'Cushioned adjustable shoulder straps and ventilated back padding distribute weight evenly.'],
        ['Enduring Hardware', 'Finished with heavy-duty polished metal zippers and reinforced stress-point stitching.']
      ]
    },
    'nubuck-urban-exclusive': {
      badge: 'LIMITED EDITION · NUBUCK SERIES',
      categoryGroup: 'professionals',
      pills: ['Fits 16″ MacBook Pro', 'Top-Grain Nubuck', 'Detachable Strap'],
      lead: 'A tactile evolution of our signature executive silhouette, the NUBUCK URBAN EXCLUSIVE pairs velvety top-grain nubuck leather with crisp architectural structure and our unmistakable contrast accent.',
      sublead: 'Engineered to carry deadlines, contracts, and a 16″ MacBook Pro with quiet authority—moving effortlessly from formal meetings to evening engagements.',
      headline: 'Velvet-Touch Nubuck Meets Executive Precision',
      specs: [
        ['Dimensions', '16.3″ Width × 11.6″ Height × 2.6″ Depth'],
        ['Body Material', 'Velvet-Buffed Top-Grain Nubuck Leather'],
        ['Laptop Fit', 'Padded Compartment up to 16″ MacBook Pro'],
        ['Carry Modes', 'Rolled Leather Top Handles + Detachable Shoulder Strap'],
        ['Design Accent', 'Signature Contrast Front Horizon Strip']
      ],
      bullets: [
        ['Tactile Nubuck Finish', 'Soft, suede-like top-grain surface with robust full-grain structural strength underneath.'],
        ['Executive Interior', 'Dedicated sleeves for laptop, tablet, pens, cables, and A4 legal documents.'],
        ['Balanced Silhouette', 'Slim 2.6″ profile stays sharp and upright beside your desk or boardroom chair.']
      ]
    },
    'nubuck-backpack': {
      badge: 'PREMIUM EDITION · NUBUCK SERIES',
      categoryGroup: 'bagpack',
      pills: ['Fits 15.6″ Laptop', 'Premium Nubuck Leather', 'Dual Finish Options'],
      lead: 'Your most-loved URBAIN silhouette, elevated in rich, velvety Nubuck top-grain leather. The NUBUCK BAGPACK brings tactile warmth and unmistakable presence to everyday carry.',
      sublead: 'Built with a spacious laptop-ready interior, quick-access front zip pocket, and side bottle/umbrella holsters for workdays, creative studios, and weekend getaways.',
      headline: 'Our Iconic Commuter Form in Rich Nubuck',
      specs: [
        ['Dimensions', '11″ Width × 17″ Height × 5.5″ Depth'],
        ['Body Material', '100% Top-Grain Buffed Nubuck Leather'],
        ['Device Fit', 'Padded Compartment up to 15.6″ Laptop'],
        ['Pockets', 'Front Zip Organizer + Dual Side Pockets'],
        ['Hardware', 'Brushed Antiqued Metal Zippers & Buckles']
      ],
      bullets: [
        ['Signature Nubuck Hand-Feel', 'Supple matte texture that catches natural light beautifully up close.'],
        ['Structured Capacity', 'Holds laptop, notebooks, tech pouch, and light outerwear with ease.'],
        ['Commute-Ready Comfort', 'Padded ergonomic shoulder straps built for extended daily wear.']
      ]
    },
    'metro': {
      badge: 'EXECUTIVE BRIEFCASE · PROFESSIONALS',
      categoryGroup: 'professionals',
      pills: ['Fits 16″ Laptop', '17″ × 11″ Executive Scale', 'Dual Buckle Straps'],
      lead: 'Meet the Metro—the definitive heritage-inspired briefcase tailored for modern leadership. Framed by twin vertical buckle straps, it blends classic attaché authority with contemporary utility.',
      sublead: 'Generously proportioned at 17″ wide, it houses up to a 16″ laptop alongside files, folios, and daily executive essentials.',
      headline: 'Heritage Buckle Architecture for Modern Leaders',
      specs: [
        ['Dimensions', '17″ Length × 11″ Height × 3.5″ Depth'],
        ['Body Material', 'Full-Grain Drum-Dyed Milled Cowhide'],
        ['Laptop Fit', 'Padded Sleeve Fits Laptop up to 16″'],
        ['Carry System', 'Cushioned Top Handle Grip + Cross-Body Strap'],
        ['Closure', 'Full Top Zip + Twin Front Buckle Straps']
      ],
      bullets: [
        ['Commanding Presence', 'Twin vertical strap detailing delivers timeless Savile-Row-inspired character.'],
        ['16″ Tech Protection', 'Cushioned internal divider keeps your laptop separated from chargers and paperwork.'],
        ['Travel Ready', 'Comfortable wrap-around top handle and detachable shoulder strap for airport commutes.']
      ]
    },
    'crest-pouch': {
      badge: 'ARTISAN ACCESSORY · NUBUCK SERIES',
      categoryGroup: 'accessories',
      pills: ['10″ × 6.5″ × 2″', 'Top-Grain Nubuck', 'Detachable Wristlet'],
      lead: 'Some accessories simply carry your things—others elevate how you carry yourself. Crafted from rich top-grain Nubuck leather, the Crest Pouch keeps your everyday essentials composed in one sleek hand-carry piece.',
      sublead: 'Sized thoughtfully for phones, passports, wallets, keys, chargers, and grooming essentials without unnecessary bulk.',
      headline: 'Compact Hand-Carry Crafted in Top-Grain Nubuck',
      specs: [
        ['Dimensions', '10″ Width × 6.5″ Height × 2″ Depth'],
        ['Body Material', 'Top-Grain Nubuck Leather'],
        ['Carry Strap', 'Detachable Leather Wristlet Loop'],
        ['Interior', 'Full-Lined Main Chamber + Internal Slip Pocket'],
        ['Hardware', 'Solid Antiqued Brass Zip & Clasp']
      ],
      bullets: [
        ['Refined Minimalist Carry', 'Ideal for coffee runs, evening dinners, business travel, or organizing inside a larger briefcase.'],
        ['Tactile Nubuck Grain', 'Velvety matte leather exterior paired with smooth protective interior lining.'],
        ['Secure Brass Closure', 'Smooth-gliding metal zipper with leather pull tab and wrist strap.']
      ]
    },
    'horizon-clutch': {
      badge: 'TABLET & PORTFOLIO CLUTCH · NUBUCK',
      categoryGroup: 'accessories',
      pills: ['12″ × 8″ × 2.5″', 'Fits iPad / Tablet', 'Hand-Strap Grip'],
      lead: 'Still carrying an oversized bag just for your iPad and daily essentials? The HORIZON Clutch delivers executive organization inside a sleek, architectural hand-held silhouette.',
      sublead: 'Finished in premium Nubuck leather with an ergonomic front hand-strap, it comfortably houses a tablet/iPad, wallet, phone, cables, and notebook.',
      headline: 'Sleek Outside, Surprisingly Spacious Inside',
      specs: [
        ['Dimensions', '12″ Width × 8″ Height × 2.5″ Depth'],
        ['Body Material', 'Premium Top-Grain Nubuck Leather'],
        ['Device Fit', 'Fits iPad / Tablet up to 11″ + Accessories'],
        ['Carry Feature', 'Integrated Front Hand-Grip Strap + Wristlet'],
        ['Hardware', 'Polished Brass Zipper & Reinforced Stitching']
      ],
      bullets: [
        ['Effortless Hand-Grip', 'Slide your hand under the tailored front strap for secure, natural walk-in-meeting poise.'],
        ['Smart Gusset Depth', '2.5″ expandable base holds chargers, power bank, and wallet without bulging.'],
        ['Day-to-Evening Versatility', 'Transitions seamlessly from boardroom portfolio to smart casual evening carry.']
      ]
    },
    'executive': {
      badge: 'FLAGSHIP BRIEFCASE · PROFESSIONALS',
      categoryGroup: 'professionals',
      pills: ['Fits 16″ Laptop', '17″ × 11″ Scale', 'Minimalist Silhouette'],
      lead: 'Meet the Executive Briefcase—an understated statement of modern authority. Sculpted with clean, uninterrupted lines in rich full-grain leather, it lets pure craftsmanship speak for itself.',
      sublead: 'Engineered with a generous 17″ span to protect up to a 16″ laptop alongside contracts, folios, and daily business instruments.',
      headline: 'Pure Architectural Lines, Zero Visual Noise',
      specs: [
        ['Dimensions', '17″ Length × 11″ Height × 3″ Depth'],
        ['Body Material', 'Full-Grain Drum-Dyed Smooth Leather'],
        ['Laptop Fit', 'Dedicated Padded Compartment up to 16″'],
        ['Carry Options', 'Structured Rolled Handles + Detachable Shoulder Strap'],
        ['Hardware', 'Gunmetal / Polished Steel Zippers & D-Rings']
      ],
      bullets: [
        ['Structured Poise', 'Reinforced gussets allow the briefcase to maintain its crisp silhouette year after year.'],
        ['16″ Workstation Ready', 'Ample interior room for laptop, charger brick, leather planner, and documents.'],
        ['Bespoke Detailing', 'Subtle embossed URBAIN emblem and hand-finished leather edges.']
      ]
    },
    'urban-exclusive': {
      badge: 'BESTSELLER · SIGNATURE BRIEFCASE',
      categoryGroup: 'professionals',
      pills: ['Fits 16″ MacBook Pro', '16.3″ × 11.6″ × 2.6″', 'Saffiano-Grained Leather'],
      lead: 'Our signature metropolitan briefcase. The Urban Exclusive pairs structured, scratch-resistant grained leather with URBAIN’s iconic contrasting horizon accent between the handles.',
      sublead: 'Tailored around a padded 16″ MacBook Pro compartment, it delivers sharp boardroom precision in a slim, agile silhouette.',
      headline: 'Distinctive Metropolitan Tailoring',
      specs: [
        ['Dimensions', '16.3″ Length × 11.6″ Height × 2.6″ Depth'],
        ['Body Material', 'Cross-Grained Saffiano Cowhide Leather'],
        ['Laptop Fit', 'Padded Compartment for 16″ MacBook Pro'],
        ['Design Feature', 'Signature Sunset-Orange Contrast Horizon Detail'],
        ['Carry System', 'Dual Top Handles + Adjustable Cross-Body Strap']
      ],
      bullets: [
        ['Scratch & Weather Resilient', 'Textured Saffiano leather resists scuffs and keeps a crisp executive finish.'],
        ['Slim Yet Capable', 'Holds a 16″ laptop, legal documents, charger, and pens without bulk.'],
        ['Instant Recognition', 'Subtle contrast leather trim sets your carry apart in every room.']
      ]
    },
    'ceo': {
      badge: 'SIGNATURE BRIEFCASE · PROFESSIONALS',
      categoryGroup: 'professionals',
      pills: ['Fits 15.6″ Laptop', '16″ × 11″ Profile', 'Front Quick-Slip Pockets'],
      lead: 'Crafted for founders, directors, and decision-makers, The CEO embodies quiet luxury and decisive organization. Dual vertical seam pockets on the front keep boarding passes and phones within instant reach.',
      sublead: 'Handcrafted from supple drum-dyed full-grain leather that develops a distinguished patina with every year of leadership.',
      headline: 'Tailored Authority for Everyday Leadership',
      specs: [
        ['Dimensions', '16″ Length × 11″ Height × 2.8″ Depth'],
        ['Body Material', '100% Full-Grain Drum-Dyed Cowhide'],
        ['Laptop Fit', 'Padded Sleeve Fits up to 15.6″ Laptop'],
        ['Exterior Access', 'Dual Tailored Front Slip Compartments'],
        ['Carry Modes', 'Hand-Stitched Top Handles + Shoulder Strap']
      ],
      bullets: [
        ['Quick-Access Front Panel', 'Slide your phone, passport, or notebook in and out without opening the main zip.'],
        ['Featherlight Executive Profile', 'Streamlined silhouette glides effortlessly from car to conference table.'],
        ['Two Classic Finishes', 'Available in rich Cognac Brown and timeless Jet Black.']
      ]
    },
    'satchel': {
      badge: 'CROSS-BODY SLING · ACCESSORIES',
      categoryGroup: 'accessories',
      pills: ['8″ L × 4.5″ H', 'Premium Saffiano Leather', 'Cross-Body Strap'],
      lead: 'Meet the Satchel—the perfectly proportioned compact cross-body designed for smart, hands-free urban movement. Inspired by contemporary city utility, it keeps your essentials secure against the body.',
      sublead: 'Crafted from structured Saffiano leather with a bold contrasting horizon accent and wide woven adjustable shoulder strap.',
      headline: 'Perfectly Proportioned & Smartly Designed',
      specs: [
        ['Dimensions', '8″ Length × 4.5″ Height × 2.2″ Depth'],
        ['Body Material', 'Premium Cross-Grain Saffiano Leather'],
        ['Design Feature', 'Contrasting Sunset Accent Strip on Front Panel'],
        ['Strap', 'Wide Heavy-Duty Adjustable Cross-Body Webbing'],
        ['Hardware', 'Polished Gunmetal Zippers & Clasp']
      ],
      bullets: [
        ['Effortless Hands-Free Carry', 'Wear across the chest or on the shoulder for travel, errands, and city walks.'],
        ['Essential Organization', 'Roomy main zip chamber + front slip pocket for phone, wallet, keys, and earbuds.'],
        ['Durable Saffiano Grain', 'Maintains its crisp rectangular structure and resists daily scratches.']
      ]
    },
    'metro-vault': {
      badge: 'EXECUTIVE PORTFOLIO · PROFESSIONALS',
      categoryGroup: 'professionals',
      pills: ['Fits 16″ Laptop', '16″ × 11″ Scale', 'Front Zippered Vault'],
      lead: 'Where executive poise meets contemporary practicality. The Metro Vault features a clean, sculpted leather body paired with an asymmetric front zippered pocket for rapid access on the move.',
      sublead: 'Sized at 16″ × 11″ to house up to a 16″ laptop, documents, and daily tech accessories in complete security.',
      headline: 'Streamlined Protection for Modern Workdays',
      specs: [
        ['Dimensions', '16″ Length × 11″ Height × 2.8″ Depth'],
        ['Body Material', 'Full-Grain Milled Cowhide Leather'],
        ['Laptop Fit', 'Padded Compartment up to 16″ Laptop'],
        ['Front Storage', 'Full-Width Zippered Document & Phone Pocket'],
        ['Carry System', 'Reinforced Tab Handles + Detachable Strap']
      ],
      bullets: [
        ['Secure Vault Compartment', 'Dedicated padded laptop sleeve shields your device from daily impact.'],
        ['Architectural Handle Tabs', 'Cross-stitched leather handle anchors built for heavy daily loads.'],
        ['Understated Matte Black', 'Pairs effortlessly with tailored suits and smart business-casual attire.']
      ]
    },
    'dopp-kit': {
      badge: 'BESTSELLER · TRAVEL ACCESSORY',
      categoryGroup: 'accessories',
      pills: ['8″ L × 4.5″ H', 'Milled Cowhide Leather', 'Side Grab Handle'],
      lead: 'Elevate every overnight trip and gym session with the URBAIN Dopp Kit. Handcrafted from supple pebbled cowhide leather, this structured wash bag keeps grooming, fragrance, and travel essentials impeccably organized.',
      sublead: 'Designed with a wide-opening brass zipper, protective wipe-clean interior lining, and a sturdy leather side grab handle.',
      headline: 'First-Class Grooming & Travel Organization',
      specs: [
        ['Dimensions', '8″ Length × 4.5″ Height × 4″ Depth'],
        ['Body Material', '100% Full-Grain Pebbled Cowhide Leather'],
        ['Lining', 'Water-Resistant Easy-Clean Twill Interior'],
        ['Exterior Detail', 'Side Zippered Pocket + Leather Carry Loop'],
        ['Hardware', 'Solid Antiqued Brass Zippers']
      ],
      bullets: [
        ['Spacious Box Silhouette', 'Wide flat base sits upright on hotel vanities and packs neatly into luggage.'],
        ['Spill-Safe Separation', 'Keeps cologne, razors, skincare, and toiletries safely isolated from clothing.'],
        ['Built for Years of Travel', 'Supple drum-dyed leather resists creasing and ages beautifully trip after trip.']
      ]
    },
    'sunglass-holder': {
      badge: 'EVERYDAY LUXURY · EYEWEAR CASE',
      categoryGroup: 'accessories',
      pills: ['6.8″ × 3″ Universal Fit', 'Saddle Leather', 'Soft Velvet Interior'],
      lead: 'A refined sanctuary for the frames you never leave behind. Sculpted from smooth saddle leather with precision contrast stitching, the URBAIN Sunglass Holder protects opticals and sunglasses from scratches and crush impact.',
      sublead: 'Equipped with a solid brass trigger clasp to clip effortlessly onto briefcases, totes, belt loops, or bagpacks.',
      headline: 'Sculpted Saddle Leather Eyewear Protection',
      specs: [
        ['Dimensions', '6.8″ Length × 3.0″ Height × 2.2″ Depth'],
        ['Body Material', 'Structured Full-Grain Saddle Leather'],
        ['Interior Lining', 'Plush Scratch-Free Protective Suede/Velvet'],
        ['Closure & Clip', 'Snap Button Flap + Solid Brass Swivel Clasp'],
        ['Compatibility', 'Fits Standard & Oversized Sunglasses / Opticals']
      ],
      bullets: [
        ['Crush-Resistant Shell', 'Molded leather bridge prevents frame bending inside packed bags or pockets.'],
        ['Clip-Anywhere Brass Hook', 'Attach directly to your URBAIN Bagpack, Victoria Tote, or Executive Briefcase.'],
        ['Gift-Ready Craftsmanship', 'Finished with our solid brass URBAIN crest emblem on the front flap.']
      ]
    },
    'fanny-pack': {
      badge: 'BESTSELLER · CROSS-BODY & WAIST',
      categoryGroup: 'accessories',
      pills: ['9.5″ × 5.2″ Contour', 'Supple Full-Grain Leather', '2 Classic Finishes'],
      lead: 'Carry less, move freer. The URBAIN Fanny Pack transforms the everyday utility sling into a sleek, minimalist full-grain leather statement—equally at home slung across the chest or worn at the waist.',
      sublead: 'Contoured to hug the body comfortably while holding phones, wallets, passports, sunglasses, and keys with zero pocket bulk.',
      headline: 'Hands-Free Minimalist City & Travel Carry',
      specs: [
        ['Dimensions', '9.5″ Width × 5.2″ Height × 2.6″ Depth'],
        ['Body Material', 'Supple Full-Grain Smooth Cowhide Leather'],
        ['Strap', 'Adjustable Webbing Strap with Quick-Release Buckle'],
        ['Closure', 'Full-Width Antiqued Brass Top Zipper'],
        ['Available Finishes', 'Obsidian Black & Rich Mahogany Brown']
      ],
      bullets: [
        ['Two-Way Styling', 'Wear cross-body over jackets and tees or classic waist-carry on travel days.'],
        ['Body-Hugging Ergonomics', 'Tapered wings sit flush against your torso for secure, bounce-free movement.'],
        ['Butter-Soft Leather', 'Smooth natural sheen accented by our understated micro-brass crest.']
      ]
    },
    'stash': {
      badge: 'POCKET ATELIER · CARD & CASH WALLET',
      categoryGroup: 'accessories',
      pills: ['Ultra-Slim Front Pocket', 'Solid Brass Band', 'Full-Grain Leather'],
      lead: 'Small piece, unmistakable presence. The Stash reimagines the minimalist cardholder and pocket wallet with a signature brushed solid-brass belly band wrapped around rich full-grain leather.',
      sublead: 'Engineered to slip invisibly into tailored blazer or front trouser pockets while keeping cards and folded notes crisp and accessible.',
      headline: 'Architectural Pocket Minimalism in Leather & Brass',
      specs: [
        ['Dimensions', '4.1″ Height × 2.9″ Width × 0.5″ Slim Profile'],
        ['Body Material', 'Full-Grain Vegetable-Tanned Leather'],
        ['Signature Detail', 'Hand-Brushed Solid Brass Wrap Band'],
        ['Capacity', '6–8 Cards + Folded Banknotes'],
        ['Available Finishes', 'Forest Obsidian & Saddle Brown']
      ],
      bullets: [
        ['Zero Pocket Bulk', 'Replaces thick traditional wallets with a razor-clean architectural silhouette.'],
        ['Solid Brass Patina', 'Both the leather and brushed brass band develop unique character over time.'],
        ['Signature Gifting Piece', 'An effortless luxury gift for executives, graduates, and minimalists.']
      ]
    },
    'victoria': {
      badge: 'MUSE COLLECTION · STRUCTURED TOTE',
      categoryGroup: 'professionals',
      pills: ['10″ W × 8″ H', 'Structured Saffiano Leather', '2-Way Top Handle & Strap'],
      lead: 'Meet Victoria—the embodiment of poised structure and quiet feminine authority. Sculpted with gentle architectural curves and a gracefully arched top handle, it transitions effortlessly from executive meetings to evening dining.',
      sublead: 'Crafted in resilient cross-grain leather with protective metal base studs and a detachable cross-body shoulder strap.',
      headline: 'Timeless Structured Elegance for the Modern Muse',
      specs: [
        ['Dimensions', '10″ Width × 8″ Height × 4.2″ Depth'],
        ['Body Material', 'Structured Cross-Grain Cowhide Leather'],
        ['Carry Options', 'Sculpted Top Handle + Detachable Cross-Body Strap'],
        ['Interior', 'Zippered Top Closure + Organized Inner Pockets'],
        ['Base Protection', 'Four Polished Brass Protective Bottom Feet']
      ],
      bullets: [
        ['Stands Poised on Its Own', 'Firm architectural base and metal feet keep the handbag upright on any table.'],
        ['Versatile Two-Way Carry', 'Carry in the crook of the arm by day or attach the cross-body strap on the go.'],
        ['Secure Zip Top', 'Full top zipper keeps phone, cosmetics, planner, and valuables completely private.']
      ]
    },
    'belle': {
      badge: 'MUSE PROFESSIONALS · LAPTOP WORK TOTE',
      categoryGroup: 'professionals',
      pills: ['Fits 13″–14″ Laptop', '15″ L × 10.5″ H', 'Structured Saffiano'],
      lead: 'Meet Belle—where executive capability meets effortless Parisian grace. Purpose-built for professional women, this structured dome-top work tote carries your 13″ laptop, documents, and daily essentials in refined harmony.',
      sublead: 'Tailored in scratch-resistant Saffiano leather with elongated shoulder-friendly handles and antiqued gold hardware.',
      headline: 'Executive Laptop Capacity, Refined Feminine Silhouette',
      specs: [
        ['Dimensions', '15″ Length × 10.5″ Height × 4.5″ Depth'],
        ['Body Material', 'Scratch-Resistant Saffiano Full-Grain Leather'],
        ['Laptop Fit', 'Dedicated Space for 13″–14″ Laptop & Folios'],
        ['Handles', 'Reinforced Shoulder-Drop Twin Leather Handles'],
        ['Hardware', 'Antiqued Gold Zippers & Handle Rings']
      ],
      bullets: [
        ['Workday-Ready Interior', 'Generous wide-zip opening accommodates laptop, notebook, charger, and makeup pouch.'],
        ['Composed Structure', 'Never slouches—maintains its poised dome silhouette even when lightly packed.'],
        ['Polished Brass Accents', 'Subtle gold rings and URBAIN crest complement both formal blazers and dresses.']
      ]
    },
    'amara': {
      badge: 'MUSE SIGNATURE · TURN-LOCK BAGPACK',
      categoryGroup: 'bagpack',
      pills: ['10″ W × 12″ H', 'Gold Turn-Lock Clasp', 'Pebbled Milled Leather'],
      lead: 'Introducing Amara—a contemporary Muse bagpack crowned with a gleaming gold turn-lock clasp and sculpted trapezoid silhouette. Perfectly scaled for city days, campus life, cafés, and travel.',
      sublead: 'Crafted from butter-soft pebbled cowhide leather with dual side slip pockets, smooth wrap-around gold zippers, and adjustable leather straps.',
      headline: 'Sculpted Feminine Proportions & Signature Turn-Lock',
      specs: [
        ['Dimensions', '10″ Width × 12″ Height × 4.8″ Depth'],
        ['Body Material', 'Supple Pebbled Full-Grain Milled Leather'],
        ['Signature Hardware', 'Polished Gold Turn-Lock + Dual-Way Zippers'],
        ['Exterior Storage', 'Dual Side Pockets + Rear Quick-Access Zip'],
        ['Available Finishes', 'Raven Black & Chestnut Brown']
      ],
      bullets: [
        ['Jewelry-Grade Hardware', 'Polished gold turn-lock and zipper pulls add an instant couture focal point.'],
        ['Daylong Carry Ease', 'Compact 12″ profile sits lightly on the shoulders while holding iPad, bottle, and essentials.'],
        ['Hidden Security Pocket', 'Rear zippered pocket keeps phone and wallet safe while commuting or traveling.']
      ]
    },
    'velora': {
      badge: 'BESTSELLER · MUSE LAPTOP BAGPACK',
      categoryGroup: 'bagpack',
      pills: ['Fits 13″ Laptop', '10″ W × 14″ H', 'Front Organizer Pocket'],
      lead: 'Meet Velora—the seamless fusion of understated elegance and everyday tech utility. With its clean dome silhouette and structured front zip compartment, it accompanies modern women effortlessly from desk to dinner.',
      sublead: 'Crafted from smooth full-grain cowhide leather with a dedicated padded 13″ laptop sleeve inside.',
      headline: 'Sleek 13″ Laptop Bagpack Tailored for the Muse',
      specs: [
        ['Dimensions', '10″ Width × 14″ Height × 4.5″ Depth'],
        ['Body Material', 'Smooth Full-Grain Cowhide Leather'],
        ['Device Fit', 'Padded Internal Compartment for 13″ Laptop'],
        ['Exterior Pocket', 'Spacious Structured Front Zip Organizer'],
        ['Available Finishes', 'Onyx Black & Chestnut Brown']
      ],
      bullets: [
        ['Tech-Ready Interior', 'Padded 13″ laptop divider protects your MacBook or tablet during daily commutes.'],
        ['Clean Minimalist Lines', 'Smooth, glossy-matte grain pairs effortlessly with corporate and casual wardrobes.'],
        ['Balanced Proportions', '14″ vertical frame offers laptop capacity without looking bulky on the back.']
      ]
    }
  };

  // Product-matched video reels ("In Motion — Atelier Film")
  var PRODUCT_REELS = {
    'amara': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_amara_velora.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_amara.jpg', title: 'Amara in Motion', caption: 'Sculpted pebbled leather & signature gold turn-lock in natural light.' },
      { src: 'extracted_assets/urbain_instagram/ig_reel_victoria_belle.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_victoria.jpg', title: 'Muse Collection Film', caption: 'Everyday sophistication across the URBAIN Muse collection.' }
    ],
    'velora': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_amara_velora.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_amara.jpg', title: 'Muse Bagpack Showcase', caption: 'Clean silhouettes crafted for effortless city movement.' },
      { src: 'extracted_assets/urbain_instagram/ig_reel_victoria_belle.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_victoria.jpg', title: 'Muse Workday Carry', caption: 'Designed to carry your 13″ laptop and daily essentials in style.' }
    ],
    'victoria': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_victoria_belle.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_victoria.jpg', title: 'Victoria & Belle Atelier Film', caption: 'Structured elegance crafted for modern executive wardrobes.' },
      { src: 'extracted_assets/video/handbag_video.mp4', poster: 'extracted_assets/video/handbag_video_poster.jpg', title: 'The Foundation of a Classic Wardrobe', caption: 'Timeless proportion and enduring Saffiano leather.' }
    ],
    'belle': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_victoria_belle.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_victoria.jpg', title: 'Belle Executive Tote in Motion', caption: 'Fits your 13″ laptop, documents, and workday essentials effortlessly.' },
      { src: 'extracted_assets/video/handbag_video.mp4', poster: 'extracted_assets/video/handbag_video_poster.jpg', title: 'Instant Classics Film', caption: 'Tailored structure built for longevity.' }
    ],
    'backpack': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_6_backpack.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_3_backpack.jpg', title: 'Signature Bagpack in Motion', caption: 'Cow-milled full-grain leather built for work, study, and travel.' },
      { src: 'extracted_assets/urbain_instagram/ig_reel_2_nubuck_backpack.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_2.jpg', title: 'URBAIN Bagpack Craftsmanship', caption: 'Substantial grain and ergonomic all-day comfort.' }
    ],
    'nubuck-backpack': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_2_nubuck_backpack.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_2.jpg', title: 'Nubuck Bagpack Close-Up', caption: 'Velvet-buffed top-grain Nubuck leather up close.' },
      { src: 'extracted_assets/urbain_instagram/ig_reel_6_backpack.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_3_backpack.jpg', title: 'Everyday Carry Silhouette', caption: 'Spacious 17″ commuter architecture.' }
    ],
    'fanny-pack': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_1_fannypack.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_6_fannypack.jpg', title: 'Fanny Pack Street Styling', caption: 'Hands-free supple full-grain leather carry.' },
      { src: 'extracted_assets/urbain_instagram/ig_reel_3_accessories.mp4', poster: 'extracted_assets/urbain_instagram/ig_reel_poster_3.jpg', title: 'URBAIN Small Leather Goods', caption: 'Minimalist accessories crafted for daily movement.' }
    ],
    'horizon-clutch': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_4_horizon_clutch.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_4_horizon_clutch.jpg', title: 'HORIZON Clutch in Motion', caption: 'Sleek outside, spacious enough for your iPad & essentials.' },
      { src: 'extracted_assets/urbain_instagram/ig_reel_5_crest_pouch.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_5_crest_pouch.jpg', title: 'Nubuck Hand-Carry Series', caption: 'Top-grain Nubuck texture and solid brass hardware.' }
    ],
    'crest-pouch': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_5_crest_pouch.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_5_crest_pouch.jpg', title: 'Crest Pouch Close-Up', caption: 'Top-grain Nubuck hand-carry essential.' },
      { src: 'extracted_assets/urbain_instagram/ig_reel_4_horizon_clutch.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_4_horizon_clutch.jpg', title: 'Artisan Nubuck Collection', caption: 'Precision stitching and antiqued brass hardware.' }
    ],
    'default_accessories': [
      { src: 'extracted_assets/urbain_instagram/ig_reel_3_accessories.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_1_sunglass.jpg', title: 'Artisan Accessories in Motion', caption: 'Small leather goods crafted from full-grain hides.' },
      { src: 'extracted_assets/urbain_instagram/ig_reel_5_crest_pouch.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_5_crest_pouch.jpg', title: 'Everyday Carry Craftsmanship', caption: 'Designed for longevity and tactile refinement.' }
    ],
    'default_professionals': [
      { src: 'extracted_assets/video/editorial_feature_17s.mp4', poster: 'extracted_assets/video/editorial_feature_poster.jpg', title: 'Executive Briefcase Film', caption: 'Architectural full-grain leather briefcases engineered for modern leadership.' },
      { src: 'extracted_assets/video/hero_video_left.mp4', poster: 'extracted_assets/urbain_instagram/ig_photo_2_briefcase.jpg', title: 'The CEO & Professionals Series', caption: 'Handcrafted at our Dhaka atelier for boardroom & travel.' }
    ]
  };

  // Canonical category groupings across Gent, Muse, Professionals, Bagpack, Accessories
  var GROUP_LISTS = {
    'accessories': ['satchel', 'dopp-kit', 'fanny-pack', 'crest-pouch', 'horizon-clutch', 'sunglass-holder', 'stash'],
    'bagpack': ['backpack', 'nubuck-backpack', 'amara', 'velora'],
    'professionals': ['ceo', 'executive', 'urban-exclusive', 'nubuck-urban-exclusive', 'metro', 'metro-vault', 'victoria', 'belle'],
    'all_bags': ['backpack', 'nubuck-backpack', 'amara', 'velora', 'urban-exclusive', 'nubuck-urban-exclusive', 'ceo', 'executive', 'metro', 'metro-vault', 'victoria', 'belle', 'satchel', 'fanny-pack', 'horizon-clutch', 'crest-pouch']
  };

  function getRegistry() {
    if (typeof URBAIN_PRODUCTS_REGISTRY !== 'undefined' && URBAIN_PRODUCTS_REGISTRY) return URBAIN_PRODUCTS_REGISTRY;
    if (window.URBAIN_PRODUCTS_REGISTRY) return window.URBAIN_PRODUCTS_REGISTRY;
    return {};
  }

  function resolveHandle(raw) {
    var reg = getRegistry();
    if (!raw) return 'satchel';
    var clean = String(raw).toLowerCase().trim().replace(/[^a-z0-9_-]/g, '');
    if (reg[clean]) return clean;
    if (typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[clean]) {
      return URBAIN_HANDLE_ALIASES[clean];
    }
    var stripped = clean.replace(/-/g, '');
    if (typeof URBAIN_HANDLE_ALIASES !== 'undefined' && URBAIN_HANDLE_ALIASES[stripped]) {
      return URBAIN_HANDLE_ALIASES[stripped];
    }
    return 'satchel';
  }

  // Visually verified per-photo color tags for dual-color products so selecting a color puts its photos right at the top
  var PHOTO_COLORS = {
    'backpack': ['black', 'brown', 'black', 'black', 'black', 'black', 'brown', 'brown', 'brown'],
    'nubuck-backpack': ['brown', 'black', 'brown', 'brown', 'black', 'black', 'black', 'black', 'brown'],
    'metro': ['brown', 'black', 'brown', 'black', 'black', 'brown', 'brown', 'black', 'brown', 'black', 'black'],
    'crest-pouch': ['brown', 'brown', 'brown', 'black', 'black', 'brown', 'black', 'brown'],
    'horizon-clutch': ['black', 'brown', 'brown', 'brown', 'black', 'black', 'brown'],
    'ceo': ['brown', 'black', 'black', 'brown', 'brown', 'black', 'black', 'brown', 'black', 'brown', 'brown', 'black'],
    'fanny-pack': ['black', 'brown', 'black', 'black', 'brown', 'brown'],
    'stash': ['dark', 'brown', 'dark', 'brown', 'brown', 'dark', 'dark', 'dark', 'brown'],
    'amara': ['black', 'black', 'black', 'black', 'black', 'brown', 'brown', 'brown', 'brown', 'black', 'black'],
    'velora': ['black', 'brown', 'black', 'brown', 'brown', 'brown', 'black', 'brown', 'brown']
  };

  var WISHLIST_KEY = 'urbain_wishlist_v1';

  // State for current product page
  var activeHandle = 'satchel';
  var activeProduct = null;
  var activeVariant = null;
  var activeQty = 1;
  var activeThumbIdx = 0;
  var activeOrderedImages = [];
  var scrollLockUntil = 0;
  var scrollSyncBound = false;

  function formatPdpPrice(priceNum, fallbackStr) {
    var num = Number(priceNum || 0);
    if (!isNaN(num) && num > 0) {
      return Math.round(num).toLocaleString('en-US') + '৳';
    }
    return fallbackStr || '0৳';
  }

  function loadWishlist() {
    try {
      var raw = window.localStorage ? window.localStorage.getItem(WISHLIST_KEY) : null;
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_err) {
      return [];
    }
  }

  function isWishlisted(handle) {
    return loadWishlist().indexOf(handle) !== -1;
  }

  function toggleWishlist(handle) {
    var list = loadWishlist();
    var idx = list.indexOf(handle);
    var saved = false;
    if (idx === -1) {
      list.unshift(handle);
      saved = true;
    } else {
      list.splice(idx, 1);
      saved = false;
    }
    try {
      if (window.localStorage) window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(list.slice(0, 40)));
    } catch (_err) {}
    return saved;
  }

  function createBookmarkSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z');
    svg.appendChild(path);
    return svg;
  }

  function getOrderedImagesForColor(handle, allImages, colorKey) {
    if (!Array.isArray(allImages) || !allImages.length) return [];
    var tags = PHOTO_COLORS[handle];
    if (!tags || !colorKey) return allImages.slice();
    var primary = [];
    var secondary = [];
    for (var i = 0; i < allImages.length; i++) {
      if (tags[i] === colorKey) primary.push(allImages[i]);
      else secondary.push(allImages[i]);
    }
    return primary.length ? primary.concat(secondary) : allImages.slice();
  }

  function applyResponsiveWebp(img, src, sizesAttr) {
    img.src = src;
    if (/\.(jpe?g|png)$/i.test(src) && src.indexOf('extracted_assets/') === 0) {
      var baseW = src.replace(/\.(jpe?g|png)$/i, '');
      img.srcset = baseW + '-640w.webp 640w, ' + baseW + '.webp 1200w';
      img.sizes = sizesAttr;
    }
  }

  function openLightbox(idx) {
    var imgs = activeOrderedImages.length ? activeOrderedImages : (activeProduct && activeProduct.images ? activeProduct.images : []);
    if (!imgs.length) return;
    var targetIdx = Math.max(0, Math.min(imgs.length - 1, Number(idx) || 0));
    var lb = document.getElementById('pdp-lightbox');
    var stack = document.getElementById('pdp-lb-stack');
    if (!lb || !stack) return;

    stack.textContent = '';
    var itemEls = [];
    for (var i = 0; i < imgs.length; i++) {
      var item = document.createElement('div');
      item.className = 'pdp-lb-stack-item';

      var im = document.createElement('img');
      im.className = 'pdp-lb-stack-img';
      applyResponsiveWebp(im, imgs[i], '(max-width: 768px) 100vw, 920px');
      im.alt = (activeProduct ? activeProduct.title : 'URBAIN') + ' — View ' + (i + 1);
      im.decoding = 'async';
      item.appendChild(im);
      stack.appendChild(item);
      itemEls.push(item);
    }

    lb.classList.add('open');
    document.documentElement.style.overflow = 'hidden';

    if (itemEls[targetIdx]) {
      window.requestAnimationFrame(function () {
        lb.scrollTop = Math.max(0, itemEls[targetIdx].offsetTop - 24);
      });
    }
  }

  function closeLightbox() {
    var lb = document.getElementById('pdp-lightbox');
    if (lb) lb.classList.remove('open');
    document.documentElement.style.overflow = '';
  }

  function setActiveThumb(idx) {
    activeThumbIdx = idx;
    var rail = document.getElementById('pdp-thumb-rail');
    if (!rail) return;
    var thumbs = rail.querySelectorAll('.pdp-thumb-btn');
    for (var i = 0; i < thumbs.length; i++) {
      var isAct = i === idx;
      thumbs[i].classList.toggle('active', isAct);
      thumbs[i].setAttribute('aria-current', isAct ? 'true' : 'false');
      if (isAct && typeof thumbs[i].scrollIntoView === 'function') {
        thumbs[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  }

  function bindGalleryScrollSync() {
    if (scrollSyncBound) return;
    scrollSyncBound = true;
    var ticking = false;

    window.addEventListener('scroll', function () {
      if (window.innerWidth <= 999) return;
      if (Date.now() < scrollLockUntil) return;
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        if (window.innerWidth <= 999 || Date.now() < scrollLockUntil) return;
        var grid = document.getElementById('pdp-photo-grid');
        if (!grid) return;
        var cells = grid.querySelectorAll('.pdp-photo-cell');
        if (!cells.length) return;
        if (window.scrollY < 110) {
          setActiveThumb(0);
          return;
        }
        var anchorY = window.innerHeight * 0.36;
        var bestIdx = 0;
        var bestDist = Infinity;
        for (var i = 0; i < cells.length; i++) {
          var rect = cells[i].getBoundingClientRect();
          if (rect.bottom < 80) continue;
          var center = (rect.top + rect.bottom) * 0.5;
          var dist = Math.abs(center - anchorY);
          if (dist < bestDist - 4) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        if (bestIdx !== activeThumbIdx) {
          setActiveThumb(bestIdx);
        }
      });
    }, { passive: true });
  }

  var mobScrollBound = false;
  function renderGalleryGrid(images, title) {
    var grid = document.getElementById('pdp-photo-grid');
    var rail = document.getElementById('pdp-thumb-rail');
    var mobCounter = document.getElementById('pdp-mob-counter');
    if (!grid) return;

    activeOrderedImages = images.slice();
    activeThumbIdx = 0;
    grid.classList.remove('pdp-photo-grid--landscape', 'pdp-photo-grid--square');
    grid.textContent = '';
    if (rail) rail.textContent = '';

    function detectRatioClass(imgEl) {
      var nw = imgEl.naturalWidth || 0;
      var nh = imgEl.naturalHeight || 0;
      if (!nw || !nh) return;
      var ratio = nw / nh;
      if (ratio > 1.08) {
        grid.classList.add('pdp-photo-grid--landscape');
      } else if (Math.abs(ratio - 1) < 0.08) {
        grid.classList.add('pdp-photo-grid--square');
      }
    }

    for (var i = 0; i < images.length; i++) {
      (function (src, idx) {
        var cell = document.createElement('div');
        cell.className = idx === 0 ? 'pdp-photo-cell pdp-photo-cell--hero' : 'pdp-photo-cell';
        cell.id = 'pdp-photo-cell-' + idx;

        var img = document.createElement('img');
        applyResponsiveWebp(img, src, '(max-width: 999px) 100vw, (max-width: 1440px) 42vw, 560px');
        img.alt = title + ' — Photo ' + (idx + 1);
        img.loading = idx < 3 ? 'eager' : 'lazy';
        img.decoding = 'async';
        if (idx === 0) img.setAttribute('fetchpriority', 'high');
        img.className = 'pdp-photo-img';
        img.setAttribute('draggable', 'false');
        if (idx === 0) {
          img.addEventListener('load', function () { detectRatioClass(img); });
          if (img.complete) detectRatioClass(img);
        }

        cell.addEventListener('click', function () {
          openLightbox(idx);
        });

        cell.appendChild(img);
        grid.appendChild(cell);

        if (rail) {
          var tb = document.createElement('button');
          tb.type = 'button';
          tb.className = idx === 0 ? 'pdp-thumb-btn active' : 'pdp-thumb-btn';
          tb.setAttribute('aria-label', 'View photo ' + (idx + 1));
          tb.setAttribute('aria-current', idx === 0 ? 'true' : 'false');

          var tImg = document.createElement('img');
          applyResponsiveWebp(tImg, src, '80px');
          tImg.alt = title + ' thumbnail ' + (idx + 1);
          tImg.loading = 'eager';
          tImg.decoding = 'async';
          tb.appendChild(tImg);

          tb.addEventListener('click', function () {
            scrollLockUntil = Date.now() + 850;
            setActiveThumb(idx);

            if (window.innerWidth <= 999) {
              var slideW = grid.clientWidth || window.innerWidth || 1;
              grid.scrollTo({ left: idx * slideW, behavior: 'smooth' });
              if (mobCounter) mobCounter.textContent = (idx + 1) + ' / ' + images.length;
            } else {
              var rect = cell.getBoundingClientRect();
              var targetY = Math.max(0, rect.top + window.scrollY - 84);
              window.scrollTo({ top: targetY, behavior: 'smooth' });
              cell.classList.remove('pdp-highlight-pulse');
              void cell.offsetWidth;
              cell.classList.add('pdp-highlight-pulse');
            }
          });

          rail.appendChild(tb);
        }
      })(images[i], i);
    }

    bindGalleryScrollSync();

    if (mobCounter) {
      mobCounter.textContent = '1 / ' + images.length;
      if (!mobScrollBound) {
        mobScrollBound = true;
        grid.addEventListener('scroll', function () {
          if (window.innerWidth > 999) return;
          var total = activeOrderedImages.length || 1;
          var w = grid.clientWidth || 1;
          var curIdx = Math.min(total - 1, Math.max(0, Math.round(grid.scrollLeft / w)));
          mobCounter.textContent = (curIdx + 1) + ' / ' + total;
          if (curIdx !== activeThumbIdx) setActiveThumb(curIdx);
        }, { passive: true });
      }
    }
  }

  function selectVariant(variant, userClicked) {
    activeVariant = variant;
    var colorNameEl = document.getElementById('pdp-color-name');
    if (colorNameEl) colorNameEl.textContent = variant.label;

    var btns = document.querySelectorAll('#pdp-color-swatches .pdp-swatch-btn');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-color-key') === variant.key) btns[i].classList.add('active');
      else btns[i].classList.remove('active');
    }

    if (activeProduct && Array.isArray(activeProduct.images)) {
      var ordered = getOrderedImagesForColor(activeHandle, activeProduct.images, variant.key);
      renderGalleryGrid(ordered, activeProduct.title);
      var grid = document.getElementById('pdp-photo-grid');
      if (userClicked && grid) {
        if (window.innerWidth <= 999) {
          grid.scrollTo({ left: 0, behavior: 'smooth' });
        } else if (window.scrollY > 180) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }
    }
  }

  function openAccordionItem(accItem) {
    if (!accItem) return;
    accItem.classList.add('open');
    var trig = accItem.querySelector('.pdp-acc-trigger');
    var icon = accItem.querySelector('.pdp-acc-icon');
    if (trig) trig.setAttribute('aria-expanded', 'true');
    if (icon) icon.textContent = '\u2212';
  }

  function renderDetailsPanel(handle, product, meta, variants, initialColorParam) {
    document.title = product.title + ' — Official URBAIN Maison';

    var titleEl = document.getElementById('pdp-title');
    if (titleEl) titleEl.textContent = product.title;

    var priceEl = document.getElementById('pdp-price');
    if (priceEl) priceEl.textContent = formatPdpPrice(product.price_num, product.price);

    // Bookmark button state
    var bmBtn = document.getElementById('pdp-bookmark-btn');
    if (bmBtn) {
      var syncBm = function (saved) {
        bmBtn.classList.toggle('saved', saved);
        bmBtn.setAttribute('aria-pressed', saved ? 'true' : 'false');
      };
      syncBm(isWishlisted(handle));
      bmBtn.onclick = function () {
        syncBm(toggleWishlist(handle));
      };
    }

    // Pure Circular Luxury Color Swatches (clean leather swatch circles, zero overlapping boxes)
    var swWrap = document.getElementById('pdp-color-swatches');
    if (swWrap) {
      swWrap.textContent = '';
      variants.forEach(function (v) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'pdp-swatch-btn';
        b.style.backgroundColor = v.hex;
        b.title = v.label;
        b.setAttribute('aria-label', 'Select color ' + v.label);
        b.setAttribute('data-color-key', v.key);
        b.addEventListener('click', function () {
          selectVariant(v, true);
        });
        swWrap.appendChild(b);
      });
    }

    var startVariant = variants[0];
    if (initialColorParam) {
      var cLow = initialColorParam.toLowerCase();
      for (var k = 0; k < variants.length; k++) {
        if (variants[k].key === cLow) {
          startVariant = variants[k];
          break;
        }
      }
    }
    selectVariant(startVariant, false);

    // Quantity stepper
    activeQty = 1;
    var qtyDec = document.getElementById('pdp-qty-dec');
    var qtyInc = document.getElementById('pdp-qty-inc');
    var qtyVal = document.getElementById('pdp-qty-val');
    function syncQty() {
      if (qtyVal) qtyVal.textContent = String(activeQty);
    }
    syncQty();
    if (qtyDec) {
      qtyDec.onclick = function () {
        activeQty = Math.max(1, activeQty - 1);
        syncQty();
      };
    }
    if (qtyInc) {
      qtyInc.onclick = function () {
        activeQty = Math.min(20, activeQty + 1);
        syncQty();
      };
    }

    // Structured Product Details inside PRODUCT DETAILS accordion
    var pillsWrap = document.getElementById('pdp-pills-row');
    if (pillsWrap) {
      pillsWrap.textContent = '';
      (meta.pills || []).forEach(function (pText) {
        var sp = document.createElement('span');
        sp.className = 'pdp-feature-pill';
        sp.textContent = pText;
        pillsWrap.appendChild(sp);
      });
    }

    var leadEl = document.getElementById('pdp-story-lead');
    var subleadEl = document.getElementById('pdp-story-sublead');
    var specBody = document.getElementById('pdp-spec-tbody');
    var bulletList = document.getElementById('pdp-craft-bullets');

    if (leadEl) leadEl.textContent = meta.lead || '';
    if (subleadEl) subleadEl.textContent = meta.sublead || '';

    if (specBody) {
      specBody.textContent = '';
      (meta.specs || []).forEach(function (pair) {
        var tr = document.createElement('tr');
        var td1 = document.createElement('td');
        td1.className = 'pdp-spec-key';
        td1.textContent = pair[0];
        var td2 = document.createElement('td');
        td2.className = 'pdp-spec-val';
        td2.textContent = pair[1];
        tr.appendChild(td1);
        tr.appendChild(td2);
        specBody.appendChild(tr);
      });
    }

    if (bulletList) {
      bulletList.textContent = '';
      (meta.bullets || []).forEach(function (bPair) {
        var li = document.createElement('li');
        var strong = document.createElement('strong');
        strong.textContent = bPair[0] + ': ';
        var txt = document.createTextNode(bPair[1]);
        li.appendChild(strong);
        li.appendChild(txt);
        bulletList.appendChild(li);
      });
    }

    // Monogram preview live input
    var monoIn = document.getElementById('pdp-monogram-input');
    var monoPrev = document.getElementById('pdp-monogram-preview');
    if (monoIn && monoPrev) {
      monoIn.value = '';
      monoPrev.textContent = 'U.M';
      monoIn.oninput = function () {
        var cleaned = monoIn.value.toUpperCase().replace(/[^A-Z.& ]/g, '').slice(0, 5);
        monoIn.value = cleaned;
        monoPrev.textContent = cleaned || 'U.M';
      };
    }

    // Micro shortcut links -> open matching accordion smoothly
    var openMonoLink = document.getElementById('pdp-open-monogram-btn');
    if (openMonoLink) {
      openMonoLink.onclick = function () {
        var accMono = document.getElementById('pdp-acc-monogram');
        openAccordionItem(accMono);
        if (accMono) accMono.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        if (monoIn) setTimeout(function () { monoIn.focus(); }, 220);
      };
    }

    var jumpShipLink = document.getElementById('pdp-jump-shipping');
    if (jumpShipLink) {
      jumpShipLink.onclick = function () {
        var accShip = document.getElementById('pdp-acc-shipping');
        openAccordionItem(accShip);
        if (accShip) accShip.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      };
    }

    function buildCartPayload(skipDrawer) {
      var chosenColor = activeVariant ? activeVariant.label : 'Signature';
      var monoVal = monoIn && monoIn.value.trim() ? (' · Monogram: ' + monoIn.value.trim()) : '';
      var imgIdx = (activeVariant && typeof activeVariant.firstIdx === 'number') ? activeVariant.firstIdx : 0;
      var chosenImg = (product.images && product.images[imgIdx]) || (product.images && product.images[0]) || '';
      return {
        handle: handle,
        title: product.title,
        priceNum: product.price_num,
        price: product.price,
        image: chosenImg,
        color: chosenColor + monoVal,
        qty: activeQty,
        skipDrawer: Boolean(skipDrawer)
      };
    }

    // Add to Cart CTA
    var addBtn = document.getElementById('pdp-add-to-cart-btn');
    if (addBtn) {
      addBtn.onclick = function () {
        if (window.urbainCart && typeof window.urbainCart.add === 'function') {
          window.urbainCart.add(buildCartPayload(false));
        }
      };
    }

    // Buy It Now CTA -> add exact item/qty and go straight to checkout.html
    var buyBtn = document.getElementById('pdp-buy-now-btn');
    if (buyBtn) {
      buyBtn.onclick = function () {
        if (window.urbainCart && typeof window.urbainCart.add === 'function') {
          window.urbainCart.add(buildCartPayload(true));
        }
        window.location.href = 'checkout.html';
      };
    }

    // Share button
    var shareBtn = document.getElementById('pdp-share-btn');
    var shareStatus = document.getElementById('pdp-share-status');
    if (shareBtn) {
      shareBtn.onclick = function () {
        var url = window.location.href;
        if (navigator.share) {
          navigator.share({ title: product.title + ' — URBAIN', url: url }).catch(function () {});
          return;
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(url).then(function () {
            if (shareStatus) {
              shareStatus.textContent = 'Link copied';
              setTimeout(function () { shareStatus.textContent = ''; }, 2400);
            }
          }).catch(function () {});
        }
      };
    }
  }

  function renderReelsSection(handle, meta) {
    var sec = document.getElementById('pdp-reels-section');
    var grid = document.getElementById('pdp-reels-grid');
    if (!sec || !grid) return;

    var reels = PRODUCT_REELS[handle];
    if (!reels) {
      reels = meta.categoryGroup === 'accessories'
        ? PRODUCT_REELS['default_accessories']
        : PRODUCT_REELS['default_professionals'];
    }
    if (!reels || !reels.length) {
      sec.style.display = 'none';
      return;
    }

    sec.style.display = '';
    grid.textContent = '';

    reels.forEach(function (r) {
      var card = document.createElement('div');
      card.className = 'pdp-reel-card';

      var videoWrap = document.createElement('div');
      videoWrap.className = 'pdp-reel-video-wrap';

      var vid = document.createElement('video');
      vid.className = 'pdp-reel-video';
      vid.src = r.src;
      if (r.poster) vid.poster = r.poster;
      vid.autoplay = true;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      vid.setAttribute('playsinline', '');
      vid.preload = 'metadata';

      var soundBtn = document.createElement('button');
      soundBtn.type = 'button';
      soundBtn.className = 'pdp-reel-sound-btn';
      soundBtn.textContent = 'Muted · Tap for Sound';
      soundBtn.addEventListener('click', function () {
        vid.muted = !vid.muted;
        soundBtn.textContent = vid.muted ? 'Muted · Tap for Sound' : 'Sound On';
      });

      vid.addEventListener('click', function () {
        if (vid.paused) vid.play();
        else vid.pause();
      });

      videoWrap.appendChild(vid);
      videoWrap.appendChild(soundBtn);

      var capBox = document.createElement('div');
      capBox.className = 'pdp-reel-caption-box';
      var rt = document.createElement('h3');
      rt.className = 'pdp-reel-title';
      rt.textContent = r.title;
      var rc = document.createElement('p');
      rc.className = 'pdp-reel-caption';
      rc.textContent = r.caption;
      capBox.appendChild(rt);
      capBox.appendChild(rc);

      card.appendChild(videoWrap);
      card.appendChild(capBox);
      grid.appendChild(card);

      var p = vid.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    });
  }

  var RECENTLY_VIEWED_KEY = 'urbain_recently_viewed_handles_v1';

  function getRecentlyViewedHandles(excludeHandle) {
    var reg = getRegistry();
    try {
      var raw = window.localStorage ? window.localStorage.getItem(RECENTLY_VIEWED_KEY) : null;
      var parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (h) {
        return typeof h === 'string' && h !== excludeHandle && Boolean(reg[h]);
      });
    } catch (_err) {
      return [];
    }
  }

  function recordRecentlyViewed(handle) {
    if (!handle) return;
    var reg = getRegistry();
    if (!reg[handle]) return;
    try {
      if (!window.localStorage) return;
      var existing = getRecentlyViewedHandles(handle);
      var updated = [handle].concat(existing).slice(0, 12);
      window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(updated));
    } catch (_err) {}
  }

  function buildRelatedHandles(currentHandle, mode, meta) {
    var reg = getRegistry();
    var seen = {};
    seen[currentHandle] = true;
    var out = [];

    function pushList(arr) {
      (arr || []).forEach(function (h) {
        if (reg[h] && !seen[h]) {
          seen[h] = true;
          out.push(h);
        }
      });
    }

    if (mode === 'recently_viewed') {
      pushList(getRecentlyViewedHandles(currentHandle));
      if (!out.length) {
        pushList(['victoria', 'urban-exclusive', 'nubuck-backpack', 'amara']);
      }
    } else if (mode === 'all_bags') {
      pushList(GROUP_LISTS['all_bags']);
    } else if (mode === 'accessories') {
      pushList(GROUP_LISTS['accessories']);
    } else {
      if (meta.categoryGroup === 'accessories') {
        pushList(GROUP_LISTS['accessories']);
      } else if (meta.categoryGroup === 'bagpack') {
        pushList(GROUP_LISTS['bagpack']);
        pushList(GROUP_LISTS['all_bags']);
      } else {
        pushList(GROUP_LISTS['professionals']);
        pushList(GROUP_LISTS['all_bags']);
      }
    }
    return out;
  }

  function renderRelatedTrack(currentHandle, mode, meta) {
    var reg = getRegistry();
    var track = document.getElementById('pdp-related-track');
    if (!track) return;
    track.textContent = '';
    track.scrollLeft = 0;

    var handles = buildRelatedHandles(currentHandle, mode, meta);

    handles.forEach(function (h) {
      var prod = reg[h];
      if (!prod) return;
      var variants = COLOR_MAP[h] || [{ key: 'black', label: 'Signature', hex: '#1C1D1F', firstIdx: 0 }];
      var activeCardVariant = variants[0];

      var card = document.createElement('article');
      card.className = 'pdp-rel-card';

      var mediaBox = document.createElement('div');
      mediaBox.className = 'pdp-rel-card-media';

      var linkWrap = document.createElement('a');
      linkWrap.className = 'pdp-rel-img-wrap';
      linkWrap.href = 'product.html?item=' + encodeURIComponent(h);
      linkWrap.setAttribute('aria-label', prod.title);

      var img = document.createElement('img');
      img.className = 'pdp-rel-img';
      applyResponsiveWebp(img, (prod.images && prod.images[0]) || '', '(max-width: 768px) 50vw, 280px');
      img.alt = prod.title;
      img.loading = 'lazy';
      img.setAttribute('draggable', 'false');
      linkWrap.appendChild(img);

      var bmBtn = document.createElement('button');
      bmBtn.type = 'button';
      bmBtn.className = isWishlisted(h) ? 'pdp-rel-card-bookmark saved' : 'pdp-rel-card-bookmark';
      bmBtn.setAttribute('aria-label', 'Save ' + prod.title);
      bmBtn.appendChild(createBookmarkSvg());
      bmBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var saved = toggleWishlist(h);
        bmBtn.classList.toggle('saved', saved);
      });

      var qBtn = document.createElement('button');
      qBtn.type = 'button';
      qBtn.className = 'pdp-rel-card-quickadd';
      qBtn.setAttribute('aria-label', 'Quick add ' + prod.title);
      qBtn.textContent = '+';
      qBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        if (window.urbainCart && typeof window.urbainCart.add === 'function') {
          var vIdx = Math.min(prod.images.length - 1, Math.max(0, activeCardVariant.firstIdx || 0));
          window.urbainCart.add({
            handle: h,
            title: prod.title,
            priceNum: prod.price_num,
            price: prod.price,
            image: (prod.images && prod.images[vIdx]) || '',
            color: activeCardVariant.label,
            qty: 1
          });
        }
      });

      mediaBox.appendChild(linkWrap);
      mediaBox.appendChild(bmBtn);
      mediaBox.appendChild(qBtn);

      var info = document.createElement('div');
      info.className = 'pdp-rel-info';

      var titleLink = document.createElement('a');
      titleLink.className = 'pdp-rel-title';
      titleLink.href = 'product.html?item=' + encodeURIComponent(h);
      titleLink.textContent = prod.title;

      var priceDiv = document.createElement('div');
      priceDiv.className = 'pdp-rel-price';
      priceDiv.textContent = formatPdpPrice(prod.price_num, prod.price);

      info.appendChild(titleLink);
      info.appendChild(priceDiv);

      if (variants.length > 1) {
        var swRow = document.createElement('div');
        swRow.className = 'pdp-rel-swatches';
        var swBtns = [];
        variants.forEach(function (v, vIdx) {
          var sb = document.createElement('button');
          sb.type = 'button';
          sb.className = vIdx === 0 ? 'ugs-swatch-btn active' : 'ugs-swatch-btn';
          sb.style.backgroundColor = v.hex;
          sb.title = v.label;
          sb.setAttribute('aria-label', v.label);
          sb.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            activeCardVariant = v;
            var idx = Math.min(prod.images.length - 1, Math.max(0, v.firstIdx || 0));
            applyResponsiveWebp(img, prod.images[idx], '(max-width: 768px) 50vw, 280px');
            linkWrap.href = 'product.html?item=' + encodeURIComponent(h) + '&color=' + encodeURIComponent(v.key);
            titleLink.href = linkWrap.href;
            swBtns.forEach(function (x) { x.classList.remove('active'); });
            sb.classList.add('active');
          });
          swRow.appendChild(sb);
          swBtns.push(sb);
        });
        info.appendChild(swRow);
      }

      card.appendChild(mediaBox);
      card.appendChild(info);
      track.appendChild(card);
    });
  }

  function initDragTrack(track) {
    if (!track) return;
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });
    var isDown = false, dragged = false, startX = 0, scrollStart = 0, suppressUntil = 0;

    track.addEventListener('mousedown', function (e) {
      if (e.button !== 0 || e.target.closest('button')) return;
      isDown = true;
      dragged = false;
      startX = e.clientX;
      scrollStart = track.scrollLeft;
      e.preventDefault();
    });

    window.addEventListener('mousemove', function (e) {
      if (!isDown) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 5) {
        dragged = true;
        track.classList.add('is-dragging');
      }
      if (dragged) {
        track.scrollLeft = scrollStart - dx;
      }
    });

    window.addEventListener('mouseup', function () {
      if (!isDown) return;
      isDown = false;
      track.classList.remove('is-dragging');
      if (dragged) suppressUntil = Date.now() + 160;
    });

    track.addEventListener('click', function (e) {
      if (Date.now() < suppressUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }

  function initAccordions() {
    var heads = document.querySelectorAll('.pdp-acc-trigger');
    for (var i = 0; i < heads.length; i++) {
      heads[i].addEventListener('click', function () {
        var item = this.closest('.pdp-acc-item');
        if (!item) return;
        var open = item.classList.toggle('open');
        this.setAttribute('aria-expanded', open ? 'true' : 'false');
        var icon = item.querySelector('.pdp-acc-icon');
        if (icon) icon.textContent = open ? '\u2212' : '+';
      });
    }
  }

  function initProductPage() {
    var params = new URLSearchParams(window.location.search);
    var rawItem = params.get('item') || params.get('handle') || params.get('product') || params.get('id') || params.get('style') || 'satchel';
    var colorParam = params.get('color') || '';

    var reg = getRegistry();
    activeHandle = resolveHandle(rawItem);
    activeProduct = reg[activeHandle] || reg['satchel'];
    if (!activeProduct) return;

    var meta = EDITORIAL_SPECS[activeHandle] || EDITORIAL_SPECS['satchel'];
    var variants = COLOR_MAP[activeHandle] || [{ key: 'black', label: 'Signature', hex: '#1C1D1F', firstIdx: 0 }];

    recordRecentlyViewed(activeHandle);
    renderGalleryGrid(activeProduct.images || [], activeProduct.title);
    renderDetailsPanel(activeHandle, activeProduct, meta, variants, colorParam);
    renderReelsSection(activeHandle, meta);
    renderRelatedTrack(activeHandle, 'related', meta);
    initDragTrack(document.getElementById('pdp-related-track'));
    initAccordions();

    var tabBtns = document.querySelectorAll('.pdp-rel-tab-btn');
    for (var i = 0; i < tabBtns.length; i++) {
      tabBtns[i].addEventListener('click', function () {
        for (var j = 0; j < tabBtns.length; j++) tabBtns[j].classList.remove('active');
        this.classList.add('active');
        renderRelatedTrack(activeHandle, this.getAttribute('data-rel-mode') || 'related', meta);
      });
    }

    var prevRel = document.getElementById('pdp-rel-prev');
    var nextRel = document.getElementById('pdp-rel-next');
    var relTrack = document.getElementById('pdp-related-track');
    if (prevRel && relTrack) {
      prevRel.onclick = function () { relTrack.scrollBy({ left: -relTrack.clientWidth * 0.75, behavior: 'smooth' }); };
    }
    if (nextRel && relTrack) {
      nextRel.onclick = function () { relTrack.scrollBy({ left: relTrack.clientWidth * 0.75, behavior: 'smooth' }); };
    }

    // Fullscreen stacked gallery modal close controls
    var lbClose = document.getElementById('pdp-lb-close');
    var lbWrap = document.getElementById('pdp-lightbox');
    if (lbClose) lbClose.onclick = closeLightbox;
    if (lbWrap) {
      lbWrap.addEventListener('click', function (e) {
        if (e.target === lbWrap) closeLightbox();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (!lbWrap || !lbWrap.classList.contains('open')) return;
      if (e.key === 'Escape') closeLightbox();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProductPage);
  } else {
    initProductPage();
  }
})();
