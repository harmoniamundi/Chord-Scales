// Tests des opérations d'édition de grille (grid/edit-ops.js). Lancer : node --test
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const E = require('./edit-ops.js');
const F = require('./grid-format.js');
const { flatMeasureList } = require('./play-order.js');
const T = require('../theory.js');
const { buildStyleTemplate, STYLE_BUILDERS } = require('../styles/style-builders.js');
const G = require('./generation.js');

const st = (rootIndex, chordId, measures = 1, extra = {}) => ({ rootIndex, chordId, scaleId: 'ionian', measures, ...extra });
const total = (g) => g.reduce((s, x) => s + x.measures, 0);
const roots = (g) => flatMeasureList(g).map(m => m.rootIndex);
const clone = (x) => JSON.parse(JSON.stringify(x));
const findChordObj = (id) => T.lookupChord(id) || T.chordTypes.maj[0];
const styleGrid = (key) => buildStyleTemplate(key, { keyRoot: 0, mainQuality: 'ionian', R: null, findChordObj })
    .map(i => ({ rootIndex: i.r, chordId: i.c, measures: i.m, scaleId: i.s, ...(i.section ? { section: i.section } : {}), ...(i.split ? { split: { rootIndex: i.split.r, chordId: i.split.c, scaleId: i.split.s } } : {}) }));

describe('degrés en triades et changement de qualité', () => {
    const env = (o = {}) => ({ mainKey: 0, mainQuality: 'ionian', findChordObj, styleScaleFor: () => null, ...o });
    test('degrés à la septième (inchangé) puis en triades', () => {
        const d7 = E.diatonicDegrees(env());
        assert.deepEqual(d7.map(d => d.chordId), ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5']);
        const d3 = E.diatonicDegrees(env({ triads: true }));
        assert.deepEqual(d3.map(d => d.chordId), ['majTriad', 'minTriad', 'minTriad', 'majTriad', 'majTriad', 'minTriad', 'dimTriad']);
        assert.deepEqual(d3.map(d => d.label), ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
        assert.deepEqual(d3.map(d => d.rootIndex), d7.map(d => d.rootIndex));
    });
    test('en triades, chaque gamme contient les notes de l\'accord', () => {
        ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'].forEach(q => {
            E.diatonicDegrees(env({ triads: true, mainQuality: q })).forEach(d =>
                assert.ok(T.scaleFits(d.scaleId, d.chordId), `${q} ${d.label} ${d.chordId} ${d.scaleId}`));
        });
    });
    test('qualityTargetChord : une septième reste une septième, une triade reste une triade', () => {
        assert.deepEqual(E.qualityTargetChord('maj7', { c: 'm7', s: 'dorian' }, findChordObj), { chordId: 'm7', scaleId: 'dorian' });
        assert.deepEqual(E.qualityTargetChord('7', { c: 'maj7', s: 'ionian' }, findChordObj), { chordId: 'maj7', scaleId: 'ionian' });
        assert.deepEqual(E.qualityTargetChord('majTriad', { c: 'm7', s: 'phrygian' }, findChordObj), { chordId: 'minTriad', scaleId: 'phrygian' });
        assert.equal(E.qualityTargetChord('minTriad', { c: '7', s: 'mixolydian' }, findChordObj).chordId, 'majTriad');
        const vii = E.qualityTargetChord('majTriad', { c: 'm7b5', s: 'locrianSharp2' }, findChordObj);
        assert.equal(vii.chordId, 'dimTriad');
        assert.ok(T.scaleFits(vii.scaleId, 'dimTriad'));
    });
});

describe('isoler une mesure', () => {
    test('au milieu d\'un bloc de 4 : trois blocs', () => {
        const g = [st(0, 'maj7', 4)];
        assert.equal(E.isolateMeasure(g, 2), 1);
        assert.deepEqual(g.map(x => x.measures), [1, 1, 2]);
    });
    test('en tête, en queue, bloc d\'une mesure, mesure absente', () => {
        const a = [st(0, 'maj7', 3)]; assert.equal(E.isolateMeasure(a, 1), 0); assert.deepEqual(a.map(x => x.measures), [1, 2]);
        const b = [st(0, 'maj7', 3)]; assert.equal(E.isolateMeasure(b, 3), 1); assert.deepEqual(b.map(x => x.measures), [2, 1]);
        const c = [st(0, 'maj7', 1), st(5, 'maj7', 1)]; assert.equal(E.isolateMeasure(c, 2), 1); assert.equal(c.length, 2);
        assert.equal(E.isolateMeasure(c, 9), -1);
    });
    test('début de reprise sur le premier morceau, fin et repère de partie aux bons endroits, mesure partagée perdue', () => {
        const g = [st(0, 'maj7', 4, { repeatStart: true, repeatEnd: 2, partStart: 'A', split: { rootIndex: 7, chordId: '7', scaleId: 'mixolydian' } })];
        E.isolateMeasure(g, 2);
        assert.equal(g[0].repeatStart, true); assert.equal(g[0].partStart, 'A');
        assert.ok(!g[1].repeatStart && !g[1].repeatEnd && !g[1].partStart);
        assert.equal(g[2].repeatEnd, 2);
        g.forEach(x => assert.equal(x.split, undefined));
    });
    test('isolateRange renvoie les blocs extrêmes', () => {
        const g = [st(0, 'maj7', 6)];
        assert.deepEqual(E.isolateRange(g, 2, 4), { i0: 1, i1: 3 });
        assert.deepEqual(g.map(x => x.measures), [1, 1, 1, 1, 2]);
    });
});

describe('couper et fusionner', () => {
    test('splitBeforeMeasure : deux blocs, reprises réparties', () => {
        const g = [st(0, 'maj7', 4, { repeatStart: true, repeatEnd: 3 })];
        E.splitBeforeMeasure(g, 3);
        assert.deepEqual(g.map(x => x.measures), [2, 2]);
        assert.equal(g[0].repeatStart, true); assert.equal(g[1].repeatEnd, 3);
        assert.ok(!g[0].repeatEnd && !g[1].repeatStart);
    });
    test('splitBeforeMeasure : sans effet en tête de bloc ou hors grille', () => {
        const g = [st(0, 'maj7', 2), st(5, 'maj7', 2)], snap = clone(g);
        E.splitBeforeMeasure(g, 1); E.splitBeforeMeasure(g, 3); E.splitBeforeMeasure(g, 99);
        assert.deepEqual(g, snap);
    });
    test('mergeAround fusionne les voisins identiques, pas ceux qui ont un repère de partie ni une mesure partagée', () => {
        const g = [st(0, 'maj7'), st(0, 'maj7'), st(0, 'maj7')];
        E.mergeAround(g, 0, 2);
        assert.deepEqual(g.map(x => x.measures), [3]);
        const p = [st(0, 'maj7'), st(0, 'maj7', 1, { partStart: 'B' })];
        E.mergeAround(p, 0, 1); assert.equal(p.length, 2);
        const sp = { rootIndex: 7, chordId: '7', scaleId: 'mixolydian' };
        const s = [st(0, 'maj7', 1, { split: sp }), st(0, 'maj7', 1, { split: sp })];
        E.mergeAround(s, 0, 1); assert.equal(s.length, 2);
    });
    test('mergeAround ne touche pas les blocs hors zone', () => {
        const g = [st(0, 'maj7'), st(0, 'maj7'), st(5, 'maj7'), st(5, 'maj7')];
        E.mergeAround(g, 2, 3);
        assert.deepEqual(g.map(x => x.measures), [1, 1, 2]);
    });
});

describe('copier, supprimer, insérer', () => {
    test('measureItems : mesures isolées, reprises/fin/partie/volta/fonction conservées sur les bonnes mesures', () => {
        const g = [st(0, 'maj7', 2, { repeatStart: true, partStart: 'A', fnLabel: 'I', modKey: { root: 0, minor: false } }),
            st(5, 'maj7', 2, { repeatEnd: 2, volta: 1, bassRootIndex: 9 })];
        const it = E.measureItems(g, 1, 4);
        assert.equal(it.length, 4);
        assert.equal(it[0].repeatStart, true); assert.equal(it[0].partStart, 'A'); assert.equal(it[1].repeatStart, undefined);
        assert.equal(it[3].repeatEnd, 2); assert.equal(it[2].repeatEnd, undefined);
        assert.equal(it[2].volta, 1); assert.equal(it[2].bassRootIndex, 9);
        assert.deepEqual(it[0].modKey, { root: 0, minor: false });
        it[0].modKey.root = 5; assert.equal(g[0].modKey.root, 0); // copie profonde
    });
    test('deleteRange supprime et refusionne', () => {
        const g = [st(0, 'maj7', 2), st(5, 'maj7', 2), st(0, 'maj7', 2)];
        const i0 = E.deleteRange(g, 3, 4);
        assert.equal(i0, 1);
        assert.deepEqual(roots(g), [0, 0, 0, 0]);
        assert.deepEqual(g.map(x => x.measures), [4]);
    });
    test('deleteRange : le repère de partie supprimé passe à la mesure suivante', () => {
        const g = [st(0, 'maj7', 1), st(5, 'maj7', 1, { partStart: 'B' }), st(7, '7', 1)];
        E.deleteRange(g, 2, 2);
        assert.equal(g[1].partStart, 'B');
        const g2 = [st(0, 'maj7', 1), st(5, 'maj7', 1, { partStart: 'B' }), st(7, '7', 1, { partStart: 'C' })];
        E.deleteRange(g2, 2, 2);
        assert.equal(g2[1].partStart, 'C');
    });
    test('deleteMeasureAt : une seule mesure, repère de partie reporté', () => {
        const g = [st(0, 'maj7', 3, { partStart: 'A' })];
        E.deleteMeasureAt(g, 1);
        assert.equal(total(g), 2); assert.equal(g[0].partStart, 'A');
    });
    test('insertItemsAfter : après une mesure, au début, dans une grille vide', () => {
        const g = [st(0, 'maj7', 2)];
        E.insertItemsAfter(g, 1, [{ rootIndex: 7, chordId: '7', scaleId: 'mixolydian' }]);
        assert.deepEqual(roots(g), [0, 7, 0]);
        E.insertItemsAfter(g, 0, [{ rootIndex: 5, chordId: 'maj7', scaleId: 'lydian' }]);
        assert.deepEqual(roots(g), [5, 0, 7, 0]);
        const e = []; E.insertItemsAfter(e, 0, [{ rootIndex: 2, chordId: 'm7', scaleId: 'dorian' }]);
        assert.deepEqual(roots(e), [2]);
        const n = clone(g); E.insertItemsAfter(g, 1, []); assert.deepEqual(g, n);
    });
    test('insertItemsAfter ne partage pas d\'objets avec les éléments collés', () => {
        const items = [{ rootIndex: 7, chordId: '7', scaleId: 'mixolydian', modKey: { root: 1, minor: false } }];
        const g = [st(0, 'maj7', 2)];
        E.insertItemsAfter(g, 2, items);
        g[g.length - 1].modKey.root = 9;
        assert.equal(items[0].modKey.root, 1);
    });
    test('copier-coller aller-retour : mesures identiques', () => {
        const g = styleGrid('swing');
        const items = E.measureItems(g, 1, 4);
        const g2 = clone(g);
        E.insertItemsAfter(g2, total(g2), items);
        assert.deepEqual(flatMeasureList(g2).slice(-4).map(m => [m.rootIndex, m.chordId]), items.map(i => [i.rootIndex, i.chordId]));
    });
    test('duplicateMeasureAfter : copie sans reprises ni repère de partie', () => {
        const g = [st(0, 'maj7', 2, { repeatStart: true, repeatEnd: 2, volta: 1, partStart: 'A' })];
        assert.equal(E.duplicateMeasureAfter(g, 1), 0);
        assert.equal(total(g), 3);
        assert.deepEqual(g[1], st(0, 'maj7', 1));
        assert.equal(E.duplicateMeasureAfter(g, 99), -1);
    });
    test('appendCopyOfLast : une mesure sans marques', () => {
        const g = [st(0, 'maj7', 1), st(5, 'maj7', 3, { repeatEnd: 2, fnLabel: 'IV', modKey: { root: 5, minor: false }, partStart: 'B', split: { rootIndex: 7, chordId: '7', scaleId: 'mixolydian' } })];
        E.appendCopyOfLast(g);
        assert.deepEqual(g[2], st(5, 'maj7', 1));
        const h = [st(5, 'maj7', 1, { split: { rootIndex: 7, chordId: '7', scaleId: 'mixolydian' } })];
        E.appendCopyOfLast(h);
        assert.ok(h[1].split);
    });
});

describe('mesure divisée', () => {
    test('split true : second accord identique ; false : retiré', () => {
        const g = [st(2, 'm7', 3)];
        const idx = E.setMeasureSplit(g, 2, true);
        assert.equal(idx, 1);
        assert.deepEqual(g[1].split, { rootIndex: 2, chordId: 'm7', scaleId: 'ionian' });
        E.setMeasureSplit(g, 2, false);
        assert.equal(g[1].split, undefined);
        assert.equal(E.setMeasureSplit(g, 99, true), -1);
    });
    test('un split existant n\'est pas écrasé', () => {
        const sp = { rootIndex: 7, chordId: '7', scaleId: 'mixolydian' };
        const g = [st(0, 'maj7', 1, { split: sp })];
        E.setMeasureSplit(g, 1, true);
        assert.deepEqual(g[0].split, sp);
    });
});

describe('transposition', () => {
    test('fondamentales, basses, seconds accords et marqueurs décalés ; fonctions manuelles retirées', () => {
        const g = [st(0, 'maj7', 1, { bassRootIndex: 4, fnLabel: 'I', modKey: { root: 0, minor: false }, harmonicFunction: 'tonic', split: { rootIndex: 7, chordId: '7', scaleId: 'mixolydian', fnLabel: 'V' } })];
        E.transposeRange(g, 1, 1, 3);
        assert.equal(g[0].rootIndex, 3); assert.equal(g[0].bassRootIndex, 7);
        assert.deepEqual(g[0].modKey, { root: 3, minor: false });
        assert.equal(g[0].split.rootIndex, 10);
        assert.ok(!('fnLabel' in g[0]) && !('harmonicFunction' in g[0]) && !('fnLabel' in g[0].split));
    });
    test('modulo 12 et blocs entiers conservés (pas de découpage inutile)', () => {
        const g = [st(10, 'maj7', 4, { repeatStart: true }), st(0, 'maj7', 4)];
        E.transposeRange(g, 1, 4, 5);
        assert.equal(g.length, 2);
        assert.equal(g[0].rootIndex, 3); assert.equal(g[0].repeatStart, true);
        assert.equal(g[1].rootIndex, 0);
    });
    test('plage au milieu d\'un bloc : découpe aux deux bords, puis refusion', () => {
        const g = [st(0, 'maj7', 6)];
        E.transposeRange(g, 3, 4, 2);
        assert.deepEqual(roots(g), [0, 0, 2, 2, 0, 0]);
        assert.deepEqual(g.map(x => x.measures), [2, 2, 2]);
        E.transposeRange(g, 3, 4, 10); // retour : tout se refusionne
        assert.deepEqual(g.map(x => x.measures), [6]);
    });
    test('transposer par delta puis 12 - delta redonne la grille d\'origine (mesures)', () => {
        const g = styleGrid('bossa'), n = total(g), r0 = roots(g);
        E.transposeRange(g, 1, n, 5); E.transposeRange(g, 1, n, 7);
        assert.deepEqual(roots(g), r0);
    });
});

describe('fonction tonale', () => {
    test('pose, tronque à 24 caractères et retire', () => {
        const g = [st(0, 'maj7', 3)];
        E.setFunctionLabel(g, 2, 0, 'x'.repeat(40));
        assert.equal(g[1].fnLabel.length, 24);
        E.setFunctionLabel(g, 2, 0, null);
        assert.deepEqual(g.map(x => x.measures), [3]); // refusionné
    });
    test('modKey valide posé, invalide ignoré, retiré avec le libellé', () => {
        const g = [st(0, 'maj7', 1), st(5, 'maj7', 1)];
        E.setFunctionLabel(g, 2, 0, 'I de F', { root: 5, minor: 0 });
        assert.deepEqual(g[1].modKey, { root: 5, minor: false });
        E.setFunctionLabel(g, 2, 0, 'I de F', { root: 12, minor: true });
        assert.equal(g[1].modKey, undefined);
        E.setFunctionLabel(g, 2, 0, 'x', { root: 3, minor: true });
        E.setFunctionLabel(g, 2, 0, null, { root: 3, minor: true });
        assert.equal(g[1].modKey, undefined);
    });
    test('2e moitié d\'une mesure partagée', () => {
        const g = [st(0, 'maj7', 1, { split: { rootIndex: 7, chordId: '7', scaleId: 'mixolydian' } })];
        E.setFunctionLabel(g, 1, 1, 'V');
        assert.equal(g[0].split.fnLabel, 'V'); assert.equal(g[0].fnLabel, undefined);
        const h = [st(0, 'maj7', 1)];
        E.setFunctionLabel(h, 1, 1, 'V'); // pas de split : s'applique à la mesure
        assert.equal(h[0].fnLabel, 'V');
    });
    test('mesure absente : sans effet', () => {
        const g = [st(0, 'maj7', 1)], snap = clone(g);
        E.setFunctionLabel(g, 9, 0, 'x');
        assert.deepEqual(g, snap);
    });
});

describe('signes de reprise', () => {
    test('cycle de fin de reprise : ×2 → ×3 → ×4 → aucune', () => {
        const s = st(0, 'maj7');
        assert.deepEqual([1, 2, 3, 4].map(() => E.cycleRepeatEnd(s)), [2, 3, 4, 0]);
        assert.equal(s.repeatEnd, undefined);
    });
    test('début de reprise : bascule', () => {
        const s = st(0, 'maj7');
        E.toggleRepeatStart(s); assert.equal(s.repeatStart, true);
        E.toggleRepeatStart(s); assert.equal(s.repeatStart, undefined);
    });
    test('toggleVolta : posée, puis retirée si toutes l\'avaient', () => {
        const g = [st(0, 'maj7'), st(5, 'maj7'), st(7, '7')];
        E.toggleVolta(g, 0, 1, 1); assert.deepEqual(g.map(x => x.volta), [1, 1, undefined]);
        E.toggleVolta(g, 0, 1, 1); assert.deepEqual(g.map(x => x.volta), [undefined, undefined, undefined]);
        g[0].volta = 1; E.toggleVolta(g, 0, 1, 1); assert.deepEqual(g.map(x => x.volta), [1, 1, undefined]);
    });
    test('clearRepeats', () => {
        const g = [st(0, 'maj7', 1, { repeatStart: true, repeatEnd: 2, volta: 1 })];
        E.clearRepeats(g, 0, 0);
        assert.deepEqual(g, [st(0, 'maj7', 1)]);
    });
    test('withIsolatedRange isole, applique puis refusionne', () => {
        const g = [st(0, 'maj7', 4)];
        E.withIsolatedRange(g, 2, 3, (i0, i1) => { assert.deepEqual([i0, i1], [1, 2]); E.toggleRepeatStart(g[i0]); });
        assert.deepEqual(g.map(x => [x.measures, !!x.repeatStart]), [[1, false], [1, true], [2, false]]);
    });
    test('markMeasure : start / end / v1 / v2', () => {
        const g = [st(0, 'maj7', 3)];
        E.markMeasure(g, 2, 'start'); assert.equal(g[1].repeatStart, true);
        E.markMeasure(g, 2, 'end'); assert.equal(g[1].repeatEnd, 2);
        E.markMeasure(g, 2, 'v2'); assert.equal(g[1].volta, 2);
        E.markMeasure(g, 2, 'v2'); assert.equal(g[1].volta, undefined);
        E.markMeasure(g, 9, 'start'); // absente : sans effet
    });
    test('markMeasure : indication Droit / Swing posée à partir de la mesure, re-cliquer la retire', () => {
        const g = [st(0, 'maj7', 4)];
        E.markMeasure(g, 3, 'straight');
        assert.deepEqual(g.map(x => [x.measures, x.feel]), [[2, undefined], [2, 'straight']]); // la mesure 4 rejoint le bloc qui porte l'indication
        E.markMeasure(g, 3, 'swing'); assert.equal(g[1].feel, 'swing');
        E.markMeasure(g, 3, 'swing');
        assert.deepEqual(g.map(x => [x.measures, x.feel]), [[4, undefined]]); // retirée : les blocs se refusionnent
    });
    test('setMeasureTempo : ♩ = N à partir de la mesure, a tempo bascule, null retire', () => {
        const g = [st(0, 'maj7', 4)];
        E.setMeasureTempo(g, 2, 92);
        assert.deepEqual(g.map(x => [x.measures, x.tempo]), [[1, undefined], [3, 92]]);
        E.setMeasureTempo(g, 2, 999); assert.equal(g[1].tempo, 300);
        E.setMeasureTempo(g, 2, 'base'); assert.equal(g[1].tempo, 'base');
        E.setMeasureTempo(g, 2, 'base');
        assert.deepEqual(g.map(x => [x.measures, x.tempo]), [[4, undefined]]);
    });
    test('indications par passage : posées, cumulées, retirées proprement', () => {
        const g = [st(0, 'maj7', 2)];
        E.markMeasure(g, 1, 'straight', 1);
        E.setMeasureTempo(g, 1, 80, 1);
        E.markMeasure(g, 1, 'swing', 2);
        E.setMeasureTempo(g, 1, 160, 2);
        assert.deepEqual(g[0].byPass, { 1: { feel: 'straight', tempo: 80 }, 2: { feel: 'swing', tempo: 160 } });
        assert.equal(g[0].feel, undefined); assert.equal(g[0].tempo, undefined);
        assert.deepEqual(E.measureItems(g, 1, 1)[0].byPass, g[0].byPass);
        E.markMeasure(g, 1, 'straight', 1); E.setMeasureTempo(g, 1, null, 1);
        assert.deepEqual(g[0].byPass, { 2: { feel: 'swing', tempo: 160 } });
        E.markMeasure(g, 1, 'swing', 2); E.setMeasureTempo(g, 1, null, 2);
        assert.equal(g[0].byPass, undefined);
        assert.equal(g.length, 1); assert.equal(g[0].measures, 2); // refusionné
    });
    test('setRepeatRange : ×N sur la sélection, Aucune retire tout', () => {
        const g = [st(0, 'maj7', 4), st(5, 'maj7', 2)];
        E.setRepeatRange(g, 2, 5, 3);
        const fl = flatMeasureList(g);
        assert.equal(g[fl[1].stepIndex].repeatStart, true);
        assert.equal(g[fl[4].stepIndex].repeatEnd, 3);
        E.setRepeatRange(g, 2, 5, 0);
        assert.ok(g.every(x => !x.repeatStart && !x.repeatEnd));
        assert.deepEqual(g.map(x => x.measures), [4, 2]);
    });
    test('setPlayMark : un passage réglé, les autres reçoivent la valeur neutre ; valeurs identiques regroupées', () => {
        const g = [st(0, 'maj7', 2)];
        E.setPlayMark(g, 1, 'feel', 1, 'straight', 2);
        assert.deepEqual(g[0].byPass, { 1: { feel: 'straight' }, 2: { feel: 'swing' } });
        E.setPlayMark(g, 1, 'tempo', 2, 160, 2);
        assert.deepEqual(g[0].byPass, { 1: { feel: 'straight', tempo: 'base' }, 2: { feel: 'swing', tempo: 160 } });
        E.setPlayMark(g, 1, 'feel', 2, 'straight', 2); // les deux passages en Droit : rangé pour tous
        assert.equal(g[0].feel, 'straight');
        assert.deepEqual(g[0].byPass, { 1: { tempo: 'base' }, 2: { tempo: 160 } });
        E.setPlayMark(g, 1, 'tempo', 0, 90, 0); // hors reprise : une seule valeur
        assert.equal(g[0].tempo, 90); assert.equal(g[0].byPass, undefined);
        E.clearPlayMarks(g, 1);
        assert.deepEqual(Object.keys(g[0]).sort(), ['chordId', 'measures', 'rootIndex', 'scaleId']);
    });
    test('setPlayMark au milieu d\'une reprise (fillNeutral = false) : les autres passages gardent le jeu en cours', () => {
        const g = [st(0, 'maj7', 2)];
        E.setPlayMark(g, 1, 'feel', 1, 'straight', 2, false);
        assert.deepEqual(g[0].byPass, { 1: { feel: 'straight' } });
    });
    test('setReturnMarks : Swing / a tempo sur la mesure suivante, retirés ensuite', () => {
        const g = [st(0, 'maj7', 4)];
        E.setReturnMarks(g, 3, true, { feel: true, tempo: true });
        assert.deepEqual([g[1].feel, g[1].tempo], ['swing', 'base']);
        E.setReturnMarks(g, 3, false);
        assert.deepEqual(g.map(x => x.measures), [4]);
    });
    test('indication Droit : gardée au début du bloc éclaté, copiée avec la mesure, pas dupliquée', () => {
        const g = [st(0, 'maj7', 3, { feel: 'straight' })];
        E.isolateMeasure(g, 2);
        assert.deepEqual(g.map(x => x.feel), ['straight', undefined, undefined]);
        const it = E.measureItems(g, 1, 2);
        assert.deepEqual(it.map(x => x.feel), ['straight', undefined]);
        E.duplicateMeasureAfter(g, 1);
        assert.equal(g[1].feel, undefined);
    });
});

describe('repères de partie automatiques', () => {
    test('une lettre à chaque changement de section', () => {
        const g = [st(0, 'maj7', 2, { section: 'A' }), st(5, 'maj7', 2, { section: 'A2' }), st(7, '7', 2, { section: 'B' }), st(0, 'maj7', 2, { section: 'A3' })];
        E.assignAutoParts(g);
        assert.deepEqual(g.map(x => x.partStart), ['A', 'A\u2032', 'B', 'A']); // A2 a d'autres accords : A′ ; A3 reprend ceux de A : « A »
    });
    test('A A′ B A′ : une version garde son repère quand elle revient ; la gamme ne compte pas, la basse et le 2e accord comptent', () => {
        const part = (sec, chords, extra = {}) => chords.map(([r, c, m], i) => st(r, c, m, { section: sec, ...(i ? {} : extra) }));
        const a = [[0, 'maj7', 2], [7, '7', 2]], a2 = [[0, 'maj7', 2], [0, 'maj7', 2]];
        const g = [...part('A', a), ...part('A2', a2), ...part('B', [[5, 'maj7', 4]]), ...part('A3', a2), ...part('A4', [[0, 'm7', 4]])];
        E.assignAutoParts(g);
        assert.deepEqual(g.map(x => x.partStart).filter(Boolean), ['A', 'A\u2032', 'B', 'A\u2032', 'A\u2033']);
        const h = [st(0, 'maj7', 4, { section: 'A' }), st(5, 'maj7', 4, { section: 'B' }), st(0, 'maj7', 4, { section: 'A2', scaleId: 'lydian' }), st(0, 'maj7', 4, { section: 'A3', bassRootIndex: 4 })];
        E.assignAutoParts(h);
        assert.deepEqual(h.map(x => x.partStart), ['A', 'B', 'A', 'A\u2032']);
    });
    test('retour raccourci, et retour identique au 2e passage d\'une reprise à deux fins : « A »', () => {
        const g = [st(0, 'maj7', 2, { section: 'A' }), st(7, '7', 2, { section: 'A' }), st(5, 'maj7', 4, { section: 'B' }), st(0, 'maj7', 2, { section: 'A2' })];
        E.assignAutoParts(g);
        assert.deepEqual(g.map(x => x.partStart), ['A', undefined, 'B', 'A']);
        const v = [st(0, 'maj7', 4, { section: 'A', repeatStart: true }), st(7, '7', 2, { section: 'A', volta: 1, repeatEnd: 2 }), st(0, '6', 2, { section: 'A2', volta: 2 }),
            st(5, 'maj7', 4, { section: 'B' }), st(0, 'maj7', 4, { section: 'A3' }), st(0, '6', 2, { section: 'A3' })];
        E.assignAutoParts(v);
        assert.deepEqual(v.map(x => x.partStart), ['A', undefined, undefined, 'B', 'A', undefined]);
    });
    test('une seule lettre (chaconne) : repères numérotés A, A′, A″, A‴', () => {
        const g = [st(0, 'maj7', 2, { section: 'A' }), st(7, '7', 2, { section: 'A2' }), st(0, 'maj7', 2, { section: 'A3' }), st(7, '7', 2, { section: 'A4' })];
        E.assignAutoParts(g);
        assert.deepEqual(g.map(x => x.partStart), ['A', 'A\u2032', 'A\u2033', 'A\u2034']);
    });
    test('au-delà de quatre variations : A5, A6…', () => {
        const g = [0, 1, 2, 3, 4, 5].map(k => st(0, 'maj7', 1, { section: k ? 'A' + (k + 1) : 'A' }));
        E.assignAutoParts(g);
        assert.deepEqual(g.map(x => x.partStart), ['A', 'A\u2032', 'A\u2033', 'A\u2034', 'A5', 'A6']);
    });
    test('2e fin : pas de repère (le passage suivant reprend la numérotation)', () => {
        const g = [st(0, 'maj7', 2, { section: 'A' }), st(0, 'maj7', 2, { section: 'A2', repeatStart: true }), st(2, 'm7', 1, { section: 'A2', volta: 1, repeatEnd: 2 }),
            st(7, '7', 1, { section: 'A3', volta: 2 })];
        E.assignAutoParts(g);
        assert.deepEqual(g.map(x => x.partStart), ['A', 'A\u2032', undefined, undefined]);
    });
    test('lettres différentes : pas de numérotation, 2e fin sans repère', () => {
        const g = [st(0, 'maj7', 2, { section: 'A', repeatStart: true }), st(2, 'm7', 1, { section: 'A', volta: 1, repeatEnd: 2 }),
            st(7, '7', 1, { section: 'A2', volta: 2 }), st(5, 'maj7', 2, { section: 'B' }), st(0, 'maj7', 2, { section: 'A3' })];
        E.assignAutoParts(g);
        assert.deepEqual(g.map(x => x.partStart), ['A', undefined, undefined, 'B', 'A']);
    });
    test('une seule section : aucun repère ; anciens repères effacés', () => {
        const g = [st(0, 'maj7', 2, { section: 'A', partStart: 'Z' }), st(5, 'maj7', 2, { section: 'A' })];
        E.assignAutoParts(g);
        assert.ok(g.every(x => x.partStart === undefined));
    });
    test('blocs sans section restent dans la partie en cours', () => {
        const g = [st(0, 'maj7', 1, { section: 'A' }), st(5, 'maj7', 1), st(7, '7', 1, { section: 'B' })];
        E.assignAutoParts(g);
        assert.deepEqual(g.map(x => x.partStart), ['A', undefined, 'B']);
    });
    test('partLabelOfMeasure : seulement en tête de bloc et pour un repère valide', () => {
        const g = [st(0, 'maj7', 2, { partStart: 'A' }), st(5, 'maj7', 1, { partStart: '  ' }), st(7, '7', 1, { partStart: 'Refrain' })];
        const flat = flatMeasureList(g);
        assert.equal(E.partLabelOfMeasure(g, flat[0]), 'A');
        assert.equal(E.partLabelOfMeasure(g, flat[1]), '');
        assert.equal(E.partLabelOfMeasure(g, flat[2]), '');          // repère vide : rien
        assert.equal(E.partLabelOfMeasure(g, flat[3]), 'Refrain');   // nom libre
        assert.equal(E.partLabelOfMeasure(g, undefined), '');
    });
});

describe('degrés diatoniques', () => {
    const env = (over = {}) => ({ mainKey: 0, mainQuality: 'ionian', findChordObj, styleScaleFor: () => null, ...over });
    test('majeur : I ii iii IV V vi viiø', () => {
        const d = E.diatonicDegrees(env());
        assert.deepEqual(d.map(x => x.label), ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'viiø']);
        assert.deepEqual(d.map(x => x.rootIndex), [0, 2, 4, 5, 7, 9, 11]);
        assert.deepEqual(d.map(x => x.chordId), ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7b5']);
    });
    test('mode dorien en ré : tonique ré mineur', () => {
        const d = E.diatonicDegrees(env({ mainKey: 2, mainQuality: 'dorian' }));
        assert.equal(d[0].rootIndex, 2); assert.equal(d[0].chordId, 'm7'); assert.equal(d[0].label, 'i');
    });
    test('la gamme du style prime quand elle existe', () => {
        const d = E.diatonicDegrees(env({ styleScaleFor: (c) => c === '7' ? 'bluesScale' : null }));
        assert.equal(d[4].scaleId, 'bluesScale');
        assert.notEqual(d[0].scaleId, 'bluesScale');
    });
    test('mineur : jazz = ♭III ♭VI ♭VII (par défaut), classique = III VI VII', () => {
        const labels = (o) => E.diatonicDegrees(env({ mainKey: 9, mainQuality: 'aeolian', triads: true, ...o })).map(x => x.label);
        assert.deepEqual(labels({}), ['i', 'ii°', '♭III', 'iv', 'v', '♭VI', '♭VII']);
        assert.deepEqual(labels({ convention: 'jazz' }), ['i', 'ii°', '♭III', 'iv', 'v', '♭VI', '♭VII']);
        assert.deepEqual(labels({ convention: 'classic' }), ['i', 'ii°', 'III', 'iv', 'v', 'VI', 'VII']);
        const sevenths = E.diatonicDegrees(env({ mainKey: 9, mainQuality: 'aeolian', convention: 'classic' })).map(x => x.label);
        assert.deepEqual(sevenths, ['i', 'iiø', 'III', 'iv', 'v', 'VI', 'VII']);
    });
    test('les autres modes : altération lue par rapport à la gamme majeure (jazz) ou au mode à tierce mineure (classique)', () => {
        const L = (q, convention) => E.diatonicDegrees(env({ mainQuality: q, convention, triads: true })).map(x => x.label);
        assert.deepEqual(L('dorian', 'jazz'), ['i', 'ii', '♭III', 'IV', 'v', 'vi°', '♭VII']);
        assert.deepEqual(L('dorian', 'classic'), ['i', 'ii', 'III', 'IV', 'v', '♯vi°', 'VII']);
        assert.deepEqual(L('phrygian', 'classic'), ['i', '♭II', 'III', 'iv', 'v°', 'VI', 'vii']);
        assert.deepEqual(L('locrian', 'jazz'), ['i°', '♭II', '♭iii', 'iv', '♭V', '♭VI', '♭vii']);
        assert.deepEqual(L('locrian', 'classic'), ['i°', '♭II', 'iii', 'iv', '♭V', 'VI', 'vii']);
        for (const q of ['ionian', 'lydian', 'mixolydian']) assert.deepEqual(L(q, 'classic'), L(q, 'jazz'), `${q} : identique`);
        assert.deepEqual(L('lydian', 'jazz'), ['I', 'II', 'iii', '♯iv°', 'V', 'vi', 'vii']);
    });
    test('mode inconnu : traité comme ionien', () => {
        assert.deepEqual(E.diatonicDegrees(env({ mainQuality: 'xx' })).map(x => x.label), E.diatonicDegrees(env()).map(x => x.label));
    });
});

describe('invariants sur les grilles des styles', () => {
    test('isoler n\'importe quelle mesure ne change ni le nombre de mesures ni les accords', () => {
        for (const key of ['swing', 'blues', 'valsejazz', 'tango', 'bebop']) {
            const base = styleGrid(key), n = total(base), r0 = roots(base);
            for (let k = 1; k <= n; k += 3) {
                const g = clone(base);
                E.isolateMeasure(g, k);
                assert.equal(total(g), n, key + k);
                assert.deepEqual(roots(g), r0, key + k);
            }
        }
    });
    test('supprimer puis réinsérer une plage redonne les mêmes accords', () => {
        for (const key of ['swing', 'pop', 'bossa']) {
            const g = styleGrid(key), n = total(g), r0 = roots(g);
            const items = E.measureItems(g, 3, 6);
            E.deleteRange(g, 3, 6);
            assert.equal(total(g), n - 4);
            E.insertItemsAfter(g, 2, items);
            assert.deepEqual(roots(g), r0, key);
        }
    });
    test('toutes les grilles de style survivent à une chaîne d\'opérations', () => {
        for (const key of Object.keys(STYLE_BUILDERS)) {
            const g = styleGrid(key); let n = total(g);
            if (n < 6) continue;
            E.transposeRange(g, 2, 4, 7); E.withIsolatedRange(g, 3, 3, (i0) => E.toggleRepeatStart(g[i0]));
            E.setFunctionLabel(g, 1, 0, 'I'); E.duplicateMeasureAfter(g, 2); n += 1;
            E.deleteRange(g, 5, 5); n -= 1;
            assert.equal(total(g), n, key);
            g.forEach(x => assert.ok(x.measures >= 1 && Number.isInteger(x.rootIndex)));
        }
    });
});


describe('occurrences suivantes d\'un même accord', () => {
    const g = () => [st(1, '7alt'), st(0, 'maj7', 2), st(1, '7alt', 1, { split: { rootIndex: 1, chordId: '7alt', scaleId: 'altered' } }), st(1, 'm7'), st(1, '7alt')];
    test('mêmes fondamentale et type, après la position donnée, moitiés de mesure comprises', () => {
        assert.deepEqual(E.laterChordOccurrences(g(), 1, 0), [
            { measureNumber: 4, half: 0 }, { measureNumber: 4, half: 1 }, { measureNumber: 6, half: 0 }]);
        assert.deepEqual(E.laterChordOccurrences(g(), 4, 0), [{ measureNumber: 4, half: 1 }, { measureNumber: 6, half: 0 }]);
        assert.deepEqual(E.laterChordOccurrences(g(), 6, 0), []);
        assert.deepEqual(E.laterChordOccurrences(g(), 99, 0), []);
    });
    test('une autre fondamentale ou un autre type ne comptent pas', () => {
        assert.deepEqual(E.laterChordOccurrences([st(1, '7alt'), st(2, '7alt'), st(1, '7'), st(1, '7alt')], 1), [{ measureNumber: 4, half: 0 }]);
    });
    test('applyFunctionLabelToLater : pose la lecture sur toutes les occurrences suivantes, pas sur les précédentes ni sur les autres accords', () => {
        const grid = [st(1, '7alt'), st(0, 'maj7'), st(1, '7alt'), st(1, '7'), st(1, '7alt', 1, { split: { rootIndex: 1, chordId: '7alt', scaleId: 'altered' } })];
        E.setFunctionLabel(grid, 1, 0, 'subV');
        assert.equal(E.applyFunctionLabelToLater(grid, 1, 0, 'subV'), 3);
        const flat = flatMeasureList(grid);
        assert.deepEqual(flat.map(m => m.fnLabel), ['subV', null, 'subV', null, 'subV']);
        assert.equal(flat[4].split.fnLabel, 'subV');
        assert.equal(total(grid), 5);
    });
    test('applyFunctionLabelToLater : telle quelle, même sur une occurrence qui avait déjà un choix manuel, et dans des blocs de plusieurs mesures', () => {
        const grid = [st(7, '7', 2), st(0, 'maj7', 2), st(7, '7', 1, { fnLabel: 'V7' }), st(7, '7', 2), st(0, 'maj7')];
        assert.equal(E.applyFunctionLabelToLater(grid, 1, 0, 'subV7/♯IV'), 4);
        const lab = flatMeasureList(grid).map(m => m.fnLabel);
        const L = 'subV7/♯IV';   // mesure 1 = l'accord de départ (non posé ici) ; la 2e mesure de son bloc compte comme suivante
        assert.deepEqual(lab, [null, L, null, null, L, L, L, null]);
        assert.equal(total(grid), 8);
    });
    test('applyFunctionLabelToLater : une lecture de modulation pose aussi la nouvelle tonalité sur chaque occurrence', () => {
        const grid = [st(1, '7alt'), st(5, 'maj7'), st(1, '7alt'), st(1, '7alt')];
        assert.equal(E.applyFunctionLabelToLater(grid, 1, 0, 'V7 de Gb', { root: 6, minor: false }), 2);
        const f = flatMeasureList(grid);
        assert.deepEqual(f[2].modKey, { root: 6, minor: false });
        assert.deepEqual(f[3].modKey, { root: 6, minor: false });
        assert.equal(f[1].modKey, null);
    });
    test('applyFunctionLabelToLater : label null = retour au calcul automatique sur les occurrences suivantes', () => {
        const grid = [st(1, '7alt'), st(1, '7alt', 1, { fnLabel: 'subV' }), st(1, '7alt', 1, { fnLabel: 'bII7', modKey: { root: 1, minor: false } })];
        assert.equal(E.applyFunctionLabelToLater(grid, 1, 0, null), 2);
        flatMeasureList(grid).forEach(m => { assert.equal(m.fnLabel, null); assert.equal(m.modKey, null); });
    });
    test('applyFunctionLabelToLater : à partir de la 2e moitié d\'une mesure ; aucune occurrence = 0', () => {
        const grid = [st(1, '7alt', 1, { split: { rootIndex: 1, chordId: '7alt', scaleId: 'altered' } }), st(1, '7alt')];
        assert.equal(E.applyFunctionLabelToLater(grid, 1, 1, 'subV'), 1);
        const f = flatMeasureList(grid);
        assert.equal(f[0].fnLabel, null); assert.equal(f[0].split.fnLabel, null); assert.equal(f[1].fnLabel, 'subV');
        assert.equal(E.applyFunctionLabelToLater([st(1, '7alt'), st(2, '7alt')], 1, 0, 'x'), 0);
    });
});

describe('accords à proposer en premier pour une fondamentale', () => {
    const grid = [st(1, '7alt'), st(0, 'maj7'), st(1, 'm7'), st(1, '7alt'), st(1, '9', 1, { split: { rootIndex: 1, chordId: '13b9', scaleId: 'x' } })];
    test('seulement les accords de la grille ayant cette fondamentale, sans doublon, hors position éditée', () => {
        // ordre de repli : du plus proche de la fin vers le début → 13b9 (2e moitié de m5), 9, 7alt, m7 ; limite 2 par défaut
        assert.deepEqual(E.chordSuggestionsForRoot(grid, 1, null, [], 10), ['13b9', '9', '7alt', 'm7']);
        assert.deepEqual(E.chordSuggestionsForRoot(grid, 1), ['13b9', '9']);
        assert.deepEqual(E.chordSuggestionsForRoot(grid, 1, { measureNumber: 5, half: 1 }, [], 10), ['9', '7alt', 'm7']);
        assert.deepEqual(E.chordSuggestionsForRoot(grid, 0, null, [], 10), ['maj7']);
        assert.deepEqual(E.chordSuggestionsForRoot(grid, 6, null, [], 10), []);
    });
    test('l\'accord que la mesure éditée est seule à porter n\'est pas proposé (il est déjà choisi)', () => {
        assert.deepEqual(E.chordSuggestionsForRoot([st(1, '7alt'), st(2, 'm7')], 1, { measureNumber: 1, half: 0 }), []);
    });
    test('les accords récemment choisis dans l\'éditeur passent devant, mais seulement s\'ils sont dans la grille', () => {
        const recent = [{ rootIndex: 1, chordId: 'm7' }, { rootIndex: 1, chordId: 'absent' }, { rootIndex: 0, chordId: 'maj7' }, { rootIndex: 1, chordId: '7alt' }];
        assert.deepEqual(E.chordSuggestionsForRoot(grid, 1, null, recent, 10), ['m7', '7alt', '13b9', '9']);
        assert.deepEqual(E.chordSuggestionsForRoot(grid, 1, null, recent), ['m7', '7alt']);
    });
    test('grille d\'une autre session : un accord mémorisé mais absent de CETTE grille n\'est jamais proposé', () => {
        assert.deepEqual(E.chordSuggestionsForRoot([st(1, 'maj7')], 1, null, [{ rootIndex: 1, chordId: '7alt' }]), ['maj7']);
    });
    test('rememberChord : en tête, sans doublon, plafonné', () => {
        let r = E.rememberChord([], 1, '7alt');
        r = E.rememberChord(r, 1, 'm7');
        r = E.rememberChord(r, 1, '7alt');
        assert.deepEqual(r, [{ rootIndex: 1, chordId: '7alt' }, { rootIndex: 1, chordId: 'm7' }]);
        for (let i = 0; i < 100; i++) r = E.rememberChord(r, 2, `c${i}`);
        assert.equal(r.length, 60);
        assert.equal(r[0].chordId, 'c99');
    });
});

describe('annotations de mesure (onglet Annotations)', () => {
    const noteOf = (g, n) => { const m = flatMeasureList(g).find(x => x.measureNumber === n); return g[m.stepIndex].note || null; };
    test('une annotation isole la mesure, sans rien changer d\'autre', () => {
        const g = [st(0, 'maj7', 4)];
        const idx = E.setMeasureNote(g, 2, 'Jouer doux');
        assert.equal(idx, 1);
        assert.deepEqual(g.map(b => b.measures), [1, 1, 2]);
        assert.deepEqual([1, 2, 3, 4].map(n => noteOf(g, n)), [null, 'Jouer doux', null, null]);
        assert.deepEqual(roots(g), [0, 0, 0, 0]);
    });
    test('retirer l\'annotation (texte vide) refusionne les blocs', () => {
        const g = [st(0, 'maj7', 4)];
        E.setMeasureNote(g, 3, 'x');
        E.setMeasureNote(g, 3, '   \n');
        assert.deepEqual(g, [st(0, 'maj7', 4)]);
    });
    test('texte vide sur une mesure sans annotation : la grille n\'est pas touchée', () => {
        const g = [st(0, 'maj7', 4)];
        assert.equal(E.setMeasureNote(g, 2, ''), 0);
        assert.deepEqual(g, [st(0, 'maj7', 4)]);
    });
    test('les espaces de fin sont retirés, le texte est limité, mesure inconnue → -1', () => {
        const g = [st(0, 'maj7', 2)];
        E.setMeasureNote(g, 1, 'ligne 1\nligne 2  \n');
        assert.equal(noteOf(g, 1), 'ligne 1\nligne 2');
        E.setMeasureNote(g, 2, 'a'.repeat(5000));
        assert.equal(noteOf(g, 2).length, F.MEASURE_NOTE_MAX);
        assert.equal(E.setMeasureNote(g, 9, 'x'), -1);
    });
    test('texte mis en forme : les styles autorisés sont gardés, le reste est retiré', () => {
        const g = [st(0, 'maj7', 2)];
        E.setMeasureNote(g, 1, '<span style="font-size: 28px; color: rgb(220, 38, 38); position: fixed" onclick="x()">Fort</span><script>alert(1)</script>');
        assert.equal(noteOf(g, 1), '<span style="font-size:28px;color:#dc2626">Fort</span>');
        E.setMeasureNote(g, 2, '<div><br></div>'); // aucun texte visible : pas d'annotation
        assert.equal(noteOf(g, 2), null);
        assert.equal(g.length, 2);
    });
    test('deux mesures voisines identiques avec des annotations différentes ne fusionnent pas', () => {
        const g = [st(0, 'maj7', 2)];
        E.setMeasureNote(g, 1, 'A');
        E.setMeasureNote(g, 2, 'B');
        assert.equal(g.length, 2);
        E.setMeasureNote(g, 2, 'A');
        assert.equal(g.length, 1); // même texte, même accord : un seul bloc de 2 mesures
        assert.equal(g[0].measures, 2);
    });
    test('l\'annotation suit sa mesure quand on supprime, insère ou copie des mesures', () => {
        const g = [st(0, 'maj7', 1), st(2, 'm7', 1), st(7, '7', 1)];
        E.setMeasureNote(g, 3, 'Finir sur la tierce');
        E.deleteRange(g, 1, 1);
        assert.equal(noteOf(g, 2), 'Finir sur la tierce');
        assert.equal(flatMeasureList(g)[1].rootIndex, 7);
        const items = E.measureItems(g, 2, 2);
        assert.equal(items[0].note, 'Finir sur la tierce'); // copier / couper emporte l'annotation
        E.insertItemsAfter(g, 1, items);
        assert.equal(noteOf(g, 2), 'Finir sur la tierce');
        assert.equal(noteOf(g, 3), 'Finir sur la tierce');
    });
    test('dupliquer garde l\'annotation, ajouter une mesure en fin de grille ne la recopie pas', () => {
        const g = [st(0, 'maj7', 1), st(2, 'm7', 1)];
        E.setMeasureNote(g, 2, 'Rubato');
        E.appendCopyOfLast(g);
        assert.equal(noteOf(g, 3), null);
        E.duplicateMeasureAfter(g, 1);
        E.setMeasureNote(g, 1, 'Intro');
        E.duplicateMeasureAfter(g, 1);
        assert.equal(noteOf(g, 2), 'Intro');
    });
    test('transposer ne perd pas l\'annotation', () => {
        const g = [st(0, 'maj7', 2)];
        E.setMeasureNote(g, 2, 'Octave haute');
        E.transposeRange(g, 1, 2, 2);
        assert.equal(noteOf(g, 2), 'Octave haute');
        assert.deepEqual(roots(g), [2, 2]);
    });
});

describe('durée d\'une annotation de mesure (noteSpan)', () => {
    const owner = (g, n) => { const o = E.noteOwnerAt(g, n); return o ? [o.startMeasure, o.endMeasure] : null; };
    const g4 = () => [st(0, 'maj7', 2), st(5, '7', 2)];
    test('par défaut une annotation ne couvre que sa mesure', () => {
        const g = g4();
        E.setMeasureNote(g, 2, 'Doux');
        assert.deepEqual([1, 2, 3, 4].map(n => owner(g, n)), [null, [2, 2], null, null]);
    });
    test('durée de 3 mesures : elle s\'affiche sur les mesures 2 à 4, même sur un autre accord', () => {
        const g = g4();
        E.setMeasureNote(g, 2, 'Doux');
        E.setMeasureNoteSpan(g, 2, 3);
        assert.deepEqual([1, 2, 3, 4].map(n => owner(g, n)), [null, [2, 4], [2, 4], [2, 4]]);
        assert.equal(E.noteOwnerAt(g, 4).note, 'Doux');
        assert.deepEqual(roots(g), [0, 0, 5, 5]); // les accords ne bougent pas
    });
    test('la durée est bornée à la fin de la grille ; 1 la ramène à une seule mesure et refusionne les blocs', () => {
        const g = g4();
        E.setMeasureNote(g, 3, 'Fin');
        E.setMeasureNoteSpan(g, 3, 50);
        assert.deepEqual(owner(g, 4), [3, 4]);
        E.setMeasureNoteSpan(g, 3, 1);
        assert.equal(owner(g, 4), null);
        assert.equal(g.some(b => b.noteSpan), false);
    });
    test('depuis une mesure couverte, on règle la durée de l\'annotation qui la couvre', () => {
        const g = g4();
        E.setMeasureNote(g, 1, 'Intro');
        E.setMeasureNoteSpan(g, 1, 4);
        E.setMeasureNoteSpan(g, 3, 2); // la mesure 3 est couverte par l'annotation de la mesure 1
        assert.deepEqual([1, 2, 3, 4].map(n => owner(g, n)), [[1, 2], [1, 2], null, null]);
    });
    test('une annotation propre à une mesure l\'emporte sur celle qui la couvre', () => {
        const g = [st(0, 'maj7', 4)];
        E.setMeasureNote(g, 1, 'Large');
        E.setMeasureNoteSpan(g, 1, 4);
        E.setMeasureNote(g, 3, 'Précis');
        assert.deepEqual([1, 2, 3, 4].map(n => E.noteOwnerAt(g, n).note), ['Large', 'Large', 'Précis', 'Large']);
    });
    test('effacer le texte retire aussi la durée', () => {
        const g = g4();
        E.setMeasureNote(g, 2, 'Doux');
        E.setMeasureNoteSpan(g, 2, 3);
        E.setMeasureNote(g, 2, '');
        assert.equal(g.some(b => b.note || b.noteSpan), false);
        assert.deepEqual(g.map(b => b.measures), [2, 2]);
    });
    test('modifier le texte garde la durée', () => {
        const g = g4();
        E.setMeasureNote(g, 2, 'Doux');
        E.setMeasureNoteSpan(g, 2, 3);
        E.setMeasureNote(g, 2, 'Très doux');
        assert.deepEqual(owner(g, 4), [2, 4]);
        assert.equal(E.noteOwnerAt(g, 3).note, 'Très doux');
    });
    test('pas d\'annotation : durée impossible (-1)', () => {
        assert.equal(E.setMeasureNoteSpan(g4(), 2, 3), -1);
    });
    test('ancien bloc de 4 mesures qui porte l\'annotation : réduire la durée retire bien les mesures en trop', () => {
        const g = [{ ...st(0, 'maj7', 4), note: 'Tacet' }];
        assert.deepEqual(owner(g, 4), [1, 4]);
        E.setMeasureNoteSpan(g, 1, 3);
        assert.deepEqual([1, 2, 3, 4].map(n => owner(g, n)), [[1, 3], [1, 3], [1, 3], null]);
        assert.deepEqual(roots(g), [0, 0, 0, 0]);
        assert.equal(flatMeasureList(g).length, 4);
    });
    test('ancien bloc de 4 mesures : l\'allonger au-delà du bloc fonctionne aussi', () => {
        const g = [{ ...st(0, 'maj7', 2), note: 'Pédale' }, st(5, '7', 2)];
        E.setMeasureNoteSpan(g, 1, 4);
        assert.deepEqual([1, 2, 3, 4].map(n => owner(g, n)), [[1, 4], [1, 4], [1, 4], [1, 4]]);
    });
    test('dupliquer une mesure ne duplique pas la durée ; copier borne la durée à ce qui est copié', () => {
        const g = [st(0, 'maj7', 4)];
        E.setMeasureNote(g, 1, 'A');
        E.setMeasureNoteSpan(g, 1, 4);
        const items = E.measureItems(g, 1, 2);
        assert.equal(items[0].noteSpan, 2);
        assert.equal(items[1].note, undefined);
        const items1 = E.measureItems(g, 1, 1);
        assert.equal(items1[0].noteSpan, undefined);
        E.duplicateMeasureAfter(g, 1);
        assert.equal(g[1].noteSpan, undefined);
    });
    test('couper / supprimer une mesure à l\'intérieur : la durée suit les mesures restantes', () => {
        const g = [st(0, 'maj7', 4)];
        E.setMeasureNote(g, 1, 'A');
        E.setMeasureNoteSpan(g, 1, 4);
        E.deleteRange(g, 2, 2);
        assert.deepEqual(owner(g, 3), [1, 3]);
    });
    test('transposer ne perd pas la durée', () => {
        const g = [st(0, 'maj7', 4)];
        E.setMeasureNote(g, 2, 'A');
        E.setMeasureNoteSpan(g, 2, 3);
        E.transposeRange(g, 1, 4, 2);
        assert.deepEqual(owner(g, 4), [2, 4]);
    });
});


describe('annotations de mesure (export PDF)', () => {
    test('measureNotes : dans l\'ordre, avec leur étendue (bloc ou noteSpan, bornée à la grille)', () => {
        const g = [st(0, 'maj7', 2, { note: 'a' }), st(2, 'm7'), st(7, '7', 1, { note: 'b', noteSpan: 4 }), st(0, 'maj7')];
        const l = E.measureNotes(g);
        assert.equal(l.length, 2);
        assert.deepEqual([l[0].startMeasure, l[0].endMeasure, l[0].note], [1, 2, 'a']);
        assert.deepEqual([l[1].startMeasure, l[1].endMeasure, l[1].span, l[1].stepIndex], [4, 5, 2, 2]);
        assert.deepEqual(E.measureNotes([st(0, 'maj7')]), []);
    });
});

describe('signes de renvoi : pose, unicité et conservation', () => {
    test('Segno au début, D.S. al Coda à la fin d\'une sélection', () => {
        const g = [st(0, 'maj7', 4), st(5, 'maj7', 4)];
        assert.equal(E.setNavMark(g, 2, 'segno'), true);
        assert.equal(E.setNavMark(g, 8, 'jump', 'dsCoda'), true);
        const f = flatMeasureList(g);
        assert.equal(g[f[1].stepIndex].segno, true);
        assert.equal(f[1].measureInStep, 1);
        assert.equal(g[f[7].stepIndex].jump, 'dsCoda');
        assert.equal(total(g), 8);
        assert.deepEqual(E.navMarksOf(g, 2, 2), { segno: true, coda: false, toCoda: false, fine: false, jump: '', fermata: false });
        assert.deepEqual(E.navMarksSummary(g), { segno: 2, coda: 0, toCoda: 0, fine: 0, jump: { measure: 8, kind: 'dsCoda' }, fermata: 0 });
    });
    test('un seul de chaque signe : le poser ailleurs le déplace, re-cliquer le retire, les blocs se refusionnent', () => {
        const g = [st(0, 'maj7', 4)];
        E.setNavMark(g, 2, 'segno');
        assert.equal(g.length, 2);
        E.setNavMark(g, 3, 'segno');
        assert.deepEqual(E.navMarksSummary(g).segno, 3);
        assert.equal(g.filter(x => x.segno).length, 1);
        assert.equal(E.setNavMark(g, 3, 'segno'), false);
        assert.equal(g.length, 1);
        assert.equal(g[0].measures, 4);
    });
    test('renvoi : changer de type le remplace, le même le retire ; valeur vide sans effet ailleurs', () => {
        const g = [st(0, 'maj7', 1), st(2, 'm7', 1)];
        E.setNavMark(g, 2, 'jump', 'dc');
        E.setNavMark(g, 2, 'jump', 'dsFine');
        assert.equal(g[1].jump, 'dsFine');
        E.setNavMark(g, 1, 'jump', '');
        assert.equal(g[1].jump, 'dsFine');
        E.setNavMark(g, 2, 'jump', 'dsFine');
        assert.equal(g[1].jump, undefined);
        assert.equal(E.setNavMark(g, 1, 'nimporte'), false);
    });
    test('un bloc éclaté garde le début (𝄋 ⊕) sur sa 1re partie et la fin (To Coda, Fine, renvoi) sur la dernière', () => {
        const g = [st(0, 'maj7', 4, { segno: true, coda: true, toCoda: true, fine: true, jump: 'dc' })];
        E.isolateMeasure(g, 2);
        assert.equal(g.length, 3);
        assert.equal(g[0].segno && g[0].coda, true);
        assert.equal(!!(g[0].toCoda || g[0].fine || g[0].jump), false);
        assert.equal(g[2].toCoda && g[2].fine && g[2].jump, 'dc');
        assert.equal(!!(g[1].segno || g[1].jump), false);
        E.mergeAround(g, 0, 2);
        assert.equal(g.length, 1, 'refusion : le début reste au début, la fin à la fin');
        assert.equal(g[0].measures, 4);
        assert.equal(g[0].segno && g[0].coda && g[0].toCoda && g[0].fine && g[0].jump, 'dc');
        const h = [st(0, 'maj7', 1, { jump: 'dc' }), st(0, 'maj7', 1), st(0, 'maj7', 1, { segno: true })];
        E.mergeAround(h, 0, 2);
        assert.equal(h.length, 3, 'un renvoi ne passe jamais au milieu d\'un bloc');
    });
    test('copier / dupliquer / effacer', () => {
        const g = [st(0, 'maj7', 1, { segno: true }), st(2, 'm7', 1, { jump: 'ds' })];
        const items = E.measureItems(g, 1, 2);
        assert.equal(items[0].segno, true);
        assert.equal(items[1].jump, 'ds');
        E.duplicateMeasureAfter(g, 1);
        assert.equal(g[1].segno, undefined);
        E.appendCopyOfLast(g);
        assert.equal(g[g.length - 1].jump, undefined);
        E.clearNavMarks(g, 1, total(g));
        assert.deepEqual(E.navMarksSummary(g), { segno: 0, coda: 0, toCoda: 0, fine: 0, jump: null, fermata: 0 });
    });
    test('import / sauvegarde : signes valides gardés, valeurs inconnues ignorées', () => {
        const g = F.sanitizeImportedGrid([st(0, 'maj7', 1, { segno: true, coda: 'oui', jump: 'dsCoda' }), st(2, 'm7', 1, { toCoda: true, fine: true, jump: 'xx' })]);
        assert.equal(g[0].segno, true);
        assert.equal(g[0].coda, undefined);
        assert.equal(g[0].jump, 'dsCoda');
        assert.equal(g[1].toCoda && g[1].fine, true);
        assert.equal(g[1].jump, undefined);
    });
    test('point d\'orgue : posé en fin de mesure, gardé à l\'import, un seul dans la grille', () => {
        const g = [st(0, 'maj7', 4)];
        assert.equal(E.setNavMark(g, 4, 'fermata'), true);
        assert.equal(g[g.length - 1].fermata, true);
        assert.equal(E.navMarksSummary(g).fermata, 4);
        assert.equal(E.navMarksOf(g, 4, 4).fermata, true);
        E.setNavMark(g, 2, 'fermata');
        assert.equal(E.navMarksSummary(g).fermata, 2);
        assert.equal(g.filter(x => x.fermata).length, 1);
        assert.equal(F.sanitizeImportedGrid([st(0, 'maj7', 1, { fermata: true })])[0].fermata, true);
    });
});

describe('fonction tonale : texte libre (fnFree)', () => {
    const F = require('./grid-format.js'), EO = require('./edit-ops.js'), HH = require('./harmony.js'), P = require('./play-order.js');
    const mk = () => [
        { rootIndex: 7, chordId: 'minTriad', scaleId: 'aeolian', measures: 2 },
        { rootIndex: 0, chordId: 'minTriad', scaleId: 'dorian', measures: 1, split: { rootIndex: 2, chordId: '7', scaleId: 'mixolydian' } }];
    const label = (g, i, half, convention) => { const fl = P.flatMeasureList(g); const m = fl[i]; return HH.harmonicFunctionLabel(half ? m.split : m, fl, i, half, null, 7, { convention, mainQuality: 'aeolian' }); };

    test('saisie : signes convertis devant un degré, noms de notes intacts, 12 caractères, pas de balise', () => {
        assert.equal(F.cleanFreeFn('bVI'), '♭VI');
        assert.equal(F.cleanFreeFn('V7b9'), 'V7♭9');
        assert.equal(F.cleanFreeFn('#iv°7'), '♯iv°7');
        assert.equal(F.cleanFreeFn('V de Bb'), 'V de Bb');
        assert.equal(F.cleanFreeFn('I de F#'), 'I de F#');
        assert.equal(F.cleanFreeFn('  péd.   V '), 'péd. V');
        assert.equal(F.cleanFreeFn('<img src=x>abcdefghijkl').includes('<'), false);
        assert.equal(F.cleanFreeFn('abcdefghijklmnop').length, 12);
        assert.equal(F.cleanFreeFn('  <> '), '');
    });

    test('affiché tel quel dans les deux chiffrages ; ne module que si une tonalité est donnée', () => {
        const g = mk();
        EO.setFunctionLabel(g, 1, 0, 'bVI', null, true);
        assert.equal(label(g, 0, 0, 'classic'), '♭VI');
        assert.equal(label(g, 0, 0, 'jazz'), '♭VI');
        assert.equal(g[0].modKey, undefined);
        assert.equal(g[1].fnLabel, undefined, 'la mesure voisine du même bloc n\'est pas touchée');
        EO.setFunctionLabel(g, 1, 0, 'N6', { root: 0, minor: true }, true);
        assert.deepEqual(g[0].modKey, { root: 0, minor: true });
        EO.setFunctionLabel(g, 1, 0, '♭VI'); // lecture du menu : redevient convertible
        assert.equal(g[0].fnFree, undefined);
        assert.equal(label(g, 0, 0, 'classic'), 'VI');
        EO.setFunctionLabel(g, 1, 0, 'N6', null, true); EO.setFunctionLabel(g, 1, 0, null);
        assert.deepEqual(g, mk(), 'retour à Auto : grille d\'origine');
    });

    test('2e accord d\'une mesure, copie et import gardent le texte libre', () => {
        const g = mk();
        EO.setFunctionLabel(g, 3, 1, 'bVI+', null, true);
        assert.equal(label(g, 2, 1, 'classic'), '♭VI+');
        const back = F.sanitizeImportedGrid(JSON.parse(JSON.stringify(g)));
        const bg = Array.isArray(back) ? back : back.grid;
        assert.deepEqual([bg[1].split.fnLabel, bg[1].split.fnFree], ['♭VI+', true]);
        const bare = F.filterGridForExport(g, { ...F.exportOptionsFor('complete'), analysis: false });
        assert.ok(!JSON.stringify(bare).includes('fnFree'));
    });
});
