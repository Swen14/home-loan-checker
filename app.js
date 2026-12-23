"use strict";
const $ = (id) => document.getElementById(id);
const STORE = "home-loan-checker";

const FIELDS = [
  { id: "principal", label: "Loan left to repay", prefix: "₹", min: 100000, max: 50000000, step: 50000, start: 5000000, hint: (v) => short(v) },
  { id: "years", label: "Time left", suffix: "years", min: 1, max: 30, step: 1, start: 18 },
  { id: "rate", label: "Your interest rate", suffix: "% a year", min: 5, max: 15, step: 0.05, start: 9 },
  { id: "newRate", label: "Rate you could get", suffix: "% a year", min: 5, max: 15, step: 0.05, start: 8, hint: () => "Use a quote from your bank or another lender." },
  { id: "cost", label: "Cost of switching", prefix: "₹", min: 0, max: 500000, step: 1000, start: 15000, hint: () => "Processing, legal and conversion fees." },
];
const defaults = () => ({ ...Object.fromEntries(FIELDS.map((f) => [f.id, f.start])), mode: "finish-sooner" });
let state = load();
let result;
let selectedYear = null;

/* Formatting, using Indian digit grouping */
const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const rupees = (n) => "₹" + inr.format(Math.round(n));
function short(n) {
  if (n >= 9995000) return `₹${+(n / 1e7).toFixed(2)} crore`;
  if (n >= 100000) return `₹${+(n / 1e5).toFixed(1)} lakh`;
  return rupees(n);
}
function duration(months) {
  const y = Math.floor(months / 12), m = months % 12;
  const part = (n, unit) => (n ? `${n} ${unit}${n > 1 ? "s" : ""}` : "");
  return [part(y, "year"), part(m, "month")].filter(Boolean).join(" ") || "0 months";
}

/* Saved entries. Storage can be blocked, so failures fall back to defaults. */
function load() {
  const values = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE)) || {};
    for (const f of FIELDS) {
      const v = saved[f.id];
      if (Number.isFinite(v) && v >= f.min && v <= f.max) values[f.id] = v;
    }
    if (["finish-sooner", "lower-emi"].includes(saved.mode)) values.mode = saved.mode;
  } catch { /* use defaults */ }
  return values;
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* not essential */ }
}

/* Form */
function buildFields() {
  $("fields").innerHTML = FIELDS.map((f) => `
    <div class="field">
      <label for="${f.id}">${f.label}</label>
      <div class="entry">
        ${f.prefix ? `<span>${f.prefix}</span>` : ""}
        <input id="${f.id}" inputmode="decimal" autocomplete="off" aria-describedby="${f.id}-hint">
        ${f.suffix ? `<span>${f.suffix}</span>` : ""}
      </div>
      <input type="range" id="${f.id}-range" min="${f.min}" max="${f.max}" step="${f.step}" aria-label="${f.label}, slider">
      <p class="hint" id="${f.id}-hint"></p>
    </div>`).join("");

  for (const f of FIELDS) {
    const text = $(f.id), range = $(f.id + "-range");
    text.addEventListener("input", () => {
      const raw = text.value.replace(/[,\s]/g, "");
      const v = Number(raw);
      const ok = raw !== "" && Number.isFinite(v) && v >= f.min && v <= f.max && (f.id !== "years" || Number.isInteger(v));
      markValid(f, ok);
      if (ok) { state[f.id] = v; range.value = v; showHint(f); update(); }
    });
    text.addEventListener("blur", () => showField(f)); // return to the last valid value
    range.addEventListener("input", () => { state[f.id] = Number(range.value); showField(f); update(); });
  }
}
function markValid(f, ok) {
  $(f.id).closest(".entry").classList.toggle("bad", !ok);
  $(f.id).setAttribute("aria-invalid", String(!ok));
  if (!ok) $(f.id + "-hint").textContent = `Enter a ${f.id === "years" ? "whole number" : "number"} from ${inr.format(f.min)} to ${inr.format(f.max)}.`;
}
function showHint(f) { $(f.id + "-hint").textContent = f.hint ? f.hint(state[f.id]) : ""; }
function showField(f) {
  const v = state[f.id];
  $(f.id).value = f.prefix ? inr.format(v) : String(v);
  $(f.id + "-range").value = v;
  markValid(f, true);
  showHint(f);
}
function showForm() {
  FIELDS.forEach(showField);
  document.querySelector(`input[name=mode][value=${state.mode}]`).checked = true;
}

/* Results */
function update() {
  save();
  result = Loan.compare({ ...state, months: state.years * 12 });
  selectedYear = null;
  const r = result, sooner = state.mode === "finish-sooner";
  const copy = {
    "switch": [
      `Switching could save you ${short(r.netSaving)}`,
      `That is after ${rupees(state.cost)} in costs. ` + (sooner
        ? (r.monthsSaved > 0
          ? `Keep paying the same EMI and you finish ${duration(r.monthsSaved)} earlier.`
          : "Keep paying the same EMI and your last payment is smaller.")
        : `Your EMI drops by ${rupees(r.oldEmi - r.newEmi)} a month and your end date stays the same.`),
    ],
    "not-worth-it": ["Switching costs more than it saves", `You would end up ${short(-r.netSaving)} worse off. Try asking your current bank for a lower rate or a smaller fee.`],
    "good-rate": ["Your current rate is already as good or better", "There is nothing to gain by moving to the rate you entered."],
  }[r.verdict];
  $("headline").textContent = copy[0];
  $("detail").textContent = copy[1];

  const facts = [
    ["Monthly EMI", rupees(r.newEmi), `${rupees(r.oldEmi)} now`],
    ["Loan-free in", duration(r.after.months), `${duration(r.before.months)} now`],
    ["Costs recovered in", r.breakEven === null ? "Never" : r.breakEven === 0 ? "Right away" : duration(r.breakEven), r.breakEven === null ? "costs exceed the saving" : "through lower interest"],
  ];
  $("facts").innerHTML = facts.map(([k, v, note]) => `<div><dt>${k}</dt><dd>${v}<small>${note}</small></dd></div>`).join("");

  const better = r.verdict !== "good-rate";
  $("facts").hidden = $("chart-section").hidden = $("letter-section").hidden = !better;
  if (!better) return;
  $("legend-before").textContent = `Current rate, ${state.rate}%`;
  $("legend-after").textContent = `New rate, ${state.newRate}%`;
  drawChart();
  drawTable();
  $("letter").value = letter();
}
const at = (run, year) => run.cumulative[Math.min(year * 12, run.months)];

function drawTable() {
  $("rows").innerHTML = Array.from({ length: state.years }, (_, i) => {
    const a = at(result.before, i + 1), b = at(result.after, i + 1);
    return `<tr><td>${i + 1}</td><td>${rupees(a)}</td><td>${rupees(b)}</td><td>${rupees(a - b)}</td></tr>`;
  }).join("");
}

/* Chart: hand-drawn SVG, so there is no library to load */
let scale;
function drawChart() {
  const width = $("chart").clientWidth;
  if (!width) return;
  const height = 260, left = 62, right = 10, top = 10, bottom = 40;
  const peak = result.before.interest;
  const rough = peak / 4, power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].find((n) => n * power >= rough) * power;
  const yMax = Math.ceil(peak / step) * step;
  const x = (year) => left + (year / state.years) * (width - left - right);
  const y = (v) => height - bottom - (v / yMax) * (height - top - bottom);
  scale = { x, y, left, right, width, top, base: height - bottom };

  const line = (run) => {
    const points = [];
    for (let m = 0; m <= result.before.months; m++) points.push(`${x(m / 12).toFixed(1)},${y(run.cumulative[Math.min(m, run.months)]).toFixed(1)}`);
    return points.join(" ");
  };
  let grid = "";
  for (let v = 0; v <= yMax + step / 2; v += step) grid += `<line class="grid" x1="${left}" x2="${width - right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${axis(v)}</text>`;
  const every = [1, 2, 5, 10].find((n) => state.years / n <= 7);
  for (let t = 0; t <= state.years; t += every) grid += `<text x="${x(t)}" y="${height - bottom + 18}" text-anchor="middle">${t}</text>`;
  grid += `<text x="${(left + width - right) / 2}" y="${height - 4}" text-anchor="middle">Years from now</text>`;

  $("chart").innerHTML = `<svg viewBox="0 0 ${width} ${height}" height="${height}" aria-hidden="true">${grid}
    <polyline class="curve before" points="${line(result.before)}"/>
    <polyline class="curve after" points="${line(result.after)}"/><g id="marker"></g></svg>`;
  selectYear(selectedYear ?? state.years);
}
function axis(v) {
  if (v === 0) return "₹0";
  if (v >= 1e7) return `₹${+(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `₹${+(v / 1e5).toFixed(1)} L`;
  return `₹${+(v / 1e3).toFixed(1)}k`;
}
function selectYear(year) {
  selectedYear = Math.min(state.years, Math.max(1, year));
  const a = at(result.before, selectedYear), b = at(result.after, selectedYear), px = scale.x(selectedYear);
  $("marker").innerHTML = `<line class="cursor" x1="${px}" x2="${px}" y1="${scale.top}" y2="${scale.base}"/>
    <circle class="dot before" cx="${px}" cy="${scale.y(a)}" r="5"/><circle class="dot after" cx="${px}" cy="${scale.y(b)}" r="5"/>`;
  $("readout").textContent = `By year ${selectedYear}: ${short(a)} interest at your current rate, ${short(b)} at the new rate. That is ${short(a - b)} less.`;
}
function pickFromPointer(event) {
  const px = event.clientX - $("chart").getBoundingClientRect().left;
  selectYear(Math.round(((px - scale.left) / (scale.width - scale.left - scale.right)) * state.years));
}

/* Message to the bank */
const letter = () => `Subject: Request to lower my home loan interest rate

Dear Sir or Madam,

My home loan account [loan account number] is currently charged at ${state.rate}% a year, with about ${rupees(state.principal)} outstanding and ${duration(state.years * 12)} remaining.

I am considering a rate of ${state.newRate}% a year. Please tell me whether you can match it, what conversion fee applies, and when the new rate would start.

Regards,
[Your name]`;

async function copyLetter() {
  try {
    await navigator.clipboard.writeText($("letter").value);
    $("copied").textContent = "Copied";
  } catch {
    $("letter").select();
    $("copied").textContent = "Selected. Press Ctrl+C to copy.";
  }
  setTimeout(() => { $("copied").textContent = ""; }, 4000);
}

/* Start */
buildFields();
showForm();
update();
$("form").addEventListener("submit", (e) => e.preventDefault());
$("form").addEventListener("change", (e) => { if (e.target.name === "mode") { state.mode = e.target.value; update(); } });
$("form").addEventListener("reset", (e) => { e.preventDefault(); state = defaults(); showForm(); update(); });
$("copy").addEventListener("click", copyLetter);
$("chart").addEventListener("pointermove", pickFromPointer);
$("chart").addEventListener("pointerdown", pickFromPointer);
$("chart").addEventListener("keydown", (e) => {
  const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (move) { e.preventDefault(); selectYear(selectedYear + move); }
});
new ResizeObserver(() => { if (!$("chart-section").hidden) drawChart(); }).observe($("chart"));
