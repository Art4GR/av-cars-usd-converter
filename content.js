(function () {
  "use strict";

  const selectors = [".listing-top__price-primary", ".listing-item__price-primary", ".card__price-primary"];
  if (location.hostname === "salon.av.by") {
    selectors.push(".salon-listing-top__prices", ".salon-listing-items__item-price-byn",
      ".salon-card__price-primary", ".related__link .related__price");
  }
  const mainPriceSelector = selectors.join(", ");
  const badgeClass = "av-by-usd-converter";
  const amount = "(\\d[\\d\\s]*(?:[,.]\\d+)?)\\s*(?:руб\\.?|BYN|Br|б\\.?|Ƃ)";
  const mainPricePattern = new RegExp(`^(от\\s+)?${amount}$`, "iu");
  const formatPrice = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const badges = new Map();
  let rates = null;
  let stale = false;
  let pending = false;
  let deadline = 0;
  let renderTimer;

  function renderPrices() {
    if (!rates) return;

    const prices = new Set();
    for (const element of document.querySelectorAll(mainPriceSelector)) {
      const match = element.textContent.trim().match(mainPricePattern);
      if (!match) continue;
      const price = Number(match[2].replace(/\s/g, "").replace(",", "."));
      if (price <= 0 || !Number.isFinite(price)) continue;

      prices.add(element);
      let badge = badges.get(element);
      if (!badge) {
        badge = document.createElement("span");
        badge.className = badgeClass;
        badge.innerHTML = '<span class="av-by-usd"></span> / <span class="av-by-eur"></span>';
        badges.set(element, badge);
      }

      const prefix = match[1] ? "от " : "";
      const usd = `${prefix}$${formatPrice.format(price / rates.usd)}`;
      const eur = `${prefix}€${formatPrice.format(price / rates.eur)}`;
      if (badge.firstElementChild.textContent !== usd) badge.firstElementChild.textContent = usd;
      if (badge.lastElementChild.textContent !== eur) badge.lastElementChild.textContent = eur;
      if (element.nextElementSibling !== badge) element.after(badge);
    }

    for (const [element, badge] of badges) {
      if (!prices.has(element)) {
        badge.remove();
        badges.delete(element);
      }
    }
  }

  async function refreshRates() {
    pending = true;
    deadline = Date.now() + 8000;
    try {
      const result = await chrome.runtime.sendMessage({ type: "av-by-rates" });
      rates = result?.rates ?? rates;
      stale = result?.stale ?? true;
    } catch {
      stale = true;
    } finally {
      pending = false;
    }

    renderPrices();
    setTimeout(refreshRates, stale ? 30000 : 5 * 60 * 1000);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === "av-by-status") {
      sendResponse({ rates, stale, pending, deadline, count: badges.size });
    }
  });

  new MutationObserver(() => {
    if (renderTimer !== undefined || !rates) return;
    renderTimer = setTimeout(() => {
      renderTimer = undefined;
      renderPrices();
    }, 100);
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"] });

  refreshRates();
})();
