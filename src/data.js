// Datos normativos y de convenio usados por el simulador.
// Las tablas salariales de convenio de 2026 proceden del BOE. Para 2027, SMI y bases máximas
// se actualizan con normas oficiales; la subida del convenio y otros escenarios siguen siendo hipótesis editables.

export const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
export const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

// Convenio colectivo estatal de Contact Center (código 99012145012002).
// Tablas salariales 2026 (+3,4 %), BOE núm. 58, 6-3-2026 (BOE-A-2026-5300).
// "salario" = anual a jornada completa (39 h/semana, 1.764 h/año); incluye 12 mensualidades + 2 pagas extra.
// Recargos referidos a jornada de 8 horas.
export const TABLAS_2026 = {
  fuente: "BOE-A-2026-5300",
  jornadaSemanalHoras: 39,
  jornadaAnualHoras: 1764,
  niveles: {
    1: { nombre: "Directivos/as", salario: 41801.45, festivo: 109.1, festivoEspecial: 231.16, domingo: 37.62 },
    2: { nombre: "Jefes/as de departamento o área", salario: 37882.25, festivo: 98.87, festivoEspecial: 209.49, domingo: 34.09 },
    3: { nombre: "Jefes/as de proyecto, analistas funcionales", salario: 32662.92, festivo: 85.25, festivoEspecial: 180.63, domingo: 29.4 },
    4: { nombre: "Titulados/as superiores, analistas, técnicos/as de sistemas A", salario: 27443.59, festivo: 71.64, festivoEspecial: 151.77, domingo: 24.7 },
    5: { nombre: "Titulados/as medios, analista-programador/a, jefe/a de administración", salario: 24179.17, festivo: 63.11, festivoEspecial: 133.71, domingo: 21.76 },
    6: { nombre: "Supervisor/a A, técnico/a administrativo/a, programador/a junior", salario: 20624.78, festivo: 53.79, festivoEspecial: 114.06, domingo: 18.52 },
    7: { nombre: "Supervisor/a B", salario: 19689.43, festivo: 51.37, festivoEspecial: 108.88, domingo: 17.7 },
    8: { nombre: "Oficial administrativo/a, coordinador/a, formador/a, agente de calidad", salario: 18707.27, festivo: 48.77, festivoEspecial: 103.44, domingo: 16.81 },
    9: { nombre: "Gestor/a telefónico/a", salario: 18052.54, festivo: 47.06, festivoEspecial: 99.81, domingo: 16.22 },
    10: { nombre: "Teleoperador/a (incluye especialista, auxiliar administrativo/a y oficios propios)", salario: 17139.58, festivo: 44.51, festivoEspecial: 94.39, domingo: 15.33 },
  },
  idiomaMensual: 130.95,
  nocturnidadHora: 1.96,
  transporteDia: 6.56,
  teletrabajoDiaMas30h: 1.34,
  teletrabajoDiaMenos30h: 1.05,
};

// Horas extraordinarias (art. 51): incremento sobre la hora tipo ordinaria
// (salario de tabla anual / jornada efectiva anual).
export const HORAS_EXTRA = {
  diurna: 0.25,
  nocturna: 0.6,
  festivaDiurna: 0.6,
  festivaNocturna: 0.8,
};

// Cotización del trabajador (Régimen General). Fuentes: Orden PJC/297/2026 (tipos 2026) y
// disposición transitoria del MEI: 1,00 % en 2027 (0,83 empresa / 0,17 trabajador).
export const SS = {
  contingenciasComunes: 4.7,
  mei2027: 0.17,
  desempleoIndefinido: 1.55,
  desempleoTemporal: 1.6,
  formacionProfesional: 0.1,
  horasExtra: 4.7,
  // Bases 2026 (Orden PJC/297/2026). Las mínimas 2027 se actualizan por RDL 46/2026; el tope máximo es una estimación editable pendiente de la orden anual definitiva.
  baseMaxima2026: 5101.2,
  basesMinimas2026: { 1: 1989.3, 2: 1649.7, 3: 1435.2, 4: 1424.4, 5: 1424.4, 6: 1424.4, 7: 1424.4 },
  smi2026Mensual14: 1221,
  ipremMensual: 600,
};

// Retenciones IRPF — algoritmo de la AEAT para rendimientos del trabajo (ejercicio 2026,
// versión del 10-9-2026). Se mantiene para 2027 salvo que se apruebe un cambio normativo.
export const IRPF = {
  escala: [
    { hasta: 12450, tipo: 19 },
    { hasta: 20200, tipo: 24 },
    { hasta: 35200, tipo: 30 },
    { hasta: 60000, tipo: 37 },
    { hasta: 300000, tipo: 45 },
    { hasta: Infinity, tipo: 47 },
  ],
  minimoContribuyente: 5550,
  gastosGenerales: 2000,
  reduccionTrabajo: { max: 7302, tramo1: 14852, tramo2: 17673.52, tramo3: 19747.5, pend1: 1.75, base2: 2364.34, pend2: 1.14 },
  // Límites excluyentes de la obligación de retener (art. 81 RIRPF) por situación familiar y nº de hijos (0, 1, 2+)
  limites: {
    1: [null, 17644, 18694],
    2: [17197, 18130, 19262],
    3: [15876, 16342, 16867],
  },
  minimoHijos: [2400, 2700, 4000, 4500],
  minimoMenor3: 2800,
  minimoDiscapacidad: { 33: 3000, 65: 9000 },
  asistenciaDiscapacidad65: 3000,
  limiteSobreExceso: 0.43,
  tipoMinimoTemporalMenor1Anio: 2,
};

// Festivos laborales 2027 en Andalucía (Decreto 84/2026 y BOE-A-2026-21254).
// "especial" = festivos especiales del art. 49 del convenio (1-1, 6-1 y 25-12).
export const FESTIVOS_2027_ANDALUCIA = [
  { fecha: "2027-01-01", nombre: "Año Nuevo", especial: true },
  { fecha: "2027-01-06", nombre: "Epifanía del Señor", especial: true },
  { fecha: "2027-03-01", nombre: "Día de Andalucía (traslado del 28-F)" },
  { fecha: "2027-03-25", nombre: "Jueves Santo" },
  { fecha: "2027-03-26", nombre: "Viernes Santo" },
  { fecha: "2027-05-01", nombre: "Fiesta del Trabajo" },
  { fecha: "2027-08-16", nombre: "Traslado de la Asunción" },
  { fecha: "2027-10-12", nombre: "Fiesta Nacional de España" },
  { fecha: "2027-11-01", nombre: "Todos los Santos" },
  { fecha: "2027-12-06", nombre: "Día de la Constitución" },
  { fecha: "2027-12-08", nombre: "Inmaculada Concepción" },
  { fecha: "2027-12-25", nombre: "Natividad del Señor", especial: true },
];

// Grupo de cotización orientativo según nivel del convenio.
export const GRUPO_COTIZACION_POR_NIVEL = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 2, 6: 3, 7: 3, 8: 5, 9: 7, 10: 7 };

export const VARIABLES = [
  { key: "domingos", etiqueta: "Domingos trabajados", unidad: "días", paso: 1 },
  { key: "festivos", etiqueta: "Festivos normales trabajados", unidad: "días", paso: 1 },
  { key: "festivosEsp", etiqueta: "Festivos especiales trabajados", unidad: "días", paso: 1 },
  { key: "nocturnas", etiqueta: "Horas nocturnas (22:00–06:00)", unidad: "h", paso: 0.5 },
  { key: "diasTransporte", etiqueta: "Días con plus de transporte (entrada/salida 00:00–06:00)", unidad: "días", paso: 1 },
  { key: "diasTeletrabajo", etiqueta: "Días de teletrabajo", unidad: "días", paso: 1 },
  { key: "heDiurna", etiqueta: "Horas extra diurnas", unidad: "h", paso: 0.5 },
  { key: "heNoct", etiqueta: "Horas extra nocturnas", unidad: "h", paso: 0.5 },
  { key: "heFestDiurna", etiqueta: "Horas extra festivas diurnas", unidad: "h", paso: 0.5 },
  { key: "heFestNoct", etiqueta: "Horas extra festivas nocturnas", unidad: "h", paso: 0.5 },
  { key: "incentivos", etiqueta: "Incentivos / variables (€ brutos)", unidad: "€", paso: 1 },
];

export function mesVacio() {
  const m = {};
  for (const v of VARIABLES) m[v.key] = 0;
  return m;
}

export function perfilPorDefecto() {
  return {
    nivel: 10,
    horasSemana: 39,
    horasJornadaRecargos: 0, // 0 = automático
    grupoCot: 7,
    contrato: "indefinido",
    pagasProrrateadas: true,
    mesInicio: 1,
    mesFin: 12,
    idioma: false,
    otrosFijos: 0,
    vacaciones2026: 0,
    situacionFamiliar: 3,
    hijos: 0,
    hijosMenores3: 0,
    discapacidad: 0,
    otrasRentas: 0, // rentas no exentas distintas del trabajo para el umbral fiscal de 2027
    tipoIrpfManual: "",
    supuestos: {
      incrementoConvenio: 3.5,
      smi14: 1286,
      garantiaSMI: true,
      baseMaxima: 5340.96,
    },
    meses: Array.from({ length: 12 }, mesVacio),
  };
}
