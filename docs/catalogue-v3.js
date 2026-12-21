"use strict";

const el = id => document.getElementById(id);
const search = el("search"), category = el("category"), sort = el("sort");
const grid = el("grid"), detail = el("detail");
const pageSize = 48;
const collator = new Intl.Collator("en", { sensitivity: "base", numeric: true });
const normalize = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

let vehicles = [], filtered = [], page = 1;
let inventoryReady = false;
let featuredVehicle = null, active = null, sequence = [];

async function loadInventory() {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15000);
  let collection;
  try {
    const response = await fetch(`./vehicles.json?v=${Date.now()}`, { cache: "no-store", signal: controller.signal });
    if (!response.ok) throw new Error("The vehicle collection could not be loaded.");
    collection = await response.json();
  } finally {
    window.clearTimeout(timeout);
  }
  if (!Array.isArray(collection)) throw new Error("The vehicle collection could not be loaded.");
  vehicles = collection;
  const categoryCounts = new Map();
  for (const vehicle of vehicles) {
    categoryCounts.set(vehicle.category, (categoryCounts.get(vehicle.category) || 0) + 1);
    vehicle.keywords = normalize([vehicle.name, vehicle.id, vehicle.spawn, vehicle.category, vehicle.type, vehicle.aliases].join(" "));
  }
  for (const name of [...categoryCounts.keys()].sort(collator.compare)) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = `${name} (${categoryCounts.get(name)})`;
    category.appendChild(option);
  }
  el("total-models").textContent = vehicles.length;
  el("available-label").textContent = vehicles.length === 1 ? "vehicle available" : "vehicles available";
  featuredVehicle = vehicles.find(vehicle => vehicle.id === "1016rwdevo") || vehicles[0] || null;
  if (featuredVehicle) {
    el("featured-image").src = `./images/${featuredVehicle.id}.webp`;
    el("featured-image").alt = `Studio render of the ${featuredVehicle.name}`;
    el("featured-name").textContent = featuredVehicle.name;
    el("featured").setAttribute("aria-label", `View ${featuredVehicle.name}`);
    el("featured").hidden = false;
    el("featured").disabled = false;
  } else {
    el("public-hero").classList.add("no-featured");
    el("empty-title").textContent = "No vehicles currently available";
    el("empty-description").textContent = "Check back for future additions to the collection.";
  }
  inventoryReady = true;
  render();
}

function results() {
  const tokens = normalize(search.value).split(/\s+/).filter(Boolean);
  const list = vehicles.filter(v => {
    if (category.value && v.category !== category.value) return false;
    return tokens.every(t => v.keywords.includes(t) || v.keywords.replace(/ /g, "").includes(t));
  });
  if (sort.value === "code") list.sort((a, b) => collator.compare(a.id, b.id));
  else if (sort.value === "category") list.sort((a, b) => collator.compare(a.category, b.category) || collator.compare(a.name, b.name));
  else list.sort((a, b) => collator.compare(a.name, b.name));
  return list;
}

function makeCard(v) {
  const card = document.createElement("article");
  card.className = "card";
  const open = document.createElement("button");
  open.type = "button";
  open.className = "card-main";
  open.setAttribute("aria-label", `View ${v.name}, reference ${v.spawn}`);
  const photo = document.createElement("span"); photo.className = "card-photo";
  const img = document.createElement("img");
  img.className = "card-image";
  img.src = `./thumbs/${v.id}.webp`;
  img.alt = `${v.name} front three-quarter view`;
  img.loading = "lazy";
  img.width = 480; img.height = 300;
  photo.append(img);
  const body = document.createElement("span"); body.className = "card-body";
  const name = document.createElement("span"); name.className = "card-name"; name.textContent = v.name;
  const meta = document.createElement("span"); meta.className = "card-meta";
  const code = document.createElement("span"); code.className = "card-code"; code.textContent = v.spawn;
  const cls = document.createElement("span"); cls.className = "card-class"; cls.textContent = v.category;
  meta.append(code, cls); body.append(name, meta); open.append(photo, body); card.append(open);
  open.addEventListener("click", () => openVehicle(v, filtered));
  return card;
}

function render() {
  if (!inventoryReady) return;
  filtered = results();
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  page = Math.max(1, Math.min(page, pages));
  const start = (page - 1) * pageSize;
  const current = filtered.slice(start, start + pageSize);
  grid.replaceChildren(...current.map(makeCard));
  grid.hidden = current.length === 0;
  el("empty").hidden = current.length !== 0;
  el("result-text").textContent = filtered.length === 1 ? "Showing 1 vehicle" : filtered.length ? `Showing ${start+1}${current.length>1?`–${start+current.length}`:""} of ${filtered.length} vehicles` : "0 vehicles";
  el("result-text").removeAttribute("data-loading");
  el("reload-catalogue").hidden = true;
  el("reset").hidden = !search.value && !category.value && sort.value === "name";
  el("pager").hidden = pages <= 1;
  el("prev").disabled = page === 1;
  el("next").disabled = page === pages;
  el("page-text").textContent = `Page ${page} of ${pages}`;
}

function rerender() { page = 1; render(); }
search.addEventListener("input", rerender);
category.addEventListener("change", rerender);
sort.addEventListener("change", rerender);
el("reset").addEventListener("click", () => { search.value=""; category.value=""; sort.value="name"; rerender(); search.focus(); });
function goPage(delta) { page += delta; render(); el("browse").scrollIntoView({ behavior: "smooth" }); }
el("prev").addEventListener("click", () => goPage(-1));
el("next").addEventListener("click", () => goPage(1));

function showAngle(view) {
  if (!active) return;
  const path = `./images/${active.id}${view === "rear" ? "-rear" : ""}.webp`;
  el("detail-image").src = path;
  el("detail-image").alt = `${active.name} ${view} three-quarter view`;
  el("front").setAttribute("aria-pressed", String(view === "front"));
  el("rear").setAttribute("aria-pressed", String(view === "rear"));
  el("full-image").href = path;
}
function setVehicle(v) {
  active = v;
  el("detail-title").textContent = v.name;
  el("detail-class").textContent = `${v.category} · 1 of 1 collection`;
  el("detail-code").textContent = v.spawn;
  el("copy-message").textContent = "";
  const index = sequence.findIndex(item => item.id === v.id);
  el("previous-vehicle").disabled = index <= 0;
  el("next-vehicle").disabled = index < 0 || index >= sequence.length - 1;
  showAngle("front");
}
function openVehicle(v, list) {
  if (!v) return;
  sequence = [...list];
  setVehicle(v);
  if (!detail.open) { detail.showModal(); document.body.classList.add("no-scroll"); }
}
function moveVehicle(delta) {
  const index = sequence.findIndex(v => v.id === active?.id);
  const v = sequence[index + delta];
  if (v) setVehicle(v);
}
el("featured").addEventListener("click", () => openVehicle(featuredVehicle, vehicles.slice().sort((a,b) => collator.compare(a.name,b.name))));
el("front").addEventListener("click", () => showAngle("front"));
el("rear").addEventListener("click", () => showAngle("rear"));
el("previous-vehicle").addEventListener("click", () => moveVehicle(-1));
el("next-vehicle").addEventListener("click", () => moveVehicle(1));
el("close").addEventListener("click", () => detail.close());
detail.addEventListener("close", () => { document.body.classList.remove("no-scroll"); active = null; });
detail.addEventListener("click", e => { if (e.target === detail) { const r=detail.getBoundingClientRect(); if (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) detail.close(); } });
detail.addEventListener("keydown", e => { if (e.key === "ArrowLeft") { e.preventDefault(); moveVehicle(-1); } else if (e.key === "ArrowRight") { e.preventDefault(); moveVehicle(1); } });
el("copy").addEventListener("click", async () => {
  if (!active) return;
  try {
    if (!navigator.clipboard) throw new Error("Clipboard unavailable");
    await navigator.clipboard.writeText(active.spawn);
  } catch {
    const range=document.createRange(); range.selectNodeContents(el("detail-code"));
    const selection=window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    if (!document.execCommand("copy")) { el("copy-message").textContent="Reference selected. Copy it manually."; return; }
    selection.removeAllRanges();
  }
  el("copy-message").textContent="Reference code copied.";
});

async function start() {
  try {
    await loadInventory();
  } catch (error) {
    el("result-text").textContent = error.name === "AbortError" ? "Loading the catalogue timed out." : "The vehicle collection could not be loaded.";
    el("result-text").removeAttribute("data-loading");
    el("reload-catalogue").hidden = false;
    el("public-hero").classList.add("no-featured");
    grid.hidden = true;
  }
}

start();
