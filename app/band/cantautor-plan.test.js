// Tests de la guitare « chanson / cantautor » (band/cantautor-plan.js) : phrase, motifs grattés dans toutes les signatures,
// curseur « Densité », montée de l'accompagnement, fin de phrase, dernier accord, mesures à deux accords, menu Orchestre.
// Lancer : node --test
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const C = require('./cantautor-plan.js');
const G = require('./guitar-plan.js');
const { buildBandPhrase } = require('./phrase-plan.js');
const H = require('./band-helpers.js');
const T = require('../theory.js');
const CAT = require('./band-catalog.js');

function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const findChordObj = (id) => T.lookupChord(id) || T.chordTypes.maj[0];
const mod12 = (n) => ((n % 12) + 12) % 12;
const METERS = { '2/4': [2, false], '3/4': [3, false], '4/4': [4, false], '6/8': [2, true], '9/8': [3, true], '12/8': [4, true] };

function playGrid({ meter = '4/4', off = 0, seed = 1, bpm = 66, grid, measures = 16, loop = true, L = 4, density }) {
    const [bpb, ternary] = METERS[meter];
    const env = { transOffset: off, bpm, splitBeat: bpb === 2 ? 1 : (bpb === 3 ? 2 : 2), findChordObj, density, state: { gtrVoice: null } };
    const flat = [];
    grid.forEach(g => { for (let k = 0; k < (g.measures || 1); k++) flat.push({ g, k }); });
    let phrase = null;
    const out = [];
    for (let mi = 0; mi < measures; mi++) {
        const { g, k } = flat[mi % flat.length];
        const isLast = k === (g.measures || 1) - 1;
        const nx = flat[(mi + 1) % flat.length];
        const hasNext = loop || mi + 1 < measures;
        const nextStep = hasNext ? (isLast ? nx.g : g) : null;
        const pi = Math.floor(mi / L), i = mi % L;
        if (!phrase || phrase.index !== pi) {
            phrase = buildBandPhrase({ lib: H.patternLib(H.meterKey(bpb, ternary), 'guitar'), bpb, ternary, bpm, isCuba: false, groove: 'g-cantautor', rng: seeded(seed + pi * 7919 + 1) }, pi, 'guitar', phrase);
        }
        const halves = g.split ? [{ rootIndex: g.rootIndex, chordId: g.chordId, scaleId: g.scaleId }, { rootIndex: g.split.rootIndex, chordId: g.split.chordId, scaleId: g.split.scaleId }] : null;
        const plan = G.buildGuitarPlan(env, bpb, ternary, g, nextStep, isLast, halves, phrase, i, L, L > 1 && i === L - 1, mi);
        out.push({ mi, g, nextStep, halves, bpb, ternary, plan, phrase, isLast, env });
    }
    return out;
}
const st = (rootIndex, chordId, scaleId, measures = 1, split) => ({ rootIndex, chordId, scaleId, measures, split });
// « Palabras para Julia » (ré mineur) : Rém Do Si♭ La7, Fa Fa Solm Rém La7 Rém
const JULIA = [st(2, 'minTriad', 'aeolian'), st(0, 'majTriad', 'ionian'), st(10, 'majTriad', 'ionian'), st(9, '7', 'mixolydianFlat13'),
    st(5, 'majTriad', 'ionian', 2), st(7, 'minTriad', 'aeolian'), st(2, 'minTriad', 'aeolian'), st(9, '7', 'mixolydianFlat13'), st(2, 'minTriad', 'aeolian')];
const GTR_BASE = G.GTR_BASE;
const realNotes = (e, off = 0) => e.intervals.map(x => x + GTR_BASE + off);

describe('cantautor : phrase', () => {
    test('le rythme g-cantautor marque la phrase, en binaire comme en composé', () => {
        for (const ternary of [false, true]) {
            const ph = G.guitarPhraseExtras({ groove: 'g-cantautor', ternary, bpm: 70, bpb: 4 }, seeded(3), null, 0);
            assert.equal(ph.cantautor, true);
            assert.ok(ph.intensity >= 0.25 && ph.intensity <= 0.9);
        }
        assert.deepEqual(C.cantautorPhraseExtras({ groove: 'g-baden' }, seeded(1), null, 0), {});
        assert.equal(G.guitarPhraseExtras({ groove: '', ternary: false, bpm: 70, bpb: 4 }, seeded(3), null, 0).cantautor, undefined);
    });

    test("l'accompagnement monte d'une phrase à l'autre, puis repart plus calme", () => {
        let prev = null, rises = 0, resets = 0;
        for (let k = 0; k < 40; k++) {
            const ph = Object.assign({ style: 'guitar' }, C.cantautorPhraseExtras({ groove: 'g-cantautor' }, seeded(11 + k), prev, k));
            if (prev) { if (ph.intensity > prev.intensity) rises++; if (prev.intensity > 0.84 && ph.intensity < 0.55) resets++; }
            prev = ph;
        }
        assert.ok(rises >= 24, 'rises=' + rises);
        assert.ok(resets >= 1, 'resets=' + resets);
    });
});

describe('cantautor : motifs grattés', () => {
    for (const meter of Object.keys(METERS)) {
        test(`${meter} : coups dans la mesure, basse au premier temps, guitare seule sans percussions`, () => {
            const run = playGrid({ meter, grid: JULIA, measures: 24 });
            run.forEach(({ plan, bpb, mi, g }) => {
                assert.equal(plan.classicalGuitar, true);
                assert.equal(plan.drums.length, 0);
                assert.equal(plan.bass.length, 0);
                assert.ok(plan.piano.length >= 2, 'mesure ' + mi);
                plan.piano.forEach(e => {
                    assert.ok(e.pos >= 0 && e.pos < bpb, 'pos ' + e.pos);
                    assert.ok(e.dur > 0 && e.vel > 0 && e.vel <= 1);
                    realNotes(e).forEach(n => assert.ok(n >= 40 && n <= 81, 'hauteur ' + n));
                });
                const first = plan.piano[0];
                assert.equal(first.pos, 0);
                // le premier geste contient la basse de l'accord (fondamentale)
                const low = Math.min(...realNotes(first));
                assert.equal(mod12(low), mod12(g.rootIndex), 'mesure ' + mi + ' ' + first.tok);
            });
        });
    }

    test('les coups montants vont de l\'aigu vers le grave, les coups descendants du grave vers l\'aigu', () => {
        const run = playGrid({ grid: JULIA, measures: 16, density: 0.9 });
        const all = run.flatMap(r => r.plan.piano);
        assert.ok(all.some(e => e.tok === 'U' && e.dir === -1));
        all.filter(e => e.tok === 'D' || e.tok === 'd').forEach(e => assert.equal(e.dir, 1));
        all.filter(e => e.intervals.length > 1).forEach(e => assert.ok(e.roll > 0 && e.roll < 0.06));
    });

    test('motifs : bonnes longueurs de cellule pour toutes les signatures et tous les niveaux', () => {
        for (const [bpb, ternary] of Object.values(METERS)) {
            for (let t = 0; t < 4; t++) for (let v = 0; v < 3; v++) {
                const cell = C.ctaCellFor(bpb, ternary, t, v);
                assert.equal(cell.length, bpb * (ternary ? 3 : 4));
                cell.forEach(tok => assert.match(tok, /^[BbDdUux.]$/));
                assert.match(cell[0], /^[BD]$/);
            }
        }
    });
});

describe('cantautor : curseur « Densité »', () => {
    test('niveaux : 0 → ballade, 0,6 → va-et-vient, 1 → rasgueo', () => {
        assert.equal(C.ctaTier(0, 0), 0);
        assert.equal(C.ctaTier(0.35, 0), 1);
        assert.equal(C.ctaTier(0.6, 0), 2);
        assert.equal(C.ctaTier(undefined, 0), 2);
        assert.equal(C.ctaTier(1, 0), 3);
        assert.equal(C.ctaTier(1, 1), 3);
        assert.equal(C.ctaTier(0, -1), 0);
    });

    test('plus de coups quand la densité monte', () => {
        const count = (d) => playGrid({ grid: JULIA, measures: 32, density: d }).reduce((a, r) => a + r.plan.piano.length, 0);
        const lo = count(0), mid = count(0.6), hi = count(1);
        assert.ok(lo < mid && mid < hi, `${lo} ${mid} ${hi}`);
        assert.ok(hi > lo * 2, `${lo} ${hi}`);
    });

    test('tempo rapide : plus de doubles-croches faibles', () => {
        const run = playGrid({ grid: JULIA, measures: 16, density: 1, bpm: 160 });
        run.forEach(({ plan }) => plan.piano.filter(e => e.tok !== 'r').forEach(e => {
            const k = Math.floor(e.pos * 4 + 1e-6);
            assert.equal(k % 2, 0, 'pos ' + e.pos + ' ' + e.tok);
        }));
    });
});

describe('cantautor : enchaînements et fin', () => {
    test("fins de phrase : rasgueo en trois coups ou basse d'approche, sur un changement d'accord", () => {
        let flourish = 0, approach = 0;
        for (let seed = 1; seed <= 12; seed++) {
            playGrid({ grid: JULIA, measures: 32, seed }).forEach(({ plan, bpb }) => {
                const r = plan.piano.filter(e => e.tok === 'r');
                if (r.length) { flourish++; assert.equal(r.length, 3); assert.ok(r[0].pos >= bpb - 0.5 - 1e-9); }
                if (plan.piano.some(e => e.tok === 'A')) approach++;
            });
        }
        assert.ok(flourish > 0, 'flourish');
        assert.ok(approach > 0, 'approach');
    });

    test('dernier accord de la grille (sans boucle) : un grand coup roulé qui résonne', () => {
        const run = playGrid({ grid: JULIA, measures: 10, loop: false });
        const last = run[run.length - 1].plan.piano;
        assert.equal(last.length, 1);
        assert.equal(last[0].tok, 'R');
        assert.ok(last[0].dur > 4 && last[0].roll >= 0.04);
    });

    test('mesure à deux accords : le second accord sonne au milieu de la mesure, avec sa basse', () => {
        const grid = [st(2, 'minTriad', 'aeolian', 1, { rootIndex: 9, chordId: '7', scaleId: 'mixolydianFlat13' }), st(2, 'minTriad', 'aeolian')];
        for (const meter of ['4/4', '3/4', '6/8']) {
            const run = playGrid({ meter, grid, measures: 8 });
            run.filter(r => r.halves).forEach(({ plan, env }) => {
                const at = plan.piano.filter(e => Math.abs(e.pos - env.splitBeat) < 1e-6);
                assert.ok(at.length >= 1, meter);
                assert.ok(at.some(e => realNotes(e).some(n => mod12(n) === 9 && n <= 55)), meter + ' basse de La7');
            });
        }
    });

    test('transposition : les hauteurs suivent le décalage', () => {
        const a = playGrid({ grid: JULIA, measures: 4, off: 0 })[0].plan.piano[0];
        const b = playGrid({ grid: JULIA, measures: 4, off: -2 })[0].plan.piano[0];
        assert.equal(mod12(Math.min(...realNotes(a))), 2);
        assert.equal(mod12(Math.min(...realNotes(b, -2))), 0);
    });
});

describe('cantautor : menu Orchestre', () => {
    test("l'orchestre Guitare propose le rythme, qui garde la signature et le tempo de la grille", () => {
        assert.ok(CAT.BAND_FORMATIONS.guitar.grooves.includes('g-cantautor'));
        const e = CAT.bandMenuEntry('cantautor');
        assert.equal(e.band, 'guitar'); assert.equal(e.groove, 'g-cantautor'); assert.ok(!e.tempo);
        assert.equal(CAT.bandDisplayName('guitar', 'g-cantautor'), 'Cantautor');
        assert.ok(CAT.bandGrooveSelect('guitar', 'g-cantautor').options.some(o => o.value === 'g-cantautor'));
        assert.equal(CAT.bandGrooveSelect('guitar', 'g-cantautor').value, 'g-cantautor');
        assert.ok(CAT.bandAllGrooves().includes('g-cantautor'));
        assert.equal(CAT.bandMenuValue('guitar', 'g-cantautor'), 'cantautor');
    });
});
