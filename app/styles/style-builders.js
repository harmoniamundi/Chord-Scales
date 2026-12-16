// styles/style-builders.js — un générateur de grille par style musical (valse jazz, blues, bossa, tango…).
// Chaque entrée de STYLE_BUILDERS reçoit la boîte à outils de styles/toolkit.js et renvoie le modèle du style :
// une liste d'accords { r, c, m, s, section, phrase, function }. Sans DOM, sans état : testable seul.
// Chargé par index.html via <script src="styles/style-builders.js"> (après styles/toolkit.js) et testé par styles/style-builders.test.js.

// Sous Node, la boîte à outils se charge ; en navigateur c'est un global (styles/toolkit.js).
if (typeof makeStyleToolkit === 'undefined' && typeof require === 'function') {
    var { makeStyleToolkit, minorizeJazz } = require('./toolkit.js');
}
// Triades (theory.js) : globales en navigateur, à charger sous Node.
const SB_THEORY = (typeof triadizeItem !== 'undefined') ? { triadizeItem, TRIAD_STYLES } : require('../theory.js');

// ============ Flamenco ============
// Trois palos jouables par l'orchestre « Guitare » (rythme imposé f-solea / f-bulerias / f-tangos, voir band/flamenco-plan.js) :
//  - soleá et bulerías : mesure de 12 temps (12/8), 12 compás en trois cellules de quatre ;
//  - rumba / tangos : 4/4, 16 mesures en quatre cellules de quatre.
// Harmonie en mode flamenco (phrygien) : cadence andalouse La mineur - Sol - Fa - Mi (i - bVII - bVI - V), Mi majeur sur la gamme phrygienne
// dominante (V7(b9) en renouvellement), iv (Ré mineur) et III (Do) pour les couleurs. Des triades et un accord par compás, ou deux
// (moitiés de compás : Am|G puis F|E) comme dans les palos rapides. Chaque cellule part de l'accord que la précédente appelle.
function flamencoForm(t, palo) {
    const { R, pick, join, abs, keyRoot } = t;
    const row = (rows, sec, phr) => rows.map(([off, c, sc, fn, m = 1, sp]) => {
        const it = abs(off, c, m, sc, sec, phr, fn);
        if (sp) it.split = { r: (keyRoot + sp[0] + 12) % 12, c: sp[1], s: sp[2] };
        return it;
    });
    const Vc = (R && R() < 0.3) ? '7b9' : 'majTriad';          // le Mi est le plus souvent majeur ; la neuvième mineure vient en renouvellement
    const sp = {
        i: [0, 'minTriad', 'aeolian'], VII: [10, 'majTriad', 'mixolydian'], VI: [8, 'majTriad', 'lydian'], V: [7, Vc, 'phrygianDominant']
    };
    const i = (m = 1, s) => [0, 'minTriad', 'aeolian', 'tonic', m, s];
    const VII = (m = 1, s) => [10, 'majTriad', 'mixolydian', 'predominant', m, s];
    const VI = (m = 1, s) => [8, 'majTriad', 'lydian', 'predominant', m, s];
    const V = (m = 1, s) => [7, Vc, 'phrygianDominant', 'dominant', m, s];
    const iv = (m = 1, s) => [5, 'minTriad', 'dorian', 'predominant', m, s];
    const III = (m = 1, s) => [3, 'majTriad', 'ionian', 'color', m, s];
    // Cellules de quatre mesures
    const T = [ [i(), VII(), VI(), V()], [i(1, sp.VII), VI(1, sp.V), i(1, sp.VII), VI(1, sp.V)], [i(2), VI(), V()], [i(), iv(), VI(), V()], [i(), VII(), VI(1, sp.V), V()] ];   // part de i, finit sur V
    const U = [ [i(), VI(), V(), i()], [i(2), V(), i()], [i(1, sp.VII), VI(1, sp.V), i(2)], [i(), iv(), V(), i()], [i(), VII(), VI(), i()] ];                                // part de i, finit sur i
    const Rm = [ [V(2), VI(), V()], [V(), VI(), V(2)], [V(1, sp.VI), VI(1, sp.V), V(2)] ];                                                                                       // « por medio » : part de V, finit sur V
    const W = [ [V(), VI(), V(), VI()], [V(2), VI(), V()], [V(1, sp.VI), V(1, sp.VI), V(1, sp.VI), V()] ];                                                                        // pendule Mi - Fa des bulerías
    const B = [ [iv(1), i(1), V(2)], [iv(), i(), iv(), V()], [iv(2), V(2)], [III(), VII(), VI(), V()] ];                                                                          // contraste de la rumba : part de i, finit sur V
    let template;
    const a = pick(T);
    // conséquent de même début que chaque cellule de T, mais qui finit sur i : c'est le retour de A des bulerías
    const closeOf = [U[4], U[2], U[1], U[3], U[4]];
    if (palo === 'solea') template = join(row(a, 'A', 'A1'), row(pick(U), 'A', 'A2'), row(pick(Rm), 'B', 'B1'));
    else if (palo === 'bulerias') template = join(row(a, 'A', 'A1'), row(pick(W), 'B', 'B1'), row(closeOf[T.indexOf(a)], 'A2', 'A3'));
    else template = join(row(a, 'A', 'A1'), row(pick(U), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(a, 'A2', 'A3'));
    return template;
}

// Début d'une phrase (cellules [nom, mesures, …]) : ses `bars` premières mesures. Sert à écrire un retour de A, ou un A′ qui commence
// comme A et finit autrement : la partie se reconnaît à son début.
function headOf(spec, bars = 4) {
    const out = [];
    let n = 0;
    for (const [nm, m = 1, ...rest] of spec) {
        if (n >= bars) break;
        const k = Math.min(m, bars - n);
        out.push([nm, k, ...rest]);
        n += k;
    }
    return out;
}

// ============ Afro-samba (Baden Powell) ============
// Joué par l'orchestre « Guitare » avec le rythme « g-baden » (violão brésilien, band/baden-plan.js), en 2/4.
// Vocabulaire des afro-sambas et des sambas de Baden Powell et Vinicius de Moraes : vamp modal en mineur dorien i7 - IV7 (dans l'esprit
// de « Canto de Ossanha »), longues pédales sur le i ou le IV (« Berimbau »), ligne chromatique descendante sur la tonique mineure
// (i - i(maj7) - i7 - i6, comme dans « Samba em prelúdio »), partie B qui s'éclaire vers le relatif (iv7 - ♭VII7 - ♭IIImaj7) ou
// glisse par ♭VI7 sur la dominante V7(b9), retour par iiø - V7(b9) ou par le triton ♭II7. Les accords durent deux mesures ou plus.
// Forme de 32 mesures : A A' B A'', cellules de huit mesures.
function afroSambaForm(t) {
    const { pick, join, abs } = t;
    const C = {
        i7: [0, 'm7', 'dorian', 'tonic'], i9: [0, 'm9', 'dorian', 'tonic'], iT: [0, 'minTriad', 'dorian', 'tonic'],
        iM7: [0, 'mmaj7', 'melodicMinor', 'tonic'], i6: [0, 'x:m:P:6:-', 'dorian', 'tonic'],
        IV7: [5, '7', 'mixolydian', 'predominant'], IV9: [5, '9', 'mixolydian', 'predominant'], iv7: [5, 'm7', 'dorian', 'predominant'],
        bVII7: [10, '7', 'mixolydian', 'secondaryDominant'], bIII: [3, 'maj7', 'ionian', 'color'], bVI: [8, 'maj7', 'lydian', 'predominant'],
        bVI7: [8, '7', 'lydianDominant', 'predominant'], bII7: [1, '7', 'lydianDominant', 'dominant'],
        iio: [2, 'm7b5', 'locrianSharp2', 'predominant'], V: [7, '7b9', 'phrygianDominant', 'dominant'], Vsus: [7, '7sus4', 'mixolydian', 'dominant']
    };
    const row = (spec, sec, phr) => spec.map(([nm, m]) => { const [off, c, sc, fn] = C[nm]; return abs(off, c, m, sc, sec, phr, fn); });
    const A = [
        [['i7', 2], ['IV7', 2], ['i7', 2], ['IV7', 2]],              // vamp dorien (Ossanha)
        [['iT', 2], ['iM7', 2], ['i7', 2], ['i6', 2]],               // ligne chromatique descendante
        [['i9', 2], ['IV9', 2], ['iio', 1], ['V', 1], ['i9', 2]],
        [['i7', 4], ['IV7', 4]],                                     // longues pédales (Berimbau)
        [['iT', 2], ['iM7', 2], ['i7', 2], ['IV7', 2]]
    ];
    const B = [
        [['iv7', 2], ['bVII7', 2], ['bIII', 2], ['iio', 1], ['V', 1]],
        [['iv7', 2], ['i7', 2], ['bVI7', 2], ['V', 2]],
        [['bIII', 2], ['bVI', 2], ['iio', 2], ['V', 2]],
        [['iv7', 2], ['bVII7', 2], ['bIII', 2], ['bVI7', 1], ['V', 1]],
        [['bVI', 2], ['Vsus', 2], ['bVI', 2], ['V', 2]]
    ];
    // Dernier A : les quatre premières mesures de A, puis une conclusion sur i
    const E = [
        [['bII7', 2], ['i9', 2]],
        [['iio', 1], ['V', 1], ['i6', 2]],
        [['i7', 1], ['bII7', 1], ['i6', 2]],
        [['iio', 1], ['V', 1], ['i7', 2]]
    ];
    const a = pick(A);
    return join(row(a, 'A', 'A1'), row(a, 'A2', 'A2'), row(pick(B), 'B', 'B1'), row([...headOf(a), ...pick(E)], 'A3', 'A3'));
}

// ============ Styles brésiliens joués par l'orchestre Brasil (band/brasil-plan.js) ============
// Cellule : [nom, mesures, nom de l'accord de la 2e moitié de mesure (facultatif)] ; kcs : tonalité traversée (décalage de la tonique).
function brKitRow(t, C) {
    const { abs, keyRoot } = t;
    return (spec, sec, phr, kc) => spec.map(([nm, m = 1, half]) => {
        const [off, c, sc, fn] = C[nm];
        const it = abs(off, c, m, sc, sec, phr, fn);
        if (half) { const h = C[half]; it.split = { r: (keyRoot + h[0] + 12) % 12, c: h[1], s: h[2] }; }
        if (Number.isInteger(kc)) it.kc = kc;
        return it;
    });
}

// Choro (2/4), 32 mesures, un accord par mesure le plus souvent. Vocabulaire du choro (Pixinguinha, Jacob do Bandolim, Waldir
// Azevedo) : I6, chaînes de dominantes secondaires (VI7 → ii, III7 → vi, II7 → V, I7 → IV), diminués de passage (I - #I°7 - ii,
// IV - #IV°7 - I), sous-dominante mineure empruntée (IV - iv6 - I). Formes : A A' B A' (B au relatif mineur) ou A B C A'
// (C à la sous-dominante, comme la troisième partie d'un choro en rondeau). En mode mineur : i, iv, V7(b9), I7 vers iv, partie B au
// relatif majeur. Cellules de quatre mesures ; une cellule « Q » finit sur V7, une cellule « R » revient à I.
function choroForm(t) {
    const { R, pick, join, minorQuality } = t;
    if (minorQuality) {
        const C = {
            i: [0, 'minTriad', 'harmonicMinor', 'tonic'], i6: [0, 'x:m:P:6:-', 'melodicMinor', 'tonic'], iv: [5, 'minTriad', 'dorian', 'predominant'],
            V: [7, '7b9', 'phrygianDominant', 'dominant'], vii0: [11, 'dim7', 'wholeHalfDim', 'dominant'], iio: [2, 'm7b5', 'locrianSharp2', 'predominant'],
            I7: [0, '7b9', 'phrygianDominant', 'secondaryDominant'], bVI: [8, 'majTriad', 'lydian', 'predominant'], II7: [2, '7', 'mixolydian', 'secondaryDominant'],
            III: [3, '6', 'ionian', 'tonic'], bVII7: [10, '7', 'mixolydian', 'secondaryDominant'], ivR: [8, 'majTriad', 'lydian', 'predominant'], iiR: [5, 'm7', 'dorian', 'predominant']
        };
        const row = brKitRow(t, C);
        const Q = [ [['i', 2], ['V', 2]], [['i'], ['iv'], ['V', 2]], [['i'], ['vii0'], ['i'], ['V']], [['i'], ['I7'], ['iv'], ['V']] ];
        const Rr = [ [['I7'], ['iv'], ['V'], ['i']], [['bVI'], ['iio'], ['V'], ['i']], [['iv'], ['i6'], ['iio', 1, 'V'], ['i']], [['II7'], ['V'], ['i', 2]] ];
        const B = [ [['bVII7'], ['III'], ['iiR'], ['bVII7']], [['III', 2], ['ivR'], ['bVII7']], [['III'], ['bVII7'], ['III'], ['V']] ];
        const B2 = [ [['III'], ['ivR'], ['V'], ['i']], [['III'], ['bVII7'], ['iio'], ['V']] ];
        const q = pick(Q), r = pick(Rr);
        return join(row(q, 'A', 'A1'), row(r, 'A', 'A2'), row(pick(B), 'B', 'B1', 3), row(pick(B2), 'B', 'B2'),
            row(q, 'A2', 'A3'), row(r, 'A2', 'A4'), row(q, 'A3', 'A5'), row(r, 'A3', 'A6'));
    }
    const C = {
        I: [0, '6', 'ionian', 'tonic'], IT: [0, 'majTriad', 'ionian', 'tonic'], sI0: [1, 'dim7', 'wholeHalfDim', 'color'],
        ii: [2, 'minTriad', 'dorian', 'predominant'], ii7: [2, 'm7', 'dorian', 'predominant'], II7: [2, '7', 'mixolydian', 'secondaryDominant'],
        III7: [4, '7b9', 'phrygianDominant', 'secondaryDominant'], IV: [5, '6', 'lydian', 'predominant'], iv6: [5, 'x:m:P:6:-', 'melodicMinor', 'predominant'],
        sIV0: [6, 'dim7', 'wholeHalfDim', 'color'], V: [7, '7', 'mixolydian', 'dominant'], Vb9: [7, '7b9', 'mixolydianFlat9', 'dominant'],
        VI7: [9, '7b9', 'phrygianDominant', 'secondaryDominant'], vi: [9, 'minTriad', 'harmonicMinor', 'tonic'], I7: [0, '7', 'mixolydian', 'secondaryDominant'],
        bIII0: [3, 'dim7', 'wholeHalfDim', 'color'],
        // partie C, à la sous-dominante (IV devient la tonique ; I7 est sa dominante)
        cI: [5, '6', 'ionian', 'tonic'], cVI7: [2, '7b9', 'phrygianDominant', 'secondaryDominant'], cii: [7, 'minTriad', 'dorian', 'predominant'],
        cV: [0, '7', 'mixolydian', 'dominant'], civ: [10, 'x:m:P:6:-', 'melodicMinor', 'predominant'], csI0: [6, 'dim7', 'wholeHalfDim', 'color']
    };
    const row = brKitRow(t, C);
    const Q = [ [['I'], ['VI7'], ['ii'], ['V']], [['I'], ['sI0'], ['ii'], ['V']], [['I', 2], ['II7'], ['V']], [['I'], ['III7'], ['vi'], ['V']], [['I'], ['bIII0'], ['ii7'], ['V']] ];
    const Rr = [ [['I7'], ['IV'], ['iv6'], ['I']], [['I'], ['VI7'], ['II7', 1, 'V'], ['I']], [['IV'], ['sIV0'], ['ii', 1, 'V'], ['I']], [['III7'], ['vi'], ['II7', 1, 'Vb9'], ['I']] ];
    // B au relatif mineur : vi - III7 (sa dominante) - ii (son iv), retour par V7
    const B = [ [['vi', 2], ['III7', 2]], [['vi'], ['ii'], ['III7', 2]], [['vi'], ['VI7'], ['ii'], ['III7']] ];
    const B2 = [ [['vi'], ['III7'], ['vi'], ['V']], [['ii'], ['III7'], ['vi'], ['Vb9']], [['vi'], ['II7'], ['ii'], ['V']] ];
    const Cc = [ [['cI'], ['cVI7'], ['cii'], ['cV']], [['cI', 2], ['cV', 2]], [['cI'], ['csI0'], ['cii'], ['cV']] ];
    const C2 = [ [['cI'], ['civ'], ['I'], ['V']], [['cI'], ['cV'], ['cI'], ['V']] ];
    const rondo = !!(R && R() < 0.4);
    const q = pick(Q), r = pick(Rr); // le même A à chaque retour, comme dans un choro
    if (rondo) {
        return join(row(q, 'A', 'A1'), row(r, 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(B2), 'B', 'B2'),
            row(pick(Cc), 'C', 'C1', 5), row(pick(C2), 'C', 'C2', 5), row(q, 'A2', 'A3', 0), row(r, 'A2', 'A4', 0));
    }
    return join(row(q, 'A', 'A1'), row(r, 'A', 'A2'), row(q, 'A2', 'A3'), row(r, 'A2', 'A4'),
        row(pick(B), 'B', 'B1'), row(pick(B2), 'B', 'B2'), row(q, 'A3', 'A5'), row(r, 'A3', 'A6'));
}

// Partido alto (2/4), 32 mesures : refrão cyclique (I6 - VI7 - ii - V7, iii - VI7 - ii - V7), « segunda » qui passe par la
// sous-dominante (I7 - IV - iv6 - I), conclusion ii - V7 - I. En mode mineur : i - iv - V7 - i, ♭VI - iiø - V7, I7 vers iv.
function partidoForm(t) {
    const { pick, join, minorQuality } = t;
    const C = minorQuality ? {
        T: [0, 'm7', 'dorian', 'tonic'], T6: [0, 'x:m:P:6:-', 'melodicMinor', 'tonic'], S: [5, 'm7', 'dorian', 'predominant'],
        D: [7, '7b9', 'phrygianDominant', 'dominant'], P: [2, 'm7b5', 'locrianSharp2', 'predominant'], SD: [0, '7b9', 'phrygianDominant', 'secondaryDominant'],
        X: [8, 'maj7', 'lydian', 'predominant'], Y: [3, 'maj7', 'ionian', 'tonic'], Z: [10, '7', 'mixolydian', 'secondaryDominant']
    } : {
        T: [0, '6', 'ionian', 'tonic'], T6: [0, 'x:M:P:6:9', 'ionian', 'tonic'], S: [5, '6', 'lydian', 'predominant'],
        D: [7, '7', 'mixolydian', 'dominant'], P: [2, 'm7', 'dorian', 'predominant'], SD: [0, '7', 'mixolydian', 'secondaryDominant'],
        X: [9, '7b9', 'phrygianDominant', 'secondaryDominant'], Y: [4, 'm7', 'phrygian', 'tonic'], Z: [5, 'x:m:P:6:-', 'melodicMinor', 'predominant']
    };
    const row = brKitRow(t, C);
    // refrão : part de T, finit sur D
    const Q = minorQuality
        ? [ [['T'], ['S'], ['D', 2]], [['T'], ['X'], ['P'], ['D']], [['T', 2], ['P'], ['D']], [['T'], ['SD'], ['S'], ['D']] ]
        : [ [['T'], ['X'], ['P'], ['D']], [['Y'], ['X'], ['P'], ['D']], [['T', 2], ['P'], ['D']], [['T'], ['X'], ['P', 1, 'D'], ['D']] ];
    // retour sur T
    const Rr = minorQuality
        ? [ [['X'], ['P'], ['D'], ['T']], [['S'], ['D'], ['T', 2]], [['SD'], ['S'], ['D'], ['T6']] ]
        : [ [['P'], ['D'], ['T', 2]], [['Y'], ['X'], ['P', 1, 'D'], ['T']], [['T'], ['X'], ['P', 1, 'D'], ['T6']] ];
    // segunda : passage par la sous-dominante
    const B = minorQuality
        ? [ [['SD'], ['S'], ['Z'], ['Y']], [['S', 2], ['D', 2]], [['Y'], ['Z'], ['Y'], ['D']] ]
        : [ [['SD'], ['S'], ['Z'], ['T']], [['S'], ['Z'], ['T'], ['X']], [['SD', 2], ['S'], ['Z']] ];
    const q = pick(Q), r = pick(Rr); // le refrão revient identique
    return join(row(q, 'A', 'A1'), row(r, 'A', 'A2'), row(q, 'A2', 'A3'), row(r, 'A2', 'A4'),
        row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'), row(q, 'A3', 'A5'), row(r, 'A3', 'A6'));
}

// Baião (2/4), 32 mesures, dans l'esprit de Luiz Gonzaga : peu d'accords, deux mesures chacun. I - IV - V7 sur le mode
// mixolydien (le « modo nordestino », souvent avec la quarte augmentée : lydien ♭7 sur I7), I7 qui mène à IV, ii et vi pour la
// partie B. En mode mineur (dorien du sertão) : i - IV7 - i, ♭VII, V7. Forme A A' B A'.
function baiaoForm(t) {
    const { pick, join, minorQuality } = t;
    const C = minorQuality ? {
        I: [0, 'minTriad', 'dorian', 'tonic'], I7: [0, 'm7', 'dorian', 'tonic'], IV: [5, '7', 'mixolydian', 'predominant'], IV7: [5, '7', 'mixolydian', 'predominant'],
        V: [7, '7', 'phrygianDominant', 'dominant'], ii: [10, 'majTriad', 'mixolydian', 'predominant'], vi: [3, 'majTriad', 'ionian', 'predominant'],
        iv: [5, 'minTriad', 'dorian', 'predominant']
    } : {
        I: [0, 'majTriad', 'mixolydian', 'tonic'], I7: [0, '7', 'lydianDominant', 'tonic'], IV: [5, 'majTriad', 'mixolydian', 'predominant'],
        IV7: [5, '7', 'mixolydian', 'predominant'], V: [7, '7', 'mixolydian', 'dominant'], ii: [2, 'minTriad', 'dorian', 'predominant'],
        vi: [9, 'minTriad', 'aeolian', 'predominant'], iv: [5, 'minTriad', 'dorian', 'predominant']
    };
    const row = brKitRow(t, C);
    const Q = [ [['I', 2], ['IV', 2], ['I', 2], ['V', 2]], [['I', 2], ['I7', 2], ['IV', 2], ['V', 2]], [['I'], ['IV'], ['I'], ['V'], ['I', 2], ['V', 2]], [['I', 4], ['V', 4]],
        [['I', 2], ['V', 2], ['I', 2], ['V', 2]], [['I', 2], ['ii', 2], ['IV', 2], ['V', 2]] ];
    // A′ : les quatre premières mesures de A, puis une fin sur I (après I7, qui appelle IV, la fin part de IV)
    const Rr = [ [['V', 2], ['I', 2]], [['IV'], ['V'], ['I', 2]], [['V'], ['IV'], ['I', 2]], [['IV7', 2], ['I', 2]] ];
    const B = minorQuality
        ? [ [['ii', 2], ['vi', 2], ['IV', 2], ['V', 2]], [['iv', 2], ['I', 2], ['ii', 2], ['V', 2]], [['vi', 2], ['ii', 2], ['iv', 2], ['V', 2]], [['ii', 2], ['I', 2], ['vi', 2], ['V', 2]] ]
        : [ [['vi', 2], ['ii', 2], ['V', 2], ['I', 2]], [['IV', 2], ['IV7', 2], ['I', 2], ['V', 2]], [['ii', 2], ['V', 2], ['vi', 2], ['V', 2]], [['vi', 2], ['IV7', 2], ['ii', 2], ['V', 2]], [['IV', 2], ['I', 2], ['ii', 2], ['V', 2]] ];
    const q = pick(Q), head = headOf(q), last = head[head.length - 1][0];
    const close = [...head, ...pick(last === 'I7' ? [Rr[1], Rr[3]] : (last === 'V' ? [Rr[1], Rr[2], Rr[3]] : (last === 'IV' ? [Rr[0], Rr[2]] : Rr)))];
    return join(row(q, 'A', 'A1'), row(close, 'A2', 'A2'), row(pick(B), 'B', 'B1'), row(close, 'A3', 'A3'));
}

// Samba-canção / MPB (4/4 lent) et samba-jazz (4/4 rapide), 32 mesures A A' B A''. Harmonie de Jobim, Dorival Caymmi, Johnny
// Alf, Tamba Trio : Imaj7 - VI7(b9) - ii7 - V7, iii - VI7 - ii - V, II7 (V de V) en lydien ♭7, iv6 emprunté, ♭VII7 (backdoor),
// ♯ivø, ♭II7 (triton), viiø - III7 vers vi. Le samba-jazz enchaîne plus vite (un accord par mesure, ii-V dans la mesure).
// En mode mineur, la grille est transposée dans la tonalité mineure (minorizeJazz, styles de jazz tonal de styles/toolkit.js).
function brJazzKit(t) {
    const C = {
        I: [0, 'maj7', 'ionian', 'tonic'], I6: [0, '6', 'ionian', 'tonic'], I69: [0, 'x:M:P:6:9', 'ionian', 'tonic'],
        ii: [2, 'm7', 'dorian', 'predominant'], ii9: [2, 'm9', 'dorian', 'predominant'], iii: [4, 'm7', 'phrygian', 'tonic'],
        VI7: [9, '7b9', 'phrygianDominant', 'secondaryDominant'], II7: [2, '9', 'lydianDominant', 'secondaryDominant'],
        V7: [7, '7', 'mixolydian', 'dominant'], V9: [7, '9', 'mixolydian', 'dominant'], V13: [7, 'x:M:P:b7:13', 'mixolydian', 'dominant'],
        Vsus: [7, '7sus4', 'mixolydian', 'dominant'], Valt: [7, '7alt', 'altered', 'dominant'],
        IV: [5, 'maj7', 'lydian', 'predominant'], iv6: [5, 'x:m:P:6:-', 'melodicMinor', 'predominant'], bVII7: [10, '9', 'lydianDominant', 'predominant'],
        sivo: [6, 'm7b5', 'locrianSharp2', 'predominant'], viio: [11, 'm7b5', 'locrianSharp2', 'predominant'], III7: [4, '7b9', 'phrygianDominant', 'secondaryDominant'],
        vi: [9, 'm7', 'aeolian', 'tonic'], I7: [0, '9', 'mixolydian', 'secondaryDominant'], v: [7, 'm7', 'dorian', 'predominant'],
        bII7: [1, '7', 'lydianDominant', 'dominant'], bVI: [8, 'maj7', 'lydian', 'color']
    };
    return brKitRow(t, C);
}
// A et A′ d'une forme A A′ B A′ : A′ reprend les quatre premières mesures de A et finit sur I. La fin qui part de iii (la dernière)
// est écartée quand ces mesures s'arrêtent sur une dominante qui appelle ii (VI7, II7).
function jazzReturn(t, A, E) {
    const a = t.pick(A), head = headOf(a);
    const callsTwo = ['VI7', 'II7'].includes(head[head.length - 1][0]);
    return { a, close: [...head, ...t.pick(callsTwo ? E.slice(0, 3) : E)] };
}
function sambaCancaoForm(t) {
    const { pick, join } = t;
    const row = brJazzKit(t);
    const A = [
        [['I', 2], ['VI7', 2], ['ii9', 2], ['V13', 2]],
        [['I'], ['iii'], ['VI7', 2], ['ii', 2], ['V9', 2]],
        [['I69', 2], ['bVII7', 2], ['I', 2], ['Vsus'], ['V9']],
        [['I', 2], ['II7', 2], ['ii9', 2], ['V13', 2]]
    ];
    const E = [   // fins de A′ (quatre mesures), sur I ; celle qui part de iii ne suit pas une dominante qui appelle ii
        [['ii'], ['V9'], ['I69', 2]],
        [['ii9'], ['Valt'], ['I69', 2]],
        [['ii', 1, 'V13'], ['I'], ['iv6'], ['I69']],
        [['iii'], ['VI7'], ['ii', 1, 'V13'], ['I']]
    ];
    const B = [   // part après I, finit sur V
        [['v'], ['I7'], ['IV', 2], ['iv6', 2], ['ii'], ['V13']],
        [['viio'], ['III7'], ['vi', 2], ['II7', 2], ['ii'], ['V9']],
        [['IV', 2], ['sivo', 2], ['iii'], ['VI7'], ['ii'], ['Vsus']],
        [['bVI', 2], ['bVII7', 2], ['iii'], ['VI7'], ['ii'], ['V9']]
    ];
    const { a, close } = jazzReturn(t, A, E);
    return join(row(a, 'A', 'A1'), row(close, 'A2', 'A2'), row(pick(B), 'B', 'B1'), row(close, 'A3', 'A3'));
}
function sambaJazzForm(t) {
    const { pick, join } = t;
    const row = brJazzKit(t);
    const A = [
        [['I6', 2], ['VI7', 2], ['ii', 2], ['V7', 2]],
        [['I6', 2], ['II7', 2], ['ii', 2], ['V7', 2]],
        [['I6'], ['VI7'], ['ii'], ['V7'], ['iii'], ['VI7'], ['ii'], ['V7']],
        [['I6', 2], ['bVII7', 2], ['ii', 2], ['bII7', 2]]
    ];
    const E = [   // fins de A′ (quatre mesures), sur I ; celle qui part de iii ne suit pas une dominante qui appelle ii
        [['ii'], ['V7'], ['I6', 2]],
        [['ii'], ['bII7'], ['I69', 2]],
        [['ii', 1, 'bII7'], ['I6'], ['bVII7'], ['I69']],
        [['iii'], ['VI7'], ['ii', 1, 'V7'], ['I6']]
    ];
    const B = [
        [['v'], ['I7'], ['IV', 2], ['iv6'], ['bVII7'], ['ii'], ['V7']],
        [['viio'], ['III7'], ['vi', 2], ['II7', 2], ['ii'], ['V7']],
        [['IV', 2], ['iv6', 2], ['iii'], ['VI7'], ['ii'], ['Valt']]
    ];
    const { a, close } = jazzReturn(t, A, E);
    return join(row(a, 'A', 'A1'), row(close, 'A2', 'A2'), row(pick(B), 'B', 'B1'), row(close, 'A3', 'A3'));
}

// ============ Mexique (orchestre « Mexique », sans cuivres : band/mexico-plan.js) ============
// Cinq styles de grille. Harmonie des musiques populaires mexicaines : triades et dominante septième (son jarocho, huapango,
// polka norteña, ranchera), accords de septième, sixtes et dominantes secondaires du bolero romántico. Cellules de quatre (ou
// huit) mesures ; une cellule « Q » finit sur la dominante (la question), une cellule « R » revient à la tonique.

// Son jarocho (6/8), 16 mesures : courts cycles I - IV - V7 qui tournent (deux accords par mesure, comme « La Bamba » ou
// « El Siquisirí »), le V7 qui dure, une partie B qui insiste sur IV. En mode mineur (sones en menor : « La Llorona » jarocha) :
// i - iv - V7, ♭VII - ♭III.
// Son jalisciense du mariachi (6/8), 16 mesures (« El Son de la Negra », « Guadalajara ») : I et V7 qui alternent, souvent
// deux accords par mesure, IV, la dominante de la dominante (II7) ; partie B par I7 vers IV. En mode mineur : i - iv - V7,
// ♭VII - ♭III.
function mariachiForm(t) {
    const { pick, join, minorQuality } = t;
    if (minorQuality) {
        const row = brKitRow(t, {
            i: [0, 'minTriad', 'aeolian', 'tonic'], iv: [5, 'minTriad', 'dorian', 'predominant'], V: [7, '7', 'phrygianDominant', 'dominant'],
            VII: [10, 'majTriad', 'mixolydian', 'predominant'], III: [3, 'majTriad', 'ionian', 'tonic']
        });
        const Q = [ [['i', 2], ['V', 2]], [['i', 1, 'V'], ['i'], ['iv'], ['V']], [['i'], ['VII'], ['III'], ['V']] ];
        const Rr = [ [['V', 2], ['i', 2]], [['iv'], ['V'], ['i', 2]], [['V', 1, 'i'], ['V', 1, 'i'], ['V'], ['i']] ];
        const B = [ [['III', 2], ['VII'], ['V']], [['iv', 2], ['i'], ['V']] ];
        return join(row(pick(Q), 'A', 'A1'), row(pick(Rr), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'));
    }
    const row = brKitRow(t, {
        I: [0, 'majTriad', 'ionian', 'tonic'], IV: [5, 'majTriad', 'lydian', 'predominant'], V: [7, '7', 'mixolydian', 'dominant'],
        II7: [2, '7', 'mixolydian', 'secondaryDominant'], I7: [0, '7', 'mixolydian', 'secondaryDominant']
    });
    const Q = [ [['I', 1, 'V'], ['I', 1, 'V'], ['I'], ['V']], [['I', 2], ['V', 2]], [['I'], ['IV'], ['V', 2]], [['I', 2], ['II7'], ['V']] ];
    const Rr = [ [['V', 1, 'I'], ['V', 1, 'I'], ['V'], ['I']], [['V', 2], ['I', 2]], [['IV'], ['V'], ['I', 2]], [['II7'], ['V'], ['V'], ['I']] ];
    const B = [ [['I7'], ['IV', 2], ['V']], [['IV'], ['I'], ['II7'], ['V']], [['IV', 2], ['V', 2]] ];
    return join(row(pick(Q), 'A', 'A1'), row(pick(Rr), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'));
}

function sonJarochoForm(t) {
    const { pick, join, minorQuality } = t;
    if (minorQuality) {
        const row = brKitRow(t, {
            i: [0, 'minTriad', 'aeolian', 'tonic'], iv: [5, 'minTriad', 'dorian', 'predominant'], V: [7, '7', 'phrygianDominant', 'dominant'],
            VII: [10, 'majTriad', 'mixolydian', 'predominant'], III: [3, 'majTriad', 'ionian', 'tonic']
        });
        const Q = [ [['i', 1, 'iv'], ['V', 1, 'iv'], ['i', 1, 'iv'], ['V']], [['i'], ['iv'], ['V', 2]], [['i', 2], ['V', 2]], [['i'], ['VII'], ['III'], ['V']] ];
        const Rr = [ [['iv'], ['i'], ['V'], ['i']], [['V', 2], ['i', 2]], [['VII'], ['III'], ['V'], ['i']], [['i', 1, 'iv'], ['V', 1, 'iv'], ['i', 1, 'iv'], ['V', 1, 'i']] ];
        const B = [ [['III', 2], ['VII'], ['V']], [['iv'], ['V'], ['iv'], ['V']], [['VII'], ['III'], ['iv'], ['V']] ];
        return join(row(pick(Q), 'A', 'A1'), row(pick(Rr), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'));
    }
    const row = brKitRow(t, {
        I: [0, 'majTriad', 'ionian', 'tonic'], IV: [5, 'majTriad', 'lydian', 'predominant'], V: [7, '7', 'mixolydian', 'dominant']
    });
    const Q = [ [['I', 1, 'IV'], ['V', 1, 'IV'], ['I', 1, 'IV'], ['V']], [['I'], ['IV'], ['V', 2]], [['I', 2], ['V', 2]], [['I'], ['I', 1, 'IV'], ['V'], ['V']] ];
    const Rr = [ [['I', 1, 'IV'], ['V', 1, 'IV'], ['I', 1, 'IV'], ['V', 1, 'I']], [['IV'], ['I'], ['V'], ['I']], [['V', 2], ['I', 2]], [['IV', 1, 'V'], ['I'], ['V'], ['I']] ];
    const B = [ [['IV', 2], ['I'], ['V']], [['IV'], ['V'], ['IV'], ['V']], [['V'], ['IV'], ['I'], ['V']] ];
    return join(row(pick(Q), 'A', 'A1'), row(pick(Rr), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'));
}

// Huapango norteño (6/8), 16 mesures : I et V7 sur deux mesures, IV, la dominante de la dominante (II7) ; partie B par I7 vers IV.
// En mode mineur : i - iv - V7, ♭VII - ♭III, I7 vers iv.
function huapangoForm(t) {
    const { pick, join, minorQuality } = t;
    if (minorQuality) {
        const row = brKitRow(t, {
            i: [0, 'minTriad', 'aeolian', 'tonic'], iv: [5, 'minTriad', 'dorian', 'predominant'], V: [7, '7', 'phrygianDominant', 'dominant'],
            VII: [10, 'majTriad', 'mixolydian', 'predominant'], III: [3, 'majTriad', 'ionian', 'tonic'], I7: [0, '7', 'mixolydian', 'secondaryDominant']
        });
        const Q = [ [['i', 2], ['V', 2]], [['i'], ['iv'], ['V', 2]], [['i'], ['VII'], ['III'], ['V']], [['i', 3], ['V']] ];
        const Rr = [ [['V', 2], ['i', 2]], [['iv'], ['V'], ['i', 2]], [['VII'], ['V'], ['i', 2]] ];
        const B = [ [['I7'], ['iv', 2], ['V']], [['III', 2], ['VII'], ['V']], [['iv', 2], ['i'], ['V']] ];
        return join(row(pick(Q), 'A', 'A1'), row(pick(Rr), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'));
    }
    const row = brKitRow(t, {
        I: [0, 'majTriad', 'ionian', 'tonic'], IV: [5, 'majTriad', 'lydian', 'predominant'], V: [7, '7', 'mixolydian', 'dominant'],
        II7: [2, '7', 'mixolydian', 'secondaryDominant'], I7: [0, '7', 'mixolydian', 'secondaryDominant']
    });
    const Q = [ [['I', 2], ['V', 2]], [['I'], ['IV'], ['V', 2]], [['I', 2], ['II7'], ['V']], [['I', 3], ['V']] ];
    const Rr = [ [['V', 2], ['I', 2]], [['V'], ['IV'], ['V'], ['I']], [['IV'], ['V'], ['I', 2]], [['V', 3], ['I']] ];
    const B = [ [['I7'], ['IV', 2], ['V']], [['IV', 2], ['I'], ['V']], [['I7'], ['IV'], ['II7'], ['V']] ];
    return join(row(pick(Q), 'A', 'A1'), row(pick(Rr), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'));
}

// Polka norteña / corrido (2/4), 32 mesures : A A' (I - V7, deux mesures par accord le plus souvent, IV et II7), puis le « trío »
// de la polka à la sous-dominante (marqueur de modulation, kc = 5), puis A''. En mode mineur (corridos en menor) : i - iv - V7,
// trío au relatif majeur.
function polkaNortenaForm(t) {
    const { pick, join, minorQuality } = t;
    const C = minorQuality ? {
        I: [0, 'minTriad', 'aeolian', 'tonic'], IV: [5, 'minTriad', 'dorian', 'predominant'], V: [7, '7', 'phrygianDominant', 'dominant'],
        II7: [10, 'majTriad', 'mixolydian', 'predominant'],   // en mineur, ce « II7 » est le ♭VII qui mène à V7
        tI: [3, 'majTriad', 'ionian', 'tonic'], tV: [10, '7', 'mixolydian', 'dominant'], tIV: [8, 'majTriad', 'lydian', 'predominant']
    } : {
        I: [0, 'majTriad', 'ionian', 'tonic'], IV: [5, 'majTriad', 'lydian', 'predominant'], V: [7, '7', 'mixolydian', 'dominant'],
        II7: [2, '7', 'mixolydian', 'secondaryDominant'],
        tI: [5, 'majTriad', 'ionian', 'tonic'], tV: [0, '7', 'mixolydian', 'dominant'], tIV: [10, 'majTriad', 'lydian', 'predominant']
    };
    const row = brKitRow(t, C);
    const Q = [ [['I', 2], ['V', 2]], [['I'], ['IV'], ['V', 2]], [['I', 3], ['V']], [['I', 2], ['II7'], ['V']] ];
    const Rr = [ [['V', 2], ['I', 2]], [['V', 3], ['I']], [['IV'], ['V'], ['I', 2]], [['V'], ['IV'], ['V'], ['I']] ];
    const tQ = [ [['tI', 2], ['tV', 2]], [['tI'], ['tIV'], ['tV', 2]] ];
    const tR = [ [['tV', 2], ['tI', 2]], [['tIV'], ['tV'], ['tI', 2]] ];
    const kt = minorQuality ? 3 : 5;
    const q = pick(Q), r = pick(Rr);
    return join(row(q, 'A', 'A1'), row(r, 'A', 'A2'), row(q, 'A2', 'A3'), row(r, 'A2', 'A4'),
        row(pick(tQ), 'B', 'B1', kt), row(pick(tR), 'B', 'B2', kt), row(q, 'A3', 'A5', 0), row(r, 'A3', 'A6', 0));
}

// Bolero romántico du trío (4/4 lent), 32 mesures A A' B A'' (« Sabor a mí », « Contigo aprendí », Los Panchos) : Imaj7 - vi -
// ii - V7, iii - VI7 - ii - V7, diminué de passage (I - ♯I°7 - ii), I7 vers IV et iv6 emprunté (la couleur du bolero), ♯IV°7,
// partie B vers IV ou vers le relatif mineur (III7 - vi). En mode mineur (« Bésame mucho ») : i6, I7 vers iv, iiø - V7(b9),
// partie B par ♭VII7 vers ♭III.
function boleroTrioForm(t) {
    const { pick, join, minorQuality } = t;
    if (minorQuality) {
        const row = brKitRow(t, {
            i6: [0, 'x:m:P:6:-', 'melodicMinor', 'tonic'], i: [0, 'm7', 'aeolian', 'tonic'], I7: [0, '7b9', 'phrygianDominant', 'secondaryDominant'],
            iv: [5, 'm7', 'dorian', 'predominant'], iio: [2, 'm7b5', 'locrianSharp2', 'predominant'], V: [7, '7b9', 'phrygianDominant', 'dominant'],
            bVI: [8, 'maj7', 'lydian', 'predominant'], III: [3, 'maj7', 'ionian', 'tonic'], bVII7: [10, '7', 'mixolydian', 'secondaryDominant']
        });
        const AQ = [ [['i6'], ['I7'], ['iv', 2], ['iio'], ['V'], ['i6'], ['V']], [['i6', 2], ['iv'], ['iv'], ['iio'], ['V'], ['i'], ['V']], [['i6'], ['iv'], ['iio'], ['V'], ['i6'], ['I7'], ['iv'], ['V']] ];
        const AR = [ [['i6'], ['V'], ['i6', 2]], [['iio'], ['V'], ['i6', 2]], [['bVI'], ['V'], ['i6', 2]] ];   // fins de A′ : quatre mesures, sur i
        const B = [ [['iv'], ['bVII7'], ['III'], ['bVI'], ['iio'], ['V'], ['i6'], ['V']], [['bVII7'], ['III'], ['bVII7'], ['III'], ['iv'], ['bVI'], ['iio'], ['V']] ];
        // A′ : les quatre premières mesures de A, puis une fin ; après iv, on ne repart pas de ♭VI
        const a = pick(AQ), head = headOf(a);
        const close = [...head, ...pick(head[head.length - 1][0] === 'iv' ? AR.slice(0, 2) : AR)];
        return join(row(a, 'A', 'A1'), row(close, 'A2', 'A2'), row(pick(B), 'B', 'B1'), row(close, 'A3', 'A3'));
    }
    const row = brKitRow(t, {
        I: [0, 'maj7', 'ionian', 'tonic'], I6: [0, '6', 'ionian', 'tonic'], ii: [2, 'm7', 'dorian', 'predominant'], iii: [4, 'm7', 'phrygian', 'tonic'],
        vi: [9, 'm7', 'aeolian', 'tonic'], V: [7, '7', 'mixolydian', 'dominant'], Vb9: [7, '7b9', 'mixolydianFlat9', 'dominant'],
        VI7: [9, '7b9', 'phrygianDominant', 'secondaryDominant'], II7: [2, '7', 'mixolydian', 'secondaryDominant'], I7: [0, '7', 'mixolydian', 'secondaryDominant'],
        III7: [4, '7b9', 'phrygianDominant', 'secondaryDominant'], IV: [5, 'maj7', 'lydian', 'predominant'], iv6: [5, 'x:m:P:6:-', 'melodicMinor', 'predominant'],
        sIo: [1, 'dim7', 'wholeHalfDim', 'color'], sIVo: [6, 'dim7', 'wholeHalfDim', 'color']
    });
    const AQ = [
        [['I'], ['vi'], ['ii'], ['V'], ['iii'], ['VI7'], ['ii'], ['V']],
        [['I', 2], ['sIo'], ['ii'], ['V', 2], ['I'], ['Vb9']],
        [['I6'], ['VI7'], ['ii'], ['V'], ['I'], ['I7'], ['IV', 1, 'iv6'], ['V']]
    ];
    const AR = [
        // fins de A′ : quatre mesures, sur I
        [['I7'], ['IV'], ['iv6'], ['I']],
        [['iii'], ['VI7'], ['ii', 1, 'Vb9'], ['I']],
        [['I'], ['IV', 1, 'iv6'], ['Vb9'], ['I']]
    ];
    const B = [
        [['I7'], ['IV'], ['iv6'], ['I'], ['III7'], ['vi'], ['II7'], ['V']],
        [['III7'], ['vi'], ['III7'], ['vi'], ['II7', 2], ['ii'], ['V']],
        [['IV', 2], ['iv6', 2], ['iii'], ['VI7'], ['ii'], ['V']]
    ];
    // A′ : les quatre premières mesures de A, puis une fin ; si elles s'arrêtent sur ii, la fin commence par sa dominante
    const a = pick(AQ), head = headOf(a);
    const close = [...head, ...(head[head.length - 1][0] === 'ii' ? [['V'], ['Vb9'], ['I', 2]] : pick(AR))];
    return join(row(a, 'A', 'A1'), row(close, 'A2', 'A2'), row(pick(B), 'B', 'B1'), row(close, 'A3', 'A3'));
}

// Canción ranchera (vals, 3/4), 32 mesures : couplet (I et V7 longs, IV, II7) puis estribillo qui part par I7 vers IV et le iv
// emprunté, retour par V7. Accords de deux à quatre mesures. En mode mineur : i - iv - V7, ♭VII - ♭III, I7 vers iv.
function rancheraForm(t) {
    const { pick, join, minorQuality } = t;
    if (minorQuality) {
        const row = brKitRow(t, {
            i: [0, 'minTriad', 'aeolian', 'tonic'], iv: [5, 'minTriad', 'dorian', 'predominant'], V: [7, '7', 'phrygianDominant', 'dominant'],
            VII: [10, 'majTriad', 'mixolydian', 'predominant'], III: [3, 'majTriad', 'ionian', 'tonic'], I7: [0, '7', 'mixolydian', 'secondaryDominant']
        });
        const Q = [ [['i', 4], ['V', 4]], [['i', 2], ['iv', 2], ['V', 4]], [['i', 2], ['VII', 2], ['III', 2], ['V', 2]] ];
        const Rr = [ [['V', 4], ['i', 4]], [['iv', 2], ['i', 2], ['V', 2], ['i', 2]], [['VII', 2], ['III', 2], ['V', 2], ['i', 2]] ];
        const B = [ [['I7', 2], ['iv', 4], ['V', 2]], [['III', 4], ['VII', 2], ['V', 2]], [['iv', 4], ['i', 2], ['V', 2]] ];
        return join(row(pick(Q), 'A', 'A1'), row(pick(Rr), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'));
    }
    const row = brKitRow(t, {
        I: [0, 'majTriad', 'ionian', 'tonic'], IV: [5, 'majTriad', 'lydian', 'predominant'], V: [7, '7', 'mixolydian', 'dominant'],
        II7: [2, '7', 'mixolydian', 'secondaryDominant'], I7: [0, '7', 'mixolydian', 'secondaryDominant'], iv: [5, 'minTriad', 'dorian', 'predominant']
    });
    const Q = [ [['I', 4], ['V', 4]], [['I', 2], ['IV', 2], ['V', 4]], [['I', 3], ['I7'], ['IV', 2], ['V', 2]], [['I', 2], ['II7', 2], ['V', 4]] ];
    const Rr = [ [['V', 4], ['I', 4]], [['V', 2], ['IV', 2], ['V', 2], ['I', 2]], [['I7', 2], ['IV', 2], ['V', 2], ['I', 2]], [['IV', 2], ['iv', 2], ['I'], ['V'], ['I', 2]] ];
    const B = [ [['I7', 2], ['IV', 4], ['V', 2]], [['IV', 4], ['I', 2], ['V', 2]], [['IV', 2], ['iv', 2], ['I', 2], ['V', 2]] ];
    return join(row(pick(Q), 'A', 'A1'), row(pick(Rr), 'A', 'A2'), row(pick(B), 'B', 'B1'), row(pick(Rr), 'B', 'B2'));
}

// ============ Jazz manouche ============
// Joués par l'orchestre « Jazz manouche » (pompe, contrebasse, guitare solo, violon : band/manouche-plan.js). Le vocabulaire est celui
// du répertoire de Django Reinhardt : tonique mineure en accord de sixte (Lam6, sur le mineur mélodique), iv6 (Rém6), dominante
// V7 sur le phrygien dominant, ♭VI7 qui glisse sur V7 (Fa7 - Mi7), V7 de V (Si7 - Mi7), I7 qui mène au iv (La7 - Rém6) ;
// en majeur : I6 (ou 6/9), diminué de passage (Do6 - Do#°7 - Rém7), chaîne de dominantes I6 - VI7 - II7 - V7. Les accords
// durent souvent deux mesures. Formes de 32 mesures : grille de 16 mesures jouée deux fois (dans l'esprit de « Minor Swing »),
// AABA mineur ou AABA majeur (pont en dominantes, ou au relatif majeur avec modulation).
// Cellule : [nom, mesures, nom de l'accord de la 2e moitié de mesure (facultatif)].
function manoucheKit(t) {
    const { abs, keyRoot } = t;
    const M6 = 'x:m:P:6:-';
    const C = {
        i: [0, M6, 'melodicMinor', 'tonic'], iv: [5, M6, 'dorian', 'predominant'],
        V: [7, '7', 'phrygianDominant', 'dominant'], Vb9: [7, '7b9', 'phrygianDominant', 'dominant'],
        bVI7: [8, '7', 'lydianDominant', 'predominant'], II7: [2, '7', 'mixolydian', 'secondaryDominant'],
        iio: [2, 'm7b5', 'locrianSharp2', 'predominant'], I7: [0, '7', 'phrygianDominant', 'secondaryDominant'],
        bVII7: [10, '7', 'mixolydian', 'secondaryDominant'], bIII: [3, '6', 'ionian', 'color'],
        // majeur
        I: [0, '6', 'ionian', 'tonic'], I69: [0, 'x:M:P:6:9', 'ionian', 'tonic'], sI0: [1, 'dim7', 'wholeHalfDim', 'color'],
        ii: [2, 'm7', 'dorian', 'predominant'], Vm: [7, '7', 'mixolydian', 'dominant'], V9: [7, '9', 'mixolydian', 'dominant'],
        VI7: [9, '7', 'mixolydianFlat13', 'secondaryDominant'], III7: [4, '7', 'mixolydianFlat13', 'secondaryDominant'],
        IV: [5, '6', 'lydian', 'predominant'], ivm: [5, M6, 'melodicMinor', 'predominant'],
        I7M: [0, '7', 'mixolydian', 'secondaryDominant'], II7M: [2, '7', 'mixolydian', 'secondaryDominant']
    };
    // kc : tonalité traversée (décalage de la tonique) pour les cellules du pont au relatif majeur
    const row = (spec, sec, phr, kcs) => spec.map(([nm, m = 1, half], k) => {
        const [off, c, sc, fn] = C[nm];
        const it = abs(off, c, m, sc, sec, phr, fn);
        if (half) { const h = C[half]; it.split = { r: (keyRoot + h[0] + 12) % 12, c: h[1], s: h[2] }; }
        if (kcs) it.kc = kcs[k];
        return it;
    });
    return { C, row };
}
function manoucheForm(t) {
    const { R, pick, join, twinOf } = t;
    const { row } = manoucheKit(t);
    // A mineur de 8 mesures (part de i, finit sur i), seconde moitié de la grille de 16 (part de iv ou de I7, finit sur i), ponts (finissent sur V7)
    const MA = [
        [['i', 2], ['iv', 2], ['V', 2], ['i', 2]],                                   // « Minor Swing »
        [['i', 2], ['V', 4], ['i', 2]],                                              // « Les Yeux noirs »
        [['i', 1], ['I7', 1], ['iv', 2], ['iio', 1, 'V'], ['V', 1], ['i', 2]],
        [['i', 2], ['bVI7', 1], ['V', 1], ['i', 2], ['iio', 1, 'Vb9'], ['i', 1]]
    ];
    const MC = [
        [['iv', 2], ['i', 2], ['V', 2], ['i', 2]],
        [['iv', 2], ['i', 2], ['bVI7', 1], ['V', 1], ['i', 2]],
        [['I7', 2], ['iv', 2], ['i', 1], ['V', 1], ['i', 2]],
        [['iv', 2], ['i', 2], ['II7', 1], ['V', 1], ['i', 2]]
    ];
    const MB = [
        { s: [['I7', 2], ['iv', 2], ['II7', 2], ['V', 2]] },
        { s: [['bVII7', 2], ['bIII', 2], ['II7', 2], ['V', 2]], kc: [3, 3, 0, 0] },  // au relatif majeur
        { s: [['iv', 2], ['i', 2], ['II7', 2], ['V', 2]] }
    ];
    // Majeur : A ouvert (finit sur V7), A fermé (finit sur I), ponts
    const JA = [
        { o: [['I', 1], ['sI0', 1], ['ii', 1], ['Vm', 1], ['I', 1], ['VI7', 1], ['II7M', 1], ['Vm', 1]],
          c: [['I', 1], ['sI0', 1], ['ii', 1], ['Vm', 1], ['I', 1], ['VI7', 1], ['ii', 1, 'Vm'], ['I69', 1]] },
        { o: [['I', 2], ['VI7', 2], ['II7M', 2], ['Vm', 2]],
          c: [['I', 2], ['VI7', 2], ['II7M', 1], ['V9', 1], ['I', 2]] },
        { o: [['I', 1], ['VI7', 1], ['ii', 1], ['Vm', 1], ['III7', 1], ['VI7', 1], ['II7M', 1], ['Vm', 1]],
          c: [['I', 1], ['VI7', 1], ['ii', 1], ['Vm', 1], ['III7', 1], ['VI7', 1], ['ii', 1, 'Vm'], ['I69', 1]] }
    ];
    const JB = [
        [['III7', 2], ['VI7', 2], ['II7M', 2], ['Vm', 2]],
        [['I7M', 2], ['IV', 1], ['ivm', 1], ['I', 1], ['VI7', 1], ['II7M', 1], ['Vm', 1]]
    ];
    const kind = R ? R() : 0;
    if (kind < 0.4) {
        // grille de 16 mesures jouée deux fois (la reprise s'écrit avec des signes de reprise)
        const A = join(row(pick(MA), 'A', 'A1'), row(pick(MC), 'A', 'A2'));
        return join(A, twinOf(A, 'A2'));
    }
    if (kind < 0.7) {
        const a = pick(MA);
        const A = row(a, 'A', 'A1');
        const b = pick(MB);
        return join(A, twinOf(A, 'A2'), row(b.s, 'B', 'B1', b.kc), row(a, 'A3', 'A3'));
    }
    const ja = pick(JA);
    return join(row(ja.o, 'A', 'A1'), row(ja.c, 'A2', 'A2'), row(pick(JB), 'B', 'B1'), row(ja.c, 'A3', 'A3'));
}
// Valse manouche (3/4), 32 mesures : A mineur (16), puis B au relatif majeur qui revient au mineur (16).
function valseManoucheForm(t) {
    const { pick, join } = t;
    const { row } = manoucheKit(t);
    const VA = [
        [['i', 2], ['V', 2], ['V', 2], ['i', 2], ['iv', 2], ['i', 2], ['II7', 1], ['V', 1], ['i', 2]],
        [['i', 2], ['iv', 2], ['V', 2], ['i', 2], ['I7', 2], ['iv', 2], ['V', 2], ['i', 2]]
    ];
    const VB = [
        { s: [['bVII7', 2], ['bIII', 2], ['bVII7', 2], ['bIII', 2], ['iv', 2], ['i', 2], ['V', 2], ['i', 2]], kc: [3, 3, 3, 3, 0, 0, 0, 0] },
        { s: [['bIII', 2], ['bVII7', 2], ['bIII', 2], ['iio', 1], ['V', 1], ['iv', 2], ['i', 2], ['V', 2], ['i', 2]], kc: [3, 3, 3, 0, 0, 0, 0, 0, 0] }
    ];
    const b = pick(VB);
    return join(row(pick(VA), 'A', 'A1'), row(b.s, 'B', 'B1', b.kc));
}

// ============ Afrique : cellules ============
// Cellule = liste de [nom d'accord du toolkit, décalage depuis la tonique, mesures, nom de l'accord de la 2e moitié, son décalage,
// basse (décalage depuis la tonique)]. Les trois derniers sont facultatifs (null pour ne rien changer) : une mesure peut porter deux
// accords (moitiés de mesure), ou un accord sur une autre basse (I/V du mbaqanga).
function africaRows(t, spec, sec, phr) {
    const { CH, cells, keyRoot } = t;
    return spec.map(([nm, off, m = 1, snm, soff, boff]) => {
        const it = cells([[nm, off, m]], sec, phr)[0];
        if (snm) { const [c, sc] = CH[snm]; it.split = { r: (keyRoot + soff + 12) % 12, c, s: sc }; }
        if (Number.isInteger(boff)) it.bassRootIndex = (keyRoot + boff + 12) % 12;
        return it;
    });
}

// ============ Balkans : ballade et tsifteteli (4/4) ============
// Deux variantes jouées par l'orchestre Balkans (rythmes imposés bk-sevdah / bk-tsifte, voir band/balkan-plan.js), écrites avec les
// mêmes couleurs que le kolo : mineur harmonique sur la tonique, dorien sur iv, phrygien dominant (hijaz) sur V7(b9), seconde bémol.
// Triades, un accord par mesure ou deux (moitiés de mesure). Chaque cellule de quatre mesures part de l'accord que la précédente appelle.
function balkanKit(t) {
    const { keyRoot, abs } = t;
    const sp = {
        i: [0, 'minTriad', 'harmonicMinor'], iv: [5, 'minTriad', 'dorian'], V: [7, '7b9', 'phrygianDominant'], bII: [1, 'majTriad', 'lydian']
    };
    const row = (rows, sec, phr) => rows.map(([off, c, sc, fn, m = 1, spl]) => {
        const it = abs(off, c, m, sc, sec, phr, fn);
        if (spl) it.split = { r: (keyRoot + spl[0] + 12) % 12, c: spl[1], s: spl[2] };
        return it;
    });
    return {
        sp, row,
        i: (m = 1, x) => [0, 'minTriad', 'harmonicMinor', 'tonic', m, x],
        iv: (m = 1, x) => [5, 'minTriad', 'dorian', 'predominant', m, x],
        V: (m = 1, x) => [7, '7b9', 'phrygianDominant', 'dominant', m, x],
        bII: (m = 1, x) => [1, 'majTriad', 'lydian', 'color', m, x],
        bVII: (m = 1, x) => [10, 'majTriad', 'mixolydian', 'predominant', m, x],
        bVI: (m = 1, x) => [8, 'majTriad', 'lydian', 'predominant', m, x],
        III: (m = 1, x) => [3, 'majTriad', 'ionian', 'color', m, x],
        iio: (m = 1, x) => [2, 'm7b5', 'locrianSharp2', 'predominant', m, x],
        V7III: (m = 1, x) => [10, '7', 'mixolydian', 'secondaryDominant', m, x],
        HJ: (m = 1, x) => [0, 'majTriad', 'phrygianDominant', 'color', m, x]   // tonique majeure « hijaz »
    };
}

// ============ Musique classique : époques (Renaissance → minimalisme) ============
// Huit styles joués par l'orchestre Classique (piano), chacun avec son écriture (rythmes imposés c-renaissance, c-chaconne,
// c-nocturne, c-romantic, c-impression, c-satie, c-neoclassic, c-minimal : voir band/classic-eras-plan.js). Écrits en absolu
// depuis la tonique, en majeur ou en mineur selon la qualité choisie (modes à tierce mineure → version mineure).
// Vocabulaire : dictionnaire nom → [décalage, accord, gamme, fonction, basse (décalage, facultatif)] ;
// une cellule est une liste de jetons « nom », « nom*2 » (deux mesures) ou « nom|nom2 » (mesure à deux accords).
function eraKit(t) {
    const { keyRoot, abs, R, pick } = t;
    const seq = (D, toks, sec, phr) => toks.map(tok => {
        const [body, mm] = tok.split('*');
        const [a, b] = body.split('|');
        const A = D[a];
        const it = abs(A[0], A[1], mm ? Number(mm) : 1, A[2], sec, phr, A[3]);
        if (Number.isInteger(A[4])) it.bassRootIndex = (keyRoot + A[4] + 12) % 12;
        if (b) { const B = D[b]; it.split = { r: (keyRoot + B[0] + 12) % 12, c: B[1], s: B[2] }; }
        return it;
    });
    // Une autre option que `prev` quand c'est possible (deux phrases voisines ne se répètent pas)
    const pickOther = (opts, prev) => { const o = opts.filter(x => x !== prev); return pick(o.length ? o : opts); };
    // Après une cellule qui finit sur une dominante, la suivante part de la tonique (ou du VI / vi : cadence rompue)
    const after = (prev, opts, D) => {
        const last = prev[prev.length - 1].split('|').pop().split('*')[0];
        if (!D[last] || D[last][3] !== 'dominant') return opts;
        const ok = opts.filter(o => { const f = D[o[0].split('|')[0].split('*')[0]]; return f && (f[0] === 0 || f[0] === 8 || f[0] === 9); });
        return ok.length ? ok : opts;
    };
    return { minor: !!t.minorQuality, seq, pickOther, after, R: (R && t.libOK) ? R : null };
}

// Renaissance : danses sur basses obligées (passamezzo antico / moderno, bergamasca, romanesca), triades seules, cadences
// sur la dominante en triade (musica ficta : sensible haussée), tierce picarde à la fin d'une pièce en mineur.
function renaissanceForm(t) {
    const { minor, seq, pickOther, R } = eraKit(t);
    const D = minor ? {
        i: [0, 'minTriad', 'aeolian', 'tonic'], id: [0, 'minTriad', 'dorian', 'tonic'], I: [0, 'majTriad', 'ionian', 'tonic'],
        VII: [10, 'majTriad', 'mixolydian', 'predominant'], III: [3, 'majTriad', 'ionian', 'predominant'],
        VI: [8, 'majTriad', 'lydian', 'predominant'], iv: [5, 'minTriad', 'dorian', 'predominant'],
        IV: [5, 'majTriad', 'mixolydian', 'predominant'], V: [7, 'majTriad', 'phrygianDominant', 'dominant']
    } : {
        I: [0, 'majTriad', 'ionian', 'tonic'], IV: [5, 'majTriad', 'lydian', 'predominant'], V: [7, 'majTriad', 'mixolydian', 'dominant'],
        vi: [9, 'minTriad', 'aeolian', 'predominant'], ii: [2, 'minTriad', 'dorian', 'predominant'], iii: [4, 'minTriad', 'phrygian', 'predominant'],
        bVII: [10, 'majTriad', 'lydian', 'predominant']
    };
    const A = minor ? [
        ['i', 'VII', 'i', 'V', 'III', 'VII', 'i|V', 'i'],      // passamezzo antico
        ['i', 'VII', 'VI', 'V', 'i', 'VII', 'VI|V', 'i'],       // descente vers la dominante
        ['id', 'IV', 'id', 'V', 'id', 'IV', 'VII|V', 'id']      // pavane en dorien (IV majeur)
    ] : [
        ['I', 'IV', 'I', 'V', 'I', 'IV', 'I|V', 'I'],           // passamezzo moderno
        ['I', 'IV', 'V', 'I', 'vi', 'IV', 'V', 'I'],            // bergamasca
        ['I', 'bVII', 'I', 'V', 'I', 'bVII', 'IV|V', 'I'],      // couleur mixolydienne
        ['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV|V', 'I']         // descente par quintes
    ];
    const B = minor ? [
        ['III', 'VII', 'i', 'V', 'III', 'VII', 'i|V', 'i'],     // romanesca
        ['i', 'iv', 'i', 'V', 'III', 'VI', 'iv|V', 'i'],
        ['VI', 'VII', 'III', 'V', 'i', 'iv', 'VII|V', 'i']
    ] : [
        ['vi', 'IV', 'I', 'V', 'vi', 'ii', 'IV|V', 'I'],
        ['IV', 'I', 'ii', 'V', 'I', 'IV', 'I|V', 'I'],
        ['I', 'IV', 'I', 'V', 'I', 'IV', 'I|V', 'I']
    ];
    const a = t.pick(A);
    const b = pickOther(B, a).slice();
    if (minor && (!R || R() < 0.65)) b[b.length - 1] = 'I';   // tierce picarde
    return [].concat(seq(D, a, 'A', 'A1'), seq(D, b, 'B', 'B1'));
}

// Basse obstinée (chaconne, passacaille, folia), 3/4 : un ground de 8 mesures (16 pour la folia) énoncé quatre fois (deux pour
// la folia), dont la réalisation varie à chaque énoncé dans l'orchestre ; aux énoncés du milieu, un accord peut être
// réharmonisé sur la même basse. Le dernier énoncé conclut sur la tonique (cadence V - I).
function chaconneForm(t) {
    const { minor, seq, R } = eraKit(t);
    const D = minor ? {
        i: [0, 'minTriad', 'aeolian', 'tonic'], I: [0, 'majTriad', 'ionian', 'tonic'], V: [7, 'majTriad', 'phrygianDominant', 'dominant'],
        V7: [7, '7', 'phrygianDominant', 'dominant'], V6: [7, 'majTriad', 'phrygianDominant', 'dominant', 11],
        v6: [7, 'minTriad', 'phrygian', 'predominant', 10], iv6: [5, 'minTriad', 'dorian', 'predominant', 8],
        i42: [0, 'm7', 'aeolian', 'tonic', 10], IV6: [5, 'majTriad', 'mixolydian', 'predominant', 9],
        VII: [10, 'majTriad', 'mixolydian', 'predominant'], VI: [8, 'majTriad', 'lydian', 'predominant'],
        III: [3, 'majTriad', 'ionian', 'predominant'], iv: [5, 'minTriad', 'dorian', 'predominant']
    } : {
        I: [0, 'majTriad', 'ionian', 'tonic'], V: [7, 'majTriad', 'mixolydian', 'dominant'], V7: [7, '7', 'mixolydian', 'dominant'],
        vi: [9, 'minTriad', 'aeolian', 'predominant'], iii: [4, 'minTriad', 'phrygian', 'predominant'], IV: [5, 'majTriad', 'lydian', 'predominant'],
        I7: [0, 'maj7', 'ionian', 'tonic', 11], vi7: [9, 'm7', 'aeolian', 'predominant', 7], I6: [0, 'majTriad', 'ionian', 'tonic', 4],
        ii: [2, 'minTriad', 'dorian', 'predominant']
    };
    // [ground, réharmonisations possibles (rang, jeton : même note de basse ou variante chromatique)]
    const G = minor ? [
        [['i', 'v6', 'iv6', 'V', 'i', 'VII', 'VI', 'V'], [[1, 'V6'], [5, 'III']]],                       // lamento (basse 1-♭7-♭6-5)
        [['i', 'V6', 'i42', 'IV6', 'iv6', 'V', 'V7', 'i'], [[2, 'VII'], [5, 'V7']]],                   // lamento chromatique
        [['i', 'V', 'i', 'VII', 'III', 'VII', 'i', 'V', 'i', 'V', 'i', 'VII', 'III', 'VII', 'i|V', 'i'], [[6, 'iv'], [14, 'iv|V']]]   // folia
    ] : [
        [['I', 'V', 'vi', 'iii', 'IV', 'I', 'IV', 'V'], [[3, 'I6'], [7, 'V7']]],                        // ground de Pachelbel
        [['I', 'I7', 'vi', 'vi7', 'IV', 'I6', 'ii', 'V7'], [[5, 'iii'], [7, 'V']]],                     // basse descendante (air)
        [['I', 'V', 'vi', 'V', 'I', 'V', 'IV', 'V'], [[3, 'V7'], [6, 'ii']]]                           // ciaccona (basse 1-5-6-5)
    ];
    const [ground, alts] = t.pick(G);
    const n = ground.length === 16 ? 2 : 4;
    const tonic = minor ? 'i' : 'I';
    const out = [];
    for (let k = 0; k < n; k++) {
        const g = ground.slice();
        if (R && k > 0 && k < n - 1) alts.forEach(([ix, tok]) => { if (R() < 0.5) g[ix] = tok; });
        if (k === n - 1) {
            const L = g.length;
            if (g[L - 1] !== tonic) {
                g[L - 1] = (minor && R && R() < 0.4) ? 'I' : tonic;            // tierce picarde (parfois)
                const p = g[L - 2].split('|')[0];
                if (p !== 'V' && p !== 'V7') g[L - 2] = p + '|V7';
            }
        }
        const sec = k === 0 ? 'A' : 'A' + (k + 1);
        out.push(...seq(D, g, sec, sec + '1'));
    }
    return out;
}

// Nocturne romantique (Chopin, Field) : phrase antécédent - conséquent, contraste (relatif, dominantes secondaires, sixte
// napolitaine, sixte augmentée, septième diminuée), retour avec cadence I6/4 - V7 - I ou plagale mineure (iv - I).
function nocturneForm(t) {
    const { minor, seq, after } = eraKit(t);
    const D = minor ? {
        i: [0, 'minTriad', 'aeolian', 'tonic'], i64: [0, 'minTriad', 'aeolian', 'dominant', 7], iv: [5, 'minTriad', 'dorian', 'predominant'],
        iio: [2, 'm7b5', 'locrianSharp2', 'predominant'], V7: [7, '7', 'phrygianDominant', 'dominant'], VI: [8, 'majTriad', 'lydian', 'predominant'],
        III: [3, 'majTriad', 'ionian', 'predominant'], VII7: [10, '7', 'mixolydian', 'secondaryDominant'], N6: [1, 'majTriad', 'lydian', 'predominant', 5],
        vii7: [11, 'dim7', 'wholeHalfDim', 'dominant'], Ger6: [8, '7', 'lydianDominant', 'predominant'], dimIV: [6, 'dim7', 'wholeHalfDim', 'color'],
        V7iv: [0, '7', 'phrygianDominant', 'secondaryDominant']
    } : {
        I: [0, 'majTriad', 'ionian', 'tonic'], Imaj7: [0, 'maj7', 'ionian', 'tonic'], I64: [0, 'majTriad', 'ionian', 'dominant', 7],
        ii: [2, 'm7', 'dorian', 'predominant'], iio: [2, 'm7b5', 'locrianSharp2', 'predominant'], iii: [4, 'minTriad', 'phrygian', 'predominant'],
        IV: [5, 'majTriad', 'lydian', 'predominant'], iv: [5, 'minTriad', 'dorian', 'predominant'], V7: [7, '7', 'mixolydian', 'dominant'],
        vi: [9, 'minTriad', 'aeolian', 'predominant'], V7ii: [9, '7', 'mixolydianFlat13', 'secondaryDominant'], V7V: [2, '7', 'mixolydian', 'secondaryDominant'],
        V7IV: [0, '7', 'mixolydian', 'secondaryDominant'], V7vi: [4, '7', 'mixolydianFlat13', 'secondaryDominant'], dimI: [1, 'dim7', 'wholeHalfDim', 'color'],
        dimIV: [6, 'dim7', 'wholeHalfDim', 'color'], N6: [1, 'majTriad', 'lydian', 'predominant', 5], bVI: [8, 'majTriad', 'lydian', 'predominant']
    };
    const L = minor ? {
        a1: [['i', 'iv', 'iio', 'V7'], ['i', 'VI', 'iv', 'V7'], ['i', 'VII7', 'III', 'V7'], ['i', 'V7iv', 'iv', 'V7']],
        a2: [['i', 'iv', 'iio|V7', 'i'], ['i', 'VI', 'N6|V7', 'i'], ['i', 'III', 'iv|V7', 'i'], ['i', 'vii7', 'i64|V7', 'i']],
        b: [['III', 'VII7', 'III', 'V7'], ['VI', 'Ger6', 'i64', 'V7'], ['iv', 'dimIV', 'i64', 'V7'], ['VI', 'N6', 'vii7', 'V7']],
        a3: [['i', 'iv', 'N6|V7', 'i'], ['i', 'VI', 'iio|V7', 'i'], ['i', 'vii7', 'i64|V7', 'i']]
    } : {
        a1: [['I', 'vi', 'ii', 'V7'], ['I', 'iii', 'IV', 'V7'], ['I', 'V7ii', 'ii', 'V7'], ['Imaj7', 'IV', 'iio', 'V7']],
        a2: [['I', 'vi', 'ii|V7', 'I'], ['I', 'V7IV', 'IV|iv', 'I'], ['vi', 'ii', 'I64|V7', 'I'], ['I', 'dimI|ii', 'I64|V7', 'I']],
        b: [['vi', 'V7vi', 'vi', 'ii|V7'], ['bVI', 'N6', 'I64', 'V7'], ['IV', 'dimIV', 'I64', 'V7'], ['ii', 'V7V', 'I64', 'V7']],
        a3: [['I', 'vi', 'ii|V7', 'I'], ['I', 'V7IV', 'iv|V7', 'I'], ['I', 'IV', 'I64|V7', 'I']]
    };
    const a1 = t.pick(L.a1), a2 = t.pick(after(a1, L.a2, D)), b = t.pick(L.b), a3 = [...a1.slice(0, 2), ...t.pick(L.a3).slice(2)]; // retour : le début de A, puis une cadence
    return [].concat(seq(D, a1, 'A', 'A1'), seq(D, a2, 'A', 'A2'), seq(D, b, 'B', 'B1'), seq(D, a3, 'A2', 'A3'));
}

// Romantisme tardif (Wagner, Franck, Liszt) : médiantes chromatiques (♭VI, III, ♭III), cadences rompues vers ♭VI, accords
// « de Tristan » (demi-diminué résolu sur une septième de dominante, en marche par tierces mineures), septièmes diminuées
// en montée chromatique, sixte allemande ; fin plagale mineure ou V7 - I.
function romanticForm(t) {
    const { minor, seq, pick, after } = { ...eraKit(t), pick: t.pick };
    const D = minor ? {
        i: [0, 'minTriad', 'aeolian', 'tonic'], i64: [0, 'minTriad', 'aeolian', 'dominant', 7], iv: [5, 'minTriad', 'dorian', 'predominant'],
        iio: [2, 'm7b5', 'locrianSharp2', 'predominant'], V7: [7, '7', 'phrygianDominant', 'dominant'], VI: [8, 'majTriad', 'lydian', 'predominant'],
        III: [3, 'majTriad', 'ionian', 'predominant'], N6: [1, 'majTriad', 'lydian', 'predominant', 5], Ger6: [8, '7', 'lydianDominant', 'predominant'],
        tr8: [8, 'm7b5', 'locrianSharp2', 'predominant'], tr11: [11, 'm7b5', 'locrianSharp2', 'predominant'], tr2: [2, 'm7b5', 'locrianSharp2', 'predominant'],
        D10: [10, '7', 'mixolydian', 'secondaryDominant'], D1: [1, '7', 'lydianDominant', 'dominant']
    } : {
        I: [0, 'majTriad', 'ionian', 'tonic'], I64: [0, 'majTriad', 'ionian', 'dominant', 7], ii: [2, 'm7', 'dorian', 'predominant'],
        iii: [4, 'minTriad', 'phrygian', 'predominant'], IV: [5, 'majTriad', 'lydian', 'predominant'], iv: [5, 'minTriad', 'dorian', 'predominant'],
        V7: [7, '7', 'mixolydian', 'dominant'], vi: [9, 'minTriad', 'aeolian', 'predominant'], bVI: [8, 'majTriad', 'lydian', 'color'],
        bIII: [3, 'majTriad', 'lydian', 'color'], III: [4, 'majTriad', 'ionian', 'color'], bII: [1, 'majTriad', 'lydian', 'predominant'],
        dimI: [1, 'dim7', 'wholeHalfDim', 'color'], dimII: [3, 'dim7', 'wholeHalfDim', 'color'], dimIV: [6, 'dim7', 'wholeHalfDim', 'color'],
        tr8: [8, 'm7b5', 'locrianSharp2', 'predominant'], tr11: [11, 'm7b5', 'locrianSharp2', 'predominant'], tr2: [2, 'm7b5', 'locrianSharp2', 'predominant'],
        D10: [10, '7', 'mixolydian', 'secondaryDominant'], D1: [1, '7', 'lydianDominant', 'dominant']
    };
    const tristan = ['tr8|V7', 'tr11|D10', 'tr2|D1', (minor ? 'i64' : 'I64') + '|V7'];
    const L = minor ? {
        p1: [['i', 'VI', 'iv', 'V7'], ['i', 'III', 'N6', 'V7'], ['i', 'iv', 'VI', 'V7']],
        p2: [['i', 'iv', 'V7', 'VI'], ['VI', 'N6', 'V7', 'VI'], ['i', 'iio', 'V7', 'VI']],
        p3: [tristan, ['III', 'VI', 'N6', 'V7'], ['iv', 'iio', 'Ger6', 'V7']],
        p4: [['i', 'iv', 'i64|V7', 'i'], ['i', 'Ger6', 'V7', 'i'], ['i', 'VI', 'N6|V7', 'i']]
    } : {
        p1: [['I', 'bVI', 'IV|iv', 'V7'], ['I', 'III', 'vi', 'V7'], ['I', 'bIII', 'bVI', 'V7'], ['I', 'dimI', 'ii', 'V7']],
        p2: [['I', 'ii', 'V7', 'bVI'], ['IV', 'dimIV', 'V7', 'vi'], ['vi', 'iv', 'V7', 'bVI']],
        p3: [tristan, ['dimI', 'ii', 'dimII', 'iii'], ['iii', 'bVI', 'bII', 'V7']],
        p4: [['I', 'bVI', 'V7', 'I'], ['IV', 'iv', 'I64|V7', 'I'], ['IV', 'dimIV', 'I64|V7', 'I']]
    };
    const p1 = pick(L.p1), p2 = pick(after(p1, L.p2, D)), p3 = pick(L.p3);
    // après une dominante, le retour part de la tonique ; après un accord de repos (iii), il peut partir de IV
    const p4 = pick(after(p3, L.p4, D));
    return [].concat(seq(D, p1, 'A', 'A1'), seq(D, p2, 'A', 'A2'), seq(D, p3, 'B', 'B1'), seq(D, p4, 'B', 'B2'));
}

// Impressionnisme (Debussy, Ravel) : accords enrichis (neuvièmes, onzièmes, quarte augmentée, add9, mineur 6), II majeur
// sur pédale de tonique (couleur lydienne), oscillations I - IV, glissements parallèles, gamme par tons (7♯5), emprunts
// modaux (♭VII, ♭VI, ♭III, ♭II), fin sans dominante (plagale, ♭II - I, suspension).
function impressionForm(t) {
    const { minor, seq, pickOther } = eraKit(t);
    const D = minor ? {
        i9: [0, 'm9', 'dorian', 'tonic'], IV9: [5, '9', 'mixolydian', 'predominant'], bVII: [10, 'x:M:P:-:9', 'mixolydian', 'predominant'],
        bVI7: [8, 'maj7', 'lydian', 'color'], bIII7: [3, 'maj7', 'ionian', 'color'], bII7: [1, 'maj7sharp11', 'lydian', 'color'],
        v7: [7, 'm7', 'phrygian', 'dominant'], iv9: [5, 'm9', 'dorian', 'predominant'],
        wt0: [0, '7sharp5', 'wholeTone', 'color'], wt10: [10, '7sharp5', 'wholeTone', 'color'], wt8: [8, '7sharp5', 'wholeTone', 'color']
    } : {
        I9: [0, 'maj9', 'ionian', 'tonic'], I7L: [0, 'maj7sharp11', 'lydian', 'tonic'], Iadd: [0, 'x:M:P:-:9', 'ionian', 'tonic'],
        IIp: [2, 'majTriad', 'lydian', 'color', 0], IV7: [5, 'maj7', 'lydian', 'predominant'], IV9: [5, 'maj9', 'lydian', 'predominant'],
        iii7: [4, 'm7', 'phrygian', 'predominant'], ii9: [2, 'm9', 'dorian', 'predominant'], vi9: [9, 'm9', 'aeolian', 'predominant'],
        V9s: [7, 'x:sus4:P:b7:9', 'mixolydian', 'dominant'], bVII9: [10, '9', 'mixolydian', 'color'], bVI7: [8, 'maj7', 'lydian', 'color'],
        bIII7: [3, 'maj7', 'lydian', 'color'], bII7: [1, 'maj7', 'lydian', 'color'], iv6: [5, 'x:m:P:6:-', 'dorian', 'predominant'],
        wt0: [0, '7sharp5', 'wholeTone', 'color'], wt10: [10, '7sharp5', 'wholeTone', 'color'], wt8: [8, '7sharp5', 'wholeTone', 'color']
    };
    const L = minor ? {
        p1: [['i9', 'IV9', 'i9', 'IV9'], ['i9', 'bVII', 'i9', 'bVI7'], ['i9', 'v7', 'bVI7', 'bVII']],
        p2: [['bVI7', 'bVII', 'i9', 'v7'], ['bIII7', 'IV9', 'bVII', 'i9'], ['wt0', 'wt10', 'wt8', 'v7']],
        p3: [['bIII7', 'bVI7', 'bII7', 'i9'], ['iv9', 'bVII', 'bIII7', 'bVI7'], ['bVI7', 'v7', 'iv9', 'bVII']],
        p4: [['iv9', 'bVII', 'bII7', 'i9'], ['bVI7', 'bVII', 'i9*2'], ['iv9', 'v7', 'bVI7|bVII', 'i9']]
    } : {
        p1: [['I9', 'IIp', 'I9', 'IIp'], ['Iadd', 'IV7', 'Iadd', 'IV7'], ['I9', 'iii7', 'IV9', 'iii7']],
        p2: [['bVII9', 'IV9', 'bVII9', 'I9'], ['V9s', 'IV7', 'iii7', 'ii9'], ['wt0', 'wt10', 'wt8', 'V9s']],
        p3: [['vi9', 'IV7', 'vi9', 'bVI7'], ['bIII7', 'bVI7', 'bII7', 'I9'], ['ii9', 'bVII9', 'vi9', 'V9s']],
        p4: [['IV9', 'iv6', 'bII7', 'I9'], ['vi9', 'IV9', 'V9s', 'I7L'], ['ii9', 'bVII9', 'IV9|iv6', 'Iadd']]
    };
    const p1 = t.pick(L.p1), p2 = t.pick(L.p2), p3 = pickOther(L.p3, null), p4 = t.pick(L.p4);
    return [].concat(seq(D, p1, 'A', 'A1'), seq(D, p2, 'A', 'A2'), seq(D, p3, 'B', 'B1'), seq(D, p4, 'B', 'B2'));
}

// Satie, gymnopédie (3/4) : balancement de deux septièmes majeures, mineurs septièmes modaux (v mineur, sans sensible),
// aucune cadence de dominante ; la fin se pose par mouvement conjoint ou plagal.
function gymnopedieForm(t) {
    const { minor, seq, pickOther } = eraKit(t);
    const D = minor ? {
        i7: [0, 'm7', 'dorian', 'tonic'], iv7: [5, 'm7', 'dorian', 'predominant'], VI7: [8, 'maj7', 'lydian', 'predominant'],
        III7: [3, 'maj7', 'ionian', 'predominant'], v7: [7, 'm7', 'phrygian', 'color'], VII: [10, '6', 'mixolydian', 'predominant']
    } : {
        I7: [0, 'maj7', 'ionian', 'tonic'], IV7: [5, 'maj7', 'lydian', 'predominant'], ii7: [2, 'm7', 'dorian', 'predominant'],
        iii7: [4, 'm7', 'phrygian', 'predominant'], vi7: [9, 'm7', 'aeolian', 'predominant'], v7: [7, 'm7', 'dorian', 'color']
    };
    const L = minor ? {
        p1: [['i7', 'iv7', 'i7', 'iv7'], ['i7', 'VI7', 'i7', 'VI7']],
        p2: [['VI7', 'III7', 'VII', 'v7'], ['iv7', 'v7', 'VI7', 'III7'], ['VI7', 'iv7', 'III7', 'VII']],
        p4: [['iv7', 'v7', 'VI7', 'i7'], ['VI7', 'iv7', 'v7', 'i7'], ['III7', 'VI7', 'iv7', 'i7']]
    } : {
        p1: [['I7', 'IV7', 'I7', 'IV7'], ['I7', 'IV7', 'I7', 'iii7']],
        p2: [['vi7', 'iii7', 'IV7', 'iii7'], ['ii7', 'v7', 'I7', 'IV7'], ['vi7', 'ii7', 'iii7', 'IV7']],
        p4: [['ii7', 'iii7', 'IV7', 'I7'], ['vi7', 'ii7', 'IV7', 'I7'], ['IV7', 'iii7', 'ii7', 'I7']]
    };
    const p1 = t.pick(L.p1), p2 = t.pick(L.p2), p3 = pickOther(L.p1, null), p4 = t.pick(L.p4);
    return [].concat(seq(D, p1, 'A', 'A1'), seq(D, p2, 'A', 'A2'), seq(D, p3, 'B', 'B1'), seq(D, p4, 'B', 'B2'));
}

// Néoclassicisme (Stravinsky, Prokofiev, Poulenc) : cadres tonals clairs (V7 - I) traversés de « fausses notes » harmoniques :
// glissements d'un demi-ton (♭II), médiantes chromatiques (♭VI, ♭III, III), chaînes de triades majeures étrangères au ton.
function neoclassicForm(t) {
    const { minor, seq, pick, after } = { ...eraKit(t), pick: t.pick };
    const D = minor ? {
        i: [0, 'minTriad', 'aeolian', 'tonic'], iv: [5, 'minTriad', 'dorian', 'predominant'], V7: [7, '7', 'phrygianDominant', 'dominant'],
        bII: [1, 'majTriad', 'lydian', 'color'], VI: [8, 'majTriad', 'lydian', 'predominant'], III: [3, 'majTriad', 'ionian', 'predominant'],
        VII: [10, 'majTriad', 'mixolydian', 'predominant'], II: [2, 'majTriad', 'mixolydian', 'color']
    } : {
        I: [0, 'majTriad', 'ionian', 'tonic'], IV: [5, 'majTriad', 'lydian', 'predominant'], V7: [7, '7', 'mixolydian', 'dominant'],
        vi: [9, 'minTriad', 'aeolian', 'predominant'], ii: [2, 'minTriad', 'dorian', 'predominant'], bII: [1, 'majTriad', 'lydian', 'color'],
        bVI: [8, 'majTriad', 'lydian', 'color'], bIII: [3, 'majTriad', 'lydian', 'color'], bVII: [10, 'majTriad', 'mixolydian', 'color'],
        III: [4, 'majTriad', 'ionian', 'color'], VI: [9, 'majTriad', 'ionian', 'color'], II: [2, 'majTriad', 'mixolydian', 'color']
    };
    const L = minor ? {
        p1: [['i', 'bII', 'i', 'V7'], ['i', 'iv', 'VI', 'V7'], ['i', 'III', 'bII', 'V7']],
        p2: [['i', 'VII', 'iv', 'i'], ['VI', 'bII', 'V7', 'i'], ['i', 'II', 'iv', 'i']],
        p3: [['III', 'VI', 'II', 'V7'], ['VII', 'III', 'bII', 'V7'], ['iv', 'VII', 'III', 'V7']],
        p4: [['i', 'VI', 'V7', 'i'], ['iv', 'bII', 'V7', 'i'], ['i', 'iv', 'bII|V7', 'i']]
    } : {
        p1: [['I', 'bII', 'I', 'V7'], ['I', 'IV', 'bVI', 'V7'], ['I', 'bIII', 'IV', 'V7'], ['I', 'vi', 'bVII', 'V7']],
        p2: [['I', 'bVII', 'IV', 'I'], ['vi', 'bVI', 'V7', 'I'], ['I', 'III', 'IV', 'I'], ['I', 'IV', 'V7', 'I']],
        p3: [['III', 'VI', 'II', 'V7'], ['bIII', 'bVI', 'bII', 'V7'], ['bVI', 'bVII', 'I', 'V7']],
        p4: [['I', 'bVI', 'V7', 'I'], ['IV', 'bII', 'V7', 'I'], ['I', 'vi', 'ii|V7', 'I']]
    };
    const p1 = pick(L.p1), p2 = pick(after(p1, L.p2, D)), p3 = pick(L.p3), p4 = pick(after(p3, L.p4, D));
    return [].concat(seq(D, p1, 'A', 'A1'), seq(D, p2, 'A', 'A2'), seq(D, p3, 'B', 'B1'), seq(D, p4, 'B', 'B2'));
}

// Minimalisme (Glass, Reich) : boucles de quatre accords tenus deux mesures chacun, sans cadence ; la seconde moitié
// reprend la boucle (souvent à l'identique) ou passe à une boucle voisine. Pédales de tonique, accords colorés à la Reich.
function minimalForm(t) {
    const { minor, seq, pickOther, R } = eraKit(t);
    const D = minor ? {
        i: [0, 'minTriad', 'aeolian', 'tonic'], VI: [8, 'majTriad', 'lydian', 'predominant'], III: [3, 'majTriad', 'ionian', 'predominant'],
        VII: [10, 'majTriad', 'mixolydian', 'predominant'], iv: [5, 'minTriad', 'dorian', 'predominant'], V: [7, 'majTriad', 'phrygianDominant', 'dominant'],
        i42: [0, 'minTriad', 'aeolian', 'tonic', 10], i9: [0, 'm9', 'dorian', 'tonic'], VI7: [8, 'maj7', 'lydian', 'predominant'],
        iv9: [5, 'm9', 'dorian', 'predominant'], VIIadd: [10, 'x:M:P:-:9', 'mixolydian', 'predominant']
    } : {
        I: [0, 'majTriad', 'ionian', 'tonic'], vi: [9, 'minTriad', 'aeolian', 'predominant'], IV: [5, 'majTriad', 'lydian', 'predominant'],
        V: [7, 'majTriad', 'mixolydian', 'dominant'], iii: [4, 'minTriad', 'phrygian', 'predominant'], Iadd: [0, 'x:M:P:-:9', 'ionian', 'tonic'],
        IV7: [5, 'maj7', 'lydian', 'predominant'], vi7: [9, 'm7', 'aeolian', 'predominant'], V11: [7, '7sus4', 'mixolydian', 'dominant'],
        IVp: [5, 'majTriad', 'lydian', 'predominant', 0], Vp: [7, 'majTriad', 'mixolydian', 'dominant', 0]
    };
    const LOOPS = minor ? [
        ['i*2', 'VI*2', 'III*2', 'VII*2'], ['i*2', 'VI*2', 'iv*2', 'V*2'], ['i*2', 'i42*2', 'VI*2', 'V*2'], ['i9*2', 'VI7*2', 'iv9*2', 'VIIadd*2']
    ] : [
        ['I*2', 'vi*2', 'IV*2', 'V*2'], ['I*2', 'IVp*2', 'I*2', 'Vp*2'], ['I*2', 'iii*2', 'vi*2', 'IV*2'], ['Iadd*2', 'IV7*2', 'vi7*2', 'V11*2']
    ];
    const a = t.pick(LOOPS);
    const same = !R || R() < 0.5;
    const b = same ? a : pickOther(LOOPS, a);
    return [].concat(seq(D, a, 'A', 'A1'), seq(D, b, same ? 'A2' : 'B', same ? 'A21' : 'B1'));
}

const STYLE_BUILDERS = {
    // ============ 3/4 ============
    valsejazz: (t) => {
        const { libOK, R, pick, join, cells, absCell, JBR, jbr } = t;
        let template = [];
        // Valse jazz : AABA de 32 mesures en 3/4, ii-V-I majeurs ou mineurs (le mineur n'apparaît qu'en renouvellement)
        const minor = !!(R && libOK && R() < 0.35);
        const NA = [[['m7',0,2],['hd',2,1],['alt',7,1]], [['m7',0,1],['m7',5,1],['hd',2,1],['alt',7,1]], [['m7',0,1],['maj7',8,1],['hd',2,1],['alt',7,1]], [['m7',0,1],['D',10,1],['maj7',3,1],['alt',7,1]]];
        const makeA = (sec) => minor
            ? join(cells(pick(NA), sec, 'A1'), cells(pick(NA.slice(1)), sec, 'A2'))
            : join(absCell(pick(['T0','T1','T3','T4','T5']), sec, 'A1'), absCell(pick(['T1','T0','T3']), sec, 'A2'));
        const A1 = makeA('A');
        const A2 = A1.map(x => ({...x, section:'A2', phrase:x.phrase.replace('A','A2')}));
        // Pont : en mineur, soit une marche diatonique, soit une modulation au relatif majeur (bIII) ; en majeur, rhythm changes ou pont modulant
        const MB = [[['maj7',8,2],['D',10,2],['maj7',3,2],['hd',2,1],['alt',7,1]], [['maj7',8,2],['m7',5,2],['hd',2,2],['alt',7,2]]];
        const B = minor
            ? (() => { const spec = pick(MB); const it = cells(spec, 'B', 'B1'); if (spec === MB[0]) [3,3,3,0,0].forEach((k, ix) => { it[ix].kc = k; }); return it; })()
            : jbr(pick(JBR), 'B');
        // Le dernier A revient ; parfois sa seconde moitié change (le début reste le même)
        const A3src = (R && libOK && R() >= 0.7) ? join(A1.filter(x => x.phrase === 'A1'), makeA('A').filter(x => x.phrase === 'A2')) : A1;
        const A3 = A3src.map(x => ({...x, section:'A3', phrase:x.phrase.replace(/^A[12]?/,'A3')}));
        template = join(A1, A2, B, A3);
        return template;
    },
    valsemusette: (t) => {
        const { pick, join, cells, okAfter, twinOf } = t;
        let template = [];
        // Valse musette : A en mineur (16 mesures : 8 + sa reprise), B en relatif majeur puis retour au mineur
        const MA = { a:[['m',0],['md',5],['Dm',7],['m',0]], b:[['m',0],['Dm',7],['m',0],['Dm',7]], c:[['m',0],['L',8],['hd',2],['Dm',7]], d:[['m',0],['md',5],['hd',2],['Dm',7]], e:[['md',5],['Dm',7],['m',0],['m',0]] };
        const RB = { a:[['M',3],['D',10],['M',3],['M',3]], b:[['M',3],['L',8],['D',10],['M',3]], c:[['M',3],['L',8],['M',3],['D',10]] };
        const fc = pick([MA.c, MA.d, MA.b, MA.a]);
        const A = join(cells(fc,'A','A1'), cells(pick(okAfter(fc, [MA.a, MA.e])),'A','A2'));
        const A2 = twinOf(A, 'A2');
        const rbc = pick([RB.b, RB.a, RB.c]);
        const B1 = join(cells(rbc,'B','B1'), cells(pick(okAfter(rbc, [RB.a, RB.b])),'B','B2'));
        const B2 = join(cells(MA.a,'B2','B21'), cells(pick([[['md',5],['Dm',7],['m',0],['m',0]], [['hd',2],['Dm',7],['m',0],['m',0]]]),'B2','B22'));
        template = join(A, A2, B1, B2);
        return template;
    },
    valseviennoise: (t) => {
        const { pick, join, cells, withTwin } = t;
        let template = [];
        // Valse viennoise : A (8, reprise) sur tonique / dominante, trio (8, reprise) dans la tonalité de la dominante
        const W = { a:[['M',0],['M',0],['D',7],['M',0]], b:[['M',0],['D',7],['D',7],['M',0]], c:[['M',0],['L',5],['D',7],['M',0]], d:[['M',0],['m',9],['L',5],['D',7]] };
        const DB = { a:[['M',7],['M',7],['D',2],['M',7]], b:[['M',7],['L',0],['D',2],['M',7]], c:[['M',7],['D',2],['M',7],['D',2]] };
        const A = join(cells(pick([W.a, W.c, W.b, W.d]),'A','A1'), cells(pick([W.a, W.c]),'A','A2'));
        const B = join(cells(pick([DB.a, DB.b, DB.c]),'B','B1'), cells(pick([DB.a, DB.b]),'B','B2'));
        template = withTwin(A, 'A2', B, 'B2');
        return template;
    },
    menuet: (t) => {
        const { pick, join, cadence, cells, okAfter, withTwin } = t;
        let template = [];
        // Menuet : forme binaire 8 + 8 avec reprises ; demi-cadence au milieu de chaque partie, cadence parfaite à la fin
        const ANT = [[['M',0],['L',5],['M',0],['D',7]], [['M',0],['M',0],['m',9],['D',7]], [['M',0],['md',2],['M',0],['D',7]]];
        const CON = [[['M',0],['L',5],['D',7],['M',0]], [['M',0],['md',2],['D',7],['M',0]], [['m',9],['md',2],['D',7],['M',0]]];
        const A = join(cells(pick(ANT),'A','A1'), cells(pick(CON),'A','A2'));
        const BA = [[['M',7],['M',0],['L',5],['D',7]], [['m',9],['md',2],['D',7],['D',7]], [['M',7],['M',7],['M',0],['D',7]]];
        const BB = [[['M',0],['L',5],['D',7],['M',0]], [['M',0],['md',2],['D',7],['M',0]], [['m',9],['md',2],['D',7],['M',0]]];
        const ba = pick(BA);
        const B = join(cells(ba,'B','B1'), cells(pick(okAfter(ba, BB)),'B','B2'));
        template = withTwin(A, 'A2', B, 'B2');
        return template;
    },
    valsecountry: (t) => {
        const { pick, join, cells } = t;
        let template = [];
        // Valse country : couplet (8) puis refrain (8), I-IV-V, fin sur la tonique
        const V1 = [[['M',0],['M',0],['L',5],['L',5]], [['M',0],['L',5],['M',0],['L',5]], [['M',0],['M',0],['M',0],['D',7]]];
        const V2 = [[['M',0],['D',7],['M',0],['M',0]], [['M',0],['L',5],['D',7],['M',0]], [['M',0],['D',7],['D',7],['M',0]]];
        const C1 = [[['L',5],['L',5],['M',0],['M',0]], [['L',5],['M',0],['L',5],['M',0]], [['L',5],['D',7],['M',0],['M',0]]];
        const C2 = [[['D',7],['D',7],['M',0],['M',0]], [['D',7],['M',0],['D',7],['M',0]], [['D',7],['M',0],['M',0],['M',0]]];
        template = join(cells(pick(V1),'A','A1'), cells(pick(V2),'A','A2'), cells(pick(C1),'B','B1'), cells(pick(C2),'B','B2'));
        return template;
    },
    // ============ 6/8 ============
    jig: (t) => {
        const { libOK, R, pick, join, cells, okAfter, withTwin } = t;
        let template = [];
        // Jig irlandaise : 32 mesures, A (8) et B (8) chacune reprise ; mode majeur ou dorien (le dorien en renouvellement)
        const dor = !!(R && libOK && R() < 0.3);
        const T = dor ? 'md' : 'M';
        const A1c = dor ? [[[T,0],['M',10],['L',5],[T,0]], [[T,0],[T,0],['M',10],[T,0]], [[T,0],['M',3],['M',10],[T,0]]]
                        : [[['M',0],['L',5],['M',0],['D',7]], [['M',0],['M',0],['L',5],['D',7]], [['M',0],['M',10],['L',5],['M',0]], [['M',0],['M',10],['M',0],['M',10]]];
        const A2c = dor ? [[[T,0],['M',10],['L',5],[T,0]], [['M',3],['M',10],[T,0],[T,0]]]
                        : [[['M',0],['L',5],['D',7],['M',0]], [['M',0],['M',10],['L',5],['M',0]], [['L',5],['D',7],['M',0],['M',0]]];
        const B1c = dor ? [[['M',3],['M',10],[T,0],[T,0]], [['L',5],['M',10],[T,0],['M',10]]]
                        : [[['L',5],['M',0],['L',5],['D',7]], [['m',9],['L',5],['M',0],['D',7]], [['M',10],['L',5],['M',0],['M',10]]];
        const B2c = dor ? [[[T,0],['M',10],['L',5],[T,0]], [['M',3],['M',10],[T,0],[T,0]]]
                        : [[['M',0],['L',5],['D',7],['M',0]], [['M',0],['M',10],['L',5],['M',0]], [['L',5],['D',7],['M',0],['M',0]]];
        const a1 = pick(A1c), b1 = pick(B1c);
        const a2 = pick(okAfter(a1, A2c));
        const A = join(cells(a1,'A','A1'), cells(a2,'A','A2'));
        const B = join(cells(b1,'B','B1'), cells(pick(okAfter(b1, B2c)),'B','B2'));
        template = withTwin(A, 'A2', B, 'B2');
        return template;
    },
    afro68: (t) => {
        const { R, pick, join, cadence, cells, okAfter } = t;
        let template = [];
        // Afro-cubain (son / guajira / rumba, mesure ternaire) : le plus souvent en mineur, avec la cadence andalouse
        // i - ♭VII - ♭VI - V7(♭9), les vamps i - V7 et i - iv - V7 ; plus rarement en majeur (son montuno
        // I - IV - V7 - IV, I - VI7 - ii - V7). Toujours 4 phrases de 4 mesures, un accord par mesure ou par deux mesures.
        const major = !!(R && R() < 0.3);
        let A, B1, B2;
        if (!major) {
            A  = [ [['m7a',0],['M',10],['maj7',8],['D9b',7]],              // cadence andalouse
                   [['m7a',0,2],['D9b',7,1],['m7a',0,1]],                  // vamp i - V7 - i
                   [['m7a',0],['m7',5],['D9b',7],['m7a',0]],               // i - iv - V7 - i
                   [['m7a',0,2],['m7',5,1],['D9b',7,1]],
                   [['m7a',0],['maj7',8],['M',10],['D9b',7]] ];
            B1 = [ [['m7',5,2],['D9b',7,2]],                               // iv - V7
                   [['maj7',8],['D9b',7],['m7a',0,2]],                     // ♭VI - V7 - i (cadence rompue puis retour)
                   [['m7a',0],['D',2],['D9b',7,2]],                        // i - V7/V - V7
                   [['maj7',3,2],['D',2],['D9b',7]] ];                     // relatif majeur, V7/V puis V7
            B2 = [ [['m7a',0,2],['m7',5,1],['D9b',7,1]],
                   [['m7a',0],['M',10],['maj7',8],['D9b',7]],
                   [['m7a',0],['m7',5],['m7a',0],['D9b',7]],
                   [['m7a',0,2],['maj7',8,1],['D9b',7,1]] ];
        } else {
            A  = [ [['M',0],['M',5],['D',7],['M',5]],                      // I - IV - V7 - IV (son montuno)
                   [['M',0,2],['M',5],['D',7]],
                   [['M',0],['D',9],['m7',2],['D',7]],                     // I - VI7 - ii - V7
                   [['M',0],['M',5],['M',0],['D',7]] ];
            B1 = [ [['M',5,2],['D',7,2]],
                   [['M',0],['D',9],['m7',2],['D',7]],
                   [['M',5],['M',0],['D',2],['D',7]],                      // IV - I - V7/V - V7
                   [['m7',2],['D',7],['M',0,2]] ];
            B2 = [ [['M',0,2],['M',5],['D',7]],
                   [['M',0],['M',5],['M',0],['D',7]],
                   [['M',0],['m7',2],['D',7,2]] ];
        }
        const a1 = pick(A);
        const a2opts = okAfter(a1, A).filter(o => o !== a1);
        const a2 = pick(a2opts.length ? a2opts : A);
        const b1 = pick(okAfter(a2, B1));
        template = join(
            cells(a1,'A','A1'),
            cells(a2,'A','A2'),
            cells(b1,'B','B1'),
            cells(pick(okAfter(b1, B2)),'B','B2')
        );
        return template;
    },
    salsa: (t) => {
        const { R, pick, join, cells, okAfter } = t;
        let template = [];
        // Salsa (4/4, orchestre Cuba rythme « salsa », voir band/salsa-plan.js) : le plus souvent en mineur, sur des boucles courtes où la
        // basse annonce chaque accord au temps 4 : vamp i - V7, i - iv - V7 - i, cadence andalouse i - ♭VII - ♭VI - V7(♭9), ii-V-i avec
        // ♭VI ; plus rarement en majeur (I - IV - V7 - IV, I - vi - ii - V7). Quatre phrases de quatre mesures : deux couplets (son)
        // puis deux phrases de coro / montuno plus ramassées.
        const major = !!(R && R() < 0.25);
        let A, B1, B2;
        if (!major) {
            A  = [ [['m7a',0],['m7',5],['D9b',7],['m7a',0]],               // i - iv - V7 - i
                   [['m7a',0,2],['D9b',7,2]],                              // vamp i - V7
                   [['m7a',0],['M',10],['maj7',8],['D9b',7]],              // cadence andalouse
                   [['m7a',0],['maj7',8],['hd',2],['D9b',7]],              // i - ♭VI - iiø - V7
                   [['m7a',0,2],['m7',5],['D9b',7]] ];
            B1 = [ [['m7a',0,2],['D9b',7,2]],
                   [['m7a',0],['D9b',7],['m7a',0],['D9b',7]],              // vamp serré, un accord par mesure
                   [['maj7',8],['D9b',7],['m7a',0,2]],                     // ♭VI - V7 - i
                   [['m7',5],['D9b',7],['m7a',0],['m7a',0]] ];
            B2 = [ [['m7a',0],['m7',5],['m7a',0],['D9b',7]],
                   [['m7a',0,2],['D9b',7],['m7a',0]],
                   [['m7a',0],['M',10],['maj7',8],['D9b',7]],
                   [['hd',2],['D9b',7],['m7a',0,2]] ];
        } else {
            A  = [ [['maj7i',0],['maj7',5],['D',7],['maj7',5]],            // I - IV - V7 - IV (son montuno)
                   [['maj7i',0],['m7a',9],['m7',2],['D',7]],               // I - vi - ii - V7
                   [['maj7i',0,2],['D',7,2]],
                   [['maj7i',0],['D',9],['m7',2],['D',7]] ];               // I - VI7 - ii - V7
            B1 = [ [['maj7i',0,2],['D',7,2]],
                   [['maj7',5],['D',7],['maj7i',0,2]],
                   [['m7',2],['D',7],['maj7i',0],['maj7i',0]] ];
            B2 = [ [['maj7i',0],['m7',2],['D',7],['maj7i',0]],
                   [['maj7i',0],['maj7',5],['D',7],['maj7i',0]],
                   [['m7a',9],['m7',2],['D',7],['maj7i',0]] ];
        }
        const a1 = pick(A);
        const a2opts = okAfter(a1, A).filter(o => o !== a1);
        const a2 = pick(a2opts.length ? a2opts : A);
        const b1 = pick(okAfter(a2, B1));
        template = join(
            cells(a1,'A','A1'),
            cells(a2,'A','A2'),
            cells(b1,'B','B1'),
            cells(pick(okAfter(b1, B2)),'B','B2')
        );
        return template;
    },
    // ============ Styles afro-cubains (orchestre Cuba, voir band/afrocuban-plan.js) ============
    // Quatre phrases de quatre mesures (danzón : quatre phrases de huit mesures de 2/4). Chaque phrase part de l'accord que la
    // précédente appelle (okAfter). Cellules : [nom d'accord du toolkit, décalage depuis la tonique, mesures].
    sonmontuno: (t) => {
        const { R, pick, join, cells, okAfter } = t;
        // Son montuno (4/4) : triades et dominante V7, le plus souvent en majeur (Septeto Nacional, Trío Matamoros) : I - IV - V7 - IV,
        // ii - V7 - I ; plus rarement en mineur (i - iv - V7, cadence andalouse). Le couplet (« largo ») puis le montuno, vamp de
        // deux ou quatre mesures où le coro répond au soneo.
        const minor = !!(R && R() < 0.35);
        let A, B1, B2;
        if (!minor) {
            A  = [ [['M',0],['M',5],['D',7],['M',5]],                      // I - IV - V7 - IV
                   [['M',0,2],['D',7,2]],                                  // I - V7
                   [['M',0],['m7',2],['D',7],['M',0]],                     // I - ii - V7 - I
                   [['M',0],['D',9],['m7',2],['D',7]] ];                   // I - VI7 - ii - V7
            B1 = [ [['M',0],['M',5],['D',7],['M',5]],
                   [['m7',2],['D',7],['M',0,2]],
                   [['M',5],['D',7],['M',0],['D',7]] ];
            B2 = [ [['M',0],['M',5],['D',7],['M',0]],
                   [['m7',2],['D',7],['M',0,2]],
                   [['M',0,2],['D',7],['M',0]] ];
        } else {
            A  = [ [['m',0],['m',5],['Dm',7],['m',0]],                     // i - iv - V7 - i
                   [['m',0,2],['Dm',7,2]],                                 // vamp i - V7
                   [['m',0],['M',10],['M',8],['Dm',7]] ];                  // cadence andalouse
            B1 = [ [['m',0],['Dm',7],['m',0],['Dm',7]],
                   [['m',5,2],['Dm',7,2]],
                   [['M',8],['Dm',7],['m',0,2]] ];
            B2 = [ [['m',0],['m',5],['Dm',7],['m',0]],
                   [['m',0,2],['Dm',7],['m',0]] ];
        }
        const a1 = pick(A);
        const a2o = okAfter(a1, A).filter(o => o !== a1);
        const a2 = pick(a2o.length ? a2o : A);
        const b1 = pick(okAfter(a2, B1));
        return join(cells(a1,'A','A1'), cells(a2,'A','A2'), cells(b1,'B','B1'), cells(pick(okAfter(b1, B2)),'B','B2'));
    },
    chachacha: (t) => {
        const { R, pick, join, cells, okAfter } = t;
        // Cha-cha-chá (4/4, Enrique Jorrín, Orquesta Aragón) : harmonie de charanga, accords de septième, souvent I - vi - ii - V7,
        // ii - V7 - I, iii - VI7 - ii - V7 ; en mineur i - iv - V7 ; parfois le vamp dorien i7 - IV7 (« Oye cómo va »).
        const r = R ? R() : 0;
        let A, B1, B2;
        if (r < 0.55) {
            A  = [ [['maj7i',0],['m7a',9],['m7',2],['D',7]],               // I - vi - ii - V7
                   [['maj7i',0,2],['D',7,2]],
                   [['maj7i',0],['maj7',5],['D',7],['maj7i',0]],           // I - IV - V7 - I
                   [['m7',2],['D',7],['maj7i',0,2]] ];                     // ii - V7 - I
            B1 = [ [['m7',2,2],['D',7,2]],
                   [['m7',4],['D',9],['m7',2],['D',7]],                    // iii - VI7 - ii - V7
                   [['maj7',5],['D',7],['maj7i',0],['D',9]] ];
            B2 = [ [['maj7i',0],['m7a',9],['m7',2],['D',7]],
                   [['m7',2],['D',7],['maj7i',0,2]],
                   [['maj7',5],['D',7],['maj7i',0,2]] ];
        } else if (r < 0.85) {
            A  = [ [['m7a',0],['m7',5],['D9b',7],['m7a',0]],               // i - iv - V7 - i
                   [['m7a',0,2],['D9b',7,2]],
                   [['m7a',0],['maj7',8],['hd',2],['D9b',7]] ];            // i - ♭VI - iiø - V7
            B1 = [ [['m7',5,2],['D9b',7,2]],
                   [['maj7',8],['D9b',7],['m7a',0,2]],
                   [['hd',2],['D9b',7],['m7a',0],['D9b',7]] ];
            B2 = [ [['m7a',0],['m7',5],['D9b',7],['m7a',0]],
                   [['hd',2],['D9b',7],['m7a',0,2]] ];
        } else {
            // vamp dorien : i7 - IV7 (toute la grille en dorien), avec un pont v7 - IV7
            A  = [ [['m7',0],['D',5],['m7',0],['D',5]] ];
            B1 = [ [['m7',7],['D',5],['m7',0],['D',5]], [['m7',0,2],['D',5,2]] ];
            B2 = [ [['m7',0],['D',5],['m7',0,2]] ];
        }
        const a1 = pick(A);
        const a2o = okAfter(a1, A).filter(o => o !== a1);
        const a2 = pick(a2o.length ? a2o : A);
        const b1 = pick(okAfter(a2, B1));
        return join(cells(a1,'A','A1'), cells(a2,'A','A2'), cells(b1,'B','B1'), cells(pick(okAfter(b1, B2)),'B','B2'));
    },
    bolerocubano: (t) => {
        const { R, pick, join, abs } = t;
        // Bolero cubain (4/4 lent, trío de guitares, filin) : harmonie riche, accords de septième et de neuvième, ii - V7 enchaînés,
        // dominantes secondaires (VI7, I7 vers IV), le iv mineur emprunté (IV - iv - I), le diminué de passage I - #I° - ii - V7.
        // A1 finit sur la dominante (question), A2 sur la tonique, B part vers IV (ou le relatif majeur en mineur), B2 conclut.
        const row = (rows, sec, phr) => rows.map(([off, c, sc, fn, m = 1]) => abs(off, c, m, sc, sec, phr, fn));
        const minor = !!(R && R() < 0.35);
        let A1, A2, B1, B2;
        if (!minor) {
            const I = (m = 1) => [0, 'maj7', 'ionian', 'tonic', m], I9 = (m = 1) => [0, 'maj9', 'ionian', 'tonic', m];
            const ii = [2, 'm7', 'dorian', 'predominant'], V = [7, '7', 'mixolydian', 'dominant'], V9 = [7, '9', 'mixolydian', 'dominant'];
            const vi = [9, 'm7', 'aeolian', 'predominant'], iii = [4, 'm7', 'phrygian', 'tonic'];
            const VI7 = [9, '7b9', 'phrygianDominant', 'secondaryDominant'], I7 = [0, '7', 'mixolydian', 'secondaryDominant'];
            const IV = [5, 'maj7', 'lydian', 'predominant'], iv = [5, 'm7', 'dorian', 'predominant'], dimp = [1, 'dim7', 'wholeHalfDim', 'color'];
            const iiIV = [7, 'm7', 'dorian', 'predominant'];
            A1 = [ [I(), vi, ii, V], [I(), dimp, ii, V9], [iii, VI7, ii, V], [I9(), I7, IV, iv] ];
            A2 = [ [ii, V, I(2)], [IV, iv, I(2)], [iii, VI7, ii, V9], [ii, V9, iii, VI7] ];
            B1 = [ [iiIV, I7, IV, IV], [I7, IV, iv, I()], [iiIV, I7, IV, iv] ];
            B2 = [ [iii, VI7, ii, V], [ii, V9, I(2)], [IV, iv, iii, VI7], [ii, V, I9(2)] ];
        } else {
            const i = (m = 1) => [0, 'm7', 'aeolian', 'tonic', m], im = (m = 1) => [0, 'm9', 'aeolian', 'tonic', m];
            const iv = [5, 'm7', 'dorian', 'predominant'], iio = [2, 'm7b5', 'locrianSharp2', 'predominant'], V = [7, '7b9', 'phrygianDominant', 'dominant'];
            const VI = [8, 'maj7', 'lydian', 'predominant'], III = (m = 1) => [3, 'maj7', 'ionian', 'tonic', m];
            const iiR = [5, 'm7', 'dorian', 'predominant'], VR = [10, '7', 'mixolydian', 'dominant'];
            A1 = [ [i(), iv, iio, V], [i(), VI, iio, V], [im(), iv, VI, V] ];
            A2 = [ [i(), iv, V, i()], [VI, iio, V, i()], [iio, V, i(2)] ];
            B1 = [ [iiR, VR, III(2)], [iv, VR, III(), VI], [III(2), iio, V] ];
            B2 = [ [VI, iio, V, i()], [iv, V, i(2)], [iio, V, im(2)] ];
        }
        return join(row(pick(A1), 'A', 'A1'), row(pick(A2), 'A', 'A2'), row(pick(B1), 'B', 'B1'), row(pick(B2), 'B', 'B2'));
    },
    guajira: (t) => {
        const { R, pick, join, cells, okAfter } = t;
        // Guajira (4/4, musique paysanne, « Guantanamera ») : triades et V7, majeur le plus souvent, la boucle I - IV - V7 - IV qui
        // tourne sans s'arrêter ; parfois en mineur (i - iv - V7 - i).
        const minor = !!(R && R() < 0.2);
        let A1, A2, B1, B2;
        if (!minor) {
            A1 = [ [['M',0],['M',5],['D',7],['M',5]], [['M',0,2],['D',7,2]], [['M',0],['M',5],['D',7,2]] ];        // I .. V7 / IV
            A2 = [ [['M',0],['M',5],['D',7],['M',5]], [['M',0],['M',5],['D',7],['M',0]], [['M',0,2],['D',7],['M',0]] ];
            B1 = [ [['M',5,2],['M',0],['D',7]], [['M',5],['M',0],['M',5],['D',7]], [['m',9],['M',5],['D',7,2]] ];
            B2 = [ [['M',0],['M',5],['D',7],['M',0]], [['M',5],['D',7],['M',0,2]] ];
        } else {
            A1 = [ [['m',0],['m',5],['Dm',7],['m',5]], [['m',0,2],['Dm',7,2]] ];
            A2 = [ [['m',0],['m',5],['Dm',7],['m',0]], [['m',0,2],['Dm',7],['m',0]] ];
            B1 = [ [['m',5,2],['m',0],['Dm',7]], [['M',8],['M',10],['m',0],['Dm',7]] ];
            B2 = [ [['m',0],['m',5],['Dm',7],['m',0]], [['m',5],['Dm',7],['m',0,2]] ];
        }
        const a1 = pick(A1);
        const a2 = pick(okAfter(a1, A2));
        const b1 = pick(okAfter(a2, B1));
        return join(cells(a1,'A','A1'), cells(a2,'A','A2'), cells(b1,'B','B1'), cells(pick(okAfter(b1, B2)),'B','B2'));
    },
    danzon: (t) => {
        const { R, pick, join, cells } = t;
        // Danzón (2/4, Miguel Failde) : forme en rondo, le paseo (A) revient entre les parties chantées par la flûte et les violons ;
        // harmonie classique, triades et dominantes, accords de deux mesures. A (paseo) - B - A - C (partie au relatif mineur ou à
        // la sous-dominante), 32 mesures.
        const minor = !!(R && R() < 0.15);
        let A, Bp, Cp;
        if (!minor) {
            A  = [ [['M',0,2],['D',7,2],['D',7,2],['M',0,2]], [['M',0,2],['M',5,2],['D',7,2],['M',0,2]], [['M',0,2],['D',0,2],['M',5,2],['D',7,2]] ];
            Bp = [ [['M',0,2],['D',9,2],['m',2,2],['D',7,2]], [['M',0,2],['D',0,2],['M',5,2],['D',7,2]], [['m',2,2],['D',7,2],['M',0,2],['D',7,2]] ];
            Cp = [ [['m',9,2],['D',4,2],['m',9,2],['D',7,2]], [['M',5,2],['D',0,2],['M',5,2],['D',7,2]], [['m',9,2],['m',2,2],['D',4,2],['D',7,2]] ];
        } else {
            A  = [ [['m',0,2],['Dm',7,2],['Dm',7,2],['m',0,2]], [['m',0,2],['m',5,2],['Dm',7,2],['m',0,2]] ];
            Bp = [ [['M',3,2],['D',10,2],['M',3,2],['Dm',7,2]], [['m',5,2],['Dm',7,2],['m',0,2],['Dm',7,2]] ];
            Cp = [ [['M',8,2],['m',5,2],['Dm',7,2],['Dm',7,2]], [['m',5,2],['m',0,2],['Dm',7,2],['Dm',7,2]] ];
        }
        const a = pick(A);
        return join(cells(a,'A','A1'), cells(pick(Bp),'B','B1'), cells(a,'A','A2'), cells(pick(Cp),'C','C1'));
    },
    guaguanco: (t) => {
        const { R, pick, join, cells, okAfter } = t;
        // Rumba guaguancó (4/4) : la vraie rumba n'a que les voix et les percussions ; ici une guitare discrète soutient le coro.
        // Harmonie minimale : vamps i - V7, i - iv - V7 (le plus souvent en mineur), ou I - V7 en majeur.
        const minor = !!(R ? R() < 0.7 : true);
        let A, B;
        if (minor) {
            A = [ [['m7a',0,2],['D9b',7,2]], [['m7a',0],['D9b',7],['m7a',0],['D9b',7]], [['m7a',0],['m7',5],['D9b',7],['m7a',0]] ];
            B = [ [['m7',5,2],['D9b',7,2]], [['m7a',0,2],['m7',5],['D9b',7]], [['m7a',0],['M',10],['maj7',8],['D9b',7]] ];
        } else {
            A = [ [['M',0,2],['D',7,2]], [['M',0],['D',7],['M',0],['D',7]], [['M',0],['M',5],['D',7],['M',0]] ];
            B = [ [['M',5,2],['D',7,2]], [['M',0,2],['M',5],['D',7]] ];
        }
        const a1 = pick(A);
        const a2 = pick(okAfter(a1, A));
        const b1 = pick(okAfter(a2, B));
        return join(cells(a1,'A','A1'), cells(a2,'A','A2'), cells(b1,'B','B1'), cells(pick(okAfter(b1, B)),'B','B2'));
    },
    barcarolle: (t) => {
        const { pick, join, cells } = t;
        let template = [];
        // Barcarolle : majeur, balancement tonique / dominante ; A (8) puis B (8)
        const BC1 = [[['M',0],['D',7],['M',0],['D',7]], [['M',0],['M',0],['D',7],['M',0]], [['M',0],['L',5],['M',0],['D',7]]];
        const BC2 = [[['M',0],['L',5],['D',7],['M',0]], [['M',0],['md',2],['D',7],['M',0]], [['M',0],['m',9],['D',7],['M',0]]];
        const BB1 = [[['m',9],['m',9],['md',2],['D',7]], [['L',5],['L',5],['D',7],['D',7]], [['m',9],['D',4],['m',9],['D',7]]];
        const BB2 = [[['M',0],['L',5],['D',7],['M',0]], [['M',0],['md',2],['D',7],['M',0]]];
        template = join(cells(pick(BC1),'A','A1'), cells(pick(BC2),'A','A2'), cells(pick(BB1),'B','B1'), cells(pick(BB2),'B','B2'));
        return template;
    },
    tarentelle: (t) => {
        const { pick, join, cadence, cells, twinOf } = t;
        let template = [];
        // Tarentelle : mineur, très répétitive ; refrain (4, repris), passage en relatif majeur, cadence finale ; 16 mesures
        const TA = [[['m',0],['m',0],['Dm',7],['m',0]], [['m',0],['Dm',7],['m',0],['m',0]], [['m',0],['md',5],['Dm',7],['m',0]]];
        const TB = [[['M',3],['D',10],['M',3],['Dm',7]], [['M',3],['M',3],['D',10],['M',3]]];
        const TC = [[['m',0],['md',5],['Dm',7],['m',0]], [['m',0],['m',0],['Dm',7],['m',0]]];
        const A = cells(pick(TA),'A','A1');
        template = join(A, twinOf(A,'A2'), cells(pick(TB),'B','B1'), cells(pick(TC),'C','C1'));
        return template;
    },
    // ============ 9/8 ============
    slipjig: (t) => {
        const { pick, cells, okAfter, withTwin } = t;
        let template = [];
        // Slip jig : 16 mesures, deux phrases de 4 mesures chacune reprise
        const SA = [[['M',0],['L',5],['M',0],['D',7]], [['M',0],['M',0],['L',5],['D',7]], [['M',0],['M',10],['L',5],['M',0]], [['M',0],['M',10],['M',0],['M',10]]];
        const SB = [[['L',5],['D',7],['M',0],['M',0]], [['M',0],['M',10],['L',5],['M',0]], [['M',0],['L',5],['D',7],['M',0]]];
        const sa = pick(SA);
        template = withTwin(cells(sa,'A','A1'), 'A2', cells(pick(okAfter(sa, SB)),'B','B1'), 'B2');
        return template;
    },
    // ============ 12/8 (le blues lent et la ballade ternaire réutilisent les générateurs blues et ballad) ============
    gospel: (t) => {
        const { pick, join, cadence, cells, okAfter, twinOf } = t;
        let template = [];
        // Gospel / doo-wop : I-vi-IV-V repris, cadence plagale, final IV-V-I ; 16 mesures
        const GD = [[['maj7i',0],['m7a',9],['maj7',5],['D',7]], [['maj7i',0],['m7a',9],['m7',2],['D',7]], [['maj7i',0],['maj7',5],['maj7i',0],['D',7]], [['maj7i',0],['maj7i',0],['maj7',5],['D',7]]];
        const GB = [[['maj7',5],['maj7i',0],['maj7',5],['maj7i',0]], [['maj7',5],['maj7',5],['maj7i',0],['maj7i',0]], [['maj7',5],['m7',5],['maj7i',0],['maj7i',0]], [['maj7i',0],['maj7',5],['maj7i',0],['maj7',5]]];
        const GC = [[['maj7',5],['D',7],['maj7i',0],['maj7i',0]], [['maj7',5],['m7',5],['maj7i',0],['maj7i',0]], [['m7',2],['D',7],['maj7i',0],['maj7i',0]]];
        const gd = pick(GD);
        const A = cells(gd,'A','A1');
        template = join(A, twinOf(A,'A2'), cells(pick(okAfter(gd, GB)),'B','B1'), cells(pick(GC),'C','C1'));
        return template;
    },
    'ii-v-i': (t) => {
        const { keyRoot, pick, chord, abs, cadence } = t;
        let template = [];
        // Quatre cadences, toutes résolues sur la tonique : ii-V-I, ii-♭II7-I (triton), iv-♭VII7-I (backdoor), double ii-V-I.
        const opt = pick(['a', 'c', 'd', 'e']);
        if (opt === 'a') template = cadence('A','A1');
        else if (opt === 'c') template = [chord('ii',1,'A','A1','predominant'), abs(1,'7',1,'lydianDominant','A','A1','dominant'), chord('I',2,'A','A1','tonic')];
        else if (opt === 'd') template = [abs(5,'m7',1,'dorian','A','A1','predominant'), abs(10,'7',1,'mixolydian','A','A1','dominant'), chord('I',2,'A','A1','tonic')];
        else template = [
            { ...chord('ii',1,'A','A1','predominant'), split: { r:(keyRoot+7)%12, c:'7', s:'mixolydian' } }, chord('I',1,'A','A1','tonic'),
            { ...chord('ii',1,'A','A1','predominant'), split: { r:(keyRoot+7)%12, c:'7', s:'mixolydian' } }, chord('I',1,'A','A1','tonic')
        ];
        return template;
    },
    anatole: (t) => {
        const { pick, join, turnCell } = t;
        let template = [];
        // 8 mesures : A A', deux turnarounds différents.
        const p1 = pick(['T0','T1','T3','T4','T5']);
        let p2 = pick(['T1','T0','T3','T4','T5']);
        if (p2 === p1) p2 = p1 === 'T1' ? 'T0' : 'T1';
        template = join(turnCell(p1,'A','A1'), turnCell(p2,'A2','A2'));
        return template;
    },
    'i-got-rythm': (t) => {
        const { keyRoot, join } = t;
        let template = [];
        // Grille exactement issue du fichier « I got rythm.json » :
        // tonalité d'origine Bb, 32 mesures, AABA.
        // Les offsets ci-dessous sont relatifs à la tonique sélectionnée ;
        // en Bb ils produisent exactement les rootIndex du fichier JSON.
        const mk = (off, c, s, section, phrase, fn, split=null, bassOff=null) => {
            const item = {
                r:(keyRoot + off + 12) % 12,
                c,
                m:1,
                s,
                section,
                phrase,
                function:fn
            };
            if (bassOff !== null) item.bassRootIndex = (keyRoot + bassOff + 12) % 12;
            if (split) {
                item.split = {
                    r:(keyRoot + split.off + 12) % 12,
                    c:split.c,
                    s:split.s
                };
            }
            return item;
        };

        const A = [
            mk(0, 'majTriad', 'ionian', 'A', 'A1', 'tonic',
                {off:9, c:'7', s:'mixolydian'}),
            mk(2, 'm7', 'dorian', 'A', 'A1', 'predominant',
                {off:7, c:'7', s:'mixolydian'}),
            mk(0, 'majTriad', 'ionian', 'A', 'A1', 'tonic',
                {off:9, c:'7', s:'mixolydian'}),
            mk(2, 'm7', 'dorian', 'A', 'A1', 'predominant',
                {off:7, c:'7', s:'mixolydian'}),
            mk(0, 'majTriad', 'ionian', 'A', 'A2', 'tonic',
                {off:0, c:'7', s:'mixolydian'}),
            mk(5, 'majTriad', 'ionian', 'A', 'A2', 'predominant',
                {off:6, c:'dim7', s:'wholeHalfDim'}),
            mk(0, 'majTriad', 'ionian', 'A', 'A2', 'tonic',
                {off:7, c:'7', s:'mixolydian'}, 7),
            mk(0, 'majTriad', 'ionian', 'A', 'A2', 'tonic')
        ];

        const B = [
            mk(4, '7', 'mixolydian', 'B', 'B1', 'dominant'),
            mk(4, '7', 'mixolydian', 'B', 'B1', 'dominant'),
            mk(9, '7', 'mixolydian', 'B', 'B1', 'dominant'),
            mk(9, '7', 'mixolydian', 'B', 'B1', 'dominant'),
            mk(2, '7', 'mixolydian', 'B', 'B2', 'dominant'),
            mk(2, '7', 'mixolydian', 'B', 'B2', 'dominant'),
            mk(7, '7', 'mixolydian', 'B', 'B2', 'dominant'),
            mk(7, '7', 'mixolydian', 'B', 'B2', 'dominant')
        ];

        const A3 = A.map(item => ({
            ...item,
            section:'A3',
            phrase:item.phrase === 'A1' ? 'A31' : 'A32',
            split:item.split ? { ...item.split } : undefined
        }));

        template = join(A, B, A3);
        return template;
    },
    blues: (t) => {
        const { keyRoot, pick, abs } = t;
        let template = [];
        // Blues de 12 mesures : forme de base, quick change, blues jazz, blues mineur, blues avec ii-V final.
        const K = keyRoot;
        const F1 = () => [
            abs(0,'7',4,'mixolydian','A','A1','tonic'),
            abs(5,'7',2,'mixolydian','B','B1','predominant'),
            abs(0,'7',2,'mixolydian','B','B1','tonic'),
            abs(7,'7',1,'mixolydian','C','C1','dominant'),
            abs(5,'7',1,'mixolydian','C','C1','predominant'),
            abs(0,'7',1,'mixolydian','C','C1','tonic'),
            abs(7,'7',1,'mixolydian','C','C1','dominant')
        ];
        const F2 = () => [
            abs(0,'7',1,'mixolydian','A','A1','tonic'), abs(5,'7',1,'mixolydian','A','A1','predominant'), abs(0,'7',2,'mixolydian','A','A1','tonic'),
            abs(5,'7',2,'mixolydian','B','B1','predominant'), abs(0,'7',2,'mixolydian','B','B1','tonic'),
            abs(7,'7',1,'mixolydian','C','C1','dominant'), abs(5,'7',1,'mixolydian','C','C1','predominant'), abs(0,'7',1,'mixolydian','C','C1','tonic'), abs(7,'7',1,'mixolydian','C','C1','dominant')
        ];
        const F3 = () => [
            abs(0,'7',1,'mixolydian','A','A1','tonic'), abs(5,'7',1,'mixolydian','A','A1','predominant'), abs(0,'7',1,'mixolydian','A','A1','tonic'),
            { ...abs(7,'m7',1,'dorian','A','A1','predominant'), split: { r:(K+0)%12, c:'7', s:'mixolydian' } },
            abs(5,'7',1,'mixolydian','B','B1','predominant'), abs(6,'dim7',1,'wholeHalfDim','B','B1','color'),
            { ...abs(0,'7',1,'mixolydian','B','B1','tonic'), bassRootIndex:(K+7)%12 }, abs(9,'7',1,'mixolydian','B','B1','color'),
            abs(2,'m7',1,'dorian','C','C1','predominant'), abs(7,'7',1,'mixolydian','C','C1','dominant'),
            { ...abs(0,'7',1,'mixolydian','C','C1','tonic'), split: { r:(K+9)%12, c:'7', s:'mixolydian' } },
            { ...abs(2,'m7',1,'dorian','C','C1','predominant'), split: { r:(K+7)%12, c:'7', s:'mixolydian' } }
        ];
        const F4 = () => [
            abs(0,'m7',4,'dorian','A','A1','tonic'),
            abs(5,'m7',2,'dorian','B','B1','predominant'), abs(0,'m7',2,'dorian','B','B1','tonic'),
            abs(8,'7',1,'lydianDominant','C','C1','predominant'), abs(7,'7alt',1,'altered','C','C1','dominant'),
            abs(0,'m7',1,'dorian','C','C1','tonic'), abs(7,'7alt',1,'altered','C','C1','dominant')
        ];
        const F5 = () => [
            abs(0,'7',4,'mixolydian','A','A1','tonic'),
            abs(5,'7',2,'mixolydian','B','B1','predominant'), abs(0,'7',2,'mixolydian','B','B1','tonic'),
            abs(2,'m7',1,'dorian','C','C1','predominant'), abs(7,'7',1,'mixolydian','C','C1','dominant'),
            abs(0,'7',1,'mixolydian','C','C1','tonic'), abs(7,'7',1,'mixolydian','C','C1','dominant')
        ];
        template = pick([F1, F2, F3, F4, F5])();
        return template;
    },
    bebop: (t) => {
        const { keyRoot, libOK, R, pick, chordJazz, abs, join } = t;
        let template = [];
        // BeBop : 32 mesures AABA à harmonie dense. Presque chaque mesure porte deux accords (ii-V enchaînés,
        // dominantes secondaires, diminués de passage, substitution de triton, « backdoor »), contrairement au
        // Swing où l'on garde un accord par mesure. Une mesure est une liste d'un ou deux accords :
        // ['d', degré, fonction[, basse]] (diatonique, suit le mode choisi) ou
        // ['a', décalage, accord, gamme, fonction[, basse]] (chromatique, décalage depuis la tonique).
        const bar = (t, sec, phr) => {
            if (t[0] === 'd') {
                const it = chordJazz(t[1], 1, sec, phr, t[2]);
                if (Number.isInteger(t[3])) it.bassRootIndex = (keyRoot + t[3]) % 12;
                return it;
            }
            const it = abs(t[1], t[2], 1, t[3], sec, phr, t[4]);
            if (Number.isInteger(t[5])) it.bassRootIndex = (keyRoot + t[5]) % 12;
            return it;
        };
        const phraseOf = (bars, sec, ph1, ph2) => bars.map((b, k) => {
            const phr = k < 4 ? ph1 : ph2;
            const first = bar(b[0], sec, phr);
            if (b.length === 1) return first;
            const second = bar(b[1], sec, phr);
            return { ...first, split: { r: second.r, c: second.c, s: second.s } };
        });
        const I = ['d', 'I', 'tonic'], II = ['d', 'ii', 'predominant'], III = ['d', 'iii', 'predominant'];
        const IV = ['d', 'IV', 'predominant'], V = ['d', 'V', 'dominant'], VI = ['d', 'vi', 'predominant'];
        const VI7b9 = ['a', 9, '7b9', 'halfWholeDim', 'secondaryDominant'];          // V7(b9)/ii
        const E7b9 = ['a', 4, '7b9', 'halfWholeDim', 'secondaryDominant'];           // V7(b9)/vi
        const V7alt = ['a', 7, '7alt', 'altered', 'dominant'];
        const I7 = ['a', 0, '7', 'mixolydian', 'secondaryDominant'];                 // V7/IV
        const IVm7 = ['a', 5, 'm7', 'dorian', 'predominant'];                        // iv mineur (emprunt)
        const bVII7 = ['a', 10, '7', 'mixolydian', 'dominant'];                      // backdoor
        const VIIo = ['a', 11, 'm7b5', 'locrianSharp2', 'predominant'];
        const D7 = ['a', 2, '7', 'mixolydian', 'secondaryDominant'];
        const dim = (off) => ['a', off, 'dim7', 'wholeHalfDim', 'color'];            // diminué de passage
        const bII7 = ['a', 1, '7', 'lydianDominant', 'dominant'];                    // substitut de triton de V7
        const ii_V = (off) => [['a', off, 'm7', 'dorian', 'predominant'], ['a', (off + 5) % 12, '7', 'mixolydian', 'dominant']];
        const PA = [
            // 1. turnarounds avec dominantes secondaires et chromatisme IV - iv
            [[I, VI7b9], [II, V], [III, VI7b9], [II, V7alt], [I, I7], [IV, IVm7], [III, VI7b9], [II, V]],
            // 2. ii-V chromatiques descendants (Am7 D7 - Gm7 C7), puis backdoor
            [[I], [VIIo, E7b9], [VI, D7], [['a', 7, 'm7', 'dorian', 'predominant'], ['a', 0, '7', 'mixolydian', 'secondaryDominant']], [IV], [IVm7, bVII7], [III, VI7b9], [II, V]],
            // 3. diminués de passage (I - #I°, iii - bIII°, IV - #IV°) et accord de quarte-sixte
            [[I, dim(1)], [II, V], [III, dim(3)], [II, V7alt], [I, I7], [IV, dim(6)], [['d', 'I', 'tonic', 7], VI7b9], [II, V]]
        ];
        const BR = [
            // 1. ii-V du IV, puis du bIII, retour par ii-V et substitution de triton
            [[['a', 7, 'm7', 'dorian', 'predominant'], ['a', 0, '7', 'mixolydian', 'secondaryDominant']], [IV], [IVm7, bVII7], [['a', 3, 'maj7', 'lydian', 'color']], [II, V], [III, VI7b9], [II, V], [II, bII7]],
            // 2. maj7 descendants par tons (C, Bb, Ab) avec leurs ii-V
            [[II, V], [I], ii_V(0), [['a', 10, 'maj7', 'lydian', 'color']], ii_V(10), [['a', 8, 'maj7', 'lydian', 'color']], [II, V], [II, bII7]],
            // 3. chaîne de ii-V descendant chromatiquement (Dm7 G7 - Dbm7 Gb7 - Cm7 F7 - Bm7 E7 - Bbm7 Eb7 - Am7 D7)
            [ii_V(2), ii_V(1), ii_V(0), ii_V(11), ii_V(10), ii_V(9), [II, V7alt], [II, bII7]]
        ];
        const a1 = pick(PA);
        const A1 = phraseOf(a1, 'A', 'A1', 'A2');
        const A2 = A1.map(x => ({...x, section:'A2', phrase:x.phrase.replace('A','A2')}));
        // Tonalité traversée à chaque mesure du pont (décalage de la tonique) : 1 = ii-V-I de IV puis de bIII ; 2 = ii-V-I de bVII puis de bVI
        const BRK = [[5,5,3,3,0,0,0,0], [0,0,10,10,8,8,0,0], [0,0,0,0,0,0,0,0]];
        const brSpec = pick(BR);
        const B = phraseOf(brSpec, 'B', 'B1', 'B2');
        B.forEach((x, ix) => { x.kc = BRK[BR.indexOf(brSpec)][ix]; });
        let a3 = a1;
        // Le dernier A revient ; sa seconde moitié peut venir d'une autre phrase (PA[1], dont la seconde moitié part de IV, reste entière)
        if (R && libOK && R() >= 0.5 && a1 !== PA[1]) a3 = [...a1.slice(0, 4), ...pick([PA[0], PA[2]]).slice(4)];
        const A3 = phraseOf(a3, 'A3', 'A3', 'A3');
        template = join(A1, A2, B, A3);
        return template;
    },
    swing: (t) => {
        const { libOK, R, pick, join, turnaround, turnCell, JBR, jbr } = t;
        let template = [];
        // 32 mesures AABA. Le matériau A repose sur un turnaround (I-vi-ii-V ou variante) ; B est une chaîne
        // de dominantes par quintes. Les deux premiers A sont identiques ; le dernier peut avoir sa propre fin.
        const q1 = pick(['T0','T1','T3','T4','T5']);
        const q2 = pick(['T1','T0','T3']);
        const A1 = join(turnCell(q1,'A','A1'), turnCell(q2,'A','A2'));
        const A2 = A1.map(x => ({...x, section:'A2', phrase:x.phrase.replace('A','A2')}));
        // Pont : rhythm changes (forme de référence) ou, au renouvellement, pont modulant (à IV ou à bIII)
        const B = jbr(pick(JBR), 'B');
        let A3src = A1;
        if (R && libOK && R() >= 0.7) A3src = join(turnCell(q1,'A','A1'), turnCell(pick(['T1','T0','T3','T4','T5']),'A','A2'));
        const A3 = A3src.map(x => ({...x, section:'A3', phrase:x.phrase.replace(/^A[12]?/,'A3')}));
        template = join(A1,A2,B,A3);
        return template;
    },
    modal: (t) => {
        const { pick, abs, join } = t;
        let template = [];
        // 16 mesures en AABA : la répétition est le principe structurel, pas une
        // succession artificielle de dominantes. Les sections de contraste changent de couleur modale.
        const A2opts = [[5,'m7','dorian'],[5,'7','mixolydian'],[3,'maj7','lydian'],[10,'maj7','lydian'],[7,'m7','dorian']];
        const Bopts = [[1,'m7','dorian'],[8,'maj7','lydian'],[3,'m7','dorian'],[10,'m7','dorian'],[6,'m7','dorian']];
        const a2 = pick(A2opts);
        let b = pick(Bopts);
        if (b[0] === a2[0]) b = Bopts[(Bopts.indexOf(b) + 1) % Bopts.length];
        template = join(
            [abs(0,'m7',4,'dorian','A','A1','tonic')],
            [abs(a2[0],a2[1],4,a2[2],'A2','A2','color')],
            [abs(b[0],b[1],4,b[2],'B','B1','color')],
            [abs(0,'m7',4,'dorian','A3','A3','tonic')]
        );
        return template;
    },
    bossa: (t) => {
        const { abs, join, cadence } = t;
        let template = [];
        // 32 mesures AABA : cadence mineure, dominantes secondaires et retour clair.
        const A = [
            abs(0,'m7',2,'dorian','A','A1','tonic'),
            abs(5,'m7',2,'dorian','A','A1','predominant'),
            abs(10,'m7b5',1,'locrianSharp2','A','A2','predominant'),
            abs(3,'7alt',1,'altered','A','A2','dominant'),
            abs(8,'7',2,'mixolydian','A','A2','dominant')
        ];
        const A2 = A.map(x=>({...x,section:'A2',phrase:x.phrase.replace(/^A/,'A2')}));
        const B = [
            abs(5,'m7',2,'dorian','B','B1','predominant'), abs(10,'7',2,'mixolydian','B','B1','dominant'),
            abs(3,'maj7',2,'lydian','B','B2','tonic'), abs(8,'7alt',2,'altered','B','B2','dominant')
        ];
        const A3 = A.map(x=>({...x,section:'A3',phrase:x.phrase.replace(/^A/,'A3')}));
        template=join(A,A2,B,A3);
        return template;
    },
    pop: (t) => {
        const { pick, abs, join } = t;
        let template = [];
        // 16 mesures : A B A B', progressions diatoniques ; la fin B' retombe sur la tonique.
        const P = { I:[0,'maj7','ionian','tonic'], IV:[5,'maj7','ionian','predominant'], V:[7,'7','mixolydian','dominant'], vi:[9,'m7','aeolian','predominant'], ii:[2,'m7','dorian','predominant'], iii:[4,'m7','phrygian','predominant'] };
        const cell = (names, sec, phr) => names.map(nm => { const [o,c,sc,f] = P[nm]; return abs(o,c,1,sc,sec,phr,f); });
        const endCell = (spec, sec, phr) => spec.map(([nm,m]) => { const [o,c,sc,f] = P[nm]; return abs(o,c,m,sc,sec,phr,f); });
        const cellsA = [['I','V','vi','IV'], ['I','vi','IV','V'], ['I','iii','IV','V'], ['I','IV','V','IV'], ['I','vi','ii','V']];
        const cellsB = [['I','IV','vi','V'], ['vi','IV','I','V'], ['I','iii','vi','IV'], ['vi','ii','V','I']];
        const ends = [[['IV',1],['V',1],['I',2]], [['ii',1],['V',1],['I',2]], [['vi',1],['IV',1],['V',1],['I',1]]];
        const ca = pick(cellsA);
        const endsV = ca[ca.length - 1] === 'V'; // un V en fin d'A doit résoudre : B et la fin B' commencent alors par I ou vi
        const okB = cellsB.filter(c => c.join() !== ca.join() && (!endsV || c[0] === 'I' || c[0] === 'vi'));
        const cb = pick(okB.length ? okB : [cellsB[0]]);
        const okE = ends.filter(e => !endsV || e[0][0] === 'vi' || e[0][0] === 'I');
        template = join(cell(ca,'A','A1'), cell(cb,'B','B1'), cell(ca,'A2','A2'), endCell(pick(okE.length ? okE : [ends[0]]),'B2','B2'));
        return template;
    },
    ballad: (t) => {
        const { pick, chord, chordJazz, abs, join, cadence, turnCell } = t;
        let template = [];
        const cad1 = pick(['c0','c2']) === 'c0' ? cadence('A','A1') : [chord('ii',1,'A','A1','predominant'), abs(1,'7',1,'lydianDominant','A','A1','dominant'), chord('I',2,'A','A1','tonic')];
        const p2 = pick(['orig','T1','T0','T3']);
        const ph2 = p2 === 'orig' ? [chordJazz('vi',1,'A','A2','predominant'), abs(9,'7alt',1,'altered','A','A2','dominant'), chordJazz('ii',1,'A','A2','predominant'), chordJazz('V',1,'A','A2','dominant')] : turnCell(p2,'A','A2');
        const A=[...cad1, ...ph2];
        const A2=A.map(x=>({...x,section:'A2',phrase:x.phrase.replace(/^A/,'A2')}));
        const B=[abs(5,'maj7',2,'lydian','B','B1','predominant'),abs(10,'7',2,'mixolydian','B','B1','dominant'),abs(3,'maj7',2,'lydian','B','B2','tonic'),abs(8,'7',2,'mixolydian','B','B2','dominant')];
        [0,3,3,3].forEach((k, ix) => { B[ix].kc = k; }); // IV dans la tonalité d'origine, puis modulation en bIII (V7 de bIII, I, IV7)
        const A3=A.map(x=>({...x,section:'A3',phrase:x.phrase.replace(/^A/,'A3')}));
        template=join(A,A2,B,A3);
        return template;
    },
    funk: (t) => {
        const { pick, abs, join } = t;
        let template = [];
        // 16 mesures : vamps de dominantes ; chaque section est choisie dans une petite bibliothèque, la fin retombe sur I7.
        const spec = (cellSpec, sec, phr) => cellSpec.map(([o,m,fn]) => abs(o,'7',m,'mixolydian',sec,phr,fn));
        const Aopts = [[[0,4,'tonic']], [[0,1,'tonic'],[5,1,'predominant'],[0,1,'tonic'],[10,1,'color']], [[0,3,'tonic'],[5,1,'predominant']], [[0,2,'tonic'],[3,1,'color'],[5,1,'predominant']]];
        const Bopts = [[[5,4,'predominant']], [[5,2,'predominant'],[10,2,'color']], [[5,1,'predominant'],[0,1,'tonic'],[5,1,'predominant'],[0,1,'tonic']]];
        const B2opts = [[[5,2,'predominant'],[0,2,'tonic']], [[5,2,'predominant'],[10,1,'color'],[0,1,'tonic']], [[5,1,'predominant'],[10,1,'color'],[0,2,'tonic']]];
        const fa = pick(Aopts);
        const okFB = Bopts.filter(c => c[0][0] !== fa[fa.length - 1][0]); // pas deux sections de suite sur le même accord
        const fb = pick(okFB.length ? okFB : Bopts);
        // le vamp de A revient ; s'il tient un seul accord, il s'ouvre sur ♭VII7 au retour
        const fa2 = fa.length === 1 ? [[0,2,'tonic'],[10,2,'color']] : fa;
        template = join(spec(fa,'A','A1'), spec(fb,'B','B1'), spec(fa2,'A2','A2'), spec(pick(B2opts),'B2','B2'));
        return template;
    },
    hardbop: (t) => {
        const { keyRoot, pick, abs, join, minorKey } = t;
        // Hard bop : 16 mesures A (8) + B (8), tirées d'une petite bibliothèque. Le style suit le mode choisi :
        //  - mode mineur : couleur la plus typique du hard bop — tonique m7, iiø-V7alt, ♭VI7, iv7-♭VII7, pont au relatif (♭III),
        //    ligne chromatique sur la tonique (m9 - m(maj7) - m7 - IV7) et vamp i - ♭VII7 ;
        //  - mode majeur : versant « soul jazz / gospel » — tonique 6 ou 7 bluesy, IV7 en balancement plagal, ii-V et VI7 altérés,
        //    pédale de dominante 7sus4.
        // Cellule : [décalage, accord, mesures, fonction, gamme ?, 2e moitié [décalage, accord, gamme] ?, basse ?]
        const SC = { '7': 'mixolydian', '9': 'mixolydian', 'm7': 'dorian', 'm9': 'dorian', 'm7b5': 'locrianSharp2', '7alt': 'altered',
            '7b9': 'phrygianDominant', 'maj7': 'ionian', '6': 'ionian', 'mmaj7': 'melodicMinor', 'dim7': 'wholeHalfDim', '7sus4': 'mixolydian' };
        const row = (spec, sec, phr) => spec.map(([off, c, m, fn, sc, sp, bass]) => {
            const it = abs(off, c, m, sc || ((minorKey && off === 0 && c === 'm7') ? t.minorTonicScale : SC[c]), sec, phr, fn);
            if (sp) it.split = { r: (keyRoot + sp[0] + 12) % 12, c: sp[1], s: sp[2] || SC[sp[1]] };
            if (Number.isInteger(bass)) it.bassRootIndex = (keyRoot + bass + 12) % 12;
            return it;
        });
        const iiV = [2, 'm7', 1, 'predominant', null, [7, '7']];
        const MAJ = [
            {   // gospel : balancement I - IV7, puis ii-V et VI7 altéré
                A: [[0, '6', 1, 'tonic'], [5, '7', 1, 'predominant'], [0, '6', 1, 'tonic'], [5, '7', 1, 'predominant'],
                    [0, '6', 1, 'tonic'], [9, '7alt', 1, 'secondaryDominant'], [2, 'm7', 1, 'predominant'], [7, '7', 1, 'dominant']],
                B: [[5, '7', 2, 'predominant'], [0, '6', 1, 'tonic'], [9, '7alt', 1, 'secondaryDominant'],
                    [2, 'm7', 1, 'predominant'], [7, '7alt', 1, 'dominant'], [0, '6', 1, 'tonic', null, [5, '7']], iiV]
            },
            {   // blues de 16 mesures : tonique et sous-dominante en septièmes, diminué de passage, I/5 et turnaround
                A: [[0, '7', 2, 'tonic'], [5, '7', 2, 'predominant'], [0, '7', 2, 'tonic'], iiV, [9, '7alt', 1, 'secondaryDominant']],
                B: [[5, '7', 2, 'predominant'], [6, 'dim7', 2, 'color'], [0, '7', 1, 'tonic', null, null, 7], [9, '7alt', 1, 'secondaryDominant'],
                    [2, 'm7', 1, 'predominant'], [7, '7alt', 1, 'dominant']]
            },
            {   // pédale de dominante (7sus4) qui se résout, puis turnaround iii-VI7-ii-V
                A: [[7, '7sus4', 2, 'dominant'], [7, '7alt', 2, 'dominant'], [0, '6', 2, 'tonic'], [9, '7alt', 2, 'secondaryDominant']],
                B: [iiV, [1, '7', 1, 'dominant', 'lydianDominant'], [0, '6', 2, 'tonic'],
                    [4, 'm7', 1, 'predominant', 'phrygian'], [9, '7alt', 1, 'secondaryDominant'], [2, 'm7', 1, 'predominant'], [7, '7alt', 1, 'dominant']]
            }
        ];
        const MIN = [
            {   // appel et réponse sur la tonique, iiø-V7alt, puis pont au relatif majeur
                A: [[0, 'm7', 2, 'tonic'], [2, 'm7b5', 1, 'predominant', null, [7, '7alt']], [0, 'm7', 1, 'tonic'],
                    [5, 'm7', 2, 'predominant'], [8, '7', 1, 'color', 'lydianDominant'], [7, '7alt', 1, 'dominant']],
                B: [[5, 'm7', 1, 'predominant'], [10, '7', 1, 'secondaryDominant'], [3, 'maj7', 2, 'color'],
                    [8, 'maj7', 1, 'predominant', 'lydian'], [2, 'm7b5', 1, 'predominant'], [7, '7alt', 2, 'dominant']]
            },
            {   // vamp i - ♭VII7, cadence ♭VI7 - V7alt ; pont iv7 - ♭VII7 vers ♭III
                A: [[0, 'm7', 2, 'tonic'], [10, '7', 2, 'color'], [8, '7', 1, 'color', 'lydianDominant'], [7, '7alt', 1, 'dominant'], [0, 'm7', 2, 'tonic']],
                B: [[5, 'm7', 2, 'predominant'], [10, '7', 2, 'secondaryDominant'], [3, 'maj7', 1, 'color'],
                    [8, '7', 1, 'color', 'lydianDominant'], [7, '7alt', 2, 'dominant']]
            },
            {   // ligne chromatique sur la tonique (m9 - m(maj7) - m7 - IV7), iiø-V7alt ; pont iv7 - ♭VII7 - ♭III, ♭VI, iiø-V
                A: [[0, 'm9', 1, 'tonic'], [0, 'mmaj7', 1, 'tonic'], [0, 'm7', 1, 'tonic'], [5, '7', 1, 'color'],
                    [2, 'm7b5', 1, 'predominant'], [7, '7alt', 1, 'dominant'], [0, 'm7', 2, 'tonic']],
                B: [[5, 'm7', 1, 'predominant'], [10, '7', 1, 'secondaryDominant'], [3, 'maj7', 2, 'color'],
                    [8, 'maj7', 1, 'predominant', 'lydian'], [2, 'm7b5', 1, 'predominant'], [7, '7alt', 2, 'dominant']]
            }
        ];
        const form = pick(minorKey ? MIN : MAJ);
        // Phrases : première moitié de chaque section (4 mesures) puis seconde moitié
        const build = (spec, sec, a, b) => { let acc = 0; return spec.flatMap(x => { const ph = acc >= 4 ? b : a; acc += x[2]; return row([x], sec, ph); }); };
        return join(build(form.A, 'A', 'A1', 'A2'), build(form.B, 'B', 'B1', 'B2'));
    },
    dixieland: (t) => {
        const { keyRoot, pick, abs, join, minorKey } = t;
        // Dixieland / jazz New Orleans, mesure à 2/4 (« cut time ») : 32 mesures de 2/4 (16 « grandes » mesures), un accord
        // pour deux mesures de 2/4 au moins. Vocabulaire d'avant le bebop : triades, septièmes de dominante, diminué de passage ;
        // pas de ii-V en m7 mais des chaînes de dominantes (« ragtime » : VI7 - II7 - V7 - I), I7 vers IV, IV - iv mineur - I.
        // Le style suit le mode choisi : en mineur, i - iv - V7, ♭VI7 - V7, I7 vers iv, passage au relatif (♭VII7 - ♭III).
        // Cellule : [décalage, accord, durée en « grandes » mesures (= 2 mesures de 2/4), fonction, basse ?]
        const row = (spec, sec, phr) => spec.map(([off, c, m, fn, bass]) => {
            const it = abs(off, c, m * 2, null, sec, phr, fn);
            if (Number.isInteger(bass)) it.bassRootIndex = (keyRoot + bass + 12) % 12;
            return it;
        });
        const I = (m) => [0, 'majTriad', m, 'tonic'], IV = (m) => [5, 'majTriad', m, 'predominant'], V7 = (m) => [7, '7', m, 'dominant'];
        const sec = (off, m) => [off, '7', m, 'secondaryDominant'];
        const i = (m) => [0, 'minTriad', m, 'tonic'], iv = (m) => [5, 'minTriad', m, 'predominant'];
        const MAJ = [
            // marche de parade : I tenu, V7, I7 vers IV, IV - iv mineur - I, cadence
            { A: [I(6), V7(2)], B: [I(1), sec(0, 1), IV(1), iv(1), I(1), V7(1), I(2)] },
            // chaîne « ragtime » : I - VI7 - II7 - V7
            { A: [I(2), sec(9, 2), sec(2, 2), V7(2)], B: [I(2), sec(9, 2), sec(2, 1), V7(1), I(2)] },
            // I - I7 - IV - ♯IV°7 - I/5, puis VI7 - II7 - V7
            { A: [I(1), sec(0, 1), IV(1), [6, 'dim7', 1, 'color'], [0, 'majTriad', 1, 'tonic', 7], sec(9, 1), sec(2, 1), V7(1)],
              B: [I(1), sec(0, 1), IV(1), iv(1), [0, 'majTriad', 1, 'tonic', 7], V7(1), I(2)] },
            // départ sur VI7 : longue chaîne de dominantes VI7 - II7 - V7 - I
            { A: [sec(9, 4), sec(2, 4)], B: [V7(4), I(2), V7(2)] }
        ];
        const MIN = [
            // i - iv - i, V7 - i, I7 vers iv
            { A: [i(2), iv(1), i(1), V7(2), i(2)], B: [i(1), sec(0, 1), iv(2), i(1), V7(1), i(2)] },
            // i tenu, iv - i, ♭VI7 - V7
            { A: [i(4), iv(2), i(2)], B: [[8, '7', 2, 'color'], V7(2), i(2), V7(2)] },
            // passage au relatif : ♭VII7 - ♭III, retour par iv - V7
            { A: [i(2), V7(2), i(4)], B: [[10, '7', 2, 'secondaryDominant'], [3, 'majTriad', 2, 'color'], iv(1), V7(1), i(2)] }
        ];
        const form = pick(minorKey ? MIN : MAJ);
        const half = (spec, a, b) => { let acc = 0; return spec.map(x => { const ph = acc >= 2 ? b : a; acc += x[2]; return [x, ph]; }); };
        const build = (spec, s, a, b) => half(spec, a, b).flatMap(([x, ph]) => row([x], s, ph));
        return join(build(form.A, 'A', 'A1', 'A2'), build(form.B, 'B', 'B1', 'B2'));
    },
    latin: (t) => {
        const { pick, abs, join } = t;
        let template = [];
        // 16 mesures : A (8), B (4), retour A' (4) ; chaque partie est choisie dans une petite bibliothèque.
        const LT = { i:[0,'m7','dorian'], iv:[5,'m7','dorian'], bVII7:[10,'7','mixolydian'], 'iiø':[2,'m7b5','locrianSharp2'], V7alt:[7,'7alt','altered'], IV7:[5,'7','mixolydian'], bII7:[1,'7','lydianDominant'] };
        const lt = (nm,m,sec,phr,fn) => { const [o,c,sc] = LT[nm]; return abs(o,c,m,sc,sec,phr,fn); };
        const aPre = pick([[['i',4]], [['i',2],['iv',2]], [['i',3],['iv',1]]]);
        const aEnd = pick([[['iiø',2],['V7alt',2]], [['iiø',1],['V7alt',3]]]);
        const bPre = pick([[['i',2]], [['i',1],['bVII7',1]]]);
        const bEnd = bPre[bPre.length - 1][0] === 'bVII7' ? [['IV7',2]] : pick([[['IV7',2]], [['bII7',2]]]); // bVII7 résout sur IV7
        template = join(
            aPre.map(([nm,m],ix) => lt(nm,m,'A','A1',ix === 0 ? 'tonic' : 'color')),
            aEnd.map(([nm,m]) => lt(nm,m,'A','A2',nm === 'iiø' ? 'predominant' : 'dominant')),
            bPre.map(([nm,m],ix) => lt(nm,m,'B','B1',ix === 0 ? 'tonic' : 'color')),
            bEnd.map(([nm,m]) => lt(nm,m,'B','B2','predominant')),
            aPre[0][1] === 4 ? [lt('i',4,'A2','A3','tonic')] : [lt('i',2,'A2','A3','tonic'), lt('iv',1,'A2','A3','color'), lt('i',1,'A2','A3','tonic')] // le début de A, résolu sur i
        );
        return template;
    },
    fusion: (t) => {
        const { pick, abs, join } = t;
        let template = [];
        // 16 mesures : A et B de quatre blocs de deux mesures (accords de couleur), schémas de fondamentales variés.
        const TYPES = [
            [['7sus4','dorian','tonic'],['maj7sharp11','lydian','color'],['7alt','altered','dominant'],['mmaj7','melodicMinor','color']],
            [['m11','dorian','tonic'],['maj7sharp11','lydian','color'],['7sus4','mixolydian','dominant'],['mmaj7','melodicMinor','color']],
            [['m9','dorian','tonic'],['7sus4','mixolydian','color'],['maj7sharp11','lydian','color'],['7alt','altered','dominant']]
        ];
        const ROOTS_A = [[0,3,6,1],[0,5,10,3],[0,10,8,7],[0,2,5,7]];
        const ROOTS_B = [[5,8,3,0],[5,10,3,0],[7,10,5,0],[3,8,10,0]];
        const ta = pick(TYPES), ra = pick(ROOTS_A), tb = pick(TYPES), rb = pick(ROOTS_B);
        template = join(
            ra.map((o,i) => abs(o,ta[i][0],2,ta[i][1],'A',i < 2 ? 'A1' : 'A2',ta[i][2])),
            rb.map((o,i) => abs(o,tb[i][0],2,tb[i][1],'B',i < 2 ? 'B1' : 'B2',tb[i][2]))
        );
        return template;
    },
    baroque: (t) => {
        const { chord, secondary, join } = t;
        let template = [];
        // 16 mesures AABB : séquences, dominantes secondaires et cadences.
        template = join(
            [chord('I',2,'A','A1','tonic'),chord('IV',1,'A','A1','predominant'),chord('ii',1,'A','A1','predominant'),secondary('V',1,'A','A2'),chord('V',1,'A','A2','dominant'),chord('I',2,'A','A2','tonic')],
            [chord('vi',1,'B','B1','predominant'),chord('ii',1,'B','B1','predominant'),secondary('V',1,'B','B2'),chord('V',1,'B','B2','dominant'),chord('I',2,'B','B2','tonic'),chord('IV',1,'B','B3','predominant'),chord('V',1,'B','B3','dominant')]
        );
        return template;
    },
    mozart: (t) => {
        const { chord, secondary, join, cadence } = t;
        let template = [];
        // 16 mesures AABB : antécédent, demi-cadence, conséquent, cadence parfaite.
        template = join(
            [chord('I',2,'A','A1','tonic'),chord('IV',1,'A','A1','predominant'),chord('V',1,'A','A1','dominant'),chord('V',2,'A','A2','dominant'),chord('I',2,'A','A2','tonic')],
            [chord('ii',1,'B','B1','predominant'),secondary('V',1,'B','B1'),chord('V',1,'B','B1','dominant'),chord('vi',2,'B','B2','predominant'),chord('ii',1,'B','B2','predominant'),chord('V',1,'B','B2','dominant'),chord('I',1,'B','B2','tonic')]
        );
        return template;
    },
    trad: (t) => {
        const { pick, chord, join } = t;
        let template = [];
        // 16 mesures A B, avec langage tonal simple et cadences lisibles (la forme se termine sur V, retour à I).
        const a1 = pick([[['I',2],['IV',2]], [['I',2],['vi',2]], [['I',2],['ii',2]]]);
        const a2 = pick([[['I',2],['V',2]], [['IV',2],['V',2]], [['ii',2],['V',2]]]);
        const b1 = pick([[['I',2],['vi',2]], [['vi',2],['IV',2]], [['I',2],['IV',2]]]); // après le V qui termine A : I ou vi
        const b2 = pick([[['ii',2],['V',2]], [['IV',2],['V',2]], [['vi',2],['V',2]]]);
        const fnOf = { I:'tonic', IV:'predominant', vi:'predominant', ii:'predominant', V:'dominant' };
        const mk = (sp, sec, phr) => sp.map(([d,m]) => chord(d,m,sec,phr,fnOf[d]));
        template = join(mk(a1,'A','A1'), mk(a2,'A','A2'), mk(b1,'B','B1'), mk(b2,'B','B2'));
        return template;
    },
    chansonsimple: (t) => {
        const { R, pick, abs, join, cadence } = t;
        let template = [];
        // « Chanson simple » : 16 mesures A A' B B', uniquement des triades (majeures et mineures), en majeur ou (en renouvellement) en mineur.
        // A finit sur V (demi-cadence), A' revient à I, B reste sur un accord de repos, B' conclut par la cadence V - I.
        const minor = !!(R && R() < 0.3);
        const M = (o, f, sc) => [o, 'majTriad', sc, f], m = (o, f, sc) => [o, 'minTriad', sc, f];
        const P = minor ? {
            i: m(0,'tonic','aeolian'), iv: m(5,'predominant','dorian'), V: M(7,'dominant','mixolydian'),
            III: M(3,'predominant','ionian'), VI: M(8,'predominant','lydian'), VII: M(10,'predominant','mixolydian')
        } : {
            I: M(0,'tonic','ionian'), IV: M(5,'predominant','lydian'), V: M(7,'dominant','mixolydian'),
            ii: m(2,'predominant','dorian'), iii: m(4,'predominant','phrygian'), vi: m(9,'predominant','aeolian')
        };
        const row = (spec, sec, phr) => spec.map(([nm, mm = 1]) => { const [o,c,sc,f] = P[nm]; return abs(o,c,mm,sc,sec,phr,f); });
        const L = minor ? {
            a1: [[['i',2],['iv',1],['V',1]], [['i',1],['VII',1],['VI',1],['V',1]], [['i',2],['VI',1],['V',1]], [['i',1],['iv',1],['i',1],['V',1]]],
            a2: [[['i',2],['iv',1],['i',1]], [['i',1],['III',1],['VII',1],['i',1]], [['i',1],['iv',1],['V',1],['i',1]], [['i',1],['VI',1],['iv',1],['i',1]]],
            b1: [[['III',2],['VII',2]], [['VI',2],['iv',2]], [['III',1],['VII',1],['VI',1],['iv',1]], [['VI',1],['VII',1],['III',2]]],
            b2: [[['iv',1],['V',1],['i',2]], [['VI',1],['V',1],['i',2]], [['VII',1],['III',1],['V',1],['i',1]], [['iv',2],['V',1],['i',1]]]
        } : {
            a1: [[['I',2],['IV',1],['V',1]], [['I',1],['vi',1],['IV',1],['V',1]], [['I',2],['vi',1],['V',1]], [['I',1],['IV',1],['I',1],['V',1]], [['I',1],['iii',1],['IV',1],['V',1]]],
            a2: [[['I',2],['IV',1],['I',1]], [['I',1],['vi',1],['IV',1],['I',1]], [['I',1],['IV',1],['V',1],['I',1]], [['I',1],['vi',1],['V',1],['I',1]], [['I',2],['V',1],['I',1]]],
            b1: [[['vi',2],['IV',2]], [['vi',1],['IV',1],['I',1],['IV',1]], [['IV',2],['I',2]], [['vi',1],['iii',1],['IV',2]], [['IV',1],['I',1],['vi',2]]],
            b2: [[['IV',1],['V',1],['I',2]], [['ii',1],['V',1],['I',2]], [['vi',1],['IV',1],['V',1],['I',1]], [['IV',2],['V',1],['I',1]]]
        };
        const b1 = pick(L.b1);
        const b2ok = L.b2.filter(c => c[0][0] !== b1[b1.length - 1][0]); // B' ne reprend pas l'accord où B s'arrête
        template = join(row(pick(L.a1),'A','A1'), row(pick(L.a2),'A','A2'), row(b1,'B','B1'), row(pick(b2ok.length ? b2ok : L.b2),'B','B2'));
        return template;
    },
    samba: (t) => {
        const { pick, join, cells, twinOf, okAfter } = t;
        let template = [];
        // Samba (2/4), 32 mesures : A A' en mineur (vamp i7 - IV7 ou ii° - V7alt), B dans le relatif majeur, A'' conclusif.
        // Chaque cellule fait 4 mesures ; une cellule qui finit sur V7alt est suivie d'une cellule qui commence sur i.
        const aOpts = [
            [['m7',0,2],['D',5,2]],
            [['m7',0],['hd',2],['alt',7],['m7',0]],
            [['m7',0,2],['hd',2],['alt',7]],
            [['m7',0],['m7',5],['D',10],['m7',0]]
        ];
        const bOpts = [
            [['maj7',3,2],['maj7',8,2]],
            [['maj7',3],['m7',5],['D',10],['maj7',3]],
            [['m7',5],['D',10],['maj7',3,2]]
        ];
        const rOpts = [
            [['hd',2],['alt',7],['m7',0,2]],
            [['m7',0],['hd',2],['alt',7],['m7',0]]
        ];
        const a1 = pick(aOpts);
        const A = join(cells(a1,'A','A1'), cells(pick(aOpts),'A','A2'));
        const B = join(cells(pick(bOpts),'B','B1'), cells(pick(bOpts),'B','B2'));
        const A3 = join(cells(a1,'A3','A3'), cells(pick(okAfter(a1, rOpts)),'A3','A4')); // même début que A, fin conclusive
        template = join(A, twinOf(A,'A2'), B, A3);
        return template;
    },
    afrosamba: afroSambaForm,
    choro: choroForm,
    partidoalto: partidoForm,
    baiao: baiaoForm,
    sambacancao: sambaCancaoForm,
    sambajazz: sambaJazzForm,
    // ============ Mexique ============
    sonjarocho: sonJarochoForm,
    huapango: huapangoForm,
    polkanortena: polkaNortenaForm,
    bolerotrio: boleroTrioForm,
    ranchera: rancheraForm,
    mariachi: mariachiForm,
    tango: (t) => {
        const { pick, abs, join } = t;
        let template = [];
        // Tango à danser (2/4), 32 mesures : A (16) en mineur, antécédent sur V7 puis conséquent sur i ; B (16) dans le
        // relatif majeur (III), qui revient à i par iv / ii° / V7 de V. Harmonie simple, cadences nettes, un accord par
        // mesure ou par deux mesures. Chaque cellule fait 4 mesures et part de l'accord que la précédente appelle.
        const row = (rows, sec, phr) => rows.map(([off, c, sc, fn, m = 1]) => abs(off, c, m, sc, sec, phr, fn));
        const i = (m = 1) => [0, 'minTriad', 'harmonicMinor', 'tonic', m];
        const iv = (m = 1) => [5, 'minTriad', 'dorian', 'predominant', m];
        const V = (m = 1) => [7, '7b9', 'phrygianDominant', 'dominant', m];
        const iio = (m = 1) => [2, 'm7b5', 'locrianSharp2', 'predominant', m];
        const bVI = (m = 1) => [8, 'majTriad', 'ionian', 'predominant', m];
        const III = (m = 1) => [3, 'majTriad', 'ionian', 'color', m];
        const bVII7 = (m = 1) => [10, '7', 'mixolydian', 'secondaryDominant', m];   // V7 de III
        const iiIII = (m = 1) => [5, 'm7', 'dorian', 'predominant', m];             // ii de III
        const V7V = (m = 1) => [2, '7', 'lydianDominant', 'secondaryDominant', m];  // V7 de V
        const T = [ [i(2), V(2)], [i(1), iv(1), V(2)], [i(2), iv(1), V(1)], [i(1), V(1), i(1), V(1)] ];      // part de i, finit sur V7
        const U = [ [i(1), iv(1), V(1), i(1)], [i(1), iio(1), V(1), i(1)], [i(2), V(1), i(1)], [i(1), bVI(1), V(1), i(1)] ]; // part de i, finit sur i
        const W1 = [ [III(2), bVII7(2)], [III(1), bVI(1), bVII7(2)], [III(1), bVII7(1), III(1), bVII7(1)] ];  // part de III, finit sur V7 de III
        const W2 = [ [III(1), bVI(1), bVII7(1), III(1)], [III(1), iiIII(1), bVII7(1), III(1)], [III(2), bVII7(1), III(1)] ]; // part de III, finit sur III
        const Z = [ [III(1), iv(1), V(1), i(1)], [III(1), V7V(1), V(1), i(1)], [III(1), iio(1), V(1), i(1)] ]; // part de III, revient à i
        const a = pick(T), u = pick(U), b = pick(W1); // A et B reviennent ; seule la fin de B change pour ramener i
        template = join(
            row(a,'A','A1'), row(u,'A','A2'), row(a,'A2','A3'), row(u,'A2','A4'),
            row(b,'B','B1'), row(pick(W2),'B','B2'), row(b,'B2','B3'), row(pick(Z),'B2','B4')
        );
        return template;
    },
    piazzolla: (t) => {
        const { pick, abs, join } = t;
        let template = [];
        // Piazzolla / nuevo tango (4/4), 16 mesures : tonique mineure colorée (m9, m11, m(maj7)), dominantes altérées,
        // basses descendantes (Cm - Bb7 - Abmaj7 - G7b9), puis contraste dans le relatif majeur (Ebmaj7, Abmaj7#11).
        // Antécédent (i -> V), conséquent (i -> i), B (III -> V7 de III), retour (III -> i).
        const row = (rows, sec, phr) => rows.map(([off, c, sc, fn, m = 1]) => abs(off, c, m, sc, sec, phr, fn));
        const i9 = (m = 1) => [0, 'm9', 'aeolian', 'tonic', m];
        const i11 = (m = 1) => [0, 'm11', 'aeolian', 'tonic', m];
        const iM7 = (m = 1) => [0, 'mmaj7', 'melodicMinor', 'tonic', m];
        const iT = (m = 1) => [0, 'minTriad', 'harmonicMinor', 'tonic', m];
        const iv7 = (m = 1) => [5, 'm7', 'dorian', 'predominant', m];
        const iio = (m = 1) => [2, 'm7b5', 'locrianSharp2', 'predominant', m];
        const V7a = (m = 1) => [7, '7alt', 'altered', 'dominant', m];
        const V7b = (m = 1) => [7, '7b9', 'phrygianDominant', 'dominant', m];
        const V7s = (m = 1) => [7, '7sus4', 'mixolydian', 'dominant', m];
        const bVI = (m = 1) => [8, 'maj7', 'lydian', 'predominant', m];
        const bVIs = (m = 1) => [8, 'maj7sharp11', 'lydian', 'predominant', m];
        const bVII7 = (m = 1) => [10, '7', 'mixolydian', 'color', m];
        const III7 = (m = 1) => [3, 'maj7', 'lydian', 'color', m];
        const V7III = (m = 1) => [10, '7', 'mixolydian', 'secondaryDominant', m];
        const V7IIIalt = (m = 1) => [10, '7alt', 'altered', 'secondaryDominant', m];
        const P = [ [i9(2), iv7(1), V7a(1)], [iT(1), bVII7(1), bVI(1), V7b(1)], [iM7(2), bVIs(1), V7a(1)], [i11(2), iio(1), V7b(1)] ];
        const C = [ [i9(1), iio(1), V7a(1), iM7(1)], [iT(1), iv7(1), V7b(1), i9(1)], [i11(1), bVIs(1), V7s(1), i9(1)] ];
        const B1 = [ [III7(1), bVIs(1), iv7(1), V7III(1)], [III7(2), iv7(1), V7IIIalt(1)] ];
        const B2 = [ [III7(1), iio(1), V7a(1), i9(1)], [III7(1), bVIs(1), V7b(1), iM7(1)] ];
        template = join(row(pick(P),'A','A1'), row(pick(C),'A','A2'), row(pick(B1),'B','B1'), row(pick(B2),'B','B2'));
        return template;
    },
    milongalyrique: (t) => {
        const { keyRoot, pick, abs, join } = t;
        let template = [];
        // Milonga lyrique (dans l'esprit d'« Oblivion »), 4/4, 32 mesures AABA en ré mineur : harmonie de chambre, douce
        // et nostalgique. Basse qui descend par degrés conjoints (Dm - Dm7/C - Bbmaj7 - A7b9), cliché chromatique
        // (Dm - DmM7 - Dm7 - Bø/D), pont dans le relatif majeur (Fmaj7, Bbmaj7#11, Gm7, C7), retour à la tonique.
        // Une cellule : [décalage, accord, gamme, fonction, mesures, basse]. Les accords sur basse (« / ») gardent la
        // note de basse d'origine : la contrebasse la joue, le piano arpège l'accord.
        const mrow = (rows, sec, phr) => rows.map(([off, c, sc, fn, m = 1, bs]) => {
            const it = abs(off, c, m, sc, sec, phr, fn);
            if (Number.isInteger(bs)) it.bassRootIndex = (keyRoot + bs + 12) % 12;
            return it;
        });
        const i7 = (m = 1) => [0, 'm7', 'aeolian', 'tonic', m];
        const i9 = (m = 1) => [0, 'm9', 'aeolian', 'tonic', m];
        const i7C = (m = 1) => [0, 'm7', 'aeolian', 'tonic', m, 10];         // Dm7/C
        const iM7 = (m = 1) => [0, 'mmaj7', 'melodicMinor', 'tonic', m];
        const viD = (m = 1) => [9, 'm7b5', 'locrianSharp2', 'predominant', m, 0];   // Bø/D
        const iio = (m = 1) => [2, 'm7b5', 'locrianSharp2', 'predominant', m];
        const iv7 = (m = 1) => [5, 'm7', 'dorian', 'predominant', m];
        const bVI = (m = 1) => [8, 'maj7', 'lydian', 'predominant', m];
        const bVIs = (m = 1) => [8, 'maj7sharp11', 'lydian', 'predominant', m];
        const V7b = (m = 1) => [7, '7b9', 'phrygianDominant', 'dominant', m];
        const V7a = (m = 1) => [7, '7alt', 'altered', 'dominant', m];
        const III7 = (m = 1) => [3, 'maj7', 'lydian', 'color', m];
        const III3 = (m = 1) => [3, 'maj7', 'lydian', 'color', m, 7];        // Fmaj7/A
        const V7III = (m = 1) => [10, '7', 'mixolydian', 'secondaryDominant', m];
        const V7IIIa = (m = 1) => [10, '7alt', 'altered', 'secondaryDominant', m];
        // Les deux premières mesures de la phrase A suivent le sens de la basse : T finit sur V (cas 1) ou sur Bø/D (cas 2) ;
        // la suite U commence en conséquence et finit toujours sur i.
        const AP = [
            { T: [i7(), i7C(), bVI(), V7b()],
              U: [ [i7(), iio(), V7b(), i9()], [i9(), iv7(), V7a(), i7()], [i7(), bVIs(), V7b(), iM7()] ] },
            { T: [i7(), iM7(), i7(), viD()],
              U: [ [iio(), V7b(), i9(2)], [iv7(), V7a(), i9(2)], [iio(), V7b(), i7(), i9()] ] }
        ];
        const W = [ [III7(), bVIs(), iv7(), V7III()], [III7(2), iv7(), V7IIIa()], [III7(), III3(), bVI(), V7III()] ];   // part de III, finit sur V7 de III
        const Z = [ [III7(), iio(), V7a(2)], [III7(), bVIs(), iio(), V7b()], [III7(), iv7(), V7b(2)] ];                // part de III, finit sur V7 : retour à i
        const ap = pick(AP);
        const Ta = ap.T, Ua = pick(ap.U), Uf = pick(ap.U);
        template = join(
            mrow(Ta, 'A', 'A1'), mrow(Ua, 'A', 'A2'),
            mrow(Ta, 'A2', 'A3'), mrow(Ua, 'A2', 'A4'),
            mrow(pick(W), 'B', 'B1'), mrow(pick(Z), 'B', 'B2'),
            mrow(Ta, 'A3', 'A5'), mrow(Uf, 'A3', 'A6')
        );
        return template;
    },
    // ============ Brass band ============
    brasshymn: (t) => {
        const { keyRoot, libOK, R, pick, join, cadence, cells } = t;
        let template = [];
        // Hymne / choral de brass band (4/4), 16 mesures : quatre phrases de quatre mesures (I -> V, I -> I, contraste
        // vi / dominantes secondaires -> V7, retour avec cadence plagale « Amen »). Majeur ; parfois mineur au renouvellement.
        const minor = !!(R && libOK && ![1, 3, 8].includes(keyRoot) && R() < 0.3); // pas de mineur dans une tonalité à six bémols
        if (!minor) {
            const P1 = [ [['M',0],['L',5],['M',0],['D',7]], [['M',0],['m',9],['L',5],['D',7]], [['M',0,2],['L',5],['D',7]], [['M',0],['m',4],['L',5],['D',7]] ];
            const P2 = [ [['M',0],['L',5],['D',7],['M',0]], [['M',0],['md',2],['D',7],['M',0]], [['M',0,2],['D',7],['M',0]], [['M',0],['D',0],['L',5],['M',0]] ];
            const P3 = [ [['m',9],['L',5],['md',2],['D',7]], [['D',4],['m',9],['D',2],['D',7]], [['L',5],['D',9],['md',2],['D',7]] ];
            const P4 = [ [['M',0],['D',7],['L',5],['M',0]], [['M',0],['L',5],['D',7],['M',0]], [['M',0,2],['L',5],['M',0]] ];
            template = join(cells(pick(P1),'A','A1'), cells(pick(P2),'A','A2'), cells(pick(P3),'B','B1'), cells(pick(P4),'B','B2'));
        } else {
            const P1 = [ [['m',0],['md',5],['m',0],['Dm',7]], [['m',0],['L',8],['md',5],['Dm',7]], [['m',0,2],['md',5],['Dm',7]] ];
            const P2 = [ [['m',0],['md',5],['Dm',7],['m',0]], [['m',0],['hd',2],['Dm',7],['m',0]], [['m',0,2],['Dm',7],['m',0]] ];
            const P3 = [ [['M',3],['D',10],['M',3],['Dm',7]], [['L',8],['D',10],['M',3],['Dm',7]] ];
            const P4 = [ [['m',0],['Dm',7],['md',5],['m',0]], [['m',0],['md',5],['Dm',7],['m',0]] ];
            template = join(cells(pick(P1),'A','A1'), cells(pick(P2),'A','A2'), cells(pick(P3),'B','B1'), cells(pick(P4),'B','B2'));
        }
        return template;
    },
    brasscantique: (t) => {
        const { pick, join, cells } = t;
        let template = [];
        // Cantique de brass band (3/4), 16 mesures, dans l'esprit d'« Amazing Grace » : tonique tenue sur deux mesures, IV,
        // retour à la tonique ; seconde moitié plus mobile (vi, ii, dominantes), conclusion plagale ou par le bVII (couleur
        // modale des airs traditionnels). Toujours majeur.
        const P1 = [ [['M',0,2],['L',5],['M',0]], [['M',0],['L',5],['M',0,2]], [['M',0,2],['L',5],['M',0]] ];
        const P2 = [ [['M',0],['L',5],['M',0],['D',7]], [['M',0,2],['L',5],['D',7]], [['M',0],['m',9],['L',5],['D',7]] ];
        const P3 = [ [['m',9],['L',5],['md',2],['D',7]], [['L',5,2],['md',2],['D',7]], [['M',0],['D',0],['L',5],['D',7]], [['L',5],['M',0],['md',2],['D',7]] ];
        const P4 = [ [['M',0],['L',5],['D',7],['M',0]], [['M',0],['M',10],['L',5],['M',0]], [['M',0,2],['L',5],['M',0]], [['M',0],['md',2],['D',7],['M',0]] ];
        template = join(cells(pick(P1),'A','A1'), cells(pick(P2),'A','A2'), cells(pick(P3),'B','B1'), cells(pick(P4),'B','B2'));
        return template;
    },
    // ============ Balkans ============
    balkan: (t) => {
        const { styleKey, pick, abs, join, cadence } = t;
        let template = [];
        // Balkans, mode mineur à seconde et sixte altérées : tonique mineure (mineur harmonique), dominante V7(b9) sur le phrygien
        // dominant (« hijaz »), cadence andalouse i - bVII - bVI - V, seconde bémol (bII) qui retombe sur i. Triades, un accord par
        // mesure, cellules de quatre mesures qui partent de l'accord que la précédente appelle.
        //  « balkan »   : kolo / čoček en 2/4, 32 mesures. A (16) en mineur ; B (16) dans le relatif majeur (III), qui revient à i.
        //  « balkan98 » : aksak 9/8 (2+2+2+3), 16 mesures. A (8) en mineur ; B (8) sur la tonique majeure « hijaz » (même tonique,
        //                 seconde mineure), qui retombe sur i.
        const row = (rows, sec, phr) => rows.map(([off, c, sc, fn, m = 1]) => abs(off, c, m, sc, sec, phr, fn));
        const i = (m = 1) => [0, 'minTriad', 'harmonicMinor', 'tonic', m];
        const iv = (m = 1) => [5, 'minTriad', 'dorian', 'predominant', m];
        const V = (m = 1) => [7, '7b9', 'phrygianDominant', 'dominant', m];
        const bII = (m = 1) => [1, 'majTriad', 'lydian', 'color', m];
        const bVII = (m = 1) => [10, 'majTriad', 'mixolydian', 'predominant', m];
        const bVI = (m = 1) => [8, 'majTriad', 'lydian', 'predominant', m];
        const T = [ [i(2), V(2)], [i(1), iv(1), V(2)], [i(1), bII(1), i(1), V(1)], [i(1), bVII(1), bVI(1), V(1)], [i(2), iv(1), V(1)], [i(1), V(1), i(1), V(1)] ];   // part de i, finit sur V
        const U = [ [i(1), iv(1), V(1), i(1)], [i(2), V(1), i(1)], [i(1), bII(1), V(1), i(1)], [i(1), bVII(1), V(1), i(1)], [i(1), V(1), bII(1), i(1)] ];            // part de i, finit sur i
        if (styleKey === 'balkan') {
            const iio = (m = 1) => [2, 'm7b5', 'locrianSharp2', 'predominant', m];
            const III = (m = 1) => [3, 'majTriad', 'ionian', 'color', m];
            const V7III = (m = 1) => [10, '7', 'mixolydian', 'secondaryDominant', m];   // V7 de III
            const V7V = (m = 1) => [2, '7', 'lydianDominant', 'secondaryDominant', m];   // V7 de V
            const W1 = [ [III(2), V7III(2)], [III(1), bVI(1), V7III(2)], [III(1), V7III(1), III(1), V7III(1)] ];             // part de III, finit sur V7 de III
            const W2 = [ [III(1), bVI(1), V7III(1), III(1)], [III(2), V7III(1), III(1)], [III(1), iv(1), V7III(1), III(1)] ]; // part de III, finit sur III
            const Z = [ [III(1), iv(1), V(1), i(1)], [III(1), V7V(1), V(1), i(1)], [III(1), iio(1), V(1), i(1)], [III(1), bII(1), V(1), i(1)] ]; // revient à i
            const a = pick(T), u = pick(U), b = pick(W1); // A et B reviennent ; seule la fin de B change pour ramener i
            template = join(
                row(a,'A','A1'), row(u,'A','A2'), row(a,'A2','A3'), row(u,'A2','A4'),
                row(b,'B','B1'), row(pick(W2),'B','B2'), row(b,'B2','B3'), row(pick(Z),'B2','B4')
            );
        } else {
            const HJ = (m = 1) => [0, 'majTriad', 'phrygianDominant', 'color', m];   // tonique majeure « hijaz » (ré mi♭ fa♯ sol la si♭ do)
            const H1 = [ [HJ(1), bII(1), HJ(1), V(1)], [HJ(2), iv(1), V(1)], [HJ(1), bII(1), V(2)] ];          // part de HJ, finit sur V
            const H2 = [ [HJ(1), bII(1), V(1), i(1)], [HJ(1), iv(1), V(1), i(1)], [HJ(2), V(1), i(1)] ];        // part de HJ, revient à i
            template = join(row(pick(T),'A','A1'), row(pick(U),'A','A2'), row(pick(H1),'B','B1'), row(pick(H2),'B','B2'));
        }
        return template;
    },
    // ============ Balkans : sevdah (ballade lente) ============
    balkansevdah: (t) => {
        const { pick, join } = t;
        const k = balkanKit(t);
        const { i, iv, V, bII, bVII, bVI, III, iio, V7III, sp, row } = k;
        // Ballade bosniaque (sevdalinka) en 4/4 lent, 16 mesures : A (8) en mineur, B (8) qui s'éclaire dans le relatif majeur (III) puis
        // revient à i. Cadence par la dominante V7(b9) (hijaz), iv ou bII pour la couleur, des mesures coupées en deux accords de temps en temps.
        const T = [ [i(2), iv(1), V(1)], [i(1), bVII(1), bVI(1), V(1)], [i(1, sp.iv), V(1), i(1, sp.iv), V(1)], [i(1), iv(1), V(2)], [i(2), bII(1), V(1)] ];                    // part de i, finit sur V
        const U = [ [i(1), iv(1), V(1), i(1)], [i(2), V(1), i(1)], [i(1), iv(1, sp.V), V(1), i(1)], [i(1), bII(1), V(1), i(1)], [i(1), bVII(1), V(1), i(1)] ];              // part de i, finit sur i
        const W = [ [III(2), V7III(2)], [III(1), bVI(1), V7III(2)], [III(1), iv(1), V7III(2)], [III(1, sp.iv), bVI(1), V7III(2)] ];                                          // part de III, finit sur V7 de III
        const Z = [ [III(1), iv(1), V(1), i(1)], [III(1), bII(1), V(1), i(1)], [III(1), iio(1), V(1), i(1)], [III(2), V(1), i(1)] ];                                         // revient à i
        return join(row(pick(T), 'A', 'A1'), row(pick(U), 'A', 'A2'), row(pick(W), 'B', 'B1'), row(pick(Z), 'B', 'B2'));
    },
    // ============ Balkans : tsifteteli / čoček (4/4) ============
    balkantsifte: (t) => {
        const { pick, join } = t;
        const k = balkanKit(t);
        const { i, iv, V, bII, bVII, bVI, HJ, sp, row } = k;
        // Tsifteteli / čoček de bal en 4/4 (darbuka « maqsum »), 16 mesures : A (8) en mineur (le va-et-vient i - bII - i, la cadence
        // andalouse, la dominante V7(b9) hijaz), B (8) sur la tonique majeure hijaz (même tonique, seconde mineure) qui retombe sur i.
        const T = [ [i(2), bII(1), V(1)], [i(1), bII(1), i(1), V(1)], [i(2), iv(1), V(1)], [i(1), bVII(1), bVI(1), V(1)], [i(1, sp.bII), i(1, sp.bII), iv(1), V(1)] ];       // part de i, finit sur V
        const U = [ [i(2), V(1), i(1)], [i(1), bII(1), V(1), i(1)], [i(1), iv(1), V(1), i(1)], [i(1, sp.bII), V(1), bII(1), i(1)] ];                                         // part de i, finit sur i
        const H1 = [ [HJ(1), bII(1), HJ(1), V(1)], [HJ(2), iv(1), V(1)], [HJ(1), bII(1), V(2)] ];                                                                            // part de HJ, finit sur V
        const H2 = [ [HJ(1), bII(1), V(1), i(1)], [HJ(1), iv(1), V(1), i(1)], [HJ(2), V(1), i(1)] ];                                                                          // part de HJ, revient à i
        return join(row(pick(T), 'A', 'A1'), row(pick(U), 'A', 'A2'), row(pick(H1), 'B', 'B1'), row(pick(H2), 'B', 'B2'));
    },
    // ============ Balkans : danses aksak (5/8, 7/8, 11/8) ============
    // Jouées par l'orchestre Balkans en temps inégaux (signatures aksak : voir AKSAK_METERS, grid/grid-format.js). Triades, dominante
    // V7(b9) sur le phrygien dominant (hijaz), un accord par mesure ou par deux mesures (ces mesures sont courtes), parfois deux.
    // Chaque cellule de quatre mesures part de l'accord que la précédente appelle.
    // Paiduško (5/8 : 2+3), danse bulgare et macédonienne : A (8) en mineur, B (8) qui s'éclaire dans le relatif majeur (III) puis revient à i.
    balkan58: (t) => {
        const { pick, join } = t;
        const { i, iv, V, bII, bVII, bVI, III, V7III, sp, row } = balkanKit(t);
        const T = [ [i(2), V(2)], [i(1), iv(1), V(2)], [i(1), bVII(1), i(1), V(1)], [i(1), bVII(1), bVI(1), V(1)], [i(1, sp.iv), V(1), i(1), V(1)] ];   // part de i, finit sur V
        const U = [ [i(1), iv(1), V(1), i(1)], [i(2), V(1), i(1)], [i(1), bII(1), V(1), i(1)], [i(1), bVII(1), V(1), i(1)] ];                         // part de i, finit sur i
        const W = [ [III(2), V7III(2)], [III(1), bVII(1), III(1), V7III(1)], [III(1), bVI(1), V7III(2)], [III(1), iv(1), V7III(2)] ];                  // part de III, finit sur V7 de III
        const Z = [ [III(1), iv(1), V(1), i(1)], [III(2), V(1), i(1)], [III(1), bVII(1), V(1), i(1)], [III(1), bII(1), V(1), i(1)] ];                  // revient à i
        return join(row(pick(T), 'A', 'A1'), row(pick(U), 'A', 'A2'), row(pick(W), 'B', 'B1'), row(pick(Z), 'B', 'B2'));
    },
    // Lesnoto / čamče (7/8 : 3+2+2, temps long en tête), chant dansé de Macédoine : A (8) en mineur (cadence andalouse, dominante hijaz),
    // B (8) qui descend le cycle des quintes du mineur (iv - bVII - III - bVI - ii° - V) avant de revenir à i.
    balkan78: (t) => {
        const { pick, join } = t;
        const { i, iv, V, bII, bVII, bVI, III, iio, sp, row } = balkanKit(t);
        const T = [ [i(2), iv(1), V(1)], [i(1), bVII(1), bVI(1), V(1)], [i(2), V(2)], [i(1), iv(1, sp.V), i(1), V(1)], [i(1), bII(1), i(1), V(1)] ];   // part de i, finit sur V
        const U = [ [i(1), iv(1), V(1), i(1)], [i(2), V(1), i(1)], [i(1), bVII(1), V(1), i(1)], [i(1, sp.iv), V(1), i(2)] ];                          // part de i, finit sur i
        const W = [ [iv(1), bVII(1), III(1), bVI(1)], [iv(2), bVII(1), III(1)], [iv(1), bVII(1), III(2)], [iv(1), i(1), iv(1), bVII(1)] ];            // part de iv (cycle des quintes)
        const Z = [ [iio(1), V(1), i(2)], [bVI(1), iio(1), V(1), i(1)], [iv(1), V(1), i(2)], [bVI(1), V(1), i(2)] ];                                  // revient à i
        return join(row(pick(T), 'A', 'A1'), row(pick(U), 'A', 'A2'), row(pick(W), 'B', 'B1'), row(pick(Z), 'B', 'B2'));
    },
    // Račenica (7/8 : 2+2+3, temps long à la fin), danse bulgare vive, en majeur avec la septième abaissée (bVII) des musiques de noce :
    // A (8) sur I et V7, B (8) sur la sous-dominante (IV) et le relatif mineur (vi), qui revient à I.
    balkan78r: (t) => {
        const { pick, join, abs } = t;
        const row = (rows, sec, phr) => rows.map(([off, c, sc, fn, m = 1]) => abs(off, c, m, sc, sec, phr, fn));
        const I = (m = 1) => [0, 'majTriad', 'ionian', 'tonic', m];
        const IV = (m = 1) => [5, 'majTriad', 'lydian', 'predominant', m];
        const V7 = (m = 1) => [7, '7', 'mixolydian', 'dominant', m];
        const bVII = (m = 1) => [10, 'majTriad', 'lydian', 'color', m];
        const vi = (m = 1) => [9, 'minTriad', 'aeolian', 'tonic', m];
        const ii = (m = 1) => [2, 'minTriad', 'dorian', 'predominant', m];
        const T = [ [I(2), V7(2)], [I(1), IV(1), V7(2)], [I(1), bVII(1), V7(2)], [I(1), bVII(1), I(1), V7(1)], [I(2), IV(1), V7(1)] ];   // part de I, finit sur V7
        const U = [ [I(1), IV(1), V7(1), I(1)], [I(2), V7(1), I(1)], [I(1), bVII(1), V7(1), I(1)], [IV(1), I(1), V7(1), I(1)] ];         // part de I, finit sur I
        const W = [ [IV(1), I(1), IV(1), V7(1)], [IV(2), I(1), V7(1)], [vi(1), IV(1), ii(1), V7(1)], [IV(1), bVII(1), IV(1), V7(1)], [vi(2), IV(1), V7(1)] ];   // sous-dominante, finit sur V7
        return join(row(pick(T), 'A', 'A1'), row(pick(U), 'A', 'A2'), row(pick(W), 'B', 'B1'), row(pick(U), 'B', 'B2'));
    },
    // Kopanica / gankino horo (11/8 : 2+2+3+2+2), danse bulgare : A (8) en mineur (va-et-vient i - bII, dominante hijaz), B (8) sur la
    // tonique majeure hijaz (même tonique, seconde mineure), qui retombe sur i.
    balkan118: (t) => {
        const { pick, join } = t;
        const { i, iv, V, bII, bVII, bVI, HJ, sp, row } = balkanKit(t);
        const T = [ [i(2), bII(1), V(1)], [i(1), bII(1), i(1), V(1)], [i(2), iv(1), V(1)], [i(1), bVII(1), bVI(1), V(1)], [i(1, sp.bII), iv(1), V(2)] ];   // part de i, finit sur V
        const U = [ [i(2), V(1), i(1)], [i(1), bII(1), V(1), i(1)], [i(1), iv(1), V(1), i(1)], [i(1, sp.bII), V(1), i(2)] ];                               // part de i, finit sur i
        const H1 = [ [HJ(1), bII(1), HJ(1), V(1)], [HJ(2), iv(1), V(1)], [HJ(1), bII(1), V(2)] ];                                                            // part de HJ, finit sur V
        const H2 = [ [HJ(1), bII(1), V(1), i(1)], [HJ(1), iv(1), V(1), i(1)], [HJ(2), V(1), i(1)] ];                                                          // part de HJ, revient à i
        return join(row(pick(T), 'A', 'A1'), row(pick(U), 'A', 'A2'), row(pick(H1), 'B', 'B1'), row(pick(H2), 'B', 'B2'));
    },
    // ============ Cumbia ============
    cumbia: (t) => {
        const { R, pick, join, cells } = t;
        // Cumbia colombienne (4/4, un accord par mesure ou par deux mesures), 16 mesures : A (8) puis B, le refrain (8). Harmonie de
        // la musique de bal : triades, dominante V7, quasiment jamais d'autres couleurs ; des boucles de deux ou quatre mesures qui
        // reviennent. La forme de référence est en majeur (I - IV - V7) ; une grille renouvelée est parfois en mineur (i - iv - V7,
        // ou la descente i - bVII - bVI - V7). Chaque cellule de quatre mesures part de l'accord que la précédente appelle : la
        // 1re se pose sur V7 (la question), la 2e revient à la tonique (la réponse).
        const minor = !!R && R() < 0.4;
        let A1, A2, B1, B2;
        if (!minor) {
            A1 = [ [['M',0,2],['D',7,2]], [['M',0],['M',5],['D',7,2]], [['M',0,2],['M',5],['D',7]], [['M',0],['D',7],['M',0],['D',7]] ];                 // I..V7
            A2 = [ [['M',0,2],['D',7],['M',0]], [['M',0],['M',5],['D',7],['M',0]], [['M',0,2],['M',5],['M',0]], [['M',0],['D',7],['M',0,2]] ];            // I..I
            B1 = [ [['M',5,2],['M',0],['D',7]], [['M',5],['M',0],['M',5],['D',7]], [['M',0],['m',9],['M',5],['D',7]], [['m',9,2],['M',5],['D',7]] ];     // IV..V7
            B2 = [ [['M',0,2],['D',7],['M',0]], [['M',5],['D',7],['M',0,2]], [['M',0],['M',5],['D',7],['M',0]] ];                                        // ..I
        } else {
            A1 = [ [['m',0,2],['Dm',7,2]], [['m',0],['m',5],['Dm',7,2]], [['m',0],['M',10],['M',8],['Dm',7]], [['m',0,2],['m',5],['Dm',7]] ];             // i..V7
            A2 = [ [['m',0,2],['Dm',7],['m',0]], [['m',0],['m',5],['Dm',7],['m',0]], [['m',0],['M',10],['Dm',7],['m',0]] ];                              // i..i
            B1 = [ [['m',5,2],['m',0],['Dm',7]], [['m',5],['m',0],['m',5],['Dm',7]], [['M',8],['M',10],['m',0],['Dm',7]], [['M',3,2],['M',10],['Dm',7]] ]; // iv..V7
            B2 = [ [['m',0,2],['Dm',7],['m',0]], [['m',5],['Dm',7],['m',0,2]], [['m',0],['M',10],['Dm',7],['m',0]] ];                                    // ..i
        }
        return join(cells(pick(A1),'A','A1'), cells(pick(A2),'A','A2'), cells(pick(B1),'B','B1'), cells(pick(B2),'B','B2'));
    },
    // ============ Afrique ============
    // Six musiques populaires africaines jouées par l'orchestre « Afrique » (rythmes af-…, voir band/africa-plan.js). Harmonie simple et
    // répétitive : un ou deux accords en boucle (afrobeat), cycles I - IV - V7 (highlife, rumba, soukous, benga, mbaqanga), triades et
    // dominante septième, souvent deux accords par mesure. Formes de 16 mesures (A puis B), tonique au début et à la fin.
    // Cellules : [accord, décalage, mesures, accord de la 2e moitié, décalage, basse] — voir africaRows.
    afrobeat: (t) => {
        const { pick, join } = t;
        // Afrobeat (Fela Kuti) : long vamp modal en dorien sur i7 et IV7 (Rém7 - Sol7), la section de cuivres amène ensuite iv7 - v7
        // ou les accords voisins bIII et bVII avant de revenir au vamp.
        const A1 = [ [['m7',0,4],['D',5,4]], [['m7',0,2],['D',5,2],['m7',0,2],['D',5,2]], [['m7',0,3],['M',10,1],['m7',0,3],['D',5,1]], [['m7',0,4],['m7',0,2],['D',5,2]] ];
        const B1 = [ [['m7',5,2],['m7',7,2]], [['D',5,2],['M',3,1],['M',10,1]], [['m7',7,2],['m7',5,2]], [['M',3,2],['D',5,2]] ];
        const B2 = [ [['D',5,2],['m7',0,2]], [['M',3,1],['M',10,1],['m7',0,2]], [['m7',5,1],['m7',7,1],['m7',0,2]], [['M',10,2],['m7',0,2]] ];
        return join(africaRows(t, pick(A1), 'A', 'A1'), africaRows(t, pick(B1), 'B', 'B1'), africaRows(t, pick(B2), 'B', 'B2'));
    },
    highlife: (t) => {
        const { pick, join } = t;
        // Highlife (Ghana) : cycles I - IV - V7 en carrures de quatre mesures, souvent deux accords par mesure (I|IV, I|V7) comme dans
        // les « guitar bands » ; le pont passe par le IV, le ii et le vi.
        const A1 = [ [['M',0],['M',5],['M',0],['D',7]], [['M',0,2],['M',5],['D',7]], [['M',0,1,'M',5],['M',0,1,'D',7],['M',0,1,'M',5],['D',7]], [['M',0],['m',9],['M',5],['D',7]] ];
        const A2 = [ [['M',0],['M',5],['D',7],['M',0]], [['M',0,1,'M',5],['M',0,1,'D',7],['M',0,1,'M',5],['D',7,1,'M',0]], [['M',5],['M',0],['D',7],['M',0]] ];
        const B1 = [ [['M',5],['M',0],['M',5],['D',7]], [['m',2],['D',7],['M',0],['D',7]], [['m',9],['m',2],['D',7,2]], [['M',5,1,'M',0],['M',5,1,'M',0],['m',2],['D',7]] ];
        const B2 = [ [['M',5],['D',7],['M',0,2]], [['M',5],['M',0],['D',7],['M',0]], [['m',2],['D',7],['M',0,1,'M',5],['M',0]] ];
        return join(africaRows(t, pick(A1),'A','A1'), africaRows(t, pick(A2),'A','A2'), africaRows(t, pick(B1),'B','B1'), africaRows(t, pick(B2),'B','B2'));
    },
    rumbacongo: (t) => {
        const { pick, join } = t;
        // Rumba congolaise (Franco, Tabu Ley) : la « chanson » sur I - V7 (parfois IV et ii), puis le « sebene », boucle instrumentale
        // de danse sur I - IV - V7 - IV, un ou deux accords par mesure.
        const A1 = [ [['M',0,2],['D',7,2]], [['M',0],['M',5],['D',7,2]], [['M',0],['D',7],['M',0],['D',7]] ];
        const A2 = [ [['M',0],['M',5],['D',7],['M',0]], [['M',0,2],['D',7],['M',0]], [['M',0],['m',2],['D',7],['M',0]] ];
        const B1 = [ [['M',0],['M',5],['D',7],['M',5]], [['M',0,1,'M',5],['D',7,1,'M',5],['M',0,1,'M',5],['D',7]], [['M',0],['M',5],['M',0],['D',7]] ];
        const B2 = [ [['M',0],['M',5],['D',7],['M',0]], [['M',0,1,'M',5],['D',7,1,'M',5],['M',0,1,'M',5],['D',7,1,'M',0]], [['M',5],['D',7],['M',0,2]] ];
        return join(africaRows(t, pick(A1),'A','A1'), africaRows(t, pick(A2),'A','A2'), africaRows(t, pick(B1),'B','B1'), africaRows(t, pick(B2),'B','B2'));
    },
    soukous: (t) => {
        const { pick, join } = t;
        // Soukous (sebene des années 80) : boucles I - IV - I - V7, I|IV - V7|IV en deux accords par mesure, tempo vif.
        const A1 = [ [['M',0],['M',5],['M',0],['D',7]], [['M',0,1,'M',5],['M',0,1,'M',5],['M',0,1,'D',7],['M',0,1,'D',7]], [['M',0],['m',9],['M',5],['D',7]] ];
        const A2 = [ [['M',0],['M',5],['D',7],['M',0]], [['M',0,1,'M',5],['D',7,1,'M',0],['M',0,1,'M',5],['D',7,1,'M',0]] ];
        const B1 = [ [['M',0,1,'M',5],['D',7,1,'M',5],['M',0,1,'M',5],['D',7,1,'M',5]], [['M',0],['M',5],['D',7],['M',5]], [['m',9],['M',5],['M',0],['D',7]] ];
        const B2 = [ [['M',0],['M',5],['D',7],['M',0]], [['M',0,1,'M',5],['D',7,1,'M',5],['M',0,1,'M',5],['D',7,1,'M',0]] ];
        return join(africaRows(t, pick(A1),'A','A1'), africaRows(t, pick(A2),'A','A2'), africaRows(t, pick(B1),'B','B1'), africaRows(t, pick(B2),'B','B2'));
    },
    benga: (t) => {
        const { pick, join } = t;
        // Benga (Kenya) : I - IV - V7 très répété, pendule I - V7, une mesure par accord ou deux accords par mesure.
        const A1 = [ [['M',0],['M',5],['M',0],['D',7]], [['M',0],['D',7],['M',0],['D',7]], [['M',0,1,'M',5],['D',7,1,'M',0],['M',0,1,'M',5],['D',7]] ];
        const A2 = [ [['M',0],['M',5],['D',7],['M',0]], [['M',0],['D',7],['M',5],['M',0]], [['M',5],['M',0],['D',7],['M',0]] ];
        const B1 = [ [['M',5],['M',0],['M',5],['D',7]], [['m',9],['M',5],['M',0],['D',7]], [['M',5,2],['D',7,2]] ];
        const B2 = [ [['M',5],['D',7],['M',0,2]], [['M',0],['M',5],['D',7],['M',0]] ];
        return join(africaRows(t, pick(A1),'A','A1'), africaRows(t, pick(A2),'A','A2'), africaRows(t, pick(B1),'B','B1'), africaRows(t, pick(B2),'B','B2'));
    },
    mbaqanga: (t) => {
        const { pick, join } = t;
        // Mbaqanga (Afrique du Sud) : le cycle I - IV - I/V - V7 (tonique sur sa quinte à la basse avant la dominante), sans fin.
        const A1 = [ [['M',0],['M',5],['M',0,1,null,null,7],['D',7]], [['M',0,1,'M',5],['M',0,1,'D',7],['M',0,1,'M',5],['M',0,1,'D',7]], [['M',0],['M',5],['D',7],['M',5]] ];
        const A2 = [ [['M',0],['M',5],['D',7],['M',0]], [['M',0,1,'M',5],['M',0,1,'D',7],['M',0,1,'M',5],['D',7,1,'M',0]], [['M',5],['M',0,1,null,null,7],['D',7],['M',0]] ];
        const B1 = [ [['M',5],['M',0],['M',5],['D',7]], [['M',5,1,'M',0],['M',5,1,'M',0],['M',5,1,'M',0],['D',7]], [['M',5],['M',0,1,null,null,7],['D',7],['M',5]] ];
        const B2 = [ [['M',5],['M',0,1,null,null,7],['D',7],['M',0]], [['M',5],['D',7],['M',0,2]] ];
        return join(africaRows(t, pick(A1),'A','A1'), africaRows(t, pick(A2),'A','A2'), africaRows(t, pick(B1),'B','B1'), africaRows(t, pick(B2),'B','B2'));
    },
    // ============ Rock ============
    // Sept styles rock, tous en triades et dominantes septièmes (les accords de puissance sont joués par la guitare ; aucune couleur de jazz).
    // Chaque forme est écrite en degrés absolus depuis la tonique : [nom d'accord du toolkit (M majeur, m mineur, D dominante 7, Dm dominante mineure), décalage en demi-tons, mesures].
    rockroll: (t) => {
        const { R, pick, join, cells } = t;
        // Rock'n'roll des années 50 : blues de 12 mesures aux dominantes septièmes (I7 - IV7 - V7), boogie de la guitare et du piano.
        // Trois lignes de quatre mesures, choisies chacune dans sa liste (la première de chaque liste donne la forme de référence) :
        //  - mesures 1-4 : I7 tenu, « quick change » au IV, ou IV en mesure 3 ;
        //  - mesures 5-8 : IV7 puis retour au I, ou I - VI7 en fin de ligne, qui part vers II7 - V7 (enchaînement ragtime du rock'n'roll) ;
        //  - mesures 9-12 : V - IV - I - V (tourneur), V tenu, fin posée sur I, ou ♭VI7 - V7 (tourneur chromatique).
        // Une grille renouvelée est parfois une forme « doo-wop » (I - vi - IV - V7, trois fois), l'autre visage du rock'n'roll de ces années-là.
        if (R && R() < 0.15) {
            const dw = [['M',0],['m',9],['M',5],['D',7]];
            return join(cells(dw,'A','A1'), cells(dw,'B','B1'), cells(dw,'C','C1'));
        }
        const L1 = [ [['D',0,4]], [['D',0],['D',5],['D',0,2]], [['D',0,2],['D',5],['D',0]] ];
        const L2 = [ [['D',5,2],['D',0,2]], [['D',5,2],['D',0],['D',9]], [['D',5],['D',5],['D',0],['D',0]] ];
        const L3 = [ [['D',7],['D',5],['D',0],['D',7]], [['D',7,2],['D',0],['D',7]], [['D',7],['D',5],['D',0,2]], [['D',8],['D',7],['D',0],['D',7]], [['D',7,2],['D',0,2]] ];
        const l2 = pick(L2);
        const l3 = l2[l2.length - 1][1] === 9 ? [['D',2],['D',7],['D',0],['D',7]] : pick(L3); // VI7 appelle II7 - V7
        return join(cells(pick(L1),'A','A1'), cells(l2,'B','B1'), cells(l3,'C','C1'));
    },
    rockclassic: (t) => {
        const { pick, join, cells } = t;
        // Rock classique (années 70) : couplet sur une boucle modale (I - bVII - IV, I - V - vi - IV…), refrain qui monte au IV puis au V.
        const A1 = [ [['M',0],['M',10],['M',5,2]], [['M',0,2],['M',10],['M',5]], [['M',0],['M',7],['m',9],['M',5]], [['M',0,2],['M',3],['M',5]] ];
        const A2 = [ [['M',0],['M',10],['M',5],['M',0]], [['M',0,2],['M',5],['M',0]], [['M',0],['M',7],['m',9],['M',5]], [['M',0],['M',5],['M',10],['M',5]] ];
        const B1 = [ [['M',5,2],['M',0,2]], [['M',5],['M',7],['M',0,2]], [['M',5],['M',0],['M',5],['M',7]], [['m',9],['M',5],['M',0],['M',7]] ];
        const B2 = [ [['M',5],['M',7],['M',0,2]], [['M',10],['M',5],['M',0,2]], [['M',5],['M',10],['M',7],['M',0]], [['M',5,2],['M',7],['M',0]] ];
        return join(cells(pick(A1),'A','A1'), cells(pick(A2),'A','A2'), cells(pick(B1),'B','B1'), cells(pick(B2),'B','B2'));
    },
    hardrock: (t) => {
        const { pick, join, cells } = t;
        // Hard rock / heavy : tonalité mineure (aeolien), riffs sur la tonique et descentes i - bVII - bVI - V, refrain bVI - bVII - i.
        const A1 = [ [['m',0,2],['M',10],['M',8]], [['m',0],['M',10],['M',8],['D',7]], [['m',0,2],['M',3],['M',10]], [['m',0],['M',8],['M',10],['m',0]] ];
        const A2 = [ [['m',0],['M',10],['M',8],['m',0]], [['m',0,2],['m',5],['M',10]], [['m',0],['M',3],['M',10],['m',0]], [['m',0,2],['M',8],['M',7]] ];
        const B1 = [ [['M',8],['M',10],['m',0,2]], [['M',8,2],['M',10,2]], [['M',3],['M',10],['M',8],['M',10]], [['m',5],['M',8],['M',10],['m',0]] ];
        const B2 = [ [['M',8],['M',10],['m',0],['D',7]], [['M',8],['M',10],['m',0,2]], [['m',5],['M',10],['m',0,2]], [['M',3],['M',8],['M',10],['m',0]] ];
        return join(cells(pick(A1),'A','A1'), cells(pick(A2),'A','A2'), cells(pick(B1),'B','B1'), cells(pick(B2),'B','B2'));
    },
    punk: (t) => {
        const { pick, join, cells } = t;
        // Punk / pop punk : boucles d'une mesure par accord, trois ou quatre accords en tout (I - V - vi - IV, I - IV - V), très rapides.
        const loops = [
            [['M',0],['M',7],['m',9],['M',5]], [['M',0],['M',5],['M',7],['M',5]], [['m',9],['M',5],['M',0],['M',7]],
            [['M',0],['M',5],['M',0],['M',7]], [['M',0],['m',9],['M',5],['M',7]], [['M',0],['M',0],['M',5],['M',7]]
        ];
        const ends = [ [['M',5],['M',7],['M',0,2]], [['M',7],['M',5],['M',0,2]], [['M',5],['M',5],['M',7],['M',0]] ];
        const a = pick(loops);
        const okB = loops.filter(l => l.join() !== a.join());
        const b = pick(okB.length ? okB : loops);
        return join(cells(a,'A','A1'), cells(a,'A','A2'), cells(b,'B','B1'), cells(pick(ends),'B','B2'));
    },
    rockballad: (t) => {
        const { pick, join, cells } = t;
        // Power ballad : deux mesures par accord au couplet (I - V - vi - IV), pré-refrain qui monte, refrain à l'unisson de tout le groupe.
        const A1 = [ [['M',0,2],['M',7,2]], [['M',0,2],['M',7,2]], [['M',0,2],['M',2,2]], [['M',0,2],['m',4,2]] ];
        const A2 = [ [['m',9,2],['M',5,2]], [['m',9,2],['M',5,2]], [['M',5,2],['M',0,2]], [['m',9,2],['m',2,2]] ];
        const B1 = [ [['M',5,2],['M',0,2]], [['M',5],['M',7],['m',9],['M',5]], [['m',9],['M',5],['M',0],['M',7]], [['M',5,2],['M',7,2]] ];
        const B2 = [ [['m',9],['M',5],['M',0],['M',7]], [['M',5],['M',7],['M',0,2]], [['m',9,2],['M',5],['M',7]], [['M',5],['M',0],['M',7,2]] ];
        return join(cells(pick(A1),'A','A1'), cells(pick(A2),'A','A2'), cells(pick(B1),'B','B1'), cells(pick(B2),'B','B2'));
    },
    bluesrock: (t) => {
        const { R, pick, join, cells } = t;
        // Blues rock : 12 mesures en shuffle, dominantes septièmes ; une grille renouvelée est parfois en mineur (i - iv - V7).
        // Trois lignes de quatre mesures, choisies chacune dans sa liste (la première de chaque liste donne la forme de référence).
        const minor = !!R && R() < 0.35;
        if (minor) {
            // Mineur : i - iv - i, puis V7 - iv - i ou ♭VI - V7 (tourneur du blues mineur) ; la ligne 2 peut finir sur ♭VI, qui mène au V7.
            const L1 = [ [['m',0,4]], [['m',0],['m',5],['m',0,2]], [['m',0,2],['m',5],['m',0]] ];
            const L2 = [ [['m',5,2],['m',0,2]], [['m',5,2],['m',0],['M',8]], [['m',5],['m',5],['m',0],['m',0]] ];
            const L3 = [ [['Dm',7],['m',5],['m',0],['Dm',7]], [['M',8],['Dm',7],['m',0,2]], [['M',8],['Dm',7],['m',0],['Dm',7]], [['Dm',7,2],['m',0,2]], [['Dm',7],['m',5],['m',0,2]] ];
            const l2 = pick(L2);
            const l3 = l2[l2.length - 1][1] === 8 ? pick(L3.filter(l => l[0][1] === 7)) : pick(L3); // après ♭VI, la ligne repart du V7
            return join(cells(pick(L1),'A','A1'), cells(l2,'B','B1'), cells(l3,'C','C1'));
        }
        // Majeur : I7 tenu ou « quick change » ; IV7 puis I7, ou I7 - VI7 qui mène à II7 - V7 ; V - IV - I - V, V tenu, IV - V, ou ♭VI7 - V7.
        const L1 = [ [['D',0,4]], [['D',0],['D',5],['D',0,2]], [['D',0,2],['D',5],['D',0]] ];
        const L2 = [ [['D',5,2],['D',0,2]], [['D',5,2],['D',0],['D',9]], [['D',5],['D',5],['D',0],['D',0]] ];
        const L3 = [ [['D',7],['D',5],['D',0],['D',7]], [['D',7],['D',5],['D',0,2]], [['D',7,2],['D',0],['D',7]], [['D',8],['D',7],['D',0],['D',7]], [['D',5],['D',7],['D',0],['D',7]] ];
        const l2 = pick(L2);
        const l3 = l2[l2.length - 1][1] === 9 ? [['D',2],['D',7],['D',0],['D',7]] : pick(L3);
        return join(cells(pick(L1),'A','A1'), cells(l2,'B','B1'), cells(l3,'C','C1'));
    },
    indierock: (t) => {
        const { pick, join, cells } = t;
        // Indie / britpop : accords ouverts qui sonnent (I - iii - IV - iv, vi - I - V - IV, I - V - IV), refrain en arpèges puis ouvert.
        const A1 = [ [['M',0],['m',4],['M',5],['m',5]], [['m',9],['M',0],['M',7],['M',5]], [['M',0],['M',7],['M',5,2]], [['M',0,2],['M',5,2]] ];
        const A2 = [ [['M',0],['m',4],['M',5],['M',7]], [['m',9],['M',0],['M',7],['M',5]], [['M',0],['m',9],['M',5],['M',5]], [['M',0,2],['M',7],['M',5]] ];
        const B1 = [ [['M',5],['M',0],['M',7],['m',9]], [['M',5,2],['M',0,2]], [['m',9],['M',5],['M',0],['M',7]], [['M',5],['M',7],['m',9],['M',5]] ];
        const B2 = [ [['M',5],['M',7],['M',0,2]], [['M',5],['m',5],['M',0,2]], [['m',9],['M',5],['M',7],['M',0]], [['M',5,2],['M',7],['M',0]] ];
        return join(cells(pick(A1),'A','A1'), cells(pick(A2),'A','A2'), cells(pick(B1),'B','B1'), cells(pick(B2),'B','B2'));
    },
    // ============ Flamenco ============
    // ============ Jazz manouche ============
    manouche: (t) => manoucheForm(t),
    valsemanouche: (t) => valseManoucheForm(t),
    flamencosolea: (t) => flamencoForm(t, 'solea'),
    flamencobulerias: (t) => flamencoForm(t, 'bulerias'),
    flamencotangos: (t) => flamencoForm(t, 'tangos'),
    // ============ Musique classique : époques ============
    renaissance: renaissanceForm,
    chaconne: chaconneForm,
    nocturne: nocturneForm,
    romantique: romanticForm,
    impressionnisme: impressionForm,
    gymnopedie: gymnopedieForm,
    neoclassique: neoclassicForm,
    minimalisme: minimalForm,
};

STYLE_BUILDERS.blues128 = STYLE_BUILDERS.blues;
STYLE_BUILDERS.ballad128 = STYLE_BUILDERS.ballad;
STYLE_BUILDERS.balkan98 = STYLE_BUILDERS.balkan;

// Modèle d'un style : sa forme de référence (R = null) ou une proposition renouvelée (R = générateur aléatoire).
// Un style inconnu donne quatre mesures de tonique.
function buildStyleTemplate(styleKey, ctx) {
    const t = makeStyleToolkit({ ...ctx, styleKey });
    const builder = STYLE_BUILDERS[styleKey];
    let template = builder ? builder(t) : [t.chord('I', 4, 'A', 'A1', 'tonic')];
    // Jazz tonal ou style classique en degrés, en mode mineur : la grille majeure est transposée dans la tonalité mineure (fonctions conservées, dominantes gardées)
    if (t.minorKey && !t.minorNative) template = minorizeJazz(template, t.keyRoot, t.minorTonicScale, { classic: t.classicTonal });
    // Styles à ponts modulants : tout bloc sans tonalité explicite est dans la tonalité d'origine (kc = 0).
    if (template.some(x => Number.isInteger(x.kc))) template.forEach(x => { if (!Number.isInteger(x.kc)) x.kc = 0; });
    // Styles classiques et traditionnels : triades, sauf les dominantes
    if (SB_THEORY.TRIAD_STYLES.includes(styleKey)) template.forEach(item => { if (item.split) item.split = { ...item.split }; SB_THEORY.triadizeItem(item); });
    return template.map(item => ({ ...item }));
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { STYLE_BUILDERS, buildStyleTemplate };
}
