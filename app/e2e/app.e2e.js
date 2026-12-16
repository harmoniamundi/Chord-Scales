// Test de bout en bout : charge index.html dans un vrai navigateur (Chromium via Playwright) et manipule l'appli comme
// un utilisateur. Il détecte ce que les tests unitaires ne voient pas : un module non chargé, un nom global manquant, un
// gestionnaire de clic cassé, une erreur au rendu ou au lancement de la lecture.
// Les CDN sont bloqués (test hors ligne) : Soundfont est remplacé par un faux instrument et VexFlow par une version minimale
// qui dessine un groupe SVG par note (le calcul des notes est testé à part dans ui/staff-model.test.js).
//
// Installation (une fois) :   npm install   puis   npx playwright install chromium
// Lancer :                    npm run test:e2e
// Variable facultative :      CHROMIUM_PATH=/chemin/vers/chromium  pour utiliser un navigateur déjà installé.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

let pw = null;
try { pw = require('playwright'); } catch (e) { /* non installé : les tests sont ignorés */ }

const ROOT = path.join(__dirname, '..', '..'); // dossier qui contient index.html
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json' };

function serve() {
    return new Promise((resolve) => {
        const srv = http.createServer((req, res) => {
            let f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
            if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
            if (!f.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
            fs.readFile(f, (err, data) => {
                if (err) { res.writeHead(404); res.end(); return; }
                res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
                res.end(data);
            });
        }).listen(0, () => resolve(srv));
    });
}

// Faux Soundfont : un instrument qui accepte tous les appels sans produire de son.
const FAKE_SOUNDFONT = `
window.Soundfont = { instrument: () => Promise.resolve({
    play: () => ({ stop() {} }), schedule() {}, stop() {}, connect() {}, name: 'fake'
}) };`;

// Faux VexFlow : mêmes classes que celles qu'utilise l'appli, mais chaque note devient un <g> dans un <svg>.
const FAKE_VEXFLOW = `
(() => {
    const NS = 'http://www.w3.org/2000/svg';
    class Renderer { constructor(c) { this.svg = document.createElementNS(NS, 'svg'); c.appendChild(this.svg); Renderer.last = this.svg; } resize() {} getContext() { return {}; } }
    Renderer.Backends = { SVG: 'svg' };
    class Stave { addClef() { return this; } setContext() { return this; } draw() { return this; } getNoteStartX() { return 50; } setNoteStartX() {} }
    class Accidental { constructor(t) { this.t = t; } }
    class StaveNote {
        constructor(o) { this.el = document.createElementNS(NS, 'g'); this.el.setAttribute('data-keys', o.keys.join()); }
        setStemDirection() {} addModifier() {} setStyle() {} getSVGElement() { return this.el; }
    }
    class Voice { constructor() { this.t = []; } addTickables(t) { this.t = t; } draw() { this.t.forEach(n => Renderer.last.appendChild(n.el)); } }
    class Formatter { joinVoices() { return this; } format() {} }
    window.Vex = { Flow: { Renderer, Stave, StaveNote, Voice, Formatter, Accidental, Stem: { UP: 1, DOWN: -1 } } };
})();`;

describe('appli complète (navigateur)', { skip: !pw && 'Playwright non installé : npm install && npx playwright install chromium' }, () => {
    let srv, browser, page, base;
    const errors = [];

    const waitFor = (fn, arg, ms = 8000) => page.waitForFunction(fn, arg, { timeout: ms });

    before(async () => {
        srv = await serve();
        base = `http://127.0.0.1:${srv.address().port}`;
        browser = await pw.chromium.launch({
            executablePath: process.env.CHROMIUM_PATH || undefined,
            args: ['--autoplay-policy=no-user-gesture-required'],
        });
        page = await browser.newPage();
        page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
        page.on('console', (m) => {
            if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(`console: ${m.text()}`);
        });
        await page.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
        // Les vraies bibliothèques sont maintenant dans app/vendor/ : on les bloque pour garder les faux ci-dessous (test rapide, sans audio réel).
        await page.route('**/app/vendor/**', (r) => r.abort());
        await page.addInitScript(FAKE_SOUNDFONT);
        await page.addInitScript(FAKE_VEXFLOW);
        await page.goto(`${base}/index.html`, { waitUntil: 'load' });
        await page.waitForFunction(() => typeof app !== 'undefined' && app.jam);
    });

    after(async () => {
        if (browser) await browser.close();
        if (srv) srv.close();
    });

    const noErrors = () => assert.deepEqual(errors, [], 'erreurs JavaScript pendant le test');

    test('la page se charge sans erreur et expose l\'appli', async () => {
        const info = await page.evaluate(() => ({
            title: document.title, hasJam: !!app.jam, theory: typeof chordRootName, text: document.body.innerText.length,
        }));
        assert.equal(info.title, 'Chord Scales Machine');
        assert.ok(info.hasJam && info.theory === 'function' && info.text > 200);
        noErrors();
    });

    test('Entraînement : sélecteur d\'accord fixe (Construire), mêmes réglages que le Jam, et cartes de gammes', async () => {
        await page.evaluate(() => app.switchView('training'));
        const P = '#chord-picker';
        // Le sélecteur est dans la colonne de gauche (pas un pop-up) et ne propose que fondamentale + accord
        assert.equal(await page.locator(`aside ${P}`).count(), 1);
        assert.equal(await page.locator('.jm-pop').count(), 0);
        assert.ok(await page.locator(`${P} [data-act="root"]`).count() >= 12);
        assert.equal(await page.locator(`${P} [data-act="scale"], ${P} [data-act="bass"], ${P} [data-act="dur"]`).count(), 0);
        // Ré mineur 7 : touche Ré, tierce mineure (maj7 → mmaj7), septième 7 (→ m7)
        await page.click(`${P} [data-act="root"][data-v="2"]`);
        await page.click(`${P} [data-act="third"][data-v="m"]`);
        await page.click(`${P} [data-act="sev"][data-v="b7"]`);
        let res = await page.evaluate(() => ({
            name: document.getElementById('display-chord-name').textContent, id: app.selectedChordId,
            cards: document.querySelectorAll('#scales-container > div').length,
            expected: app.getCurrentChordObj().scales.length,
            notes: document.querySelectorAll('#display-chord-notes span').length,
        }));
        assert.equal(res.id, 'm7');
        assert.match(res.name, /^D/);
        assert.equal(res.cards, res.expected);
        assert.ok(res.cards > 0 && res.notes === 4);
        // Tension : ajoute la 11 dièse à une dominante → accord composé, notes et gammes mises à jour
        await page.click(`${P} [data-act="chord"][data-v="7"]`);
        await page.click(`${P} [data-act="ext"][data-v="s11"]`);
        res = await page.evaluate(() => ({ id: app.selectedChordId, notes: document.querySelectorAll('#display-chord-notes span').length, cards: document.querySelectorAll('#scales-container > div').length, expected: app.getCurrentChordObj().scales.length }));
        assert.equal(res.id, 'x:M:P:b7:s11');
        assert.equal(res.notes, 5);
        assert.equal(res.cards, res.expected);
        assert.ok(await page.locator(`${P} [data-act="ext"][data-v="s11"].is-on`).count() === 1);
        // Touche noire : le nom choisi (♯ ou ♭) change l'orthographe de l'accord affiché
        await page.click(`${P} [data-act="root"][data-v="1s"]`);
        assert.match(await page.textContent('#display-chord-name'), /^C#/);
        await page.click(`${P} [data-act="root"][data-v="1f"]`);
        assert.match(await page.textContent('#display-chord-name'), /^Db/);
        // Catalogue : mode mémorisé, liste d'accords et menu de tous les accords
        await page.click(`${P} [data-act="mode"][data-v="cat"]`);
        assert.equal(await page.evaluate(() => localStorage.getItem('trainChordMode')), 'cat');
        await page.click(`${P} [data-act="chord"][data-v="m7b5"]`);
        assert.equal(await page.evaluate(() => app.selectedChordId), 'm7b5');
        await page.selectOption(`${P} [data-act="chordsel"]`, 'augTriad');
        assert.equal(await page.evaluate(() => app.selectedChordId), 'augTriad');
        assert.ok(await page.locator('#scales-container > div').count() > 0);
        // Retour au mode Construire : le même accord reste choisi
        await page.click(`${P} [data-act="mode"][data-v="build"]`);
        assert.equal(await page.locator(`${P} [data-act="sev"].is-on`).count(), 1);
        assert.match(await page.evaluate(() => document.getElementById('display-chord-name').textContent), /^Db/);
        noErrors();
    });

    test('Entraînement : les quatre modes d\'affichage', async () => {
        for (const mode of ['staff', 'harmony', 'intervals', 'notes', 'map']) {
            await page.click(`#vmode-${mode}`);
            const cards = await page.evaluate(() => document.querySelectorAll('#scales-container > div').length);
            assert.ok(cards > 0, `aucune carte en mode ${mode}`);
        }
        noErrors();
    });

    test('Entraînement : onglet Harmonisation entre Portée et Intervalles — accords de chaque degré, 7es / Triades, clic = accord joué', async () => {
        const order = await page.evaluate(() => [...document.querySelectorAll('[id^="vmode-"]')].map(b => b.id));
        assert.deepEqual(order, ['vmode-staff', 'vmode-harmony', 'vmode-intervals', 'vmode-notes', 'vmode-map']);
        // Le choix « 7es / Triades » n'apparaît que dans Harmonisation et Carte (syncHarmonyDegreeMode). Le test précédent finit sur
        // Carte : on part donc d'un onglet connu (Portée) pour vérifier qu'il est masqué ailleurs, puis visible dans Carte.
        await page.click('#vmode-staff');
        assert.ok(await page.locator('#harmony-degree-mode.hidden').count() === 1, 'le réglage 7es / Triades est masqué hors de l\'onglet');
        await page.click('#vmode-map');
        assert.equal(await page.locator('#harmony-degree-mode.hidden').count(), 0, 'le réglage 7es / Triades est aussi proposé dans Carte');
        await page.click('#vmode-intervals');
        assert.ok(await page.locator('#harmony-degree-mode.hidden').count() === 1, 'masqué de nouveau dans Intervalles');
        // Do majeur 7 : sa gamme ionienne = Δ −7 −7 Δ 7 −7 ø ; chaque carte a ses accords
        await page.evaluate(() => { app.selectedRootIndex = 0; app.selectedChordId = 'maj7'; app.renderChordPicker(); app.update(); });
        await page.click('#vmode-harmony');
        assert.equal(await page.locator('#harmony-degree-mode.hidden').count(), 0);
        const cards = await page.evaluate(() => [...document.querySelectorAll('#scales-container > div')].map(c => ({
            title: c.querySelector('h3').textContent, chips: [...c.querySelectorAll('.th-chip')].map(b => b.textContent), on: c.querySelectorAll('.th-chip.is-on').length, svg: c.querySelectorAll('svg').length })));
        assert.equal(cards.length, await page.evaluate(() => app.getCurrentChordObj().scales.length));
        cards.forEach(c => { assert.ok(c.chips.length >= 2, `${c.title} : ${c.chips.length} accords`); assert.equal(c.svg, 0); });
        const ionian = cards.find(c => /Ionien/.test(c.title));
        assert.deepEqual(ionian.chips, ['CΔI>>', 'D−7ii>>', 'E−7iii>>', 'FΔIV>>', 'G7V>>', 'A−7vi>>', 'Bøviiø>>']);
        assert.equal(ionian.on, 1, 'l\'accord choisi est allumé dans la gamme');
        // 7es → Triades, mémorisé
        await page.click('#hmode-3');
        assert.equal(await page.evaluate(() => localStorage.getItem('trainHarmonyTriads')), '1');
        const tri = await page.evaluate(() => [...document.querySelectorAll('#scales-container > div')].find(c => /Ionien/.test(c.querySelector('h3').textContent)).querySelectorAll('.th-chip').length);
        assert.equal(tri, 7);
        assert.match(await page.evaluate(() => document.querySelector('#scales-container .th-chip').textContent), /^CI>>$/);
        await page.click('#hmode-7');
        // Un clic sur un accord le joue (sans erreur) et ne change ni l'accord choisi ni la gamme jouée
        const played = await page.evaluate(() => { let n = 0; const orig = app.pianoInstrument.play; app.pianoInstrument.play = function () { n++; return orig.apply(this, arguments); }; document.querySelector('#scales-container .th-chip:nth-child(5)').click(); app.pianoInstrument.play = orig; return { n, id: app.selectedChordId }; });
        assert.ok(played.n >= 3, `notes jouées : ${played.n}`);
        assert.equal(played.id, 'maj7');
        // Chevron « >> » : l'arpège de l'accord (G7 : 4 notes, étalées dans le temps), sans jouer l'accord plaqué ni changer la sélection
        const arp = await page.evaluate(() => {
            const calls = []; const orig = app.pianoInstrument.play;
            app.pianoInstrument.play = function (note, when) { calls.push(when); return orig.apply(this, arguments); };
            document.querySelector('#scales-container .th-chip:nth-child(5) .th-arp').click();
            app.pianoInstrument.play = orig;
            return { calls, id: app.selectedChordId, chips: document.querySelectorAll('#scales-container > div:nth-child(2) .th-arp').length };
        });
        assert.equal(arp.calls.length, 4);
        assert.ok(arp.calls[3] > arp.calls[0], 'les notes de l\'arpège ne partent pas ensemble');
        assert.equal(arp.id, 'maj7');
        assert.equal(arp.chips, 7);
        // Accord choisi : le chevron l'a choisi dans la carte → son nom et ses notes s'affichent à côté du nom de la gamme ;
        // le nom joue l'arpège, une note se joue seule, et le sélecteur de gauche ne bouge pas
        const sel = () => page.evaluate(() => [...document.querySelectorAll('#scales-container > div')].map(c => {
            const s = c.querySelector('.th-sel');
            return { title: c.querySelector('h3').textContent, name: s && s.querySelector('.th-sel-name').textContent, notes: s ? [...s.querySelectorAll('.th-sel-notes span')].map(x => x.textContent) : [], on: [...c.querySelectorAll('.th-chip.is-on')].map(x => x.dataset.chord) };
        }));
        let cardsSel = await sel();
        // première carte, 5e case (le chevron cliqué plus haut) : le nom commence par la fondamentale G, quatre notes
        assert.equal(cardsSel[0].notes.length, 4);
        assert.match(cardsSel[0].name, /^G/);
        assert.equal(cardsSel[0].notes[0], 'G');
        assert.equal(cardsSel[0].on.length, 1, 'la case choisie est allumée dans cette carte');
        assert.match(cardsSel[0].on[0], /^7:/);
        assert.equal(cardsSel[1].name, 'CΔ', 'les autres cartes gardent l\'accord du sélecteur');
        assert.deepEqual(cardsSel[1].notes, ['C', 'E', 'G', 'B']);
        const play = (selector) => page.evaluate((s) => {
            const calls = []; const orig = app.pianoInstrument.play;
            app.pianoInstrument.play = function (note, when) { calls.push(when); return orig.apply(this, arguments); };
            document.querySelector(s).click();
            app.pianoInstrument.play = orig;
            return { n: calls.length, spread: calls.length > 1 && calls[calls.length - 1] > calls[0], id: app.selectedChordId };
        }, selector);
        const nameClick = await play('#scales-container > div:nth-child(1) .th-sel-name');
        assert.equal(nameClick.n, 4); assert.ok(nameClick.spread, 'arpège');
        const noteClick = await play('#scales-container > div:nth-child(1) .th-sel-notes span:nth-child(3)');
        assert.equal(noteClick.n, 1, 'une note seule');
        assert.equal(noteClick.id, 'maj7');
        // un clic sur une case la choisit dans la carte (accord plaqué) ; un changement du sélecteur de gauche revient au choix par défaut
        const caseClick = await play('#scales-container > div:nth-child(1) .th-chip:nth-child(2)');
        assert.ok(caseClick.n >= 3);
        cardsSel = await sel();
        assert.equal(cardsSel[0].name, await page.evaluate(() => document.querySelector('#scales-container > div:nth-child(1) .th-chip:nth-child(2) .th-name').textContent));
        assert.deepEqual(cardsSel[0].on.length, 1);
        await page.evaluate(() => { app.selectedChordId = 'm7'; app.selectedRootIndex = 0; app.update(); });
        await page.evaluate(() => { app.selectedChordId = 'maj7'; app.update(); });
        cardsSel = await sel();
        assert.equal(cardsSel[0].name, 'CΔ');
        // Retour à la portée : le réglage disparaît et les portées reviennent
        await page.click('#vmode-staff');
        assert.equal(await page.locator('#harmony-degree-mode.hidden').count(), 1);
        assert.ok(await page.locator('#scales-container svg').count() > 0);
        noErrors();
    });

    test('Entraînement : onglet Carte à la place de Lettres — gammes harmonisées qui contiennent l\'accord, avec chiffrage et fonction tonale', async () => {
        assert.equal(await page.locator('#vmode-letters').count(), 0, 'plus d\'onglet Lettres dans l\'Entraînement');
        await page.evaluate(() => { app.selectedRootIndex = 0; app.selectedChordId = 'maj7'; app.renderChordPicker(); app.update(); });
        await page.click('#vmode-map');
        assert.equal(await page.locator('#harmony-degree-mode.hidden').count(), 0, '7es / Triades aussi dans la Carte');
        assert.equal(await page.locator('#scales-map-hint.hidden').count(), 0);
        const cards = await page.evaluate(() => [...document.querySelectorAll('#scales-container > div')].map(c => ({
            title: c.querySelector('h3').textContent, fn: c.querySelector('.tm-fn').textContent, hit: c.querySelectorAll('.th-hit').length,
            chips: c.querySelectorAll('.th-chip').length, svg: c.querySelectorAll('svg').length })));
        assert.equal(await page.evaluate(() => document.getElementById('scales-count-badge').textContent), `${cards.length} gammes`);
        // CΔ : I de Do majeur (tonique), puis IV de Sol majeur (sous-dominante), du plus courant au moins courant
        assert.match(cards[0].title, /^C Ionien/);
        assert.equal(cards[0].fn, 'ITonique');
        assert.match(cards[1].title, /^G Ionien/);
        assert.equal(cards[1].fn, 'IVSous-dominante');
        cards.forEach(c => { assert.equal(c.hit, 1, c.title); assert.equal(c.chips, 7, c.title); assert.equal(c.svg, 0); });
        // l'accord cherché : noir sur fond blanc, chiffrage en rouge, comme sur la grille Jam
        const style = await page.evaluate(() => {
            const hit = document.querySelector('#scales-container .th-hit');
            return { bg: getComputedStyle(hit).backgroundColor, name: getComputedStyle(hit.querySelector('.th-name')).color, label: getComputedStyle(hit.querySelector('small')).color };
        });
        assert.deepEqual(style, { bg: 'rgb(255, 255, 255)', name: 'rgb(0, 0, 0)', label: 'rgb(239, 68, 68)' });
        // un clic sur un accord le joue, sans changer l'accord du sélecteur ni le surlignage
        const played = await page.evaluate(() => {
            let n = 0; const orig = app.pianoInstrument.play;
            app.pianoInstrument.play = function () { n++; return orig.apply(this, arguments); };
            document.querySelector('#scales-container > div:nth-child(1) .th-chip:nth-child(5)').click();
            app.pianoInstrument.play = orig;
            return { n, id: app.selectedChordId, hits: document.querySelectorAll('#scales-container .th-hit').length };
        });
        assert.ok(played.n >= 3, `notes jouées : ${played.n}`);
        assert.equal(played.id, 'maj7');
        assert.equal(played.hits, cards.length);
        // accord qui n'est l'harmonisation d'aucune gamme : message, pas de carte
        await page.evaluate(() => { app.selectedChordId = '7alt'; app.update(); });
        assert.equal(await page.locator('#scales-container .th-chip').count(), 0);
        assert.equal(await page.evaluate(() => document.getElementById('scales-count-badge').textContent), '0 gamme');
        // retour aux autres onglets : l'indication disparaît
        await page.evaluate(() => { app.selectedChordId = 'maj7'; app.update(); });
        await page.click('#vmode-staff');
        assert.equal(await page.locator('#scales-map-hint.hidden').count(), 1);
        noErrors();
    });

    test('Entraînement : Carte, mode entonnoir — sélectionner d\'autres accords réduit les gammes à celles qui les contiennent tous', async () => {
        await page.evaluate(() => { app.selectedRootIndex = 0; app.selectedChordId = 'maj7'; app.mapExtra = []; app.mapFunnel = false; app.renderChordPicker(); app.update(); });
        await page.click('#vmode-map');
        assert.ok(await page.locator('#map-funnel-btn').isVisible(), 'le bouton entonnoir est dans la Carte');
        const count = () => page.evaluate(() => document.querySelectorAll('#scales-container > div').length);
        const all = await count();
        // hors mode entonnoir : un clic ne fait que jouer
        await page.click('#scales-container > div:nth-child(1) .th-chip:nth-child(5)');
        assert.equal(await count(), all);
        // mode entonnoir : G7 (V de Do majeur) est sélectionné, les gammes se réduisent
        await page.click('#map-funnel-btn');
        await page.click('#scales-container > div:nth-child(1) .th-chip:nth-child(5)');
        const two = await count();
        assert.ok(two > 0 && two < all, `${two} gammes sur ${all}`);
        // un deuxième accord : même forme que l'accord principal, en gris plus soutenu
        await page.click('#scales-container > div:nth-child(1) .th-chip:nth-child(2)');
        const three = await count();
        assert.ok(three > 0 && three <= two);
        const bgs = await page.evaluate(() => [...document.querySelectorAll('#scales-container > div:nth-child(1) [data-hit]')].map(b => b.dataset.hit + ':' + getComputedStyle(b).backgroundColor));
        assert.deepEqual(bgs.sort(), ['0:rgb(255, 255, 255)', '1:rgb(225, 228, 233)', '2:rgb(200, 204, 211)']);
        // un second clic sur un accord sélectionné le désélectionne ; l'accord principal ne se désélectionne pas
        await page.click('#scales-container > div:nth-child(1) .th-chip:nth-child(5)');
        assert.equal(await page.evaluate(() => app.mapExtra.length), 1);
        await page.click('#scales-container > div:nth-child(1) .th-chip:nth-child(1)');
        assert.equal(await page.evaluate(() => app.mapExtra.length), 1);
        // changer l'accord du sélecteur remet la sélection à zéro
        await page.evaluate(() => { app.selectedChordId = '7'; app.update(); });
        assert.equal(await page.evaluate(() => app.mapExtra.length), 0);
        await page.evaluate(() => { app.mapFunnel = false; app.selectedChordId = 'maj7'; app.update(); });
        await page.click('#vmode-staff');
        assert.equal(await page.locator('#map-funnel-btn').isVisible(), false);
        noErrors();
    });

    test('Entraînement : la portée dessine une note par degré (plus l\'octave) et le sens se change au clic droit', async () => {
        await page.click('#vmode-staff');
        const res = await page.evaluate(() => {
            const cards = [...document.querySelectorAll('#scales-container > div')];
            return cards.map(c => ({ svg: c.querySelectorAll('svg').length, notes: c.querySelectorAll('svg g').length }));
        });
        assert.ok(res.length > 0);
        res.forEach(r => { assert.equal(r.svg, 1); assert.ok(r.notes >= 6, `seulement ${r.notes} notes dessinées`); });
        const before = await page.locator('#scales-container .scale-dir-badge').first().textContent();
        await page.locator('#scales-container [data-scale-key]').first().click({ button: 'right' });
        const afterText = await page.locator('#scales-container .scale-dir-badge').first().textContent();
        assert.notEqual(before, afterText);
        noErrors();
    });

    test('Entraînement : Intervalles en degrés par défaut, bouton Degrés / Tensions', async () => {
        await page.click('#vmode-intervals');
        const labels = () => page.evaluate(() => [...document.querySelectorAll('span[onclick^="app.playSingleNote"]')].slice(0, 8).map(s => s.textContent));
        assert.equal(await page.isVisible('#interval-style-mode'), true);
        const deg = await labels();
        assert.equal(deg[0], '1');
        assert.equal(deg[7], '1', "l'octave s'écrit 1 en degrés");
        await page.click('#istyle-tensions');
        const ten = await labels();
        assert.equal(ten[7], '8', "l'octave s'écrit 8 en tensions");
        await page.click('#istyle-degrees');
        await page.click('#vmode-notes');
        assert.equal(await page.isVisible('#interval-style-mode'), false);
        noErrors();
    });

    test('Entraînement : accord, arpège et gamme se jouent', async () => {
        await page.click('#vmode-notes');
        await page.evaluate(() => { app.playChord(); });
        await page.evaluate(() => app.stopAllSounds());
        noErrors();
    });

    test('Jam : chaque style de la liste se charge et s\'affiche', async () => {
        await page.evaluate(() => app.switchView('jam'));
        const styles = await page.evaluate(() => [...document.querySelectorAll('#jam-style-select option')].map(o => o.value).filter(Boolean));
        assert.ok(styles.length >= 10, `seulement ${styles.length} styles`);
        const bad = [];
        for (const st of styles) {
            await page.selectOption('#jam-style-select', st);
            const r = await page.evaluate(() => ({
                grid: app.jam.grid.length, cells: document.querySelectorAll('#jam-chord-sequence-display .jam-cell[data-measure-number]').length,
                bpm: app.jam.bpm,
            }));
            if (!(r.grid > 0 && r.cells > 0 && r.bpm > 20)) bad.push(`${st} ${JSON.stringify(r)}`);
        }
        assert.deepEqual(bad, []);
        noErrors();
    });

    test('Jam : un clic sur une mesure affiche son accord', async () => {
        await page.selectOption('#jam-style-select', 'bossa');
        await page.locator('#jam-chord-sequence-display .jam-cell[data-measure-number]').nth(1).click();
        const r = await page.evaluate(() => ({
            title: document.getElementById('jam-current-chord-title').textContent,
            notes: document.querySelectorAll('#jam-current-chord-notes span').length,
        }));
        assert.ok(r.title && r.title !== '-');
        assert.ok(r.notes >= 3);
        noErrors();
    });

    test('Jam : après un clic sur un accord, les flèches du clavier naviguent dans la grille', async () => {
        await page.selectOption('#jam-style-select', 'bossa');
        const active = () => page.evaluate(() => app.jam._activeMeasureNumber());
        const total = await page.evaluate(() => app.jam._totalMeasures());
        assert.ok(total >= 9, `grille trop courte pour le test (${total} mesures)`);
        // Sans clic préalable sur la grille, les flèches ne font rien
        await page.mouse.click(2, 2);
        const before = await active();
        await page.keyboard.press('ArrowRight');
        assert.equal(await active(), before);
        // Clic sur la mesure 2 : → → ← ↓ ↑
        await page.locator('#jam-chord-sequence-display .jam-cell[data-measure-number="2"]').click();
        assert.equal(await active(), 2);
        await page.keyboard.press('ArrowRight'); assert.equal(await active(), 3);
        await page.keyboard.press('ArrowRight'); assert.equal(await active(), 4);
        await page.keyboard.press('ArrowRight'); assert.equal(await active(), 5);   // passe à la ligne suivante
        await page.keyboard.press('ArrowLeft');  assert.equal(await active(), 4);
        await page.keyboard.press('ArrowDown');  assert.equal(await active(), 8);   // même colonne, ligne du dessous
        await page.keyboard.press('ArrowUp');    assert.equal(await active(), 4);
        // L'accord affiché suit la mesure choisie
        const shown = await page.evaluate(() => ({
            title: document.getElementById('jam-current-chord-title').textContent,
            cell: document.querySelector('#jam-chord-sequence-display .jam-cell.bg-blue-600')?.dataset.measureNumber,
        }));
        assert.equal(shown.cell, '4');
        assert.ok(shown.title && shown.title !== '---');
        // Bords : on reste sur place
        await page.locator('#jam-chord-sequence-display .jam-cell[data-measure-number="1"]').click();
        await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp');
        assert.equal(await active(), 1);
        // Un clic en dehors de la grille arrête la navigation
        await page.mouse.click(2, 2);
        await page.keyboard.press('ArrowRight');
        assert.equal(await active(), 1);
        noErrors();
    });

    test('Jam : lecture (intro, mesures qui avancent) puis arrêt', async () => {
        await page.selectOption('#jam-style-select', 'bossa');
        await page.evaluate(() => {
            app.jam.bpm = 240;   // intro et mesures rapides
            window.__ticks = [];
            const real = app.jam.tick.bind(app.jam);
            app.jam.tick = (runId) => {
                const j = app.jam;
                if (j._countInBeats <= 0 && j.isPlaying) window.__ticks.push([j.currentStepIndex, j.currentBeat]);
                return real(runId);
            };
        });
        await page.click('#jam-play-btn');
        assert.equal(await page.evaluate(() => app.jam.isPlaying), true);
        await waitFor(() => /^Intro/.test(document.getElementById('jam-bar-counter').textContent));
        await waitFor(() => /^Mesure : \d+\/\d+$/.test(document.getElementById('jam-bar-counter').textContent));
        await waitFor(() => document.querySelectorAll('#jam-chord-sequence-display .bg-blue-600').length === 1);
        await waitFor(() => window.__ticks.length >= 12, null, 20000);   // assez de temps pour traverser au moins un changement de bloc
        await page.click('#jam-play-btn');
        // chaque temps suit le précédent : +1 dans le bloc, sinon premier temps du bloc suivant (ou retour au début)
        const ticks = await page.evaluate(() => window.__ticks);
        assert.ok(ticks.length >= 12, `seulement ${ticks.length} temps joués`);
        assert.ok(new Set(ticks.map(t => t[0])).size >= 2 || (await page.evaluate(() => app.jam.grid.length)) === 1, 'la lecture n\'a pas changé de bloc');
        for (let i = 1; i < ticks.length; i++) {
            const [ps, pb] = ticks[i - 1], [cs, cb] = ticks[i];
            const sameBlock = cs === ps && cb === pb + 1;
            const nextBlock = cb === 0 && (cs === ps + 1 || cs === 0);
            assert.ok(sameBlock || nextBlock, `saut de position : ${JSON.stringify(ticks[i - 1])} → ${JSON.stringify(ticks[i])}`);
        }
        const after = await page.evaluate(() => ({ playing: app.jam.isPlaying, counter: document.getElementById('jam-bar-counter').textContent }));
        assert.equal(after.playing, false);
        assert.equal(after.counter, 'Mesure : -/-');
        noErrors();
    });

    test('Jam : changer d\'orchestre et de signature pendant la lecture', async () => {
        await page.evaluate(() => { app.jam.bpm = 240; });
        await page.click('#jam-play-btn');
        await waitFor(() => /^Mesure/.test(document.getElementById('jam-bar-counter').textContent));
        for (const band of ['pop', 'latin', 'cuba', 'classic', 'guitar', 'brass', 'balkan', 'cumbia', 'africa', 'piazzolla', 'swing']) {
            await page.evaluate((b) => app.jam.setBandStyle(b), band);
            await page.waitForTimeout(250);
        }
        await page.evaluate(() => app.jam.setTimeSignature('3/4'));
        assert.equal(await page.evaluate(() => app.jam.isPlaying), false, 'changer la signature arrête la lecture');
        await page.evaluate(() => app.jam.setTimeSignature('4/4'));
        noErrors();
    });

    test('Jam : bouton « À l\'aveugle » (désactivé par défaut) masque surbrillance, noms d\'accords et gammes pendant la lecture', async () => {
        const state = () => page.evaluate(() => {
            const shown = (id) => { const e = document.getElementById(id); const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden'; };
            return {
                pressed: document.getElementById('jam-blind-toggle').getAttribute('aria-pressed'),
                lit: document.querySelectorAll('#jam-chord-sequence-display .bg-blue-600, #jam-chord-sequence-display .jam-half-active').length,
                chords: shown('jam-current-chord-group'), scales: shown('jam-scale-visualizer'), scaleTitle: shown('jam-current-scale-title'),
            };
        });
        await page.evaluate(() => { app.jam.bpm = 240; app.jam.loopEnabled = true; });
        assert.equal((await state()).pressed, 'false', 'désactivé par défaut');
        await page.click('#jam-blind-toggle');                       // activé avant le lancement
        await page.click('#jam-play-btn');
        await waitFor(() => /^Mesure/.test(document.getElementById('jam-bar-counter').textContent) || app.jam._countInBeats === 0);
        await waitFor(() => app.jam.isPlaying && app.jam._countInBeats === 0 && app.jam.currentStepIndex >= 0);
        await page.waitForTimeout(600);
        let s = await state();
        assert.deepEqual(s, { pressed: 'true', lit: 0, chords: false, scales: false, scaleTitle: false }, 'rien n\'est révélé en lecture');
        await page.click('#jam-blind-toggle');                       // retiré en cours de jam : tout réapparaît
        await page.waitForTimeout(300);
        s = await state();
        assert.deepEqual(s, { pressed: 'false', lit: 1, chords: true, scales: true, scaleTitle: true });
        await page.click('#jam-blind-toggle');
        await page.click('#jam-play-btn');                           // arrêt : la grille et les noms reviennent même masque activé
        assert.equal(await page.evaluate(() => app.jam.isPlaying), false);
        s = await state();
        assert.equal(s.chords && s.scales && s.scaleTitle, true);
        await page.click('#jam-blind-toggle');                       // retour à l'état par défaut
        await page.evaluate(() => { app.jam.loopEnabled = false; });
        noErrors();
    });

    test('Jam : bouton Harmonisation — clic sur un accord = plaqué + notes ; clic sur son nom = arpège ; suit la tonalité', async () => {
        const state = () => page.evaluate(() => ({
            open: !document.getElementById('harmony-modal').classList.contains('hidden'),
            key: document.getElementById('harmony-key-title').textContent,
            chips: [...document.querySelectorAll('#harmony-chords .harmony-chip')].map(c => c.textContent.replace(/\s+/g, ' ').trim()),
            on: [...document.querySelectorAll('#harmony-chords .harmony-chip.is-on')].length,
            name: document.getElementById('harmony-notes-title').textContent,
            rowShown: !document.getElementById('harmony-notes-row').classList.contains('hidden'),
            sameLine: (() => { const t = document.getElementById('harmony-notes-title').getBoundingClientRect(), n = document.querySelector('#harmony-notes span'); if (!n) return null; const r = n.getBoundingClientRect(); return Math.abs((t.top + t.bottom) / 2 - (r.top + r.bottom) / 2) < 12; })(),
            notes: [...document.querySelectorAll('#harmony-notes span')].map(s => s.textContent),
            modeButtons: document.querySelectorAll('#harmony-modal #harmony-mode-chord, #harmony-modal #harmony-mode-arp').length,
        }));
        await page.selectOption('#jam-key-select', '0');
        await page.selectOption('#jam-quality-select', 'ionian');
        assert.equal((await state()).open, false, 'fermé par défaut');
        await page.click('#jam-harmony-btn');
        let s = await state();
        assert.equal(s.open, true);
        assert.equal(s.key, 'C Majeur');
        assert.equal(s.chips.length, 7);
        assert.equal(s.modeButtons, 0, 'plus de boutons Accord / Arpège');
        assert.deepEqual(s.notes, [], 'aucune note avant le premier clic');
        assert.equal(s.rowShown, false);
        await page.evaluate(() => { window.__harmonyCalls = []; const j = app.jam, a = app, c = a.playJamChord.bind(a), r = j.playChordArpeggioFor.bind(j);
            a.playJamChord = (...x) => { window.__harmonyCalls.push(['chord', ...x]); return c(...x); };
            j.playChordArpeggioFor = (...x) => { window.__harmonyCalls.push(['arp', x[0].rootIndex, x[0].chordId]); return r(...x); }; });
        await page.locator('#harmony-chords .harmony-chip').nth(4).click();          // V = G7 : joué plaqué
        s = await state();
        assert.deepEqual(s.notes, ['G', 'B', 'D', 'F']);
        assert.equal(s.on, 1);
        assert.equal(s.name, 'G7', 'nom de l\'accord sans le degré');
        assert.equal(s.rowShown && s.sameLine, true, 'le nom est sur la même ligne que les notes');
        assert.deepEqual(await page.evaluate(() => window.__harmonyCalls), [['chord', 7, '7']]);
        await page.click('#harmony-notes-title');                                    // clic sur le nom : arpège
        assert.deepEqual(await page.evaluate(() => window.__harmonyCalls), [['chord', 7, '7'], ['arp', 7, '7']]);
        await page.locator('#harmony-chords .harmony-chip').nth(1).click();          // ii = Dm7
        s = await state();
        assert.deepEqual(s.notes, ['D', 'F', 'A', 'C']);
        await page.selectOption('#jam-key-select', '2');                              // le pop-up suit la tonalité (D)
        await page.selectOption('#jam-quality-select', 'aeolian');
        s = await state();
        assert.equal(s.key, 'D Mineur');
        assert.equal(s.chips[0].startsWith('D'), true);
        await page.keyboard.press('Escape');
        assert.equal((await state()).open, false, 'Échap ferme le pop-up');
        await page.selectOption('#jam-key-select', '0');
        await page.selectOption('#jam-quality-select', 'ionian');
        noErrors();
    });

    test('Jam : chiffrage des degrés jazz / classique en mineur (grille, panneau d\'analyse, Harmonisation, style, sauvegarde)', async () => {
        const gridLabels = () => page.evaluate(() => [...document.querySelectorAll('#jam-chord-sequence-display .jam-fn-label')].map(e => e.textContent.trim()));
        const popup = () => page.evaluate(() => {
            const p = document.querySelector('.jm-pop [data-conv]') && document.querySelector('.jm-pop [data-conv]').closest('.jm-pop');
            if (!p) return null;
            return { on: [...p.querySelectorAll('[data-conv].is-on')].map(b => b.dataset.conv), labels: [...p.querySelectorAll('.jm-fn-row b')].map(b => b.textContent) };
        });
        // grille enregistrée (donc sans style) : la mineur, Am G F E
        await page.evaluate(() => {
            const g = [[9, 'minTriad'], [7, 'majTriad'], [5, 'majTriad'], [4, 'majTriad']].map(([r, c]) => ({ rootIndex: r, chordId: c, scaleId: 'aeolian', measures: 1 }));
            const saved = JSON.parse(localStorage.getItem('jamSavedGrids') || '{}');
            saved['e2e-andalouse'] = { grid: g, settings: { key: 9, quality: 'aeolian', bpm: 100, timeSignature: '4/4' } };
            localStorage.setItem('jamSavedGrids', JSON.stringify(saved));
            app.jam.loadSavedGrid('e2e-andalouse');
            app.jam.showHarmonicFunctions = true;
            app.jam._editBarOpen = true;
            app.jam.renderGridUI();
        });
        assert.equal(await page.evaluate(() => app.jam.getFnConvention()), 'classic', 'grille sans style : classique par défaut');
        assert.deepEqual(await gridLabels(), ['i', 'VII', 'VI', 'V']);

        // panneau « Fonction tonale » : choix Jazz / Classique, classique sélectionné
        await page.evaluate(() => app.jam.openFunctionEditor(2));
        let p = await popup();
        assert.deepEqual(p.on, ['classic']);
        assert.ok(p.labels.includes('VII') && !p.labels.includes('♭VII'), 'lectures affichées en classique : ' + p.labels.join(' '));
        await page.locator('.jm-pop [data-conv="jazz"]').click();
        p = await popup();
        assert.deepEqual(p.on, ['jazz'], 'le panneau reste ouvert, Jazz sélectionné');
        assert.ok(p.labels.includes('♭VII'));
        assert.deepEqual(await gridLabels(), ['i', '♭VII', '♭VI', 'V'], 'la grille suit');
        assert.equal(await page.evaluate(() => app.jam.collectSettings().fnConvention), 'jazz', 'le choix manuel est enregistré avec la grille');

        // Harmonisation : mêmes chiffrages que la grille
        await page.evaluate(() => app.jam.toggleHarmonyModal());
        const chips = () => page.evaluate(() => [...document.querySelectorAll('#harmony-chords .harmony-chip small')].map(e => e.textContent));
        assert.deepEqual(await chips(), ['i', 'iiø', '♭III', 'iv', 'v', '♭VI', '♭VII']);
        await page.locator('.jm-pop [data-conv="classic"]').click();
        assert.deepEqual(await chips(), ['i', 'iiø', 'III', 'iv', 'v', 'VI', 'VII'], 'le panneau Harmonisation suit le choix');
        assert.equal(await page.evaluate(() => app.jam.collectSettings().fnConvention), undefined, 'revenir au choix par défaut : plus rien d\'enregistré');

        // une lecture choisie en classique est enregistrée en jazz et relue dans la convention en cours
        await page.evaluate(() => { const rows = [...document.querySelectorAll('.jm-pop .jm-fn-row')]; rows.find(r => r.querySelector('b').textContent === 'VII').click(); });
        assert.equal(await page.evaluate(() => app.jam.grid[1].fnLabel), '♭VII', 'enregistré en jazz');
        assert.deepEqual(await gridLabels(), ['i', 'VII', 'VI', 'V']);
        await page.evaluate(() => app.jam.setFnConvention('jazz'));
        assert.deepEqual(await gridLabels(), ['i', '♭VII', '♭VI', 'V']);

        // tout style a le chiffrage classique par défaut et efface le choix manuel ; la grille générée garde sa tonalité mineure
        await page.evaluate(() => { app.jam.closeHarmonyModal(); app.jam.closeFunctionEditor(); app.jam.setFnConvention('classic'); });
        assert.equal(await page.evaluate(() => app.jam.getFnConvention()), 'classic');
        await page.selectOption('#jam-style-select', 'swing');
        assert.equal(await page.evaluate(() => app.jam._fnConvention), null, 'changer de style efface le choix manuel');
        assert.equal(await page.evaluate(() => app.jam.getFnConvention()), 'classic', 'style jazz : classique par défaut aussi');
        await page.selectOption('#jam-style-select', 'baroque');
        assert.equal(await page.evaluate(() => app.jam.getFnConvention()), 'classic', 'style classique : classique par défaut');

        // retour à un état neutre
        await page.evaluate(() => {
            const saved = JSON.parse(localStorage.getItem('jamSavedGrids') || '{}'); delete saved['e2e-andalouse']; localStorage.setItem('jamSavedGrids', JSON.stringify(saved));
            app.jam.showHarmonicFunctions = false; app.jam._editBarOpen = false; app.jam.renderSequenceUI();
        });
        await page.selectOption('#jam-key-select', '0');
        await page.selectOption('#jam-quality-select', 'ionian');
        noErrors();
    });

    test('Jam : musique classique par époque — orchestre Classique, écriture imposée, tempo et mesure, le piano joue dans toutes les signatures', async () => {
        const CASES = [['renaissance', 'c-renaissance', 76, '4/4'], ['chaconne', 'c-chaconne', 72, '3/4'], ['nocturne', 'c-nocturne', 58, '4/4'],
            ['romantique', 'c-romantic', 66, '4/4'], ['impressionnisme', 'c-impression', 60, '4/4'], ['gymnopedie', 'c-satie', 72, '3/4'],
            ['neoclassique', 'c-neoclassic', 126, '4/4'], ['minimalisme', 'c-minimal', 120, '4/4']];
        for (const [style, groove, bpm, meter] of CASES) {
            await page.selectOption('#jam-style-select', style);
            const st = await page.evaluate(() => ({ band: app.jam.bandStyle, groove: app.jam.getEffectiveGroove(), bpm: app.jam.bpm, meter: app.jam.getMeterKey ? app.jam.getMeterKey() : null,
                bars: app.jam.grid.reduce((s, x) => s + (x.measures || 1), 0) }));
            assert.equal(st.band, 'classic', style);
            assert.equal(st.groove, groove, style);
            assert.equal(st.bpm, bpm, style);
            assert.equal(st.meter, meter, style);
            assert.ok(st.bars >= 8, `${style} : ${st.bars} mesures écrites (reprises comprises)`);
        }
        await page.selectOption('#jam-style-select', 'nocturne');
        await page.evaluate(() => {
            app.jam.bpm = 240; window.__pno = 0; window.__era = null;
            const real = app.jam.playPianoHit.bind(app.jam);
            app.jam.playPianoHit = (e, t, b) => { window.__pno++; window.__era = app.jam._bandPhrase && app.jam._bandPhrase.cEra; return real(e, t, b); };
        });
        for (const sig of ['4/4', '3/4', '2/4', '6/8', '12/8']) {
            await page.evaluate((x) => { app.jam.setTimeSignature(x); window.__pno = 0; }, sig);
            await page.click('#jam-play-btn');
            await waitFor(() => window.__pno >= 12, null, 15000).catch(() => {});
            await page.click('#jam-play-btn');
            const heard = await page.evaluate(() => ({ n: window.__pno, era: window.__era }));
            assert.ok(heard.n >= 12, `${sig} : ${heard.n} notes de piano`);
            assert.equal(heard.era, 'c-nocturne', sig);
        }
        // le choix « Classique : minimalisme » du pop-up Orchestre impose l'écriture sans toucher au tempo
        await page.evaluate(() => { app.jam.setTimeSignature('4/4'); app.jam.setBpm(100); app.jam.chooseBandStyle('classic-minimal'); });
        assert.deepEqual(await page.evaluate(() => [app.jam.bandStyle, app.jam.getEffectiveGroove(), app.jam.bpm]), ['classic', 'c-minimal', 100]);
        await page.evaluate(() => { app.jam.playPianoHit = Object.getPrototypeOf(app.jam).playPianoHit.bind(app.jam); });
        noErrors();
    });

    test('Jam : Cumbia — accordéon, basse, guacharaca / llamador / tambora jouent ; 4/4 à 98 ; le curseur « Percus. » les règle', async () => {
        await page.selectOption('#jam-style-select', 'cumbia');
        const st = await page.evaluate(() => ({ band: app.jam.bandStyle, bpm: app.jam.bpm, label: document.getElementById('band-vol-piano-label').textContent,
            perc: document.getElementById('band-vol-drums-label').textContent, btn: document.getElementById('band-btn-label').textContent,
            bars: app.jam.grid.reduce((s, x) => s + (x.measures || 1), 0), first: app.jam.grid[0].chordId }));
        assert.deepEqual(st, { band: 'cumbia', bpm: 98, label: 'Accordéon', perc: 'Percus.', btn: 'Orchestre Cumbia', bars: 16, first: 'majTriad' });
        await page.evaluate(() => {
            app.jam.bpm = 240;
            window.__drums = []; window.__acc = []; window.__bass = [];
            const real = app.jam.playBandDrum.bind(app.jam);
            app.jam.playBandDrum = (e, t) => { window.__drums.push(e.drum); return real(e, t); };
            const ra = app.jam.playAccordionHit.bind(app.jam);
            app.jam.playAccordionHit = (e, t, b) => { window.__acc.push(e.art); return ra(e, t, b); };
            const rb = app.jam.playBassAbs.bind(app.jam);
            app.jam.playBassAbs = (...a) => { window.__bass.push(a[0]); return rb(...a); };
        });
        await page.click('#jam-play-btn');
        // On écoute jusqu'à avoir entendu les accords en contretemps (pas seulement 80 frappes) : sur une machine chargée,
        // les premières mesures peuvent être des mesures de mélodie, où l'accordéon laisse peu de place aux accords.
        await waitFor(() => window.__drums.length >= 80 && window.__acc.includes('pah'), null, 20000).catch(() => {});
        await page.click('#jam-play-btn');
        const heard = await page.evaluate(() => ({ drums: [...new Set(window.__drums)].sort(), acc: [...new Set(window.__acc)].sort(), bass: window.__bass.length }));
        for (const d of ['guacd', 'guacu', 'llam', 'llamo', 'tamb', 'palo']) assert.ok(heard.drums.includes(d), `${d} jamais joué : ${heard.drums.join(' ')}`);
        assert.ok(heard.acc.includes('pah'), 'accords en contretemps (entendu : ' + heard.acc.join(' ') + ')');
        assert.ok(heard.bass > 4, 'la basse joue');
        // toutes les signatures se lancent sans erreur
        for (const sig of ['2/4', '3/4', '6/8', '9/8', '12/8', '4/4']) {
            await page.evaluate((x) => app.jam.setTimeSignature(x), sig);
            await page.click('#jam-play-btn');
            await waitFor(() => /^Mesure/.test(document.getElementById('jam-bar-counter').textContent));
            await page.waitForTimeout(400);
            await page.click('#jam-play-btn');
        }
        await page.selectOption('#jam-style-select', 'swing');
        noErrors();
    });

    test('Jam : Balkans — sevdah (ballade lente) et tsifteteli : tempo, signature, couleur imposée, ligne liée de l\'accordéon ; l\'orchestre ne fuit pas vers un autre orchestre', async () => {
        const info = () => page.evaluate(() => ({ band: app.jam.bandStyle, bpm: app.jam.bpm, groove: app.jam.getEffectiveGroove('balkan'), other: app.jam.getEffectiveGroove('swing'),
            bars: app.jam.grid.reduce((s, x) => s + (x.measures || 1), 0), meter: app.jam.getBeatsPerBar() + (app.jam.isTernary() ? 'T' : '') }));
        await page.selectOption('#jam-style-select', 'balkansevdah');
        assert.deepEqual(await info(), { band: 'balkan', bpm: 60, groove: 'bk-sevdah', other: null, bars: 16, meter: '4' });
        await page.evaluate(() => {
            app.jam.bpm = 200;
            window.__acc = [];
            const ra = app.jam.playAccordionHit.bind(app.jam);
            app.jam.playAccordionHit = (e, t, b) => { window.__acc.push(e.art); return ra(e, t, b); };
        });
        await page.click('#jam-play-btn');
        await waitFor(() => window.__acc.includes('lin'), null, 30000);   // la 1re phrase peut commencer par l'accompagnement seul
        await page.click('#jam-play-btn');
        const arts = await page.evaluate(() => [...new Set(window.__acc)].sort());
        assert.ok(arts.includes('lin'), 'ligne chantée : ' + arts.join(' '));
        // tsifteteli : darbuka maqsum
        await page.selectOption('#jam-style-select', 'balkantsifte');
        assert.deepEqual(await info(), { band: 'balkan', bpm: 100, groove: 'bk-tsifte', other: null, bars: 16, meter: '4' });
        await page.evaluate(() => {
            app.jam.bpm = 240;
            window.__drums = [];
            const real = app.jam.playBandDrum.bind(app.jam);
            app.jam.playBandDrum = (e, t) => { window.__drums.push(e.drum); return real(e, t); };
        });
        await page.click('#jam-play-btn');
        await waitFor(() => window.__drums.length >= 40, null, 20000);
        await page.click('#jam-play-btn');
        const heard = await page.evaluate(() => [...new Set(window.__drums)].sort());
        for (const d of ['dum', 'tek']) assert.ok(heard.includes(d), `${d} jamais joué : ${heard.join(' ')}`);
        // le kolo et l'aksak restent la danse (pas de couleur imposée)
        await page.selectOption('#jam-style-select', 'balkan');
        assert.equal((await info()).groove, null);
        // changer d'orchestre ne garde pas la couleur
        await page.selectOption('#jam-style-select', 'balkansevdah');
        await page.evaluate(() => app.jam.setBandStyle('swing'));
        assert.equal(await page.evaluate(() => app.jam.getEffectiveGroove('swing')), null);
        await page.selectOption('#jam-style-select', 'swing');
        noErrors();
    });

    test('Jam : Balkans — danses aksak (5/8, 7/8, 11/8) : signature, temps inégaux au métronome, percussions ; un autre orchestre suit les mêmes temps', async () => {
        const info = () => page.evaluate(() => ({ band: app.jam.bandStyle, meter: app.jam.getMeterKey(), sel: document.getElementById('jam-timesig-select').value,
            bpb: app.jam.getBeatsPerBar(), swing: app.jam.isBandSwingAvailable(), bars: app.jam.grid.reduce((s, x) => s + (x.measures || 1), 0) }));
        // Temps du métronome pendant la lecture : écarts entre deux temps, en noires (doit suivre les groupes de croches / 2)
        const beatsHeard = async (n) => {
            await page.evaluate(() => {
                window.__clk = []; window.__drums = [];
                app.jam.metronomeEnabled = true;
                if (!window.__akSpy) {   // espions posés une seule fois
                    window.__akSpy = true;
                    const rc = app.jam.playMetronomeClick.bind(app.jam);
                    app.jam.playMetronomeClick = (acc, t, sub) => { if (!sub) window.__clk.push([!!acc, t]); return rc(acc, t, sub); };
                    const rd = app.jam.playBandDrum.bind(app.jam);
                    app.jam.playBandDrum = (e, t) => { window.__drums.push(e.drum); return rd(e, t); };
                }
            });
            await page.click('#jam-play-btn');
            await waitFor((k) => window.__clk.length >= k, n, 30000);
            await page.click('#jam-play-btn');
            return page.evaluate(() => {
                const c = window.__clk, q = 60 / app.jam.bpm;
                const first = c.findIndex(x => x[0]);
                const out = [];
                for (let k = first; k + 1 < c.length; k++) out.push(Math.round((c[k + 1][1] - c[k][1]) / q * 4) / 4);
                return { gaps: out, drums: [...new Set(window.__drums)].sort(), accents: c.slice(first).map(x => x[0]) };
            });
        };
        for (const [style, meter, groups] of [['balkan58', '5/8', [2, 3]], ['balkan78', '7/8', [3, 2, 2]], ['balkan78r', '7/8b', [2, 2, 3]], ['balkan118', '11/8', [2, 2, 3, 2, 2]]]) {
            await page.selectOption('#jam-style-select', style);
            assert.deepEqual(await info(), { band: 'balkan', meter, sel: meter, bpb: groups.length, swing: false, bars: 16 }, style);
            await page.evaluate(() => app.jam.setBpm(200));
            const r = await beatsHeard(groups.length * 3 + 2);
            const want = groups.map(g => g / 2);
            r.gaps.slice(0, groups.length * 2).forEach((gp, k) => assert.equal(gp, want[k % groups.length], `${style} : temps ${k} ${JSON.stringify(r.gaps)}`));
            r.accents.slice(0, groups.length * 2).forEach((a, k) => assert.equal(a, k % groups.length === 0, `${style} : accent ${k}`));
            assert.ok(r.drums.some(d => ['tapan', 'dum'].includes(d)), `${style} : ${r.drums.join(' ')}`);
        }
        // 11/8 joué par l'orchestre Jazz : plan étiré sur les temps inégaux, toujours régulier au métronome
        await page.evaluate(() => app.jam.setBandStyle('swing'));
        const r = await beatsHeard(12);
        assert.deepEqual(r.gaps.slice(0, 5), [1, 1, 1.5, 1, 1]);
        // retour à une signature ordinaire
        await page.selectOption('#jam-style-select', 'swing');
        assert.equal((await info()).meter, '4/4');
        await page.evaluate(() => { app.jam.metronomeEnabled = false; });
        noErrors();
    });

    test('Jam : Flamenco — cajón, palmas et pitos jouent, le curseur « Percus. » les règle ; les autres orchestres Guitare gardent la batterie grisée', async () => {
        const sliders = () => page.evaluate(() => ({ label: document.getElementById('band-vol-drums-label').textContent, drumsOff: document.getElementById('band-vol-drums').disabled, bassOff: document.getElementById('band-vol-bass').disabled }));
        await page.selectOption('#jam-style-select', 'flamencobulerias');
        assert.equal(await page.evaluate(() => app.jam.bandStyle), 'guitar');
        assert.deepEqual(await sliders(), { label: 'Percus.', drumsOff: false, bassOff: true });
        await page.evaluate(() => {
            app.jam.bpm = 240;
            window.__drums = [];
            const real = app.jam.playBandDrum.bind(app.jam);
            app.jam.playBandDrum = (e, t) => { window.__drums.push(e.drum); return real(e, t); };
        });
        await page.click('#jam-play-btn');
        await waitFor(() => window.__drums.length >= 40, null, 20000);
        await page.click('#jam-play-btn');
        const heard = await page.evaluate(() => [...new Set(window.__drums)].sort());
        for (const d of ['cajonb', 'cajont', 'palma', 'golpe']) assert.ok(heard.includes(d), `${d} jamais joué : ${heard.join(' ')}`);
        // orchestre Guitare sans rythme flamenco : batterie grisée comme avant
        await page.evaluate(() => { app.jam._bandGroove = null; app.jam.setBandStyle('guitar'); });
        assert.deepEqual(await sliders(), { label: 'Batterie', drumsOff: true, bassOff: true });
        await page.selectOption('#jam-style-select', 'swing');
        assert.deepEqual(await sliders(), { label: 'Batterie', drumsOff: false, bassOff: false });
        noErrors();
    });

    test('Jam : Salsa — orchestre Cuba en rythme salsa (clave, cáscara, congas, bongos, güiro) ; le rythme ne fuit pas vers l\'orchestre Brasil', async () => {
        await page.selectOption('#jam-style-select', 'salsa');
        assert.equal(await page.evaluate(() => app.jam.bandStyle), 'cuba');
        assert.equal(await page.evaluate(() => app.jam.getEffectiveGroove()), 'salsa');
        assert.equal(await page.evaluate(() => app.jam.bpm), 180);
        assert.equal(await page.evaluate(() => app.jam.getBeatsPerBar()), 4);
        await page.evaluate(() => {
            app.jam.bpm = 240;
            window.__drums = [];
            const real = app.jam.playBandDrum.bind(app.jam);
            app.jam.playBandDrum = (e, t) => { window.__drums.push(e.drum); return real(e, t); };
        });
        await page.click('#jam-play-btn');
        await waitFor(() => window.__drums.length >= 120, null, 25000);
        await page.click('#jam-play-btn');
        const heard = await page.evaluate(() => [...new Set(window.__drums)].sort());
        for (const d of ['clave', 'shell', 'slap', 'conga2', 'bongol', 'guiro']) assert.ok(heard.includes(d), `${d} jamais joué : ${heard.join(' ')}`);
        // autre orchestre : le rythme salsa ne fuit pas
        await page.evaluate(() => app.jam.setBandStyle('latin'));
        assert.equal(await page.evaluate(() => app.jam.getEffectiveGroove()), null);
        await page.selectOption('#jam-style-select', 'swing');
        noErrors();
    });

    test('Jam : styles Rock — orchestre Pop-Rock avec rythme rock, tempo, curseurs guitare / orgue / cordes, kit rock, nappes ; le rythme ne fuit pas', async () => {
        const rows = () => page.evaluate(() => ['rguitar', 'organ', 'strings'].map(k => !document.getElementById('band-row-rk-' + k).classList.contains('hidden')));
        await page.selectOption('#jam-style-select', 'hardrock');
        assert.equal(await page.evaluate(() => app.jam.bandStyle), 'pop');
        assert.equal(await page.evaluate(() => app.jam.getEffectiveGroove()), 'r-hard');
        assert.equal(await page.evaluate(() => app.jam.bpm), 132);
        assert.equal(await page.evaluate(() => app.jam.mainKey), 4);
        assert.equal(await page.evaluate(() => document.getElementById('band-btn-label').textContent), 'Orchestre Hard rock');
        assert.equal(await page.evaluate(() => document.getElementById('band-formation-select').value), 'pop');
        assert.equal(await page.evaluate(() => document.getElementById('band-groove-select').value), 'r-hard');
        assert.deepEqual(await rows(), [true, true, true]);
        await page.evaluate(() => {
            app.jam.bpm = 240;
            window.__drums = []; window.__insts = [];
            const rd = app.jam.playBandDrum.bind(app.jam);
            app.jam.playBandDrum = (e, t) => { window.__drums.push(e.drum); return rd(e, t); };
            const rr = app.jam.playRockHit.bind(app.jam);
            app.jam.playRockHit = (e, t, b) => { window.__insts.push(e.inst || 'piano'); return rr(e, t, b); };
        });
        await page.click('#jam-play-btn');
        await waitFor(() => window.__drums.length >= 120, null, 25000);
        await page.click('#jam-play-btn');
        const heard = await page.evaluate(() => ({ d: [...new Set(window.__drums)].sort(), i: [...new Set(window.__insts)].sort() }));
        for (const d of ['rkick', 'rsnare']) assert.ok(heard.d.includes(d), `${d} jamais joué : ${heard.d.join(' ')}`);
        assert.ok(!heard.d.includes('tom1') && !heard.d.includes('snare'), 'anciens sons de boîte à rythmes : ' + heard.d.join(' '));
        assert.ok(heard.i.includes('gtr'), 'guitare jamais jouée : ' + heard.i.join(' '));
        // le menu Orchestre : un autre rythme rock change le tempo, « Pop-Rock » efface le rythme, un autre orchestre ne le garde pas
        await page.evaluate(() => app.jam.chooseBandStyle('bluesrock'));
        assert.equal(await page.evaluate(() => app.jam.getEffectiveGroove()), 'r-blues');
        assert.equal(await page.evaluate(() => app.jam.bpm), 100);
        assert.equal(await page.evaluate(() => Math.round(app.jam.getBandSwing() * 1000)), 667);   // shuffle : le swing du rythme
        await page.evaluate(() => app.jam.chooseBandStyle('rockroll'));
        assert.equal(await page.evaluate(() => Math.round(app.jam.getBandSwing() * 100)), 62);
        await page.evaluate(() => app.jam.chooseBandStyle('pop'));
        assert.equal(await page.evaluate(() => app.jam.getEffectiveGroove()), null);
        assert.equal(await page.evaluate(() => app.jam.getBandSwing()), 0.5);
        assert.equal(await page.evaluate(() => document.getElementById('band-btn-label').textContent), 'Orchestre Pop-Rock');
        assert.deepEqual(await rows(), [true, true, true]);
        await page.evaluate(() => app.jam.chooseBandStyle('punk'));
        await page.evaluate(() => app.jam.setBandStyle('latin'));
        assert.equal(await page.evaluate(() => app.jam.getEffectiveGroove()), null);
        assert.deepEqual(await rows(), [false, false, false]);
        // les curseurs règlent les bus
        await page.evaluate(() => { app.jam.chooseBandStyle('rockclassic'); app.jam.ensureBandAudio(); app.jam.setBandVolume('organ', 20); });
        assert.equal(await page.evaluate(() => Math.round(app.jam.bandVolumes.organ * 100)), 20);
        await page.selectOption('#jam-style-select', 'swing');
        noErrors();
    });

    test('Jam : pop-up Orchestre en deux listes — Formation et Rythme', async () => {
        const st = () => page.evaluate(() => {
            const gs = document.getElementById('band-groove-select');
            return { band: app.jam.bandStyle, groove: app.jam.getEffectiveGroove(), bpm: app.jam.bpm, meter: app.jam.getMeterKey(),
                formation: document.getElementById('band-formation-select').value, rythme: gs.value, disabled: gs.disabled,
                options: [...gs.options].map(o => o.value), btn: document.getElementById('band-btn-label').textContent };
        });
        await page.selectOption('#jam-style-select', 'valsejazz');   // 3/4, 168, orchestre Jazz
        await page.evaluate(() => app.jam.openBandModal());
        let s = await st();
        assert.equal(s.formation, 'swing');
        assert.ok(s.disabled, 'Jazz : pas de rythme à choisir');
        // Formation Classique : piano seul, rythme Auto ; le baroque est maintenant proposé
        await page.selectOption('#band-formation-select', 'classic');
        s = await st();
        assert.deepEqual([s.band, s.groove, s.rythme, s.disabled, s.bpm, s.meter], ['classic', null, '', false, 168, '3/4']);
        assert.deepEqual(s.options, ['', 'c-baroque', 'c-renaissance', 'c-chaconne', 'c-nocturne', 'c-romantic', 'c-impression', 'c-satie', 'c-neoclassic', 'c-minimal']);
        await page.selectOption('#band-groove-select', 'c-baroque');
        s = await st();
        assert.deepEqual([s.groove, s.bpm, s.meter], ['c-baroque', 168, '3/4'], 'le baroque ne touche ni au tempo ni à la mesure');
        await page.selectOption('#band-groove-select', '');
        assert.equal((await st()).groove, null, '« Auto » efface le rythme');
        // Un rythme qui pose son tempo et sa mesure : Cuba, son montuno (4/4, 104)
        await page.selectOption('#band-formation-select', 'cuba');
        await page.selectOption('#band-groove-select', 'cu-son');
        s = await st();
        assert.deepEqual([s.band, s.groove, s.bpm, s.meter, s.btn], ['cuba', 'cu-son', 104, '4/4', 'Orchestre Son montuno']);
        // Choisir de nouveau la même formation ne perd pas le rythme
        await page.selectOption('#band-formation-select', 'cuba');
        assert.equal((await st()).groove, 'cu-son');
        // Balkans : sevdah et tsifteteli, autrefois réservés aux styles de grille
        await page.selectOption('#band-formation-select', 'balkan');
        s = await st();
        assert.deepEqual(s.options, ['', 'bk-sevdah', 'bk-tsifte']);
        await page.selectOption('#band-groove-select', 'bk-sevdah');
        assert.equal((await st()).groove, 'bk-sevdah');
        // Afrique : pas d'« Auto », le highlife est affiché
        await page.selectOption('#band-formation-select', 'africa');
        s = await st();
        assert.deepEqual([s.band, s.rythme, s.options[0]], ['africa', 'af-highlife', 'af-afrobeat']);
        // Un style de grille met les deux listes à jour
        await page.selectOption('#jam-style-select', 'flamencosolea');
        s = await st();
        assert.deepEqual([s.formation, s.rythme], ['guitar', 'f-solea']);
        await page.evaluate(() => app.jam.closeBandModal());
        await page.selectOption('#jam-style-select', 'swing');
        noErrors();
    });

    test('Jam : pop-up Orchestre — instruments des pupitres Harmonie et Basse (timbre seulement), enregistrés avec la grille', async () => {
        const st = () => page.evaluate(() => {
            const sel = (id) => { const s = document.getElementById(id); return { value: s.value, disabled: s.disabled, first: s.options[0].textContent, n: s.options.length }; };
            return { h: sel('band-inst-harmony'), b: sel('band-inst-bass'),
                labels: ['band-vol-piano-label', 'band-vol-bass-label'].map(id => document.getElementById(id).textContent), choices: JSON.parse(JSON.stringify(app.jam.bandInstruments)) };
        });
        await page.selectOption('#jam-style-select', 'swing');
        await page.evaluate(() => { app.jam.bandInstruments = {}; app.jam.openBandModal(); });
        let s = await st();
        assert.deepEqual([s.h.value, s.h.first, s.b.value, s.b.first], ['', 'Auto : piano', '', 'Auto : contrebasse']);
        // Jazz : orgue à l'harmonie, basse électrique ; le curseur prend le nom de l'instrument
        await page.selectOption('#band-inst-harmony', 'organ');
        await page.selectOption('#band-inst-bass', 'electric');
        s = await st();
        assert.deepEqual(s.choices, { swing: { harmony: 'organ', bass: 'electric' } });
        assert.deepEqual(s.labels, ['Orgue', 'Basse']);
        // Les frappes d'harmonie vont à l'orgue (synthétisé), pas au piano
        const played = await page.evaluate(() => {
            app.jam.ensureBandAudio();
            const org = app.jam._harmonyInst('organ');
            let n = 0; const orig = org.play; org.play = function () { n++; return orig.apply(this, arguments); };
            app.jam.playPianoHit({ pos: 0, dur: 1, vel: 0.7, rootIndex: 0, intervals: [0, 4, 7, 11] }, app.audioCtx.currentTime + 0.05, 0.5);
            org.play = orig; return n;
        });
        assert.ok(played >= 3, `notes jouées par l'orgue : ${played}`);
        // Le choix est propre à chaque formation : les Balkans gardent leur accordéon
        await page.selectOption('#band-formation-select', 'balkan');
        s = await st();
        assert.deepEqual([s.h.value, s.h.first, s.labels[0]], ['', 'Auto : accordéon', 'Accordéon']);
        // Sections : pupitre Harmonie non réglable (Brass band) ; formations sans basse (Guitare)
        await page.selectOption('#band-formation-select', 'brass');
        s = await st();
        assert.deepEqual([s.h.disabled, s.h.first, s.b.disabled, s.b.first], [true, '—', false, 'Auto : tuba']);
        await page.selectOption('#band-formation-select', 'guitar');
        assert.equal((await st()).b.disabled, true);
        // Retour au Jazz : le choix est toujours là ; enregistré avec la grille et relu
        await page.selectOption('#band-formation-select', 'swing');
        s = await st();
        assert.deepEqual([s.h.value, s.b.value], ['organ', 'electric']);
        const saved = await page.evaluate(() => app.jam.collectSettings().orchestration.instruments);
        assert.deepEqual(saved, { swing: { harmony: 'organ', bass: 'electric' } });
        await page.selectOption('#band-inst-harmony', '');
        await page.selectOption('#band-inst-bass', '');
        assert.deepEqual((await st()).choices, {});
        assert.deepEqual((await st()).labels, ['Piano', 'Basse']);
        await page.evaluate((ins) => app.jam.applyImportedSettings({ orchestration: { style: 'swing', instruments: ins } }), saved);
        s = await st();
        assert.deepEqual([s.h.value, s.b.value, s.labels[0]], ['organ', 'electric', 'Orgue']);
        await page.evaluate(() => { app.jam.chooseBandInstrument('harmony', ''); app.jam.chooseBandInstrument('bass', ''); app.jam.closeBandModal(); });
        noErrors();
    });

    test('Jam : Mes orchestres — enregistrer, recharger (son seulement), le style le remplace, exporter, importer, supprimer', async () => {
        const st = () => page.evaluate(() => ({ band: app.jam.bandStyle, groove: app.jam.getEffectiveGroove(), bpm: app.jam.bpm, meter: app.jam.getMeterKey(),
            harm: document.getElementById('band-inst-harmony').value, piano: Math.round(app.jam.bandVolumes.piano * 100),
            btn: document.getElementById('band-btn-label').textContent, sel: document.getElementById('band-preset-select').value,
            names: [...document.getElementById('band-preset-select').options].map(o => o.value).filter(Boolean),
            del: document.getElementById('band-preset-delete').disabled }));
        const answer = (text) => page.once('dialog', d => d.accept(text));
        await page.evaluate(() => localStorage.removeItem(BP_STORAGE_KEY));
        await page.selectOption('#jam-style-select', 'swing');   // 4/4, 140
        await page.evaluate(() => app.jam.openBandModal());
        assert.equal(await page.evaluate(() => document.getElementById('band-presets').open), false, 'sous-menu replié par défaut');
        await page.click('#band-presets > summary');
        let s = await st();
        assert.deepEqual([s.names, s.del], [[], true]);
        // Un son : Cuba, son montuno (pose 4/4 et 104), orgue à l'harmonie, piano à 30 %
        await page.selectOption('#band-formation-select', 'cuba');
        await page.selectOption('#band-groove-select', 'cu-son');
        await page.selectOption('#band-inst-harmony', 'organ');
        await page.evaluate(() => app.jam.setBandVolume('piano', 30));
        answer('Mon   son ');
        await page.click('button[aria-label="Enregistrer l\'orchestre"]');
        s = await st();
        assert.deepEqual([s.names, s.sel, s.btn, s.del], [['Mon son'], 'Mon son', 'Orchestre Mon son', false]);
        assert.equal(await page.evaluate(() => document.getElementById('band-preset-summary').textContent), ' · Mon son');
        // Un style de grille le remplace (choix fait) ; tempo et mesure du style
        await page.selectOption('#jam-style-select', 'valsejazz');
        s = await st();
        assert.deepEqual([s.band, s.groove, s.sel, s.btn, s.bpm, s.meter], ['swing', null, '', 'Orchestre Jazz', 168, '3/4']);
        // Recharger : le son revient, le tempo et la mesure de la grille ne bougent pas
        await page.evaluate(() => app.jam.setBandVolume('piano', 80));
        await page.selectOption('#band-preset-select', 'Mon son');
        s = await st();
        assert.deepEqual([s.band, s.groove, s.harm, s.piano, s.bpm, s.meter, s.btn], ['cuba', 'cu-son', 'organ', 30, 168, '3/4', 'Orchestre Mon son']);
        // Un autre choix de formation quitte l'orchestre personnalisé (le nom disparaît du bouton)
        await page.selectOption('#band-formation-select', 'pop');
        s = await st();
        assert.deepEqual([s.sel, s.btn], ['', 'Orchestre Pop-Rock']);
        // Export : un fichier d'orchestres ; import du même fichier : rien de neuf ; un nom déjà pris avec un autre son : renommé
        const file = await page.evaluate(() => bandPresetsFile(app.jam.getBandPresets()));
        assert.deepEqual(Object.keys(file.orchestres), ['Mon son']);
        const imp = async (data) => { const d = new Promise(r => page.once('dialog', x => { r(x.message()); x.accept(); }));
            await page.setInputFiles('#band-preset-file', { name: 'mes-orchestres.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) }); return d; };
        assert.match(await imp(file), /déjà là/);
        file.orchestres['Mon son'].band = 'balkan';
        file.orchestres['Fanfare'] = { band: 'brass', groove: 'b-chorale' };
        assert.match(await imp(file), /2 orchestres importés : Mon son \(2\), Fanfare/);
        assert.match(await imp({ grid: [] }), /ne contient pas d'orchestres/);
        s = await st();
        assert.deepEqual(s.names, ['Mon son', 'Mon son (2)', 'Fanfare']);
        // Supprimer l'orchestre chargé
        await page.selectOption('#band-preset-select', 'Fanfare');
        // Export de l'orchestre choisi : fichier à son nom, avec lui seul
        const dl = page.waitForEvent('download');
        await page.click('button[aria-label="Exporter mes orchestres"]');
        const download = await dl;
        assert.equal(download.suggestedFilename(), 'Fanfare.json');
        const content = JSON.parse(require('node:fs').readFileSync(await download.path(), 'utf8'));
        assert.deepEqual(Object.keys(content.orchestres), ['Fanfare']);
        assert.deepEqual([(await st()).band, (await st()).groove], ['brass', 'b-chorale']);
        page.once('dialog', d => d.accept());
        await page.click('#band-preset-delete');
        s = await st();
        assert.deepEqual([s.names, s.sel, s.btn], [['Mon son', 'Mon son (2)'], '', 'Orchestre Brass']);
        await page.evaluate(() => { localStorage.removeItem(BP_STORAGE_KEY); app.jam.bandInstruments = {}; app.jam.setBandVolume('piano', 50); app.jam.closeBandModal(); });
        await page.selectOption('#jam-style-select', 'swing');
        noErrors();
    });

    test('Jam : un nom libre de partie (« Pont ») s\'affiche en entier dans son cadre, au-dessus de la ligne', async () => {
        await page.selectOption('#jam-style-select', 'swing');
        const box = await page.evaluate(() => {
            app.jam.grid[2].partStart = 'Pont';
            app.jam.renderSequenceUI();
            const bn = document.querySelector('#jam-chord-sequence-display .jam-part-banner');
            const r = bn.getBoundingClientRect();
            return { text: bn.textContent, h: r.height };
        });
        assert.equal(box.text, 'Pont');
        assert.ok(box.h >= 18, `cadre écrasé : ${box.h} px de haut`);
        await page.selectOption('#jam-style-select', 'swing');
        noErrors();
    });

    test('Jam : mode édition, sélection d\'une plage et lecture de cette plage', async () => {
        await page.selectOption('#jam-style-select', 'blues');
        await page.evaluate(() => {
            app.jam._editBarOpen = true;
            app.jam.renderSequenceUI();
            app.jam._sel = { from: 2, to: 3 };
            app.jam.renderSequenceUI();
        });
        const selected = await page.evaluate(() => document.querySelectorAll('#jam-chord-sequence-display .jam-cell[data-measure-number]').length);
        assert.ok(selected >= 4);
        await page.evaluate(() => { app.jam.bpm = 240; app.jam.loopEnabled = false; });
        await page.click('#jam-play-btn');
        await waitFor(() => app.jam.isPlaying === false, null, 20000);   // sans boucle, la plage se termine et la jam s'arrête
        await page.evaluate(() => { app.jam._sel = null; app.jam._editBarOpen = false; app.jam.renderSequenceUI(); });
        noErrors();
    });

    test('Jam : la fenêtre « Sauvegardes » se ferme au clic en dehors (pas au clic dedans ni sur son bouton)', async () => {
        const open = () => page.evaluate(() => !document.getElementById('saved-grids-modal').classList.contains('hidden'));
        await page.click('#jam-saved-grids-wrapper button');
        assert.equal(await open(), true, 'le bouton ouvre la fenêtre');
        await page.click('#saved-grids-modal-head');
        assert.equal(await open(), true, 'un clic dans la fenêtre la laisse ouverte');
        await page.click('#jam-chord-card', { position: { x: 300, y: 5 } });
        assert.equal(await open(), false, 'un clic ailleurs la ferme');
        await page.click('#jam-saved-grids-wrapper button');
        assert.equal(await open(), true);
        await page.click('#jam-saved-grids-wrapper button');
        assert.equal(await open(), false, 'le bouton la referme (sans la rouvrir aussitôt)');
        noErrors();
    });

    test('Jam : Sauvegardes — recherche, dossiers et copie de sécurité de toutes les grilles', async () => {
        const keep = await page.evaluate(() => [localStorage.getItem('jamSavedGrids'), localStorage.getItem('jamSavedGridFolders')]);
        await page.evaluate(() => {
            const s = {};
            ['Estate', 'Blue Bossa', 'Été indien', 'Solar'].forEach((n, i) => { s[n] = { grid: [{ rootIndex: i, chordId: 'maj7', measures: 1 }], settings: { key: i, bpm: 120 } }; });
            s['Estate'].folder = 'Bossa'; s['Solar'].folder = 'Jazz';
            localStorage.setItem('jamSavedGrids', JSON.stringify(s));
            localStorage.setItem('jamSavedGridFolders', JSON.stringify(['Vide']));
            localStorage.removeItem('jamSavedFoldersCollapsed');
            app.jam._sgQuery = '';
            app.jam.openSavedGridsMenu();
        });
        const rows = () => page.$$eval('#jam-saved-grids-dropdown .sg-row', r => r.map(x => x.dataset.sgName));
        const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('jamSavedGrids')));
        assert.deepEqual(await rows(), ['Blue Bossa', 'Été indien', 'Estate', 'Solar'], 'sans dossier, puis dossiers triés');
        await page.fill('#saved-grids-search', 'ete');
        assert.deepEqual(await rows(), ['Été indien'], 'recherche sans accents');
        await page.fill('#saved-grids-search', 'bossa');
        assert.deepEqual(await rows(), ['Blue Bossa', 'Estate'], 'le nom du dossier compte aussi');
        await page.fill('#saved-grids-search', '');
        // ranger avec le bouton dossier
        await page.click('.sg-row[data-sg-name="Blue Bossa"] [data-sg-act="move"]');
        await page.click('.sg-move [data-sg-folder="Bossa"]');
        assert.equal((await stored())['Blue Bossa'].folder, 'Bossa');
        // une grille réenregistrée garde son dossier
        await page.evaluate(() => { app.jam.loadSavedGrid('Estate'); app.jam.updateSavedGrid(); });
        assert.equal((await stored())['Estate'].folder, 'Bossa');
        // copie de sécurité : tout exporter, tout effacer, restaurer (deux fois : aucun doublon)
        page.on('dialog', d => d.accept());
        const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#saved-grids-modal .sg-backup-btns button:first-child')]);
        assert.match(dl.suggestedFilename(), /^chord-scales-sauvegardes-\d{4}-\d{2}-\d{2}\.json$/);
        const file = await dl.path();
        await page.evaluate(() => { localStorage.removeItem('jamSavedGrids'); localStorage.removeItem('jamSavedGridFolders'); });
        await page.setInputFiles('#jam-backup-file', file);
        await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('jamSavedGrids') || '{}')).length === 4);
        await page.setInputFiles('#jam-import-file', file); // le bouton « Importer » reconnaît aussi une copie de sécurité
        await page.waitForTimeout(300);
        const back = await stored();
        assert.deepEqual(Object.keys(back).sort(), ['Blue Bossa', 'Estate', 'Solar', 'Été indien']);
        assert.equal(back['Solar'].folder, 'Jazz');
        assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('jamSavedGridFolders'))), ['Bossa', 'Jazz', 'Vide'], 'les dossiers vides sont gardés');
        page.removeAllListeners('dialog');
        await page.evaluate((k) => {
            app.jam.closeSavedGridsMenu();
            if (k[0] === null) localStorage.removeItem('jamSavedGrids'); else localStorage.setItem('jamSavedGrids', k[0]);
            if (k[1] === null) localStorage.removeItem('jamSavedGridFolders'); else localStorage.setItem('jamSavedGridFolders', k[1]);
            app.jam.loadedGridName = null; app.jam.updateLoadedGridNameDisplay();
        }, keep);
        noErrors();
    });

    test('Jam : synchronisation des sauvegardes avec GitHub (simulé) et avec un fichier', async () => {
        const TOKEN = 'github_pat_' + 'E'.repeat(40);
        const gh = { file: null, sha: null, n: 0 };
        await page.route('https://api.github.com/**', (route) => {
            const req = route.request(), url = req.url();
            const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,PUT,OPTIONS' };
            if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
            const j = (st, b) => route.fulfill({ status: st, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
            if (req.headers().authorization !== `Bearer ${TOKEN}`) return j(401, {});
            if (url === 'https://api.github.com/repos/moi/donnees') return j(200, {});
            if (req.method() === 'GET') return gh.file ? j(200, { type: 'file', sha: gh.sha, encoding: 'base64', content: Buffer.from(gh.file).toString('base64') }) : j(404, {});
            const b = JSON.parse(req.postData());
            if ((b.sha || null) !== gh.sha) return j(409, {});
            gh.file = Buffer.from(b.content, 'base64').toString('utf8'); gh.sha = 's' + (++gh.n);
            return j(200, { content: { sha: gh.sha } });
        });
        const keep = await page.evaluate(() => ['jamSavedGrids', 'jamSavedGridFolders', 'jamSyncMeta', 'jamSyncGithub'].map(k => localStorage.getItem(k)));
        const names = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jamSavedGrids') || '{}')).sort());
        await page.evaluate(() => {
            localStorage.setItem('jamSavedGrids', JSON.stringify({ Estate: { grid: [{ rootIndex: 1, chordId: 'maj7', measures: 1 }], settings: { key: 1 }, folder: 'Bossa' } }));
            localStorage.removeItem('jamSyncMeta'); localStorage.removeItem('jamSyncGithub');
            app.jam.openSavedGridsMenu();
            document.getElementById('saved-grids-sync').open = true;
        });
        const dialogs = [];
        const onDialog = (d) => { dialogs.push(d.message()); d.accept(); };
        page.on('dialog', onDialog);
        // activation : le fichier est créé dans le dépôt
        await page.fill('#sync-gh-repo', 'moi/donnees');
        await page.fill('#sync-gh-token', TOKEN);
        await page.click('#sync-gh-off .sg-btn-go');
        await page.waitForFunction(() => !!app.jam.getGithubSync() && !app.jam._syncBusy);
        assert.deepEqual(JSON.parse(gh.file).grids.map(g => g.name), ['Estate']);
        assert.equal(await page.evaluate(() => document.getElementById('sync-gh-off').offsetParent === null), true, 'formulaire masqué une fois activé');
        // un autre appareil ajoute « Solar » et supprime « Estate » : reçu à la synchronisation suivante
        const other = JSON.parse(gh.file);
        other.grids = [{ name: 'Solar', grid: [{ rootIndex: 2, chordId: 'maj7', measures: 1 }], settings: { key: 2 }, savedAt: Date.now() + 1000 }];
        other.deleted = { Estate: Date.now() + 1000 };
        gh.file = JSON.stringify(other); gh.sha = 'autre';
        await page.evaluate(() => app.jam.syncNow());
        assert.deepEqual(await names(), ['Solar']);
        // un changement ici part tout seul (après un court délai)
        await page.evaluate(() => app.jam.moveSavedGrid('Solar', 'Jazz'));
        await page.waitForFunction(() => app.jam._syncState && app.jam._syncState.state === 'ok' && !app.jam._syncBusy, null, { timeout: 8000 });
        await page.waitForTimeout(2200);
        assert.equal(JSON.parse(gh.file).grids[0].folder, 'Jazz');
        // jeton refusé : réglage non gardé
        await page.evaluate(() => { localStorage.removeItem('jamSyncGithub'); app.jam._renderSyncUI(); });
        await page.fill('#sync-gh-repo', 'moi/donnees');
        await page.fill('#sync-gh-token', 'github_pat_' + 'X'.repeat(40));
        await page.click('#sync-gh-off .sg-btn-go');
        await page.waitForFunction(() => !app.jam._syncBusy);
        await page.waitForTimeout(200);
        assert.equal(await page.evaluate(() => !!app.jam.getGithubSync()), false);
        assert.match(dialogs[dialogs.length - 1], /jeton refusé/);
        // avec un fichier : lire (fusion) puis enregistrer
        const tmp = require('node:path').join(require('node:os').tmpdir(), 'cs-synchro-e2e.json');
        require('node:fs').writeFileSync(tmp, gh.file.replace('"Solar"', '"Blues"'));
        await page.setInputFiles('#jam-sync-file', tmp);
        await page.waitForFunction(() => /lu :/.test(document.getElementById('saved-grids-sync-file-info').textContent));
        assert.deepEqual(await names(), ['Blues', 'Solar']);
        const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#sync-file-save')]);
        assert.equal(dl.suggestedFilename(), 'cs-synchro-e2e.json');
        page.off('dialog', onDialog);
        await page.unroute('https://api.github.com/**');
        await page.evaluate((k) => {
            ['jamSavedGrids', 'jamSavedGridFolders', 'jamSyncMeta', 'jamSyncGithub'].forEach((key, i) => { if (k[i] === null) localStorage.removeItem(key); else localStorage.setItem(key, k[i]); });
            app.jam._fileSync = null; app.jam._syncState = null; app.jam._renderSyncUI();
            document.getElementById('saved-grids-sync').open = false;
            app.jam.closeSavedGridsMenu();
            app.jam.loadedGridName = null; app.jam.updateLoadedGridNameDisplay();
        }, keep);
        noErrors();
    });

    test('Jam : disquette à côté du titre (visible avec un titre, bleue si modifié, sauvegarde au clic)', async () => {
        const btn = () => page.evaluate(() => {
            const b = document.getElementById('jam-save-grid-btn');
            return { hidden: b.classList.contains('hidden'), dirty: b.classList.contains('is-dirty'), flash: b.classList.contains('just-saved') };
        });
        const stored = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jamSavedGrids') || '{}')));
        await page.evaluate(() => { localStorage.removeItem('jamSavedGrids'); app.jam._savedSigs = {}; });
        await page.selectOption('#jam-style-select', 'blues');
        assert.equal((await btn()).hidden, true, 'sans titre : pas de disquette');

        // le titre se saisit en mode édition ; l'icône apparaît dès qu'il est rempli, avant même de valider
        await page.evaluate(() => app.jam.toggleEditBar());
        await page.fill('#jam-grid-title-input', 'e2e-disquette');
        assert.deepEqual(await btn(), { hidden: false, dirty: true, flash: false });

        // clic : sauvegarde (le champ garde le focus), signe visuel, puis retour au blanc sur gris
        await page.click('#jam-save-grid-btn');
        assert.deepEqual(await stored(), ['e2e-disquette']);
        let b = await btn();
        assert.equal(b.dirty, false); assert.equal(b.flash, true, 'coche de confirmation');
        await page.waitForTimeout(1500);
        assert.deepEqual(await btn(), { hidden: false, dirty: false, flash: false });
        await page.waitForTimeout(1300); // aucune dérive : la grille sauvegardée reste « propre »
        assert.equal((await btn()).dirty, false);

        // modification de la grille -> bleue ; annuler -> grise ; rétablir -> bleue ; clic -> grise
        await page.evaluate(() => { app.jam.withUndo(() => { app.jam.grid[0].rootIndex = (app.jam.grid[0].rootIndex + 1) % 12; }); app.jam.renderGridUI(); });
        assert.equal((await btn()).dirty, true);
        await page.evaluate(() => app.jam.undo());
        assert.equal((await btn()).dirty, false, 'annuler ramène à la version sauvegardée');
        await page.evaluate(() => app.jam.redo());
        assert.equal((await btn()).dirty, true);
        await page.click('#jam-save-grid-btn');
        assert.equal((await btn()).dirty, false);
        const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('jamSavedGrids'))['e2e-disquette'].grid[0].rootIndex);
        assert.equal(saved, await page.evaluate(() => app.jam.grid[0].rootIndex), 'la modification est bien enregistrée');

        // un réglage enregistré avec la grille (tempo) compte aussi
        await page.evaluate(() => app.jam.setBpm(app.jam.bpm + 7));
        await waitFor(() => document.getElementById('jam-save-grid-btn').classList.contains('is-dirty'), null, 3000);
        await page.click('#jam-save-grid-btn');
        assert.equal((await btn()).dirty, false);

        // renommer pendant la saisie puis cliquer : la sauvegarde est renommée et à jour
        await page.fill('#jam-grid-title-input', 'e2e-disquette-2');
        assert.equal((await btn()).dirty, true);
        await page.click('#jam-save-grid-btn');
        assert.deepEqual(await stored(), ['e2e-disquette-2']);
        assert.equal((await btn()).dirty, false);

        // charger une sauvegarde : propre ; effacer la grille : plus d'icône
        await page.evaluate(() => { app.jam.loadSavedGrid('e2e-disquette-2'); });
        await page.waitForTimeout(1300);
        assert.equal((await btn()).dirty, false, 'grille tout juste chargée : propre');
        await page.evaluate(() => { document.activeElement && document.activeElement.blur(); app.jam.clearGrid(); });
        assert.equal((await btn()).hidden, true);
        await page.evaluate(() => { localStorage.removeItem('jamSavedGrids'); app.jam._savedSigs = {}; app.jam.undoStack = []; app.jam.redoStack = []; app.jam.updateUndoButtons(); app.jam.toggleEditBar(); });
        await page.selectOption('#jam-style-select', 'swing');
        noErrors();
    });

    test('poignée du panneau du bas dans les onglets de gammes : agrandit, revient, réglage séparé des annotations, absente pendant la jam', async () => {
        const p2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
        await p2.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
        await p2.route('**/app/vendor/**', (r) => r.abort());
        await p2.addInitScript(FAKE_SOUNDFONT);
        await p2.addInitScript(FAKE_VEXFLOW);
        await p2.goto(`${base}/index.html`, { waitUntil: 'load' });
        await p2.waitForFunction(() => typeof app !== 'undefined' && app.jam);
        const grip = p2.locator('.jam-annot-resize-grip');
        const visH = () => p2.evaluate(() => document.getElementById('jam-scale-visualizer').getBoundingClientRect().height);
        await p2.evaluate(() => app.jam.setVisMode('staff'));
        await p2.waitForTimeout(150);
        const h0 = await visH();
        const b = await grip.boundingBox();
        await p2.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
        await p2.mouse.down();
        await p2.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 100, { steps: 4 });
        await p2.mouse.up();
        assert.ok(await visH() >= h0 + 55, 'le panneau a grandi');
        const h1 = await visH();
        for (const m of ['intervals', 'notes', 'letters']) {
            await p2.evaluate((v) => app.jam.setVisMode(v), m);
            await p2.waitForTimeout(80);
            assert.ok(await grip.isVisible(), m);
            assert.ok(Math.abs(await visH() - h1) <= 1, `${m} : même hauteur`);
        }
        const st = await p2.evaluate(() => [localStorage.getItem('jamScalesPull'), localStorage.getItem('jamAnnotPull')]);
        assert.ok(Number(st[0]) > 0);
        assert.equal(st[1], null);
        await p2.evaluate(() => app.jam.togglePlay());
        await p2.waitForTimeout(200);
        assert.equal(await grip.isVisible(), false);
        await p2.evaluate(() => app.jam.stop());
        await p2.waitForTimeout(150);
        assert.ok(Math.abs(await visH() - h1) <= 1, 'position retrouvée à l\'arrêt');
        await grip.dblclick();
        assert.ok(Math.abs(await visH() - h0) <= 1, 'double-clic : position normale');
        await p2.close();
    });
});
