#!/usr/bin/env node
// Verkeersscript voor de testwebsite. Draait echte browsersessies (Chrome via Playwright),
// zodat de echte tags en de echte consentbanner meedoen.
//
// Voorbeelden:
//   node runner/run.mjs --sessions 5 --journey purchase --consent accept
//   node runner/run.mjs --sessions 3 --journey purchase --scenario missing_transaction_id
//   node runner/run.mjs --mode baseline --minutes 15
//   node runner/run.mjs --sessions 2 --journey lead --sgtm      (telt mee voor Stape)
//   node runner/run.mjs --list-scenarios
//
// Opties:
//   --base <url>          standaard https://bgroot-sudo.github.io/adh-testlab
//   --sessions <n>        aantal sessies (standaard 1)
//   --journey <j>         browse | purchase | lead | signup | contact | mix (standaard mix)
//   --consent <c>         accept | reject | none | mix (standaard mix: 70/20/10)
//   --scenario <a,b>      scenario's voor deze sessies (zie --list-scenarios)
//   --sgtm                GA4 via de servercontainer (alleen als die in config.js staat)
//   --run <id>            label voor deze testrun (standaard tijdstempel)
//   --concurrency <n>     parallelle sessies (standaard 2)
//   --mode baseline       basisverkeer voor een tijdvak, zie --minutes
//   --minutes <n>         lengte van het tijdvak in baseline-modus (standaard 15)
//   --headed              browser zichtbaar
//   --quiet               alleen de samenvatting
import { chromium } from 'playwright';
import { mkdirSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

// Doelen voor het basisverkeer, gemeten in GA4 (alleen sessies met toestemming tellen
// volledig mee). Dekt de signaleringsklassen uit de SLA: >20/u, 5-20/u, <10/dag.
const BASELINE_PER_HOUR = { purchase: 25, lead: 8, signup: 3 / 24, contact: 2, browse: 30 };

const SCENARIOS = [
  'missing_transaction_id', 'value_as_string', 'wrong_currency', 'missing_items', 'item_missing_id',
  'renamed_purchase', 'duplicate_purchase', 'no_ecommerce_clear', 'unknown_event', 'lead_missing_form_id',
  'pii_email', 'long_value', 'silent_purchase', 'silent_lead', 'silent_signup', 'no_gtm', 'cookie_before_consent'
];

const USER_AGENTS = [
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', viewport: { width: 1366, height: 768 } },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', viewport: { width: 1440, height: 900 } },
  { ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', viewport: { width: 412, height: 915 }, mobile: true }
];

function parseArgs(argv) {
  const a = { base: 'https://bgroot-sudo.github.io/adh-testlab', sessions: 1, journey: 'mix', consent: 'mix',
    scenario: '', sgtm: false, run: '', concurrency: 2, mode: '', minutes: 15, headed: false, quiet: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '');
    const flags = ['sgtm', 'headed', 'quiet', 'list-scenarios'];
    if (flags.includes(k)) { a[k] = true; continue; }
    a[k] = argv[++i];
  }
  a.sessions = parseInt(a.sessions, 10);
  a.concurrency = parseInt(a.concurrency, 10);
  a.minutes = parseFloat(a.minutes);
  a.base = a.base.replace(/\/$/, '');
  if (!a.run) a.run = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13);
  return a;
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const think = () => sleep(400 + Math.random() * 1200);

function pickConsent(mode) {
  if (mode !== 'mix') return mode;
  const r = Math.random();
  return r < 0.7 ? 'accept' : r < 0.9 ? 'reject' : 'none';
}
function pickJourney(mode) {
  if (mode !== 'mix') return mode;
  const r = Math.random();
  return r < 0.55 ? 'browse' : r < 0.85 ? 'purchase' : r < 0.95 ? 'lead' : 'contact';
}

// Rondt een verwacht aantal af met toeval, zodat 0,3 sessie gemiddeld 0,3 sessie oplevert.
function stochastic(x) { return Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0); }

function baselinePlan(minutes) {
  const f = minutes / 60;
  const plan = [];
  for (const [journey, perHour] of Object.entries(BASELINE_PER_HOUR)) {
    // Conversies tellen in GA4 alleen volledig mee met toestemming: daarom vaker
    // accepteren in conversiesessies, zodat het doel in GA4 ongeveer gehaald wordt.
    const n = stochastic(perHour * f);
    for (let i = 0; i < n; i++) {
      const consent = journey === 'browse' ? pickConsent('mix') : (Math.random() < 0.9 ? 'accept' : 'reject');
      plan.push({ journey, consent });
    }
  }
  return plan.sort(() => Math.random() - 0.5);
}

async function handleConsent(page, consent) {
  if (consent === 'none') return;
  const sel = consent === 'accept' ? '.cookie-notice .cm-btn-success' : '.cookie-notice .cn-decline';
  try {
    await page.locator(sel).first().click({ timeout: 5000 });
  } catch {
    // Banner niet getoond (keuze al opgeslagen) of niet geladen: doorgaan.
  }
}

async function goto(page, base, path) {
  await page.goto(base + '/' + path, { waitUntil: 'load' });
  await think();
}

async function runJourney(page, base, journey) {
  switch (journey) {
    case 'browse': {
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const links = page.locator('[data-testid="product-link"]');
        if (await links.count()) {
          await links.nth(Math.floor(Math.random() * (await links.count()))).click();
          await page.waitForLoadState('load');
          await think();
        }
        await goto(page, base, pick(['categorie.html?c=tenten', 'categorie.html?c=rugzakken', 'categorie.html?c=slaapzakken', 'categorie.html?c=kookgerei']));
      }
      break;
    }
    case 'purchase': {
      const links = page.locator('[data-testid="product-link"]');
      await links.nth(Math.floor(Math.random() * (await links.count()))).click();
      await page.waitForLoadState('load');
      await think();
      await page.locator('[data-testid="add-to-cart"]').click();
      await think();
      await goto(page, base, 'winkelwagen.html');
      await page.locator('[data-testid="checkout-button"]').click();
      await page.waitForLoadState('load');
      await think();
      await page.selectOption('[data-testid="shipping"]', pick(['standaard', 'express', 'afhalen']));
      await page.selectOption('[data-testid="payment"]', pick(['ideal', 'creditcard', 'achteraf']));
      await Promise.all([page.waitForURL(/bedankt\.html/, { timeout: 10000 }), page.locator('[data-testid="place-order"]').click()]);
      await page.waitForLoadState('load');
      await sleep(1500);
      break;
    }
    case 'lead':
      await goto(page, base, 'offerte.html');
      await page.locator('[data-testid="lead-submit"]').click();
      await sleep(1500);
      break;
    case 'signup':
      await goto(page, base, 'nieuwsbrief.html');
      await page.locator('[data-testid="signup-submit"]').click();
      await sleep(1500);
      break;
    case 'contact':
      await goto(page, base, 'contact.html');
      await page.locator('[data-testid="contact-submit"]').click();
      await sleep(1500);
      break;
    default:
      throw new Error('Onbekende journey: ' + journey);
  }
}

async function session(browser, args, spec, index) {
  const device = pick(USER_AGENTS);
  const context = await browser.newContext({
    userAgent: device.ua, viewport: device.viewport, isMobile: !!device.mobile,
    locale: 'nl-NL', timezoneId: 'Europe/Amsterdam'
  });
  const events = [];
  // De site meldt elke dataLayer-push met een event via window.__adhReport.
  await context.exposeBinding('__adhReport', (_src, name) => { if (name !== 'adh_context') events.push(name); });
  const page = await context.newPage();
  const params = new URLSearchParams({ scenario: args.scenario || 'none', run: args.run, sgtm: args.sgtm ? '1' : '0' });
  const started = Date.now();
  let error = null;
  try {
    await page.goto(args.base + '/index.html?' + params.toString(), { waitUntil: 'load' });
    await sleep(800);
    await handleConsent(page, spec.consent);
    await think();
    await runJourney(page, args.base, spec.journey);
  } catch (e) {
    error = e.message.split('\n')[0];
  }
  await context.close();
  return { i: index, journey: spec.journey, consent: spec.consent, ms: Date.now() - started, events, error };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args['list-scenarios']) { console.log(SCENARIOS.join('\n')); return; }
  const scen = args.scenario ? args.scenario.split(',').filter(Boolean) : [];
  const bad = scen.filter((s) => !SCENARIOS.includes(s));
  if (bad.length) throw new Error('Onbekende scenario\'s: ' + bad.join(', '));

  const plan = args.mode === 'baseline'
    ? baselinePlan(args.minutes)
    : Array.from({ length: args.sessions }, () => ({ journey: pickJourney(args.journey), consent: pickConsent(args.consent) }));

  const browser = await chromium.launch({ channel: 'chrome', headless: !args.headed });
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < plan.length) {
      const i = next++;
      const r = await session(browser, args, plan[i], i + 1);
      results.push(r);
      if (!args.quiet) console.log(JSON.stringify(r));
    }
  };
  await Promise.all(Array.from({ length: Math.min(args.concurrency, plan.length || 1) }, worker));
  await browser.close();

  const outDir = join(HERE, 'output');
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, args.run + '.jsonl');
  for (const r of results) appendFileSync(file, JSON.stringify({ run: args.run, scenario: args.scenario, sgtm: args.sgtm, ...r }) + '\n');

  const count = (pred) => results.filter(pred).length;
  const summary = {
    run: args.run, base: args.base, mode: args.mode || 'sessions', scenario: args.scenario || 'none', sgtm: args.sgtm,
    sessions: results.length, errors: count((r) => r.error),
    by_journey: results.reduce((m, r) => ({ ...m, [r.journey]: (m[r.journey] || 0) + 1 }), {}),
    by_consent: results.reduce((m, r) => ({ ...m, [r.consent]: (m[r.consent] || 0) + 1 }), {}),
    purchases: count((r) => r.journey === 'purchase' && !r.error),
    log: file
  };
  console.log('SAMENVATTING ' + JSON.stringify(summary));
  if (summary.errors) process.exitCode = 1;
}

main().catch((e) => { console.error(e.message); process.exit(2); });
