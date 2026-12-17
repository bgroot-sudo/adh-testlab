# adh-testlab

Testwebsite voor scenario's van de Adwise Data Hub (Jira ADB-1). Een fictieve outdoorwinkel,
"Bergwerk Outdoor", met nepdata en zonder klantgegevens. Live op
https://bgroot-sudo.github.io/adh-testlab/ (niet geïndexeerd).

## Wat erin zit

| Onderdeel | Waar |
|---|---|
| Pagina's: home, categorie, product, winkelwagen, checkout, bedankt, offerte, nieuwsbrief, contact | `*.html`, gerenderd door `assets/site.js` |
| GA4-ecommerce-events en leadevents in de dataLayer | `assets/site.js` |
| Consent mode v2 met Klaro (standaard `denied`) | `assets/consent.js` |
| Scenario's: bewuste afwijkingen | `assets/scenarios.js` |
| Instellingen: GTM-ID, servercontainer, scenario's voor iedereen | `assets/config.js` |
| Verkeersscript (Playwright, echte Chrome) | `runner/run.mjs` |
| Gepland of handmatig verkeer vanuit GitHub | `.github/workflows/verkeer.yml` |

## Events

`view_item_list`, `select_item`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`,
`begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase`, `generate_lead`, `sign_up`,
`contact_submit`, plus `consent_update` en bij elke pagina `adh_context` (paginatype, actieve
scenario's, run-id, sGTM-vlag en `server_container_url`).

## Scenario's

Per sessie via de URL: `?scenario=missing_transaction_id,pii_email`. Wissen met `?scenario=none`.
Voor iedereen (ook voor de consentcrawler): `defaultScenarios` in `assets/config.js`.

| Scenario | Afwijking |
|---|---|
| `missing_transaction_id` | purchase zonder transaction_id |
| `value_as_string` | value als tekst (add_to_cart, purchase) |
| `wrong_currency` | currency 'euro' |
| `missing_items` | purchase zonder items |
| `item_missing_id` | items zonder item_id |
| `renamed_purchase` | event 'Purchase' |
| `duplicate_purchase` | purchase twee keer |
| `no_ecommerce_clear` | geen `{ ecommerce: null }` vooraf |
| `unknown_event` | extra event `adh_onbekend_event` |
| `lead_missing_form_id` | generate_lead zonder form_id |
| `pii_email` | e-mailadres en telefoonnummer in parameters |
| `long_value` | parameter van 10.000 tekens |
| `silent_purchase`, `silent_lead`, `silent_signup` | event wordt niet gepusht |
| `no_gtm` | GTM wordt niet geladen |
| `cookie_before_consent` | `_fbp`-cookie vóór de consentkeuze |

Overige URL-parameters: `?sgtm=1` (GA4 via de servercontainer, telt mee voor Stape gratis,
max 10.000 requests per maand) en `?run=<id>` (label voor een testrun).

## Verkeer sturen

```bash
npm install
node runner/run.mjs --sessions 5 --journey purchase --consent accept
node runner/run.mjs --sessions 3 --journey purchase --scenario missing_transaction_id
node runner/run.mjs --mode baseline --minutes 15
node runner/run.mjs --list-scenarios
```

Standaard tegen de live site; `--base http://localhost:8765` voor lokaal. Elke run schrijft een
regel per sessie naar `runner/output/<run>.jsonl`. Het script gebruikt de geïnstalleerde
Google Chrome (`channel: chrome`), er wordt geen aparte browser gedownload.

Basisverkeer (`--mode baseline`) mikt per uur op ongeveer 25 aankopen, 8 leads, 2 contacten en
30 browsesessies, en op 3 aanmeldingen per dag. Daarmee komen alle signaleringsklassen uit de
SLA voor (meer dan 20 per uur, 5 tot 20 per uur, minder dan 10 per dag).

Vanuit GitHub: Actions, "Testverkeer", Run workflow. Het schema voor elk kwartier staat uit
tot GTM en GA4 zijn ingesteld.

## Nog in te vullen

- `gtmId` en `serverContainerUrl` in `assets/config.js`
- In GTM: GA4-tag, Data Guard-tag, Tag Monitor-template; GA4 via `server_container_url` uit de
  dataLayer voor sessies met `adh_sgtm = true`
- Teller voor Stape-requests in het script (zodra de servercontainer er is)
