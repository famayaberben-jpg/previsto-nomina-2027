// Motor de cálculo de la nómina 2027 (sin dependencias del DOM).
import {
  TABLAS_2026, HORAS_EXTRA, SS, IRPF, VARIABLES, mesVacio,
} from "./data.js";

export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const trunc2 = (n) => Math.trunc(n * 100 + 1e-9) / 100;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/** Aplica la escala de retención (art. 85 RIRPF) a una base anual. */
export function escalaIRPF(base) {
  let resto = Math.max(0, base);
  let previo = 0;
  let cuota = 0;
  for (const t of IRPF.escala) {
    const tramo = Math.min(resto, t.hasta - previo);
    if (tramo <= 0) break;
    cuota += tramo * (t.tipo / 100);
    resto -= tramo;
    previo = t.hasta;
    if (resto <= 0) break;
  }
  return cuota;
}

/** Reducción por obtención de rendimientos del trabajo, tal como la aplica el algoritmo de retenciones. */
export function reduccionTrabajo(rnt) {
  const R = IRPF.reduccionTrabajo;
  let red;
  if (rnt <= R.tramo1) red = R.max;
  else if (rnt <= R.tramo2) red = R.max - R.pend1 * (rnt - R.tramo1);
  else if (rnt < R.tramo3) red = R.base2 - R.pend2 * (rnt - R.tramo2);
  else red = 0;
  return r2(Math.max(0, red));
}

/**
 * Tipo de retención IRPF (algoritmo AEAT rendimientos del trabajo).
 * retrib: retribuciones íntegras anuales; cot: cotizaciones anuales del trabajador.
 */
export function tipoRetencionIRPF({ retrib, cot, situacion = 3, hijos = 0, hijosMenores3 = 0, discapacidad = 0, temporalMenorAnio = false, otrasRentas = 0 }) {
  if (retrib <= 0) return { tipo: 0, detalle: {} };
  const nHijos = Math.max(0, Math.floor(hijos));
  const sit = situacion === 1 && nHijos === 0 ? 3 : situacion;
  const idx = nHijos >= 2 ? 2 : nHijos;
  const limite = IRPF.limites[sit][idx] ?? IRPF.limites[sit][0];

  const rnt = Math.max(0, retrib - cot);
  const otrosGastos = Math.min(IRPF.gastosGenerales, rnt);
  const red20 = reduccionTrabajo(rnt);
  const rntRedu = Math.max(0, rnt - otrosGastos - red20);
  const reduccionHijos = nHijos > 2 ? 600 : 0;
  const base = rntRedu > reduccionHijos ? rntRedu - reduccionHijos : 0;

  // Mínimo personal y familiar
  let minHijos = 0;
  for (let i = 0; i < nHijos; i++) minHijos += IRPF.minimoHijos[Math.min(i, 3)];
  const minMenor3 = Math.min(hijosMenores3, nHijos) * IRPF.minimoMenor3;
  let minDisc = 0;
  if (discapacidad >= 65) minDisc = IRPF.minimoDiscapacidad[65] + IRPF.asistenciaDiscapacidad65;
  else if (discapacidad >= 33) minDisc = IRPF.minimoDiscapacidad[33];
  const minPerFam = IRPF.minimoContribuyente + minHijos + minMenor3 + minDisc;

  const detalle = { rnt, otrosGastos, red20, rntRedu, base, minPerFam, limite };

  if (limite != null && retrib <= limite) return { tipo: 0, detalle: { ...detalle, exento: true } };

  const cuota1 = escalaIRPF(base);
  const cuota2 = escalaIRPF(minPerFam);
  let cuota = cuota1 > cuota2 ? cuota1 - cuota2 : 0;
  // Deducción 2027 (DA 61.ª LIRPF y art. 85.3 RIRPF, RDL 38/2026).
  // Se presupone elegibilidad si las otras rentas no exentas no superan 6.500 €.
  let deduccionTrabajo2027 = 0;
  if (retrib < 23171.89 && num(otrasRentas) <= 6500) {
    deduccionTrabajo2027 = retrib <= 18004 ? 1033.58 : Math.max(0, 1033.58 - 0.2 * (retrib - 18004));
    cuota = Math.max(0, cuota - deduccionTrabajo2027);
  }
  if (retrib <= 35200 && limite != null) {
    cuota = Math.min(cuota, Math.max(0, (retrib - limite) * IRPF.limiteSobreExceso));
  }
  let tipo = trunc2((cuota / retrib) * 100);
  if (temporalMenorAnio && tipo < IRPF.tipoMinimoTemporalMenor1Anio) tipo = IRPF.tipoMinimoTemporalMenor1Anio;
  return { tipo, detalle: { ...detalle, cuota1, cuota2, deduccionTrabajo2027, cuota } };
}

/** Bases de cotización 2027 estimadas a partir de las hipótesis (mínimas ligadas al SMI). */
export function basesCotizacion2027(sup, grupo) {
  const factorSMI = num(sup.smi14) / SS.smi2026Mensual14;
  let min;
  if (grupo >= 4) min = r2((num(sup.smi14) * 14) / 12);
  else min = r2(SS.basesMinimas2026[grupo] * factorSMI);
  return { min, max: num(sup.baseMaxima) };
}

/**
 * Calcula las 12 nóminas de 2027.
 * @param {object} p perfil (ver perfilPorDefecto en data.js)
 */
export function calcularNominas(p) {
  const sup = p.supuestos;
  const f = 1 + num(sup.incrementoConvenio) / 100;
  const tabla = TABLAS_2026.niveles[p.nivel];
  const horas = clamp(num(p.horasSemana) || TABLAS_2026.jornadaSemanalHoras, 1, TABLAS_2026.jornadaSemanalHoras);
  const ratio = horas / TABLAS_2026.jornadaSemanalHoras;

  // --- Tablas 2027 (hipótesis) ---
  let salarioAnualFT = r2(tabla.salario * f);
  const smiAnual = r2(num(sup.smi14) * 14);
  let garantiaSMIAplicada = false;
  if (sup.garantiaSMI && salarioAnualFT < smiAnual) {
    salarioAnualFT = smiAnual;
    garantiaSMIAplicada = true;
  }
  const salarioAnual = r2(salarioAnualFT * ratio);
  const horasJornada = num(p.horasJornadaRecargos) > 0 ? num(p.horasJornadaRecargos) : horas >= 35 ? 8 : r2(horas / 5);
  const factorJornada = horasJornada / 8;

  const t27 = {
    salarioAnualFT,
    salarioAnual,
    festivo: r2(tabla.festivo * f * factorJornada),
    festivoEspecial: r2(tabla.festivoEspecial * f * factorJornada),
    domingo: r2(tabla.domingo * f * factorJornada),
    idiomaMensual: r2(TABLAS_2026.idiomaMensual * f * ratio),
    nocturnidadHora: r2(TABLAS_2026.nocturnidadHora * f),
    transporteDia: r2(TABLAS_2026.transporteDia * f),
    teletrabajoDia: r2((horas >= 30 ? TABLAS_2026.teletrabajoDiaMas30h : TABLAS_2026.teletrabajoDiaMenos30h) * f),
    horaOrdinaria: r2(salarioAnualFT / TABLAS_2026.jornadaAnualHoras),
    garantiaSMIAplicada,
    smiAnual,
  };
  const heValor = {
    heDiurna: r2(t27.horaOrdinaria * (1 + HORAS_EXTRA.diurna)),
    heNoct: r2(t27.horaOrdinaria * (1 + HORAS_EXTRA.nocturna)),
    heFestDiurna: r2(t27.horaOrdinaria * (1 + HORAS_EXTRA.festivaDiurna)),
    heFestNoct: r2(t27.horaOrdinaria * (1 + HORAS_EXTRA.festivaNocturna)),
  };

  const inicio = clamp(Math.floor(num(p.mesInicio)) || 1, 1, 12);
  const fin = clamp(Math.floor(num(p.mesFin)) || 12, inicio, 12);
  const activo = (m) => m + 1 >= inicio && m + 1 <= fin;
  const mesesActivos = fin - inicio + 1;
  const h1 = [0, 1, 2, 3, 4, 5].filter(activo).length;
  const h2 = [6, 7, 8, 9, 10, 11].filter(activo).length;

  // --- Salario base mensual y pagas extra ---
  const prorrata = !!p.pagasProrrateadas;
  const baseMes = prorrata ? r2(salarioAnual / 12) : r2(salarioAnual / 14);
  const extraJun = prorrata ? 0 : r2(((salarioAnual / 14) * h1) / 6);
  let extraDic = prorrata ? 0 : r2(((salarioAnual / 14) * h2) / 6);
  // Ajuste de céntimos para que, en año completo, la suma de las nóminas coincida con el salario anual.
  let ajusteBaseDic = 0;
  if (mesesActivos === 12) {
    if (prorrata) ajusteBaseDic = r2(salarioAnual - baseMes * 12);
    else extraDic = r2(salarioAnual - baseMes * 12 - extraJun);
  }
  const prorrataExtraSS = prorrata ? 0 : r2((extraJun + extraDic) / mesesActivos);

  const { min: baseMin, max: baseMax } = basesCotizacion2027(sup, num(p.grupoCot));
  const desempleoPct = p.contrato === "temporal" ? SS.desempleoTemporal : SS.desempleoIndefinido;

  const meses = [];
  for (let m = 0; m < 12; m++) {
    const v = { ...mesVacio(), ...(p.meses[m] || {}) };
    const l = {}; // líneas de devengo
    if (!activo(m)) {
      meses.push({ mes: m + 1, activo: false, lineas: {}, totalDevengado: 0, liquido: 0, ss: {}, totalSS: 0, irpf: 0, baseIRPF: 0, totalDeducciones: 0 });
      continue;
    }
    l.salarioBase = m === 11 ? r2(baseMes + ajusteBaseDic) : baseMes;
    l.pagaExtra = m === 5 ? extraJun : m === 11 ? extraDic : 0;
    l.idioma = p.idioma ? t27.idiomaMensual : 0;
    l.otrosFijos = r2(num(p.otrosFijos));
    l.domingos = r2(num(v.domingos) * t27.domingo);
    l.festivos = r2(num(v.festivos) * t27.festivo);
    l.festivosEsp = r2(num(v.festivosEsp) * t27.festivoEspecial);
    l.nocturnidad = r2(num(v.nocturnas) * t27.nocturnidadHora);
    l.incentivos = r2(num(v.incentivos));
    l.vacaciones = m === 0 ? r2(num(p.vacaciones2026)) : 0;
    l.horasExtra = r2(
      num(v.heDiurna) * heValor.heDiurna + num(v.heNoct) * heValor.heNoct +
      num(v.heFestDiurna) * heValor.heFestDiurna + num(v.heFestNoct) * heValor.heFestNoct,
    );
    l.transporte = r2(num(v.diasTransporte) * t27.transporteDia);
    l.teletrabajo = r2(num(v.diasTeletrabajo) * t27.teletrabajoDia);

    // Bases de cotización (las pagas extra siempre se prorratean en la base mensual).
    const salarialCC =
      l.salarioBase + prorrataExtraSS + l.idioma + l.otrosFijos + l.domingos + l.festivos +
      l.festivosEsp + l.nocturnidad + l.incentivos + l.vacaciones + l.transporte + l.teletrabajo;
    let baseCC = salarialCC;
    baseCC = Math.max(baseCC, r2(baseMin * ratio));
    baseCC = Math.min(baseCC, baseMax);
    baseCC = r2(baseCC);
    const baseAT = r2(Math.min(baseCC + l.horasExtra, baseMax));

    const ss = {
      cc: r2((baseCC * SS.contingenciasComunes) / 100),
      mei: r2((baseCC * SS.mei2027) / 100),
      desempleo: r2((baseAT * desempleoPct) / 100),
      fp: r2((baseAT * SS.formacionProfesional) / 100),
      heCC: r2((l.horasExtra * SS.horasExtra) / 100),
    };
    const totalSS = r2(ss.cc + ss.mei + ss.desempleo + ss.fp + ss.heCC);

    const tributable = r2(
      l.salarioBase + l.pagaExtra + l.idioma + l.otrosFijos + l.domingos + l.festivos + l.festivosEsp +
      l.nocturnidad + l.incentivos + l.vacaciones + l.horasExtra + l.transporte + l.teletrabajo,
    );
    // La compensación de teletrabajo ya está incluida en tributable; no sumarla dos veces.
    const totalDevengado = tributable;
    meses.push({
      mes: m + 1, activo: true, lineas: l, baseCC, baseAT, ss, totalSS, tributable, totalDevengado,
      bases: {},
    });
  }

  // --- IRPF: tipo constante calculado sobre la previsión anual ---
  const retrib = r2(meses.reduce((s, x) => s + (x.tributable || 0), 0));
  const cot = r2(meses.reduce((s, x) => s + (x.totalSS || 0), 0));
  const manual = String(p.tipoIrpfManual).trim() !== "" && Number.isFinite(Number(p.tipoIrpfManual));
  const calcIrpf = tipoRetencionIRPF({
    retrib, cot,
    situacion: Number(p.situacionFamiliar),
    hijos: num(p.hijos),
    hijosMenores3: num(p.hijosMenores3),
    discapacidad: num(p.discapacidad),
    otrasRentas: num(p.otrasRentas),
    temporalMenorAnio: p.contrato === "temporal" && mesesActivos < 12,
  });
  const tipoIRPF = manual ? clamp(Number(p.tipoIrpfManual), 0, 47) : calcIrpf.tipo;

  for (const x of meses) {
    if (!x.activo) continue;
    x.baseIRPF = x.tributable;
    x.irpf = r2((x.tributable * tipoIRPF) / 100);
    x.totalDeducciones = r2(x.totalSS + x.irpf);
    x.liquido = r2(x.totalDevengado - x.totalDeducciones);
  }

  const sum = (fn) => r2(meses.reduce((s, x) => s + (x.activo ? fn(x) : 0), 0));
  const anual = {
    devengado: sum((x) => x.totalDevengado),
    tributable: retrib,
    ss: cot,
    irpf: sum((x) => x.irpf),
    liquido: sum((x) => x.liquido),
    teletrabajo: sum((x) => x.lineas.teletrabajo),
    transporte: sum((x) => x.lineas.transporte),
  };
  anual.liquidoMedio = r2(anual.liquido / mesesActivos);
  anual.tipoEfectivoTotal = anual.devengado > 0 ? r2(((anual.ss + anual.irpf) / anual.devengado) * 100) : 0;

  // Retribución de vacaciones devengada en 2027 (art. 52): se abonará en la nómina de enero de 2028.
  const variablesVacaciones = sum((x) => x.lineas.festivos + x.lineas.festivosEsp + x.lineas.domingos + x.lineas.nocturnidad + x.lineas.idioma + x.lineas.incentivos);
  const vacaciones2027 = r2((variablesVacaciones / 330) * 32);

  return {
    meses, anual, t27, heValor, tipoIRPF, tipoIRPFCalculado: calcIrpf.tipo, irpfDetalle: calcIrpf.detalle,
    tipoManual: manual, baseMin, baseMax, desempleoPct, mesesActivos, vacaciones2027, prorrata,
    horasJornada, ratio,
  };
}

export { VARIABLES };
