// El doble clic: qué archivo deja la orden «acceso», que encuentre Node aunque haya cambiado de lugar y qué dice si falta o es viejo. Ninguna prueba abre un navegador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FALTA, LEJOS, VIEJO, paraMac, paraWindows } from '../herramientas/acceso.mjs';
import { PAQUETE } from '../herramientas/guarda.mjs';
import { avisaNodo } from '../herramientas/nodo.mjs';
import { quienEsta, senaDe } from '../herramientas/sirve.mjs';

const EN_WINDOWS = process.platform === 'win32', soloMac = { skip: EN_WINDOWS && 'en Windows el archivo es .bat' }, NOMBRE = `Abrir mi cobranza.${EN_WINDOWS ? 'bat' : 'command'}`;
/** La carpeta de una persona con espacios y acento, con el paquete adentro. Los datos de quien corre las pruebas no se copian. */
const persona = (t) => {
  const raiz = realpathSync(mkdtempSync(join(tmpdir(), 'cobranza-acceso-'))), suya = join(raiz, "Año de Ana's"), paquete = join(suya, 'cobranza'); t.after(() => rmSync(raiz, { recursive: true, force: true }));
  for (const x of ['app', 'motor', 'herramientas', 'package.json']) cpSync(join(PAQUETE, x), join(paquete, x), { recursive: true });
  return { raiz, suya, paquete, corre: (...a) => spawnSync(process.execPath, [join(paquete, 'herramientas/ordenes.mjs'), ...a], { encoding: 'utf8', cwd: raiz }) };
};
const programa = (f, texto) => { mkdirSync(join(f, '..'), { recursive: true }); writeFileSync(f, `#!/bin/sh\n${texto}\n`); chmodSync(f, 0o755); return f; };
/** Corre el archivo de doble clic como lo haría la Mac, con otro PATH y sin los lugares donde esta computadora sí tiene Node. */
const abre = (f, { camino = '/usr/bin:/bin', casa = '/no/existe', guion = (x) => x } = {}) => { writeFileSync(f, guion(readFileSync(f, 'utf8')).replace(' /usr/local/bin/node /opt/homebrew/bin/node ', ' ')); return spawnSync('/bin/sh', [f], { encoding: 'utf8', cwd: tmpdir(), env: { PATH: camino, HOME: casa } }); };
const sinEl = (nodo) => (x) => { assert.ok(x.includes(`'${nodo}'`)); return x.replace(`'${nodo}'`, "'/ya/no/esta/node'"); };

test('acceso deja un solo archivo, junto a la carpeta del paquete, y no toca nada más', (t) => {
  const { suya, paquete, corre } = persona(t), lista = () => readdirSync(paquete, { recursive: true }).sort(), antes = lista(), r = corre('acceso'); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /«Abrir mi cobranza»[\s\S]*se cierra al cerrarla/);
  assert.deepEqual(readdirSync(suya).sort(), [NOMBRE, 'cobranza']); assert.deepEqual(lista(), antes); const guion = readFileSync(join(suya, NOMBRE), 'utf8'); assert.match(guion, /abre --ventana/); assert.doesNotMatch(guion, /--carpeta|https?:|curl|install/);
  if (!EN_WINDOWS) assert.equal(statSync(join(suya, NOMBRE)).mode & 0o111, 0o111); assert.equal(corre('acceso').status, 0); assert.equal(readdirSync(suya).length, 2);
});
test('el doble clic encuentra Node donde esté, y si no hay o es viejo lo dice en español', soloMac, (t) => {
  const { raiz, suya, paquete, corre } = persona(t), f = join(suya, NOMBRE), nuevo = () => corre('acceso'), sin = sinEl(process.execPath), repite = `[ "$1" = -e ] && exit 0\necho "corre $*"`, dice = `corre ${join(paquete, 'herramientas/ordenes.mjs')} abre --ventana\n`;
  nuevo(); assert.equal(abre(f, { guion: (x) => x.replace(`'${process.execPath}'`, `'${programa(join(raiz, 'uno/node'), repite)}'`) }).stdout, dice);      // donde estaba
  nuevo(); assert.equal(abre(f, { guion: sin, camino: `${join(raiz, 'uno')}:/usr/bin:/bin` }).stdout, dice);      // en otro lugar que la computadora conoce
  programa(join(raiz, 'casa/.nvm/versions/node/v18.0.0/bin/node'), 'exit 44'); programa(join(raiz, 'casa/.nvm/versions/node/v24.0.0/bin/node'), repite); nuevo(); assert.equal(abre(f, { guion: sin, casa: join(raiz, 'casa') }).stdout, dice);      // se salta el viejo y usa el nuevo
  programa(join(raiz, 'viejo/node'), 'exit 44'); nuevo(); const v = abre(f, { guion: sin, camino: `${join(raiz, 'viejo')}:/usr/bin:/bin` }); assert.deepEqual([v.status, v.stdout], [1, `${VIEJO}\n`]);
  nuevo(); const n = abre(f, { guion: sin }); assert.deepEqual([n.status, n.stdout], [1, `${FALTA}\n`]);
  nuevo(); cpSync(f, join(raiz, NOMBRE)); const l = abre(join(raiz, NOMBRE)); assert.deepEqual([l.status, l.stdout], [1, `${LEJOS('cobranza')}\n`]);
});
test('el doble clic abre la app de verdad, con sus datos, y pide su dirección al navegador', { ...soloMac, timeout: 60000 }, async (t) => {
  const { raiz, suya, paquete, corre } = persona(t), f = join(suya, NOMBRE), pidio = join(raiz, 'pidio.txt'), bin = join(raiz, 'bin'); corre('empieza', 'Mi Empresa'); corre('acceso'); for (const x of ['open', 'xdg-open']) programa(join(bin, x), `echo "$1" >> '${pidio}'`);      // un navegador de mentira
  const prende = () => new Promise((bien, mal) => { const p = spawn('/bin/sh', [f], { cwd: tmpdir(), env: { ...process.env, PATH: `${bin}:/usr/bin:/bin` } }), y = { p, sale: '' }; t.after(() => p.kill()); p.stdout.on('data', (x) => { y.sale += x; if (/ventana/.test(y.sale)) bien(y); }); p.stderr.on('data', (x) => { y.sale += x; }); p.on('exit', () => mal(new Error(y.sale))); });
  const uno = await prende(), url = /^Abierta en (http:\/\/127\.0\.0\.1:\d+\/)$/m.exec(uno.sale)?.[1]; assert.ok(url, uno.sale); assert.match(uno.sale, /al cerrarla se cierra la app/); assert.equal((await (await fetch(`${url}datos`)).json()).datos.empresa.nombre, 'Mi Empresa');
  const dos = await prende(); assert.match(dos.sale, new RegExp(`^Ya estaba abierta en ${url}\\nEsta ventana ya la puedes cerrar`)); for (let i = 0; i < 50 && !(existsSync(pidio) && readFileSync(pidio, 'utf8').split('\n').length > 2); i += 1) await new Promise((r) => setTimeout(r, 100)); assert.equal(readFileSync(pidio, 'utf8'), `${url}\n${url}\n`);
  assert.equal(await quienEsta(Number(new URL(url).port)), senaDe(suya));
});
test('el de Windows lleva lo mismo: busca Node, avisa y abre', () => {
  const b = paraWindows({ nodo: 'C:\\Program Files\\100% mío\\node.exe', paquete: 'cobranza' }), otro = paraWindows({ nodo: 'C:\\node.exe', paquete: 'cobranza', datos: 'presupuesto_2027' });
  assert.ok(b.endsWith('pause\r\n')); assert.ok(b.split('\n').slice(0, -1).every((x) => x.endsWith('\r'))); assert.match(b, /"C:\\Program Files\\100%% mío\\node\.exe" "node\.exe" "%ProgramFiles%\\nodejs\\node\.exe"/); assert.match(b, /"%NODO%" "%APP%" abre --ventana\r/); assert.match(b, /set "APP=%~dp0cobranza\\herramientas\\ordenes\.mjs"/);
  for (const x of [FALTA, VIEJO, LEJOS('cobranza')]) { assert.ok(b.includes(`echo ${x}\r\n`), x); assert.doesNotMatch(x, /[&|<>^()%!"]/); }      // lo que cmd entendería como orden
});
test('un Node viejo se dice en español, y package.json pide el mismo', () => {
  for (const v of ['22.0.0', '22.23.1', '24.1.0']) assert.equal(avisaNodo(v), null); for (const v of ['20.19.0', '18.0.0', '6.1.0']) assert.match(avisaNodo(v), /necesita el 22 o uno más nuevo.*nodejs\.org/);
  assert.equal(JSON.parse(readFileSync(join(PAQUETE, 'package.json'), 'utf8')).engines.node, '>=22'); assert.match(readFileSync(join(PAQUETE, 'herramientas/ordenes.mjs'), 'utf8'), /^import '\.\/nodo\.mjs';/m);
});
