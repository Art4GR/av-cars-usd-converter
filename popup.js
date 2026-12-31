const statusLine = document.getElementById("status");
const rateLine = document.getElementById("rates");
const formatRate = new Intl.NumberFormat("ru-BY", { maximumFractionDigits: 4 });
const listingSites = chrome.runtime.getManifest().content_scripts[0].matches.map(pattern => pattern.slice(0, -1));

async function update() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!listingSites.some(site => tab?.url?.startsWith(site))) {
      statusLine.textContent = "Откройте раздел с объявлениями на av.by.";
      return;
    }

    const { rates, pending, stale, deadline, count } = await chrome.tabs.sendMessage(tab.id, { type: "av-by-status" });
    rateLine.textContent = rates
      ? `Курс: 1 USD = ${formatRate.format(rates.usd)} BYN · 1 EUR = ${formatRate.format(rates.eur)} BYN`
      : "Курс: —";

    if (pending) {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      const wait = seconds ? ` (до ${seconds} с)` : "";
      statusLine.textContent = rates ? `Обновляем курс${wait}…` : `Загружаем курс${wait}…`;
    } else if (stale) {
      statusLine.textContent = rates
        ? "Курс не обновился. Используем последний сохранённый."
        : "Курс недоступен. Повторяем запрос каждые 30 с.";
    } else {
      statusLine.textContent = count ? `Готово. Пересчитано цен: ${count}.` : "Курс загружен. Подходящих цен пока нет.";
    }
  } catch {
    statusLine.textContent = "Скрипт ещё не запустился. Если статус не меняется, обновите страницу.";
  }
  setTimeout(update, 500);
}

update();
