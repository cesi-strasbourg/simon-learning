/*
 * Learning Academy — lecture et contrôle des blocs d'activité écrits dans les fichiers .md.
 * Fichier partagé : utilisé par le navigateur (site et outil formateur)
 * et par le script de vérification avant publication (Node.js).
 * Un bloc est une DONNÉE (« clé: valeur », listes) : rien de ce qu'il contient n'est exécuté.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LA_BLOCS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

  const ip = {
    parse(s) { const p = String(s).trim().split('.'); if (p.length !== 4) return null; const n = p.map(x => /^\d{1,3}$/.test(x) ? +x : NaN); return n.some(x => isNaN(x) || x > 255) ? null : n; },
    toInt(a) { return ((a[0] << 24) >>> 0) + (a[1] << 16) + (a[2] << 8) + a[3]; },
    fromInt(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); },
    mask(p) { return p === 0 ? 0 : (0xFFFFFFFF << (32 - p)) >>> 0; },
    info(a, p) { const n = ip.toInt(a), m = ip.mask(p), net = (n & m) >>> 0, bc = (net | (~m >>> 0)) >>> 0; return { net: ip.fromInt(net), bc: ip.fromInt(bc), first: ip.fromInt(net + 1), last: ip.fromInt(bc - 1) }; }
  };

  const TYPES = {
    quiz: { label: 'Quiz', icon: 'help' },
    association: { label: 'Association', icon: 'link' },
    ordre: { label: 'Remise en ordre', icon: 'list' },
    reponse: { label: 'Réponse à saisir', icon: 'pen' },
    tp: { label: 'TP guidé', icon: 'flask' },
    simulation: { label: 'Simulation', icon: 'monitor' }
  };
  const SIM_MODELS = ['osi', 'encapsulation', 'masque', 'sous-reseau-24'];
  const KNOWN_KEYS = {
    quiz: ['question', 'explication', 'indice', 'source', 'statut', 'duree'],
    association: ['consigne', 'distracteur', 'explication', 'indice', 'source', 'statut', 'duree'],
    ordre: ['consigne', 'explication', 'indice', 'source', 'statut', 'duree'],
    reponse: ['question', 'type', 'attendu', 'tolerance', 'erreur', 'explication', 'indice', 'source', 'statut', 'duree'],
    tp: ['titre', 'duree', 'outil', 'contexte', 'precaution', 'repli', 'critere', 'source', 'statut'],
    simulation: ['modele', 'consigne', 'source', 'statut', 'duree']
  };
  const STEP_TYPES = ['declaratif', 'resultat', 'reponse', 'facultatif', 'retour'];

  function parseBlock(lines) {
    const keys = {}, items = [], unknown = [];
    lines.forEach((raw, n) => {
      const l = raw.trim(); if (!l || l.startsWith('//')) return;
      let m = l.match(/^[-*]\s+(.*)$/);
      if (m) { items.push({ text: m[1], ordered: false, line: n + 1 }); return; }
      m = l.match(/^(\d+)[.)]\s+(.*)$/);
      if (m) { items.push({ text: m[2], ordered: true, num: +m[1], line: n + 1 }); return; }
      m = l.match(/^([A-Za-zÀ-ÿ_-]+)\s*:\s*(.*)$/);
      if (m) { const k = norm(m[1]); (keys[k] = keys[k] || []).push(m[2].trim()); return; }
      unknown.push(n + 1);
    });
    return { keys, items, unknown, one: k => keys[k] ? keys[k][0] : '', all: k => keys[k] || [] };
  }

  function parseStep(t) {
    const m = t.match(/^(.*?)\s*\(([^()]+)\)\s*$/); let txt = t, kind = 'declaratif';
    if (m && STEP_TYPES.includes(norm(m[2]))) { txt = m[1]; kind = norm(m[2]); }
    let expected = null;
    if (kind === 'reponse') { const q = txt.match(/^(.*\?)\s*=\s*(.+)$/); if (q) { txt = q[1]; expected = q[2].split('|').map(s => s.trim()).filter(Boolean); } }
    return { txt, kind, expected };
  }

  function validate(type, b) {
    const e = [];
    if (b.unknown.length) e.push(`Ligne(s) ${b.unknown.join(', ')} non reconnue(s) : attendu « clé: valeur » ou « - élément ».`);
    Object.keys(b.keys).forEach(k => { if (!KNOWN_KEYS[type].includes(k)) e.push(`Clé inconnue « ${k} ».`); });
    if (type === 'quiz') {
      if (!b.one('question')) e.push('Il manque la clé « question: ».');
      const opts = b.items.map(i => i.text.match(/^\[([ xX])\]\s+(.+)$/));
      if (opts.some(o => !o)) e.push('Chaque option doit commencer par « [ ] » (fausse) ou « [x] » (juste).');
      if (b.items.length < 2) e.push('Il faut au moins deux options.');
      if (!opts.some(o => o && /x/i.test(o[1]))) e.push('Aucune option n\'est marquée comme juste avec « [x] ».');
    }
    if (type === 'association') {
      if (b.items.length < 2) e.push('Il faut au moins deux lignes « - élément = correspondance ».');
      b.items.forEach(i => { if (!/\s=\s/.test(i.text)) e.push(`Ligne « ${i.text.slice(0, 40)} » : il manque « = correspondance ».`); });
    }
    if (type === 'ordre') {
      const its = b.items.filter(i => i.ordered);
      if (its.length < 3) e.push('Il faut au moins trois étapes numérotées (1. 2. 3.).');
      if (its.some((it, k) => it.num !== k + 1)) e.push('Les étapes doivent être numérotées dans l\'ordre correct, à partir de 1.');
    }
    if (type === 'reponse') {
      if (!b.one('question')) e.push('Il manque la clé « question: ».');
      const t = norm(b.one('type') || 'texte');
      if (!['texte', 'nombre', 'ipv4'].includes(t)) e.push(`Type « ${t} » inconnu : texte, nombre ou ipv4.`);
      const multi = b.items.length > 0;
      if (!multi && !b.one('attendu')) e.push('Indiquez la réponse avec « attendu: » ou une liste « - Libellé = réponse ».');
      if (multi) b.items.forEach(i => { if (!/\s=\s/.test(i.text)) e.push(`Champ « ${i.text.slice(0, 40)} » : il manque « = réponse attendue ».`); });
      const exp = multi ? b.items.map(i => (i.text.split(/\s=\s/)[1] || '')) : [b.one('attendu')];
      if (t === 'ipv4') exp.forEach(v => v.split('|').forEach(x => { if (x.trim() && !ip.parse(x)) e.push(`« ${x.trim()} » n'est pas une adresse IPv4 valide.`); }));
      if (t === 'nombre') exp.forEach(v => v.split('|').forEach(x => { if (x.trim() && isNaN(parseFloat(x.replace(',', '.')))) e.push(`« ${x.trim()} » n'est pas un nombre.`); }));
      b.all('erreur').forEach(x => { if (!/=>/.test(x)) e.push('Clé « erreur: » : format attendu « valeur => message ».'); });
    }
    if (type === 'tp') {
      if (!b.one('titre')) e.push('Il manque la clé « titre: ».');
      if (!b.items.length) e.push('Il faut au moins une étape « - texte (type) ».');
      b.items.forEach(i => { const s = parseStep(i.text); if (s.kind === 'reponse' && !s.expected) e.push(`Étape « ${s.txt.slice(0, 40)} » : une étape (réponse) s'écrit « question ? = réponse attendue ».`); });
    }
    if (type === 'simulation') {
      const m = norm(b.one('modele'));
      if (!m) e.push('Il manque la clé « modele: ».'); else if (!SIM_MODELS.includes(m)) e.push(`Modèle « ${m} » inconnu. Disponibles : ${SIM_MODELS.join(', ')}.`);
    }
    return e;
  }

  /* Inventaire des blocs d'activité d'un texte Markdown (numéros de ligne à partir de 1) */
  function scanActivities(text) {
    const L = String(text).replace(/\r\n?/g, '\n').split('\n'), res = []; let i = 0;
    while (i < L.length) {
      const f = L[i].match(/^\s*(```|~~~)\s*([\w+-]*)/);
      if (f) {
        const start = i, buf = []; i++;
        while (i < L.length && !L[i].trim().startsWith(f[1])) { buf.push(L[i]); i++; }
        const closed = i < L.length; i++;
        const t = f[2].toLowerCase();
        if (TYPES[t]) { const errors = validate(t, parseBlock(buf)); if (!closed) errors.unshift('Bloc non refermé par ```.'); res.push({ type: t, line: start + 1, errors }); }
        continue;
      }
      i++;
    }
    return res;
  }

  /* Noms de dossiers et de fichiers autorisés dans contenus/ (pas de « .. », pas de chemin) */
  const SAFE_DIR = /^[a-z0-9][a-z0-9_-]*$/i;
  const SAFE_FILE = /^[a-z0-9][a-z0-9._-]*\.md$/i;

  return { norm, ip, TYPES, SIM_MODELS, KNOWN_KEYS, STEP_TYPES, parseBlock, parseStep, validate, scanActivities, SAFE_DIR, SAFE_FILE };
});
