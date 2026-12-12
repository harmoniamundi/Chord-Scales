// band/neige-plan.js — jeu « Neige » de l'orchestre « Guitare » : l'ostinato de guitare de « Neige » (Airelle Besson, album
// « Prelude », 2014), relevé note à note sur l'enregistrement, puis généralisé à n'importe quel accord. Sans DOM.
// Chargé par index.html via <script src="app/band/neige-plan.js"> (avant band/guitar-plan.js, qui lui passe la main quand la
// phrase porte `ph.neige`) et testé par band/neige-plan.test.js.
// Fonctions pures : ce qui dépendait de JamEngine (`this`) passe par l'objet `env` (comme band/guitar-plan.js) :
//   env.transOffset, env.findChordObj(id), env.splitBeat, env.bpm, env.density (curseur « Densité », 0 à 1)
//   env.state.gtrVoice   voix de la guitare (partagée avec les autres jeux de l'orchestre Guitare, clé préfixée « n: »)
// Les outils de la guitare classique (gtrApproachMidi, GTR_BASE) sont passés par band/guitar-plan.js dans `tools`.
//
// ===================== Ce que la guitare joue =====================
// Trois voix seulement, toujours les mêmes rythmes, en doubles-croches (4 cases par temps) :
//  - une basse grave (la basse choisie d'un accord sur basse, sinon la fondamentale), entre mi2 et mi♭3 : pédale sur les temps 2 et 3 ;
//  - deux notes de l'accord juste au-dessus (si♭2 à mi4), choisies pour garder la tierce, la fondamentale ou la septième, sans
//    seconde serrée, et bouger le moins possible d'un accord à l'autre ;
//  - la note haute tenue sur le 1 et reprise sur le « 3 et », la note du milieu sur le « 2 et » et en syncope sur le « 4 e ».
//
//      case   0 . . . 4 . 6 . 8 . 10 . 12 13 . 15
//             H       B   M   B    h    (b) M    (b)      H/h haute   M milieu   B basse   (b) basse légère, selon la phrase
//
// Sur Cm | Ab/C | Dø/C | G7/B (la grille de « Neige »), cela redonne exactement le relevé : sol / do / mi♭ / do / sol / mi♭,
// la♭ / do / mi♭…, fa / do / ré…, fa / si / ré / si / fa / ré.
//  - Le curseur « Densité » : à 0, la basse et la note haute seulement ; 60 % (par défaut) = le jeu relevé, avec de temps en temps
//    la basse sur le 4 (case 12) ou juste avant la mesure suivante (case 15) ; au-delà de 80 %, ces basses deviennent régulières et la
//    note haute est parfois doublée à l'octave sur le 1.
//  - D'une phrase à l'autre le jeu respire un peu (nuance, basses ajoutées, octave), sans jamais quitter l'ostinato.
//  - Mesure à deux accords : la seconde moitié (case 8 et suivantes) prend la basse et les notes du second accord.
//  - Dernier accord de la grille (sans boucle) : basse et notes de l'accord égrenées lentement, qui résonnent.
//  - Mesures composées (6/8, 9/8, 12/8) : l'orchestre Guitare garde son jeu classique (le motif est binaire).

const NEIGE_SPB = 4;                       // cases par temps : doubles-croches
const NEIGE_BASS_LO = 40;                  // basse : mi2 (et jusqu'à mi♭3)
const NEIGE_UP_LO = 46, NEIGE_UP_HI = 64;  // notes de l'accord : si♭2 à mi4 (autour de mi3 – fa3, comme sur le disque)
const neigeMod = (n) => ((n % 12) + 12) % 12;
const neigeClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Deux temps de l'ostinato : la première moitié de la mesure, puis la seconde (répétée pour les mesures plus longues).
const NEIGE_HALF_A = 'H . . . B . M .'.split(' ');
const NEIGE_HALF_B = 'B . h . . . M .'.split(' ');   // la note du milieu est en case 13 (« 4 e ») : voir neigeCellFor

// Cellule d'une mesure de `bpb` temps (binaire). Les cases 12 et 15 de la mesure de 4 temps (basses légères) sont posées par le plan.
function neigeCellFor(bpb) {
    const n = Math.max(1, bpb | 0) * NEIGE_SPB;
    const out = NEIGE_HALF_A.slice();
    while (out.length < n) out.push(...NEIGE_HALF_B);
    const cell = out.slice(0, n);
    // en 4/4 (et au-delà), la note du milieu de la seconde moitié tombe sur le « 4 e » (case 13), comme sur le disque
    for (let k = 8; k + 6 < n + 1; k += 8) { if (cell[k + 6] === 'M' && k + 5 < n) { cell[k + 6] = '.'; cell[k + 5] = 'M'; } }
    return cell;
}

// Niveau d'écriture choisi par le curseur « Densité » (0,6 par défaut) : 0 aéré, 1 relevé, 2 fourni.
function neigeTier(density) {
    const d = Number.isFinite(density) ? neigeClamp(density, 0, 1) : 0.6;
    return d < 0.3 ? 0 : (d < 0.8 ? 1 : 2);
}

// ---------------------------------------------------------------------------------------------
// Voix : basse grave et deux notes de l'accord juste au-dessus
// ---------------------------------------------------------------------------------------------
function neigeKeyOf(cs) {
    return 'n:' + cs.rootIndex + ':' + cs.chordId + ':' + (Number.isInteger(cs.bassRootIndex) ? cs.bassRootIndex : '-');
}

// Rôle de chaque note de l'accord (intervalle depuis la fondamentale) : 'r' fondamentale, '3' tierce (ou quarte / seconde d'un sus),
// '7' septième (ou sixte), '5' quinte, 't' tension.
function neigeRole(iv) {
    if (iv === 0) return 'r';
    if (iv === 3 || iv === 4) return '3';
    if (iv === 10 || iv === 11) return '7';
    if (iv === 6 || iv === 7 || iv === 8) return '5';
    return 't';
}

function neigeVoice(env, cs, prev) {
    const key = neigeKeyOf(cs);
    if (prev && prev.key === key) return prev;
    const off = env.transOffset || 0;
    const chord = env.findChordObj(cs.chordId);
    const ivs = (chord && Array.isArray(chord.notes) && chord.notes.length) ? chord.notes : [0, 4, 7];
    const rootPc = neigeMod(cs.rootIndex + off);
    const bPc = neigeMod((Number.isInteger(cs.bassRootIndex) ? cs.bassRootIndex : cs.rootIndex) + off);
    const bass = NEIGE_BASS_LO + neigeMod(bPc - NEIGE_BASS_LO);
    const hasThird = ivs.some(iv => iv === 3 || iv === 4);
    const sus = !hasThird && ivs.some(iv => iv === 5 || iv === 2);
    const roles = {};
    ivs.forEach(iv => {
        const pc = neigeMod(rootPc + iv);
        let r = neigeRole(neigeMod(iv));
        if (sus && (iv === 5 || iv === 2)) r = '3';         // la quarte d'un accord sus tient lieu de tierce
        if (iv === 9 && !ivs.some(x => x === 10 || x === 11)) r = '7';   // sixte d'un accord de sixte, septième diminuée
        if (!(pc in roles)) roles[pc] = r;
    });
    const pcs = Object.keys(roles).map(Number).filter(pc => pc !== bPc);
    const wants = (r) => Object.keys(roles).some(pc => roles[pc] === r && Number(pc) !== bPc);
    const lo = Math.max(NEIGE_UP_LO, bass + 2);          // ré3 au-dessus de la basse do3, comme sur le disque
    const cands = [];
    for (let m = lo; m <= NEIGE_UP_HI + 5; m++) if (pcs.includes(neigeMod(m))) cands.push(m);   // au-dessus de mi4 : seulement si besoin
    let best = null, bestCost = Infinity;
    for (let a = 0; a < cands.length; a++) {
        for (let b = a + 1; b < cands.length; b++) {
            const x = cands[a], y = cands[b];
            if (neigeMod(x) === neigeMod(y)) continue;
            const d = y - x;
            const have = [roles[neigeMod(x)], roles[neigeMod(y)]];
            let c = 0;
            if (d < 3 || d > 9) c += 10;                     // ni seconde serrée, ni écart trop large
            else if (d >= 8) c += 1.5; else if (d >= 6) c += 0.5;
            if (wants('3') && !have.includes('3')) c += 2;   // la tierce d'abord
            if (wants('7') && !have.includes('7')) c += 1;   // puis la septième
            if (wants('r') && !have.includes('r')) c += 1;   // et la fondamentale quand la basse ne la joue pas
            if (have.includes('t')) c += 0.6;                // une tension seulement si rien d'autre ne va
            c += 0.3 * Math.abs((x + y) / 2 - 52.5);          // registre du disque : autour de mi3 – fa3
            if (y > NEIGE_UP_HI) c += 3 * (y - NEIGE_UP_HI);
            if (prev && Array.isArray(prev.up) && prev.up.length >= 2) {
                c += 0.4 * (Math.abs(x - prev.up[prev.up.length - 2]) + Math.abs(y - prev.up[prev.up.length - 1]));
            }
            if (c < bestCost - 1e-9) { bestCost = c; best = [x, y]; }
        }
    }
    if (!best) {                                         // accord d'une seule note différente de la basse : quinte et octave
        const one = cands.length ? cands[0] : bass + 12;
        best = [one, one + 7];
    }
    return { key, bass, alt: bass, up: best };
}

// ---------------------------------------------------------------------------------------------
// Phrase : choix faits une fois et gardés pendant toute la phrase
// ---------------------------------------------------------------------------------------------
function neigePhraseExtras(ctx, rng, prev, index) {
    if (!ctx || ctx.groove !== 'g-neige' || ctx.ternary) return {};
    const pl = (prev && prev.neige) ? prev : null;
    let I = (index === 0 || !pl) ? 0.42 + rng() * 0.1 : pl.intensity + (rng() - 0.5) * 0.22;
    I = neigeClamp(I, 0.3, 0.75);
    return {
        neige: true,
        intensity: I,
        bass12: 0.08 + 0.3 * I,          // basse sur le 4 (case 12)
        pickup: 0.35 + 0.35 * I,         // basse juste avant un changement d'accord (case 15)
        approach: 0.12 + 0.12 * I,       // à la place, note d'approche de la basse suivante
        octave: 0.15 + 0.45 * I,         // note haute doublée à l'octave sur le 1 (jeu fourni)
        push: 0.005 + rng() * 0.02       // la syncope du « 4 e » arrive à peine en avance (en temps), bien après la basse du 4
    };
}

// ---------------------------------------------------------------------------------------------
// Plan d'une mesure
// ---------------------------------------------------------------------------------------------
// Note du milieu un peu devant (sur le disque, elle sonne aussi fort que la note haute) ; basse légère courte et douce, pour ne pas la couvrir.
const NEIGE_VEL = { H: 0.76, h: 0.7, B: 0.62, b: 0.42, M: 0.72, A: 0.5, O: 0.32 };
// Échantillons de la guitare nylon un peu plus faibles (ré3, sol♭3, sol3 : 1,5 à 3 dB sous leurs voisins) : léger rattrapage.
const NEIGE_SOFT = { 2: 1.12, 6: 1.06, 7: 1.08 };

// tools = { gtrApproachMidi, GTR_BASE } (band/guitar-plan.js)
function buildNeigePlan(env, bpb, ternary, step, nextStep, isLastMeasureOfStep, halves, ph, i, L, isTurn, m, tools) {
    const rng = ph.rng;
    const I = ph.intensity;
    const off = env.transOffset || 0;
    const splitAt = env.splitBeat || Math.max(1, Math.floor(bpb / 2));
    const segs = halves
        ? [{ s: 0, e: splitAt, cs: halves[0] }, { s: splitAt, e: bpb, cs: halves[1] }]
        : [{ s: 0, e: bpb, cs: step }];
    const sameChord = (a, b) => !!a && !!b && a.rootIndex === b.rootIndex && a.chordId === b.chordId
        && (Number.isInteger(a.bassRootIndex) ? a.bassRootIndex : -1) === (Number.isInteger(b.bassRootIndex) ? b.bassRootIndex : -1);
    const lastSeg = segs[segs.length - 1];
    const changeNext = !!nextStep && isLastMeasureOfStep && !sameChord(lastSeg.cs, nextStep);
    const holdOn = !changeNext && !!nextStep;
    const isFinal = !nextStep && isLastMeasureOfStep;
    const gv = 0.86 + 0.24 * I;
    const N = Math.round(bpb * NEIGE_SPB);
    const tier = neigeTier(env.density);
    const bpm = env.bpm || 120;
    const tooFast = bpm * NEIGE_SPB / 60 > 10;           // doubles-croches trop rapides : la syncope revient sur le temps
    const toWritten = (mid) => mid - tools.GTR_BASE - off;
    const ev = [];

    // ---------- cellule de la mesure ----------
    const cell = neigeCellFor(bpb);
    if (tier === 0) for (let k = 0; k < N; k++) if (cell[k] === 'M' || (cell[k] === 'B' && k % 8 === 0 && k > 0)) cell[k] = '.';
    if (N >= 16) {
        const p12 = tier === 2 ? 0.75 : (tier === 1 ? ph.bass12 : 0);
        if (cell[12] === '.' && rng() < p12) cell[12] = 'b';
    }
    if (tooFast) for (let k = 0; k < N; k++) if (cell[k] === 'M' && k % 2 === 1) { cell[k] = '.'; if (cell[k - 1] === '.') cell[k - 1] = 'M'; }
    // fin de mesure : basse répétée (comme sur le disque) ou note d'approche vers la basse suivante
    let approachK = null;
    if (N >= 8 && cell[N - 1] === '.' && tier > 0 && !isFinal) {
        if (changeNext && rng() < ph.approach) approachK = N - 1;
        else if ((changeNext || tier === 2) && rng() < (tier === 2 ? 0.8 : ph.pickup)) cell[N - 1] = 'b';
    }

    segs.forEach((sg, si) => {
        const lastOne = si === segs.length - 1;
        const voice = neigeVoice(env, sg.cs, env.state.gtrVoice);
        env.state.gtrVoice = voice;
        const { bass, up } = voice;
        const [mid, high] = up;
        const k0 = Math.round(sg.s * NEIGE_SPB), k1 = Math.round(sg.e * NEIGE_SPB);
        const endPos = sg.e + (isFinal && lastOne ? 3 : ((lastOne && holdOn) ? 0.6 : 0.05));
        const ring = (pos, max) => Math.max(0.12, Math.min(endPos - pos, max));
        const addEvent = (pos, notes, o) => {
            const sorted = notes.filter(x => Number.isFinite(x)).sort((a, b) => a - b).filter((x, j, arr) => j === 0 || x !== arr[j - 1]);
            if (!sorted.length) return;
            const c = sorted.length;
            ev.push({
                pos: neigeClamp(pos, 0, bpb - 0.01), dur: o.dur, vel: neigeClamp(o.vel * gv * (0.96 + rng() * 0.08) * (c === 1 && sorted[0] < 60 ? (NEIGE_SOFT[neigeMod(sorted[0])] || 1) : 1), 0.1, 1),
                rootIndex: 0, intervals: sorted.map(toWritten), noteVels: sorted.map((x, j) => (c === 1 ? 1 : (j === c - 1 ? 0.55 : 1))),
                roll: c > 1 ? (o.roll || 0.012) : 0, dir: 1, lay: rng() * 0.006, wide: true, gainMul: 1.1, tok: o.tok
            });
            if (Number.isFinite(o.release)) ev[ev.length - 1].release = o.release;
        };

        // ---------- dernier accord de la grille : basse et accord égrenés lentement ----------
        if (isFinal && lastOne && si === 0) {
            addEvent(sg.s, [bass, mid, high, high + 12 <= 76 ? high + 12 : high], { vel: 0.8, dur: ring(sg.s, bpb + 3), roll: 0.09 + rng() * 0.03, tok: 'R' });
            return;
        }

        // durée : jusqu'à la prochaine note de la même voix (les cordes sonnent), bornée
        const nextOf = (k, set) => { let g = 1; while (k + g < k1 && !set.includes(cell[k + g])) g++; return g / NEIGE_SPB; };
        for (let k = k0; k < k1; k++) {
            let tok = cell[k];
            if (k === approachK && lastOne) tok = 'A';
            // un accord qui commence en milieu de mesure : sa note haute sonne avec sa basse
            if (si > 0 && k === k0 && tok === 'B') addEvent(sg.s, [high], { vel: NEIGE_VEL.h * 0.9, dur: ring(sg.s, 1.2), tok: 'h' });
            if (tok === '.') continue;
            let pos = k / NEIGE_SPB;
            if (tok === 'M' && k % NEIGE_SPB === 1) pos -= ph.push;              // « 4 e » un peu poussé
            pos += (rng() - 0.5) * 0.02;                                         // la main n'est pas une machine
            if (k === 0) pos = 0;
            switch (tok) {
                case 'H': {
                    const notes = [high];
                    if (tier === 2 && high + 12 <= 76 && rng() < ph.octave) notes.push(high + 12);
                    addEvent(pos, notes, { vel: NEIGE_VEL.H + (k === 0 ? 0.03 : 0), dur: ring(pos, 1.22), roll: 0.004, release: 0.1, tok });   // ≈ 0,65 s sur le disque
                    break;
                }
                // note haute du « 3 et » : ≈ 0,3 s sur le disque, éteinte avant la syncope du milieu
                case 'h': addEvent(pos, [high], { vel: NEIGE_VEL.h, dur: ring(pos, Math.min(0.55, nextOf(k, ['H', 'h']) + 0.1)), release: 0.08, tok }); break;
                // Basses au pouce, courtes et lâchées net (≈ 0,2 s sur le disque) : la note du milieu qui suit, souvent un ton au-dessus
                // (do → ré, si → ré), sonne alors clairement au lieu de se fondre dans la basse qui résonne.
                case 'B': addEvent(pos, [bass], { vel: NEIGE_VEL.B + (k % 8 === 4 ? 0.02 : 0), dur: ring(pos, 0.42), release: 0.05, tok }); break;
                case 'b': addEvent(pos, [bass], { vel: NEIGE_VEL.b, dur: ring(pos, 0.2), release: 0.04, tok }); break;
                case 'M': addEvent(pos, [mid], { vel: NEIGE_VEL.M * (k % 8 === 5 ? 1.04 : 1), dur: ring(pos, k % 8 === 6 ? 0.62 : 0.55), release: 0.12, tok }); break;
                case 'A': {
                    const a = nextStep ? tools.gtrApproachMidi(env, voice, nextStep, rng) : null;
                    if (a !== null) addEvent(pos, [a], { vel: NEIGE_VEL.A, dur: ring(pos, 0.3), tok });
                    break;
                }
                default: break;
            }
        }
    });

    ev.sort((a, b) => a.pos - b.pos);
    return { piano: ev, bass: [], drums: [], classicalGuitar: true };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { neigePhraseExtras, buildNeigePlan, neigeCellFor, neigeTier, neigeVoice, NEIGE_SPB };
}
