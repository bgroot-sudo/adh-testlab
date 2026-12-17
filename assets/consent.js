// Consent mode v2 met Klaro. Moet vóór GTM geladen worden: de standaardstand is 'denied'.
window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }

gtag('consent', 'default', {
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  functionality_storage: 'granted',
  security_storage: 'granted',
  wait_for_update: 500
});

(function () {
  var state = { analytics: false, marketing: false };

  function pushUpdate() {
    gtag('consent', 'update', {
      analytics_storage: state.analytics ? 'granted' : 'denied',
      ad_storage: state.marketing ? 'granted' : 'denied',
      ad_user_data: state.marketing ? 'granted' : 'denied',
      ad_personalization: state.marketing ? 'granted' : 'denied'
    });
    window.dataLayer.push({
      event: 'consent_update',
      consent_analytics: state.analytics ? 'granted' : 'denied',
      consent_marketing: state.marketing ? 'granted' : 'denied'
    });
  }

  window.klaroConfig = {
    version: 1,
    elementID: 'klaro',
    storageMethod: 'cookie',
    cookieName: 'adh_consent',
    cookieExpiresAfterDays: 180,
    default: false,
    mustConsent: false,
    acceptAll: true,
    hideDeclineAll: false,
    hideLearnMore: false,
    noticeAsModal: false,
    lang: 'nl',
    translations: {
      nl: {
        consentNotice: {
          description: 'Deze testwebsite gebruikt cookies voor statistiek en marketing. Het is een testomgeving van Adwise zonder echte producten.'
        },
        purposes: { analytics: 'Statistiek', marketing: 'Marketing' },
        'google-analytics': { description: 'Meet hoe de site gebruikt wordt (GA4).' },
        'google-ads': { description: 'Advertentiemeting en remarketing.' }
      }
    },
    services: [
      {
        name: 'google-analytics',
        title: 'Google Analytics',
        purposes: ['analytics'],
        cookies: [/^_ga/],
        callback: function (consent) { state.analytics = !!consent; }
      },
      {
        name: 'google-ads',
        title: 'Google Ads',
        purposes: ['marketing'],
        cookies: [/^_gcl/, /^_fbp/],
        callback: function (consent) { state.marketing = !!consent; }
      }
    ],
    // Klaro roept dit per dienst aan; samenvoegen tot één update per keuze.
    callback: function () {
      clearTimeout(window.__adhConsentTimer);
      window.__adhConsentTimer = setTimeout(pushUpdate, 0);
    }
  };
})();
