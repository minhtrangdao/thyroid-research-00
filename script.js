const menuButton = document.querySelector(".menu-toggle");
const nav = document.querySelector(".nav-links");
menuButton?.addEventListener("click", () => {
  const isOpen = nav.classList.toggle("open");
  menuButton.setAttribute("aria-expanded", String(isOpen));
});
nav?.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
  nav.classList.remove("open");
  menuButton?.setAttribute("aria-expanded", "false");
}));

const fileInput = document.getElementById("csvFile");
const fileStatus = document.getElementById("fileStatus");

function parseCSV(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (ch === '"' && quoted && next === '"') { field += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === "," && !quoted) { row.push(field); field = ""; }
    else if ((ch === "\n" || ch === "\r") && !quoted) {
      if (ch === "\r" && next === "\n") i++;
      row.push(field); if (row.some(v => v.trim() !== "")) rows.push(row);
      row = []; field = "";
    } else field += ch;
  }
  row.push(field);
  if (row.some(v => v.trim() !== "")) rows.push(row);
  return rows;
}
const normalize = value => String(value ?? "").replace(/^\uFEFF/, "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
const escapeHTML = value => String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
function setTable(id, headers, rows) {
  const table = document.getElementById(id);
  table.innerHTML = `<thead><tr>${headers.map(h => `<th>${escapeHTML(h)}</th>`).join("")}</tr></thead><tbody>${
    rows.length ? rows.map(r => `<tr>${r.map(v => `<td>${escapeHTML(v)}</td>`).join("")}</tr>`).join("") :
    `<tr><td colspan="${headers.length}">No usable values found.</td></tr>`
  }</tbody>`;
}
function pct(n, total) { return total ? `${(100*n/total).toFixed(1)}%` : "0.0%"; }
function countBy(items) {
  const map = new Map();
  items.forEach(v => { const key = String(v || "Unknown").trim() || "Unknown"; map.set(key, (map.get(key)||0)+1); });
  return [...map.entries()].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
}
function renderData(text, filename) {
  const parsed = parseCSV(text);
  if (parsed.length < 2) throw new Error("The CSV appears to be empty or has no data rows.");
  const headers = parsed[0].map(normalize);
  const records = parsed.slice(1).map(row => Object.fromEntries(headers.map((h,i)=>[h, (row[i] ?? "").trim()])));
  const findKey = aliases => headers.find(h => aliases.includes(h));
  const ageKey = findKey(["age"]), genderKey = findKey(["gender","sex"]), riskKey = findKey(["risk"]), recurKey = findKey(["recurred","recurrence"]);
  if (!ageKey || !genderKey || !riskKey || !recurKey) {
    throw new Error("Required columns not found. The CSV should include Age, Gender, Risk, and Recurred.");
  }
  const valid = records.filter(r => r[ageKey] !== "");
  const ages = valid.map(r => Number(r[ageKey])).filter(Number.isFinite);
  const recurYes = valid.filter(r => /^(yes|1|true|recurred)$/i.test(r[recurKey])).length;
  const median = ages.sort((a,b)=>a-b);
  const mid = Math.floor(median.length/2);
  const med = median.length ? (median.length%2 ? median[mid] : (median[mid-1]+median[mid])/2) : null;
  const metricEls = document.querySelectorAll("#metrics .metric strong");
  metricEls[0].textContent = valid.length.toLocaleString();
  metricEls[1].textContent = pct(recurYes, valid.filter(r=>r[recurKey] !== "").length);
  metricEls[2].textContent = med === null ? "—" : (Number.isInteger(med) ? med : med.toFixed(1));
  document.querySelector("#metrics .metric:nth-child(1) small").textContent = "Rows with an age value";
  document.querySelector("#metrics .metric:nth-child(2) small").textContent = `${recurYes} recurrence records`;
  document.querySelector("#metrics .metric:nth-child(3) small").textContent = "Years";

  const genderCounts = countBy(valid.map(r=>r[genderKey]));
  setTable("genderTable", ["Gender","Count","Share"], genderCounts.map(([k,n])=>[k,n,pct(n,valid.length)]));
  const risks = countBy(valid.map(r=>r[riskKey]));
  setTable("riskTable", ["Risk","Total","Recurred","Rate"], risks.map(([k,n])=>{
    const group = valid.filter(r=>(r[riskKey]||"Unknown").trim()===k);
    const yes = group.filter(r=>/^(yes|1|true|recurred)$/i.test(r[recurKey])).length;
    const known = group.filter(r=>r[recurKey] !== "").length;
    return [k,n,yes,pct(yes,known)];
  }));
  const bands = [["Under 20",a=>a<20],["20–29",a=>a>=20&&a<30],["30–39",a=>a>=30&&a<40],["40–49",a=>a>=40&&a<50],["50–59",a=>a>=50&&a<60],["60+",a=>a>=60]];
  setTable("ageTable",["Age band","Count","Share"],bands.map(([label,test])=>{
    const n=ages.filter(test).length; return [label,n,pct(n,ages.length)];
  }));
  const outcomeCounts = countBy(valid.map(r=>r[recurKey] || "Unknown"));
  setTable("recurrenceTable",["Outcome","Count","Share"],outcomeCounts.map(([k,n])=>[k,n,pct(n,valid.length)]));
  fileStatus.textContent = `Successfully analysed ${filename}. ${valid.length} records included. Calculations are local to this browser.`;
}
fileInput?.addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    renderData(text, file.name);
  } catch (error) {
    fileStatus.textContent = `Could not analyse this file: ${error.message}`;
  }
});
