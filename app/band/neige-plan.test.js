// Tests de l'ostinato « Neige » (band/neige-plan.js) : phrase, notes relevées sur le disque (Cm | Ab/C | Dø/C | G7/B), voix sur
// d'autres accords, rythme en doubles-croches, curseur « Densité », mesures à deux accords, dernier accord, signatures, menu Orchestre.
// Lancer : node --test
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const NG = require('./neige-plan.js');
const G = require('./guitar-plan.js');
const { buildBandPhrase } = require('./phrase-plan.js');
const H = require('./band-helpers.js');
const T = require('../theory.js');
const CAT = require('./band-catalog.js');
const GF = require('../grid/grid-format.js');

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
const METERS = { '2/4': [2, false], '3/4': [3, false], '4/4': [4, false], '6/8': [2, true], '9/8': [3, true], '12/8': [4, true] };
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const nm = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

function playGrid({ meter = '4/4', off = 0, seed = 1, bpm = 123, grid, measures = 16, loop = true, L = 4, density }) {
    const [bpb, ternary] = METERS[meter];
    const env = { transOffset: off, bpm, splitBeat: bpb === 2 ? 1 : 2, findChordObj, density, state: { gtrVoice: null } };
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
            phrase = buildBandPhrase({ lib: H.patternLib(H.meterKey(bpb, ternary), 'guitar'), bpb, ternary, bpm, isCuba: false, groove: 'g-neige', rng: seeded(seed + pi * 7919 + 1) }, pi, 'guitar', phrase);
        }
        const halves = g.split ? [{ rootIndex: g.rootIndex, chordId: g.chordId, scaleId: g.scaleId }, Object.assign({ scaleId: g.split.scaleId }, g.split)] : null;
        const plan = G.buildGuitarPlan(env, bpb, ternary, g, nextStep, isLast, halves, phrase, i, L, L > 1 && i === L - 1, mi);
        out.push({ mi, g, nextStep, halves, bpb, ternary, plan, phrase, isLast, env });
    }
    return out;
}
const st = (rootIndex, chordId, scaleId, measures = 1, bass, split) => Object.assign({ rootIndex, chordId, scaleId, measures }, Number.isInteger(bass) ? { bassRootIndex: bass } : {}, split ? { split } : {});
// « Neige » : Cm | Cm | Ab/C | Ab/C | Dø/C | Dø/C | G7/B | G7/B
const NEIGE_A = [st(0, 'minTriad', 'aeolian', 2), st(8, 'majTriad', 'lydian', 2, 0), st(2, 'm7b5', 'locrian', 2, 0), st(7, '7', 'mixolydianFlat9', 2, 11)];
const realNotes = (e, off = 0) => e.intervals.map(x => x + G.GTR_BASE + off);
// voix jouées (sans l'octave ajoutée) d'une mesure, par case de double-croche
const slots = (plan) => plan.piano.filter(e => e.tok !== 'A').map(e => ({ k: Math.round(e.pos * 4), tok: e.tok, notes: realNotes(e).map(nm) }));

describe('neige : phrase', () => {
    test('le rythme g-neige marque la phrase en binaire, pas en mesure composée', () => {
        const ph = G.guitarPhraseExtras({ groove: 'g-neige', ternary: false, bpm: 123, bpb: 4 }, seeded(3), null, 0);
        assert.equal(ph.neige, true);
        assert.ok(ph.intensity >= 0.3 && ph.intensity <= 0.75);
        assert.equal(G.guitarPhraseExtras({ groove: 'g-neige', ternary: true, bpm: 123, bpb: 4 }, seeded(3), null, 0).neige, undefined);
        assert.deepEqual(NG.neigePhraseExtras({ groove: 'g-cantautor' }, seeded(1), null, 0), {});
    });
});

describe('neige : le relevé du disque', () => {
    test('Cm, Ab/C, Dø/C, G7/B : mêmes notes, mêmes cases que la guitare de « Neige »', () => {
        const run = playGrid({ grid: NEIGE_A, measures: 8, density: 0.6 });
        const expect = {
            0: ['G3', 'C3', 'Eb3', 'C3', 'G3', 'Eb3'],
            2: ['Ab3', 'C3', 'Eb3', 'C3', 'Ab3', 'Eb3'],
            4: ['F3', 'C3', 'D3', 'C3', 'F3', 'D3'],
            6: ['F3', 'B2', 'D3', 'B2', 'F3', 'D3']
        };
        for (const mi of [0, 2, 4, 6]) {
            const s = slots(run[mi].plan).filter(x => x.tok !== 'b');
            assert.deepEqual(s.map(x => x.k), [0, 4, 6, 8, 10, 13], 'cases mesure ' + mi);
            assert.deepEqual(s.map(x => x.notes[0]), expect[mi], 'notes mesure ' + mi);
        }
    });

    test('chaque geste est une seule note (pas d\'accord plaqué), sauf l\'octave ajoutée', () => {
        const run = playGrid({ grid: NEIGE_A, measures: 16, density: 0.6 });
        run.forEach(({ plan }) => plan.piano.forEach(e => assert.equal(e.intervals.length, 1, e.tok)));
        assert.ok(run.every(r => r.plan.classicalGuitar === true && r.plan.drums.length === 0 && r.plan.bass.length === 0));
    });

    test('la note du milieu du « 4 e » passe devant la basse légère qui la précède (plus forte, basse courte et bien séparée)', () => {
        const run = playGrid({ grid: NEIGE_A, measures: 32, density: 0.9 });
        let pairs = 0;
        run.forEach(({ plan }) => {
            const b12 = plan.piano.find(e => e.tok === 'b' && Math.abs(e.pos - 3) < 0.05);
            const m13 = plan.piano.find(e => e.tok === 'M' && e.pos > 3.1 && e.pos < 3.3);
            assert.ok(m13, 'note du milieu sur le « 4 e »');
            if (!b12) return;
            pairs++;
            assert.ok(m13.vel > b12.vel * 1.4, `${m13.vel} / ${b12.vel}`);
            assert.ok(b12.dur <= 0.2 && m13.pos - b12.pos >= 0.2);
            assert.ok(b12.release <= 0.05, 'basse lâchée net');
        });
        assert.ok(pairs >= 10, 'pairs=' + pairs);
    });

    test('aucune note ne déborde sur la syncope du « 4 e » : basses lâchées net, note haute du « 3 et » éteinte avant', () => {
        const beatSec = 60 / 123;
        playGrid({ grid: NEIGE_A, measures: 16, density: 0.6 }).forEach(({ plan, mi }) => {
            const m13 = plan.piano.find(e => e.tok === 'M' && e.pos > 3.1);
            plan.piano.filter(e => e !== m13 && e.pos < m13.pos && e.tok !== 'H').forEach(e => {
                const end = e.pos + e.dur + (e.release || 0.3) / beatSec;
                assert.ok(end <= m13.pos + 0.12, `mesure ${mi} : ${e.tok} à ${e.pos.toFixed(2)} sonne jusqu'à ${end.toFixed(2)}`);
            });
        });
    });

    test('les basses légères (case 12, case 15) ne jouent que la basse de l\'accord ou une approche', () => {
        const run = playGrid({ grid: NEIGE_A, measures: 32, density: 0.9 });
        let light = 0;
        run.forEach(({ plan, g }) => plan.piano.filter(e => e.tok === 'b').forEach(e => {
            light++;
            const pc = ((realNotes(e)[0] % 12) + 12) % 12;
            assert.equal(pc, Number.isInteger(g.bassRootIndex) ? g.bassRootIndex : g.rootIndex);
        }));
        assert.ok(light >= 20, 'light=' + light);
    });
});

describe('neige : voix sur d\'autres accords', () => {
    const voiceOf = (cs, prev, off = 0) => NG.neigeVoice({ transOffset: off, findChordObj }, cs, prev || null);
    test('jamais de seconde serrée, notes au-dessus de la basse, dans le registre du disque', () => {
        let prev = null;
        for (const [id] of Object.entries({ maj7: 1, m7: 1, '7': 1, m7b5: 1, dim7: 1, '7sus4': 1, maj7sharp11: 1, majTriad: 1, minTriad: 1, '9': 1, '6': 1, augTriad: 1 })) {
            for (let r = 0; r < 12; r++) {
                for (const bass of [null, (r + 4) % 12, (r + 10) % 12]) {
                    const cs = Object.assign({ rootIndex: r, chordId: id }, bass === null ? {} : { bassRootIndex: bass });
                    const v = voiceOf(cs, prev);
                    prev = v;
                    const [lo, hi] = v.up;
                    assert.ok(hi - lo >= 3 && hi - lo <= 9, `${id} ${r} : ${lo}-${hi}`);
                    assert.ok(lo > v.bass && lo >= 46 && hi <= 69, `${id} ${r}`);
                    assert.ok(v.bass >= 40 && v.bass <= 51);
                }
            }
        }
    });
    test('la tierce est gardée quand la basse ne la joue pas ; un accord sus garde sa quarte', () => {
        const pcs = (v) => v.up.map(x => x % 12);
        assert.ok(pcs(voiceOf({ rootIndex: 7, chordId: '7' })).includes(11));             // G7 : si
        assert.ok(pcs(voiceOf({ rootIndex: 5, chordId: 'minTriad', bassRootIndex: 8 })).includes(5) || pcs(voiceOf({ rootIndex: 5, chordId: 'minTriad', bassRootIndex: 8 })).includes(0));
        assert.ok(pcs(voiceOf({ rootIndex: 7, chordId: '7sus4' })).includes(0));           // G7sus4 : do
    });
    test('dans toutes les tonalités, la même forme serrée que sur le disque (Xm : tierce et quinte juste au-dessus de la basse, de sol2 à mi♭3)', () => {
        for (let r = 0; r < 12; r++) {
            const v = voiceOf({ rootIndex: r, chordId: 'minTriad' });
            if (v.bass < 43) continue;      // mi2, fa2, fa♯2 : cordes graves à vide, voix posée plus haut
            assert.equal(v.up[1] - v.up[0], 4, 'tonalité ' + r);
            assert.ok(v.up[0] - v.bass >= 2 && v.up[0] - v.bass <= 4, 'tonalité ' + r);
        }
    });
    test('mode Si♭ : la grille écrite en ré mineur sonne exactement comme le relevé en do mineur', () => {
        const D_A = [st(2, 'minTriad', 'aeolian', 2), st(10, 'majTriad', 'lydian', 2, 2), st(4, 'm7b5', 'locrian', 2, 2), st(9, '7', 'phrygianDominant', 2, 1)];
        const a = playGrid({ grid: NEIGE_A, measures: 8, density: 0.6, seed: 5 });
        const b = playGrid({ grid: D_A, measures: 8, density: 0.6, seed: 5, off: -2 });
        for (let mi = 0; mi < 8; mi++) {
            assert.deepEqual(b[mi].plan.piano.map(e => realNotes(e, -2)), a[mi].plan.piano.map(e => realNotes(e)), 'mesure ' + mi);
        }
    });
    test('la transposition (Si♭, Mi♭) déplace la basse et les voix', () => {
        const a = voiceOf({ rootIndex: 0, chordId: 'minTriad' }, null, 0);
        const b = voiceOf({ rootIndex: 0, chordId: 'minTriad' }, null, -2);
        assert.equal((b.bass % 12 + 12) % 12, 10);
        assert.notDeepEqual(a.up, b.up);
    });
});

describe('neige : curseur « Densité »', () => {
    const count = (d) => playGrid({ grid: NEIGE_A, measures: 32, density: d }).reduce((n, r) => n + r.plan.piano.length, 0);
    test('plus de notes quand la densité monte', () => {
        const lo = count(0), mid = count(0.6), hi = count(1);
        assert.ok(lo < mid && mid < hi, `${lo} ${mid} ${hi}`);
        assert.equal(NG.neigeTier(0), 0); assert.equal(NG.neigeTier(undefined), 1); assert.equal(NG.neigeTier(0.95), 2);
    });
});

describe('neige : signatures, deux accords, fin', () => {
    for (const meter of ['2/4', '3/4', '4/4']) {
        test(`${meter} : notes dans la mesure, basse sur le 2, note haute sur le 1`, () => {
            const run = playGrid({ meter, grid: NEIGE_A, measures: 12 });
            run.forEach(({ plan, bpb, mi }) => {
                plan.piano.forEach(e => {
                    assert.ok(e.pos >= 0 && e.pos < bpb, 'pos ' + e.pos);
                    assert.ok(e.dur > 0 && e.vel > 0 && e.vel <= 1);
                });
                assert.equal(plan.piano[0].pos, 0);
                assert.equal(plan.piano[0].tok, 'H', 'mesure ' + mi);
                assert.ok(plan.piano.some(e => e.tok === 'B' && Math.abs(e.pos - 1) < 0.05));
            });
        });
    }
    test('cellules : bonne longueur, la note du milieu de la 2e moitié sur le « 4 e »', () => {
        for (const bpb of [2, 3, 4, 5, 6]) assert.equal(NG.neigeCellFor(bpb).length, bpb * 4);
        assert.equal(NG.neigeCellFor(4).join(' '), 'H . . . B . M . B . h . . M . .');
    });
    test('mesure composée : la guitare garde son jeu classique', () => {
        const run = playGrid({ meter: '6/8', grid: NEIGE_A, measures: 4 });
        run.forEach(({ plan }) => assert.ok(!plan.piano.some(e => e.tok === 'H' || e.tok === 'M')));
    });
    test('mesure à deux accords : la seconde moitié prend la basse et les notes du second accord', () => {
        const grid = [st(0, 'minTriad', 'aeolian', 1, null, { rootIndex: 7, chordId: '7', scaleId: 'mixolydian', bassRootIndex: 11 })];
        const run = playGrid({ grid, measures: 2 });
        const p = run[0].plan.piano;
        const second = p.filter(e => e.pos >= 2 - 0.05 && e.tok !== 'A');
        assert.ok(second.length >= 2);
        assert.ok(second.some(e => e.tok === 'B' && realNotes(e)[0] % 12 === 11));
        assert.ok(p.filter(e => e.pos < 1.9).every(e => [0, 3, 7].includes(realNotes(e)[0] % 12)));
    });
    test('dernier accord de la grille : basse et accord égrenés, qui résonnent', () => {
        const run = playGrid({ grid: NEIGE_A, measures: 8, loop: false });
        const last = run[7].plan.piano;
        assert.equal(last.length, 1);
        assert.equal(last[0].tok, 'R');
        assert.ok(last[0].intervals.length >= 3 && last[0].dur > 4 && last[0].roll > 0.05);
    });
});

describe('neige : menu Orchestre et fichiers', () => {
    test('rythme de la formation Guitare, avec son entrée et son nom', () => {
        assert.ok(CAT.BAND_FORMATIONS.guitar.grooves.includes('g-neige'));
        const e = CAT.bandMenuEntry('neige');
        assert.equal(e.band, 'guitar'); assert.equal(e.groove, 'g-neige'); assert.ok(!e.tempo);
        assert.equal(CAT.bandDisplayName('guitar', 'g-neige'), 'Neige (ostinato)');
        assert.ok(CAT.bandGrooveSelect('guitar', 'g-neige').options.some(o => o.value === 'g-neige'));
        assert.equal(CAT.bandMenuValue('guitar', 'g-neige'), 'neige');
    });
    test('un fichier de grille avec l\'orchestre Guitare et le rythme g-neige se relit', () => {
        const s = GF.sanitizeImportedSettings({ key: 0, quality: 'aeolian', bpm: 123, timeSignature: '4/4', orchestration: { style: 'guitar', groove: 'g-neige' } });
        assert.equal(s.orchestration.style, 'guitar');
        assert.equal(s.orchestration.groove, 'g-neige');
    });
});
