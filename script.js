// ---------- SHOP DETAILS ----------
// Hours are in minutes after midnight. If they change, also update the hours written in index.html
// (search for "3pm", "3 petang" and "15:00"). Prices, styles, barbers and reviews live in index.html, with notes on how to edit them.
// Closed for a day? Add the date to days-off.txt, nothing to change here.
const PHONE = "60146167360"; // the shop: gets every booking that is not for a barber with their own number
const OPENS = 15 * 60; // 3pm
const CLOSES = 23 * 60; // 11pm
const LAST_SLOT = CLOSES - 30; // last bookable time

const $ = (id) => document.getElementById(id);

// ---------- LANGUAGE ----------
// Text on the page is translated in index.html (data-bm). These are the words this script puts together itself.
const WORDS = {
  en: {
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    months: [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ],
    clock: (time) => `${time}pm`,
    today: "Today",
    open: (closing) => `Open now, until ${closing}`,
    closed: (allDay, opening, when) =>
      `Closed ${allDay ? "today" : "now"}, opens ${opening} ${when}`,
    when: (ahead, date) => ["today", "tomorrow"][ahead] ?? `on ${date}`,
    daysOff: (dates) => `Closed on ${dates}`,
    anyone: "Anyone free",
    // "beard trim" -> "a beard trim"
    service: (name) => `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`,
    message: ({
      to,
      what,
      price,
      barber,
      anyone,
      isToday,
      date,
      time,
      style,
    }) =>
      `Hi ${to}, I'd like to book ${what} (${price})` +
      (barber
        ? ` with ${barber === to ? "you" : barber}`
        : anyone
          ? " with whoever is free"
          : "") +
      ` for ${isToday ? `today (${date})` : date} at ${time}.${style ? ` Style: ${style}.` : ""} Is that time available?`,
    menu: "Menu",
    close: "Close",
    otherLanguage: "Tukar ke Bahasa Melayu",
  },
  bm: {
    days: ["Ahd", "Isn", "Sel", "Rab", "Kha", "Jum", "Sab"],
    months: [
      "Jan",
      "Feb",
      "Mac",
      "Apr",
      "Mei",
      "Jun",
      "Jul",
      "Ogos",
      "Sep",
      "Okt",
      "Nov",
      "Dis",
    ],
    clock: (time, mins) => `${time} ${mins < 19 * 60 ? "petang" : "malam"}`,
    today: "Hari ini",
    open: (closing) => `Buka sekarang, sampai ${closing}`,
    closed: (allDay, opening, when) =>
      `Tutup ${allDay ? "hari ini" : "sekarang"}, buka ${opening} ${when}`,
    when: (ahead, date) => ["hari ini", "esok"][ahead] ?? `pada ${date}`,
    daysOff: (dates) => `Tutup pada ${dates}`,
    anyone: "Sesiapa pun",
    service: (name) => name,
    message: ({
      to,
      what,
      price,
      barber,
      anyone,
      isToday,
      date,
      time,
      style,
    }) =>
      `Hi ${to}, saya nak tempah ${what} (${price})` +
      (barber
        ? ` dengan ${barber}`
        : anyone
          ? " dengan mana-mana barber yang free"
          : "") +
      ` untuk ${isToday ? `hari ini (${date})` : date}, ${time}.${style ? ` Gaya: ${style}.` : ""} Masa tu kosong tak?`,
    menu: "Menu",
    close: "Tutup",
    otherLanguage: "Switch to English",
  },
};

// The visitor's last choice; on a first visit, BM if their phone is set to Malay, otherwise English
let lang = navigator.language?.toLowerCase().startsWith("ms") ? "bm" : "en";
try {
  lang = localStorage.getItem("lang") ?? lang;
} catch {} // storage blocked: the switch still works, it just is not remembered
if (!(lang in WORDS)) lang = "en";
const words = () => WORDS[lang];

// Shop time, wherever the visitor is. Malaysia is always UTC+8, so shift once and read with getUTC*().
const shopNow = () => new Date(Date.now() + 8 * 60 * 60 * 1000);
const minutesOf = (date) => date.getUTCHours() * 60 + date.getUTCMinutes();
const addDays = (date, n) => new Date(date.getTime() + n * 24 * 60 * 60 * 1000);

// 930 -> "3:30pm" or "3:30 petang" (the shop only opens in the afternoon, so it is always pm)
const clock = (mins) => {
  const hour = Math.floor(mins / 60) - 12;
  const rest = mins % 60;
  return words().clock(
    `${hour}${rest ? ":" + String(rest).padStart(2, "0") : ""}`,
    mins,
  );
};

// "Fri 25 Dec" or "Jum 25 Dis"
const shortDate = (date) =>
  `${words().days[date.getUTCDay()]} ${date.getUTCDate()} ${words().months[date.getUTCMonth()]}`;

// "25/12/2026", and back to a date
const dayKey = (date) =>
  `${date.getUTCDate()}/${date.getUTCMonth() + 1}/${date.getUTCFullYear()}`;
const fromKey = (key) => {
  const [day, month, year] = key.split("/");
  return new Date(Date.UTC(year, month - 1, day));
};

// ---------- DAYS OFF ----------
let daysOff = new Set(); // "25/12/2026", filled from days-off.txt
const isOff = (date) => daysOff.has(dayKey(date));

async function loadDaysOff() {
  try {
    const file = await fetch("./days-off.txt", { cache: "no-cache" });
    if (!file.ok) return;
    const dates = (await file.text()).matchAll(
      /^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/gm,
    );
    daysOff = new Set(
      [...dates].map(([, day, month, year]) => [+day, +month, +year].join("/")),
    );
  } catch {
    return; // file could not be reached: carry on with the normal hours
  }
  refresh();
}

function showDaysOff() {
  const next30 = Array.from({ length: 30 }, (_, i) =>
    addDays(shopNow(), i),
  ).filter(isOff);
  $("days-off").hidden = next30.length === 0;
  $("days-off").textContent = words().daysOff(next30.map(shortDate).join(", "));
}

// ---------- OPEN / CLOSED ----------
function shopStatus(now) {
  const mins = minutesOf(now);
  const offToday = isOff(now);
  if (!offToday && mins >= OPENS && mins < CLOSES)
    return { open: true, text: words().open(clock(CLOSES)) };

  let ahead = mins < OPENS ? 0 : 1; // days until it opens again
  while (isOff(addDays(now, ahead))) ahead++;
  const when = words().when(ahead, shortDate(addDays(now, ahead)));
  return { open: false, text: words().closed(offToday, clock(OPENS), when) };
}

function showStatus() {
  const { open, text } = shopStatus(shopNow());
  document.body.classList.toggle("is-open", open); // dot beside the status: white and glowing
  document.body.classList.toggle("is-closed", !open); // or still and red
  if ($("status-text").textContent !== text)
    $("status-text").textContent = text;
}

setInterval(showStatus, 30 * 1000);
$("year").textContent = shopNow().getUTCFullYear();

// ---------- MOTION ----------
// The animations themselves are in style.css. Blocks marked data-reveal play once, when scrolled into view.
const calm = matchMedia("(prefers-reduced-motion: reduce)");

if ("IntersectionObserver" in window) {
  const reveal = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return; // still further down
        entry.target.classList.add("in");
        reveal.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -12% 0px" },
  );
  document.documentElement.classList.add("motion");
  document
    .querySelectorAll("[data-reveal]")
    .forEach((el) => reveal.observe(el));
}

// The shop photo drifts a little towards the mouse (touch screens have no cursor to follow)
const hero = $("top");
const drift = (x, y) => {
  hero.style.setProperty("--x", x.toFixed(3));
  hero.style.setProperty("--y", y.toFixed(3));
};
hero.addEventListener("pointermove", (event) => {
  if (event.pointerType !== "mouse") return;
  const box = hero.getBoundingClientRect();
  drift(
    ((event.clientX - box.left) / box.width) * 2 - 1,
    ((event.clientY - box.top) / box.height) * 2 - 1,
  );
});
hero.addEventListener("pointerleave", () => drift(0, 0));

// ---------- BOOKING ----------
const form = $("booking");
const timeSelect = $("time");
let pickedStyle = "";

// Everyone with data-barber in index.html, the owner first
const barbers = [...document.querySelectorAll("[data-barber]")].map((el) => ({
  name: el.dataset.barber,
  phone: (el.dataset.phone ?? "").replace(/\D/g, "").replace(/^0/, "60"), // 012-345 6789 -> 60123456789
  off: (el.dataset.off ?? "").toLowerCase(), // "mon tue"
}));
const owner = barbers[0];
const pickedBarber = () =>
  barbers.find(({ name }) => name === form.elements.barber?.value); // undefined: anyone

// One choice in the form: a radio button with something visible beside it
function choice(group, value, className, ...content) {
  const input = document.createElement("input");
  input.type = "radio";
  input.name = group;
  input.value = value;
  const label = document.createElement("label");
  label.className = className;
  label.append(input, ...content);
  return label;
}

function buildBarbers() {
  if (barbers.length < 2) return; // only the owner: nothing to choose
  const keep = form.elements.barber?.value ?? "";
  $("who-row").replaceChildren(
    choice("barber", "", "who-pick", words().anyone),
    ...barbers.map(({ name }) => choice("barber", name, "who-pick", name)),
  );
  // "Anyone free" has an empty value, which form.elements.barber.value = "" cannot pick
  [...form.elements.barber].find((input) => input.value === keep).checked = true;
  $("who").hidden = false;
}

// First slot still bookable on a given day (today needs a little notice)
const firstSlot = (isToday, now) =>
  isToday ? Math.max(OPENS, Math.ceil((minutesOf(now) + 15) / 30) * 30) : OPENS;

function buildDays() {
  const now = shopNow();
  const skipToday = firstSlot(true, now) > LAST_SLOT ? 1 : 0;
  const keep = form.elements.day?.value; // a day the visitor already picked

  // the next 7 days when the shop is open and the chosen barber works
  const away = pickedBarber()?.off ?? "";
  const works = (date) =>
    !isOff(date) &&
    !away.includes(WORDS.en.days[date.getUTCDay()].toLowerCase());
  const offsets = [];
  for (let n = skipToday; offsets.length < 7 && n < 90; n++)
    if (works(addDays(now, n))) offsets.push(n);

  $("days").replaceChildren(
    ...offsets.map((offset) => {
      const date = addDays(now, offset);
      const short = shortDate(date);

      const name = document.createElement("span");
      name.textContent =
        offset === 0 ? words().today : words().days[date.getUTCDay()];
      const number = document.createElement("b");
      number.textContent = date.getUTCDate();
      const day = choice("day", dayKey(date), "day", name, number);
      day
        .querySelector("input")
        .setAttribute(
          "aria-label",
          offset === 0 ? `${words().today}, ${short}` : short,
        );
      return day;
    }),
  );
  const days = [...$("days").querySelectorAll("input")];
  (days.find((day) => day.value === keep) ?? days[0]).checked = true;
}

function buildTimes() {
  const isToday = form.elements.day.value === dayKey(shopNow());
  const keep = timeSelect.value;
  const options = [];
  for (let m = firstSlot(isToday, shopNow()); m <= LAST_SLOT; m += 30)
    options.push(new Option(clock(m), m));
  timeSelect.replaceChildren(...options);
  if (options.some((o) => o.value === keep)) timeSelect.value = keep;
}

// White bar behind the picked price; it slides when the pick changes
const board = $("board");
const pick = document.createElement("div");
pick.className = "board-pick";

function movePick() {
  const row = board.querySelector(":checked").closest("label");
  pick.style.transform = `translateY(${row.offsetTop}px)`;
  pick.style.height = `${row.offsetHeight}px`;
}

function updateMessage() {
  const service = form.querySelector("[name=service]:checked");
  const row = service.closest("label");
  const name = row.querySelector("span").textContent.trim().toLowerCase();
  const what =
    service.dataset[lang === "bm" ? "sayBm" : "say"] || words().service(name);
  const style = "noStyle" in service.dataset ? "" : pickedStyle; // a wash or a perm has no style

  // A barber with their own number gets the message; for anyone else it goes to the owner
  const barber = pickedBarber();
  const to = barber?.phone ? barber : { ...owner, phone: PHONE };

  $("style-pick").hidden = !style;
  $("style-name").textContent = style;

  const day = form.elements.day.value;
  const message = words().message({
    to: to.name,
    what,
    price: row.querySelector("b").textContent.trim(),
    barber: barber?.name,
    anyone: barbers.length > 1,
    isToday: day === dayKey(shopNow()),
    date: shortDate(fromKey(day)),
    time: clock(Number(timeSelect.value)),
    style: style.toLowerCase(),
  });

  document.querySelectorAll(".to").forEach((el) => (el.textContent = to.name));
  $("send").href =
    `https://wa.me/${to.phone}?text=${encodeURIComponent(message)}`;
  movePick();
  if ($("message").textContent === message) return;
  $("message").textContent = message;
  if (!calm.matches)
    $("message").animate(
      { transform: ["scale(0.97)", "scale(1.015)", "none"] },
      280,
    );
}

function refresh() {
  showStatus();
  showDaysOff();
  buildDays();
  buildTimes();
  updateMessage();
}

// Everything with data-bm: remember the English, then show one or the other
const translated = [...document.querySelectorAll("[data-bm]")].map((el) => ({
  el,
  english: [...el.childNodes],
}));

function showLanguage() {
  document.documentElement.lang = lang === "bm" ? "ms" : "en"; // also moves the switch, see style.css
  translated.forEach(({ el, english }) =>
    el.replaceChildren(...(lang === "bm" ? [el.dataset.bm] : english)),
  );
  $("lang").setAttribute("aria-label", words().otherLanguage);
  $("menu-toggle").textContent = $("menu").classList.contains("open")
    ? words().close
    : words().menu;
  buildBarbers();
  refresh();
}
showLanguage();
loadDaysOff();
$("lang").hidden = false;

$("lang").addEventListener("click", () => {
  lang = lang === "bm" ? "en" : "bm";
  try {
    localStorage.setItem("lang", lang);
  } catch {}

  const swap = () => {
    // The text gets longer or shorter, so hold on to whatever is near the top of the screen
    const spots = [
      ...document.querySelectorAll(
        "main > section, main h2, main h3, .cuts-grid li, .board label, .field",
      ),
    ];
    const spot = spots
      .filter(
        (el) =>
          el.offsetParent && el.getBoundingClientRect().top < innerHeight / 3,
      )
      .pop();
    const before = spot?.getBoundingClientRect().top;
    showLanguage();
    if (spot)
      scrollBy({
        top: spot.getBoundingClientRect().top - before,
        behavior: "instant",
      });
  };
  if (calm.matches || !document.startViewTransition) swap();
  else document.startViewTransition(swap); // soft fade between the two
});
$("slot-fields").hidden = false;

board.prepend(pick);
const rowSizes = new ResizeObserver(movePick); // text size or screen width changed
[...board.children].forEach((el) => el !== pick && rowSizes.observe(el));

form.addEventListener("change", (event) => {
  if (event.target.name === "barber") buildDays(); // they may have a different day off
  if (["barber", "day"].includes(event.target.name)) buildTimes();
  updateMessage();
});
form.addEventListener("submit", (event) => event.preventDefault());

$("style-clear").addEventListener("click", () => {
  pickedStyle = "";
  updateMessage();
  timeSelect.focus();
});

// "Ask for this" on a photo: carry the style into the message, then the link scrolls to the form
let photoPickedPrice = false; // true while the price was chosen by tapping a photo, not by the visitor
form.addEventListener(
  "change",
  (event) => event.target.name === "service" && (photoPickedPrice = false),
);

document.querySelectorAll(".cuts-grid a").forEach((link) => {
  link.addEventListener("click", () => {
    const own = $(link.dataset.service); // the perm and kid photos have their own price
    const current = form.querySelector("[name=service]:checked");
    if (own) own.checked = true;
    else if (photoPickedPrice || "noStyle" in current.dataset)
      form.querySelector("[name=service]").checked = true;
    photoPickedPrice = Boolean(own);
    pickedStyle =
      own && "noStyle" in own.dataset
        ? ""
        : link.querySelector(".cut-name").textContent.trim();
    updateMessage();
  });
});

// "Book with ..." on a barber: choose them, then the link scrolls to the form
document.querySelectorAll(".crew-list a").forEach((link) => {
  link.addEventListener("click", () => {
    form.elements.barber.value = link.closest("[data-barber]").dataset.barber;
    refresh();
  });
});

// If the page was left open for hours, refresh days and times when the visitor comes back
let builtAt = Date.now();
document.addEventListener("visibilitychange", () => {
  if (document.hidden || Date.now() - builtAt < 10 * 60 * 1000) return;
  builtAt = Date.now();
  refresh();
  loadDaysOff();
});

// ---------- MENU (PHONES) ----------
const toggle = $("menu-toggle");
const menu = $("menu");

function setMenu(open) {
  menu.classList.toggle("open", open);
  toggle.setAttribute("aria-expanded", open);
  toggle.textContent = open ? words().close : words().menu;
}
toggle.addEventListener("click", () =>
  setMenu(!menu.classList.contains("open")),
);
menu.addEventListener(
  "click",
  (event) => event.target.closest("a") && setMenu(false),
);
document.addEventListener(
  "click",
  (event) => !event.target.closest(".bar") && setMenu(false),
);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.classList.contains("open")) {
    setMenu(false);
    toggle.focus();
  }
});

// ---------- DOCK (PHONES) ----------
// Shown once the hero buttons are gone, hidden again while the booking form is on screen
const dock = $("dock");
const covered = new Set();
const dockObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) =>
    covered[entry.isIntersecting ? "add" : "delete"](entry.target),
  );
  const show = covered.size === 0;
  dock.classList.toggle("show", show);
  dock.inert = !show;
});
[document.querySelector(".hero"), $("book")].forEach((el) =>
  dockObserver.observe(el),
);
