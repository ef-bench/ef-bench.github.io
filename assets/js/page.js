// Project page behaviour: theme, teaser, sprites, pipeline, gallery, data wall, 3D browser hand-off, lightbox. Plain ES modules, no build step.
import { initSprites } from "./sprites.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const KIND = { real: "Real arm", variant: "Edited arm", generated: "Generated arm" };   // paper terms (user 12-08 ~17:20)

// ---- theme --------------------------------------------------------------------------------------------------------------------------
$("#themeBtn").addEventListener("click", () => {
  const root = document.documentElement;
  const cur = root.getAttribute("data-theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const next = cur === "dark" ? "light" : "dark";
  root.setAttribute("data-theme", next);
  try { localStorage.setItem("theme", next); } catch (e) {}
});

// ---- scroll reveal + nav highlight ---------------------------------------------------------------------------------------------------
const rio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); rio.unobserve(e.target); } }), { threshold: 0.06 });
$$(".reveal").forEach((s) => rio.observe(s));
const links = new Map($$(".nav a[href^='#']").map((a) => [a.getAttribute("href").slice(1), a]));
const nio = new IntersectionObserver((es) => es.forEach((e) => {
  const a = links.get(e.target.id);
  if (a && e.isIntersecting) { links.forEach((x) => x.classList.remove("on")); a.classList.add("on"); }
}), { rootMargin: "-40% 0px -55% 0px" });
$$("main section[id]").forEach((s) => nio.observe(s));

// ---- lazy video (play only while visible) -------------------------------------------------------------------------------------------
const vio = new IntersectionObserver((es) => es.forEach((e) => {
  const v = e.target;
  if (e.isIntersecting) {
    if (!v.src && v.dataset.src) v.src = v.dataset.src;
    if (!reduce) v.play().catch(() => {});
  } else v.pause();
}), { rootMargin: "120px" });
const watchVideo = (v) => vio.observe(v);

// teaser: 1080 p on wide screens, 720 p otherwise
const teaser = $("#teaser");
teaser.dataset.src = innerWidth >= 1000 && !(navigator.connection && navigator.connection.saveData) ? "media/teaser_1080.mp4" : "media/teaser_720.mp4";
watchVideo(teaser);
$$(".turn video, .xsim video").forEach(watchVideo);
// posters of the videos below the fold load only when they are near the screen, so the hero poster gets the bandwidth first
const pio = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  pio.unobserve(e.target);
  e.target.dataset.near = "1";
  if (e.target.dataset.poster) e.target.poster = e.target.dataset.poster;
}), { rootMargin: "1000px" });
$$("video[data-poster]").forEach((v) => pio.observe(v));
const lazyPoster = (v, url) => { if (v.dataset.near) { v.poster = url; return; } if (url) { v.dataset.poster = url; pio.observe(v); } else { delete v.dataset.poster; v.removeAttribute("poster"); } };

// ---- sprites -------------------------------------------------------------------------------------------------------------------------
initSprites({ manifest: "assets/sprites/sprites.json" }).catch((e) => console.warn(e));

// ---- lightbox + hand-off to the 3D browser -----------------------------------------------------------------------------------------
const lb = $("#lb");
$("#lbX").addEventListener("click", () => lb.close());
lb.addEventListener("click", (e) => { if (e.target === lb) lb.close(); });
lb.addEventListener("close", () => { const v = $("video", lb); if (v) v.pause(); $("#lbBody").innerHTML = ""; $("#lbBody").className = "lb-body"; });
function open3d(id) {
  lb.close();
  load3d(id);
  $("#browser").scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
}
function dl(rows) { return "<dl>" + rows.filter((r) => r[1] != null && r[1] !== "").map((r) => `<dt>${esc(r[0])}</dt><dd>${esc(r[1])}</dd>`).join("") + "</dl>"; }
function showArm(a) {
  $("#lbBody").innerHTML = `<img src="media/gallery/${a.id}_1024.jpg" alt="${esc(a.name)} in the task scene">
    <div class="info"><h3>${esc(a.name)}</h3><div class="count">${esc(a.sub)}</div>
    ${dl([["Type", KIND[a.kind]], ["Degrees of freedom", a.dof], ["Gripper", a.grip], ["Based on", a.parent_name]])}
    ${a.v3d === false ? "" : '<button type="button" class="btn" id="to3d">Open in the 3D browser</button>'}</div>`;
  if (a.v3d !== false) $("#to3d").addEventListener("click", () => open3d(a.id));
  lb.showModal();
}
function showClip(w, task) {
  $("#lbBody").innerHTML = `<video src="media/wall/${w.id}_${task}_tp3_1280.mp4" poster="media/wall/${w.id}_${task}_poster_640.jpg" autoplay muted loop playsinline controls></video>
    <div class="info"><h3>${esc(w.name)}</h3><div class="count">${esc(w.sub)}</div>
    ${dl([["Task", task === "t1" ? "Pick and place" : "Open drawer"], ["Type", KIND[w.kind]], ["Degrees of freedom", w.dof], ["Gripper", w.grip]])}
    <button type="button" class="btn" id="to3d">Open in the 3D browser</button></div>`;
  $("#to3d").addEventListener("click", () => open3d(w.id));
  lb.showModal();
}

// ---- filter examples (user 11-29 ~19:55): each card under the pipeline opens a real arm built to fail it (negative control, src/feas/v0/broken.py),
// put through the filter's own code (gen/page/filterex/render_examples.py). Numbers from outputs/gen/2026-11-29_filter_examples/L*.json.
const FX = {
  L1: { v: true, h: "L1 Kinematics: two joints on one axis",
    p: "A generated 6-DoF arm, broken on purpose: joint 3 was moved onto the axis of joint 2 (red line). Turning joint 2 (red beads) or joint 3 (blue beads) moves the hand along the same path, so the arm has lost one direction of motion.",
    k: [["Test", "Jacobian full rank in at least 95% of 200 random poses"], ["This arm", "full rank in 0 of 200"]] },
  L2: { v: true, h: "L2 Self-collision: links collide in most poses",
    p: "The generator picks each arm's home pose itself and drops arms that have no clean home. So L2 also tests the arm, not only one pose: its links must stay apart in most of 500 random joint poses. Left: the real UR5e. Right: an edited arm the generator really made, a UR5e with an added wrist joint. The video shows 16 of the filter's own random poses, colliding links in red and orange. The added wrist link hits the link before it unless the new joint stays within 12° of zero, out of a 137° limit each way. Narrowing the limit to 12° would leave a joint that barely moves.",
    k: [["Test", "self-collision in at most 90% of 500 random poses, clean mount and home"], ["Real UR5e", "19%, pass"], ["This arm", "94%, fail"]],
    n: "The check is conservative. A similar edited arm (ur5e_v005) also fails it, yet its scripted program completes pick and place 10 of 10 times in MuJoCo." },
  L3: { v: false, h: "L3 Reach: too few grasp poses on the table",
    p: "Each dot is a grasp spot on the table, tried with 6 hand orientations. Green: 3 or more orientations reachable. Amber: 1 or 2. Red: none. The right arm is an edited arm the generator really made: a UR5e with one wrist joint locked (5 DoF). It looks the same, but its hand can no longer point down at most angles.",
    k: [["Test", "at least 20% of 360 grasp poses reachable"], ["Real UR5e", "66%, pass"], ["This arm", "2%, fail"]],
    n: "A real generator output, not built to fail. Locking a wrist joint is the commonest reason generated arms fail L3." },
  L4: { v: true, h: "L4 Actuation: the motors cannot carry the arm",
    p: "The same Panda with every arm motor limited to 5% of its torque. The filter moves the arm to a task pose while it carries a 0.5 kg object (green beads: planned hand path, red: actual). The healthy Panda tracks within 1 mm. The weak one cannot hold itself up. The filter runs this test without contacts, so a table cannot hold the arm up. The video turns contacts on for the weak arm so it falls onto the table.",
    k: [["Test", "tracking error under 2 cm, gravity torque under the motor limit"], ["Healthy panda", "1 mm, 0.66 of the limit"], ["This arm", "1.03 m, 13 times the limit"]] },
  L5: { v: true, h: "L5 Grasp: the object slips at lift",
    p: "The same Panda with its grip force cut from 100 N to 1 N. The filter closes the fingers on a 4.8 cm, 0.2 kg box in physics and lifts. The healthy Panda lifts the box 15 cm. The weak grip touches both sides of the box but leaves it on the table.",
    k: [["Test", "box rises at least 10 cm and moves under 2 cm in the hand"], ["Healthy panda", "15 cm, pass"], ["This arm", "0 cm, fail"]] },
};
const FXPAIR = ["L1"];   // layers with a healthy | rejected still (page5 renders), filled by build.py
function showFx(id) {
  const f = FX[id];
  const m = `media/filter/${id}`;
  $("#lbBody").className = "lb-body fx";
  $("#lbBody").innerHTML = (f.v ? `<video src="${m}.mp4" poster="${m}.jpg" autoplay muted loop playsinline controls></video>` : `<img src="${m}.jpg" alt="${esc(f.h)}">`) +
    `<div class="info"><h3>${esc(f.h)}</h3><p>${esc(f.p)}</p><div class="fxk">${f.k.map(([a, b]) => `<span><b>${esc(a)}:</b> ${esc(b)}</span>`).join("")}</div>` +
    `<p>${esc(f.n || "An arm built to fail this layer on purpose. All 19 such arms fail at the layer they were built for.")}</p>` +
    (FXPAIR.includes(id) ? `<img class="fxpair" loading="lazy" src="${m}_pair.jpg" alt="Healthy arm that passes ${id}, next to the arm it rejects">` : "") + "</div>";
  lb.showModal();
}
// user 11-29 ~22:10: the failing arms got their own row of cards under the pipeline (buttons, so Enter / Space work natively)
$$(".fxc[data-fx]").forEach((b) => b.addEventListener("click", () => showFx(b.dataset.fx)));

// ---- 3D browser: a Cycles still first, the viewer (three.js + GLB) loads behind it and fades in when ready -----------------------------------
const box3d = $("#frame3d"), view3d = $("#viewer"), still3d = $("#still3dImg"), txt3d = $("#still3dTxt");
let started3d = false, poll3d = 0;
const hasGL = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } })();
const slowNet = !!(navigator.connection && (navigator.connection.saveData || /(^|-)(2g|3g)$/.test(navigator.connection.effectiveType || "")));
function note3d(t, busy) { txt3d.textContent = t; $("#still3dPill").classList.toggle("idle", !busy); }
function load3d(id) {
  if (!hasGL) { note3d("This browser has no WebGL, so the 3D viewer cannot start.", false); return; }
  if (started3d && !id) return;
  started3d = true;
  clearInterval(poll3d);
  box3d.classList.remove("ready");
  if (id) { still3d.src = `media/gallery/${encodeURIComponent(id)}_1024.jpg`; still3d.alt = "The selected arm in the task scene"; }
  note3d("Loading the 3D viewer…", true);
  // still first: the viewer download starts only after the still is on screen (or after 2.5 s), so the two do not fight for a slow link
  let go = false;
  const start = () => {
    if (go) return; go = true;
    view3d.src = "arms/" + (id ? "?arm=" + encodeURIComponent(id) : "");
    const t0 = performance.now();
    poll3d = setInterval(() => {
      let ok = false;
      try { const v = view3d.contentWindow && view3d.contentWindow.__viewer; ok = !!(v && v.ready()); } catch (e) {}
      if (ok) { clearInterval(poll3d); box3d.classList.add("ready"); view3d.removeAttribute("tabindex"); }
      else if (performance.now() - t0 > 40000) { clearInterval(poll3d); note3d("The 3D viewer is slow to start. Click to try again, or open it on its own page below.", false); started3d = false; }
    }, 150);
  };
  if (still3d.complete && still3d.naturalWidth) start();
  else { still3d.addEventListener("load", start, { once: true }); still3d.addEventListener("error", start, { once: true }); setTimeout(start, 2500); }
}
$("#still3d").addEventListener("click", () => load3d());
if (slowNet) note3d("Tap to explore this arm in 3D", false);
else new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); load3d(); } }, { rootMargin: "400px" }).observe(box3d);
if (!hasGL) note3d("This browser has no WebGL, so the 3D viewer cannot start.", false);

// ---- gallery -----------------------------------------------------------------------------------------------------------------------
async function gallery() {
  const D = await (await fetch("data/gallery.json")).json();
  const byId = new Map(D.arms.map((a) => [a.id, a]));
  D.arms.forEach((a) => { a.parent_name = a.parent && byId.get(a.parent) ? byId.get(a.parent).name : a.parent ? a.parent : ""; });
  const sel = { kind: new Set(), dof: new Set() };
  const PAGE = 24;
  let shown = PAGE, list = D.arms;
  const grid = $("#galGrid"), more = $("#galMore"), count = $("#galCount");
  const render = () => {
    list = D.arms.filter((a) => (!sel.kind.size || sel.kind.has(a.kind)) && (!sel.dof.size || sel.dof.has(String(a.dof))));
    grid.innerHTML = list.slice(0, shown).map((a) =>
      `<button type="button" class="card" data-id="${a.id}"><img loading="lazy" width="512" height="512" src="media/gallery/${a.id}_512.jpg" alt="${esc(a.name)}"><div class="cap"><b>${esc(a.name)}</b><span>${esc(a.sub)} · ${a.dof} DoF</span></div></button>`).join("");
    count.textContent = `${list.length} of ${D.arms.length} arms`;
    more.parentElement.hidden = shown >= list.length;
  };
  grid.addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showArm(byId.get(c.dataset.id)); });
  more.addEventListener("click", () => { shown += 48; render(); });
  $$("#galFilters .chipset").forEach((set) => set.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const s = sel[set.dataset.key];
    s.has(b.dataset.v) ? s.delete(b.dataset.v) : s.add(b.dataset.v);
    b.classList.toggle("on", s.has(b.dataset.v));
    shown = PAGE; render();
  }));
  render();
}

// ---- data wall -----------------------------------------------------------------------------------------------------------------------
async function wall() {
  const D = await (await fetch("data/wall.json")).json();
  const st = { task: "t1", cam: "tp3" };
  const grid = $("#wallGrid");
  const src = (w) => `media/wall/${w.id}_${st.task}_${st.cam === "tp3" ? "tp3_640" : "wrist_640"}.mp4`;
  const poster = (w) => `media/wall/${w.id}_${st.task}_poster_640.jpg`;
  grid.innerHTML = D.arms.map((w) =>
    `<button type="button" class="card" data-id="${w.id}"><video muted loop playsinline preload="none" aria-label="${esc(w.name)}"></video><div class="cap"><b>${esc(w.name)}</b><span class="tier t${w.tier}">${esc(w.label)}</span><span>${w.dof} DoF · ${esc(w.grip)}</span></div></button>`).join("");
  const cards = $$(".card", grid);
  const apply = () => cards.forEach((c, i) => {
    const w = D.arms[i], v = $("video", c);
    v.dataset.src = src(w);
    lazyPoster(v, st.cam === "tp3" ? poster(w) : "");
    if (v.src) { v.src = v.dataset.src; if (!reduce) v.play().catch(() => {}); }
  });
  apply();
  cards.forEach((c) => watchVideo($("video", c)));
  grid.addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) showClip(D.arms[cards.indexOf(c)], st.task); });
  const bind = (id, key) => $(id).addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $$("button", $(id)).forEach((x) => x.classList.toggle("on", x === b));
    st[key] = b.dataset.v; apply();
  });
  bind("#wallTask", "task"); bind("#wallCam", "cam");
}

// ---- cross-simulator tabs ---------------------------------------------------------------------------------------------------------------
async function sims() {
  const D = await (await fetch("data/xsim.json")).json();
  const v = $(".xsim video"), bar = $("#simTab"), cap = $("#simCap");
  const T = { A: "real arm", B: "edited arm", C: "generated arm" }, TB = { A: "Real", B: "Edited", C: "Generated" };
  const tabs = D.tabs.filter((t) => t.task === "t1");
  const t2 = D.tabs.find((t) => t.task === "t2");
  bar.innerHTML = tabs.map((t) => `<button type="button" data-k="${t.key}"${t.default ? ' class="on"' : ""} aria-label="${T[t.tier]}">${TB[t.tier]}</button>`).join("");
  const show = (t) => {
    const tier = T[t.tier];
    v.dataset.src = t.src; v.dataset.poster = t.poster; v.poster = t.poster;
    if (v.src) { v.src = t.src; if (!reduce) v.play().catch(() => {}); }
    v.setAttribute("aria-label", `Three-panel replay of ${t.arm_name} in MuJoCo, Isaac Sim and Genesis`);
    cap.innerHTML = `<b>${esc(t.arm_name)}</b> (${esc(tier)}, ${t.dof} DoF). ${D.panels.length === 4 ? `Top: ${esc(D.panels[0])} · ${esc(D.panels[1])}. Bottom: ${esc(D.panels[2])} · ${esc(D.panels[3])}` : `Left to right: ${D.panels.map(esc).join(" · ")}`}. Each simulator runs its own physics and draws with its own renderer, so the looks differ.`;
  };
  show(tabs.find((t) => t.default) || tabs[0]);
  bar.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    $$("button", bar).forEach((x) => x.classList.toggle("on", x === b));
    show(tabs.find((t) => t.key === b.dataset.k));
  });
}

gallery().catch((e) => { console.warn(e); $("#galGrid").textContent = "The gallery could not be loaded."; });
sims().catch((e) => console.warn(e));
wall().catch((e) => { console.warn(e); $("#wallGrid").textContent = "The data wall could not be loaded."; });

// ---- results (round 5, user 11-29 ~18:20): one success definition (task done, no unwanted contact), counts only, no percentages -------
function wilson(k, n, z = 1.96) {
  if (!n) return [0, 0];
  const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - h) / d), Math.min(1, (c + h) / d)];
}
const of = (k, n) => `${k} of ${n}`;
const pct = (k, n) => `${Math.round(100 * k / n)}%`;   // user 11-30 ~10:40: scores as percentages (was counts, 11-29 round 5)
const SER = { policy: "VLA policy", agent: "VLM policy" };
const CONTACT = ["collision", "distractor_touch", "unclean_success"];
// round 6 (user 11-29 ~19:20): each held-out card opens a strip of its arms, a click opens the arm card (lightbox)
const FACTOR = { col: "colour", grip: "gripper", dof: "DoF", link: "links", "dof+grip": "DoF + gripper", "link+grip": "links + gripper" };
async function holdArms(R) {
  const G = await (await fetch("data/gallery.json")).json();
  const byId = new Map(G.arms.map((a) => [a.id, a]));
  G.arms.forEach((a) => { a.parent_name = a.parent && byId.get(a.parent) ? byId.get(a.parent).name : a.parent || ""; });
  for (const g of R.groups) {
    const det = $(`.hold-arms[data-g="${g.id}"]`); if (!det) continue;
    $("summary", det).textContent = `Show the ${g.members.length} arms`;
    const grid = $(".hold-grid", det);
    det.addEventListener("toggle", () => {
      if (!det.open || grid.childElementCount) return;
      grid.innerHTML = g.members.map((m) => { const a = byId.get(m.id);
        const top = m.factor ? `${a.parent_name || a.name}, ${FACTOR[m.factor] || m.factor} changed` : a.name;
        const sub = m.diff || a.sub;
        return `<button type="button" data-id="${a.id}" title="${esc(a.name)}"><img loading="lazy" width="512" height="512" src="media/gallery/${a.id}_512.jpg" alt="${esc(a.name)}"><span>${esc(top)}<small>${esc(sub)}</small></span></button>`; }).join("");
    });
    grid.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) showArm(byId.get(b.dataset.id)); });
  }
}
async function results() {
  const R = await (await fetch("data/results.json")).json();
  holdArms(R).catch((e) => console.warn(e));
  const sum = (task, who, key) => R.groups.reduce((a, g) => a + (g[task][who] ? g[task][who][key] : 0), 0);
  const allRow = (task) => { const o = {}; for (const w of ["policy", "agent"]) if (R.groups[0][task][w]) o[w] = { clean: sum(task, w, "clean"), n: sum(task, w, "n") }; return o; };
  const tip = document.createElement("div"); tip.className = "ctip"; tip.setAttribute("role", "tooltip");
  function draw(id, task) {
    const fig = $(id), plot = $(".plot", fig);
    const rows = R.groups.map((g) => ({ label: g.label, sub: `${g.arms} arms`, desc: g.desc, s: g[task] })).concat([{ label: "All held-out", sub: `${R.groups.reduce((a, g) => a + g.arms, 0)} arms`, s: allRow(task), all: true },
      { label: "Training arms", sub: "11 arms, reference", s: { policy: task === "pick" ? R.train_seen : R.train_seen_t2 }, all: true, ref: true }]);
    plot.innerHTML = rows.map((r) => `<div class="crow${r.all ? " all" : ""}${r.ref ? " ref" : ""}"><div class="clab">${esc(r.label)}<small>${esc(r.sub)}</small></div><div class="ctrack">` +
      ["policy", "agent"].filter((w) => r.s[w]).map((w) => {
        const v = r.s[w], k = v.clean, p = k / v.n, [lo, hi] = wilson(k, v.n);
        const t = `<b>${SER[w]}</b> · ${esc(r.label)}<br>${pct(k, v.n)} succeeded (${of(k, v.n)} episodes)<br>Interval: about ${Math.round(100 * lo)}% to ${Math.round(100 * hi)}%`;
        return `<div class="cb ${w}"><i class="fill" style="width:calc((100% - 56px) * ${p})"></i><i class="ci" style="left:calc((100% - 56px) * ${lo});width:calc((100% - 56px) * ${hi - lo})"></i>` +
          `<span class="val" style="left:calc((100% - 56px) * ${hi} + 6px)">${pct(k, v.n)}</span><span class="hit" data-tip="${esc(t)}"></span></div>`;
      }).join("") + "</div></div>").join("") +
      `<div class="caxis"><span></span><div>${[[0, "0%"], [50, "50%"], [100, "100%"]].map(([x, l]) => `<span style="left:${x}%">${l}</span>`).join("")}</div></div>`;
    plot.style.setProperty("--n", rows.length);
    fig.appendChild(tip.cloneNode());
    const tp = $(".ctip", fig);
    $$(".hit", plot).forEach((h) => {
      h.addEventListener("pointerenter", () => { tp.innerHTML = h.dataset.tip; tp.classList.add("on"); });
      h.addEventListener("pointermove", (e) => { const b = fig.getBoundingClientRect(); const x = Math.min(e.clientX - b.left + 12, b.width - 270); tp.style.left = `${Math.max(8, x)}px`; tp.style.top = `${e.clientY - b.top + 14}px`; });
      h.addEventListener("pointerleave", () => tp.classList.remove("on"));
    });
  }
  function table() {
    const head = "<tr><th>Group</th><th>Arms</th><th>Pick and place: VLA policy</th><th>Pick and place: VLM policy</th><th>Open drawer: VLA policy</th><th>Open drawer: VLM policy</th></tr>";
    const cell = (v) => v ? `${pct(v.clean, v.n)} <small>(${v.clean}/${v.n})</small>` : "–";
    const body = R.groups.map((g) => `<tr><td>${esc(g.label)}</td><td>${g.arms}</td><td>${cell(g.pick.policy)}</td><td>${cell(g.pick.agent)}</td><td>${cell(g.drawer.policy)}</td><td>${cell(g.drawer.agent)}</td></tr>`).join("");
    const a = allRow("pick"), d = allRow("drawer");
    $("#resTable").innerHTML = `<table>${head}${body}<tr><td><b>All held-out</b></td><td>${R.groups.reduce((x, g) => x + g.arms, 0)}</td><td>${cell(a.policy)}</td><td>${cell(a.agent)}</td><td>${cell(d.policy)}</td><td>${cell(d.agent)}</td></tr>` +
      `<tr><td>Training arms (11 tested)</td><td>11</td><td>${cell(R.train_seen)}</td><td>–</td><td>${cell(R.train_seen_t2)}</td><td>–</td></tr></table>`;
  }
  draw("#chPick", "pick"); draw("#chDrawer", "drawer"); table();
  $("#ownArm").innerHTML = R.own_arm.map((o) => `<div class="own-card"><h4>${esc(o.arm)}</h4><p>Pick and place, ${o.n} episodes. ${esc(o.role)}</p>` +
    [["single", "VLA policy trained on this arm only", o.single], ["pool", "VLA policy trained on 199 arms", o.pool], ["oracle", "Scripted program (reference)", o.oracle]]
      .map(([c, l, k]) => `<div class="own-row ${c}"><span>${l}</span><span class="t"><i style="width:${100 * k / o.n}%"></i></span><span class="n">${pct(k, o.n)}</span></div>`).join("") + "</div>").join("");
  const a = allRow("pick"), d = allRow("drawer"), p4 = R.groups.find((g) => g.id === "P4");
  const agFail = R.groups.reduce((x, g) => x + g.pick.agent.n - g.pick.agent.clean, 0);
  const agContact = R.groups.reduce((x, g) => x + CONTACT.reduce((y, c) => y + (g.pick.agent.fail[c] || 0), 0), 0);
  const K = { pol_all: pct(a.policy.clean, a.policy.n), pol_seen: pct(R.train_seen.clean, R.train_seen.n), pol_dr: pct(d.policy.clean, d.policy.n), pol_dr_seen: pct(R.train_seen_t2.clean, R.train_seen_t2.n), pol_p4: pct(p4.pick.policy.clean, p4.pick.policy.n),
    ag_p4: pct(p4.pick.agent.clean, p4.pick.agent.n), ag_all: pct(a.agent.clean, a.agent.n), ag_contact: pct(agContact, agFail), ag_dr: pct(d.agent.clean, d.agent.n) };
  $$("#resFind [data-k]").forEach((s) => { s.textContent = K[s.dataset.k]; });
  if (R.diversity) diversity(R.diversity);
}
// paper Fig. 4 in the page look: one ridge per set (histogram, 0.025 bins), median dot, 10th-90th percentile bar, joint-axis patterns
function diversity(D) {
  const plot = $("#chDiv .plot"); if (!plot) return;
  const W = 600, RH = 46, X0 = 130, X1 = W - 70, H = D.rows.length * RH + 34, x = (v) => X0 + v * (X1 - X0);
  const top = Math.max(...D.rows.flatMap((r) => r.hist));
  const svg = D.rows.map((r, i) => {
    const y = (i + 1) * RH, gen = r.key === "G";
    const pts = r.hist.map((d, b) => { const yy = (y - 4 - d / top * (RH - 10)).toFixed(1); return `${x(b * D.bin).toFixed(1)},${yy} ${x((b + 1) * D.bin).toFixed(1)},${yy}`; }).join(" ");
    return `<g class="drow${gen ? " gen" : ""}"><polygon class="dfill" points="${x(0)},${y - 4} ${pts} ${x(1)},${y - 4}"/><polyline class="dline" points="${x(0)},${y - 4} ${pts} ${x(1)},${y - 4}"/>` +
      `<line class="dbar" x1="${x(r.p10)}" x2="${x(r.p90)}" y1="${y}" y2="${y}"/><circle class="ddot" cx="${x(r.median)}" cy="${y}" r="4"/>` +
      `<text class="dlab" x="${X0 - 10}" y="${y - 12}" text-anchor="end">${esc(r.label)}</text><text class="dsub" x="${X0 - 10}" y="${y + 2}" text-anchor="end">median ${r.median.toFixed(2)}</text>` +
      `<text class="dpat" x="${X1 + 35}" y="${y - 2}" text-anchor="middle">${r.patterns}</text></g>`;
  }).join("");
  const ax = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line class="dgrid" x1="${x(v)}" x2="${x(v)}" y1="8" y2="${H - 26}"/><text class="dtick" x="${x(v)}" y="${H - 12}" text-anchor="middle">${v}</text>`).join("");
  plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pairwise functional distance per set of arms">${ax}${svg}` +
    `<text class="dtick" x="${X1 + 35}" y="14" text-anchor="middle">axis patterns</text><text class="dtick" x="${(X0 + X1) / 2}" y="${H}" text-anchor="middle">functional distance</text></svg>`;
}
results().catch((e) => console.warn("results", e));
