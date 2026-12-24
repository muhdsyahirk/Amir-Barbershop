// ---------- SHOP DETAILS ----------
// Hours are in minutes after midnight. If they change, also update the hours written in index.html
// (search for "3pm" and "15:00"). Prices live in index.html (data-price + the visible RM).
const PHONE = "60146167360";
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

// ---------- OPEN / CLOSED ----------
function shopStatus(now) {
  const mins = minutesOf(now);
  if (mins >= OPENS && mins < CLOSES) return { open: true, text: `Open now, until ${clock(CLOSES)}` };
  const when = mins < OPENS ? "today" : "tomorrow";
  return { open: false, text: `Closed now, opens ${clock(OPENS)} ${when}` };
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

// First slot still bookable on a given day (today needs a little notice)
const firstSlot = (isToday, now) =>
  isToday ? Math.max(OPENS, Math.ceil((minutesOf(now) + 15) / 30) * 30) : OPENS;

function buildDays() {
  const now = shopNow();
  const skipToday = firstSlot(true, now) > LAST_SLOT ? 1 : 0;

  $("days").replaceChildren(
    ...Array.from({ length: 7 }, (_, i) => {
      const offset = i + skipToday;
      const date = addDays(now, offset);
      const short = `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;

      const input = document.createElement("input");
      input.type = "radio";
      input.name = "day";
      input.value = offset === 0 ? `today (${short})` : short;
      input.checked = i === 0;
      input.setAttribute("aria-label", offset === 0 ? `Today, ${short}` : short);

      const label = document.createElement("label");
      label.className = "day";
      const name = document.createElement("span");
      name.textContent = offset === 0 ? "Today" : DAYS[date.getUTCDay()];
      const number = document.createElement("b");
      number.textContent = date.getUTCDate();
      label.append(input, name, number);
      return label;
    }),
  );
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
  const style = service.value === "Wash" ? "" : pickedStyle; // a wash has no style

  $("style-pick").hidden = !style;
  $("style-name").textContent = style;

  const message =
    `Hi Amir, I'd like to book ${service.dataset.say} (RM${service.dataset.price}) ` +
    `for ${form.elements.day.value} at ${timeSelect.value}.` +
    (style ? ` Style: ${style.toLowerCase()}.` : "") +
    " Is that time free?";

  movePick();
  if ($("message").textContent === message) return;
  $("message").textContent = message;
  if (!calm.matches) $("message").animate({ transform: ["scale(0.97)", "scale(1.015)", "none"] }, 280);
  $("send").href = `https://wa.me/${PHONE}?text=${encodeURIComponent(message)}`;
}

buildDays();
buildTimes();
updateMessage();
$("slot-fields").hidden = false;

board.prepend(pick);
const rowSizes = new ResizeObserver(movePick); // text size or screen width changed
[...board.children].forEach((el) => el !== pick && rowSizes.observe(el));

form.addEventListener("change", (event) => {
  if (event.target.name === "day") buildTimes();
  updateMessage();
});
form.addEventListener("submit", (event) => event.preventDefault());

$("style-clear").addEventListener("click", () => {
  pickedStyle = "";
  updateMessage();
  timeSelect.focus();
});

// "Ask for this" on a photo: carry the style into the message, then the link scrolls to the form
document.querySelectorAll("[data-style]").forEach((link) => {
  link.addEventListener("click", () => {
    pickedStyle = link.dataset.style;
    if (form.elements.service.value === "Wash") form.elements.service.value = "Adult";
    updateMessage();
  });
});

// If the page was left open for hours, refresh days and times when the visitor comes back
let builtAt = Date.now();
document.addEventListener("visibilitychange", () => {
  if (document.hidden || Date.now() - builtAt < 10 * 60 * 1000) return;
  builtAt = Date.now();
  showStatus();
  buildDays();
  buildTimes();
  updateMessage();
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
