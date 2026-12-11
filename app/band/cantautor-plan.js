// band/cantautor-plan.js — jeu « chanson / cantautor » de l'orchestre « Guitare » : la guitare d'un chanteur qui s'accompagne
// seul (Paco Ibáñez, Serrat, Labordeta, Aute, la chanson à texte), sans DOM. Chargé par index.html via
// <script src="app/band/cantautor-plan.js"> (avant band/guitar-plan.js, qui lui passe la main quand la phrase porte
// `ph.cantautor`) et testé par band/cantautor-plan.test.js.
// Fonctions pures : ce qui dépendait de JamEngine (`this`) passe par l'objet `env` (comme band/guitar-plan.js) :
//   env.transOffset, env.findChordObj(id), env.splitBeat, env.bpm, env.density (curseur « Densité », 0 à 1)
//   env.state.gtrVoice   voix de la guitare (partagée avec le jeu classique : basse + voicing aigu)
// Les outils de voicing de la guitare classique (gtrVoice, gtrApproachMidi…) sont passés par band/guitar-plan.js dans `tools`,
// pour éviter un chargement croisé des deux fichiers sous Node.
//
// ===================== Ce que la guitare joue =====================
// Une guitare nylon grattée, simple et régulière, qui porte une voix : pas de percussions, pas de falsetas.
//  - Le pouce pose la basse de l'accord sur le premier temps (fondamentale, ou la basse choisie d'un accord sur basse), et
//    souvent la quinte grave au milieu de la mesure (basse alternée) ; les doigts grattent les cordes aiguës.
//  - Les gestes sont écrits en « cases » : doubles-croches en mesure binaire (4 par temps), croches en mesure composée (3 par temps) :
//      B basse (pouce)   b basse alternée (quinte)   D coup plein vers le bas (basse + accord, accentué)
//      d coup léger vers le bas (cordes aiguës)   U coup vers le haut (trois cordes aiguës)   u coup montant très léger (deux cordes)
//      x coup étouffé (« chasquido », rare)   . rien (les cordes continuent de vibrer)
//  - Quatre niveaux d'écriture, du plus aéré au plus fourni : ballade (basse et un ou deux accords), basse-accord en croches,
//    va-et-vient en croches avec quelques doubles, rasgueo en doubles-croches. Le curseur « Densité » choisit le niveau ; l'intensité
//    de la phrase le décale parfois d'un cran.
//  - Comme un chanteur sur scène, l'accompagnement monte peu à peu d'une phrase à l'autre (plus fort, plus fourni), puis repart
//    plus calme pour un nouveau couplet.
//  - Avant un changement d'accord, le pouce annonce parfois la basse suivante (note d'approche) ; en fin de phrase, un petit rasgueo
//    en trois coups relance l'accord suivant.
//  - Dernier accord de la grille (sans boucle) : un grand coup plein, lentement roulé, qui résonne.

const CTA_BIN_SPB = 4;      // cases par temps en mesure binaire : doubles-croches
const CTA_TERN_SPB = 3;     // cases par temps en mesure composée : croches
const ctaClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ctaCell = (s) => s.split(' ');

// Motifs binaires par nombre de temps (2, 3, 4) puis par niveau (0 à 3) : trois variantes chacun, une case par double-croche.
const CTA_BIN = {
    4: [
        ['B . . . d . . . b . . . d . . .', 'B . . . d . . . . . . . d . u .', 'B . . . . . d . b . . . d . . .'],
        ['B . d . U . d . b . d . U . d .', 'B . . . d . U . b . . . d . U .', 'B . d . . . d . b . d . U . d .'],
        ['B . d . d U d . b . d . d U d U', 'D . . . d . U . . U d . U . d U', 'B . d U . U d . b . d U . U d .'],
        ['D . d U . U d U D . d U . U d U', 'B . d U d U d U b . d U d U d U', 'D . . U . U d U . U d . D . d U']
    ].map(t => t.map(ctaCell)),
    3: [
        ['B . . . d . . . d . . .', 'B . . . . . . . d . . .', 'B . . . d . . . . . u .'],
        ['B . . . d . U . d . U .', 'B . d . . . d . . . d .', 'B . . . d . . . d . U .'],
        ['B . d . d U . U d . U .', 'B . d U d . U . d . d U', 'D . . . d U . U d U . U'],
        ['D . d U d U d U d U d U', 'B . d U . U d U . U d U', 'D . d U d U . U d U d U']
    ].map(t => t.map(ctaCell)),
    2: [
        ['B . . . d . . .', 'B . . . . . d .', 'B . . . d . u .'],
        ['B . d . U . d .', 'B . . . d . U .', 'B . d . b . d .'],
        ['B . d U . U d .', 'B . d . d U d U', 'D . . U . U d U'],
        ['D . d U . U d U', 'B . d U d U d U', 'D . d U d U d U']
    ].map(t => t.map(ctaCell))
};

// Mesures composées (6/8, 9/8, 12/8) : cellules de deux temps (six croches), reprises sur toute la mesure.
const CTA_TERN = [
    ['B . . d . .', 'B . . . . d', 'B . d . . .'],
    ['B . d b . d', 'B . d . U d', 'B d . b d .'],
    ['B d U b d U', 'D . U d . U', 'B d U d . U'],
    ['D U d D U d', 'D d U d U d', 'D U d b d U']
].map(t => t.map(ctaCell));

// Cellule d'une mesure entière de `bpb` temps.
function ctaCellFor(bpb, ternary, tier, variant) {
    const t = ctaClamp(tier | 0, 0, 3);
    if (ternary) {
        const fam = CTA_TERN[t];
        const two = fam[variant % fam.length];
        const out = [];
        while (out.length < bpb * CTA_TERN_SPB) out.push(...two);
        return out.slice(0, bpb * CTA_TERN_SPB);
    }
    const table = CTA_BIN[[2, 3, 4].includes(bpb) ? bpb : 4];
    const fam = table[t];
    return fam[variant % fam.length].slice();
}

// Niveau d'écriture : le curseur « Densité » (0,6 par défaut) le choisit, l'intensité de la phrase le décale parfois d'un cran.
function ctaTier(density, shift) {
    const d = Number.isFinite(density) ? ctaClamp(density, 0, 1) : 0.6;
    const base = d < 0.2 ? 0 : (d < 0.5 ? 1 : (d < 0.8 ? 2 : 3));
    return ctaClamp(base + (shift | 0), 0, 3);
}

// ---------------------------------------------------------------------------------------------
// Phrase : choix faits une fois et gardés pendant toute la phrase
// ---------------------------------------------------------------------------------------------
function cantautorPhraseExtras(ctx, rng, prev, index) {
    if (!ctx || ctx.groove !== 'g-cantautor') return {};
    const pl = (prev && prev.cantautor) ? prev : null;
    let I;
    if (index === 0 || !pl) I = 0.3 + rng() * 0.15;
    else {
        // la chanson monte peu à peu ; arrivée en haut, elle repart sur un couplet plus calme
        I = pl.intensity + 0.05 + (rng() - 0.5) * 0.18;
        if (pl.intensity > 0.84) I = 0.38 + rng() * 0.14;
    }
    I = ctaClamp(I, 0.25, 0.9);
    const v = Math.floor(rng() * 3);
    const shiftR = rng();
    const shift = (I < 0.35 && shiftR < 0.5) ? -1 : ((I > 0.68 && shiftR < 0.55) ? 1 : 0);
    return {
        cantautor: true,
        intensity: I,
        variant: v,
        variantAlt: rng() < 0.55 ? v : (v + 1 + Math.floor(rng() * 2)) % 3,   // motif « bis » (une mesure sur deux)
        shift,
        roll: 0.012 + rng() * 0.01,             // retard (s) entre deux cordes d'un coup gratté
        feel: 0.006 + rng() * 0.014,            // doubles-croches faibles à peine retardées (en temps)
        approach: 0.25 + 0.35 * I,              // chance d'annoncer la basse de l'accord suivant
        flourish: rng() < 0.25 + 0.45 * I,      // petit rasgueo en trois coups à la fin de la phrase
        chuck: (I > 0.65 && rng() < 0.35) ? 0.3 : 0,   // quelques coups étouffés sur les temps faibles
        altBass: rng() < 0.65                   // basse alternée (quinte) au milieu de la mesure
    };
}

// ---------------------------------------------------------------------------------------------
// Plan d'une mesure
// ---------------------------------------------------------------------------------------------
const CTA_VEL = { B: 0.74, b: 0.62, D: 0.8, d: 0.56, U: 0.46, u: 0.36, x: 0.5, A: 0.58 };

// tools = { gtrVoice, gtrApproachMidi, GTR_BASE } (band/guitar-plan.js)
function buildCantautorPlan(env, bpb, ternary, step, nextStep, isLastMeasureOfStep, halves, ph, i, L, isTurn, m, tools) {
    const rng = ph.rng;
    const I = ph.intensity;
    const off = env.transOffset;
    const spb = ternary ? CTA_TERN_SPB : CTA_BIN_SPB;
    const splitAt = env.splitBeat || Math.max(1, Math.floor(bpb / 2));
    const prog = L > 1 ? i / (L - 1) : 0;
    const gv = (0.62 + 0.42 * I) * (0.95 + 0.05 * prog);
    const bpm = env.bpm || 90;
    const tooFast = !ternary && bpm * spb / 60 > 9;          // doubles-croches trop rapides pour la main droite : on garde les croches
    const segs = halves
        ? [{ s: 0, e: splitAt, cs: halves[0] }, { s: splitAt, e: bpb, cs: halves[1] }]
        : [{ s: 0, e: bpb, cs: step }];
    const sameChord = (a, b) => !!a && !!b && a.rootIndex === b.rootIndex && a.chordId === b.chordId
        && (Number.isInteger(a.bassRootIndex) ? a.bassRootIndex : -1) === (Number.isInteger(b.bassRootIndex) ? b.bassRootIndex : -1);
    const lastSeg = segs[segs.length - 1];
    const changeNext = !!nextStep && isLastMeasureOfStep && !sameChord(lastSeg.cs, nextStep);
    const holdOn = !changeNext && !!nextStep;
    const isFinal = !nextStep && isLastMeasureOfStep;
    const ev = [];
    const clamp = (v) => ctaClamp(v, 0.1, 1);
    const toWritten = (mid) => mid - tools.GTR_BASE - off;
    const N = Math.round(bpb * spb);

    // ---------- cellule de la mesure entière (le découpage en deux accords ne change pas le rythme) ----------
    const ii = Math.max(0, i | 0);
    let tier = ctaTier(env.density, ph.shift);
    if (isTurn && L > 1 && I > 0.55 && tier < 3 && rng() < 0.4) tier++;          // la fin de phrase s'anime un peu
    const variant = ii % 2 === 1 ? ph.variantAlt : ph.variant;
    const cell = ctaCellFor(bpb, ternary, tier, variant);
    if (!ph.altBass) for (let k = 1; k < N; k++) if (cell[k] === 'b') cell[k] = 'd';
    if (ph.chuck && !ternary && bpb >= 2) {
        for (let b = 1; b < bpb; b += 2) if (/^[dD]$/.test(cell[b * spb]) && rng() < ph.chuck) cell[b * spb] = 'x';
    }
    if (tooFast) for (let k = 1; k < N; k += 2) cell[k] = '.';

    // ---------- fin de phrase : rasgueo en trois coups, ou basse d'approche ----------
    let flourishAt = null, approachK = null;
    if (changeNext && !isFinal) {
        const lastBeat = (bpb - 1) * spb;
        if (isTurn && ph.flourish && !ternary && bpm <= 132 && bpb >= 2) {
            flourishAt = bpb - 0.5;
            for (let k = lastBeat + 2; k < N; k++) cell[k] = '.';
            if (cell[lastBeat] === '.') cell[lastBeat] = 'd';
        } else if (rng() < ph.approach) {
            approachK = ternary ? N - 1 : N - 2;
            for (let k = approachK; k < N; k++) cell[k] = '.';
        }
    }

    segs.forEach((sg, si) => {
        const lastOne = si === segs.length - 1;
        const voice = tools.gtrVoice(env, sg.cs, env.state.gtrVoice);
        env.state.gtrVoice = voice;
        const { bass, alt, up } = voice;
        const top = (n) => up.slice(-n);
        const k0 = Math.round(sg.s * spb), k1 = Math.round(sg.e * spb);
        const posOf = (k) => k / spb + ((!ternary && k % 2 === 1) ? ph.feel : 0);
        const endPos = sg.e + (isFinal && lastOne ? 2.5 : ((lastOne && holdOn) ? 0.5 : 0.03));
        const ring = (pos, max) => Math.max(0.1, Math.min(endPos - pos, max));

        const addEvent = (pos, notes, o) => {
            const sorted = notes.filter(x => Number.isFinite(x)).sort((a, b) => a - b).filter((x, j, arr) => j === 0 || x !== arr[j - 1]);
            if (!sorted.length) return;
            const c = sorted.length;
            const nv = sorted.map((x, j) => (c === 1 ? 1 : (j === 0 ? 0.95 : (j === c - 1 ? 0.92 : 0.82))));
            ev.push(Object.assign({
                pos: ctaClamp(pos, 0, bpb - 0.01), dur: o.dur, vel: clamp(o.vel * gv),
                rootIndex: 0, intervals: sorted.map(toWritten), noteVels: nv,
                roll: c > 1 ? (o.roll !== undefined ? o.roll : ph.roll) : 0, dir: o.dir || 1, lay: rng() * 0.007, wide: true, gainMul: 1.12, tok: o.tok
            }, o.mute ? { mute: true } : {}));
        };

        // ---------- dernier accord de la grille : un grand coup plein, lentement roulé, qui résonne ----------
        if (isFinal && lastOne && si === 0) {
            addEvent(sg.s, [bass].concat(up), { vel: 0.86, dur: ring(sg.s, bpb + 2.5), roll: 0.04 + rng() * 0.02, tok: 'R' });
            return;
        }

        // durée d'un geste : jusqu'au prochain coup gratté (les cordes sont reprises), un peu plus pour la basse
        const nextStroke = (k) => { let g = 1; while (k + g < k1 && cell[k + g] === '.') g++; return g / spb; };

        for (let k = k0; k < k1; k++) {
            let tok = cell[k];
            // un accord qui commence en milieu de mesure sonne d'emblée, avec sa basse
            if (si > 0 && k === k0) tok = (tok === 'B' || tok === 'b') ? 'B' : 'D';
            if (k === approachK && lastOne) tok = 'A';
            if (tok === '.') continue;
            const pos = posOf(k);
            const onBeat = k % spb === 0;
            const backbeat = !ternary && onBeat && bpb === 4 && (k / spb) % 2 === 1;
            const gap = nextStroke(k);
            switch (tok) {
                case 'B': addEvent(pos, [bass], { vel: CTA_VEL.B + (k === 0 ? 0.04 : 0), dur: ring(pos, Math.max(1.2, gap + 0.4)), tok }); break;
                case 'b': addEvent(pos, [alt], { vel: CTA_VEL.b, dur: ring(pos, Math.max(1, gap + 0.3)), tok }); break;
                case 'D': addEvent(pos, [bass].concat(up), { vel: CTA_VEL.D + (k === 0 ? 0.04 : 0), dur: ring(pos, gap + 0.35), tok }); break;
                case 'd': addEvent(pos, up, { vel: CTA_VEL.d + (onBeat ? 0.06 : 0) + (backbeat ? 0.04 : 0), dur: ring(pos, gap + 0.25), roll: ph.roll * 0.8, tok }); break;
                case 'U': addEvent(pos, top(3), { vel: CTA_VEL.U, dur: ring(pos, gap + 0.2), roll: ph.roll * 0.6, dir: -1, tok }); break;
                case 'u': addEvent(pos, top(2), { vel: CTA_VEL.u, dur: ring(pos, gap + 0.15), roll: ph.roll * 0.5, dir: -1, tok }); break;
                case 'x': addEvent(pos, top(4), { vel: CTA_VEL.x, dur: 0.05, roll: 0.004, mute: true, tok }); break;
                case 'A': {
                    const a = tools.gtrApproachMidi(env, voice, nextStep, rng);
                    if (a !== null) addEvent(pos, [a], { vel: CTA_VEL.A, dur: ring(pos, 0.6), tok });
                    break;
                }
                default: break;
            }
        }

        // ---------- rasgueo en trois coups (bas, haut, bas) qui relance l'accord suivant ----------
        if (flourishAt !== null && lastOne) {
            const strokes = [['d', up, 1], ['U', top(3), -1], ['d', up, 1]];
            strokes.forEach(([tok, notes, dir], q) => {
                const pos = flourishAt + q / 6;
                addEvent(pos, notes, { vel: 0.5 + 0.07 * q, dur: ring(pos, 0.35), roll: ph.roll * 0.6, dir, tok: 'r' });
            });
        }
    });

    ev.sort((a, b) => a.pos - b.pos);
    return { piano: ev, bass: [], drums: [], classicalGuitar: true };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { cantautorPhraseExtras, buildCantautorPlan, ctaCellFor, ctaTier, CTA_BIN, CTA_TERN, CTA_BIN_SPB, CTA_TERN_SPB };
}
