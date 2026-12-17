// Tests de la lecture sécurisée des grilles et réglages importés (grid/grid-format.js). Lancer : node --test
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const F = require('./grid-format.js');
const T = require('../theory.js');

const step = (over = {}) => ({ rootIndex: 2, chordId: 'm7', scaleId: 'dorian', measures: 1, ...over });

describe('sanitizeImportedGrid : refus', () => {
    test('pas un tableau, vide ou trop long → null', () => {
        for (const bad of [null, undefined, {}, 'x', 5, [], Array.from({ length: 513 }, () => step())]) assert.equal(F.sanitizeImportedGrid(bad), null);
    });
    test('grille longue (morceau écrit en entier) : 91 blocs acceptés, 512 au plus', () => {
        assert.equal(F.sanitizeImportedGrid(Array.from({ length: 91 }, () => step())).length, 91);
        assert.equal(F.sanitizeImportedGrid(Array.from({ length: 512 }, () => step())).length, 512);
        assert.equal(F.sanitizeImportedGrid(Array.from({ length: 64 }, () => step())).length, 64);
    });
    test('un seul bloc invalide rejette toute la grille', () => {
        assert.equal(F.sanitizeImportedGrid([step(), null]), null);
        assert.equal(F.sanitizeImportedGrid([step(), 5]), null);
        assert.equal(F.sanitizeImportedGrid([step(), step({ chordId: 'inconnu' })]), null);
    });
    test('fondamentale hors 0-11 ou non entière', () => {
        for (const rootIndex of [-1, 12, 3.5, 'x', undefined, NaN]) assert.equal(F.sanitizeImportedGrid([step({ rootIndex })]), null, String(rootIndex));
    });
    test('mesures hors 1-16 ou non entières', () => {
        for (const measures of [0, 17, 1.5, 'x', undefined, -2]) assert.equal(F.sanitizeImportedGrid([step({ measures })]), null, String(measures));
    });
    test('accord inconnu ou non textuel', () => {
        for (const chordId of ['nope', 42, null, undefined]) assert.equal(F.sanitizeImportedGrid([step({ chordId })]), null);
    });
    test('second accord invalide → toute la grille refusée', () => {
        assert.equal(F.sanitizeImportedGrid([step({ split: { rootIndex: 99, chordId: '7' } })]), null);
        assert.equal(F.sanitizeImportedGrid([step({ split: { rootIndex: 7, chordId: 'nope' } })]), null);
    });
});

describe('sanitizeImportedGrid : valeurs conservées ou corrigées', () => {
    test('nombres écrits en texte acceptés', () => {
        const [s] = F.sanitizeImportedGrid([step({ rootIndex: '5', measures: '2' })]);
        assert.deepEqual([s.rootIndex, s.measures], [5, 2]);
    });
    test('gamme inconnue → première gamme de l’accord', () => {
        for (const scaleId of ['???', null, 5, undefined]) {
            const [s] = F.sanitizeImportedGrid([step({ scaleId })]);
            assert.equal(s.scaleId, T.lookupChord('m7').scales[0].id);
        }
    });
    test('gamme connue conservée', () => {
        assert.equal(F.sanitizeImportedGrid([step({ scaleId: 'aeolian' })])[0].scaleId, 'aeolian');
    });
    test('champs inconnus supprimés', () => {
        const [s] = F.sanitizeImportedGrid([step({ evil: '<script>', __proto__x: 1 })]);
        assert.deepEqual(Object.keys(s).sort(), ['chordId', 'measures', 'rootIndex', 'scaleId']);
    });
    test('basse : 0-11 seulement', () => {
        assert.equal(F.sanitizeImportedGrid([step({ bassRootIndex: 7 })])[0].bassRootIndex, 7);
        assert.equal(F.sanitizeImportedGrid([step({ bassRootIndex: 0 })])[0].bassRootIndex, 0);
        for (const b of [12, -1, null, undefined, 'x', 2.5]) assert.equal('bassRootIndex' in F.sanitizeImportedGrid([step({ bassRootIndex: b })])[0], false, String(b));
    });
    test('textes tronqués : section et phrase 80 caractères, fnLabel 24', () => {
        const [s] = F.sanitizeImportedGrid([step({ section: 'x'.repeat(200), phrase: 'p'.repeat(200), harmonicFunction: 'h'.repeat(200), fnLabel: 'f'.repeat(50) })]);
        assert.equal(s.section.length, 80);
        assert.equal(s.phrase.length, 80);
        assert.equal(s.harmonicFunction.length, 80);
        assert.equal(s.fnLabel.length, 24);
    });
    test('textes non textuels ignorés', () => {
        const [s] = F.sanitizeImportedGrid([step({ section: 5, phrase: {}, fnLabel: '' })]);
        assert.deepEqual(Object.keys(s).sort(), ['chordId', 'measures', 'rootIndex', 'scaleId']);
    });
    test('modKey : { root 0-11, minor }', () => {
        assert.deepEqual(F.sanitizeImportedGrid([step({ modKey: { root: 5, minor: true, x: 1 } })])[0].modKey, { root: 5, minor: true });
        assert.deepEqual(F.sanitizeImportedGrid([step({ modKey: { root: 5, minor: 'oui' } })])[0].modKey, { root: 5, minor: false });
        for (const mk of [{ root: 12 }, { root: -1 }, 'k', null]) assert.equal('modKey' in F.sanitizeImportedGrid([step({ modKey: mk })])[0], false);
    });
});

describe('sanitizeImportedGrid : second accord, reprises, parties', () => {
    test('second accord valide conservé avec ses champs', () => {
        const [s] = F.sanitizeImportedGrid([step({ split: { rootIndex: 7, chordId: '7', scaleId: 'mixolydian', bassRootIndex: 2, fnLabel: 'V', modKey: { root: 1 } } })]);
        assert.deepEqual(s.split, { rootIndex: 7, chordId: '7', scaleId: 'mixolydian', bassRootIndex: 2, fnLabel: 'V', modKey: { root: 1, minor: false } });
    });
    test('second accord ignoré si le bloc dure plus d’une mesure', () => {
        const [s] = F.sanitizeImportedGrid([step({ measures: 2, split: { rootIndex: 7, chordId: '7' } })]);
        assert.equal('split' in s, false);
    });
    test('gamme du second accord par défaut', () => {
        const [s] = F.sanitizeImportedGrid([step({ split: { rootIndex: 7, chordId: '7' } })]);
        assert.equal(s.split.scaleId, T.lookupChord('7').scales[0].id);
    });
    test('signes de reprise : repeatStart true seulement, repeatEnd 2-4, volta 1-2', () => {
        const [s] = F.sanitizeImportedGrid([step({ repeatStart: true, repeatEnd: 3, volta: 2 })]);
        assert.deepEqual([s.repeatStart, s.repeatEnd, s.volta], [true, 3, 2]);
        const [t] = F.sanitizeImportedGrid([step({ repeatStart: 'true', repeatEnd: 5, volta: 3 })]);
        assert.equal('repeatStart' in t || 'repeatEnd' in t || 'volta' in t, false);
        assert.equal('repeatEnd' in F.sanitizeImportedGrid([step({ repeatEnd: 1 })])[0], false);
    });
    test('indication Droit / Swing : seulement straight ou swing', () => {
        assert.equal(F.sanitizeImportedGrid([step({ feel: 'straight' })])[0].feel, 'straight');
        assert.equal(F.sanitizeImportedGrid([step({ feel: 'swing' })])[0].feel, 'swing');
        assert.equal('feel' in F.sanitizeImportedGrid([step({ feel: 'shuffle' })])[0], false);
    });
    test('indication de tempo : entier 30 à 300 ou « base »', () => {
        assert.equal(F.sanitizeImportedGrid([step({ tempo: 90 })])[0].tempo, 90);
        assert.equal(F.sanitizeImportedGrid([step({ tempo: 'base' })])[0].tempo, 'base');
        assert.equal('tempo' in F.sanitizeImportedGrid([step({ tempo: 12 })])[0], false);
        assert.equal('tempo' in F.sanitizeImportedGrid([step({ tempo: '90' })])[0], false);
    });
    test('indications par passage : passages 1 à 4, valeurs contrôlées', () => {
        const [s1] = F.sanitizeImportedGrid([step({ byPass: { 1: { feel: 'straight', tempo: 80 }, 2: { feel: 'x', tempo: 900 }, 7: { feel: 'swing' } } })]);
        assert.deepEqual(s1.byPass, { 1: { feel: 'straight', tempo: 80 } });
        assert.equal('byPass' in F.sanitizeImportedGrid([step({ byPass: [1] })])[0], false);
    });
    test('repères de partie : liste proposée, lettre A-Z ou nom libre', () => {
        for (const p of ['A', 'in', "B'", 'out', 'Z', 'Couplet', 'Refrain 2', 'A1', 'Pont (solo)']) assert.equal(F.sanitizeImportedGrid([step({ partStart: p })])[0].partStart, p);
        for (const p of ['', '   ', 5, null, {}, '\n\t']) assert.equal('partStart' in F.sanitizeImportedGrid([step({ partStart: p })])[0], false, String(p));
        assert.equal(F.PART_LABELS.length, 16);
    });
    test('nom libre : espaces resserrés, caractères de contrôle retirés, 24 caractères au plus', () => {
        assert.equal(F.cleanPartLabel('  Grand   refrain\n final '), 'Grand refrain final');
        assert.equal(F.cleanPartLabel('x'.repeat(40)).length, F.PART_FREE_MAX);
        assert.equal(F.cleanPartLabel(42), '');
        assert.equal(F.sanitizeImportedGrid([step({ partStart: '  Couplet  ' })])[0].partStart, 'Couplet');
        assert.ok(F.isPartLabel('Sebene'));
        assert.ok(!F.isPartLabel(' Sebene'));      // pas encore au propre
        assert.ok(!F.isPartLabel(''));
    });
    test('idempotent : une grille déjà propre ne change pas', () => {
        const grid = [step({ repeatStart: true, bassRootIndex: 7, section: 'A' }), step({ measures: 1, split: { rootIndex: 7, chordId: '7', scaleId: 'mixolydian' }, repeatEnd: 2 })];
        const once = F.sanitizeImportedGrid(grid);
        assert.deepEqual(F.sanitizeImportedGrid(once), once);
    });
});

describe('sanitizeImportedSettings : swing', () => {
    test('le swing de l\'orchestration est conservé et borné ; absent ou invalide = Auto', () => {
        assert.equal(F.sanitizeImportedSettings({ orchestration: { style: 'swing', swing: 0.62 } }).orchestration.swing, 0.62);
        assert.equal(F.sanitizeImportedSettings({ orchestration: { swing: 0.2 } }).orchestration.swing, 0.5);
        assert.equal(F.sanitizeImportedSettings({ orchestration: { swing: 3 } }).orchestration.swing, 0.75);
        for (const bad of [undefined, null, '', 'x']) assert.ok(!('swing' in F.sanitizeImportedSettings({ orchestration: { swing: bad } }).orchestration));
        assert.ok(!('swing' in F.sanitizeImportedSettings({ orchestration: { style: 'swing' } }).orchestration));
    });
});

describe('sanitizeImportedSettings', () => {
    test('entrées invalides → objet vide', () => {
        for (const bad of [null, undefined, 5, 'x', []]) assert.deepEqual(F.sanitizeImportedSettings(bad), {});
    });
    test('tonalité 0-11, mode connu, orthographe valide', () => {
        assert.deepEqual(F.sanitizeImportedSettings({ key: 7, quality: 'dorian', spell: 'sssss' }), { key: 7, quality: 'dorian', spell: 'sssss' });
        assert.deepEqual(F.sanitizeImportedSettings({ key: 12, quality: 'bad', spell: 'nope' }), {});
    });
    test('tempo borné à 50-220 et arrondi', () => {
        assert.equal(F.sanitizeImportedSettings({ bpm: 10 }).bpm, 50);
        assert.equal(F.sanitizeImportedSettings({ bpm: 999 }).bpm, 220);
        assert.equal(F.sanitizeImportedSettings({ bpm: 120.6 }).bpm, 121);
        assert.equal(F.sanitizeImportedSettings({ bpm: '130' }).bpm, 130);
        assert.equal('bpm' in F.sanitizeImportedSettings({ bpm: 'x' }), false);
    });
    test('signature : valeurs reconnues seulement (anciens fichiers : 2, 3, 4)', () => {
        for (const [v, k] of [['3/4', '3/4'], ['12/8', '12/8'], [3, '3/4'], ['4', '4/4'], [' 6/8 ', '6/8']]) assert.equal(F.sanitizeImportedSettings({ timeSignature: v }).timeSignature, k, String(v));
        for (const v of ['13/8', '7/4', 'x', 99, true, {}]) assert.equal('timeSignature' in F.sanitizeImportedSettings({ timeSignature: v }), false, String(v));
    });
    test('orchestre : style connu, rythme imposé, volumes et reverb bornés à 0-1', () => {
        const { orchestration: o } = F.sanitizeImportedSettings({ orchestration: { style: 'pop', groove: 'samba', volumes: { piano: 2, bass: -1, drums: 0.5, violin: 'x', guitar: null }, reverb: 0.4 } });
        assert.equal(o.style, 'pop');
        assert.equal(o.groove, 'samba');
        assert.deepEqual(o.volumes, { piano: 1, bass: 0, drums: 0.5 });
        assert.equal(o.reverb, 0.4);
    });
    test('anciens fichiers : mode « arpeges » → style classique', () => {
        assert.equal(F.sanitizeImportedSettings({ orchestration: { mode: 'arpeges', style: 'swing' } }).orchestration.style, 'classic');
    });
    test('le style Guitare est reconnu à l\'import', () => {
        assert.equal(F.sanitizeImportedSettings({ orchestration: { style: 'guitar' } }).orchestration.style, 'guitar');
    });
    test('anciens fichiers : Brasil + rythme afro → style Cuba', () => {
        assert.equal(F.sanitizeImportedSettings({ orchestration: { style: 'latin', groove: 'afro' } }).orchestration.style, 'cuba');
    });
    test('style ou rythme inconnus ignorés', () => {
        assert.deepEqual(F.sanitizeImportedSettings({ orchestration: { style: 'bad', groove: 'x' } }).orchestration, {});
    });
    test('tous les rythmes imposés par un style sont acceptés', () => {
        assert.ok(F.IMPORT_GROOVES.includes('bk-sevdah') && F.IMPORT_GROOVES.includes('bk-tsifte'));
        // les trois palos de l'orchestre Flamenco (choisis dans la fenêtre Orchestre) survivent à la sauvegarde et à l'import
        ['f-solea', 'f-bulerias', 'f-tangos'].forEach(g => assert.ok(F.IMPORT_GROOVES.includes(g), g));
        for (const g of F.IMPORT_GROOVES) assert.equal(F.sanitizeImportedSettings({ orchestration: { style: 'brass', groove: g } }).orchestration.groove, g);
    });
});

describe('unpackSavedEntry et parseMeter', () => {
    test('anciennes sauvegardes (simple tableau) et nouvelles { grid, settings }', () => {
        assert.deepEqual(F.unpackSavedEntry([1, 2]), { grid: [1, 2], settings: null });
        assert.deepEqual(F.unpackSavedEntry({ grid: [1], settings: { key: 3 } }), { grid: [1], settings: { key: 3 } });
        assert.deepEqual(F.unpackSavedEntry({ grid: [1] }), { grid: [1], settings: null });
    });
    test('entrées invalides → null', () => {
        for (const bad of [null, undefined, 'x', 5, {}, { grid: 5 }]) assert.equal(F.unpackSavedEntry(bad), null);
    });
    test('parseMeter : signatures connues, anciens nombres, repli sur 4/4', () => {
        assert.deepEqual(F.parseMeter('6/8'), { key: '6/8', bpb: 2, ternary: true, groups: null });
        assert.deepEqual(F.parseMeter('12/8'), { key: '12/8', bpb: 4, ternary: true, groups: null });
        assert.deepEqual(F.parseMeter(3), { key: '3/4', bpb: 3, ternary: false, groups: null });
        assert.deepEqual(F.parseMeter('13/8'), { key: '4/4', bpb: 4, ternary: false, groups: null });
        assert.deepEqual(F.parseMeter(undefined), { key: '4/4', bpb: 4, ternary: false, groups: null });
    });
});

describe('mesures aksak (5/8, 7/8, 11/8)', () => {
    test('parseMeter : groupes de croches, un temps par groupe', () => {
        assert.deepEqual(F.parseMeter('5/8'), { key: '5/8', bpb: 2, ternary: false, groups: [2, 3] });
        assert.deepEqual(F.parseMeter('7/8'), { key: '7/8', bpb: 3, ternary: false, groups: [3, 2, 2] });
        assert.deepEqual(F.parseMeter('7/8b'), { key: '7/8b', bpb: 3, ternary: false, groups: [2, 2, 3] });
        assert.deepEqual(F.parseMeter(' 11/8 '), { key: '11/8', bpb: 5, ternary: false, groups: [2, 2, 3, 2, 2] });
    });
    test('table cohérente : le proxy dure autant que la mesure, les coupures tombent au même endroit', () => {
        for (const [k, a] of Object.entries(F.AKSAK_METERS)) {
            const sum = (l) => l.reduce((x, y) => x + y, 0);
            assert.equal(sum(a.proxy), sum(a.groups), k);
            assert.equal(sum(a.groups), Number(k.split('/')[0]), k);
            assert.ok(a.groups.every(g => g === 2 || g === 3), k);
            assert.equal(sum(a.groups.slice(0, a.split)), sum(a.proxy.slice(0, a.proxySplit)), k);
            assert.ok(a.split > 0 && a.split < a.groups.length, k);
        }
        assert.equal(F.aksakInfo('4/4'), null);
        assert.equal(F.aksakInfo('constructor'), null);
    });
    test('import : les signatures aksak sont reconnues', () => {
        for (const k of ['5/8', '7/8', '7/8b', '11/8']) assert.equal(F.sanitizeImportedSettings({ timeSignature: k }).timeSignature, k);
        assert.ok(!('timeSignature' in F.sanitizeImportedSettings({ timeSignature: '13/8' })));
    });
});

describe('sanitizeImportedSettings : chiffrage des degrés', () => {
    test('jazz et classic acceptés ; toute autre valeur ignorée (absent = selon le style)', () => {
        assert.equal(F.sanitizeImportedSettings({ fnConvention: 'jazz' }).fnConvention, 'jazz');
        assert.equal(F.sanitizeImportedSettings({ fnConvention: 'classic' }).fnConvention, 'classic');
        for (const bad of [undefined, null, '', 'Jazz', 'classique', 1, {}]) assert.ok(!('fnConvention' in F.sanitizeImportedSettings({ fnConvention: bad })), String(bad));
    });
});

describe('import : orchestre Rock', () => {
    test('rythmes rock reconnus, volumes de la guitare électrique, de l\'orgue et des cordes bornés', () => {
        for (const g of ['r-roll', 'r-classic', 'r-hard', 'r-punk', 'r-ballad', 'r-blues', 'r-indie']) {
            assert.equal(F.sanitizeImportedSettings({ orchestration: { style: 'pop', groove: g } }).orchestration.groove, g, g);
        }
        assert.ok(!('groove' in F.sanitizeImportedSettings({ orchestration: { style: 'pop', groove: 'r-inconnu' } }).orchestration));
        const { orchestration: o } = F.sanitizeImportedSettings({ orchestration: { style: 'pop', volumes: { rguitar: 0.7, organ: 3, strings: -2, piano: 0.5 } } });
        assert.deepEqual(o.volumes, { piano: 0.5, rguitar: 0.7, organ: 1, strings: 0 });
    });
});

describe('sanitizeImportedSettings : densités par orchestre', () => {
    const san = (orch) => F.sanitizeImportedSettings({ orchestration: orch }).orchestration;
    test('les densités sont conservées et bornées à 0-1 ; absentes ou invalides = valeurs par défaut', () => {
        assert.deepEqual(san({ style: 'guitar', densities: { guitar: 0.8, classic: 0.2 } }).densities, { guitar: 0.8, classic: 0.2 });
        assert.equal(san({ densities: { guitar: -2 } }).densities.guitar, 0);
        assert.equal(san({ densities: { classic: 7 } }).densities.classic, 1);
        for (const bad of [undefined, null, '', 'x']) assert.ok(!('densities' in san({ densities: { guitar: bad, classic: bad } })));
        assert.ok(!('densities' in san({ style: 'guitar' })));
    });
    test('anciens fichiers : guitarDensity devient la densité de la guitare', () => {
        assert.deepEqual(san({ style: 'guitar', guitarDensity: 0.8 }).densities, { guitar: 0.8 });
        assert.deepEqual(san({ guitarDensity: 0.3, densities: { guitar: 0.9 } }).densities, { guitar: 0.9 });
    });
    test('valeurs par défaut : Guitare 60 %, les autres orchestres 50 %', () => {
        const formations = Object.keys(require('../band/band-catalog.js').BAND_FORMATIONS);
        Object.entries(F.BAND_DENSITY_DEFAULTS).forEach(([k, v]) => { assert.ok(formations.includes(k), k); assert.equal(v, k === 'guitar' ? 0.6 : 0.5, k); });
        ['guitar', 'classic', 'piazzolla', 'balkan', 'cumbia', 'brass'].forEach(k => assert.ok(k in F.BAND_DENSITY_DEFAULTS, k));
        assert.deepEqual(san({ densities: { brass: 0.2, balkan: 9, cumbia: 0, piazzolla: 0.7 } }).densities, { piazzolla: 0.7, balkan: 1, cumbia: 0, brass: 0.2 });
    });
});

describe('annotations (onglet Annotations)', () => {
    test('annotation de mesure : conservée, espaces de fin retirés, limitée', () => {
        const g = F.sanitizeImportedGrid([step({ note: 'Jouer doux  \n' }), step({ note: 'x'.repeat(F.MEASURE_NOTE_MAX + 300) }), step({ note: '   ' }), step({ note: 42 }), step()]);
        assert.equal(g[0].note, 'Jouer doux');
        assert.equal(g[1].note.length, F.MEASURE_NOTE_MAX);
        assert.equal('note' in g[2], false);
        assert.equal('note' in g[3], false);
        assert.equal('note' in g[4], false);
    });
    test('annotation générale (réglages) : conservée, limitée, ignorée si vide ou pas du texte', () => {
        assert.equal(F.sanitizeImportedSettings({ notes: 'Swing léger\n' }).notes, 'Swing léger');
        assert.equal(F.sanitizeImportedSettings({ notes: 'y'.repeat(F.GRID_NOTE_MAX + 1000) }).notes.length, F.GRID_NOTE_MAX);
        for (const bad of ['', '  ', 5, null, {}, [], '<div><br></div>']) assert.equal('notes' in F.sanitizeImportedSettings({ notes: bad }), false, JSON.stringify(bad));
        assert.equal('notes' in F.sanitizeImportedSettings({}), false); // anciens fichiers
    });
    test('un fichier sans annotation (ancien) se lit comme avant', () => {
        const g = F.sanitizeImportedGrid([step()]);
        assert.deepEqual(Object.keys(g[0]).sort(), ['chordId', 'measures', 'rootIndex', 'scaleId']);
    });
});

describe('sanitizeNoteHtml : annotations mises en forme', () => {
    const S = F.sanitizeNoteHtml;
    test('texte simple (anciennes annotations) : inchangé, retours à la ligne gardés', () => {
        assert.equal(S('Arpège ascendant\nfinir sur la tierce'), 'Arpège ascendant\nfinir sur la tierce');
        assert.equal(S('a < b et c > d & e'), 'a &lt; b et c &gt; d &amp; e');
    });
    test('mise en forme de la barre : gras, taille, couleur, surlignage, alignement, liste', () => {
        assert.equal(S('<span style="font-size: xxx-large; font-weight: bold; color: rgb(220, 38, 38); background-color: rgb(253, 224, 71);">Gros</span>'),
            '<span style="font-size:48px;font-weight:bold;color:#dc2626;background-color:#fde047">Gros</span>');
        assert.equal(S('<div style="text-align: center;">x</div>'), '<div style="text-align:center">x</div>');
        assert.equal(S('<ul><li>un</li><li>deux</li></ul>'), '<ul><li>un</li><li>deux</li></ul>');
        assert.equal(S('<strong>g</strong><em>i</em><u>s</u><strike>b</strike>'), '<b>g</b><i>i</i><u>s</u><s>b</s>');
        assert.equal(S('<font color="#f00" size="7">r</font>'), '<span style="color:#ff0000;font-size:48px">r</span>');
        assert.equal(S('<span style="font-size:3px">p</span><span style="font-size:500px">g</span>'), '<span style="font-size:8px">p</span><span style="font-size:96px">g</span>');
    });
    test('rien d\'exécutable ne passe : scripts, événements, liens, images, styles inconnus', () => {
        assert.equal(S('<img src=x onerror=alert(1)>Salut<script>alert(1)</script><a href="javascript:x">lien</a>'), 'Salutlien');
        assert.equal(S('<div onclick="x()" style="text-align: right; background-image: url(javascript:1); position: fixed">r</div>'), '<div style="text-align:right">r</div>');
        assert.equal(S('<span style="color: expression(alert(1))">x</span>'), 'x');
        assert.equal(S('<span style="color: rgba(1,2,3,0.5)">x</span>'), 'x'); // couleur translucide refusée
        assert.equal(S('<style>body{display:none}</style>t'), 't');
        assert.equal(S('&lt;script&gt;alert(1)&lt;/script&gt;'), '&lt;script&gt;alert(1)&lt;/script&gt;'); // texte, pas du code
        const out = S('<b onmouseover="a()" class="c" id="d">x</b>');
        assert.equal(out, '<b>x</b>');
    });
    test('balises mal fermées ou imbriquées de travers : le résultat est toujours équilibré', () => {
        assert.equal(S('<b>gras <i>et italique</b> fin</i>'), '<b>gras <i>et italique</i></b> fin');
        assert.equal(S('<div><span style="color:#000">x'), '<div><span style="color:#000000">x</span></div>');
        assert.equal(S('x</b></div>'), 'x');
    });
    test('vide : aucun texte visible, retours à la ligne et éléments vides de fin retirés', () => {
        for (const v of ['', '<br>', '<div><br></div>', '<span style="color:#000"> </span>', '&nbsp;', null, undefined, 5]) assert.equal(S(v), '', String(v));
        assert.equal(S('texte<div><br></div><div><br></div>'), 'texte');
        assert.equal(S('a<div><br></div>b'), 'a<div><br></div>b'); // une ligne vide au milieu reste
    });
    test('entités : décodées puis ré-échappées, numériques acceptées, inconnues laissées', () => {
        assert.equal(S('&#9837; &#x266F; &amp;lt; &truc;'), '♭ ♯ &amp;lt; &amp;truc;');
    });
    test('limite de texte : coupée, et les éléments ouverts sont refermés', () => {
        assert.equal(S('<b>' + 'x'.repeat(50) + '</b>fin', 10), '<b>xxxxxxxxxx</b>');
        assert.equal(S('x'.repeat(50), 10), 'xxxxxxxxxx');
    });
    test('idempotent : nettoyer deux fois donne le même résultat', () => {
        const once = S('<span style="font-size: 20px; color: rgb(1, 2, 3)">A</span><div style="text-align:center"><b>B</b></div>');
        assert.equal(S(once), once);
    });
    test('beaucoup d\'éléments : plafonné, jamais d\'erreur', () => {
        const big = '<b>'.repeat(2000) + 'x' + '<br>'.repeat(2000);
        const out = S(big);
        assert.ok(out.length < 20000);
        assert.ok(out.includes('x'));
    });
});

describe('sanitizeNoteHtml : polices', () => {
    const S = F.sanitizeNoteHtml;
    test('police de la liste : gardée sous sa forme canonique, quelle que soit l’écriture du navigateur', () => {
        assert.equal(S('<span style="font-family: Georgia, serif;">x</span>'), '<span style="font-family:Georgia,serif">x</span>');
        assert.equal(S('<span style="font-family: &quot;Times New Roman&quot;, Times, serif">x</span>'), `<span style="font-family:'Times New Roman',Times,serif">x</span>`);
        assert.equal(S('<span style="font-family:GEORGIA">x</span>'), '<span style="font-family:Georgia,serif">x</span>');
        assert.equal(S('<span style="font-family: Kalam">x</span>'), '<span style="font-family:Kalam,cursive">x</span>');
    });
    test('balise <font face="…"> (anciens navigateurs) : même traitement', () => {
        assert.equal(S('<font face="Verdana">x</font>'), '<span style="font-family:Verdana,Geneva,sans-serif">x</span>');
    });
    test('police inconnue ou piégée : retirée, le texte reste', () => {
        assert.equal(S('<span style="font-family: Papyrus">x</span>'), 'x');
        assert.equal(S('<span style="font-family: Arial; background: url(javascript:alert(1))">x</span>'), '<span style="font-family:Arial,Helvetica,sans-serif">x</span>');
        assert.equal(S('<font face="Arial;color:red">x</font>'), 'x', 'on ne peut pas glisser une autre propriété dans le nom de la police');
    });
    test('toutes les polices de NOTE_FONTS passent, avec leur valeur exacte', () => {
        for (const [key, css] of Object.entries(F.NOTE_FONTS)) assert.equal(S(`<span style="font-family:${key}">x</span>`), `<span style="font-family:${css}">x</span>`, key);
    });
    test('taille, police et couleur ensemble', () => {
        assert.equal(S('<span style="font-size: 43px; font-family: Georgia, serif; color: rgb(220, 38, 38);">x</span>'),
            '<span style="font-size:43px;font-family:Georgia,serif;color:#dc2626">x</span>');
    });
});

describe('sanitizeNoteHtml : portées éditables', () => {
    const S = F.sanitizeNoteHtml;
    const staff = (t) => `<div class="annot-staff" data-staff="${t}"></div>`;
    test('une portée valide est gardée sous sa forme canonique', () => {
        assert.equal(S(staff('t,4/4,0;q:c4 8:d4')), staff('t,4/4,0;q:c4 8:d4'));
        assert.equal(S(staff('t,4/4,0;  q:c4   8:d4 ')), staff('t,4/4,0;q:c4 8:d4'));
    });
    test('décalage libre (data-pos) : gardé s\'il est valide et non nul, sinon retiré ; le texte de la portée reste exigeant', () => {
        const at = (t, pos) => `<div class="annot-staff" data-staff="${t}" data-pos="${pos}"></div>`;
        assert.equal(S(at('t,4/4,0;q:c4', '25,-8')), at('t,4/4,0;q:c4', '25,-8'));
        assert.equal(S(at('t,4/4,0;q:c4', '0,0')), staff('t,4/4,0;q:c4'));
        for (const bad of ['', 'x', '1,2,3', '1.5,2', 'javascript:alert(1)', '"><script>']) assert.equal(S(at('t,4/4,0;q:c4', bad.replace(/"/g, '&quot;'))), staff('t,4/4,0;q:c4'), bad);
        assert.equal(S(at('t,4/4,0;q:c4', '99999,1')), staff('t,4/4,0;q:c4'));        // plus de 4 chiffres : refusé
        assert.equal(S(at('t,4/4,0;q:c4', '5000,-5000')), at('t,4/4,0;q:c4', '3000,-3000')); // bornes
        assert.equal(S(at('bidon', '5,5')), '');
    });
    test('une portée seule est une annotation (elle n’est pas « vide »)', () => {
        assert.notEqual(S(staff('t,4/4,0;')), '');
    });
    test('le texte autour est gardé, dans l’ordre', () => {
        assert.equal(S(`Riff :${staff('t,4/4,0;q:c4')}puis reprise`), `Riff :${staff('t,4/4,0;q:c4')}puis reprise`);
    });
    test('le dessin et les boutons enregistrés avec la portée sont jetés (rien ne s’exécute, aucun texte parasite)', () => {
        const drawn = '<div class="annot-staff is-active" data-staff="t,4/4,0;q:c4" contenteditable="false"><div class="annot-staff-svg"><svg><text>PARASITE</text><script>alert(1)</script></svg></div><div class="annot-staff-tools"><button>Vider</button></div></div>suite';
        assert.equal(S(drawn), `${staff('t,4/4,0;q:c4')}suite`);
    });
    test('portée invalide, vide ou sans valeur : supprimée avec son contenu', () => {
        for (const bad of ['zzz', '', 't,4/4,0;q:h9', 't,4/4,9;', '<img src=x onerror=alert(1)>']) {
            assert.equal(S(`avant<div data-staff="${bad.replace(/"/g, '&quot;')}">contenu</div>après`), 'avantaprès', bad);
        }
    });
    test('balise non fermée : tout ce qui suit est jeté (pas de fuite)', () => {
        assert.equal(S(`avant<div data-staff="t,4/4,0;q:c4">fin`), staff('t,4/4,0;q:c4').replace('></div>', '></div>').replace(/^/, 'avant'));
    });
    test('portées imbriquées dans un div ordinaire : conservées', () => {
        assert.equal(S(`<div>ligne${staff('t,4/4,0;q:c4')}</div>`), `<div>ligne${staff('t,4/4,0;q:c4')}</div>`);
    });
    test('cinquante portées au plus', () => {
        const many = Array(F.NOTE_MAX_STAVES + 1).fill(staff('t,4/4,0;q:c4')).join('');
        assert.equal((S(many).match(/annot-staff/g) || []).length, F.NOTE_MAX_STAVES);
        assert.equal(F.NOTE_MAX_STAVES, 50);
        assert.equal(F.NOTE_MAX_FRAMES + F.NOTE_MAX_CHORDS + F.NOTE_MAX_DRAWS, 150);
    });
    test('nettoyer deux fois donne le même résultat', () => {
        for (const raw of [`<span style="font-size:20px">a</span>${staff('b,6/8,-2;8t:bb3 8t:b3 8t:bbb3')}<div>z</div>`, staff('t,4/4,0;'), `x${staff('t,3/4,1;q.:f#4')}y`]) {
            const once = S(raw);
            assert.equal(S(once), once);
        }
    });
    test('les portées ne comptent pas dans la longueur du texte', () => {
        const long = 'x'.repeat(1990);
        const out = S(`${long}${staff('t,4/4,0;q:c4')}`, 2000);
        assert.ok(out.includes('annot-staff') && out.startsWith(long));
    });
});

describe('annotations avec portée : import et grille', () => {
    test('sanitizeImportedGrid : la portée d’une mesure passe l’import, une portée piégée est retirée', () => {
        const stub = '<div class="annot-staff" data-staff="t,4/4,0;q:c4 8:d4"></div>';
        const [a] = F.sanitizeImportedGrid([{ rootIndex: 2, chordId: 'm7', scaleId: 'dorian', measures: 1, note: `Lick :${stub}` }]);
        assert.equal(a.note, `Lick :${stub}`);
        const [b] = F.sanitizeImportedGrid([{ rootIndex: 2, chordId: 'm7', scaleId: 'dorian', measures: 1, note: '<div data-staff="bidon">x</div>Lick' }]);
        assert.equal(b.note, 'Lick');
    });
});

describe('sanitizeNoteHtml : taille de portée', () => {
    test('la taille passe, une taille invalide supprime la portée', () => {
        assert.equal(F.sanitizeNoteHtml('a<div class="annot-staff" data-staff="t,4/4,0,150;q:c4"></div>'), 'a<div class="annot-staff" data-staff="t,4/4,0,150;q:c4"></div>');
        assert.equal(F.sanitizeNoteHtml('a<div class="annot-staff" data-staff="t,4/4,0,155;q:c4"></div>'), 'a');
    });
});

describe('sanitizeNoteHtml : cadres de texte', () => {
    const S = F.sanitizeNoteHtml;
    const frame = (box, inner, pos) => `<div class="annot-frame" data-frame="${box}"${pos ? ` data-pos="${pos}"` : ''}>${inner}</div>`;
    test('un cadre valide est gardé, avec son texte mis en forme, sa largeur / échelle et son décalage', () => {
        assert.equal(S(`avant${frame('260,150', '<b>Gras</b> et <i>italique</i>', '12,-3')}après`), `avant${frame('260,150', '<b>Gras</b> et <i>italique</i>', '12,-3')}après`);
        assert.equal(S(frame('300', 'a')), frame('300', 'a'));
    });
    test('l\'échelle de 100 % s\'écrit sans elle ; largeur et échelle sont ramenées dans les bornes', () => {
        assert.equal(S(frame('300,100', 'a')), frame('300', 'a'));
        assert.equal(S(frame('5,9', 'a')), frame('80,25', 'a'));
        assert.equal(S(frame('2000,999', 'a')), frame('1200,400', 'a'));
    });
    test('un cadre vide est conservé (c\'est un cadre qu\'on vient de créer)', () => {
        assert.equal(S(frame('260', '')), frame('260', ''));
    });
    test('décalage invalide ou nul : retiré', () => {
        assert.equal(S(frame('260', 'a', '0,0')), frame('260', 'a'));
        assert.equal(S(frame('260', 'a', 'x,y')), frame('260', 'a'));
    });
    test('un cadre invalide devient un simple bloc de texte (le texte est gardé)', () => {
        assert.equal(S('<div data-frame="abc">texte</div>'), '<div>texte</div>');
        assert.equal(S('<div data-frame="">texte</div>'), '<div>texte</div>');
    });
    test('le contenu est nettoyé comme le reste : scripts, attributs et éléments inconnus retirés', () => {
        const dirty = '<div class="annot-frame" data-frame="260" onclick="evil()"><script>alert(1)</script><span style="color:#ff0000;position:fixed" onmouseover="x()">rouge</span><img src="x"><a href="javascript:evil()">lien</a></div>';
        assert.equal(S(dirty), frame('260', '<span style="color:#ff0000">rouge</span>lien'));
    });
    test('pas de cadre dans un cadre, pas de portée dans un cadre', () => {
        assert.equal(S(frame('300', `a<div data-frame="200">interne</div>b<div class="annot-staff" data-staff="t,4/4,0;q:c4"></div>c`)), frame('300', 'a<div>interne</div>bc'));
    });
    test('des blocs div dans le cadre (retours à la ligne du navigateur) sont gardés, et le cadre se referme au bon endroit', () => {
        assert.equal(S(`${frame('260', 'ligne 1<div>ligne 2</div><div>ligne 3</div>')}suite`), `${frame('260', 'ligne 1<div>ligne 2</div><div>ligne 3</div>')}suite`);
    });
    test('50 cadres au plus par annotation', () => {
        const ten = Array.from({ length: F.NOTE_MAX_FRAMES + 2 }, (_, i) => frame('260', `t${i}`)).join('');
        assert.equal((S(ten).match(/annot-frame/g) || []).length, F.NOTE_MAX_FRAMES);
    });
    test('le texte du cadre compte dans la limite de l\'annotation', () => {
        const out = S(frame('260', 'x'.repeat(5000)), 100);
        assert.ok(out.startsWith('<div class="annot-frame"') && out.endsWith('</div>'));
        assert.equal((out.match(/x/g) || []).length, 100);
    });
    test('idempotent : nettoyer deux fois donne le même résultat', () => {
        const once = S(`a${frame('260,150', '<b>g</b><div>l2</div>', '4,5')}b`);
        assert.equal(S(once), once);
    });
});

describe('export : options, filtrage de la grille et des réglages', () => {
    const full = () => [
        step({ measures: 1, fnLabel: 'ii7', modKey: { root: 5, minor: false }, harmonicFunction: 'secondaryDominant', note: '<b>gras</b>', partStart: 'A', section: 'A1', phrase: 'A1', repeatStart: true, bassRootIndex: 7,
            split: { rootIndex: 7, chordId: '7', scaleId: 'mixolydian', fnLabel: 'V7', modKey: { root: 0, minor: true }, bassRootIndex: 11 } }),
        step({ rootIndex: 7, chordId: '7', scaleId: 'mixolydian', measures: 2, repeatEnd: 2, volta: 1 })
    ];
    const settings = () => ({
        key: 2, quality: 'dorian', spell: 'flat', notes: '<i>générale</i>', fnConvention: 'jazz', bpm: 120, timeSignature: '3/4',
        orchestration: { mode: 'orchestra', style: 'swing', volumes: { piano: 0.5 }, reverb: 0.3, densities: { guitar: 0.6 }, swing: 0.6, groove: 'samba' }
    });
    const none = F.exportOptionsFor('grid');

    test('modes : complète = tout coché, grille seule = rien', () => {
        const all = F.exportOptionsFor('full'), nothing = F.exportOptionsFor('grid');
        F.EXPORT_OPTIONS.forEach(d => { assert.equal(all[d.key], true, d.key); assert.equal(nothing[d.key], false, d.key); });
        assert.deepEqual(F.EXPORT_MODES, ['full', 'grid', 'custom']);
    });
    test('mode personnalisé : seules les cases à true comptent, le reste (valeurs douteuses comprises) est décoché', () => {
        const o = F.exportOptionsFor('custom', { notes: true, tempo: 'oui', parts: 1, inconnue: true });
        assert.equal(o.notes, true);
        assert.equal(o.tempo, false);
        assert.equal(o.parts, false);
        assert.equal('inconnue' in o, false);
        assert.equal(F.exportOptionsFor('custom', null).notes, false);
    });
    test('l\'analyse fonctionnelle emporte la tonalité', () => {
        assert.equal(F.exportOptionsFor('custom', { analysis: true }).key, true);
        assert.equal(F.exportOptionsNormalized({ analysis: true, key: false }).key, true);
        assert.equal(F.exportOptionsNormalized({ key: true }).analysis, false);
    });

    test('grille seule : plus aucune analyse, annotation, partie ni gamme ; les accords, durées, basses, reprises et accord partagé restent', () => {
        const g = F.filterGridForExport(full(), none);
        assert.deepEqual(g[0], { rootIndex: 2, chordId: 'm7', measures: 1, repeatStart: true, bassRootIndex: 7, split: { rootIndex: 7, chordId: '7', bassRootIndex: 11 } });
        assert.deepEqual(g[1], { rootIndex: 7, chordId: '7', measures: 2, repeatEnd: 2, volta: 1 });
    });
    test('analyse seule : fonctions et modulations (y compris celles de l\'accord partagé) sont gardées', () => {
        const g = F.filterGridForExport(full(), F.exportOptionsFor('custom', { analysis: true }));
        assert.equal(g[0].fnLabel, 'ii7');
        assert.deepEqual(g[0].modKey, { root: 5, minor: false });
        assert.ok(!('harmonicFunction' in g[0]), 'rôle interne du générateur : jamais exporté');
        assert.equal(g[0].split.fnLabel, 'V7');
        assert.deepEqual(g[0].split.modKey, { root: 0, minor: true });
        assert.equal(g[0].note, undefined);
        assert.equal(g[0].partStart, undefined);
        assert.equal(g[0].scaleId, undefined);
    });
    test('annotations seules : la note de chaque mesure est gardée, pas l\'analyse', () => {
        const g = F.filterGridForExport(full(), F.exportOptionsFor('custom', { notes: true }));
        assert.equal(g[0].note, '<b>gras</b>');
        assert.equal(g[0].fnLabel, undefined);
        assert.equal(g[0].split.fnLabel, undefined);
        assert.equal(g[0].split.modKey, undefined);
    });
    test('parties et gammes se choisissent séparément', () => {
        const parts = F.filterGridForExport(full(), F.exportOptionsFor('custom', { parts: true }));
        assert.deepEqual([parts[0].partStart, parts[0].section, parts[0].phrase, parts[0].scaleId], ['A', 'A1', 'A1', undefined]);
        const scales = F.filterGridForExport(full(), F.exportOptionsFor('custom', { scales: true }));
        assert.equal(scales[0].scaleId, 'dorian');
        assert.equal(scales[0].split.scaleId, 'mixolydian');
        assert.equal(scales[0].partStart, undefined);
    });
    test('le filtrage ne modifie pas la grille d\'origine', () => {
        const g = full(), before = JSON.stringify(g);
        F.filterGridForExport(g, none);
        assert.equal(JSON.stringify(g), before);
    });
    test('entrée qui n\'est pas un tableau → tableau vide', () => {
        assert.deepEqual(F.filterGridForExport(null, none), []);
    });

    test('réglages, grille seule : seule la signature rythmique reste', () => {
        assert.deepEqual(F.filterSettingsForExport(settings(), none), { timeSignature: '3/4' });
    });
    test('réglages, complète : tout est gardé', () => {
        assert.deepEqual(F.filterSettingsForExport(settings(), F.exportOptionsFor('full')), settings());
    });
    test('réglages : tonalité, tempo, analyse et annotation générale', () => {
        const key = F.filterSettingsForExport(settings(), F.exportOptionsFor('custom', { key: true }));
        assert.deepEqual(key, { timeSignature: '3/4', key: 2, quality: 'dorian', spell: 'flat' });
        assert.deepEqual(F.filterSettingsForExport(settings(), F.exportOptionsFor('custom', { tempo: true })), { timeSignature: '3/4', bpm: 120 });
        const an = F.filterSettingsForExport(settings(), F.exportOptionsFor('custom', { analysis: true }));
        assert.equal(an.fnConvention, 'jazz');
        assert.equal(an.key, 2); // l'analyse se lit par rapport à la tonalité
        assert.equal(an.notes, undefined);
        assert.equal(F.filterSettingsForExport(settings(), F.exportOptionsFor('custom', { notes: true })).notes, '<i>générale</i>');
    });
    test('réglages : l\'orchestre et le mixage sont indépendants', () => {
        const band = F.filterSettingsForExport(settings(), F.exportOptionsFor('custom', { orchestra: true }));
        assert.deepEqual(band.orchestration, { mode: 'orchestra', style: 'swing', densities: { guitar: 0.6 }, swing: 0.6, groove: 'samba' });
        const mix = F.filterSettingsForExport(settings(), F.exportOptionsFor('custom', { mix: true }));
        assert.deepEqual(mix.orchestration, { volumes: { piano: 0.5 }, reverb: 0.3 });
        assert.equal(F.filterSettingsForExport(settings(), none).orchestration, undefined);
    });

    test('un fichier exporté « grille seule » se réimporte : accords intacts, gammes proposées par défaut', () => {
        const payload = { name: 'x', ...F.filterSettingsForExport(settings(), none), grid: F.filterGridForExport(full(), none) };
        const g = F.sanitizeImportedGrid(JSON.parse(JSON.stringify(payload)).grid);
        assert.ok(g);
        assert.equal(g[0].chordId, 'm7');
        assert.equal(g[1].measures, 2);
        assert.equal(g[0].bassRootIndex, 7);
        assert.equal(g[0].split.chordId, '7');
        assert.equal(g[0].repeatStart, true);
        assert.equal(g[1].repeatEnd, 2);
        assert.ok(g[0].scaleId && g[0].split.scaleId); // gamme par défaut de l'accord
        assert.equal(g[0].note, undefined);
        assert.equal(g[0].fnLabel, undefined);
        const st = F.sanitizeImportedSettings(payload);
        assert.deepEqual(st, { timeSignature: '3/4' });
    });
    test('un fichier « complet » se réimporte à l\'identique', () => {
        const opts = F.exportOptionsFor('full');
        const g = F.sanitizeImportedGrid(F.filterGridForExport(full(), opts));
        assert.equal(g[0].fnLabel, 'ii7');
        assert.equal(g[0].split.fnLabel, 'V7');
        assert.equal(g[0].note, '<b>gras</b>');
        assert.equal(g[0].partStart, 'A');
        assert.equal(g[0].scaleId, 'dorian');
    });

    test('description du contenu', () => {
        assert.match(F.describeExport(none), /grille seule/);
        assert.match(F.describeExport(F.exportOptionsFor('custom', { analysis: true, notes: true })), /analyse fonctionnelle, annotations, tonalité et mode/);
        assert.match(F.describeExport(F.exportOptionsFor('full')), /volumes et réverbération/);
    });
});

describe('annotations : place et bord des blocs (data-at, data-border)', () => {
    const san = (h) => F.sanitizeNoteHtml(h, 2000);
    test('une portée garde sa place et son bord caché', () => {
        const h = '<div class="annot-staff" data-staff="t,4/4,0;q:c4" data-at="12,34" data-border="0"></div>';
        assert.equal(san(h), h);
    });
    test('un cadre de texte aussi, avec son texte mis en forme', () => {
        const h = '<div class="annot-frame" data-frame="200" data-at="1,2" data-border="0"><b>hi</b></div>';
        assert.equal(san(h), h);
    });
    test('place invalide (négative, hors limite, texte) : retirée, le bloc reste', () => {
        assert.equal(san('<div class="annot-staff" data-staff="t,4/4,0;q:c4" data-at="-5,9"></div>'), '<div class="annot-staff" data-staff="t,4/4,0;q:c4"></div>');
        assert.equal(san('<div class="annot-staff" data-staff="t,4/4,0;q:c4" data-at="0,99999"></div>'), '<div class="annot-staff" data-staff="t,4/4,0;q:c4"></div>');
        assert.equal(san('<div class="annot-staff" data-staff="t,4/4,0;q:c4" data-at="x"></div>'), '<div class="annot-staff" data-staff="t,4/4,0;q:c4"></div>');
    });
    test('seule la valeur « 0 » cache le bord ; le reste est ignoré', () => {
        assert.equal(san('<div class="annot-staff" data-staff="t,4/4,0;q:c4" data-border="1"></div>'), '<div class="annot-staff" data-staff="t,4/4,0;q:c4"></div>');
        assert.equal(san('<div class="annot-staff" data-staff="t,4/4,0;q:c4" data-border="non"></div>'), '<div class="annot-staff" data-staff="t,4/4,0;q:c4"></div>');
    });
    test('une annotation ancienne (data-pos, texte libre) est toujours acceptée pour être migrée à l\'ouverture', () => {
        const h = '<div class="annot-staff" data-staff="t,4/4,0;q:c4" data-pos="3,-4"></div>';
        assert.equal(san(h), h);
        assert.equal(san('texte <b>libre</b>'), 'texte <b>libre</b>');
    });
    test('un attribut inconnu est retiré', () => {
        assert.equal(san('<div class="annot-frame" data-frame="200" onclick="x()" data-evil="1">a</div>'), '<div class="annot-frame" data-frame="200">a</div>');
    });
});

describe('durée d\'une annotation de mesure (noteSpan) : import et export', () => {
    test('import : la durée n\'est gardée qu\'avec un texte, et bornée', () => {
        const g = F.sanitizeImportedGrid([
            step({ note: 'Doux', noteSpan: 3 }),
            step({ noteSpan: 3 }),                       // pas de texte : ignorée
            step({ note: 'x', noteSpan: 1 }),            // une seule mesure : valeur par défaut, non enregistrée
            step({ note: 'x', noteSpan: 'abc' }),
            step({ note: 'x', noteSpan: F.MEASURE_NOTE_SPAN_MAX + 1 }),
            step({ note: 'x', noteSpan: 2.5 })
        ]);
        assert.equal(g[0].noteSpan, 3);
        assert.equal(g[1].noteSpan, undefined);
        assert.equal(g[2].noteSpan, undefined);
        assert.equal(g[3].noteSpan, undefined);
        assert.equal(g[4].noteSpan, undefined);
        assert.equal(g[5].noteSpan, undefined);
    });
    test('export : la durée part avec les annotations et seulement avec elles', () => {
        const grid = [step({ note: 'Doux', noteSpan: 3 })];
        assert.equal(F.filterGridForExport(grid, F.exportOptionsFor('full'))[0].noteSpan, 3);
        assert.equal(F.filterGridForExport(grid, F.exportOptionsFor('grid'))[0].noteSpan, undefined);
        assert.equal(F.filterGridForExport(grid, F.exportOptionsFor('grid'))[0].note, undefined);
    });
});

describe('cadres de texte à largeur automatique', () => {
    test('un cadre « a » survit au nettoyage (import / export) avec son échelle', () => {
        const S = (h) => F.sanitizeNoteHtml(h, 5000);
        assert.ok(S('<div class="annot-frame" data-frame="a" data-at="10,20">x</div>').includes('data-frame="a"'));
        assert.ok(S('<div class="annot-frame" data-frame="a,150">x</div>').includes('data-frame="a,150"'));
        assert.ok(!S('<div class="annot-frame" data-frame="zz">x</div>').includes('data-frame'));
    });
});

describe('annotations : blocs d\'accords jouables et cadres de dessin', () => {
    const frame = (t) => `<div class="annot-frame" data-frame="200" data-at="10,20">${t}</div>`;
    const chords = (t, extra = '') => `<div class="annot-chords" data-chords="${t}" data-at="10,20"${extra}></div>`;
    const draw = (t, extra = '') => `<div class="annot-draw" data-draw="${t}" data-at="10,20"${extra}></div>`;
    test('accords : gardé sous sa forme canonique (réglages propres au bloc compris), invalide écarté', () => {
        assert.equal(F.sanitizeNoteHtml(chords(' a|0~maj7~4|7~7~2 ')), chords('a|0~maj7~4|7~7~2'));
        assert.equal(F.sanitizeNoteHtml(chords('a,inBb,sw67,bpm90|0~maj7~4')), chords('a,bpm90,sw67,inBb|0~maj7~4'));
        assert.equal(F.sanitizeNoteHtml(chords('b|0~zzz~4')), '');
        const out = F.sanitizeNoteHtml(`<div class="annot-chords" data-chords="b|0~maj7~4" onclick="x()"><script>alert(1)</script><b>pirate</b></div>`);
        assert.ok(!/onclick|script|pirate/.test(out), out);
    });
    test('accords : bord caché conservé, pas dans un cadre de texte, 12 blocs au plus', () => {
        assert.match(F.sanitizeNoteHtml(chords('b|0~maj7~4', ' data-border="0"')), /data-border="0"/);
        assert.ok(!/annot-chords/.test(F.sanitizeNoteHtml(frame(chords('b|0~maj7~4')))));
        assert.equal((F.sanitizeNoteHtml(chords('b|0~maj7~4').repeat(F.NOTE_MAX_CHORDS + 30), 100000).match(/annot-chords/g) || []).length, F.NOTE_MAX_CHORDS);
    });
    test('dessin : cadre gardé sous sa forme canonique (traits, fond, pression), invalide ou étranger écarté', () => {
        assert.equal(F.sanitizeNoteHtml(draw(' 320,200|1E293B.3:12,30,2,1 ')), draw('320,200|1e293b.3:12,30,2,1'));
        assert.equal(F.sanitizeNoteHtml(draw('320,200,t|0f172a.4:10,10,20,0,20,0~159')), draw('320,200,t|0f172a.4:10,10,20,0,20,0~159'));
        assert.equal(F.sanitizeNoteHtml(draw('abc')), '');
        assert.equal(F.sanitizeNoteHtml(draw('320,200|zz.3:1,1|0f172a.3:5,5')), draw('320,200|0f172a.3:5,5'));
        const out = F.sanitizeNoteHtml(`<div class="annot-draw" data-draw="320,200" onclick="x()"><script>alert(1)</script><svg onload="y()"></svg></div>`);
        assert.ok(!/onclick|script|onload|svg/.test(out), out);
    });
    test('dessin : bord caché conservé, pas dans un cadre de texte, 6 cadres au plus, traits hors limite de texte', () => {
        assert.match(F.sanitizeNoteHtml(draw('320,200', ' data-border="0"')), /data-border="0"/);
        assert.ok(!/annot-draw/.test(F.sanitizeNoteHtml(frame(draw('320,200')))));
        assert.equal((F.sanitizeNoteHtml(draw('320,200').repeat(F.NOTE_MAX_DRAWS + 20), 100000).match(/annot-draw/g) || []).length, F.NOTE_MAX_DRAWS);
        const big = '320,200|' + Array.from({ length: 40 }, () => '0f172a.3:10,10,' + Array.from({ length: 100 }, () => '1,1').join(',')).join('|');
        assert.match(F.sanitizeNoteHtml(draw(big)), /annot-draw/);
    });
    test('mélangé aux cadres et aux portées ; nettoyer deux fois donne le même résultat', () => {
        const raw = frame('Texte') + chords('b|0~maj7~4') + draw('320,200|0f172a.3:5,5') + '<div class="annot-staff" data-staff="t,4/4,0;q:c4"></div>';
        const once = F.sanitizeNoteHtml(raw);
        assert.match(once, /annot-frame/); assert.match(once, /annot-chords/); assert.match(once, /annot-draw/); assert.match(once, /annot-staff/);
        assert.equal(F.sanitizeNoteHtml(once), once);
    });
});

describe('import / export : instruments choisis (pupitres Harmonie et Basse)', () => {
    test('relus et nettoyés à l\'import ; absents = Auto', () => {
        const s = F.sanitizeImportedSettings({ orchestration: { style: 'swing', instruments: { swing: { harmony: 'organ', bass: 'zzz' }, balkan: { harmony: 'guitar' } } } });
        assert.deepEqual(s.orchestration.instruments, { swing: { harmony: 'organ' }, balkan: { harmony: 'guitar' } });
        assert.equal(F.sanitizeImportedSettings({ orchestration: { style: 'swing' } }).orchestration.instruments, undefined);
        assert.equal(F.sanitizeImportedSettings({ orchestration: { style: 'swing', instruments: 'piano' } }).orchestration.instruments, undefined);
    });
    test('export : les instruments partent avec l\'orchestre, pas avec le mixage seul', () => {
        const s = { orchestration: { style: 'swing', instruments: { swing: { harmony: 'organ' } }, volumes: { piano: 0.5 } } };
        const full = F.filterSettingsForExport(s, F.exportOptionsFor('full'));
        const mixOnly = F.filterSettingsForExport(s, F.exportOptionsFor('custom', { mix: true }));
        assert.equal(mixOnly.orchestration.instruments, undefined);
        assert.deepEqual(mixOnly.orchestration.volumes, { piano: 0.5 });
        assert.deepEqual(full.orchestration.instruments, { swing: { harmony: 'organ' } });
    });
});

describe('analyse affichée ajoutée à l\'export (annotateGridForExport)', () => {
    const read = {
        symbol: (i, half) => (half ? 'D−7' : ['C7', 'F'][i]),
        fn: (i, half) => (half ? 'vi' : ['V', 'I'][i])
    };
    const grid = [
        { rootIndex: 0, chordId: '7', scaleId: 'mixolydian', measures: 2, partStart: 'A' },
        { rootIndex: 5, chordId: 'majTriad', scaleId: 'ionian', measures: 1, split: { rootIndex: 2, chordId: 'm7', scaleId: 'aeolian', fnLabel: 'vi' } }
    ];
    test('symbole et fonction affichés, placés juste après chordId, sur les deux accords d\'une mesure partagée', () => {
        const out = F.annotateGridForExport(grid, read);
        assert.deepEqual(Object.keys(out[0]).slice(0, 4), ['rootIndex', 'chordId', 'chordSymbol', 'fnShown']);
        assert.equal(out[0].chordSymbol, 'C7');
        assert.equal(out[0].fnShown, 'V');
        assert.equal(out[0].partStart, 'A', 'les autres champs restent');
        assert.equal(out[1].split.chordSymbol, 'D−7');
        assert.equal(out[1].split.fnShown, 'vi');
        assert.equal(out[1].split.fnLabel, 'vi', 'la fonction choisie reste aussi dans fnLabel');
    });
    test('la grille d\'origine n\'est pas modifiée ; lecture vide : pas de champ', () => {
        F.annotateGridForExport(grid, read);
        assert.equal(grid[0].fnShown, undefined);
        const out = F.annotateGridForExport(grid, { symbol: () => '', fn: () => '' });
        assert.ok(!('fnShown' in out[0]) && !('chordSymbol' in out[0]));
    });
    test('à l\'import, chordSymbol et fnShown sont ignorés ; fnLabel est gardé', () => {
        const back = F.sanitizeImportedGrid(F.annotateGridForExport(grid, read));
        assert.ok(back);
        assert.ok(!('fnShown' in back[0]) && !('chordSymbol' in back[0]));
        assert.ok(!('fnShown' in back[1].split) && !('chordSymbol' in back[1].split));
        assert.equal(back[1].split.fnLabel, 'vi');
    });
});
