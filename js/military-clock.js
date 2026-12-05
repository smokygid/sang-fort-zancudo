/* SANG military clock — browser-local time, no external requests */
(() => {
  const initMilitaryClock = () => {
    const logout = document.getElementById("logout-button");
    if (!logout) return;

    let clock = document.querySelector(".military-clock");
    if (!clock) {
      clock = document.createElement("section");
      clock.className = "military-clock";
      clock.setAttribute("aria-label", "Польовий годинник SANG");
      clock.innerHTML = `
        <span class="military-clock__icon" aria-hidden="true">◷</span>
        <span class="military-clock__label">SANG // FIELD TIME</span>
        <time class="military-clock__time" id="sang-field-clock" aria-live="off">--:--:--</time>
        <span class="military-clock__meta">
          <span id="sang-field-date">-- --- ----</span>
          <span class="military-clock__status">● LOCAL</span>
        </span>`;
      logout.parentNode.insertBefore(clock, logout);
    }

    const time = clock.querySelector("#sang-field-clock");
    const date = clock.querySelector("#sang-field-date");
    const timeFormatter = new Intl.DateTimeFormat("uk-UA", {
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
    });
    const dateFormatter = new Intl.DateTimeFormat("uk-UA", {
      weekday: "short", day: "2-digit", month: "short", year: "numeric"
    });

    const update = () => {
      const now = new Date();
      time.textContent = timeFormatter.format(now);
      time.dateTime = now.toISOString();
      date.textContent = dateFormatter.format(now).replace(",", "").toUpperCase();
    };
    update();
    window.setInterval(update, 1000);
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initMilitaryClock, { once: true });
  } else {
    initMilitaryClock();
  }
})();
