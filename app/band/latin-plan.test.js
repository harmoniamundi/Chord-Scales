// Tests de l'orchestre Latin (band/latin-plan.js). Lancer : node --test
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { latinPhraseExtras, buildLatinPlan } = require('./latin-plan.js');
const T = require('../theory.js');

function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const Dm7 = { rootIndex: 2, chordId: 'm7', scaleId: 'dorian' };
const G7 = { rootIndex: 7, chordId: '7', scaleId: 'mixolydian' };
const Cmaj7 = { rootIndex: 0, chordId: 'maj7', scaleId: 'ionian' };
const freshState = () => ({ latVoice: null, latTie: false, latRunAt: -9, bandLastFill: false });
const mkEnv = (state = freshState(), transOffset = 0) => ({
    transOffset, state, findChordObj: (id) => T.lookupChord(id) || T.chordTypes.maj[0]
});
const ctx = (over = {}) => ({ isCuba: false, bpm: 100, groove: undefined, ...over });
const mkPhrase = (seed, c = ctx(), extra = {}) => ({ rng: seeded(seed), style: 'latin', fill: false, lift: false, ...latinPhraseExtras(c, seeded(seed * 31), null, seed % 3), ...extra });
function plan({ step = Dm7, nextStep = G7, last = false, halves = null, seed = 1, i = 0, L = 4, isTurn = false, m = 0, env = mkEnv(), ph = mkPhrase(seed) } = {}) {
    return buildLatinPlan(env, step, nextStep, last, halves, ph, i, L, isTurn, m);
}

describe('latinPhraseExtras (choix du rythme)', () => {
    test('orchestre Cuba : toujours le rythme afro', () => {
        for (let s = 1; s <= 60; s++) assert.equal(latinPhraseExtras(ctx({ isCuba: true }), seeded(s), null, s % 3).groove, 'afro');
    });
    test('orchestre Brasil : jamais afro quand rien n’est imposé ; bossa ou samba', () => {
        for (let s = 1; s <= 100; s++) {
            const g = latinPhraseExtras(ctx(), seeded(s), null, s % 3).groove;
            assert.ok(['bossa', 'samba'].includes(g), g);
        }
    });
    test('un rythme imposé (tango, samba, piazzolla) est respecté', () => {
        for (const groove of ['tango', 'samba', 'piazzolla']) {
            for (let s = 1; s <= 20; s++) assert.equal(latinPhraseExtras(ctx({ groove }), seeded(s), null, 0).groove, groove);
        }
    });
    test('tempo lent → plutôt bossa, tempo rapide → plutôt samba', () => {
        const count = (bpm, g) => Array.from({ length: 300 }, (_, s) => latinPhraseExtras(ctx({ bpm }), seeded(s + 1), null, 0).groove).filter(x => x === g).length;
        assert.ok(count(90, 'bossa') > count(90, 'samba'));
        assert.ok(count(200, 'samba') > count(200, 'bossa'));
    });
    test('intensité entre 0,25 et 1', () => {
        for (let s = 1; s <= 100; s++) {
            const I = latinPhraseExtras(ctx(), seeded(s), s % 2 ? null : { style: 'latin', intensity: 0.9, groove: 'bossa' }, s % 3).intensity;
            assert.ok(I >= 0.25 && I <= 1, `${I}`);
        }
    });
});

describe('buildLatinPlan', () => {
    for (const groove of ['bossa', 'samba', 'afro', 'tango']) {
        test(`${groove} : guitare, basse et batterie dans la mesure, vélocités valides`, () => {
            for (let seed = 1; seed <= 50; seed++) {
                const c = ctx({ groove: groove === 'afro' ? undefined : groove, isCuba: groove === 'afro' });
                const p = plan({ seed, i: seed % 4, m: seed % 4, isTurn: seed % 5 === 0, last: seed % 2 === 0, ph: mkPhrase(seed, c, { fill: seed % 3 === 0 }) });
                for (const kind of ['piano', 'bass', 'drums']) {
                    assert.ok(Array.isArray(p[kind]), kind);
                    for (const e of p[kind]) {
                        assert.ok(e.pos >= 0 && e.pos < 4 + 1e-6, `${groove} ${kind} pos ${e.pos}`);
                        assert.ok(e.vel > 0 && e.vel <= 1.2, `${groove} ${kind} vel ${e.vel}`);
                    }
                }
                assert.ok(p.bass.length > 0 && p.drums.length > 0, `${groove} vide (graine ${seed})`);
            }
        });
    }
    test('déterministe', () => {
        assert.deepEqual(plan({ seed: 12 }), plan({ seed: 12 }));
    });
    test('mesure coupée en deux accords : basse dans chaque moitié', () => {
        for (let seed = 1; seed <= 30; seed++) {
            const p = plan({ halves: [Dm7, G7], nextStep: Cmaj7, seed });
            assert.ok(p.bass.some(b => b.pos < 2), `1re moitié (graine ${seed})`);
            assert.ok(p.bass.some(b => b.pos >= 2 - 1e-6), `2de moitié (graine ${seed})`);
        }
    });
});

describe('mémoire entre les mesures (env.state)', () => {
    test('le voicing de la guitare est mémorisé', () => {
        const state = freshState();
        plan({ env: mkEnv(state) });
        assert.ok(state.latVoice && state.latVoice.v.length >= 3);
        assert.equal(state.latVoice.key, '2:m7');
    });
    test('latTie reste un booléen après chaque mesure', () => {
        for (let seed = 1; seed <= 40; seed++) {
            const state = freshState();
            plan({ env: mkEnv(state), seed, last: true, nextStep: Cmaj7 });
            assert.equal(typeof state.latTie, 'boolean');
        }
    });
    test('latRunAt ne vaut que -9 (aucune phrase) ou le numéro de la mesure qui vient d’être jouée', () => {
        for (let seed = 1; seed <= 60; seed++) {
            const state = freshState();
            plan({ env: mkEnv(state), seed, m: 3, isTurn: true });
            assert.ok(state.latRunAt === -9 || state.latRunAt === 3, `${state.latRunAt}`);
        }
    });
});

describe('bossa nova', () => {
    const bossaPh = (seed, extra = {}) => mkPhrase(seed, ctx({ groove: 'bossa', bpm: 130 }), { claveOn: true, fill: false, ...extra });
    const rim = (p) => p.drums.filter(e => e.drum === 'rim').map(e => e.pos);
    test('clave de bossa au cross-stick : 1, 2&, 4 puis 2, 3&', () => {
        for (let seed = 1; seed <= 40; seed++) {
            assert.deepEqual(rim(plan({ seed, m: 0, ph: bossaPh(seed) })), [0, 1.5, 3]);
            assert.deepEqual(rim(plan({ seed, m: 1, ph: bossaPh(seed) })), [1, 2.5]);
        }
    });
    test('la guitare ne joue que des notes de l’accord (pas de tension ajoutée)', () => {
        for (let seed = 1; seed <= 40; seed++) {
            const p = plan({ seed, step: Cmaj7, nextStep: Cmaj7, ph: bossaPh(seed) });
            p.piano.forEach(e => e.intervals.forEach(n => assert.ok([0, 4, 7, 11].includes(((n % 12) + 12) % 12), `note ${n}`)));
        }
    });
    test('le second balancement de la phrase reste dans la table', () => {
        for (let seed = 1; seed <= 60; seed++) {
            const ph = bossaPh(seed);
            assert.ok(ph.bossaAlt === undefined || (ph.bossaAlt >= 0 && ph.bossaAlt < 8));
            for (const i of [0, 2, 3]) assert.ok(plan({ seed, i, m: i, ph }).piano.length > 0);
        }
    });
});

describe('bossa nova : jeu lié', () => {
    const bossaPh = (seed, extra = {}) => mkPhrase(seed, ctx({ groove: 'bossa', bpm: 130 }), extra);
    test('contrebasse sans trou : chaque note tient jusqu’à la suivante', () => {
        for (let seed = 1; seed <= 50; seed++) {
            const p = plan({ seed, i: seed % 4, m: seed % 4, ph: bossaPh(seed) });
            p.bass.forEach((b, k) => {
                const nx = p.bass[k + 1];
                if (nx) assert.ok(nx.pos - (b.pos + b.dur) < 0.06 || b.dur >= 1.9, `graine ${seed} : trou après ${b.pos}`);
                if (nx) assert.ok(b.pos + b.dur <= nx.pos + 0.04, 'pas de chevauchement');
            });
        }
    });
    test('guitare : aucune note ne déborde sur le changement d’accord, le charleston joue les huit croches', () => {
        for (let seed = 1; seed <= 50; seed++) {
            const p = plan({ seed, i: seed % 4, m: seed % 4, last: true, nextStep: G7, ph: bossaPh(seed, { fill: false }) });
            const dm = [2, 5, 9, 0];
            p.piano.filter(e => e.kind && e.pos < 3.5 && e.intervals.every(n => dm.includes(((n % 12) + 12) % 12)))
                .forEach(e => assert.ok(e.pos + e.dur <= 4.06, `graine ${seed} : ${e.pos}+${e.dur}`));
            assert.equal(p.drums.filter(e => e.drum === 'hat' || e.drum === 'ohat').length, 8);
        }
    });
});

// Brasil sans rythme imposé : plus de tirage au sort bossa / samba phrase par phrase (l'orchestre semblait s'emballer)
describe('latin : plus de bascule bossa / samba en cours de morceau', () => {
    const { buildBandPhrase } = require('./phrase-plan.js');
    const H = require('./band-helpers.js');
    const seededRng = (seed) => { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    test('toujours la bossa sous 150 BPM, toujours la samba au-dessus, sur toute la lecture', () => {
        for (const [bpm, want] of [[118, 'bossa'], [149, 'bossa'], [150, 'samba'], [200, 'samba']]) {
            for (let seed = 1; seed <= 40; seed++) {
                let ph = null;
                for (let pi = 0; pi < 16; pi++) {
                    ph = buildBandPhrase({ lib: H.patternLib(H.meterKey(4, false), 'latin'), bpb: 4, ternary: false, bpm, isCuba: false, groove: null, rng: seededRng(seed * 1000 + pi * 7919 + 1) }, pi, 'latin', ph);
                    assert.equal(ph.groove, want, `${bpm} BPM, phrase ${pi}`);
                }
            }
        }
    });
});
