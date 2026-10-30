# previsto-nomina-2027

Simulador de las nóminas mensuales previstas para 2027 bajo el Convenio colectivo estatal de Contact Center (antes Telemarketing, código 99012145012002).

Es una herramienta orientativa: no sustituye a una nómina real ni a tu contrato.

## Qué hace

- Calcula las 12 nóminas de 2027: devengos, cotizaciones a la Seguridad Social, retención de IRPF y líquido.
- Permite elegir nivel (1 a 10), jornada, pagas extra (junio y diciembre, o prorrateadas), tipo de contrato, alta y baja dentro del año, y situación personal para el IRPF.
- Permite indicar por mes domingos y festivos trabajados, horas nocturnas, horas extra, transporte, teletrabajo e incentivos. Muestra los domingos y festivos de cada mes (Andalucía) como referencia.
- Gráfico anual, detalle de cada nómina y exportación a CSV.
- Los datos viven solo en la página: al recargar vuelven a los valores por defecto. Usa la exportación a CSV para conservar el resultado.

## Cómo ejecutarla

No necesita dependencias. Al usar módulos ES hay que servirla por HTTP:

```bash
python3 -m http.server 8080
# o: npm start
```

Abre http://localhost:8080. Para las pruebas del motor de cálculo:

```bash
npm test
```

## Estructura

- `index.html`, `styles.css`: interfaz.
- `src/data.js`: tablas, tipos de cotización, escala de IRPF y festivos.
- `src/calc.js`: motor de cálculo (puro, sin DOM).
- `src/app.js`: interfaz y exportación.
- `tests/calc.test.mjs`: pruebas del motor.

## Hipótesis principales

- El convenio vigente llega hasta el 31-12-2026 y su art. 45 solo fija subidas hasta 2026. No existen tablas de 2027, así que se aplica una subida configurable sobre las tablas de 2026 (por defecto 3,5 %, el tope de la fórmula de 2026). Se puede cambiar en la pestaña Supuestos (0 %, 2,5 %, 3,5 %, 4,5 % o valor libre).
- Si la tabla queda por debajo del SMI, se sube hasta el SMI. Para 2027 se usa por defecto 1.264 €/mes en 14 pagas, una estimación; aún no hay cifra oficial.
- Seguridad Social: bases mínimas y máxima de 2026 (la base máxima se puede cambiar), trabajador 4,70 % contingencias comunes, desempleo 1,55 % (indefinido) o 1,60 % (temporal), formación 0,10 % y MEI de 2027 al 1 % (0,17 % a cargo del trabajador).
- IRPF: algoritmo de retenciones de la AEAT de 2026 (escala 19/24/30/37/45/47 %, mínimo personal, reducción por rendimientos del trabajo, límite del 43 %). Se puede fijar un tipo manual.
- Festivos de 2027: calendario nacional y de Andalucía; los dos festivos locales dependen del municipio.

## Limitaciones

No se modelan incapacidad temporal, cuota de solidaridad, retribución en especie, embargos, anticipos ni regularizaciones de IRPF. La retribución de vacaciones (art. 52) se introduce como importe manual.

## Fuentes

- Tablas salariales 2026 del convenio: https://www.boe.es/buscar/doc.php?id=BOE-A-2026-5300
- Texto del convenio 2020-2026: https://www.ccoo-servicios.es/archivos/Convenio-Contact-Center-2020-2026-Ok-20230314.pdf
- Bases y tipos de cotización: https://www.boe.es/buscar/doc.php?id=BOE-A-2026-7296
- Algoritmo de retenciones IRPF 2026 (AEAT): https://www3.agenciatributaria.gob.es/static_files/Sede/Programas_ayuda/Retenciones/2026/Algoritmo%20Retenciones-2026_10sept.pdf
- Fiestas laborales 2027: https://www.boe.es/buscar/doc.php?id=BOE-A-2026-21254
- MEI 2027: https://infomigrante.es/2026/10/27/mei-2027-nomina/

## Licencia

MIT
