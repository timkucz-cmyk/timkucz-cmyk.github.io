// Baut die Hauptseite aus quelle/. Aufruf: node bauen.js [--vorschau]
//   --vorschau  nur vorschau.html (unverschlüsselt, bleibt lokal)
//   sonst       zusätzlich index.html, verschlüsselt mit dem abgefragten Passwort
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), readline = require('readline');
const RUNDEN = 600000, MINDEST = 14;
const pfad = (...t) => path.join(__dirname, ...t);
const esc = s => String(s).replace(/[&<>"]/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[z]));

function inhalt() {
  const tools = JSON.parse(fs.readFileSync(pfad('quelle', 'tools.json'), 'utf8'));
  const icons = JSON.parse(fs.readFileSync(pfad('quelle', 'icons.json'), 'utf8'));
  const kachel = t => {
    if (!icons[t.icon]) throw new Error('Icon fehlt: ' + t.name);
    const titel = t.inaktiv ? esc(t.name) : `<a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.name)}</a>`;
    const farbe = t.farbe ? ` style="--farbe:${esc(t.farbe)}"` : '';
    return `<article class="tool${t.inaktiv ? ' inaktiv' : ''}" data-id="${esc(t.id)}"${t.favorit ? ' data-favorit' : ''}${farbe}><div class="oben"><span class="icon"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[t.icon]}</svg></span>
<div class="name"><h3>${titel}</h3><div class="fach">${esc(t.fach)}</div></div>
<div class="knoepfe">${t.inaktiv ? '' : `<button class="stern" type="button" aria-pressed="false" aria-label="${esc(t.name)} als Favorit" title="Favorit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 17.1 6.6 20l1.1-6.1L3.2 9.6l6.1-.8z"/></svg></button>`}</div></div></article>`;
  };
  return `<header class="kopf"><div class="wrap"><h1>Digitale Werkzeuge für den Unterricht</h1><p>Sammlung für das Kollegium am LMG Uetersen</p></div></header>
<main class="wrap"><section><h2>Favoriten</h2>
<p id="keine-favoriten" hidden>Noch keine Favoriten. Unten bei einem Werkzeug auf den Stern klicken.</p>
<div class="kacheln" id="favoriten"></div></section>
<details id="weitere"><summary>Weitere Werkzeuge <span id="anzahl"></span></summary>
<div class="kacheln">${tools.map(kachel).join('\n')}</div></details>
<div class="fuss"><button id="abmelden" type="button">Auf diesem Gerät abmelden</button></div></main>`;
}

function verschluesseln(klar, passwort, salz) {
  const k = crypto.pbkdf2Sync(passwort.trim().normalize('NFC'), salz, RUNDEN, 32, 'sha256');
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const text = Buffer.concat([c.update(klar, 'utf8'), c.final(), c.getAuthTag()]);
  return { runden: RUNDEN, salz: salz.toString('base64'), iv: iv.toString('base64'), text: text.toString('base64') };
}

// Gleiches Salz wie bisher: Wer „angemeldet bleiben" gewählt hat, bleibt es bei gleichem Passwort.
function salzHolen(ziel) {
  const m = fs.existsSync(ziel) && fs.readFileSync(ziel, 'utf8').match(/"salz":"([^"]+)"/);
  return m ? Buffer.from(m[1], 'base64') : crypto.randomBytes(16);
}

function fragen(text) {
  return new Promise(ok => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(text, a => { rl.close(); process.stdout.write('\n'); ok(a); });
    rl._writeToOutput = () => {}; // Eingabe nicht anzeigen
  });
}

(async () => {
  const vorlage = fs.readFileSync(pfad('quelle', 'vorlage.html'), 'utf8'), klar = inhalt();
  fs.writeFileSync(pfad('vorschau.html'), vorlage.replace('<!--INHALT-->', () => klar));
  console.log('vorschau.html geschrieben (unverschlüsselt, nur lokal).');
  if (process.argv.includes('--vorschau')) return;
  let p = process.env.STARTSEITE_TESTPASSWORT;
  const ziel = p ? path.resolve(process.env.STARTSEITE_TESTZIEL) : pfad('index.html');
  if (!p) {
    p = await fragen(`Passwort für das Kollegium (mindestens ${MINDEST} Zeichen, Eingabe bleibt unsichtbar): `);
    if (p !== await fragen('Passwort wiederholen: ')) throw new Error('Die Eingaben stimmen nicht überein. Nichts geändert.');
  }
  if (p.trim().length < MINDEST) throw new Error(`Das Passwort braucht mindestens ${MINDEST} Zeichen. Nichts geändert.`);
  const daten = JSON.stringify(verschluesseln(klar, p, salzHolen(ziel)));
  fs.writeFileSync(ziel, vorlage.replace('/*DATEN*/null', () => daten));
  console.log('index.html geschrieben (verschlüsselt).');
})().catch(e => { console.error(e.message); process.exitCode = 1; });
