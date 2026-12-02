const RATES_URL = "https://web-api.av.by/currency";
const CACHE_AGE = 5 * 60 * 1000;
let ratesRequest;

async function loadRates() {
  const { avByRates: cached } = await chrome.storage.local.get("avByRates");
  if (cached && Date.now() - cached.timestamp < CACHE_AGE) {
    return { rates: cached, stale: false };
  }

  try {
    const response = await fetch(RATES_URL, { signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { currencies } = await response.json();
    const usd = currencies.find(currency => currency.currencyLabel === "usd")?.nbrbRate;
    const eur = currencies.find(currency => currency.currencyLabel === "eur")?.nbrbRate;
    if (!Number.isFinite(usd) || usd <= 0 || !Number.isFinite(eur) || eur <= 0) {
      throw new Error("Invalid USD or EUR rate");
    }

    const rates = { usd, eur, timestamp: Date.now() };
    await chrome.storage.local.set({ avByRates: rates });
    return { rates, stale: false };
  } catch (error) {
    console.warn("[Av.by USD Converter] Не удалось обновить курс:", error);
    return { rates: cached ?? null, stale: true };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== "av-by-rates") return;

  ratesRequest ??= loadRates().finally(() => { ratesRequest = undefined; });
  ratesRequest.then(sendResponse, () => sendResponse({ rates: null, stale: true }));
  return true;
});
