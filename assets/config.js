// Instellingen van de testwebsite. Dit is het enige bestand dat aangepast hoeft te worden
// zodra GTM en de servercontainer klaarstaan.
window.ADH_CONFIG = {
  siteName: 'Bergwerk Outdoor',

  // Web-GTM-container, bijvoorbeeld 'GTM-ABC1234'. Leeg = GTM wordt niet geladen.
  gtmId: 'GTM-MW3S4JD3',

  // Servercontainer bij Stape, bijvoorbeeld 'https://sgtm.example.com'. Alleen gebruikt
  // in sessies met ?sgtm=1 (Stape gratis: max 10.000 requests per maand).
  serverContainerUrl: '',

  // Scenario's die voor ALLE bezoekers actief zijn, ook zonder ?scenario=. Bedoeld voor
  // tests waarbij geen URL-parameter meegegeven kan worden, zoals de consentcrawler.
  // Bijvoorbeeld: ['cookie_before_consent']. Normaal leeg laten.
  defaultScenarios: [],

  currency: 'EUR'
};
