"use strict";
/* AAFC Quick Audit frontend — no frameworks, no analytics, no tracking. */

const form = document.getElementById("audit-form");
const urlInput = document.getElementById("url");
const goBtn = document.getElementById("go");
const statusEl = document.getElementById("status");
const reportEl = document.getElementById("report");

// Plain-language one-liner per check, written for the shop owner reading
// the report — rendered under each finding's title when a key exists.
const SHOP_LINE = {
  cta: "Customers may not see a way to book.",
  forms: "A form on this page is hard to fill in on a phone.",
  https: "The browser may warn people before they reach you.",
  viewport: "The site may look broken on a phone.",
  title: "Google may not know the shop's name.",
  meta_description: "Google has nothing useful to show under your name.",
  h1: "The main headline on the page is missing or duplicated.",
  img_alt: "Some photos have no description (bad for search and accessibility).",
  broken_links: "A button or menu item on this page goes nowhere.",
  ttfb: "The site is slow to start loading.",
  page_weight: "This page is heavy; phones will feel it.",
  fetch: "We could not load this page at all.",
  http_status: "This page is erroring instead of showing the shop.",
  indexability: "This page tells Google not to show it.",
  open_graph: "A texted link will preview poorly.",
  structured_data: "Google has no structured 'this is a barbershop' signal.",
};

function showStatus(html) {
  statusEl.innerHTML = html;
  statusEl.classList.remove("hidden");
}
function hideReport() {
  reportEl.classList.add("hidden");
  reportEl.innerHTML = "";
}
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const SEV_LABEL = { critical: "Critical", warning: "Warning", info: "Improvement" };

function findingHTML(f) {
  const sev = SEV_LABEL[f.severity] || f.severity;
  return (
    '<article class="finding">' +
    "<h3><span class='sev " + esc(f.severity) + "'>" + esc(sev) + "</span>" +
    esc(f.title) + "</h3>" +
    (SHOP_LINE[f.check]
      ? "<p class='shop-line'>" + esc(SHOP_LINE[f.check]) + "</p>"
      : "") +
    "<p><strong>What we found:</strong> " + esc(f.evidence) + "</p>" +
    "<p><strong>Why it matters:</strong> " + esc(f.why_it_matters) + "</p>" +
    "<p><strong>The fix:</strong> " + esc(f.recommended_fix) + "</p>" +
    "<p class='page'>Seen on: " + esc(f.page) +
    (f.page_kind && f.page_kind !== "content" ? " (" + esc(f.page_kind) + " page)" : "") +
    "</p></article>"
  );
}

function renderReport(payload) {
  const r = payload.result || {};
  const status = (payload.status || r.status || "UNKNOWN").toUpperCase();
  const badgeClass = status === "COMPLETE" ? "complete" : status === "PARTIAL" ? "partial" : "blocked";
  const SEV_ORDER = { critical: 0, warning: 1, info: 2 };
  // Shop-first pin: within the same severity, booking-path checks surface
  // first so the owner reads book/call/mobile/loading items before the rest.
  const SHOP_PIN = {cta:0, forms:1, viewport:2, https:3, fetch:4, http_status:5, broken_links:6, ttfb:7};
  const findings = (r.findings || []).slice().sort((a, b) => {
    const sev = (SEV_ORDER[a.severity] ?? 3) - (SEV_ORDER[b.severity] ?? 3);
    if (sev !== 0) return sev;
    return (SHOP_PIN[a.check] ?? 20) - (SHOP_PIN[b.check] ?? 20);
  });
  // "Smaller items" split: info-level SEO/housekeeping findings render under a
  // collapsed <details> so booking/mobile/loading cards own the fold. Verified
  // against engine.py check names; nothing invented. NOTE: "robots_txt" and
  // "sitemap" are not engine checks, so they are not in this set.
  const NIT = new Set(["hsts","heading_order","lang","charset","canonical","open_graph","structured_data"]);
  const main = findings.filter(f => !NIT.has(f.check));
  const nits = findings.filter(f => NIT.has(f.check));
  // Count what the customer actually sees: every rendered finding card.
  // (The API's counts[] only covers score-driving findings; using it here
  // made the summary undercount the cards on screen.)
  const nCrit = findings.filter(f => f.severity === "critical").length;
  const nWarn = findings.filter(f => f.severity === "warning").length;
  const nInfo = findings.filter(f => f.severity === "info").length;

  let html = "<h2>Audit report</h2>";
  html += "<p><span class='badge " + badgeClass + "'>" + esc(status) + "</span> " +
          "<span class='page'>" + esc(r.audited_url || "") + "</span></p>";

  if (r.score == null) {
    html += "<p><strong>No score this run.</strong> " +
      "The site couldn't be loaded, so there was nothing to grade — fix the loading problem and run it again.</p>";
  } else {
    html += "<div class='score'><span class='n'>" + esc(r.score) + "<small>/100</small></span>";
    if (r.grade) html += "<span class='grade'>" + esc(r.grade) + "</span>";
    else html += "<span class='grade'>–</span>";
    html += "</div>";
    if (status === "PARTIAL") {
      html += "<p><em>Quick pass:</em> this was a quick pass (a few pages, about 40 seconds). " +
              "Some pages may not have been checked. It is enough to see if booking or mobile is " +
              "in trouble — not a complete audit.</p>";
    }
  }

  html += "<p>Checked <strong>" + esc(r.pages_crawled) + "</strong> page(s) in " +
          esc(r.elapsed_total) + "s — <strong>" + esc(nCrit) + "</strong> critical, " +
          "<strong>" + esc(nWarn) + "</strong> warnings, <strong>" + esc(nInfo) +
          "</strong> improvements.</p>";

  if (findings.length) {
    html += "<h2>Findings</h2>" + main.map(findingHTML).join("");
    if (nits.length) {
      html += "<details class='finding-more'><summary>Smaller items (" + esc(nits.length) + ")</summary>" +
              nits.map(findingHTML).join("") + "</details>";
    }
  } else if (r.score != null) {
    html += "<p>Nothing loud turned up on this quick pass. That is not a clean bill of health — " +
      "it means this checker did not see an obvious booking or load break on the pages it reached.</p>";
  }

  if (r.notes && r.notes.length) {
    html += "<h2>Notes</h2><ul class='notes'>" +
      r.notes.map(n => "<li>" + esc(n) + "</li>").join("") + "</ul>";
  }
  html += "<footer>Automated first pass by the AAFC audit engine (Quick Audit mode). " +
          "A human review should confirm critical findings before acting on them.</footer>";
  html += "<section class='next'><h2>What this check didn't do</h2>" +
          "<p>It didn't click the Book button, call the number, or fix anything — " +
          "it only read what your public pages show.</p>" +
          "<p>AAFC's paid pass is a booking-path upgrade for barbershops ($497–$997, no rebuild): " +
          "we make the path from 'I need a cut' to 'I'm booked' work on a phone.</p>" +
          "<p>To keep this page: print it or Save as PDF. Nothing is emailed from here.</p></section>";

  reportEl.innerHTML = html;
  reportEl.classList.remove("hidden");
  reportEl.scrollIntoView({ behavior: "smooth", block: "start" });
  reportEl.focus({ preventScroll: true });
}

let inFlight = false;
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (inFlight) return;
  inFlight = true;
  let url = urlInput.value.trim();
  if (!url) { inFlight = false; return; }
  if (!url.includes("://")) url = "https://" + url;
  goBtn.disabled = true;
  urlInput.disabled = true;
  goBtn.textContent = "Checking…";
  hideReport();
  showStatus("<span class='spin'></span> Checking <strong>" + esc(url) +
             "</strong> — about 40 seconds. Leave this tab open.");

  try {
    const resp = await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const payload = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      // Shop-English errors: fixed strings per status, never the raw payload.
      const SHOP_ERR = {400: "That doesn’t look like a public website. Try yourshop.com — no login pages.", 429: "Too many checks from this connection. Wait a minute and run it once more.", 500: "The checker hit a snag. Try again once. If it fails again, stop — don’t keep retrying."};
      showStatus("<strong>Couldn't run the check.</strong> " + (SHOP_ERR[resp.status] || "Try the shop’s public homepage URL."));
      return;
    }
    statusEl.classList.add("hidden");
    renderReport(payload);
  } catch (err) {
    // Never put raw error text on the page.
    showStatus("Couldn't reach the checker. Check your connection and try once more.");
  } finally {
    inFlight = false;
    goBtn.textContent = "Check the shop";
    goBtn.disabled = false;
    urlInput.disabled = false;
  }
});
