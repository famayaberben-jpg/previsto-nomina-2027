import test from "node:test";
import assert from "node:assert/strict";
import { calcularNominas, escalaIRPF, reduccionTrabajo, tipoRetencionIRPF, r2 } from "../src/calc.js";
import { perfilPorDefecto } from "../src/data.js";

const base = () => {
  const p = perfilPorDefecto();
  p.supuestos.incrementoConvenio = 0; // tablas 2026 tal cual
  p.supuestos.garantiaSMI = false;
  p.supuestos.smi14 = 1221;
  return p;
};

test("escala de retención: ejemplo del algoritmo AEAT (base 24.000 → 5.365,50)", () => {
  assert.equal(r2(escalaIRPF(24000)), 5365.5);
  assert.equal(r2(escalaIRPF(5550)), 1054.5);
});

test("reducción por rendimientos del trabajo", () => {
  assert.equal(reduccionTrabajo(10000), 7302);
  assert.equal(reduccionTrabajo(16026), r2(7302 - 1.75 * (16026 - 14852)));
  assert.equal(reduccionTrabajo(25000), 0);
});

test("sin retención por debajo del límite excluyente (15.876 €, soltero sin hijos)", () => {
  const r = tipoRetencionIRPF({ retrib: 15000, cot: 970 });
  assert.equal(r.tipo, 0);
});

test("teleoperador nivel 10, tablas 2026, pagas en junio/diciembre (modo alternativo)", () => {
  const p = base();
  p.pagasProrrateadas = false;
  p.otrasRentas = 6501; // evita aplicar la deducción 2027 en esta prueba del algoritmo general
  const r = calcularNominas(p);
  assert.equal(r.t27.salarioAnual, 17139.58);
  assert.equal(r.meses[0].lineas.salarioBase, r2(17139.58 / 14)); // 1.224,26
  assert.equal(r.meses[5].lineas.pagaExtra, r2(17139.58 / 14));
  // La paga de diciembre absorbe los céntimos de redondeo
  assert.ok(Math.abs(r.meses[11].lineas.pagaExtra - r2(17139.58 / 14)) < 0.1);
  // Devengado anual = salario anual (sin variables), exacto
  assert.equal(r.anual.devengado, 17139.58);
  // IRPF: ≈ 3,1 % con el límite del 43 %
  assert.ok(r.tipoIRPF > 2.5 && r.tipoIRPF < 4);
  // líquido = devengado − SS − IRPF
  for (const m of r.meses) assert.equal(m.liquido, r2(m.totalDevengado - m.totalSS - m.irpf));
});

test("12 pagas prorrateadas por defecto: salario anual dividido entre 12", () => {
  const p = base();
  assert.equal(p.pagasProrrateadas, true);
  const r = calcularNominas(p);
  assert.equal(r.meses[0].lineas.salarioBase, r2(17139.58 / 12));
  assert.equal(r.meses[5].lineas.pagaExtra, 0);
  assert.equal(r.meses[0].liquido, r.meses[7].liquido);
  assert.equal(r.anual.devengado, 17139.58);
});

test("MEI 2027 del trabajador: 0,17 % sobre la base de contingencias comunes", () => {
  const r = calcularNominas(base());
  const m = r.meses[1];
  assert.equal(m.ss.mei, r2((m.baseCC * 0.17) / 100));
  assert.equal(m.ss.cc, r2((m.baseCC * 4.7) / 100));
});

test("garantía SMI sube el nivel 10 cuando la tabla queda por debajo", () => {
  const p = base();
  p.supuestos.smi14 = 1300; // 18.200 €/año > 17.139,58
  p.supuestos.garantiaSMI = true;
  const r = calcularNominas(p);
  assert.equal(r.t27.garantiaSMIAplicada, true);
  assert.equal(r.t27.salarioAnual, 18200);
});

test("jornada parcial de 30 h proporcional (17.139,58 × 30/39 = 13.184,29)", () => {
  const p = base();
  p.horasSemana = 30;
  const r = calcularNominas(p);
  assert.equal(r.t27.salarioAnual, 13184.29);
});

test("recargos y pluses variables se devengan y cotizan", () => {
  const p = base();
  p.meses[2].domingos = 2;
  p.meses[2].nocturnas = 10;
  p.meses[2].diasTransporte = 4;
  p.meses[2].diasTeletrabajo = 5;
  p.meses[2].heDiurna = 3;
  const r = calcularNominas(p);
  const l = r.meses[2].lineas;
  assert.equal(l.domingos, r2(15.33 * 2));
  assert.equal(l.nocturnidad, 19.6);
  assert.equal(l.transporte, r2(6.56 * 4));
  assert.equal(l.teletrabajo, 6.7);
  assert.equal(l.horasExtra, r2(3 * r2(r.t27.horaOrdinaria * 1.25)));
  assert.ok(r.meses[2].ss.heCC > 0);
});

test("alta a mitad de año: pagas extra proporcionales y meses inactivos a cero", () => {
  const p = base();
  p.mesInicio = 4; // abril
  p.pagasProrrateadas = false; // este caso prueba expresamente el sistema alternativo de extras separadas
  const r = calcularNominas(p);
  assert.equal(r.meses[0].activo, false);
  assert.equal(r.meses[0].liquido, 0);
  // Primer semestre: abril–junio = 3 de 6 meses
  assert.equal(r.meses[5].lineas.pagaExtra, r2((17139.58 / 14) * 3 / 6));
  assert.equal(r.meses[11].lineas.pagaExtra, r2(17139.58 / 14));
});


test("transporte y compensación de teletrabajo se incluyen en las bases y en la retención", () => {
  const p = base();
  p.meses[0].diasTransporte = 5;
  p.meses[0].diasTeletrabajo = 10;
  const r = calcularNominas(p);
  const m = r.meses[0];
  const l = m.lineas;
  assert.ok(m.baseCC >= l.salarioBase + l.transporte + l.teletrabajo);
  assert.equal(m.tributable, r2(l.salarioBase + l.transporte + l.teletrabajo));
  assert.equal(m.baseIRPF, m.tributable);
});


test("la compensación de teletrabajo se suma una sola vez al devengado", () => {
  const p = base();
  p.meses[0].diasTeletrabajo = 10;
  const r = calcularNominas(p);
  const m = r.meses[0];
  assert.equal(m.totalDevengado, m.tributable);
  assert.equal(m.totalDevengado, r2(m.lineas.salarioBase + m.lineas.teletrabajo));
  assert.equal(r.anual.devengado, r.anual.tributable);
});

test("base mínima de cotización proporcional en jornada parcial", () => {
  const p = base();
  p.horasSemana = 30;
  p.supuestos.smi14 = 1286; // la base mínima 2027 supera el salario mensual de este nivel parcial
  const r = calcularNominas(p);
  assert.equal(r.meses[0].baseCC, r2(r.baseMin * (30 / 39)));
});

test("la base AT/EP respeta el tope máximo aunque haya horas extra", () => {
  const p = base();
  p.nivel = 1;
  p.grupoCot = 1;
  p.otrosFijos = 10000;
  p.meses[0].heDiurna = 20;
  const r = calcularNominas(p);
  assert.equal(r.meses[0].baseCC, r.baseMax);
  assert.equal(r.meses[0].baseAT, r.baseMax);
});


test("deducción IRPF 2027: SMI anual queda sin retención si cumple requisitos", () => {
  const p = base();
  p.supuestos.smi14 = 1286;
  p.supuestos.garantiaSMI = true;
  const r = calcularNominas(p);
  assert.equal(r.t27.salarioAnual, 18004);
  assert.equal(r.tipoIRPFCalculado, 0);
  assert.equal(r.irpfDetalle.deduccionTrabajo2027, 1033.58);
});

test("otras rentas superiores a 6.500 € impiden aplicar deducción IRPF 2027", () => {
  const p = base();
  p.supuestos.smi14 = 1286;
  p.supuestos.garantiaSMI = true;
  p.otrasRentas = 6501;
  const r = calcularNominas(p);
  assert.equal(r.irpfDetalle.deduccionTrabajo2027, 0);
  assert.ok(r.tipoIRPFCalculado > 0);
});

test("tipo IRPF manual sustituye al calculado", () => {
  const p = base();
  p.tipoIrpfManual = "10";
  const r = calcularNominas(p);
  assert.equal(r.tipoIRPF, 10);
  assert.equal(r.meses[0].irpf, r2((r.meses[0].tributable * 10) / 100));
});
