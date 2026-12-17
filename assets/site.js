// Bergwerk Outdoor: nepwebshop voor de Adwise Data Hub.
// Rendert elke pagina, beheert de winkelwagen en pusht GA4-events naar de dataLayer,
// met de afwijkingen van de actieve scenario's.
(function () {
  var cfg = window.ADH_CONFIG || {};
  var cat = window.ADH_CATALOG;
  var sc = window.ADH_SCENARIOS;
  var page = document.body.getAttribute('data-page');
  var app = document.getElementById('app');
  var CUR = cfg.currency || 'EUR';
  var ECOMMERCE = ['view_item_list', 'select_item', 'view_item', 'add_to_cart', 'remove_from_cart',
    'view_cart', 'begin_checkout', 'add_shipping_info', 'add_payment_info', 'purchase'];

  window.dataLayer = window.dataLayer || [];
  window.__adhLog = [];

  // ---------- dataLayer ----------

  function push(obj) {
    window.dataLayer.push(obj);
    window.__adhLog.push(JSON.parse(JSON.stringify(obj)));
    // Het verkeersscript luistert hier mee (Playwright exposeBinding).
    if (typeof window.__adhReport === 'function' && obj.event) {
      try { window.__adhReport(obj.event); } catch (e) { /* geen script actief */ }
    }
  }

  function longValue() {
    var s = '';
    while (s.length < 10000) s += 'adwise-data-hub-';
    return s.slice(0, 10000);
  }

  // Past de afwijkingen van de actieve scenario's toe. Geeft een lijst van te pushen
  // objecten terug (leeg = niets pushen).
  function applyScenarios(name, data) {
    var ec = data.ecommerce;
    if (ec) {
      if (sc.on('value_as_string') && (name === 'add_to_cart' || name === 'purchase') && ec.value !== undefined) {
        ec.value = String(ec.value);
      }
      if (sc.on('wrong_currency') && ec.currency) ec.currency = 'euro';
      if (sc.on('item_missing_id') && ec.items) ec.items.forEach(function (i) { delete i.item_id; });
    }
    if (sc.on('pii_email') && (name === 'purchase' || name === 'generate_lead' || name === 'sign_up')) {
      data.user_email = 'test.persoon@example.com';
      data.user_phone = '+31612345678';
    }
    if (sc.on('long_value')) data.adh_long = longValue();

    if (name === 'purchase') {
      if (sc.on('silent_purchase')) return [];
      if (sc.on('missing_transaction_id')) delete ec.transaction_id;
      if (sc.on('missing_items')) delete ec.items;
      if (sc.on('renamed_purchase')) data.event = 'Purchase';
      if (sc.on('duplicate_purchase')) return [data, JSON.parse(JSON.stringify(data))];
    }
    if (name === 'generate_lead') {
      if (sc.on('silent_lead')) return [];
      if (sc.on('lead_missing_form_id')) delete data.form_id;
    }
    if (name === 'sign_up' && sc.on('silent_signup')) return [];
    return [data];
  }

  function track(name, params) {
    var data = JSON.parse(JSON.stringify(params || {}));
    data.event = name;
    var objs = applyScenarios(name, data);
    objs.forEach(function (o) {
      if (ECOMMERCE.indexOf(name) !== -1 && !sc.on('no_ecommerce_clear')) push({ ecommerce: null });
      push(o);
    });
  }
  window.adhTrack = track;

  // ---------- GTM ----------

  push({
    event: 'adh_context',
    page_type: page,
    adh_scenarios: sc.list.join(','),
    adh_run_id: sc.runId,
    adh_sgtm: sc.sgtm,
    server_container_url: sc.sgtm && cfg.serverContainerUrl ? cfg.serverContainerUrl : undefined
  });
  if (sc.on('unknown_event')) push({ event: 'adh_onbekend_event', page_type: page });

  if (cfg.gtmId && !sc.on('no_gtm')) {
    window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    var g = document.createElement('script');
    g.async = true;
    g.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(cfg.gtmId);
    document.head.appendChild(g);
  }

  // ---------- catalogus en winkelwagen ----------

  function product(id) {
    for (var i = 0; i < cat.products.length; i++) if (cat.products[i].id === id) return cat.products[i];
    return null;
  }
  function categoryName(id) {
    for (var i = 0; i < cat.categories.length; i++) if (cat.categories[i].id === id) return cat.categories[i].name;
    return id;
  }
  function item(p, qty, index, listName) {
    var it = {
      item_id: p.id, item_name: p.name, item_brand: p.brand,
      item_category: categoryName(p.category), price: p.price, quantity: qty || 1
    };
    if (index !== undefined) it.index = index;
    if (listName) it.item_list_name = listName;
    return it;
  }
  function round(n) { return Math.round(n * 100) / 100; }
  function euro(n) { return '€ ' + n.toFixed(2).replace('.', ','); }

  function getCart() {
    try { return JSON.parse(localStorage.getItem('adh_cart') || '[]'); } catch (e) { return []; }
  }
  function setCart(c) { localStorage.setItem('adh_cart', JSON.stringify(c)); renderCartCount(); }
  function cartItems() {
    return getCart().map(function (l) { var p = product(l.id); return p ? item(p, l.qty) : null; })
      .filter(Boolean);
  }
  function cartValue(items) {
    return round(items.reduce(function (s, i) { return s + i.price * i.quantity; }, 0));
  }

  // ---------- opmaak ----------

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function renderShell() {
    var nav = cat.categories.map(function (c) {
      return '<a href="categorie.html?c=' + c.id + '">' + esc(c.name) + '</a>';
    }).join('');
    var header = document.createElement('header');
    header.innerHTML =
      '<div class="testbar">Testomgeving van Adwise. Geen echte winkel, geen echte bestellingen.' +
      (sc.list.length ? ' Actieve scenario\'s: <code>' + esc(sc.list.join(', ')) + '</code>' : '') + '</div>' +
      '<div class="top"><a class="logo" href="index.html">' + esc(cfg.siteName || 'Testshop') + '</a>' +
      '<nav>' + nav + '<a href="offerte.html">Offerte</a><a href="nieuwsbrief.html">Nieuwsbrief</a>' +
      '<a href="contact.html">Contact</a></nav>' +
      '<a class="cartlink" href="winkelwagen.html" data-testid="cart-link">Winkelwagen (<span id="cartcount">0</span>)</a></div>';
    document.body.insertBefore(header, document.body.firstChild);
    var footer = document.createElement('footer');
    footer.innerHTML = '<p>' + esc(cfg.siteName || '') + ' is een fictieve winkel voor het testen van de Adwise Data Hub.</p>' +
      '<p><a href="#" onclick="klaro.show();return false;">Cookie-instellingen</a></p>';
    document.body.appendChild(footer);
    renderCartCount();
  }
  function renderCartCount() {
    var el = document.getElementById('cartcount');
    if (el) el.textContent = getCart().reduce(function (s, l) { return s + l.qty; }, 0);
  }

  function productCard(p, index, listName) {
    return '<div class="card"><div class="img" aria-hidden="true">' + esc(p.name.charAt(0)) + '</div>' +
      '<h3>' + esc(p.name) + '</h3><p class="price">' + euro(p.price) + '</p>' +
      '<a class="btn" data-testid="product-link" data-id="' + p.id + '" data-index="' + index + '" data-list="' + esc(listName) + '" ' +
      'href="product.html?id=' + p.id + '">Bekijk</a></div>';
  }

  function bindSelectItem() {
    app.querySelectorAll('[data-testid="product-link"]').forEach(function (a) {
      a.addEventListener('click', function () {
        var p = product(a.getAttribute('data-id'));
        var list = a.getAttribute('data-list');
        track('select_item', { ecommerce: { item_list_name: list, items: [item(p, 1, +a.getAttribute('data-index'), list)] } });
      });
    });
  }

  function listPage(title, products, listName) {
    app.innerHTML = '<h1>' + esc(title) + '</h1><div class="grid">' +
      products.map(function (p, i) { return productCard(p, i, listName); }).join('') + '</div>';
    track('view_item_list', {
      ecommerce: {
        item_list_name: listName,
        items: products.map(function (p, i) { return item(p, 1, i, listName); })
      }
    });
    bindSelectItem();
  }

  function formHandler(id, fn) {
    var f = document.getElementById(id);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      fn(f);
    });
  }

  // ---------- pagina's ----------

  var pages = {
    home: function () {
      listPage('Uitgelicht', cat.products.slice(0, 6), 'Uitgelicht');
    },

    categorie: function () {
      var c = new URLSearchParams(location.search).get('c') || cat.categories[0].id;
      listPage(categoryName(c), cat.products.filter(function (p) { return p.category === c; }), categoryName(c));
    },

    product: function () {
      var p = product(new URLSearchParams(location.search).get('id')) || cat.products[0];
      app.innerHTML = '<div class="pdp"><div class="img big" aria-hidden="true">' + esc(p.name.charAt(0)) + '</div><div>' +
        '<h1>' + esc(p.name) + '</h1><p class="price">' + euro(p.price) + '</p>' +
        '<p>Merk: ' + esc(p.brand) + ' · Categorie: ' + esc(categoryName(p.category)) + '</p>' +
        '<label>Aantal <input id="qty" type="number" min="1" max="5" value="1"></label> ' +
        '<button class="btn" data-testid="add-to-cart">In winkelwagen</button>' +
        '<p id="added" class="note" hidden>Toegevoegd. <a href="winkelwagen.html" data-testid="go-to-cart">Naar winkelwagen</a></p>' +
        '</div></div>';
      track('view_item', { ecommerce: { currency: CUR, value: p.price, items: [item(p, 1)] } });
      app.querySelector('[data-testid="add-to-cart"]').addEventListener('click', function () {
        var qty = Math.max(1, parseInt(document.getElementById('qty').value, 10) || 1);
        var c = getCart();
        var line = c.filter(function (l) { return l.id === p.id; })[0];
        if (line) line.qty += qty; else c.push({ id: p.id, qty: qty });
        setCart(c);
        track('add_to_cart', { ecommerce: { currency: CUR, value: round(p.price * qty), items: [item(p, qty)] } });
        document.getElementById('added').hidden = false;
      });
    },

    winkelwagen: function () {
      var items = cartItems();
      if (!items.length) {
        app.innerHTML = '<h1>Winkelwagen</h1><p>Je winkelwagen is leeg. <a href="index.html">Verder winkelen</a></p>';
        return;
      }
      app.innerHTML = '<h1>Winkelwagen</h1><table class="cart"><tr><th>Product</th><th>Aantal</th><th>Prijs</th><th></th></tr>' +
        items.map(function (i) {
          return '<tr><td>' + esc(i.item_name) + '</td><td>' + i.quantity + '</td><td>' + euro(i.price * i.quantity) + '</td>' +
            '<td><button class="link" data-testid="remove-item" data-id="' + i.item_id + '">Verwijderen</button></td></tr>';
        }).join('') +
        '<tr class="total"><td>Totaal</td><td></td><td>' + euro(cartValue(items)) + '</td><td></td></tr></table>' +
        '<a class="btn" href="checkout.html" data-testid="checkout-button">Afrekenen</a>';
      track('view_cart', { ecommerce: { currency: CUR, value: cartValue(items), items: items } });
      app.querySelectorAll('[data-testid="remove-item"]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-id');
          var removed = items.filter(function (i) { return i.item_id === id; })[0];
          setCart(getCart().filter(function (l) { return l.id !== id; }));
          track('remove_from_cart', { ecommerce: { currency: CUR, value: round(removed.price * removed.quantity), items: [removed] } });
          pages.winkelwagen();
        });
      });
    },

    checkout: function () {
      var items = cartItems();
      if (!items.length) { location.href = 'winkelwagen.html'; return; }
      var value = cartValue(items);
      app.innerHTML = '<h1>Afrekenen</h1><form id="checkout" class="form">' +
        '<p>Vul niets echts in: dit is een testwinkel. De velden zijn vooraf ingevuld.</p>' +
        '<label>Naam <input name="naam" value="Test Persoon"></label>' +
        '<label>Bezorging <select name="shipping" data-testid="shipping"><option value="standaard">Standaard (gratis)</option>' +
        '<option value="express">Express (€ 6,95)</option><option value="afhalen">Afhalen</option></select></label>' +
        '<label>Betaalwijze <select name="payment" data-testid="payment"><option value="ideal">iDEAL</option>' +
        '<option value="creditcard">Creditcard</option><option value="achteraf">Achteraf betalen</option></select></label>' +
        '<p>Totaal: <strong>' + euro(value) + '</strong></p>' +
        '<button class="btn" type="submit" data-testid="place-order">Bestelling plaatsen</button></form>';
      track('begin_checkout', { ecommerce: { currency: CUR, value: value, items: items } });
      formHandler('checkout', function (f) {
        var shipTier = f.shipping.value;
        var shipping = shipTier === 'express' ? 6.95 : 0;
        track('add_shipping_info', { ecommerce: { currency: CUR, value: value, shipping_tier: shipTier, items: items } });
        track('add_payment_info', { ecommerce: { currency: CUR, value: value, payment_type: f.payment.value, items: items } });
        var order = {
          transaction_id: 'T' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1000),
          value: round(value + shipping),
          tax: round((value + shipping) * 21 / 121),
          shipping: shipping,
          items: items,
          pushed: false
        };
        sessionStorage.setItem('adh_order', JSON.stringify(order));
        setCart([]);
        setTimeout(function () { location.href = 'bedankt.html'; }, 300);
      });
    },

    bedankt: function () {
      var order = null;
      try { order = JSON.parse(sessionStorage.getItem('adh_order') || 'null'); } catch (e) { order = null; }
      if (!order) {
        app.innerHTML = '<h1>Bedankt</h1><p>Geen bestelling gevonden.</p>';
        return;
      }
      app.innerHTML = '<h1>Bedankt voor je bestelling</h1><p>Bestelnummer <code data-testid="order-id">' +
        esc(order.transaction_id) + '</code>, totaal ' + euro(order.value) + '.</p>' +
        '<p class="note">Er wordt niets geleverd: dit is een testwinkel.</p>';
      if (!order.pushed) {
        track('purchase', {
          ecommerce: {
            transaction_id: order.transaction_id, value: order.value, tax: order.tax,
            shipping: order.shipping, currency: CUR, items: order.items
          }
        });
        order.pushed = true;
        sessionStorage.setItem('adh_order', JSON.stringify(order));
      }
    },

    offerte: function () {
      app.innerHTML = '<h1>Offerte aanvragen</h1><p>Voor groepen en verenigingen. Testformulier, er wordt niets verstuurd.</p>' +
        '<form id="lead" class="form"><label>Naam <input name="naam" value="Test Persoon"></label>' +
        '<label>Organisatie <input name="org" value="Testvereniging"></label>' +
        '<label>Onderwerp <select name="onderwerp"><option>Groepsuitrusting</option><option>Verhuur</option></select></label>' +
        '<button class="btn" type="submit" data-testid="lead-submit">Aanvraag versturen</button></form>' +
        '<p id="done" class="note" hidden>Bedankt, je aanvraag is ontvangen.</p>';
      formHandler('lead', function (f) {
        track('generate_lead', {
          form_id: 'offerte', form_name: 'Offerteaanvraag', lead_type: f.onderwerp.value,
          currency: CUR, value: 50
        });
        f.hidden = true;
        document.getElementById('done').hidden = false;
      });
    },

    nieuwsbrief: function () {
      app.innerHTML = '<h1>Nieuwsbrief</h1><p>Testformulier, er wordt niets verstuurd.</p>' +
        '<form id="signup" class="form"><label>E-mailadres <input name="email" value="test@example.com"></label>' +
        '<button class="btn" type="submit" data-testid="signup-submit">Aanmelden</button></form>' +
        '<p id="done" class="note" hidden>Je bent aangemeld.</p>';
      formHandler('signup', function (f) {
        track('sign_up', { method: 'nieuwsbrief' });
        f.hidden = true;
        document.getElementById('done').hidden = false;
      });
    },

    contact: function () {
      app.innerHTML = '<h1>Contact</h1><p>Testformulier, er wordt niets verstuurd.</p>' +
        '<form id="contact" class="form"><label>Vraag <textarea name="vraag">Testvraag</textarea></label>' +
        '<button class="btn" type="submit" data-testid="contact-submit">Versturen</button></form>' +
        '<p id="done" class="note" hidden>Bedankt voor je vraag.</p>';
      formHandler('contact', function (f) {
        track('contact_submit', { form_id: 'contact', form_name: 'Contactformulier' });
        f.hidden = true;
        document.getElementById('done').hidden = false;
      });
    }
  };

  renderShell();
  (pages[page] || pages.home)();
})();
