// Qué Node hace falta. ordenes.mjs lo carga antes que lo demás: si el de esta computadora es viejo, lo dice en español y no sigue.
export const PIDE = 22, BAJALO = 'Baja de nodejs.org el que dice LTS, instálalo y vuelve a intentar.';
/** Nulo si esa versión sirve; si no, qué decirle a la persona. */
export const avisaNodo = (version = process.versions.node) => (parseInt(version, 10) >= PIDE ? null : `Esta computadora tiene Node ${version} y la app necesita el ${PIDE} o uno más nuevo. ${BAJALO}`);

const aviso = avisaNodo();
if (aviso) { console.error(aviso); process.exit(1); }
