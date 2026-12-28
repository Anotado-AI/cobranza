// El archivo con el que la persona abre su app con doble clic. Aquí se escribe su texto; la orden «acceso» lo guarda en su carpeta, junto a la del paquete.
// Al abrirlo busca Node donde estaba y luego en los lugares donde suele quedar, por si se actualizó y cambió de lugar. No instala ni baja nada.
import { BAJALO, PIDE } from './nodo.mjs';

const CLAUDE = 'Si no se arregla, abre tu IA en esta carpeta y escríbele: mi cobranza no abre.';
export const FALTA = `No encontré Node, el programa que hace funcionar la app. ${BAJALO} ${CLAUDE}`;
export const VIEJO = `El Node de esta computadora ya es viejo: la app necesita el ${PIDE} o uno más nuevo. ${BAJALO} ${CLAUDE}`;
export const LEJOS = (paquete) => `No encuentro la carpeta ${paquete}. Este archivo tiene que estar junto a ella: regrésalo a su lugar y ábrelo ahí.`;
const PRUEBA = `process.exit(parseInt(process.versions.node)<${PIDE}?44:0)`;      // 44: es Node y es viejo

const sh = (t) => `'${t.replace(/'/g, "'\\''")}'`;
/** Mac. `nodo` es la ruta de Node; `paquete`, el nombre de su carpeta. */
export const paraMac = ({ nodo, paquete }) => `#!/bin/sh
# Abre Cobranza. Lo escribió la orden «acceso» del paquete.
aqui=$(cd "$(dirname "$0")" && pwd) || exit 1
app="$aqui"/${sh(paquete)}/herramientas/ordenes.mjs
if [ ! -f "$app" ]; then echo ${sh(LEJOS(paquete))}; exit 1; fi
viejo=
for nodo in ${sh(nodo)} "$(command -v node)" /usr/local/bin/node /opt/homebrew/bin/node "$HOME"/.nvm/versions/node/*/bin/node; do
  [ -x "$nodo" ] || continue
  "$nodo" -e ${sh(PRUEBA)} >/dev/null 2>&1 && exec "$nodo" "$app" abre --ventana
  [ $? -eq 44 ] && viejo=1
done
if [ -n "$viejo" ]; then echo ${sh(VIEJO)}; else echo ${sh(FALTA)}; fi
exit 1
`;

const bat = (t) => t.replace(/%/g, '%%');
/** Windows. Lleva lo mismo que el de Mac. Va sin saltos ni etiquetas, que fallan cuando el archivo trae acentos. */
export const paraWindows = ({ nodo, paquete }) => ['@echo off', 'chcp 65001 >nul', 'rem Abre Cobranza. Lo escribió la orden «acceso» del paquete.',
  `set "APP=%~dp0${bat(paquete)}\\herramientas\\ordenes.mjs"`, 'set "NODO="', 'set "VIEJO="', 'set "LEJOS="', 'if not exist "%APP%" set "LEJOS=1"',
  `for %%N in ("${bat(nodo)}" "node.exe" "%ProgramFiles%\\nodejs\\node.exe" "%LocalAppData%\\Programs\\nodejs\\node.exe") do if not defined NODO (`,
  `  "%%~N" -e "${PRUEBA}" >nul 2>nul`, '  if not errorlevel 1 set "NODO=%%~N"', '  if errorlevel 44 if not errorlevel 45 set "VIEJO=1"', ')',
  `if defined LEJOS echo ${bat(LEJOS(paquete))}`, 'if not defined LEJOS if defined NODO "%NODO%" "%APP%" abre --ventana',
  `if not defined LEJOS if not defined NODO if defined VIEJO echo ${VIEJO}`, `if not defined LEJOS if not defined NODO if not defined VIEJO echo ${FALTA}`, 'pause', ''].join('\r\n');
