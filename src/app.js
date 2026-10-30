import {
  MESES, MESES_CORTOS, TABLAS_2026, VARIABLES, SS, FESTIVOS_2027_ANDALUCIA,
  GRUPO_COTIZACION_POR_NIVEL, perfilPorDefecto,
} from "./data.js";
import { calcularNominas, r2 } from "./calc.js";

const STORAGE_KEY = "previsto-nomina-2027:v1";
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- Formato ----------
const nf = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const eur = (n) => `${nf.format(n)}\u00a0€`;
const pct = (n) => `${nf.format(n)}\u00a0%`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- Estado ----------
function cargar() {
  const base = perfilPorDefecto();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw);
    const merged = { ...base, ...saved, supuestos: { ...base.supuestos, ...(saved.supuestos || {}) } };
    merged.meses = base.meses.map((m, i) => ({ ...m, ...((saved.meses || [])[i] || {}) }));
    return merged;
  } catch {
    return base; // almacenamiento no disponible (p. ej. iframe aislado)
  }
}
function guardar() {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* sin persistencia */ }
}
let state = cargar();
let mesSel = 0;
let resultado = null;

// ---------- Inicialización del formulario ----------
function initSelects() {
  const nivel = $("#f-nivel");
  nivel.innerHTML = Object.entries(TABLAS_2026.niveles)
    .map(([n, t]) => `<option value="${n}">Nivel ${n} · ${esc(t.nombre.split(" (")[0])}</option>`).join("");
  for (const sel of $$(".sel-mes")) {
    sel.innerHTML = MESES.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("");
  }
}

function syncForm() {
  for (const el of $$("[data-k]")) {
    const v = state[el.dataset.k];
    if (el.type === "checkbox") el.checked = !!v;
    else if (el.dataset.type === "bool-sel") el.value = String(!!v);
    else el.value = v ?? "";
  }
  for (const el of $$("[data-s]")) {
    const v = state.supuestos[el.dataset.s];
    if (el.type === "checkbox") el.checked = !!v;
    else el.value = v ?? "";
  }
}

function leer(el) {
  const t = el.dataset.type;
  if (el.type === "checkbox") return el.checked;
  if (t === "bool-sel") return el.value === "true";
  if (t === "int") return Math.trunc(Number(el.value) || 0);
  if (t === "num") return Number(el.value) || 0;
  if (t === "optnum") return el.value;
  return el.value;
}

let pendiente = 0;
function programar() {
  cancelAnimationFrame(pendiente);
  pendiente = requestAnimationFrame(() => { recalcular(); guardar(); });
}

function bindForm() {
  $("#form").addEventListener("input", (e) => {
    const el = e.target.closest("[data-k]");
    if (!el) return;
    state[el.dataset.k] = leer(el);
    if (el.dataset.k === "nivel") {
      state.grupoCot = GRUPO_COTIZACION_POR_NIVEL[state.nivel] ?? 7;
      syncForm();
    }
    if (el.dataset.k === "mesInicio" && state.mesFin < state.mesInicio) { state.mesFin = state.mesInicio; syncForm(); }
    if (el.dataset.k === "mesFin" && state.mesFin < state.mesInicio) { state.mesInicio = state.mesFin; syncForm(); }
    programar();
  });
  $("#p-supuestos").addEventListener("input", (e) => {
    const el = e.target.closest("[data-s]");
    if (!el) return;
    state.supuestos[el.dataset.s] = el.type === "checkbox" ? el.checked : Number(el.value) || 0;
    programar();
  });
  $("#presets").addEventListener("click", (e) => {
    const b = e.target.closest("[data-inc]");
    if (!b) return;
    state.supuestos.incrementoConvenio = Number(b.dataset.inc);
    syncForm();
    programar();
  });
  $("#reset").addEventListener("click", () => {
    state = perfilPorDefecto();
    syncForm();
    buildGrid();
    recalcular();
    guardar();
  });
  $("#csv").addEventListener("click", descargarCSV);
}

// ---------- Pestañas ----------
function activarTab(nombre, foco = false) {
  for (const b of $$(".tabs [role=tab]")) {
    const on = b.dataset.tab === nombre;
    b.setAttribute("aria-selected", on ? "true" : "false");
    b.tabIndex = on ? 0 : -1;
    if (on && foco) b.focus();
  }
  for (const p of $$(".tabpanel")) p.hidden = p.id !== `p-${nombre}`;
  if (nombre === "resumen" && resultado) renderChart(resultado);
}
function bindTabs() {
  const tabs = $$(".tabs [role=tab]");
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => activarTab(b.dataset.tab));
    b.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      activarTab(tabs[(i + d + tabs.length) % tabs.length].dataset.tab, true);
    });
  });
  for (const b of $$("[data-goto]")) b.addEventListener("click", () => { activarTab(b.dataset.goto); $("#resultados").scrollIntoView({ behavior: "smooth", block: "start" }); });
}

// ---------- Rejilla de variables ----------
function domingosPorMes() {
  const out = Array(12).fill(0);
  for (let d = new Date(Date.UTC(2027, 0, 1)); d.getUTCFullYear() === 2027; d.setUTCDate(d.getUTCDate() + 1)) {
    if (d.getUTCDay() === 0) out[d.getUTCMonth()]++;
  }
  return out;
}
const DOMINGOS = domingosPorMes();
const FESTIVOS_MES = (() => {
  const out = Array.from({ length: 12 }, () => ({ n: 0, esp: 0 }));
  for (const f of FESTIVOS_2027_ANDALUCIA) {
    const m = Number(f.fecha.slice(5, 7)) - 1;
    out[m].n++;
    if (f.especial) out[m].esp++;
  }
  return out;
})();

function buildGrid() {
  const t = $("#t-vars");
  let h = `<thead><tr><th scope="col" class="sr">Concepto</th><th scope="col">Todos</th>${MESES_CORTOS.map((m) => `<th scope="col">${m}</th>`).join("")}</tr></thead><tbody>`;
  h += `<tr class="ref"><th scope="row">Domingos del mes</th><td></td>${DOMINGOS.map((n) => `<td>${n}</td>`).join("")}</tr>`;
  h += `<tr class="ref"><th scope="row">Festivos (Andalucía)</th><td></td>${FESTIVOS_MES.map((f) => `<td>${f.n}${f.esp ? ` <span title="Festivos especiales del convenio">(${f.esp}\u00a0esp.)</span>` : ""}</td>`).join("")}</tr>`;
  for (const v of VARIABLES) {
    h += `<tr><th scope="row">${esc(v.etiqueta)}</th><td class="all"><input type="number" min="0" step="${v.paso}" inputmode="decimal" data-all="${v.key}" aria-label="${esc(v.etiqueta)}, todos los meses"></td>`;
    for (let m = 0; m < 12; m++) {
      h += `<td data-col="${m}"><input type="number" min="0" step="${v.paso}" inputmode="decimal" data-var="${v.key}" data-m="${m}" aria-label="${esc(v.etiqueta)}, ${MESES[m]}" value="${state.meses[m][v.key] || ""}" placeholder="0"></td>`;
    }
    h += "</tr>";
  }
  h += "</tbody>";
  t.innerHTML = h;
  $("#cal-note").textContent = "Festivos de 2027 según el BOE y el Decreto 84/2026 de Andalucía (los 12 de la tabla; los dos locales dependen de tu municipio). Festivos especiales del convenio: 1 y 6 de enero y 25 de diciembre.";
}

function bindGrid() {
  const t = $("#t-vars");
  t.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.all) {
      const val = el.value === "" ? 0 : Number(el.value) || 0;
      for (let m = 0; m < 12; m++) {
        state.meses[m][el.dataset.all] = val;
        const inp = t.querySelector(`[data-var="${el.dataset.all}"][data-m="${m}"]`);
        if (inp) inp.value = val || "";
      }
    } else if (el.dataset.var) {
      state.meses[Number(el.dataset.m)][el.dataset.var] = Number(el.value) || 0;
    } else return;
    programar();
  });
}

function marcarMesesInactivos() {
  const ini = Math.min(state.mesInicio, state.mesFin);
  const fin = Math.max(state.mesInicio, state.mesFin);
  $$("#t-vars td[data-col]").forEach((td) => {
    const m = Number(td.dataset.col) + 1;
    td.classList.toggle("off", m < ini || m > fin);
  });
}

// ---------- Renderizado de resultados ----------
function renderResumenKPI(r) {
  const a = r.anual;
  $("#summary").innerHTML = `
    <div><div class="k">Líquido anual previsto</div><div class="v main">${eur(a.liquido)}</div><div class="s">${r.mesesActivos} mes${r.mesesActivos === 1 ? "" : "es"} de alta</div></div>
    <div><div class="k">Líquido medio al mes</div><div class="v">${eur(a.liquidoMedio)}</div><div class="s">${r.prorrata ? "Pagas prorrateadas" : "Media de las 12 nóminas, con pagas extra"}</div></div>
    <div><div class="k">Devengado anual</div><div class="v">${eur(a.devengado)}</div><div class="s">Tabla 2027: ${eur(r.t27.salarioAnual)}</div></div>
    <div><div class="k">IRPF (tipo) · Seg. Social</div><div class="v">${pct(r.tipoIRPF)}</div><div class="s">${eur(a.irpf)} IRPF · ${eur(a.ss)} SS${r.tipoManual ? " · tipo manual" : ""}</div></div>`;
}

function renderChart(r) {
  const cw = $("#chart").clientWidth;
  const W = Math.max(300, Math.round(cw || 720));
  const H = W < 520 ? 230 : 270;
  const L = W < 520 ? 40 : 52, B = 28, T = 10, R = 8;
  const act = r.meses;
  const max = Math.max(1, ...act.map((m) => m.totalDevengado));
  const step = max > 4000 ? 1000 : max > 2000 ? 500 : 250;
  const top = Math.ceil(max / step) * step;
  const y = (v) => T + (H - T - B) * (1 - v / top);
  const bw = (W - L - R) / 12;
  let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" focusable="false">`;
  for (let v = 0; v <= top; v += step) {
    s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e4ded0" stroke-width="1"/>`;
    s += `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${nf.format(v).replace(",00", "")}</text>`;
  }
  act.forEach((m, i) => {
    const x = L + i * bw + bw * 0.14;
    const w = bw * 0.72;
    if (m.activo) {
      const segs = [
        ["Líquido", m.liquido, "#0b6e6e"],
        ["IRPF", m.irpf, "#c4553b"],
        ["Seguridad Social", m.totalSS, "#cf9422"],
      ];
      let acc = 0;
      s += `<g class="bar-hit"><title>${MESES[i]}: devengado ${eur(m.totalDevengado)} · líquido ${eur(m.liquido)} · IRPF ${eur(m.irpf)} · SS ${eur(m.totalSS)}</title>`;
      for (const [, v, c] of segs) {
        if (v <= 0) continue;
        const y1 = y(acc + v), y0 = y(acc);
        s += `<rect x="${x}" y="${y1}" width="${w}" height="${Math.max(0, y0 - y1)}" fill="${c}"/>`;
        acc += v;
      }
      s += `</g>`;
    }
    s += `<text x="${x + w / 2}" y="${H - 8}" text-anchor="middle">${MESES_CORTOS[i]}</text>`;
  });
  s += `</svg>`;
  $("#chart").innerHTML = s;
}

function renderTablaResumen(r) {
  const body = r.meses.map((m, i) => m.activo
    ? `<tr class="click" data-ver="${i}"><th scope="row">${MESES[i]}</th><td class="n">${nf.format(m.totalDevengado)}</td><td class="n">${nf.format(m.totalSS)}</td><td class="n">${nf.format(m.irpf)}</td><td class="n"><strong>${nf.format(m.liquido)}</strong></td><td class="vercol"><button type="button" class="rowbtn" data-ver="${i}" aria-label="Ver nómina de ${MESES[i]}">Ver</button></td></tr>`
    : `<tr class="inactive"><th scope="row">${MESES[i]}</th><td class="n" colspan="4">Sin alta</td><td class="vercol"></td></tr>`).join("");
  $("#t-resumen tbody").innerHTML = body;
  const a = r.anual;
  $("#t-resumen tfoot").innerHTML = `<tr><th scope="row">Total 2027</th><td class="n">${nf.format(a.devengado)}</td><td class="n">${nf.format(a.ss)}</td><td class="n">${nf.format(a.irpf)}</td><td class="n">${nf.format(a.liquido)}</td><td class="vercol"></td></tr>`;
  $("#vac-note").innerHTML = r.vacaciones2027 > 0
    ? `Retribución de vacaciones devengada en 2027 (art. 52), que se cobrará en la nómina de enero de 2028: <strong>${eur(r.vacaciones2027)}</strong> brutos, aprox.`
    : "La retribución de vacaciones (art. 52) se calcula sobre festivos, domingos, nocturnidad, idiomas e incentivos; hoy sale 0 €.";
}

function renderChips(r) {
  $("#chips").innerHTML = MESES.map((m, i) => `<button type="button" data-chip="${i}" aria-pressed="${i === mesSel}" ${r.meses[i].activo ? "" : "disabled"}>${MESES_CORTOS[i]}</button>`).join("");
}

function filaDev(label, importe, detalle) {
  return `<tr><td class="c">${label}${detalle ? `<div class="meta">${detalle}</div>` : ""}</td><td class="n">${nf.format(importe)}</td><td class="n"></td></tr>`;
}
function filaDed(label, importe, detalle) {
  return `<tr><td class="c">${label}${detalle ? `<div class="meta">${detalle}</div>` : ""}</td><td class="n"></td><td class="n">${nf.format(importe)}</td></tr>`;
}

function renderNomina(r) {
  if (!r.meses[mesSel].activo) mesSel = r.meses.findIndex((m) => m.activo);
  const i = mesSel;
  const m = r.meses[i];
  const l = m.lineas;
  const t = r.t27;
  const ped = state.pagasProrrateadas;
  const heDet = [];
  const v = state.meses[i];
  if (v.heDiurna) heDet.push(`${v.heDiurna} h diurnas`);
  if (v.heNoct) heDet.push(`${v.heNoct} h nocturnas`);
  if (v.heFestDiurna) heDet.push(`${v.heFestDiurna} h festivas diurnas`);
  if (v.heFestNoct) heDet.push(`${v.heFestNoct} h festivas nocturnas`);

  let dev = filaDev(ped ? "Salario base con prorrata de pagas extra" : "Salario base", l.salarioBase,
    ped ? `Tabla anual ${eur(t.salarioAnual)} ÷ 12` : `Tabla anual ${eur(t.salarioAnual)} ÷ 14`);
  if (l.pagaExtra > 0) dev += filaDev(i === 5 ? "Paga extraordinaria de junio" : "Paga extraordinaria de Navidad", l.pagaExtra, "Art. 47 del convenio");
  if (l.idioma > 0) dev += filaDev("Plus de idiomas", l.idioma);
  if (l.otrosFijos > 0) dev += filaDev("Otros conceptos fijos", l.otrosFijos);
  if (l.nocturnidad > 0) dev += filaDev("Plus de nocturnidad", l.nocturnidad, `${v.nocturnas} h × ${nf.format(t.nocturnidadHora)} €`);
  if (l.domingos > 0) dev += filaDev("Recargo de domingos", l.domingos, `${v.domingos} × ${nf.format(t.domingo)} €`);
  if (l.festivos > 0) dev += filaDev("Recargo de festivos", l.festivos, `${v.festivos} × ${nf.format(t.festivo)} €`);
  if (l.festivosEsp > 0) dev += filaDev("Recargo de festivos especiales", l.festivosEsp, `${v.festivosEsp} × ${nf.format(t.festivoEspecial)} €`);
  if (l.horasExtra > 0) dev += filaDev("Horas extraordinarias", l.horasExtra, heDet.join(" · "));
  if (l.incentivos > 0) dev += filaDev("Incentivos y variables", l.incentivos);
  if (l.vacaciones > 0) dev += filaDev("Retribución de vacaciones 2026", l.vacaciones, "Art. 52 del convenio");
  if (l.transporte > 0) dev += filaDev("Plus de transporte", l.transporte, `${v.diasTransporte} × ${nf.format(t.transporteDia)} € · extrasalarial`);
  if (l.teletrabajo > 0) dev += filaDev("Compensación por teletrabajo", l.teletrabajo, `${v.diasTeletrabajo} × ${nf.format(t.teletrabajoDia)} € · no cotiza ni tributa`);

  const s = m.ss;
  let ded = filaDed("Contingencias comunes", s.cc, `${pct(SS.contingenciasComunes)} s/ ${eur(m.baseCC)}`);
  ded += filaDed("MEI (mecanismo de equidad intergeneracional)", s.mei, `${pct(SS.mei2027)} s/ ${eur(m.baseCC)}`);
  ded += filaDed("Desempleo", s.desempleo, `${pct(r.desempleoPct)} s/ ${eur(m.baseAT)}`);
  ded += filaDed("Formación profesional", s.fp, `${pct(SS.formacionProfesional)} s/ ${eur(m.baseAT)}`);
  if (s.heCC > 0) ded += filaDed("Cotización horas extra", s.heCC, `${pct(SS.horasExtra)} s/ ${eur(l.horasExtra)}`);
  ded += filaDed("Retención IRPF", m.irpf, `${pct(r.tipoIRPF)} s/ ${eur(m.tributable)}`);

  const nv = TABLAS_2026.niveles[state.nivel];
  $("#payslip").innerHTML = `
    <header>
      <h2>Nómina de ${MESES[i].toLowerCase()} de 2027</h2>
      <p class="meta">Nivel ${state.nivel} · ${esc(nv.nombre.split(" (")[0])} · ${state.horasSemana} h/semana · contrato ${state.contrato}</p>
    </header>
    <div class="tablewrap" style="border:0;border-radius:0">
    <table>
      <thead><tr><th scope="col">Concepto</th><th scope="col" class="n">Devengos</th><th scope="col" class="n">Deducc.</th></tr></thead>
      <tbody>${dev}${ded}</tbody>
      <tfoot>
        <tr class="tot"><th scope="row">Totales</th><td class="n">${nf.format(m.totalDevengado)}</td><td class="n">${nf.format(m.totalDeducciones)}</td></tr>
        <tr class="net"><th scope="row">Líquido a percibir</th><td class="n" colspan="2">${nf.format(m.liquido)} €</td></tr>
      </tfoot>
    </table></div>
    <div class="bases">
      <div>Base de cotización contingencias comunes<b>${eur(m.baseCC)}</b>incluye prorrata de pagas extra; mín. ${eur(r.baseMin)} / máx. ${eur(r.baseMax)}</div>
      <div>Base de cotización AT/EP y horas extra<b>${eur(m.baseAT)}</b></div>
      <div>Base de retención IRPF<b>${eur(m.tributable)}</b>tipo ${pct(r.tipoIRPF)}${r.tipoManual ? " (manual)" : ""}</div>
    </div>`;
}

function renderSupuestos(r) {
  const t = r.t27;
  const rows = [
    ["Salario anual de tabla (jornada completa)", eur(t.salarioAnualFT)],
    ["Salario anual aplicado a tu jornada", eur(t.salarioAnual)],
    ["Garantía SMI", t.garantiaSMIAplicada ? "Aplicada" : "No necesaria"],
    ["Recargo festivo / especial", `${nf.format(t.festivo)} / ${nf.format(t.festivoEspecial)} €`],
    ["Recargo domingo", `${nf.format(t.domingo)} €`],
    ["Plus de idiomas (mes)", `${nf.format(t.idiomaMensual)} €`],
    ["Nocturnidad (hora)", `${nf.format(t.nocturnidadHora)} €`],
    ["Plus de transporte (día)", `${nf.format(t.transporteDia)} €`],
    ["Hora ordinaria (para horas extra)", `${nf.format(t.horaOrdinaria)} €`],
    ["Base mínima / máxima de cotización", `${nf.format(r.baseMin)} / ${nf.format(r.baseMax)} €`],
    ["Cotización trabajador (CC + MEI)", `${nf.format(SS.contingenciasComunes)} % + ${nf.format(SS.mei2027)} %`],
    ["Desempleo + formación profesional", `${nf.format(r.desempleoPct)} % + ${nf.format(SS.formacionProfesional)} %`],
    ["Tipo IRPF calculado", pct(r.tipoIRPFCalculado)],
  ];
  $("#params").innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");

  const f = 1 + state.supuestos.incrementoConvenio / 100;
  const smiAnual = state.supuestos.smi14 * 14;
  $("#t-tablas").innerHTML = `<thead><tr><th scope="col">Nivel</th><th scope="col" class="n">2026 (BOE)</th><th scope="col" class="n">2027 (previsión)</th><th scope="col" class="n">Mes (÷14)</th></tr></thead><tbody>${
    Object.entries(TABLAS_2026.niveles).map(([n, x]) => {
      let a27 = r2(x.salario * f);
      const sube = state.supuestos.garantiaSMI && a27 < smiAnual;
      if (sube) a27 = r2(smiAnual);
      return `<tr class="${Number(n) === state.nivel ? "sel" : ""}"><th scope="row" style="white-space:normal">${n} · ${esc(x.nombre.split(" (")[0])}</th><td class="n">${nf.format(x.salario)}</td><td class="n">${nf.format(a27)}${sube ? " *" : ""}</td><td class="n">${nf.format(a27 / 14)}</td></tr>`;
    }).join("")}</tbody>`;
  for (const b of $$("#presets button")) b.classList.toggle("on", Number(b.dataset.inc) === Number(state.supuestos.incrementoConvenio));
}

function recalcular() {
  resultado = calcularNominas(state);
  renderResumenKPI(resultado);
  renderChart(resultado);
  renderTablaResumen(resultado);
  renderChips(resultado);
  renderNomina(resultado);
  renderSupuestos(resultado);
  marcarMesesInactivos();
}

function bindResultados() {
  $("#t-resumen").addEventListener("click", (e) => {
    const b = e.target.closest("[data-ver]");
    if (!b) return;
    mesSel = Number(b.dataset.ver);
    renderChips(resultado);
    renderNomina(resultado);
    activarTab("nomina");
  });
  $("#chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-chip]");
    if (!b) return;
    mesSel = Number(b.dataset.chip);
    renderChips(resultado);
    renderNomina(resultado);
  });
}

// ---------- Exportación CSV ----------
function descargarCSV() {
  const r = resultado;
  const c = (n) => String(r2(n)).replace(".", ",");
  const filas = [["Mes", "Salario base", "Paga extra", "Pluses y recargos", "Horas extra", "Incentivos y otros", "Transporte", "Teletrabajo", "Devengado", "Contingencias comunes", "MEI", "Desempleo", "Formación", "Cotiz. horas extra", "IRPF", "Líquido"]];
  r.meses.forEach((m, i) => {
    if (!m.activo) return;
    const l = m.lineas;
    filas.push([
      MESES[i], c(l.salarioBase), c(l.pagaExtra),
      c(l.idioma + l.nocturnidad + l.domingos + l.festivos + l.festivosEsp), c(l.horasExtra),
      c(l.incentivos + l.otrosFijos + l.vacaciones), c(l.transporte), c(l.teletrabajo), c(m.totalDevengado),
      c(m.ss.cc), c(m.ss.mei), c(m.ss.desempleo), c(m.ss.fp), c(m.ss.heCC), c(m.irpf), c(m.liquido),
    ]);
  });
  const a = r.anual;
  filas.push(["Total", "", "", "", "", "", c(a.transporte), c(a.teletrabajo), c(a.devengado), "", "", "", "", "", c(a.irpf), c(a.liquido)]);
  const csv = "\ufeff" + filas.map((f) => f.join(";")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a2 = document.createElement("a");
  a2.href = url; a2.download = "nominas-2027.csv";
  document.body.appendChild(a2); a2.click(); a2.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindMisc() {
  let t = 0;
  window.addEventListener("resize", () => {
    clearTimeout(t);
    t = setTimeout(() => { if (resultado && !$("#p-resumen").hidden) renderChart(resultado); }, 120);
  });
  const edit = $("#edit-data");
  if (edit) edit.addEventListener("click", () => $("#form").scrollIntoView({ behavior: "smooth", block: "start" }));
}

// ---------- Arranque ----------
initSelects();
syncForm();
buildGrid();
bindForm();
bindTabs();
bindGrid();
bindResultados();
bindMisc();
recalcular();
