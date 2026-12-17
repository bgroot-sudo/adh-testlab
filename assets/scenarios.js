// Scenario's: bewuste afwijkingen om de Data Hub te testen.
//
// Activeren per sessie:   ?scenario=missing_transaction_id,pii_email
// Wissen:                 ?scenario=none
// Server-side sessie:     ?sgtm=1   (GA4 via de servercontainer, telt mee voor Stape)
// Testrun markeren:       ?run=<id> (komt mee in het event adh_context)
//
// Daarnaast gelden de scenario's uit ADH_CONFIG.defaultScenarios voor iedereen.
(function () {
  var DEFINITIONS = {
    // Data Layer Monitor: inhoud van events
    missing_transaction_id: 'purchase zonder transaction_id',
    value_as_string: 'value als tekst in plaats van getal (add_to_cart en purchase)',
    wrong_currency: "currency 'euro' in plaats van 'EUR'",
    missing_items: 'purchase zonder items',
    item_missing_id: 'items zonder item_id',
    renamed_purchase: "event 'Purchase' in plaats van 'purchase'",
    duplicate_purchase: 'purchase twee keer gepusht',
    no_ecommerce_clear: 'geen { ecommerce: null } voor een ecommerce-event',
    unknown_event: "extra event 'adh_onbekend_event' bij elke pagina",
    lead_missing_form_id: 'generate_lead zonder form_id',
    pii_email: 'e-mailadres en telefoonnummer in eventparameters',
    long_value: 'parameter met een waarde van 10.000 tekens',

    // Stilte vanuit de site (de rest van de site blijft meten)
    silent_purchase: 'bedankpagina pusht geen purchase',
    silent_lead: 'offerteformulier pusht geen generate_lead',
    silent_signup: 'nieuwsbrief pusht geen sign_up',
    no_gtm: 'GTM wordt niet geladen: hele site stil voor alle tags',

    // Consent Monitor
    cookie_before_consent: 'zet een _fbp-cookie vóór de consentkeuze'
  };

  var KEY = 'adh_scenarios';
  var params = new URLSearchParams(location.search);
  var fromUrl = params.get('scenario');
  if (fromUrl !== null) {
    if (fromUrl === 'none' || fromUrl === '') sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, fromUrl);
  }
  if (params.get('sgtm') !== null) sessionStorage.setItem('adh_sgtm', params.get('sgtm') === '1' ? '1' : '0');
  if (params.get('run') !== null) sessionStorage.setItem('adh_run', params.get('run'));

  var cfg = window.ADH_CONFIG || {};
  var active = {};
  (cfg.defaultScenarios || []).forEach(function (s) { active[s] = true; });
  (sessionStorage.getItem(KEY) || '').split(',').forEach(function (s) {
    s = s.trim();
    if (s) active[s] = true;
  });

  var unknown = Object.keys(active).filter(function (s) { return !DEFINITIONS[s]; });
  if (unknown.length) console.warn('[adh] onbekende scenario\'s:', unknown.join(', '));

  window.ADH_SCENARIOS = {
    definitions: DEFINITIONS,
    active: active,
    list: Object.keys(active).filter(function (s) { return DEFINITIONS[s]; }),
    on: function (name) { return !!active[name]; },
    sgtm: sessionStorage.getItem('adh_sgtm') === '1',
    runId: sessionStorage.getItem('adh_run') || ''
  };

  // Cookie vóór de consentkeuze, direct bij het laden.
  if (active.cookie_before_consent && document.cookie.indexOf('_fbp=') === -1) {
    var v = 'fb.1.' + Date.now() + '.' + Math.floor(Math.random() * 1e10);
    document.cookie = '_fbp=' + v + '; path=/; max-age=7776000; SameSite=Lax';
  }
})();
