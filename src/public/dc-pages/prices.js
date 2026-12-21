/* Site-wide prices, set in the admin under Course Information → Prices and offers.
   window.cdePrices.now      the prices to show right away (last fetched, or the defaults)
   window.cdePrices.load()   a promise of the latest prices from the backend
   window.cdePrices.inr(n)   "₹13,999"
   Plain pages can also mark elements: <span data-price="courseNow">₹13,999</span>. */
(function () {
  var API = 'https://casaele.onrender.com/api/course-info';
  var KEY = 'cde-prices';
  var DEFAULTS = {
    priceWeekday: 15999, priceWeekend: 17499,
    foundingPriceWeekday: 13999, foundingPriceWeekend: 15499, foundingOfferEnd: '',
    referralDiscount: 500, bookingDiscount: 1000, waitlistDiscount: 600, deleWaitlistDiscount: 999,
    delePriceA2: 4999, delePriceB1: 4299, delePriceB2: 4999,
    deleEarlyBirdDiscount: 400, deleStudyPartnerDiscount: 200,
    consultation30: 549, consultation60: 999,
    clubLowerMonthly: 2200, clubLowerBimonthly: 4200, clubLowerFourmonth: 8000,
    clubHigherMonthly: 2400, clubHigherBimonthly: 4480, clubHigherFourmonth: 8480,
    clubLowerMonthlyUsd: 27, clubLowerBimonthlyUsd: 52, clubLowerFourmonthUsd: 99,
    clubHigherMonthlyUsd: 30, clubHigherBimonthlyUsd: 55, clubHigherFourmonthUsd: 105
  };
  function inr(n) { return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
  function derive(saved) {
    var p = {};
    Object.keys(DEFAULTS).forEach(function (k) { p[k] = saved && saved[k] != null && saved[k] !== '' ? saved[k] : DEFAULTS[k]; });
    var today = new Date().toISOString().slice(0, 10);
    p.foundingOn = !p.foundingOfferEnd || p.foundingOfferEnd >= today;
    p.courseNow = p.foundingOn ? p.foundingPriceWeekday : p.priceWeekday;          // the lowest course price today
    p.courseWeekendNow = p.foundingOn ? p.foundingPriceWeekend : p.priceWeekend;
    p.courseWaitlist = Math.max(0, p.courseNow - p.waitlistDiscount);
    return p;
  }
  function paint(p) {
    document.querySelectorAll('[data-price]').forEach(function (e) {
      var v = p[e.getAttribute('data-price')];
      if (typeof v === 'number') e.textContent = inr(v);
    });
  }
  var cached = null;
  try { cached = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) {}
  var api = { now: derive(cached), inr: inr, derive: derive, paint: paint, _p: null };
  api.load = function () {
    if (!api._p) api._p = fetch(API).then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        var s = (d && d.settings) || {};
        try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
        api.now = derive(s); return api.now;
      })
      .catch(function () { return api.now; });
    return api._p;
  };
  window.cdePrices = api;
  function start() { paint(api.now); api.load().then(paint); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
