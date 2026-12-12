// audio/note-events.js — calcul des notes jouées par chaque instrument de l'orchestre, sans Web Audio ni DOM.
// Le moteur (JamEngine.play*Hit) reste responsable de l'appel `instrument.play(...)` (soundfont-player) et du suivi des
// nœuds ; ici on décide quoi jouer : nom de note, instant, durée, gain, attaque / release, désaccord en cents, avec
// l'humanisation aléatoire habituelle. Chaque fonction renvoie des « notes » { noteStr, when, opts } à jouer telles quelles.
// Le tirage aléatoire (env.rand, Math.random par défaut) est consommé dans le même ordre que dans l'ancien code.
//
// env commun : { instrumentKey ('C' | 'Bb' | 'Eb'), currentTime (horloge audio), rand? }
//   piano     env.perfTier, env.viaBus, env.outGain (volume × master, quand le piano n'est pas branché sur le bus)
//   guitare   env.transOffset
//   cuivres   env.has(nom) : l'instrument de ce nom est chargé
//   basse     env.bassVolume
// Chargé par index.html via <script src="audio/note-events.js"> et testé par audio/note-events.test.js.

const NE_CONST = (typeof AUDIO_ROOT_NAMES !== 'undefined')
    ? { AUDIO_ROOT_NAMES, PLAY_BASE_OCTAVE }
    : { AUDIO_ROOT_NAMES: require('../theory.js').AUDIO_ROOT_NAMES, PLAY_BASE_OCTAVE: require('../audio-config.js').PLAY_BASE_OCTAVE };
if (typeof brassParts === 'undefined' && typeof require === 'function') {
    var { brassParts } = require('../band/band-helpers.js');
}

const NE_TRANSPOSE = { C: 0, Bb: -2, Eb: -9 };

// Nom de note (« C#4 ») d'une fondamentale + intervalle, en tenant compte de la transposition de l'instrument.
function playNoteName(instrumentKey, rootIndex, interval, baseOctave = NE_CONST.PLAY_BASE_OCTAVE) {
    const absSemis = rootIndex + interval + (NE_TRANSPOSE[instrumentKey] || 0);
    const normalizedSemi = ((absSemis % 12) + 12) % 12;
    const octave = baseOctave + Math.floor(absSemis / 12);
    return NE_CONST.AUDIO_ROOT_NAMES[normalizedSemi] + octave;
}

const OCT = NE_CONST.PLAY_BASE_OCTAVE;
const randOf = (env) => env.rand || Math.random;

// Basse (une note). time est utilisé tel quel.
// gainMul : coefficient de niveau propre à la note (la basse « qui mène » du rock'n'roll des années 50 dépasse un peu le plafond habituel).
function bassNote(env, absSemi, time, duration, vel = 0.85, wide = false, gainMul = 1) {
    return {
        noteStr: playNoteName(env.instrumentKey, absSemi, 0, OCT - 1),
        when: time,
        opts: {
            duration,
            gain: (wide ? Math.min(1.05, 0.35 + 0.75 * vel) : Math.min(1.05, 0.6 + 0.45 * vel)) * env.bassVolume * gainMul
        }
    };
}

// Piano : accord éventuellement « roulé » ; au niveau de performance minimal, au plus 3 voix par accord.
// opts = { duration, gain } ; quand env.viaBus, le moteur ajoute { destination } (bus du piano).
function pianoNotes(env, e, time, beatSec) {
    const rand = randOf(env);
    const vel = e.vel * (0.94 + rand() * 0.12);
    const baseGain = e.wide ? Math.min(1.05, 0.28 + 0.8 * vel) : Math.min(1.05, 0.5 + 0.6 * vel);
    const gain = baseGain * (env.viaBus ? 1 : env.outGain) * (e.gainMul || 1);
    const dur = Math.max(0.12, env.perfTier >= 2 ? Math.min(1.6, e.dur * beatSec) : e.dur * beatSec);
    const roll = e.roll !== undefined ? e.roll : 0.006;
    let order = e.intervals.map((_, i) => i);
    if (env.perfTier >= 2 && order.length > 3) order = [order[0]].concat(order.slice(-2));
    return order.map((idx, n) => {
        const interval = e.intervals[idx];
        const g = e.noteVels ? Math.min(env.viaBus ? 1.0 : 1.05, gain * e.noteVels[idx]) : gain;
        return {
            noteStr: playNoteName(env.instrumentKey, e.rootIndex, interval, OCT),
            when: Math.max(env.currentTime, time + n * roll),
            opts: { duration: dur, gain: g }
        };
    });
}

// Instruments rock (guitare électrique, orgue, cordes) : e.inst = 'gtr' | 'organ' | 'strings'. Les notes vont à des synthés (audio/rock-synths.js)
// ou à l'échantillon de guitare électrique, déjà branchés sur leur bus : le volume vient du bus, pas d'ici.
//   guitare   e.art : 'strum' (accord gratté, qui sonne), 'mute' (sourdine de paume, court), 'dead' (corde étouffée, quasi muette),
//             'arp' (arpège laissé vibrer), 'pluck' (note pincée brève, étouffée par la main gauche) ; e.dir < 0 = vers le bas → le haut (coup remonté) ;
//   orgue     e.art 'pad' (nappe) | 'swell' (attaque lente) ; e.att = attaque en secondes ;
//   cordes    nappe à attaque lente (e.att), relâchement long.
function rockNotes(env, e, time, beatSec) {
    const rand = randOf(env);
    const vel = e.vel * (0.94 + rand() * 0.12);
    const dur = Math.max(0.05, e.dur * beatSec);
    const off = env.transOffset || 0;
    let idxs = e.intervals.map((_, i) => i);
    if (env.perfTier >= 2 && idxs.length > 3) idxs = [idxs[0]].concat(idxs.slice(-2));
    const n = idxs.length;
    const art = e.art || 'strum';
    let base;
    if (e.inst === 'organ') {
        base = { gain: Math.min(1, 0.4 + 0.6 * vel), duration: dur, attack: e.att !== undefined ? e.att : 0.006, release: art === 'swell' ? 0.3 : 0.09 };
    } else if (e.inst === 'strings') {
        base = { gain: Math.min(1, 0.4 + 0.6 * vel), duration: dur, attack: e.att !== undefined ? e.att : 0.3, release: 0.55 };
    } else if (e.inst === 'epiano') {
        // piano électrique doux (rumba congolaise) : l'attaque et l'extinction sont dans l'instrument ; relâchement de pédale court
        base = { gain: Math.min(1, 0.3 + 0.6 * vel), duration: dur, attack: 0.004, release: 0.28 };
    } else if (art === 'mute') {
        base = { gain: Math.min(1.2, 0.34 + 0.8 * vel), duration: Math.min(dur, 0.16), attack: 0.002, release: 0.05 };
    } else if (art === 'dead') {
        base = { gain: Math.min(1.2, 0.18 + 0.45 * vel), duration: 0.05, attack: 0.002, release: 0.03 };
    } else if (art === 'arp') {
        base = { gain: Math.min(1.2, 0.3 + 0.8 * vel), duration: dur, attack: 0.003, release: 0.5 };
    } else if (art === 'det') {
        // note détachée (mi-solo de la rumba) : pleine et claire, la main gauche la relâche juste avant la suivante, sans résonance
        // qui déborde (contrairement à 'arp'). e.soft (rumba) : attaque adoucie (pulpe du doigt plutôt que médiator), moins de gain
        base = e.soft
            ? { gain: Math.min(1, 0.26 + 0.7 * vel), duration: Math.min(dur, 0.42), attack: 0.009, release: 0.1 }
            : { gain: Math.min(1.2, 0.3 + 0.82 * vel), duration: Math.min(dur, 0.42), attack: 0.003, release: 0.09 };
    } else if (art === 'pluck') {
        // note pincée et aussitôt étouffée par la main gauche (guitares du benga, du mbaqanga, riff de l'afrobeat) : brève mais
        // pleine, sans le son sourd de la sourdine de paume
        base = { gain: Math.min(1.2, 0.32 + 0.82 * vel), duration: Math.min(dur, 0.24), attack: 0.002, release: 0.07 };
    } else {
        base = { gain: Math.min(1.2, 0.32 + 0.85 * vel), duration: dur, attack: 0.003, release: 0.14 + 0.22 * Math.min(1, dur) };
    }
    const roll = e.roll !== undefined ? e.roll : 0.006;
    return idxs.map((idx, k) => {
        const interval = e.intervals[idx];
        const order = e.dir < 0 ? (n - 1 - k) : k;
        const tilt = e.inst === 'gtr' ? 1 - 0.02 * Math.min(14, Math.max(0, interval + off - 7)) : 1;   // cordes aiguës un peu plus douces
        return {
            noteStr: playNoteName(env.instrumentKey, e.rootIndex, interval, OCT),
            when: Math.max(env.currentTime, time + order * roll * (0.85 + rand() * 0.3)),
            opts: { ...base, gain: base.gain * tilt, cents: (rand() - 0.5) * (e.inst === 'gtr' ? 4 : 2) }
        };
    });
}

// Guitare classique (style Brasil) : cordes grattées du grave à l'aigu (ou l'inverse si e.dir < 0), notes aiguës adoucies.
// Comme pour la guitare seule, deux cordes ne sont jamais pincées exactement à la même vitesse ni accordées pareil :
// léger retard aléatoire entre cordes (±15 % de e.roll) et léger désaccord par note (±1,5 cent), ce qui évite l'effet
// « même échantillon rejoué à l'identique ».
function guitarNotes(env, e, time, beatSec) {
    const rand = randOf(env);
    const vel = e.vel * (0.94 + rand() * 0.12);
    const gain = Math.min(1.2, 0.34 + 0.85 * vel);
    const dur = Math.max(0.1, e.dur * beatSec);
    const roll = e.roll !== undefined ? e.roll : 0.012;
    const n = e.intervals.length;
    const off = env.transOffset;
    const release = 0.18 + 0.2 * Math.min(1, dur);
    return e.intervals.map((interval, idx) => {
        const order = e.dir < 0 ? (n - 1 - idx) : idx;
        const tilt = 1 - 0.022 * Math.min(14, Math.max(0, interval + off - 7));
        const g = (e.noteVels ? Math.min(1.25, gain * e.noteVels[idx]) : gain) * tilt;
        return {
            noteStr: playNoteName(env.instrumentKey, e.rootIndex, interval, OCT),
            when: Math.max(env.currentTime, time + order * roll * (0.85 + rand() * 0.3)),
            opts: { duration: dur, gain: g, attack: 0.004, release, cents: (rand() - 0.5) * 3 }
        };
    });
}

// Guitare classique seule (orchestre Guitare) : le pouce et les doigts pincent les cordes de nylon, qui vibrent librement jusqu'à
// leur fin (durée donnée par le plan) ; un accord est roulé de la corde grave à l'aiguë (ou l'inverse si e.dir < 0), les notes
// aiguës sont un peu adoucies et les cordes graves un peu mises en avant. Chaque note a son léger désaccord et son retard : deux
// cordes ne sont jamais pincées exactement ensemble. Sans le piano ni la basse, le niveau est relevé par e.gainMul (plan).
function classicalGuitarNotes(env, e, time, beatSec) {
    const rand = randOf(env);
    const vel = e.vel * (0.95 + rand() * 0.10);
    // e.mute : coup étouffé (« abafado » du violão brésilien) — la paume coupe les cordes presque aussitôt
    const dur0 = e.mute ? Math.max(0.04, Math.min(0.09, e.dur * beatSec)) : Math.max(0.12, e.dur * beatSec);
    const dur = env.perfTier >= 2 ? Math.min(dur0, 1.8) : dur0; // machine lente : notes plus courtes, moins de voix à la fois
    const n = e.intervals.length;
    const roll = n > 1 ? (e.roll !== undefined ? e.roll : 0.016) : 0;
    const off = env.transOffset;
    // la corde s'éteint doucement ; e.release (s) : extinction imposée par le plan (corde lâchée ou reprise par la note suivante)
    const release = e.mute ? 0.04 : (Number.isFinite(e.release) ? Math.max(0.02, Math.min(0.7, e.release)) : Math.min(0.7, 0.2 + 0.18 * Math.min(2, dur)));
    return e.intervals.map((interval, idx) => {
        const order = e.dir < 0 ? (n - 1 - idx) : idx;
        const midi = 48 + interval + off;                           // hauteur réelle
        const tilt = 1 - 0.011 * Math.min(24, Math.max(0, midi - 60)) + (midi < 47 ? 0.04 : 0);
        const nv = e.noteVels ? e.noteVels[idx] : 1;
        const gain = Math.min(1.25, (0.30 + 0.9 * vel * nv) * tilt) * (e.gainMul || 1);
        return {
            noteStr: playNoteName(env.instrumentKey, e.rootIndex, interval, OCT),
            when: Math.max(env.currentTime, time + order * roll * (0.85 + rand() * 0.3)),
            opts: { duration: dur, gain, attack: 0.003, release, cents: (rand() - 0.5) * 3 }
        };
    });
}

// Brass band : chaque pupitre (cornets, cors, trombones) joue sa note avec ses propres retards, attaques et désaccords.
const BRASS_ART = {
    marc:  { attack: 0.016, decay: 0.24, sustain: 0.76, release: 0.15, gain: 1.08, max: 1.3 },
    stac:  { attack: 0.011, decay: 0.07, sustain: 0.35, release: 0.07, gain: 1.00, max: 0.22 },
    ten:   { attack: 0.042, decay: 0.30, sustain: 0.84, release: 0.22, gain: 0.95, max: 99 },
    swell: { attack: 0.16,  decay: 0.30, sustain: 0.92, release: 0.30, gain: 0.85, max: 99 },
    pad:   { attack: 0.09,  decay: 0.35, sustain: 0.88, release: 0.30, gain: 0.90, max: 99 },   // harmonie tenue, discrète
    hold:  { attack: 0.022, decay: 0.40, sustain: 0.80, release: 0.26, gain: 1.00, max: 99 }    // accent puis tenue
};
// [instrument, transposition (demi-tons), gain, retard d'entrée (s), facteur d'attaque, facteur de release, accord (cents)]
const BRASS_SLOT = {
    c1: ['trumpet',      12, 0.80, 0.000, 0.90, 0.85,  2],
    c2: ['trumpet2',     12, 0.70, 0.004, 1.00, 0.90, -4],
    h1: ['french_horn',   0, 1.05, 0.008, 1.15, 1.00, -3],
    h2: ['french_horn2',  0, 1.00, 0.006, 1.10, 1.00,  4],
    t1: ['trombone',      0, 0.95, 0.013, 1.40, 1.20,  3],
    t2: ['trombone2',     0, 0.95, 0.019, 1.70, 1.35, -2]
};
// Renvoie { notes: [{ inst (nom de l'instrument), noteStr, when, opts }], breath: niveau du souffle ou null }.
function brassNotes(env, e, time, beatSec) {
    const rand = randOf(env);
    const a = BRASS_ART[e.art] || BRASS_ART.ten;
    const dur = Math.max(0.1, Math.min(e.dur * beatSec, a.max));
    const base = Math.min(1.1, 0.3 + 0.95 * e.vel * (0.94 + rand() * 0.12)) * a.gain * (e.gainMul || 1);
    const parts = e.parts || brassParts(e.intervals);
    const stac = e.art === 'stac';
    let top = false;
    const notes = [];
    parts.forEach(p => {
        const sp = BRASS_SLOT[p.slot];
        if (!sp) return;
        const alt = sp[0].replace(/2$/, '');
        const inst = env.has(sp[0]) ? sp[0] : (env.has(alt) ? alt : null);
        if (!inst) return;
        const noteStr = playNoteName(env.instrumentKey, e.rootIndex || 0, p.iv + sp[1], OCT);
        const when = Math.max(env.currentTime, time + sp[3] * (stac ? 0.4 : 1) + rand() * 0.012);
        const attack = e.art === 'swell'
            ? Math.max(0.05, Math.min(0.3, dur * 0.4)) * (0.85 + rand() * 0.3)
            : a.attack * sp[4] * (0.85 + rand() * 0.3);
        // chaque joueur respire à son idée : la fin des notes tenues n'est pas parfaitement alignée
        const d = stac ? dur : Math.max(0.1, dur - rand() * 0.03);
        notes.push({
            inst, noteStr, when,
            opts: {
                duration: d, gain: base * sp[2] * (0.93 + rand() * 0.14) * (p.gm || 1),
                attack, decay: a.decay, sustain: a.sustain, release: a.release * sp[5],
                cents: sp[6] + (rand() - 0.5) * 4
            }
        });
        if (p.slot === 'c1') top = true;
    });
    return { notes, breath: (top && !stac && e.art !== 'pad') ? 0.014 + 0.03 * e.vel : null };
}

// Tuba : note de basse (hauteur écrite relative à do2) ramenée dans le registre du tuba (sol1 à sol2 réels).
function tubaNote(env, abs, time, duration, vel = 0.85, art) {
    const off = env.transOffset;
    let s = abs + off;
    while (s > 7) s -= 12;
    while (s < -5) s += 12;
    const noteStr = playNoteName(env.instrumentKey, s - off, 0, OCT - 1);
    const stac = art === 'stac';
    const puls = art === 'puls';   // basse pulsée : note articulée mais assez longue, qui retombe avant la suivante
    return {
        noteStr,
        when: Math.max(env.currentTime, time),
        opts: {
            duration: stac ? Math.min(duration, 0.28) : duration,
            gain: Math.min(1.2, 0.45 + 0.8 * vel) * 1.1,
            attack: stac ? 0.012 : (puls ? 0.017 : 0.025),
            decay: puls ? 0.16 : 0.12,
            sustain: stac ? 0.45 : (puls ? 0.62 : 0.85),
            release: stac ? 0.08 : (puls ? 0.11 : 0.16)
        }
    };
}

// Accordéon des Balkans : deux jeux d'anches désaccordés ; la ligne (art 'mel' ou 'lin') peut être doublée à l'octave inférieure.
// Articulations : 'pah' (accord court), 'run' / 'mel' (note vive), 'lin' (ligne chantée, liée au soufflet : attaque douce, relâchement
// long qui recouvre la note suivante), 'orn' (petite note d'ornement : attaque et relâchement très courts), 'arp' et 'pad' (main gauche
// arpégée ou tenue, très douce).
function accordionNotes(env, e, time, beatSec) {
    const rand = randOf(env);
    const lin = e.art === 'lin', grace = e.art === 'orn', soft = e.art === 'arp' || e.art === 'pad';
    const run = e.art === 'run' || e.art === 'mel' || grace;
    const vel = e.vel * (0.94 + rand() * 0.12);
    const base = Math.min(1.15, 0.3 + 0.9 * vel);
    const dur = Math.max(0.05, e.dur * beatSec);
    const n = e.intervals.length;
    const ivs = ((e.art === 'mel' || lin) && e.oct) ? e.intervals.concat(e.intervals.map(x => x - 12)) : e.intervals;
    const notes = [];
    // e.dry (accordéon norteño de l'orchestre Mexique) : deux anches presque accordées, la seconde plus discrète : son net, aéré
    const reeds = e.dry ? [-3, 3] : [-9, 9];
    reeds.forEach((cents, k) => {
        ivs.forEach((iv, idx) => {
            const noteStr = playNoteName(env.instrumentKey, e.rootIndex || 0, iv, OCT);
            const tilt = idx >= n ? 0.5 : ((n > 1 && idx === n - 1) ? 1.08 : ((e.art === 'mel' || lin) ? 1.1 : 0.94));   // la voix aiguë chante un peu plus
            const when = Math.max(env.currentTime, time + idx * 0.004 + k * 0.002 + rand() * 0.004);
            notes.push({
                noteStr, when,
                opts: {
                    duration: dur, gain: base * tilt * 0.6 * (e.dry ? (k ? 0.55 : 1.15) : 1),
                    attack: grace ? 0.003 : (lin ? 0.01 : (run ? 0.006 : (soft ? 0.02 : 0.012))),
                    release: e.dry ? (grace ? 0.025 : 0.045) : (grace ? 0.03 : (lin ? 0.085 : (run ? 0.05 : (soft ? 0.12 : 0.07)))),
                    cents: cents + (rand() - 0.5) * 3
                }
            });
        });
    });
    return notes;
}

// Tango nuevo : bandonéon, violon, guitare électrique (attaque / release selon l'articulation). Violon aussi du Jazz manouche.
const PZ_ART = {
    bandoneon: { stab: [0.008, 0.05], line: [0.03, 0.09], sus: [0.07, 0.16], grace: [0.004, 0.03], lyr: [0.11, 0.24] },
    violin:    { stab: [0.01, 0.06],  line: [0.045, 0.12], sus: [0.1, 0.22], grace: [0.01, 0.04], lyr: [0.14, 0.3] },
    guitar:    { stab: [0.002, 0.1],  line: [0.003, 0.18], sus: [0.004, 0.45], grace: [0.002, 0.05], lyr: [0.01, 0.55] }
};
const PZ_SCALE = { bandoneon: 0.8, violin: 0.85, guitar: 0.85 };
function piazzollaNotes(env, e, time, beatSec, who) {
    const rand = randOf(env);
    const [att, rel] = PZ_ART[who][e.art] || PZ_ART[who].line;
    const SCALE = PZ_SCALE[who];
    const vel = e.vel * (0.94 + rand() * 0.12);
    const base = Math.min(1.15, 0.3 + 0.9 * vel) * SCALE;
    const dur = Math.max(0.06, e.dur * beatSec);
    const n = e.intervals.length;
    const layers = who === 'bandoneon' ? [-8, 8] : [0];          // bandonéon : deux jeux d'anches légèrement désaccordés
    const notes = [];
    layers.forEach((cents, k) => {
        e.intervals.forEach((iv, idx) => {
            const noteStr = playNoteName(env.instrumentKey, e.rootIndex || 0, iv, OCT);
            const tilt = (n > 1 && idx === n - 1) ? 1.08 : (n > 1 ? 0.92 : 1);   // la voix aiguë chante un peu plus
            const when = Math.max(env.currentTime, time + idx * 0.004 + k * 0.002 + rand() * 0.004);
            const opts = {
                duration: dur, gain: base * tilt * (layers.length > 1 ? 0.75 : 1), attack: att, release: rel,
                cents: cents + (rand() - 0.5) * 4
            };
            if (who === 'violin' && e.art !== 'stab' && e.art !== 'grace') {
                // violon (échantillons VPO) : note longue en passages enchaînés plutôt qu'en boucle courte, profil d'archet sur
                // les notes longues ; note liée (e.legato) : sans nouvelle attaque, un peu plus fondue dans la précédente
                opts.xfade = true;
                if (dur >= 0.7) opts.swell = e.art === 'sus' ? 0.8 : 1;
                if (e.legato) { opts.offset = 0.1; opts.attack = Math.max(0.03, att * 0.6); }
            }
            notes.push({ noteStr, when, opts });
        });
    });
    return notes;
}

// Jazz manouche : guitare rythmique (la pompe) et guitare solo, cordes métal attaquées au médiator (orchestre band/manouche-plan.js).
//   pompe  e.art : 'boom' (coup descendant bref, cordes graves), 'chick' (accord entier aussitôt étouffé), 'ghost' (coup remonté
//          étouffé, presque muet), 'slide' (accord glissé, étouffé comme un « tchac »), 'roll' (petit coup du roulement de fin
//          de phrase), 'ballad' (coup doux qui sonne un peu) ;
//          un coup descendant va du grave à l'aigu (e.dir < 0 : coup remonté), avec un léger retard aléatoire entre les cordes ;
//   lead   e.art : 'pick' (note de phrase, attaque franche) ou 'target' (note longue, laissée sonner) ; deux notes = octaves.
// Le volume vient du bus de chaque guitare (curseurs « Pompe » et « Guit. solo ») : pas de facteur de volume ici.
// La pompe reste en retrait de la guitare solo : coups moins forts, « boum » plus sourd, « tchac » net sans claquer.
const MN_ART = {
    boom:   { a: 0.003, r: 0.07, max: 0.2, g: 0.68 },
    chick:  { a: 0.0015, r: 0.04, max: 0.12, g: 0.84 },
    slide:  { a: 0.0015, r: 0.045, max: 0.14, g: 0.8 },
    ghost:  { a: 0.001, r: 0.02, max: 0.04, g: 0.42 },
    roll:   { a: 0.0015, r: 0.035, max: 0.08, g: 0.6 },
    ballad: { a: 0.004, r: 0.25, max: 1.2, g: 0.74 },
    pick:   { a: 0.0015, r: 0.09, max: 0.6, g: 1 },
    target: { a: 0.0015, r: 0.35, max: 1.8, g: 1 }
};
function manoucheNotes(env, e, time, beatSec) {
    const rand = randOf(env);
    const art = MN_ART[e.art] || MN_ART.pick;
    const vel = e.vel * (0.94 + rand() * 0.12);
    const n = e.intervals.length;
    const roll = n > 1 ? (e.roll !== undefined ? e.roll : 0.008) : 0;
    const dur = Math.max(0.03, Math.min(art.max, e.dur * beatSec));
    const off = env.transOffset || 0;
    return e.intervals.map((interval, idx) => {
        const order = e.dir < 0 ? (n - 1 - idx) : idx;
        const midi = 48 + interval + off;
        const tilt = e.inst === 'lead' ? 1 : 1 - 0.012 * Math.min(20, Math.max(0, midi - 52));   // pompe : cordes aiguës un peu moins fortes
        return {
            noteStr: playNoteName(env.instrumentKey, e.rootIndex || 0, interval, OCT),
            when: Math.max(env.currentTime, time + order * roll * (0.85 + rand() * 0.3)),
            opts: { duration: dur, gain: Math.min(1.25, (0.3 + 0.9 * vel) * art.g * tilt), attack: art.a, release: art.r, cents: (rand() - 0.5) * 4 }
        };
    });
}

// Contrebasse à l'archet (tango) ; dur et vel sont déjà calculés par le moteur.
function arcoNote(env, abs, time, dur, vel) {
    return {
        noteStr: playNoteName(env.instrumentKey, abs, 0, OCT - 1),
        when: Math.max(env.currentTime, time),
        opts: { duration: dur, attack: 0.07, release: 0.25, gain: Math.min(1.05, 0.5 + 0.5 * vel) * env.bassVolume }
    };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { playNoteName, bassNote, pianoNotes, rockNotes, guitarNotes, classicalGuitarNotes, brassNotes, tubaNote, accordionNotes, piazzollaNotes, arcoNote, manoucheNotes };
}
