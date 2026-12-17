// Tests des chemins harmoniques (ui/harmony-paths.js).
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const HP = require('./harmony-paths.js');
const { flatMeasureList } = require('../grid/play-order.js');

const [C, Db, D, E, F, G, A, Bb] = [0, 1, 2, 4, 5, 7, 9, 10];
const b = (rootIndex, chordId, x = {}) => ({ rootIndex, chordId, scaleId: 'ionian', measures: 1, ...x });
const links = (grid, opts = {}) => HP.harmonyLinks(grid, flatMeasureList(grid), opts).map(l => `${l.kind} ${l.from.i}${l.from.half ? 'b' : ''}>${l.to.i}${l.to.half ? 'b' : ''}`).sort();

describe('harmonyLinks', () => {
    test('anatole : A7 → Dm7 → G7 → C', () => {
        assert.deepEqual(links([b(C, 'maj7'), b(A, '7'), b(D, 'm7'), b(G, '7'), b(C, '6')]), ['V 1>2', 'V 3>4', 'iiV 2>3']);
    });
    test('grille de référence : deux accords par mesure, pivot en sol mineur', () => {
        const g = [b(G, 'minTriad'), b(D, '9'), b(G, 'minTriad', { measures: 2 }),
            b(C, 'm9', { split: b(F, '7'), modKey: { root: Bb, minor: false }, fnLabel: 'ii de Bb' }), b(Bb, 'majTriad'), b(F, '7'), b(Bb, 'majTriad'),
            b(D, 'm7b5', { split: b(G, '7') }), b(C, 'minTriad', { fnLabel: 'ii = iv', modKey: { root: G, minor: true } }), b(D, '7'), b(G, 'minTriad')];
        assert.deepEqual(links(g, { mainKey: G, mainQuality: 'aeolian' }), ['V 10>11', 'V 1>2', 'V 4b>5', 'V 6>7', 'V 8b>9', 'cycle 3>4', 'iiV 4>4b', 'iiV 8>8b']);
    });
    test('substitut de triton : flèche subV', () => {
        assert.deepEqual(links([b(D, 'm7'), b(Db, '7'), b(C, 'maj7')]), ['iisubV 0>1', 'subV 1>2']);
    });
    test('crochet à petit rond : iii → vi → ii, triades mineures comprises ; ni I → IV, ni accord mineur à septième majeure', () => {
        assert.deepEqual(links([b(E, 'm7'), b(A, 'm7'), b(D, 'm7'), b(G, '7'), b(C, 'maj7')]), ['V 3>4', 'cycle 0>1', 'cycle 1>2', 'iiV 2>3']);
        assert.deepEqual(links([b(A, 'minTriad'), b(D, 'minTriad')]), ['cycle 0>1']);
        assert.deepEqual(links([b(C, 'maj7'), b(F, 'maj7')]), []);
        assert.deepEqual(links([b(A, 'mmaj7'), b(D, 'm7')]), []);
    });
    test('ii–V sans résolution : crochet seul ; cadence rompue : pas de flèche', () => {
        assert.deepEqual(links([b(D, 'm7'), b(G, '7'), b(A, 'm7')]), ['iiV 0>1']);
    });
    test('blues : I7 → IV7 sans flèche, sauf si on le note V7/IV ; i – IV7 n\'est pas un ii–V', () => {
        assert.deepEqual(links([b(C, '7'), b(F, '7'), b(C, '7')]), []);
        assert.deepEqual(links([b(C, '7', { fnLabel: 'V7/IV' }), b(F, '7')]), ['V 0>1']);
        assert.deepEqual(links([b(G, 'm7'), b(C, '7'), b(G, 'm7')], { mainKey: G, mainQuality: 'dorian' }), []);
    });
    test('une autre fonction choisie retire la flèche ; VI7 (dominante étendue) la garde', () => {
        assert.deepEqual(links([b(A, '7', { fnLabel: '♭VII7/VII' }), b(D, 'm7')]), []);
        assert.deepEqual(links([b(A, '7', { fnLabel: 'coul.', fnFree: true }), b(D, 'm7')]), []);
        assert.deepEqual(links([b(A, '7', { fnLabel: 'VI7' }), b(D, 'm7')]), ['V 0>1']);
    });
    test('accord répété et G7sus4 → G7 : un seul lien, depuis le dernier', () => {
        assert.deepEqual(links([b(D, 'm7', { measures: 2 }), b(G, '7sus4'), b(G, '7'), b(C, 'maj7')]), ['V 3>4', 'iiV 1>2']);
    });
    test('triade de dominante : V → I oui, I → IV non', () => {
        assert.deepEqual(links([b(C, 'majTriad'), b(F, 'majTriad'), b(G, 'majTriad'), b(C, 'majTriad')]), ['V 2>3']);
    });
    test('pas de lien de la 1re à la 2e fin, ni après un renvoi', () => {
        const g = [b(C, 'maj7'), b(G, '7'), b(C, 'maj7')];
        assert.deepEqual(links(g, { effVolta: [0, 1, 2] }), []);
        assert.deepEqual(links([b(C, 'maj7'), b(G, '7', { jump: 'dcCoda' }), b(C, 'maj7')]), []);
    });
});

describe('tracés', () => {
    const rows = [{ left: 10, right: 390, top: 20, bottom: 84 }, { left: 10, right: 390, top: 20, bottom: 84 }];
    const at = (pos) => ({ row: pos.i < 4 ? 0 : 1, x: 50 + (pos.i % 4) * 95, w: 30 });
    const L = (kind, i, j) => [{ kind, from: { i, half: 0 }, to: { i: j, half: 0 } }];
    test('même ligne : un tracé ; changement de ligne : sort à droite, reprend à gauche', () => {
        const one = HP.harmonyPathsLayout(L('V', 1, 2), rows, at);
        assert.deepEqual(one.map(r => r.arrows.length), [1, 0]);
        const two = HP.harmonyPathsLayout(L('V', 3, 4), rows, at);
        assert.deepEqual(two.map(r => r.arrows.length), [1, 1]);
        assert.match(two[0].arrows[0].d, / 390 [\d.]+$/);
        assert.match(two[1].arrows[0].d, /^M10 /);
        const br = HP.harmonyPathsLayout(L('iiV', 3, 4), rows, at);
        assert.deepEqual(br.map(r => r.brackets.length), [1, 1]);
        assert.match(br[0].brackets[0].d, /^M335 86/);
        assert.match(br[0].brackets[0].d, / 390 [\d.]+$/);
        assert.match(br[1].brackets[0].d, /^M10 91/);
    });
    test('crochet à rond : un cercle, arrêté avant l\'accord visé ; crochet ii–subV en pointillés', () => {
        const c = HP.harmonyPathsLayout(L('cycle', 0, 1), rows, at)[0].brackets[0];
        assert.ok(c.circle && c.circle.x > 50 && c.circle.x < 145);
        assert.match(c.d, /L139 /);
        assert.match(HP.harmonyPathsSvg(HP.harmonyPathsLayout(L('cycle', 0, 1), rows, at)[0]), /<circle /);
        assert.equal(HP.harmonyPathsLayout(L('cycle', 3, 4), rows, at).filter(r => r.brackets[0].circle).length, 1);
        assert.match(HP.harmonyPathsSvg(HP.harmonyPathsLayout(L('iisubV', 0, 1), rows, at)[0]), /stroke-dasharray/);
    });
    test('substitut en pointillés ; ligne sans lien : rien', () => {
        const r = HP.harmonyPathsLayout(L('subV', 1, 2), rows, at);
        assert.match(HP.harmonyPathsSvg(r[0]), /stroke-dasharray/);
        assert.equal(HP.harmonyPathsSvg(r[1]), '');
    });
});

describe('export PDF : harmonyPrintHtml', () => {
    const cell = (x = {}) => ({ rs: false, re: false, split: 0, ...x });
    const L = (kind, i, hi, j, hj) => [{ kind, from: { i, half: hi }, to: { i: j, half: hj } }];
    test('flèche au-dessus, crochet dessous, seulement sur les lignes concernées', () => {
        const r = HP.harmonyPrintHtml([...L('V', 1, 0, 2, 0), ...L('cycle', 0, 0, 1, 0)], [[cell(), cell(), cell(), cell()], [cell()]]);
        assert.match(r[0].top, /is-top/); assert.match(r[0].bottom, /is-bottom[\s\S]*<circle/);
        assert.deepEqual(r[1], { top: '', bottom: '' });
        assert.ok(!/NaN|undefined/.test(r[0].top + r[0].bottom));
    });
    test('passage à la ligne depuis une ligne incomplète : sort au bord de la dernière mesure', () => {
        const r = HP.harmonyPrintHtml(L('V', 1, 0, 2, 0), [[cell(), cell()], [cell(), cell()]]);
        const x = parseFloat(/<svg x="([\d.]+)%/.exec(r[0].top)[1]);
        assert.ok(x > 45 && x < 50, 'bord droit de la 2e case : ' + x);
        assert.match(r[1].top, /M0 /);
    });
    test('mesure à deux accords : chaque moitié a sa position', () => {
        const r = HP.harmonyPrintHtml(L('iiV', 0, 0, 0, 1), [[cell({ split: 3 })]]);
        assert.match(r[0].bottom, /d="M/);
    });
});
