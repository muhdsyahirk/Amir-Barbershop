// ---------- SHOP DETAILS ----------
// Hours are in minutes after midnight. If they change, also update the hours written in index.html
// (search for "3pm" and "15:00"). Prices, styles, barbers and reviews live in index.html, with notes on how to edit them.
// Closed for a day? Add the date to days-off.txt, nothing to change here.
const PHONE = "60146167360"; // the shop: gets every booking that is not for a barber with their own number
const OPENS = 15 * 60; // 3pm
const CLOSES = 23 * 60; // 11pm
const LAST_SLOT = CLOSES - 30; // last bookable time

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const $ = (id) => document.getElementById(id);

// Shop time, wherever the visitor is. Malaysia is always UTC+8, so shift once and read with getUTC*().
const shopNow = () => new Date(Date.now() + 8 * 60 * 60 * 1000);
const minutesOf = (date) => date.getUTCHours() * 60 + date.getUTCMinutes();
const addDays = (date, n) => new Date(date.getTime() + n * 24 * 60 * 60 * 1000);

// 930 -> "3:30pm" (the shop only opens in the afternoon, so it is always pm)
const clock = (mins) => {
  const hour = Math.floor(mins / 60) - 12;
  const rest = mins % 60;
  return `${hour}${rest ? ":" + String(rest).padStart(2, "0") : ""}pm`;
};

// "Fri 25 Dec"
const shortDate = (date) => `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;

// ---------- DAYS OFF ----------
let daysOff = new Set(); // "25/12/2026", filled from days-off.txt
const isOff = (date) => daysOff.has(`${date.getUTCDate()}/${date.getUTCMonth() + 1}/${date.getUTCFullYear()}`);

async function loadDaysOff() {
  try {
    const file = await fetch("./days-off.txt", { cache: "no-cache" });
    if (!file.ok) return;
    const dates = (await file.text()).matchAll(/^\s*(\d{1,2})[/-](\d{1,2})[/-](\d{4})/gm);
    daysOff = new Set([...dates].map(([, day, month, year]) => [+day, +month, +year].join("/")));
  } catch {
    return; // file could not be reached: carry on with the normal hours
  }
  const next30 = Array.from({ length: 30 }, (_, i) => addDays(shopNow(), i)).filter(isOff);
  $("days-off").hidden = next30.length === 0;
  $("days-off").textContent = `Closed on ${next30.map(shortDate).join(", ")}`;
  refresh();
}

// ---------- OPEN / CLOSED ----------
function shopStatus(now) {
  const mins = minutesOf(now);
  const offToday = isOff(now);
  if (!offToday && mins >= OPENS && mins < CLOSES) return { open: true, text: `Open now, until ${clock(CLOSES)}` };

  let ahead = mins < OPENS ? 0 : 1; // days until it opens again
  while (isOff(addDays(now, ahead))) ahead++;
  const when = ["today", "tomorrow"][ahead] ?? `on ${shortDate(addDays(now, ahead))}`;
  return { open: false, text: `Closed ${offToday ? "today" : "now"}, opens ${clock(OPENS)} ${when}` };
}

function showStatus() {
  const { open, text } = shopStatus(shopNow());
  document.body.classList.toggle("is-open", open); // dot beside the status: white and glowing
  document.body.classList.toggle("is-closed", !open); // or still and red
  if ($("status-text").textContent !== text) $("status-text").textContent = text;
}

showStatus();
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
  document.querySelectorAll("[data-reveal]").forEach((el) => reveal.observe(el));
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
  drift(((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1);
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
  photo: el.querySelector("img")?.getAttribute("src"),
}));
const owner = barbers[0];
const pickedBarber = () => barbers.find(({ name }) => name === form.elements.barber?.value); // undefined: anyone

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
  const anyone = choice("barber", "", "who-pick", "Anyone free");
  anyone.querySelector("input").checked = true;
  $("who-row").replaceChildren(
    anyone,
    ...barbers.map(({ name, photo }) => {
      const face = document.createElement("img");
      face.alt = "";
      if (photo) face.src = photo;
      return choice("barber", name, "who-pick", face, name);
    }),
  );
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
  const works = (date) => !isOff(date) && !away.includes(DAYS[date.getUTCDay()].toLowerCase());
  const offsets = [];
  for (let n = skipToday; offsets.length < 7 && n < 90; n++) if (works(addDays(now, n))) offsets.push(n);

  $("days").replaceChildren(
    ...offsets.map((offset) => {
      const date = addDays(now, offset);
      const short = shortDate(date);

      const name = document.createElement("span");
      name.textContent = offset === 0 ? "Today" : DAYS[date.getUTCDay()];
      const number = document.createElement("b");
      number.textContent = date.getUTCDate();
      const day = choice("day", offset === 0 ? `today (${short})` : short, "day", name, number);
      day.querySelector("input").setAttribute("aria-label", offset === 0 ? `Today, ${short}` : short);
      return day;
    }),
  );
  const days = [...$("days").querySelectorAll("input")];
  (days.find((day) => day.value === keep) ?? days[0]).checked = true;
}

function buildTimes() {
  const isToday = form.elements.day.value.startsWith("today");
  const keep = timeSelect.value;
  const options = [];
  for (let m = firstSlot(isToday, shopNow()); m <= LAST_SLOT; m += 30) options.push(new Option(clock(m), clock(m)));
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
  const name = row.querySelector("span").textContent.toLowerCase();
  const what = service.dataset.say || `${/^[aeiou]/.test(name) ? "an" : "a"} ${name}`; // "a beard trim"
  const style = "noStyle" in service.dataset ? "" : pickedStyle; // a wash has no style

  // A barber with their own number gets the message; for anyone else it goes to the owner
  const barber = pickedBarber();
  const to = barber?.phone ? barber : { ...owner, phone: PHONE };
  let withWho = "";
  if (barber) withWho = barber.name === to.name ? " with you" : ` with ${barber.name}`;
  else if (barbers.length > 1) withWho = " with whoever is free";

  $("style-pick").hidden = !style;
  $("style-name").textContent = style;

  const message =
    `Hi ${to.name}, I'd like to book ${what} (${row.querySelector("b").textContent})${withWho} ` +
    `for ${form.elements.day.value} at ${timeSelect.value}.` +
    (style ? ` Style: ${style.toLowerCase()}.` : "") +
    " Is that time free?";

  document.querySelectorAll(".to").forEach((el) => (el.textContent = to.name));
  $("send").href = `https://wa.me/${to.phone}?text=${encodeURIComponent(message)}`;
  movePick();
  if ($("message").textContent === message) return;
  $("message").textContent = message;
  if (!calm.matches) $("message").animate({ transform: ["scale(0.97)", "scale(1.015)", "none"] }, 280);
}

function refresh() {
  showStatus();
  buildDays();
  buildTimes();
  updateMessage();
}
buildBarbers();
refresh();
loadDaysOff();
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
document.querySelectorAll(".cuts-grid a").forEach((link) => {
  link.addEventListener("click", () => {
    pickedStyle = link.querySelector(".cut-name").textContent.trim();
    if (form.querySelector("[name=service]:checked[data-no-style]")) form.querySelector("[name=service]").checked = true;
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
  toggle.textContent = open ? "Close" : "Menu";
}
toggle.addEventListener("click", () => setMenu(!menu.classList.contains("open")));
menu.addEventListener("click", (event) => event.target.closest("a") && setMenu(false));
document.addEventListener("click", (event) => !event.target.closest(".bar") && setMenu(false));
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
  entries.forEach((entry) => covered[entry.isIntersecting ? "add" : "delete"](entry.target));
  const show = covered.size === 0;
  dock.classList.toggle("show", show);
  dock.inert = !show;
});
[document.querySelector(".hero"), $("book")].forEach((el) => dockObserver.observe(el));
