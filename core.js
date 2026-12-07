
/* Bilancio ASD — logica contabile (senza interfaccia).
   Usato dalla pagina e dai test in Node. */
(function (root) {
  'use strict';

  // ---------------------------------------------------------------- utilità
  const r2 = (x) => Math.round((Number(x) || 0) * 100 + (x >= 0 ? 1e-7 : -1e-7)) / 100;
  const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? 0 : Number(v));
  const isNum = (v) => v !== null && v !== undefined && v !== '' && !isNaN(Number(v));
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();

  function fmt(v, opts) {
    // 1234.5 -> "1.234,50" ; opts.blankZero -> "" per zero
    const o = opts || {};
    if (v === null || v === undefined || v === '') return '';
    let x = r2(v);
    if (o.blankZero && Math.abs(x) < 0.005) return '';
    const neg = x < 0;
    x = Math.abs(x);
    const [i, d] = x.toFixed(2).split('.');
    const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '-' : '') + g + ',' + d;
  }
  function parseImporto(s) {
    if (typeof s === 'number') return s;
    let t = String(s || '').trim().replace(/[€\s]/g, '');
    if (!t) return null;
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    const v = Number(t);
    return isNaN(v) ? null : r2(v);
  }
  function fmtData(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return d + '/' + m + '/' + y;
  }
  function oggiISO() {
    const t = new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  }
  function addMonths(ym, k) {
    let [y, m] = ym.split('-').map(Number);
    m += k;
    while (m > 12) { m -= 12; y += 1; }
    while (m < 1) { m += 12; y -= 1; }
    return y + '-' + String(m).padStart(2, '0');
  }
  const ymLabel = (ym) => ym.slice(5, 7) + '/' + ym.slice(2, 4); // 2026-10 -> 10/26
  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const meseNome = (ym) => MESI[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4);

  // ---------------------------------------------------------------- schema di bilancio
  // Rendiconto Economico: sezioni e gruppi come nel foglio originale
  const RE = {
    costi: [
      { id: 'CI', label: 'COSTI ISTITUZIONALI', gruppi: [
        { id: 'tess', label: 'Tesseramento (affiliazioni e tessere)', single: true },
        { id: 'sede', label: 'Costi sede e impianti' },
        { id: 'gen', label: 'Costi generali' },
        { id: 'corsi', label: 'Corsi ed attività ricreativa' },
        { id: 'ofin', label: 'Oneri finanziari' }] },
      { id: 'CC', label: 'COSTI COMMERCIALI', gruppi: [
        { id: 'trib', label: 'Oneri tributari' },
        { id: 'manc', label: 'Manifestazioni e attività commerciali' }] }
    ],
    ricavi: [
      { id: 'RI', label: 'RICAVI ISTITUZIONALI', gruppi: [
        { id: 'quote', label: 'Quote sociali', single: true },
        { id: 'cpub', label: 'Contributi pubblici' },
        { id: 'cpriv', label: 'Contributi privati' },
        { id: 'att', label: 'Attività sportiva e ricreativa' },
        { id: 'pfin', label: 'Proventi finanziari' }] },
      { id: 'RC', label: 'RICAVI COMMERCIALI', gruppi: [
        { id: 'rpub', label: 'Ricavi pubblicitari' },
        { id: 'manr', label: 'Manifestazioni commerciali' },
        { id: 'serv', label: 'Prestazioni di servizi a terzi' }] }
    ]
  };
  const SP = {
    attivo: [
      { id: 'disp', label: 'DISPONIBILITÀ FINANZIARIE', evid: true },
      { id: 'cred', label: 'CREDITI' },
      { id: 'immo', label: 'IMMOBILIZZAZIONI' }],
    passivo: [
      { id: 'pfinz', label: 'PASSIVITÀ FINANZIARIE' },
      { id: 'deb', label: 'DEBITI' },
      { id: 'famm', label: 'FONDI AMMORTAMENTO' },
      { id: 'facc', label: 'FONDI ACCANTONAMENTO' }]
  };
  const TIPI = { C: 'Costo', R: 'Ricavo', A: 'Attività', P: 'Passività', N: 'Patrimonio netto' };

  function gruppiPerTipo(t) {
    if (t === 'C') return RE.costi.flatMap((s) => s.gruppi.map((g) => ({ ...g, sez: s.label })));
    if (t === 'R') return RE.ricavi.flatMap((s) => s.gruppi.map((g) => ({ ...g, sez: s.label })));
    if (t === 'A') return SP.attivo.map((g) => ({ ...g, sez: 'ATTIVITÀ' }));
    if (t === 'P') return SP.passivo.map((g) => ({ ...g, sez: 'PASSIVITÀ' }));
    return [];
  }

  // Piano dei conti predefinito (nomi identici al Libro Giornale originale)
  const C = (n, g, rpc, l) => ({ n, t: 'C', g, rpc: rpc || '', ...(l ? { l } : {}) });
  const R = (n, g, rpc, l) => ({ n, t: 'R', g, rpc: rpc || '', ...(l ? { l } : {}) });
  const A = (n, g, rpc, l, fin) => ({ n, t: 'A', g, rpc: rpc || '', ...(l ? { l } : {}), ...(fin ? { fin } : {}) });
  const P = (n, g, rpc, l) => ({ n, t: 'P', g, rpc: rpc || '', ...(l ? { l } : {}) });
  const N = (n) => ({ n, t: 'N', g: '', rpc: '' });
  const CONTI_DEFAULT = [
    // costi
    C('Tesseramento (affiliazioni e tessere)', 'tess', 'CA7'),
    C('Affitto sede', 'sede', 'CA3'),
    C('Spese manutenzione sede', 'sede', 'CA2'),
    C('Spese utilizzo impianti', 'sede', 'CA3'),
    C('Spese telefoniche', 'gen', 'CE2'),
    C('Spese postali', 'gen', 'CE2'),
    C('Energia elettrica, gas, acqua', 'gen', 'CE2'),
    C('Assicurazioni', 'gen', 'CA2'),
    C('Spese pulizia', 'gen', 'CA2'),
    C('Acquisto cancelleria', 'gen', 'CE7'),
    C('Spese di gestione', 'gen', 'CA2'),
    C('Spese varie', 'gen', 'CA1'),
    C('Spese per visite mediche', 'gen', 'CA2'),
    C('Compensi soci allenatori', 'corsi', 'CA2'),
    C('Compensi collaboratori', 'corsi', 'CA2'),
    C('Rimborso spese viaggio', 'corsi', 'CA2'),
    C('Materiali per attività sportiva', 'corsi', 'CA1'),
    C('Materiali di consumo', 'corsi', 'CA1'),
    C('Attrezzature per palestra', 'corsi', 'CA1'),
    C('Costi di pubblicità', 'corsi', 'CA2', 'Costi pubblicità attività sportive'),
    C('Iscrizioni e tasse gara', 'corsi', 'CA7'),
    C('Compensi giudici di gara', 'corsi', 'CA2'),
    C('Spese bancarie', 'ofin', 'CE2'),
    C('Imposta intrattenimento', 'trib', 'IM'),
    C('Imposte dirette (IRES e IRAP)', 'trib', 'IM'),
    C('Spese di gestione diverse', 'manc', 'CB2'),
    C('Spese per raccolte pubbliche di fondi', 'manc', 'CC2', 'Raccolte pubbliche di fondi'),
    // ricavi
    R('Quote sociali', 'quote', 'RA1'),
    R('Contributi statali', 'cpub', 'RA8'),
    R('Contributo Regione Piemonte', 'cpub', 'RA8', 'Contributi regionali'),
    R('Contributo Comune', 'cpub', 'RA8', 'Contributi Comune'),
    R('Contributi da convenzioni con Enti', 'cpub', 'RA8', 'Contributi da convenzioni con enti'),
    R('Donazioni ed erogazioni liberali', 'cpriv', 'RA4'),
    R('Contributi da soci e/o privati', 'cpriv', 'RA6'),
    R('Quote partecipazione attività sport.', 'att', 'RA2'),
    R('Quote partecipazione corsi', 'att', 'RA2'),
    R('Interessi attivi', 'pfin', 'RA10'),
    R('Ricavi da pubblicità', 'rpub', 'RB3'),
    R('Ricavi da sponsorizzazione', 'rpub', 'RB3'),
    R('Proventi da vendita biglietti', 'manr', 'RB3'),
    R('Raccolte pubbliche di fondi', 'manr', 'RC2'),
    R('Proventi da collaborazioni con terzi', 'serv', 'RB3'),
    R('Proventi da convenzioni con Enti', 'serv', 'RB5'),
    // attività
    A('Cassa Alessandria', 'disp', '', '', 'cassa'),
    A('Banca', 'disp', '', 'Banca, Paypal e Sumup', 'banca'),
    A('Clienti', 'cred'),
    A('Soci', 'cred'),
    A('Diversi', 'cred'),
    A('Fornitori c/anticipi', 'cred', '', 'Fornitori'),
    A('Fabbricati', 'immo', 'CF1'),
    A('Mobili arredi', 'immo', 'CF1'),
    A('Attrezzature', 'immo', 'CF1'),
    // passività
    P('Finanziamenti banche', 'pfinz', 'RF4'),
    P('Finanziamenti dai soci', 'pfinz', 'RF4'),
    P('Fornitori', 'deb'),
    P('Enti', 'deb'),
    P('Debiti diversi', 'deb', '', 'Diversi'),
    P('F.do amm.to fabbricati', 'famm', '', 'Fabbricati'),
    P('F.do amm.to mobili arredi', 'famm', '', 'Mobili arredi'),
    P('F.do amm.to attrezzature', 'famm', '', 'Attrezzature'),
    P('F.do svalutazione crediti', 'facc', '', 'Svalutazione crediti'),
    P('Debiti per TFR', 'facc'),
    // netto (scrittura di apertura)
    N("Avanzo dell'esercizio"),
    N('Fondo comune'),
    N('Disavanzo dell’esercizio')
  ];

  // Rendiconto per Cassa (modello ETS, righe come nel foglio originale)
  const L = (r, Lc, Ll, Rc, Rl) => ({ r, t: 'line', Lc, L: Ll, Rc, R: Rl });
  const RPC_ROWS = [
    { r: 5, t: 'hdr', L: 'USCITE', R: 'ENTRATE' },
    { r: 6, t: 'sec', L: 'A) Uscite da attività di interesse generale', R: 'A) Entrate da attività di interesse generale' },
    L(7, 'CA1', '1) Materie prime, sussidiarie, di consumo e di merci', 'RA1', '1) Entrate da quote associative e apporti dei fondatori'),
    L(8, 'CA2', '2) Servizi', 'RA2', '2) Entrate dagli associati per attività mutuali'),
    L(9, 'CA3', '3) Godimento beni di terzi', 'RA3', '3) Entrate per prestazioni di servizi e cessioni ad associati e fondatori'),
    L(10, 'CA4', '4) Personale', 'RA4', '4) Erogazioni liberali'),
    L(11, 'CA7', '5) Uscite diverse di gestione', 'RA5', '5) Entrate del 5 per mille'),
    L(12, null, null, 'RA6', '6) Contributi da soggetti privati'),
    L(13, null, null, 'RA7', '7) Entrate per prestazioni e cessioni a terzi'),
    L(14, null, null, 'RA8', '8) Contributi da enti pubblici'),
    L(15, null, null, 'RA9', '9) Entrate da contratti con enti pubblici'),
    L(16, null, null, 'RA10', '10) Altre entrate'),
    { r: 17, t: 'tot', Lsum: [7, 11], Rsum: [7, 16] },
    { r: 18, t: 'diff', R: 'Avanzo/disavanzo attività di interesse generale (+/-)', of: 17 },
    { r: 19, t: 'sec', L: 'B) Uscite da attività diverse', R: 'B) Entrate da attività diverse' },
    L(20, 'CB1', '1) Materie prime, sussidiarie, di consumo e di merci', 'RB1', '1) Entrate per prestazioni e cessioni ad associati e fondatori'),
    L(21, 'CB2', '2) Servizi', 'RB2', '2) Contributi da soggetti privati'),
    L(22, 'CB3', '3) Godimento beni di terzi', 'RB3', '3) Entrate per prestazioni e cessioni a terzi'),
    L(23, 'CB4', '4) Personale', 'RB4', '4) Contributi da enti pubblici'),
    L(24, 'CB7', '5) Uscite diverse di gestione', 'RB5', '5) Entrate da contratti con enti pubblici'),
    L(25, null, null, 'RB6', '6) Altre entrate'),
    { r: 26, t: 'tot', Lsum: [20, 25], Rsum: [20, 25] },
    { r: 27, t: 'diff', R: 'Avanzo/disavanzo attività diverse (+/-)', of: 26 },
    { r: 28, t: 'sec', L: 'C) Uscite da attività di raccolta fondi', R: 'C) Entrate da attività di raccolta fondi' },
    L(29, 'CC1', '1) Uscite per raccolte fondi abituali', 'RC1', '1) Entrate da raccolte fondi abituali'),
    L(30, 'CC2', '2) Uscite per raccolte fondi occasionali', 'RC2', '2) Entrate da raccolte fondi occasionali'),
    L(31, 'CC3', '3) Altre uscite', 'RC3', '3) Altre entrate'),
    { r: 32, t: 'tot', Lsum: [29, 31], Rsum: [29, 31] },
    { r: 33, t: 'diff', R: 'Avanzo/disavanzo attività di raccolta fondi (+/-)', of: 32 },
    { r: 34, t: 'sec', L: 'D) Uscite da attività finanziarie e patrimoniali', R: 'D) Entrate da attività finanziarie e patrimoniali' },
    L(35, 'CD1', '1) Su rapporti bancari', 'RD1', '1) Da rapporti bancari'),
    L(36, 'CD2', '2) Su investimenti finanziari', 'RD2', '2) Da investimenti finanziari'),
    L(37, 'CD3', '3) Su patrimonio edilizio', 'RD3', '3) Da patrimonio edilizio'),
    L(38, 'CD4', '4) Su altri beni patrimoniali', 'RD4', '4) Da altri beni patrimoniali'),
    L(39, 'CD6', '5) Altre uscite', 'RD5', '5) Altre entrate'),
    { r: 40, t: 'tot', Lsum: [35, 39], Rsum: [35, 39] },
    { r: 41, t: 'diff', R: 'Avanzo/disavanzo attività finanziarie e patrimoniali (+/-)', of: 40 },
    { r: 42, t: 'sec', L: 'E) Uscite di supporto generale', R: 'E) Entrate di supporto generale' },
    L(43, 'CE1', '1) Materie prime, sussidiarie, di consumo e di merci', 'RE1', '1) Entrate da distacco del personale'),
    L(44, 'CE2', '2) Servizi', 'RE2', '2) Altre entrate di supporto generale'),
    L(45, 'CE3', '3) Godimento beni di terzi', null, null),
    L(46, 'CE4', '4) Personale', null, null),
    L(47, 'CE7', '5) Uscite diverse di gestione', null, null),
    { r: 48, t: 'tot', Lsum: [43, 47], Rsum: [43, 47] },
    { r: 49, t: 'gtot', L: 'Totale uscite della gestione', R: 'Totale entrate della gestione', of: [17, 26, 32, 40, 48] },
    { r: 50, t: 'res', A: "Avanzo/disavanzo d'esercizio prima delle imposte (+/-)", f: 'gestione' },
    { r: 51, t: 'imp', code: 'IM', label: 'Imposte' },
    { r: 52, t: 'res', A: "Avanzo/disavanzo d'esercizio prima di investimenti e disinvestimenti patrimoniali e finanziamenti (+/-)", f: 'dopoImposte' },
    { r: 54, t: 'hdr2', L: 'Uscite da investimenti in immobilizzazioni o da deflussi di capitale di terzi', R: 'Entrate da disinvestimenti in immobilizzazioni o da flussi di capitale di terzi' },
    L(55, 'CF1', '1) Investimenti in immobilizzazioni inerenti alle attività di interesse generale', 'RF1', '1) Disinvestimenti di immobilizzazioni inerenti alle attività di interesse generale'),
    L(56, 'CF2', '2) Investimenti in immobilizzazioni inerenti alle attività diverse', 'RF2', '2) Disinvestimenti di immobilizzazioni inerenti alle attività diverse'),
    L(57, 'CF3', '3) Investimenti in attività finanziarie e patrimoniali', 'RF3', '3) Disinvestimenti di attività finanziarie e patrimoniali'),
    L(58, 'CF4', '4) Rimborso di finanziamenti per quota capitale e di prestiti', 'RF4', '4) Ricevimento di finanziamenti e di prestiti'),
    { r: 59, t: 'tot', Lsum: [55, 58], Rsum: [55, 58] },
    { r: 60, t: 'imp', code: 'IMRC', label: 'Imposte' },
    { r: 61, t: 'res', A: 'Avanzo/disavanzo da entrate e uscite per investimenti e disinvestimenti patrimoniali e finanziamenti (+/-)', f: 'investimenti' },
    { r: 63, t: 'dates' },
    { r: 64, t: 'res', A: "Avanzo/disavanzo d'esercizio prima di investimenti e disinvestimenti patrimoniali e finanziamenti (+/-)", f: 'ref52' },
    { r: 65, t: 'res', A: 'Avanzo/disavanzo da entrate e uscite per investimenti e disinvestimenti patrimoniali e finanziamenti (+/-)', f: 'ref61' },
    { r: 66, t: 'res', A: 'Avanzo/disavanzo complessivo (+/-)', f: 'complessivo' },
    { r: 68, t: 'dates' },
    { r: 69, t: 'cb', code: 'ACIV', label: 'Cassa e banca', bold: true },
    { r: 70, t: 'cb', code: 'ACIV3', label: 'Cassa', fin: 'cassa' },
    { r: 71, t: 'cb', code: 'ACIV1', label: 'Depositi bancari e postali', fin: 'banca' }
  ];
  const RPC_CODES = [];
  RPC_ROWS.forEach((row) => {
    if (row.t === 'line') {
      if (row.Lc) RPC_CODES.push({ code: row.Lc, label: row.L, side: 'U' });
      if (row.Rc) RPC_CODES.push({ code: row.Rc, label: row.R, side: 'E' });
    } else if (row.t === 'imp') RPC_CODES.push({ code: row.code, label: row.label + (row.code === 'IMRC' ? ' (investimenti)' : ''), side: 'U' });
  });
  const rpcSide = (code) => (code && (code[0] === 'R') ? 'E' : 'U');
  function rpcSection(code) {
    if (!code) return '';
    if (code === 'IM' || code === 'IMRC') return 'Imposte';
    const s = code[1];
    return { A: 'A) Interesse generale', B: 'B) Attività diverse', C: 'C) Raccolta fondi', D: 'D) Finanziarie e patrimoniali', E: 'E) Supporto generale', F: 'Investimenti e finanziamenti' }[s] || '';
  }

  // ---------------------------------------------------------------- regole del Rendiconto per Cassa
  // (documento «Rendiconto per cassa – regole di calcolo», ricavato dai file Bilancio 2024-2025 e 2025-2026)
  // Uscite: Dare − Avere del conto; entrate: Avere − Dare. Fuori dal rendiconto: la liquidità (Cassa Alessandria,
  // Banca), le partite di giro con i soci (conto Soci, a fine anno deve essere a zero) e la scrittura di apertura.
  const RPC_FUORI = new Set(['Cassa Alessandria', 'Banca', 'Soci', "Avanzo dell'esercizio", 'Fondo comune', 'Disavanzo dell’esercizio']);
  // conti con la voce già definita
  const RPC_DEFINITE = {
    'Materiali per attività sportiva': 'CA1', 'Spese varie': 'CA1', 'Materiali di consumo': 'CA1', 'Attrezzature per palestra': 'CA1',
    'Compensi soci allenatori': 'CA2', 'Spese di gestione': 'CA2',
    'Spese utilizzo impianti': 'CA3',
    'Tesseramento (affiliazioni e tessere)': 'CA7', 'Spese per raccolte pubbliche di fondi': 'CA7',
    'Spese bancarie': 'CE2', 'Spese telefoniche': 'CE2',
    'Quote sociali': 'RA1', 'Quote partecipazione attività sport.': 'RA2', 'Contributi da convenzioni con Enti': 'RA8', 'Interessi attivi': 'RA10'
  };
  // conti del piano non ancora usati: voce proposta, da confermare quando compaiono
  const RPC_PROPOSTE = {
    'Affitto sede': 'CA3', 'Compensi collaboratori': 'CA2', 'Rimborso spese viaggio': 'CA2', 'Spese per visite mediche': 'CA2',
    'Spese manutenzione sede': 'CA2', 'Spese pulizia': 'CA2', 'Spese postali': 'CE2', 'Spese di gestione diverse': 'CE7',
    'Imposta intrattenimento': 'CA7', 'Imposte dirette (IRES e IRAP)': 'IM',
    'Contributo Regione Piemonte': 'RA8', 'Contributo Comune': 'RA8', 'Donazioni ed erogazioni liberali': 'RA4',
    'Contributi da soci e/o privati': 'RA6', 'Quote partecipazione corsi': 'RA2',
    'Ricavi da pubblicità': 'RB3', 'Ricavi da sponsorizzazione': 'RB3', 'Proventi da collaborazioni con terzi': 'RB3',
    'Proventi da vendita biglietti': 'RC2'
  };
  const testoRegola = (t) => clean(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // conti che non vanno in una sola voce: ogni riga si assegna dalla descrizione (o dal lato), nell'ordine scritto;
  // null = nessuna regola: la voce va proposta e confermata
  const RPC_RIGHE = {
    'Costi di pubblicità': (rg) => {
      const t = testoRegola(rg.desc);
      if (/diritt/.test(t) && /affission/.test(t)) return { code: 'CE7', regola: 'diritto di pubblica affissione' };
      if (/manifest|\btel[oi]\b|roll\s*-?\s*up/.test(t)) return { code: 'CE1', regola: 'manifesti, telo, rollup' };
      if (/dominio|evento/.test(t)) return { code: 'CE2', regola: 'dominio web, eventi' };
      if (/divis[ae]|abbigliament|magliett|felp|\btut[ae]\b|pantaloncin|canott/.test(t)) return { code: 'CA1', regola: 'divise e abbigliamento per l’attività' };
      return null;
    },
    'Acquisto cancelleria': (rg) => {
      const t = testoRegola(rg.desc);
      return /carta\s*a5/.test(t) && /ricevut/.test(t) ? { code: 'CE1', regola: 'carta A5 per le ricevute' } : { code: 'CE7', regola: 'cancelleria' };
    },
    // in Dare: donazioni fatte dall'associazione; in Avere: entrate da raccolta fondi (da confermare)
    'Raccolte pubbliche di fondi': (rg) => (num(rg.dare) > 0 && !num(rg.avere) ? { code: 'CA7', regola: 'donazioni fatte dall’associazione (Dare)' } : null)
  };
  const RPC_PROPOSTE_RIGHE = { 'Costi di pubblicità': 'CE2', 'Raccolte pubbliche di fondi': 'RC2' };
  // voce proposta per un conto senza regola: quella del documento, poi quella del piano dei conti, poi dal nome
  function rpcProposta(c, nome, rg) {
    if (RPC_PROPOSTE[nome]) return RPC_PROPOSTE[nome];
    if (c && c.rpc) return c.rpc;
    const t = testoRegola(nome);
    const costo = c ? c.t === 'C' : num(rg && rg.dare) > 0;
    if (costo) {
      if (/affitt|noleggi|locazion|impiant|palestr/.test(t)) return 'CA3';
      if (/impost|tass[ae]|ires|irap/.test(t)) return 'IM';
      if (/banc|postal|telefon|internet|dominio|energia|luce|gas|acqua/.test(t)) return 'CE2';
      if (/cancelleri|gestione divers|amministr/.test(t)) return 'CE7';
      if (/material|attrezzatur|abbigliament|divis|merci|acquist/.test(t)) return 'CA1';
      if (/compens|rimbors|visit|manutenz|pulizi|assicuraz|serviz|consulen|allenator|istruttor|giudic/.test(t)) return 'CA2';
      return 'CA7';
    }
    if (/quote soci|associativ/.test(t)) return 'RA1';
    if (/quote|corsi|partecipaz/.test(t)) return 'RA2';
    if (/5 ?per ?mille|cinque per mille/.test(t)) return 'RA5';
    if (/donazion|erogazion|liberal/.test(t)) return 'RA4';
    if (/contribut/.test(t) && /regione|comune|ent[ie]|stat|pubblic|provinc|ministe/.test(t)) return 'RA8';
    if (/contribut/.test(t)) return 'RA6';
    if (/interess/.test(t)) return 'RA10';
    if (/pubblicit|sponsor|collaboraz/.test(t)) return 'RB3';
    if (/raccolt|bigliett|lotteri/.test(t)) return 'RC2';
    return 'RA10';
  }
  const chiaveRigaRpc = (op, i) => op.id + ':' + i;
  // voce del Rendiconto per Cassa di ogni riga del Libro Giornale.
  // stato: regola (regole definite), confermata (scelta nel programma), proposta (da accettare o cambiare),
  // conto (attività/passività con la voce nel piano dei conti), fuori (non entra nel rendiconto), senza (da sistemare)
  function imputazioniCassa(s, ops) {
    const cm = contoMap(s);
    const man = s.rpcRighe || {};
    const out = [];
    ops.forEach((op) => (op.righe || []).forEach((rg, i) => {
      const nome = rg.conto;
      if (!nome || (!num(rg.dare) && !num(rg.avere))) return;
      const c = cm.get(nome);
      const base = { op, i, rg, conto: nome };
      if (RPC_FUORI.has(nome) || (c && (c.t === 'N' || c.fin))) return;
      let code = null, stato, regola = '', riga = false;
      const mr = man[chiaveRigaRpc(op, i)];
      if (mr && mr.c && clean(mr.d || '') === clean(rg.desc || '')) { code = mr.c; stato = 'confermata'; riga = true; }
      else if (RPC_RIGHE[nome]) {
        riga = true;
        const x = RPC_RIGHE[nome](rg);
        if (x) { code = x.code; stato = 'regola'; regola = x.regola; }
        else { code = RPC_PROPOSTE_RIGHE[nome] || rpcProposta(c, nome, rg); stato = 'proposta'; }
      } else if (c && c.rpcOk && c.rpc) { code = c.rpc; stato = 'confermata'; }
      else if (RPC_DEFINITE[nome]) { code = RPC_DEFINITE[nome]; stato = 'regola'; }
      else if (!c || c.t === 'C' || c.t === 'R') { code = rpcProposta(c, nome, rg); stato = 'proposta'; }
      else if (c.rpc) { code = c.rpc; stato = 'conto'; }
      else stato = 'senza';
      const v = code ? (rpcSide(code) === 'E' ? r2(num(rg.avere) - num(rg.dare)) : r2(num(rg.dare) - num(rg.avere))) : 0;
      out.push({ ...base, code, stato, regola, riga, v });
    }));
    return out;
  }
  // voce che il programma usa per un conto intero (senza guardare le righe): per il piano dei conti
  function voceCassaConto(c) {
    if (!c || RPC_FUORI.has(c.n) || c.t === 'N' || c.fin) return { code: '', stato: 'fuori' };
    if (RPC_RIGHE[c.n]) return { code: '', stato: 'righe' };
    if (c.rpcOk && c.rpc) return { code: c.rpc, stato: 'confermata' };
    if (RPC_DEFINITE[c.n]) return { code: RPC_DEFINITE[c.n], stato: 'regola' };
    if (c.t === 'C' || c.t === 'R') return { code: rpcProposta(c, c.n), stato: 'proposta' };
    return { code: c.rpc || '', stato: c.rpc ? 'conto' : 'senza' };
  }

  // ---------------------------------------------------------------- impostazioni
  function nuoveImpostazioni(es) {
    const [y1, y2] = (es || '2026-2027').split('-').map(Number);
    return {
      nome: '',
      es: y1 + '-' + y2,
      inizio: y1 + '-09-01',
      fine: y2 + '-08-31',
      saldi: { cassa: 0, banca: 0 },
      fondo: 0,
      par: { quotaAssoc: 25, quotaMese: 50, sumup: 1.95, bonifico: 0.74, ricevute: true },
      conti: CONTI_DEFAULT.map((c) => ({ ...c })),
      rpcPrec: {},
      contributi: { entrate: [], uscite: [] }
    };
  }
  function mesiEsercizio(s) {
    const out = [];
    let ym = s.inizio.slice(0, 7);
    const end = s.fine.slice(0, 7);
    for (let i = 0; i < 24 && ym <= end; i++) { out.push(ym); ym = addMonths(ym, 1); }
    return out;
  }
  function chiaveMese(op, s) {
    if (op.data && op.data >= s.inizio && op.data <= s.fine) return 'm-' + op.data.slice(0, 7);
    return 'm-altro';
  }
  function contoMap(s) {
    const m = new Map();
    s.conti.forEach((c) => m.set(c.n, c));
    return m;
  }
  function contoFin(s, ruolo) {
    return s.conti.find((c) => c.fin === ruolo) || { n: ruolo === 'cassa' ? 'Cassa Alessandria' : 'Banca', l: '' };
  }
  const etichetta = (c) => (c && (c.l || c.n)) || '';

  // ---------------------------------------------------------------- operazioni
  function ordina(ops) {
    return ops.slice().sort((a, b) => (a.ord - b.ord) || String(a.id).localeCompare(String(b.id)));
  }
  function numera(sorted) {
    const base = sorted[0] && sorted[0].tipo === 'apertura' ? 0 : 1;
    sorted.forEach((o, i) => { o._n = i + base; });
    return sorted;
  }
  function totaliOp(op) {
    let d = 0, a = 0;
    op.righe.forEach((r) => { d += num(r.dare); a += num(r.avere); });
    return { dare: r2(d), avere: r2(a), diff: r2(d - a) };
  }
  function saldiConti(ops) {
    const bal = new Map();
    ops.forEach((op) => op.righe.forEach((r) => {
      if (!r.conto) return;
      const b = bal.get(r.conto) || { d: 0, a: 0, n: 0 };
      b.d += num(r.dare); b.a += num(r.avere); b.n += 1;
      bal.set(r.conto, b);
    }));
    bal.forEach((b) => { b.d = r2(b.d); b.a = r2(b.a); });
    return bal;
  }
  function valoreConto(c, bal) {
    const b = bal.get(c.n);
    if (!b) return 0;
    return (c.t === 'C' || c.t === 'A') ? r2(b.d - b.a) : r2(b.a - b.d);
  }

  // Registro cassa derivato dal Libro Giornale
  function registroCassa(sortedOps, s) {
    const cassa = contoFin(s, 'cassa').n, banca = contoFin(s, 'banca').n;
    let sc = num(s.saldi.cassa), sb = num(s.saldi.banca);
    const rows = [];
    const te = { ce: 0, cu: 0, be: 0, bu: 0 };
    sortedOps.forEach((op) => {
      let nc = 0, nb = 0, tocca = false;
      op.righe.forEach((r) => {
        if (r.conto === cassa) { nc += num(r.dare) - num(r.avere); tocca = true; }
        if (r.conto === banca) { nb += num(r.dare) - num(r.avere); tocca = true; }
      });
      if (!tocca) return;
      nc = r2(nc); nb = r2(nb);
      const row = {
        op, n: op._n, data: op.data, desc: op.descCassa || descCassaAuto(op),
        ce: nc > 0 ? nc : 0, cu: nc < 0 ? -nc : 0, be: nb > 0 ? nb : 0, bu: nb < 0 ? -nb : 0
      };
      sc = r2(sc + nc); sb = r2(sb + nb);
      row.sc = sc; row.sb = sb;
      te.ce += row.ce; te.cu += row.cu; te.be += row.be; te.bu += row.bu;
      rows.push(row);
    });
    Object.keys(te).forEach((k) => { te[k] = r2(te[k]); });
    return { rows, finale: { cassa: sc, banca: sb }, totali: te };
  }
  function descCassaAuto(op) {
    const first = op.righe.find((r) => !/^(Versamento in|Pagamento per|Spese transazione)/i.test(r.desc || ''));
    return clean((first || op.righe[0] || {}).desc || '');
  }

  // ---------------------------------------------------------------- report
  function rendicontoEconomico(s, bal) {
    const lato = (sezioni, tipo) => sezioni.map((sez) => {
      const gruppi = sez.gruppi.map((g) => {
        const conti = s.conti.filter((c) => c.t === tipo && c.g === g.id);
        const voci = conti.map((c) => ({ conto: c, label: etichetta(c), v: valoreConto(c, bal) }));
        const v = r2(voci.reduce((x, y) => x + y.v, 0));
        const single = g.single && conti.length <= 1;
        return { ...g, voci, v, single };
      });
      return { ...sez, gruppi, v: r2(gruppi.reduce((x, y) => x + y.v, 0)) };
    });
    const costi = lato(RE.costi, 'C');
    const ricavi = lato(RE.ricavi, 'R');
    const totC = r2(costi.reduce((x, y) => x + y.v, 0));
    const totR = r2(ricavi.reduce((x, y) => x + y.v, 0));
    const saldo = r2(totR - totC);
    return { costi, ricavi, totC, totR, saldo, avanzo: saldo > 0 ? saldo : 0, disavanzo: saldo < 0 ? -saldo : 0 };
  }
  function statoPatrimoniale(s, bal, re) {
    const lato = (gruppi, tipo) => gruppi.map((g) => {
      const conti = s.conti.filter((c) => c.t === tipo && c.g === g.id);
      const voci = conti.map((c) => {
        let v = valoreConto(c, bal);
        if (c.fin === 'cassa') v = r2(v + num(s.saldi.cassa));
        if (c.fin === 'banca') v = r2(v + num(s.saldi.banca));
        return { conto: c, label: etichetta(c), v };
      });
      return { ...g, voci, v: r2(voci.reduce((x, y) => x + y.v, 0)) };
    });
    const attivo = lato(SP.attivo, 'A');
    const passivo = lato(SP.passivo, 'P');
    const totA = r2(attivo.reduce((x, y) => x + y.v, 0));
    const totP = r2(passivo.reduce((x, y) => x + y.v, 0));
    const fondo = num(s.fondo);
    const parA = r2(totA + re.disavanzo);
    const parP = r2(totP + re.avanzo + fondo);
    return { attivo, passivo, totA, totP, fondo, avanzo: re.avanzo, disavanzo: re.disavanzo, parA, parP, quadra: Math.abs(parA - parP) < 0.005 };
  }
  function rendicontoCassa(s, bal, finali, ops, re) {
    const cur = {};
    const imp = imputazioniCassa(s, ops || []);
    imp.forEach((x) => { if (x.code) cur[x.code] = r2((cur[x.code] || 0) + x.v); });
    const prev = s.rpcPrec || {};
    const val = (side, code) => num(side === 'cur' ? cur[code] : prev[code]);
    const out = { cur: {}, prev: {} };
    ['cur', 'prev'].forEach((k) => {
      const V = out[k];
      const lineVal = (rowNum, lato) => {
        const row = RPC_ROWS.find((x) => x.r === rowNum);
        const code = lato === 'L' ? row.Lc : row.Rc;
        return code ? val(k, code) : 0;
      };
      const sum = (rng, lato) => {
        let t = 0;
        for (let r = rng[0]; r <= rng[1]; r++) {
          const row = RPC_ROWS.find((x) => x.r === r);
          if (row && row.t === 'line') t += lineVal(r, lato);
        }
        return r2(t);
      };
      RPC_ROWS.forEach((row) => {
        if (row.t === 'tot') { V['L' + row.r] = sum(row.Lsum, 'L'); V['R' + row.r] = sum(row.Rsum, 'R'); }
      });
      RPC_ROWS.forEach((row) => {
        if (row.t === 'diff') V['R' + row.r] = r2(V['R' + row.of] - V['L' + row.of]);
        if (row.t === 'gtot') {
          V['L' + row.r] = r2(row.of.reduce((x, r) => x + V['L' + r], 0));
          V['R' + row.r] = r2(row.of.reduce((x, r) => x + V['R' + r], 0));
        }
        if (row.t === 'imp') V['R' + row.r] = val(k, row.code);
      });
      V.R50 = r2(V.R49 - V.L49);
      V.R52 = r2(V.R50 - V.R51);
      V.R61 = r2(V.R59 - V.L59 - V.R60);
      V.R64 = V.R52;
      V.R65 = V.R61;
      V.R66 = r2(V.R64 + V.R65);
      V.R70 = k === 'cur' ? finali.cassa : num(s.saldi.cassa);
      V.R71 = k === 'cur' ? finali.banca : num(s.saldi.banca);
    });
    out.codes = { cur, prev };
    // imputazioni da confermare: per conto (tutte le righe insieme) o per riga (conti divisi per descrizione)
    const perConto = new Map();
    const proposte = [];
    imp.filter((x) => x.stato === 'proposta').forEach((x) => {
      if (x.riga) { proposte.push({ tipo: 'riga', chiave: chiaveRigaRpc(x.op, x.i), conto: x.conto, code: x.code, v: x.v, d: num(x.rg.dare), a: num(x.rg.avere), desc: x.rg.desc || '', data: x.op.data, n: x.op._n, opId: x.op.id }); return; }
      const p = perConto.get(x.conto) || { tipo: 'conto', chiave: x.conto, conto: x.conto, code: x.code, v: 0, d: 0, a: 0, righe: 0 };
      p.v = r2(p.v + x.v); p.d = r2(p.d + num(x.rg.dare)); p.a = r2(p.a + num(x.rg.avere)); p.righe++;
      perConto.set(x.conto, p);
    });
    out.proposte = Array.from(perConto.values()).concat(proposte);
    out.imp = imp;
    // controllo di quadratura: avanzo complessivo = variazione di cassa e banca = avanzo del Rendiconto Economico
    const ini = r2(num(s.saldi.cassa) + num(s.saldi.banca)), fin = r2(num(finali.cassa) + num(finali.banca));
    const senza = new Map();
    imp.filter((x) => x.stato === 'senza').forEach((x) => { const b = senza.get(x.conto) || { conto: x.conto, d: 0, a: 0 }; b.d = r2(b.d + num(x.rg.dare)); b.a = r2(b.a + num(x.rg.avere)); senza.set(x.conto, b); });
    const bs = bal.get('Soci');
    const avEc = re ? r2(num(re.avanzo) - num(re.disavanzo)) : null;
    out.controllo = {
      avanzo: out.cur.R66, inizio: ini, fine: fin, variazione: r2(fin - ini),
      quadra: Math.abs(out.cur.R66 - r2(fin - ini)) < 0.005,
      avanzoEc: avEc, ugualeEc: avEc === null || Math.abs(out.cur.R66 - avEc) < 0.005,
      soci: bs ? r2(bs.d - bs.a) : 0,
      senza: Array.from(senza.values()).filter((b) => Math.abs(b.d - b.a) > 0.004)
    };
    return out;
  }

  function calcola(s, ops) {
    const sorted = numera(ordina(ops));
    const bal = saldiConti(sorted);
    const cassa = registroCassa(sorted, s);
    const re = rendicontoEconomico(s, bal);
    const sp = statoPatrimoniale(s, bal, re);
    const rpc = rendicontoCassa(s, bal, cassa.finale, sorted, re);
    const cm = contoMap(s);
    const avvisi = [];
    bal.forEach((b, nome) => {
      const c = cm.get(nome);
      if (!c) avvisi.push({ tipo: 'conto', conto: nome, msg: 'Il conto «' + nome + '» è usato nel Libro Giornale ma non è nel piano dei conti.' });
      else if (c.t !== 'N' && !c.g) avvisi.push({ tipo: 'gruppo', conto: nome, msg: 'Il conto «' + nome + '» non è collegato a nessuna voce di bilancio.' });
    });
    if (rpc.proposte.length) avvisi.push({ tipo: 'rpc', msg: 'Rendiconto per Cassa: ' + (rpc.proposte.length === 1 ? '1 imputazione proposta da confermare' : rpc.proposte.length + ' imputazioni proposte da confermare') + ' (voci di entrata o di uscita senza una regola).' });
    const sbil = [];
    sorted.forEach((op) => { const t = totaliOp(op); if (Math.abs(t.diff) > 0.004) sbil.push(op); });
    if (sbil.length) avvisi.push({ tipo: 'sbilancio', msg: sbil.length + ' operazion' + (sbil.length > 1 ? 'i non quadrano' : 'e non quadra') + ' (Dare ≠ Avere): n. ' + sbil.map((o) => o._n).join(', ') });
    let td = 0, ta = 0;
    bal.forEach((b) => { td += b.d; ta += b.a; });
    return { sorted, bal, cassa, re, sp, rpc, avvisi, totDare: r2(td), totAvere: r2(ta) };
  }

  // ---------------------------------------------------------------- soci
  const RX_ASSOC = /^Quota associa(?:zione|tiva)\s+socio\s+(.+?)\s*$/i;
  const RX_PART = /^Quota partecip(?:\.|azione)\s+(att\.\s*sport\.|corsi)\s+socio\s+(.+?)\s+(\d{2}(?:\/\d{2})?(?:-\d{2}\/\d{2})?)\s*$/i;
  // descrizioni senza mese (es. "… socio Rossi M./26"): importo valido, mese sconosciuto
  const RX_PART_NOMESE = /^Quota partecip(?:\.|azione)\s+(att\.\s*sport\.|corsi)\s+socio\s+(.+?)\s*(?:\/\d{2})?\s*$/i;
  function parsePeriodo(p) {
    const m = /^(\d{2})(?:\/(\d{2}))?(?:-(\d{2})\/(\d{2}))?$/.exec(p || '');
    if (!m) return [];
    let m1 = m[1], y1 = m[2], m2 = m[3], y2 = m[4];
    if (!y1 && !y2) return [];
    if (!y1) y1 = y2;
    const a = '20' + y1 + '-' + m1;
    if (!m2) return [a];
    const b = '20' + y2 + '-' + m2;
    const out = [];
    let x = a;
    for (let i = 0; i < 24 && x <= b; i++) { out.push(x); x = addMonths(x, 1); }
    return out;
  }
  function formatPeriodo(a, b) {
    if (!a) return '';
    if (!b || b === a) return ymLabel(a);
    if (a.slice(0, 4) === b.slice(0, 4)) return a.slice(5, 7) + '-' + b.slice(5, 7) + '/' + a.slice(2, 4);
    return ymLabel(a) + '-' + ymLabel(b);
  }
  const chiaveSocio = (n) => clean(n).toLowerCase();
  // mesi segnati a mano come pagati su un'operazione (la descrizione resta com'è):
  // op.mesiForzati = [{ socio: 'Rossi M.', mesi: ['2026-10'] }]
  function mesiForzatiOp(op) {
    return (Array.isArray(op.mesiForzati) ? op.mesiForzati : []).filter((x) => x && clean(x.socio) && Array.isArray(x.mesi) && x.mesi.length);
  }
  // nomi dei soci che compaiono nelle quote di un'operazione
  function sociOperazione(op) {
    const out = [];
    (op.righe || []).forEach((r) => {
      const d = clean(r.desc);
      const m = RX_ASSOC.exec(d) || RX_PART.exec(d) || RX_PART_NOMESE.exec(d);
      if (!m) return;
      const nome = clean(RX_ASSOC.test(d) ? m[1] : m[2]);
      if (!out.some((x) => chiaveSocio(x) === chiaveSocio(nome))) out.push(nome);
    });
    return out;
  }
  function situazioneSoci(sortedOps) {
    const soci = new Map();
    const get = (nome) => {
      const k = chiaveSocio(nome);
      if (!soci.has(k)) soci.set(k, { nome: clean(nome), assoc: [], part: [], mesi: new Set(), forzati: new Map(), totale: 0, ultimo: null });
      return soci.get(k);
    };
    sortedOps.forEach((op) => {
      const partOp = new Map();
      op.righe.forEach((r) => {
        const d = clean(r.desc);
        let m = RX_ASSOC.exec(d);
        const imp = r2(num(r.avere) - num(r.dare));
        if (m) {
          const s = get(m[1]);
          s.assoc.push({ data: op.data, n: op._n, importo: imp });
          s.totale = r2(s.totale + imp);
          s.ultimo = op.data || s.ultimo;
          return;
        }
        m = RX_PART.exec(d) || RX_PART_NOMESE.exec(d);
        if (m) {
          const s = get(m[2]);
          const mesi = m[3] ? parsePeriodo(m[3]) : [];
          if (!mesi.length) s.senzaMese = (s.senzaMese || 0) + 1;
          const v = { data: op.data, n: op._n, importo: imp, mesi, tipo: /corsi/i.test(m[1]) ? 'corsi' : 'att', conto: r.conto };
          s.part.push(v);
          partOp.set(chiaveSocio(m[2]), v);
          mesi.forEach((x) => s.mesi.add(x));
          s.totale = r2(s.totale + imp);
          s.ultimo = op.data || s.ultimo;
        }
      });
      mesiForzatiOp(op).forEach((f) => {
        const s = get(f.socio);
        const v = partOp.get(chiaveSocio(f.socio));
        // la quota di quell'operazione copre anche i mesi segnati a mano (per la quota mensile proposta)
        if (v) v.mesi = Array.from(new Set(v.mesi.concat(f.mesi))).sort();
        f.mesi.forEach((x) => { s.mesi.add(x); s.forzati.set(x, op._n); });
      });
    });
    return soci;
  }
  function statoSocio(soci, nome, s) {
    const x = soci.get(chiaveSocio(nome));
    if (!x) return { nuovo: true, assoc: null, mesi: [], prossimo: null, quotaMese: null };
    const mesi = Array.from(x.mesi).sort();
    const last = x.part[x.part.length - 1];
    const quotaMese = last && last.mesi.length ? r2(last.importo / last.mesi.length) : null;
    const meseEs = mesiEsercizio(s);
    const ni = nonIncassareSocio(s, x.nome);
    let prossimo = null;
    if (mesi.length) {
      const nx = addMonths(mesi[mesi.length - 1], 1);
      prossimo = nx;
      // salta i mesi da non incassare (grigi nel registro), se dopo ne resta uno da pagare
      // fin dove arrivano le colonne dei suoi corsi (il basket finisce a maggio): oltre non si salta
      const fino = ni.fino || (s && s.registro && s.registro.nonIncassare && s.registro.nonIncassare.fino) || meseEs[meseEs.length - 1];
      let y = nx;
      while (ni.mesi.has(y) && y <= fino) y = addMonths(y, 1);
      if (y <= fino) prossimo = y;
    }
    if (!prossimo || prossimo < meseEs[0]) prossimo = null;
    return { nuovo: false, nome: x.nome, assoc: x.assoc[x.assoc.length - 1] || null, assocNonDovuta: !x.assoc.length && ni.assoc, nonIncassare: ni.mesi, mesi, prossimo, quotaMese, tipo: last ? last.tipo : 'att', totale: x.totale };
  }

  // ---------------------------------------------------------------- generatori di scritture
  function commissione(importo, pct) {
    return Math.round(num(importo) * num(pct) + 1e-7) / 100;
  }
  function joinSoci(nomi) {
    const n = nomi.map((x) => 'socio ' + x);
    if (n.length <= 1) return n.join('');
    return n.slice(0, -1).join(', ') + ' e ' + n[n.length - 1];
  }
  const versamento = (fin, s) => (fin === 'cassa' ? 'Versamento in ' + contoFin(s, 'cassa').n.replace(/^Cassa/, 'cassa') : 'Versamento in banca');
  const pagamento = (fin, s) => (fin === 'cassa' ? 'Pagamento per ' + contoFin(s, 'cassa').n.replace(/^Cassa/, 'cassa') : 'Pagamento per banca');

  // form: {data, mezzo:'contanti'|'banca'|'sumup', commissione, soci:[{nome, assoc, impAssoc, part, tipoPart, da, a, impPart, ric}]}
  function scritturaQuote(f, s) {
    const righe = [];
    let tot = 0;
    const nomi = [];
    let anyAssoc = false, anyPart = false, anyCorsi = false;
    const periodi = new Set();
    (f.soci || []).forEach((so) => {
      const nome = clean(so.nome);
      if (!nome) return;
      let first = true;
      const lr = s.par.ricevute ? leggiNumeroRic(so.ric) : null;
      const ric = lr ? lr.n : null;
      const conBis = (riga) => (riga.ric !== null && lr && lr.bis ? { ...riga, ricBis: lr.bis } : riga);
      if (so.assoc && num(so.impAssoc) > 0) {
        righe.push(conBis({ desc: 'Quota associazione socio ' + nome, dare: null, avere: r2(so.impAssoc), conto: 'Quote sociali', ric: first ? ric : null }));
        first = false; tot += num(so.impAssoc); anyAssoc = true;
      }
      if (so.part && num(so.impPart) > 0 && so.da) {
        const per = formatPeriodo(so.da, so.a || so.da);
        const corsi = so.tipoPart === 'corsi';
        righe.push(conBis({
          desc: (corsi ? 'Quota partecip. corsi socio ' : 'Quota partecip. att. sport. socio ') + nome + ' ' + per,
          dare: null, avere: r2(so.impPart), conto: corsi ? 'Quote partecipazione corsi' : 'Quote partecipazione attività sport.', ric: first ? ric : null
        }));
        first = false; tot += num(so.impPart); anyPart = true; if (corsi) anyCorsi = true; periodi.add(per);
      }
      if (!first && !nomi.includes(nome)) nomi.push(nome);
    });
    tot = r2(tot);
    if (!righe.length) return { righe: [], descCassa: '', totale: 0, netto: 0, comm: 0 };
    // come nel Libro Giornale: prima tutte le quote associative, poi le quote di partecipazione
    righe.sort((a, b) => (a.conto === 'Quote sociali' ? 0 : 1) - (b.conto === 'Quote sociali' ? 0 : 1));
    const { netto, comm } = chiudiIncasso(righe, tot, f, s);
    const parti = [];
    if (anyAssoc) parti.push('Quota assoc.');
    if (anyPart) parti.push((anyCorsi ? 'Quota part. corsi' : 'Quota part. att. sport.') + ' - ' + Array.from(periodi).join(', '));
    const descCassa = parti.join(' + ') + ' ' + joinSoci(nomi);
    return { righe, descCassa, totale: tot, netto, comm };
  }
  // chiusura di un incasso: la commissione SumUp (se c'è) e il versamento del netto in cassa o in banca → { netto, comm }
  function chiudiIncasso(righe, tot, f, s) {
    const fin = f.mezzo === 'contanti' ? 'cassa' : 'banca';
    let comm = 0;
    if (f.mezzo === 'sumup') {
      comm = isNum(f.commissione) ? r2(f.commissione) : commissione(tot, s.par.sumup);
      if (comm > 0) righe.push({ desc: 'Spese transazione pagamento elettronico SumUp', dare: comm, avere: null, conto: 'Spese bancarie', ric: null });
    }
    const netto = r2(tot - comm);
    righe.push({ desc: versamento(fin, s), dare: netto, avere: null, conto: contoFin(s, fin).n, ric: null });
    return { netto, comm };
  }
  // form: {data, mezzo:'contanti'|'bonifico'|'banca', voci:[{desc, conto, importo}], commissione, conComm}
  function scritturaSpesa(f, s) {
    const righe = [];
    let tot = 0;
    (f.voci || []).forEach((v) => {
      if (!clean(v.desc) && !num(v.importo)) return;
      righe.push({ desc: clean(v.desc), dare: r2(v.importo), avere: null, conto: v.conto, ric: null });
      tot += num(v.importo);
    });
    if (!righe.length) return { righe: [], descCassa: '', totale: 0 };
    if (f.mezzo === 'bonifico' && f.conComm && num(f.commissione) > 0) {
      righe.push({ desc: 'Spese bancarie per bonifico', dare: r2(f.commissione), avere: null, conto: 'Spese bancarie', ric: null });
      tot += num(f.commissione);
    }
    tot = r2(tot);
    const fin = f.mezzo === 'contanti' ? 'cassa' : 'banca';
    righe.push({ desc: pagamento(fin, s), dare: null, avere: tot, conto: contoFin(s, fin).n, ric: null });
    const descs = (f.voci || []).map((v) => clean(v.desc)).filter(Boolean);
    const descCassa = descs.length > 1 && descs.every((d) => d === descs[0]) ? descs[0] : descs.join(' + ');
    return { righe, descCassa, totale: tot };
  }
  // form: {data, mezzo:'contanti'|'banca'|'sumup', voci:[{desc, conto, importo}], commissione}
  function scritturaIncasso(f, s) {
    const righe = [];
    let tot = 0;
    (f.voci || []).forEach((v) => {
      if (!clean(v.desc) && !num(v.importo)) return;
      righe.push({ desc: clean(v.desc), dare: null, avere: r2(v.importo), conto: v.conto, ric: null });
      tot += num(v.importo);
    });
    tot = r2(tot);
    if (!righe.length) return { righe: [], descCassa: '', totale: 0 };
    const { comm } = chiudiIncasso(righe, tot, f, s);
    const descs = (f.voci || []).map((v) => clean(v.desc)).filter(Boolean);
    return { righe, descCassa: descs.join(' + '), totale: tot, comm };
  }
  // form: {data, verso:'versamento'|'prelievo', importo}
  function scritturaGiroconto(f, s) {
    const imp = r2(f.importo);
    if (!(imp > 0)) return { righe: [], descCassa: '', totale: 0 };
    const cassa = contoFin(s, 'cassa').n, banca = contoFin(s, 'banca').n;
    if (f.verso === 'prelievo') {
      return {
        righe: [
          { desc: versamento('cassa', s), dare: imp, avere: null, conto: cassa, ric: null },
          { desc: pagamento('banca', s), dare: null, avere: imp, conto: banca, ric: null }],
        descCassa: 'Prelievo da c/c bancario per ' + cassa.replace(/^Cassa/, 'cassa'), totale: imp
      };
    }
    return {
      righe: [
        { desc: 'Versamento in banca', dare: imp, avere: null, conto: banca, ric: null },
        { desc: pagamento('cassa', s), dare: null, avere: imp, conto: cassa, ric: null }],
      descCassa: 'Versamento ' + cassa.replace(/^Cassa/, 'cassa') + ' su c/c bancario', totale: imp
    };
  }
  function prossimaRicevuta(sortedOps) {
    let mx = 0;
    sortedOps.forEach((op) => op.righe.forEach((r) => { if (isNum(r.ric)) mx = Math.max(mx, Number(r.ric)); }));
    return mx + 1;
  }
  // numero di ricevuta: intero, con un'eventuale aggiunta («bis», «ter»…) per le ricevute fuori ordine.
  // Nella riga del Libro Giornale: ric (numero) e ricBis (aggiunta, solo se c'è).
  function leggiNumeroRic(t) {
    if (isNum(t)) return Number(t) > 0 && Number.isInteger(Number(t)) ? { n: Number(t), bis: null } : null;
    const m = /^\s*(\d{1,6})\s*[-/]?\s*([A-Za-z]{1,10})?\s*$/.exec(String(t == null ? '' : t));
    return m && Number(m[1]) > 0 ? { n: Number(m[1]), bis: m[2] ? m[2].toLowerCase() : null } : null;
  }
  const testoRic = (n, bis) => (isNum(n) ? String(Number(n)) + (bis ? ' ' + bis : '') : '');
  const testoRicRiga = (r) => testoRic(r && r.ric, r && r.ricBis);
  // la riga con il numero di ricevuta (o senza, con n = null)
  function rigaConRic(r, n, bis) {
    const x = { ...r, ric: isNum(n) ? Number(n) : null };
    if (isNum(n) && bis) x.ricBis = bis; else delete x.ricBis;
    return x;
  }

  // Suggerimenti dalle registrazioni precedenti
  function storicoVoci(sortedOps, s) {
    const cm = contoMap(s);
    const map = new Map();
    sortedOps.forEach((op) => {
      const finR = op.righe.find((r) => { const c = cm.get(r.conto); return c && c.fin; });
      op.righe.forEach((r) => {
        const c = cm.get(r.conto);
        if (!c || (c.t !== 'C' && c.t !== 'R')) return;
        const d = clean(r.desc);
        if (!d || RX_ASSOC.test(d) || RX_PART.test(d) || RX_PART_NOMESE.test(d) || /^Spese (transazione|bancarie per bonifico)/i.test(d)) return;
        const k = d.toLowerCase();
        const e = map.get(k) || { desc: d, volte: 0 };
        e.volte += 1;
        e.conto = r.conto;
        e.tipo = c.t;
        e.importo = c.t === 'C' ? num(r.dare) : num(r.avere);
        e.fin = finR ? cm.get(finR.conto).fin : null;
        e.bonifico = op.righe.some((x) => /^Spese bancarie per bonifico/i.test(x.desc || ''));
        e.data = op.data;
        map.set(k, e);
      });
    });
    return map;
  }

  // ---------------------------------------------------------------- registro dei pagamenti dei corsi
  // File Excel con un foglio per corso: intestazione «Nominativo … I S O N D G F M A M G L»
  // (I = iscrizione, poi i mesi dell'esercizio da settembre). In ogni cella la data del pagamento
  // (gg/mm, eventualmente seguita dall'importo) e lo sfondo che indica il mezzo, come nella legenda
  // in fondo al foglio: verde POS/SumUp, giallo banca, senza colore contanti.
  const REG_LEGENDA = { POS: 'sumup', SUMUP: 'sumup', CARTA: 'sumup', BANCA: 'banca', BONIFICO: 'banca', CASH: 'contanti', CONTANTI: 'contanti', PAYPAL: 'paypal', SATISPAY: 'satispay' };
  const REG_COLORI = { FF92D050: 'sumup', FFFFFF00: 'banca', FFFFC000: 'paypal', FF00B0F0: 'satispay' };
  // «allenatore»: contanti incassati dall'allenatore e non ancora consegnati in cassa
  const REG_MEZZI = { contanti: 'Contanti', allenatore: 'Contanti presso l’allenatore', sumup: 'SumUp (carta)', banca: 'Bonifico', paypal: 'PayPal', satispay: 'Satispay' };
  const INIZIALI_MESI = ['G', 'F', 'M', 'A', 'M', 'G', 'L', 'A', 'S', 'O', 'N', 'D'];
  const mezzoScrittura = (m) => (m === 'contanti' || m === 'allenatore' ? 'contanti' : m === 'sumup' ? 'sumup' : m ? 'banca' : null);
  // contanti non ancora in cassa: operazioni segnate «daConsegnare» e importo entrato in cassa
  function contantiDaConsegnare(sortedOps, s) {
    const cassa = contoFin(s, 'cassa').n;
    const ops = sortedOps.filter((op) => op.daConsegnare).map((op) => ({ op, importo: r2(op.righe.reduce((t, r) => t + (r.conto === cassa ? num(r.dare) - num(r.avere) : 0), 0)) }));
    return { ops, totale: r2(ops.reduce((t, x) => t + x.importo, 0)) };
  }
  // data di consegna scritta nella nota del pagamento dall'app («consegnato il 05/11/2026»)
  function dataConsegna(nota) {
    const m = /consegnat\w*\s+(?:in cassa\s+)?il\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(String(nota || ''));
    return m ? m[3] + '-' + pad2(m[2]) + '-' + pad2(m[1]) : null;
  }
  const pad2 = (x) => String(x).padStart(2, '0');
  const isoUTC = (d) => d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());

  function coloreCella(cell) {
    const f = cell && cell.fill;
    if (!f || f.type !== 'pattern' || !f.pattern || f.pattern === 'none') return null;
    const c = f.fgColor || {};
    if (c.argb) { const a = String(c.argb).toUpperCase(); return /^(FF|00)FFFFFF$/.test(a) ? null : a; }
    if (c.theme !== undefined) { const t = Math.round((c.tint || 0) * 100) / 100; return c.theme === 0 && !t ? null : 'T' + c.theme + (t ? ':' + t : ''); }
    if (c.indexed !== undefined) return c.indexed === 64 || c.indexed === 9 ? null : 'I' + c.indexed;
    return null;
  }
  function valoreCella(cell) {
    let v = cell ? cell.value : null;
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if (Array.isArray(v.richText)) v = v.richText.map((t) => t.text).join('');
      else if ('result' in v) v = v.result;
      else if (typeof v.text === 'string') v = v.text;
      else v = null;
    }
    return v;
  }
  // rosso: FF0000, C00000 e tonalità vicine
  function rosso(k) {
    if (!k || !/^[0-9A-F]{8}$/.test(k)) return false;
    const r = parseInt(k.slice(2, 4), 16), g = parseInt(k.slice(4, 6), 16), b = parseInt(k.slice(6, 8), 16);
    return r >= 0xB0 && g <= 0x60 && b <= 0x60;
  }
  // grigio: mesi (o iscrizione) che non verranno pagati. Bianco scurito, nero schiarito o un grigio neutro
  function grigio(k) {
    if (!k) return false;
    const m = /^T(\d+)(?::(-?[\d.]+))?$/.exec(k);
    if (m) { const th = Number(m[1]), t = Number(m[2] || 0); return (th === 0 && t < 0) || (th === 1 && t > 0) || (th === 2 && t <= 0); }
    if (/^I(22|23|55)$/.test(k)) return true;
    if (!/^[0-9A-F]{8}$/.test(k)) return false;
    const r = parseInt(k.slice(2, 4), 16), g = parseInt(k.slice(4, 6), 16), b = parseInt(k.slice(6, 8), 16);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mx - mn <= 0x14 && mx >= 0x40 && mx <= 0xF2;
  }
  const testoCella = (cell) => { const v = valoreCella(cell); return v instanceof Date || v == null ? '' : clean(String(v)); };

  // gg/mm senza anno: l'anno è quello che avvicina di più la data al mese della colonna,
  // evitando date future e lontane dall'esercizio
  function dataGiornoMese(g, m, y, rifYM, s, oggi) {
    if (!(g >= 1 && g <= 31 && m >= 1 && m <= 12)) return null;
    const mk = (yy) => { const t = Date.UTC(yy, m - 1, g); const d = new Date(t); return d.getUTCMonth() === m - 1 ? { t, iso: isoUTC(d) } : null; };
    if (y) { const x = mk(y < 100 ? 2000 + y : y); return x ? x.iso : null; }
    const y0 = Number(rifYM.slice(0, 4));
    const rif = Date.UTC(y0, Number(rifYM.slice(5, 7)) - 1, 15);
    const limite = addMonths(s.inizio.slice(0, 7), -3) + '-01';
    let best = null;
    [y0 - 1, y0, y0 + 1].forEach((yy) => {
      const x = mk(yy);
      if (!x) return;
      let dist = Math.abs(x.t - rif);
      if (x.iso < limite || x.iso > s.fine) dist += 1e12;
      if (oggi && x.iso > oggi) dist += 1e13;
      if (!best || dist < best.dist) best = { iso: x.iso, dist };
    });
    return best ? best.iso : null;
  }
  const RX_REG_DATA = /^(\d{1,2})\s*[/.\-]\s*(\d{1,2})(?:\s*[/.\-]\s*(\d{4}|\d{2}))?(?:\s*(?:[-–:=]\s*)?(?:€\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro)?)?$/i;
  const RX_REG_IMP = /^(?:€\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|euro)?$/i;
  function leggiCellaPagamento(v, rifYM, s, oggi) {
    if (v === null || v === undefined) return null;
    if (v instanceof Date) return { testo: fmtData(isoUTC(v)), data: isoUTC(v), importo: null, problema: null };
    if (typeof v === 'number') return { testo: String(v).replace('.', ','), data: null, importo: r2(v), problema: 'senzaData' };
    const t = clean(String(v));
    if (!t) return null;
    let m = RX_REG_DATA.exec(t);
    if (m) {
      const data = dataGiornoMese(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : null, rifYM, s, oggi);
      return { testo: t, data, importo: m[4] ? parseImporto(m[4]) : null, problema: data ? null : 'illeggibile' };
    }
    m = RX_REG_IMP.exec(t);
    if (m) return { testo: t, data: null, importo: parseImporto(m[1]), problema: 'senzaData' };
    return { testo: t, data: null, importo: null, problema: 'illeggibile' };
  }

  function leggiRegistro(wb, s, oggi) {
    const mesi = mesiEsercizio(s);
    const fogli = [], pagamenti = [], saltati = [], avvisi = [], righe = [];
    wb.eachSheet((ws) => {
      const maxR = ws.rowCount || 0, maxC = Math.max(ws.columnCount || 0, 1);
      let hr = 0, cNome = 0;
      for (let r = 1; r <= Math.min(10, maxR) && !hr; r++) {
        for (let c = 1; c <= maxC; c++) {
          if (/^(nominativ|cognome e nome|nome e cognome)/i.test(testoCella(ws.getCell(r, c)))) { hr = r; cNome = c; break; }
        }
      }
      if (!hr) { if (maxR) avvisi.push('Foglio «' + ws.name + '»: non trovo la colonna «Nominativo», il foglio non è stato letto.'); return; }
      let cI = 0;
      const colMesi = [];
      for (let c = cNome + 1; c <= maxC + 1; c++) {
        const t = testoCella(ws.getCell(hr, c)).toUpperCase();
        if (!cI) { if (t === 'I' || /^ISCRIZ/.test(t)) cI = c; continue; }
        if (/^[A-Z]$/.test(t) && colMesi.length < mesi.length) colMesi.push({ c, lettera: t, ym: mesi[colMesi.length] });
        else break;
      }
      if (!cI) { avvisi.push('Foglio «' + ws.name + '»: non trovo la colonna «I» dell’iscrizione, il foglio non è stato letto.'); return; }
      // certificato medico: colonne «cert.» e «data scad.» tra il nominativo e l'iscrizione
      let cCert = 0, cScad = 0;
      for (let c = cNome + 1; c < cI; c++) {
        const t = testoCella(ws.getCell(hr, c)).toLowerCase();
        if (!cScad && /scad/.test(t)) cScad = c; else if (!cCert && /^cert/.test(t)) cCert = c;
      }
      if (colMesi.some((x) => x.lettera !== INIZIALI_MESI[Number(x.ym.slice(5, 7)) - 1])) {
        avvisi.push('Foglio «' + ws.name + '»: le colonne dei mesi (' + colMesi.map((x) => x.lettera).join(' ') + ') non seguono i mesi dell’esercizio da ' + meseNome(mesi[0]) + ': le ho lette in ordine.');
      }
      // legenda dei colori (riga con POS, BANCA, CASH…)
      const legenda = {};
      const righeLegenda = new Set();
      for (let r = hr + 1; r <= maxR; r++) {
        let n = 0;
        for (let c = 1; c <= maxC; c++) {
          const cell = ws.getCell(r, c);
          const t = testoCella(cell).toUpperCase();
          if (REG_LEGENDA[t]) { n++; const k = coloreCella(cell); if (k) legenda[k] = REG_LEGENDA[t]; }
        }
        if (n >= 2) righeLegenda.add(r);
      }
      const colori = { ...REG_COLORI, ...legenda };
      const celle = [{ c: cI, voce: 'assoc', ym: null }].concat(colMesi.map((x) => ({ c: x.c, voce: 'mese', ym: x.ym })));
      let persone = 0;
      for (let r = hr + 1; r <= maxR; r++) {
        if (righeLegenda.has(r)) continue;
        const nome = testoCella(ws.getCell(r, cNome));
        let any = false;
        // celle grigie e vuote: iscrizione o mesi da non incassare
        const riga = { foglio: ws.name, riga: r, nomeReg: nome, assoc: false, mesi: [], cert: cCert ? testoCella(ws.getCell(r, cCert)) : '', scad: null };
        if (cScad) {
          const v = valoreCella(ws.getCell(r, cScad));
          if (v instanceof Date) riga.scad = isoUTC(v);
          else if (v) { const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/.exec(clean(String(v))); if (m) riga.scad = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad2(m[2]) + '-' + pad2(m[1]); }
        }
        celle.forEach((x) => {
          const cell = ws.getCell(r, x.c);
          const l = leggiCellaPagamento(valoreCella(cell), x.ym || s.inizio.slice(0, 7), s, oggi);
          const kc = coloreCella(cell);
          // cella grigia (da non incassare), vuota o con un importo senza data: l'importo resta solo nell'app
          if (!l || (!l.data && isNum(l.importo) && grigio(kc) && !colori[kc])) {
            if (grigio(kc) && !colori[kc]) {
              if (x.voce === 'assoc') riga.assoc = true; else riga.mesi.push(x.ym);
              if (l) (riga.importiNd = riga.importiNd || {})[x.voce === 'assoc' ? 'I' : x.ym] = l.importo;
            }
            return;
          }
          any = true;
          const colore = coloreCella(cell);
          const mezzo = colore ? (colori[colore] || null) : 'contanti';
          const p = { id: ws.name + '!' + cell.address, foglio: ws.name, riga: r, cella: cell.address, nomeReg: nome, voce: x.voce, mese: x.ym, data: l.data, importo: l.importo, testo: l.testo, colore, mezzo, problemi: [] };
          if (l.problema) p.problemi.push(l.problema);
          if (!nome) p.problemi.push('senzaNome');
          if (p.data && (p.data < s.inizio || p.data > s.fine)) p.problemi.push('fuori');
          else if (p.data && oggi && p.data > oggi) p.problemi.push('futura');
          if (colore && !colori[colore]) p.problemi.push('colore');
          // regola: le celle evidenziate in rosso nei mesi (da S a L) non si registrano
          if (x.voce === 'mese' && rosso(colore)) { saltati.push(p); return; }
          pagamenti.push(p);
        });
        if (any && nome) persone++;
        if (nome) righe.push(riga);
      }
      fogli.push({ nome: ws.name, titolo: testoCella(ws.getCell(1, 1)) || ws.name, persone, mesi: colMesi.map((x) => x.lettera).join(''), ultimoMese: colMesi.length ? colMesi[colMesi.length - 1].ym : null, legenda });
    });
    // ultimo mese con una colonna nel registro (di solito luglio): oltre, nessuna cella può essere grigia
    const ultimoMese = fogli.reduce((m, f) => (f.ultimoMese && (!m || f.ultimoMese > m) ? f.ultimoMese : m), null);
    return { fogli, pagamenti, saltati, avvisi, righe, ultimoMese };
  }

  // Archivio dell'app «Registro pagamenti» (Foglio Google): tabelle corsi, soci, iscrizioni, pagamenti.
  // Diventa la stessa «lettura» del file Excel, così il confronto con il Libro Giornale è identico.
  function letturaDaArchivio(tab, s, oggi) {
    const t = tab || {};
    const vivi = (arr) => (Array.isArray(arr) ? arr : []).filter((r) => r && r.id && !(r.eliminato === true || r.eliminato === 'true'));
    const mesi = mesiEsercizio(s);
    const corsi = new Map(vivi(t.corsi).map((c) => [c.id, c]));
    const soci = new Map(vivi(t.soci).map((x) => [x.id, x]));
    const iscr = vivi(t.iscrizioni).filter((i) => i.esercizio === s.es && corsi.has(i.corso) && soci.has(i.socio));
    const pag = vivi(t.pagamenti).filter((p) => p.esercizio === s.es);
    const avvisi = [];
    const usati = new Set(iscr.map((i) => i.corso).concat(pag.map((p) => p.corso)));
    const fogli = Array.from(corsi.values()).filter((c) => usati.has(c.id))
      .sort((a, b) => num(a.ordine) - num(b.ordine) || String(a.nome).localeCompare(String(b.nome), 'it'))
      .map((c) => {
        const n = Math.max(1, Math.min(12, String(c.mesi || '').length || 11));
        return { nome: String(c.nome), titolo: c.titolo || String(c.nome), persone: 0, mesi: String(c.mesi || ''), ultimoMese: mesi[n - 1] || null, legenda: {}, quota: isNum(c.quota) ? Number(c.quota) : null };
      });
    const nomeProposto = (so) => {
      if (!so || !so.cognome) return null;
      const ini = clean(so.nome || '').split(' ').filter(Boolean).map((w) => normNome(w).charAt(0).toUpperCase() + '.').join('');
      return clean(maiuscola(so.cognome) + (ini ? ' ' + ini : ''));
    };
    const righe = iscr.map((i, k) => {
      // «2026-10» oppure «2026-10=20»: l'importo scritto nell'app nella casella grigia non arriva in contabilità
      const nd = String(i.nonDovuti || '').split(',').map((x) => x.trim().split('=')[0]).filter(Boolean);
      // importi delle caselle grigie: non vanno in contabilità, servono solo al prospetto dei ricavi netti
      const importiNd = {};
      String(i.nonDovuti || '').split(',').forEach((x) => { const t = x.trim(); const j = t.indexOf('='); if (j > 0 && isNum(t.slice(j + 1))) importiNd[t.slice(0, j)] = r2(Number(t.slice(j + 1))); });
      const so = soci.get(i.socio);
      return { importiNd: Object.keys(importiNd).length ? importiNd : undefined, foglio: String(corsi.get(i.corso).nome), riga: k + 1, nomeReg: clean(so.nominativo), idApp: so.id, assoc: nd.includes('I'), mesi: nd.filter((x) => /^\d{4}-\d{2}$/.test(x)), cert: dataCert(so.scadenzaCert) ? 'X' : '', scad: dataCert(so.scadenzaCert) || null, quota: i.quota !== null && i.quota !== '' && isNum(i.quota) ? Number(i.quota) : null };
    });
    const persone = new Map();
    const pagamenti = [];
    pag.forEach((p) => {
      const so = soci.get(p.socio), c = corsi.get(p.corso);
      if (!so || !c) { avvisi.push('Un pagamento del ' + fmtData(p.data) + (p.nominativo ? ' di ' + p.nominativo : '') + ' riguarda un socio o un corso che non c’è più nell’archivio: non è stato letto.'); return; }
      const voce = p.voce === 'iscrizione' ? 'assoc' : 'mese';
      const importo = isNum(p.importo) ? r2(Number(p.importo)) : null;
      const it = {
        id: 'online:' + p.id, foglio: String(c.nome), riga: 0, cella: voce === 'assoc' ? 'iscrizione' : (p.mese ? meseNome(p.mese) : '?'),
        nomeReg: clean(so.nominativo), nomeProposto: nomeProposto(so), idApp: so.id, voce, mese: voce === 'mese' ? p.mese : null,
        data: p.data || null, importo, testo: (p.data ? fmtData(p.data).slice(0, 5) : '') + (importo !== null ? ' ' + fmt(importo) : ''),
        colore: null, mezzo: REG_MEZZI[p.mezzo] ? p.mezzo : 'contanti', problemi: [], versamento: p.versamento || null, dispositivo: p.dispositivo || null, nota: p.nota || null
      };
      if (!it.data) it.problemi.push('senzaData');
      else if (it.data < s.inizio || it.data > s.fine) it.problemi.push('fuori');
      else if (oggi && it.data > oggi) it.problemi.push('futura');
      if (voce === 'mese' && (!p.mese || !mesi.includes(p.mese))) it.problemi.push('illeggibile');
      pagamenti.push(it);
      if (!persone.has(c.nome)) persone.set(c.nome, new Set());
      persone.get(c.nome).add(normNome(so.nominativo));
    });
    fogli.forEach((f) => { f.persone = persone.has(f.nome) ? persone.get(f.nome).size : 0; });
    const ultimoMese = fogli.reduce((m, f) => (f.ultimoMese && (!m || f.ultimoMese > m) ? f.ultimoMese : m), null);
    // telefoni scritti nell'app: servono alle schede delle ricevute che non hanno ancora il numero
    const telefoni = Array.from(soci.values()).filter((so) => clean(so.telefono || '')).map((so) => ({ nomeReg: clean(so.nominativo), telefono: clean(so.telefono) }));
    // soci senza la spunta «Socio attivo» nell'app (per il conteggio dei soci attivi del libro)
    const inattivi = Array.from(soci.values()).filter((so) => so.attivo === false || String(so.attivo).toLowerCase() === 'false').map((so) => clean(so.nominativo)).filter(Boolean);
    return { fogli, pagamenti, saltati: [], avvisi, righe, ultimoMese, origine: 'online', telefoni, inattivi };
  }

  // ---- nomi: nel registro «NOME COGNOME» per esteso, nel Libro Giornale «Cognome N.»
  const SEGNAPOSTO = /^(x{2,}|\?+|nn)$/i;
  const PARTICELLE = new Set(['di', 'de', 'da', 'del', 'della', 'dello', 'dei', 'degli', 'delle', 'dal', 'dalla', 'la', 'lo', 'le', 'li', 'van', 'von', 'el', 'al', 'mac', 'mc', 'san', 'santa', 'dos', 'das', 'du']);
  function normNome(n) {
    return clean(String(n == null ? '' : n).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'`´]/g, '').replace(/[-_,;]/g, ' ')).toLowerCase();
  }
  function parseNome(n) {
    const parole = [], iniziali = [];
    normNome(n).split(' ').filter(Boolean).forEach((t) => {
      if (/^([a-z]\.)+[a-z]?$/.test(t) || /^[a-z]$/.test(t)) t.replace(/\./g, '').split('').forEach((ch) => iniziali.push(ch));
      else if (t.replace(/\./g, '')) parole.push(t.replace(/\./g, ''));
    });
    const jolly = parole.length > 0 && parole.every((w) => SEGNAPOSTO.test(w));
    return { parole: jolly ? [] : parole, iniziali, jolly };
  }
  // quanto il nome del registro R corrisponde al nome J del Libro Giornale (0 = per niente)
  function punteggioNome(R, J) {
    const resto = R.parole.slice();
    for (const w of J.parole) { const i = resto.indexOf(w); if (i < 0) return 0; resto.splice(i, 1); }
    const ini = resto.map((w) => w[0]).concat(R.iniziali);
    if (!J.iniziali.length) return J.jolly || ini.length ? 0 : 100;
    if (!ini.length) return 0;
    const a = ini.join(''), b = J.iniziali.join('');
    if (a === b) return J.jolly ? 70 : 90;
    if (J.jolly) return 0;
    return a.startsWith(b) || b.startsWith(a) ? 60 : 0;
  }
  const maiuscola = (w) => String(w).toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (x, a, b) => a + b.toUpperCase());
  function proponiNome(nomeReg, usati) {
    const toks = clean(nomeReg).split(' ').filter(Boolean);
    if (toks.length < 2) return { nome: maiuscola(toks[0] || ''), incompleto: true };
    let k = toks.length - 1;
    while (k > 1 && PARTICELLE.has(normNome(toks[k - 1]))) k--;
    const cognome = toks.slice(k).map(maiuscola).join(' ');
    const nomi = toks.slice(0, k);
    let nome = cognome + ' ' + nomi.map((w) => normNome(w).charAt(0).toUpperCase() + '.').join('');
    if (usati && usati.has(chiaveSocio(nome))) nome = cognome + ' ' + maiuscola(nomi[0]);
    return { nome, incompleto: false };
  }
  // cognome di famiglia: serve a riunire in una sola operazione fratelli pagati insieme
  function famiglia(nome) {
    const P = parseNome(nome);
    if (P.jolly || !P.parole.length) return '?' + normNome(nome); // cognome ancora da sapere: ognuno per sé
    return P.iniziali.length || P.parole.length < 2 ? P.parole.join(' ') : P.parole.slice(0, -1).join(' ');
  }
  function mezzoOp(op, s) {
    const cassa = contoFin(s, 'cassa').n;
    if (op.righe.some((r) => /sumup/i.test(r.desc || ''))) return 'sumup';
    return op.righe.some((r) => r.conto === cassa) ? 'contanti' : 'banca';
  }
  // quote già registrate nel Libro Giornale, per socio
  function indiceQuote(sortedOps, s) {
    const soci = new Map(), refs = new Map();
    const get = (nome) => {
      const k = chiaveSocio(nome);
      if (!soci.has(k)) soci.set(k, { nome: clean(nome), key: k, parsed: parseNome(nome), assoc: [], mesi: new Map(), voci: [], qm: null, tipo: null });
      return soci.get(k);
    };
    sortedOps.forEach((op) => {
      if (op.tipo === 'apertura') return;
      const mz = mezzoOp(op, s);
      (op.reg || []).forEach((x) => refs.set(x, op));
      const partOp = new Map();
      op.righe.forEach((r) => {
        const d = clean(r.desc);
        const imp = r2(num(r.avere) - num(r.dare));
        let m = RX_ASSOC.exec(d);
        if (m) { const so = get(m[1]); const v = { op, n: op._n, data: op.data, mezzo: mz, importo: imp, desc: d, voci: ['assoc'] }; so.assoc.push(v); so.voci.push(v); return; }
        m = RX_PART.exec(d) || RX_PART_NOMESE.exec(d);
        if (m) {
          const so = get(m[2]);
          const mesi = m[3] ? parsePeriodo(m[3]) : [];
          const v = { op, n: op._n, data: op.data, mezzo: mz, importo: imp, desc: d, mesi, voci: mesi.slice(), perMese: mesi.length ? r2(imp / mesi.length) : null };
          mesi.forEach((ym) => { if (!so.mesi.has(ym)) so.mesi.set(ym, []); so.mesi.get(ym).push(v); });
          if (v.perMese) so.qm = v.perMese;
          so.tipo = /corsi/i.test(m[1]) ? 'corsi' : 'att';
          so.voci.push(v);
          partOp.set(so.key, v);
        }
      });
      mesiForzatiOp(op).forEach((f) => {
        const so = get(f.socio);
        let v = partOp.get(so.key);
        if (v) {
          v.mesi = Array.from(new Set(v.mesi.concat(f.mesi))).sort();
          v.voci = v.mesi.slice();
          v.perMese = r2(v.importo / v.mesi.length);
          so.qm = v.perMese;
        } else {
          v = { op, n: op._n, data: op.data, mezzo: mz, importo: null, desc: op.descCassa || '', mesi: f.mesi.slice(), voci: f.mesi.slice(), perMese: null };
          so.voci.push(v);
        }
        v.forzato = true;
        f.mesi.forEach((ym) => { if (!so.mesi.has(ym)) so.mesi.set(ym, []); if (!so.mesi.get(ym).includes(v)) so.mesi.get(ym).push(v); });
      });
    });
    return { soci, refs };
  }

  // Confronta il registro con il Libro Giornale.
  // opz: { alias:{nomeNormalizzato: nome in contabilità}, quote:{foglio: €/mese}, importi:{idCella: €}, mezzi:{idCella: mezzo},
  //        scelte:{idProposta: true|false}, ricevute: bool, ricDa: n }
  // abbinamenti e quote memorizzati nelle impostazioni come elenchi (i nomi possono contenere spazi e punti)
  function registroSalvato(s) {
    const r = (s && s.registro) || {};
    const alias = {}, quote = {};
    (Array.isArray(r.abbinamenti) ? r.abbinamenti : []).forEach((x) => { if (x && x.r && x.n) alias[x.r] = x.n; });
    (Array.isArray(r.quote) ? r.quote : []).forEach((x) => { if (x && x.f && isNum(x.q)) quote[x.f] = Number(x.q); });
    // pagamenti del registro che l'utente ha segnato come già in contabilità: «nome|voce|foglio»
    const saltati = (Array.isArray(r.saltati) ? r.saltati : []).filter((x) => typeof x === 'string' && x);
    return { alias, quote, saltati };
  }
  // mesi da non incassare:
  //  - dalle celle grigie dell'ultimo registro caricato: registro.nonIncassare = {file, aggiornato, fino, soci:[{n, m:[ym], i, f}]}
  //  - segnati a mano in «Situazione soci»: registro.nonIncassareManuale = [{n, m:[ym]}] (restano anche ricaricando il registro)
  function nonIncassareSalvati(s) {
    const reg = (s && s.registro) || {};
    const x = reg.nonIncassare;
    const map = new Map();
    const get = (n) => {
      const k = chiaveSocio(n);
      if (!map.has(k)) map.set(k, { nome: clean(n), mesi: new Set(), grigi: new Set(), manuali: new Set(), assoc: false, fino: null });
      return map.get(k);
    };
    (x && Array.isArray(x.soci) ? x.soci : []).forEach((y) => {
      if (!y || !y.n) return;
      const e = get(y.n);
      (Array.isArray(y.m) ? y.m : []).forEach((ym) => { e.mesi.add(ym); e.grigi.add(ym); });
      if (y.i) e.assoc = true;
      if (typeof y.f === 'string') e.fino = y.f;
    });
    (Array.isArray(reg.nonIncassareManuale) ? reg.nonIncassareManuale : []).forEach((y) => {
      if (!y || !y.n) return;
      const e = get(y.n);
      (Array.isArray(y.m) ? y.m : []).forEach((ym) => { e.mesi.add(ym); e.manuali.add(ym); });
    });
    // soci esclusi dall'associazione (non più interessati): niente più da incassare nell'esercizio
    const tutti = mesiEsercizio(s);
    esclusiEsercizio(s).forEach((y) => {
      const e = get(y.n);
      tutti.forEach((ym) => { e.mesi.add(ym); e.manuali.add(ym); });
      e.assoc = true; e.escluso = y.data || true; e.esclusoId = y.id || null;
    });
    return map;
  }
  // soci non più considerati nell'esercizio: segnati «da escludere» oppure con la data di recesso nel libro
  // { id (riga del libro), n (nome nel Libro Giornale), reg (nomi nel registro pagamenti), data, recesso }
  const esclusiEsercizio = (s) => ((s && s.registro && Array.isArray(s.registro.esclusi)) ? s.registro.esclusi : []).filter((y) => y && y.n);
  const NI_VUOTO = { mesi: new Set(), grigi: new Set(), manuali: new Set(), assoc: false, fino: null };
  const niCache = new WeakMap();
  function nonIncassareSocio(s, nome) {
    const src = s && s.registro;
    if (!src || typeof src !== 'object' || !nome || (!src.nonIncassare && !src.nonIncassareManuale && !src.esclusi)) return NI_VUOTO;
    if (!niCache.has(src)) niCache.set(src, nonIncassareSalvati(s));
    return niCache.get(src).get(chiaveSocio(nome)) || NI_VUOTO;
  }
  function registroDaSalvare(alias, quote, saltati) {
    return {
      abbinamenti: Object.keys(alias).filter((k) => alias[k]).sort().map((k) => ({ r: k, n: alias[k] })),
      quote: Object.keys(quote).filter((k) => isNum(quote[k])).sort().map((k) => ({ f: k, q: Number(quote[k]) })),
      saltati: Array.from(new Set(saltati || [])).sort()
    };
  }
  // soci dell'app rinominati dal programma: registro.rinomine = [{ da: nome di prima, a: nome nuovo }] (normalizzati).
  // Abbinamenti, pagamenti segnati «già in contabilità» e scritture collegate usano come chiave il nome dell'app.
  function rinomineRegistro(s, extra) {
    const lista = ((s && s.registro && Array.isArray(s.registro.rinomine)) ? s.registro.rinomine : []).concat(Array.isArray(extra) ? extra : []);
    const m = new Map();
    lista.forEach((r) => { if (r && r.da && r.a && r.da !== r.a) m.set(normNome(r.da), normNome(r.a)); });
    // senza giri: ci si ferma a un nome già visto
    const attuale = (k) => { let x = k; const visti = new Set([k]); while (m.has(x) && !visti.has(m.get(x))) { x = m.get(x); visti.add(x); } return x; };
    const traduci = (str) => {
      if (!m.size || typeof str !== 'string') return null;
      const i = str.indexOf('|');
      const k = i < 0 ? str : str.slice(0, i);
      const a = attuale(k);
      return a === k ? null : a + (i < 0 ? '' : str.slice(i));
    };
    return { attuale, traduci };
  }
  // chiave stabile di un pagamento del registro (non dipende dalla riga, che può cambiare)
  const chiaveBase = (p) => normNome(p.nomeReg) + '|' + (p.voce === 'assoc' ? 'assoc' : p.mese) + '|' + p.foglio;
  // comprende anche il contenuto della cella: se nel registro si scrive un'altra data il pagamento torna a essere proposto
  const chiavePagamento = (p) => chiaveBase(p) + '|' + (p.data || ('t:' + normNome(p.testo)));
  function confrontaRegistro(lettura, s, sortedOps, opz) {
    const o = opz || {};
    const salvato = registroSalvato(s);
    const alias = { ...salvato.alias, ...(o.alias || {}) };
    const par = s.par || {};
    const { soci, refs } = indiceQuote(sortedOps, s);
    const sociList = Array.from(new Set(soci.values()));
    // soci dell'app rinominati dal programma (nome allineato al libro soci): le chiavi salvate col nome di prima valgono ancora
    const rin = rinomineRegistro(s, o.rinomine);
    Object.keys(alias).forEach((k) => { const a = rin.attuale(k); if (a !== k && !(a in alias)) alias[a] = alias[k]; });
    Array.from(refs.keys()).forEach((r) => { const t = rin.traduci(r); if (t && !refs.has(t)) refs.set(t, refs.get(r)); });
    // libro soci: o.libro = [{ id, appId, nome (principale), nomi (tutti i nomi nel Libro Giornale) }]
    const libro = (Array.isArray(o.libro) ? o.libro : []).filter((L) => L && L.id && L.nome);
    const perApp = new Map(libro.filter((L) => L.appId).map((L) => [L.appId, L]));
    const libroDi = new Map();
    libro.forEach((L) => [L.nome].concat(L.nomi || []).forEach((n) => { const k = chiaveSocio(n); if (!libroDi.has(k)) libroDi.set(k, L); }));
    const nomeScritto = new Map(libro.map((L) => [L.id, [L.nome].concat(L.nomi || []).find((n) => soci.has(chiaveSocio(n))) || null]));

    // 1. persone del registro e loro nome in contabilità
    const persone = new Map();
    lettura.pagamenti.forEach((p) => {
      if (!p.nomeReg) return;
      const k = normNome(p.nomeReg);
      if (!persone.has(k)) persone.set(k, { key: k, nomeReg: p.nomeReg, fogli: new Set(), pagamenti: [] });
      const x = persone.get(k);
      if (p.nomeProposto && !x.nomeProposto) x.nomeProposto = p.nomeProposto; // dall'app: cognome e nome separati
      if (p.idApp && !x.idApp) x.idApp = p.idApp;
      x.fogli.add(p.foglio); x.pagamenti.push(p);
    });
    const usati = new Set(soci.keys());
    persone.forEach((x) => {
      const R = parseNome(x.nomeReg);
      if (alias[x.key]) {
        x.nome = clean(alias[x.key]);
        x.stato = soci.has(chiaveSocio(x.nome)) ? 'scelto' : 'nuovo';
        x.daAlias = true;
      } else {
        let best = [], top = 0;
        sociList.forEach((so) => {
          const sc = punteggioNome(R, so.parsed);
          if (sc > top) { top = sc; best = [so]; } else if (sc && sc === top) best.push(so);
        });
        if (best.length === 1) { x.nome = best[0].nome; x.stato = top >= 90 ? 'trovato' : 'probabile'; }
        else if (best.length > 1) { x.nome = ''; x.stato = 'ambiguo'; x.candidati = best.map((b) => b.nome); }
        else if (x.nomeProposto) { x.nome = x.nomeProposto; x.stato = soci.has(chiaveSocio(x.nome)) ? 'probabile' : 'nuovo'; }
        else { const pr = proponiNome(x.nomeReg, usati); x.nome = pr.nome; x.stato = pr.incompleto ? 'incompleto' : 'nuovo'; }
      }
      // socio dell'app collegato al libro soci: il nome in contabilità è quello del libro. Il nome trovato prima
      // (abbinamento salvato o lo stesso nome) è della stessa persona: le sue quote si leggono insieme a quelle del libro
      const L = x.idApp ? perApp.get(x.idApp) : null;
      if (L) {
        const k0 = x.nome ? chiaveSocio(x.nome) : null;
        if (k0 && soci.has(k0) && !libroDi.has(k0)) {
          x.nomeUnito = x.nome;
          if (x.daAlias || x.stato === 'trovato') x.nomeDaLibro = x.nome; // da aggiungere agli altri nomi del socio nel libro
          if (!nomeScritto.get(L.id)) nomeScritto.set(L.id, x.nome);
        }
        x.nome = clean(L.nome); x.stato = 'libro'; x.libroId = L.id; delete x.candidati; delete x.daAlias;
      }
      if (x.nome) usati.add(chiaveSocio(x.nome));
    });
    // nomi dello stesso socio del libro: le quote registrate con un nome o con l'altro valgono per lui;
    // si scrive il primo già presente nel Libro Giornale (così il socio resta sotto un nome solo)
    const gruppiL = new Map();
    libro.forEach((L) => gruppiL.set(L.id, [nomeScritto.get(L.id) || L.nome, L.nome].concat(L.nomi || [])));
    persone.forEach((x) => { if (x.nomeUnito && gruppiL.has(x.libroId)) gruppiL.get(x.libroId).push(x.nomeUnito); });
    const gruppiNomi = Array.from(gruppiL.values()).map((g) => g.filter((n, i) => g.findIndex((z) => chiaveSocio(z) === chiaveSocio(n)) === i)).filter((g) => g.length > 1);
    unisciQuote(soci, gruppiNomi);
    const scrittoDi = (L) => clean(nomeScritto.get(L.id) || L.nome);
    const principale = (nome) => { const so = nome ? soci.get(chiaveSocio(nome)) : null; return so && so.nomi ? so.nome : nome; };
    persone.forEach((x) => {
      if (x.libroId) { x.nome = scrittoDi(libro.find((L) => L.id === x.libroId)); return; }
      if (!x.nome) return;
      x.nome = principale(x.nome); // un altro nome dello stesso socio: si scrive il principale
      // persona dell'app non ancora collegata al libro, con il nome in contabilità di un socio del libro
      const L = x.idApp && (x.daAlias || x.stato === 'trovato') ? libroDi.get(chiaveSocio(x.nome)) : null;
      if (L && !L.appId) x.libroDaApp = L.id;
    });
    // un socio del libro si collega a una sola persona dell'app
    const perLibro = new Map();
    persone.forEach((x) => { if (x.libroDaApp) perLibro.set(x.libroDaApp, (perLibro.get(x.libroDaApp) || 0) + 1); });
    persone.forEach((x) => { if (x.libroDaApp && perLibro.get(x.libroDaApp) > 1) delete x.libroDaApp; });

    // 2. quota mensile di ciascun corso: la più frequente tra i soci del solo quel corso
    const quoteCorsi = {};
    lettura.fogli.forEach((f) => {
      const cnt = new Map();
      persone.forEach((x) => {
        if (x.fogli.size !== 1 || !x.fogli.has(f.nome) || !x.nome) return;
        const so = soci.get(chiaveSocio(x.nome));
        if (so && so.qm) cnt.set(so.qm, (cnt.get(so.qm) || 0) + 1);
      });
      let mode = null, mc = 0;
      cnt.forEach((n, v) => { if (n > mc || (n === mc && v === num(par.quotaMese))) { mode = v; mc = n; } });
      const salvata = salvato.quote[f.nome];
      const scelta = o.quote && isNum(o.quote[f.nome]) ? Number(o.quote[f.nome]) : null;
      quoteCorsi[f.nome] = scelta !== null ? { valore: scelta, fonte: 'scelta' }
        : isNum(salvata) ? { valore: Number(salvata), fonte: 'salvata' }
          : isNum(f.quota) ? { valore: Number(f.quota), fonte: 'app' }
          : mode !== null ? { valore: mode, fonte: 'storico', n: mc } : { valore: num(par.quotaMese), fonte: 'predefinita' };
    });

    // 3. ogni pagamento: già in contabilità, da registrare o da verificare
    const presenti = [], verificare = [], doppi = [], nuovi = [], saltatiDaTe = [];
    const daSaltare = new Set(salvato.saltati);
    const saltatoOrig = new Map();
    salvato.saltati.forEach((k) => { const t = rin.traduci(k); if (t && !daSaltare.has(t)) { daSaltare.add(t); saltatoOrig.set(t, k); } });
    const visti = new Map();
    const reclamate = new Set();
    // corsi di ciascuna persona (righe del registro, anche senza pagamenti)
    const corsiPersona = new Map();
    (lettura.righe || []).concat(lettura.pagamenti).forEach((r) => {
      if (!r.nomeReg) return;
      const k = normNome(r.nomeReg);
      if (!corsiPersona.has(k)) corsiPersona.set(k, new Set());
      corsiPersona.get(k).add(r.foglio);
    });
    const piuCorsi = (pers) => !!pers && (corsiPersona.get(pers.key) || pers.fogli).size > 1;
    // quota del mese di una cella: importo scritto nel registro o quota del corso
    const quotaCella = (it) => (o.importi && isNum(o.importi[it.id]) ? r2(o.importi[it.id]) : isNum(it.importo) ? it.importo : num((quoteCorsi[it.foglio] || {}).valore));
    // mesi di chi frequenta più corsi: si confrontano gli importi, non solo i mesi (vedi sotto)
    const differiti = new Map();
    const nonTrovato = (it, p, p0, pers) => {
      const kS = daSaltare.has(it.chiave) ? it.chiave : daSaltare.has(chiaveBase(p0)) ? chiaveBase(p0) : null;
      if (kS) { it.chiaveSalvata = saltatoOrig.get(kS) || kS; saltatiDaTe.push(it); return; }
      const motivi = p.problemi.filter((x) => !(x === 'colore' && it.mezzo));
      if (pers && pers.stato === 'ambiguo') motivi.push('ambiguo');
      if (pers && pers.stato === 'incompleto') motivi.push('incompleto');
      if (motivi.length) { verificare.push({ ...it, motivi }); return; }
      nuovi.push(it);
    };
    lettura.pagamenti.forEach((p0) => {
      let p = p0;
      // data corretta a mano (cella senza data o con una data non valida)
      if (o.date && o.date[p0.id]) {
        const d = o.date[p0.id];
        const pr = p0.problemi.filter((x) => !['senzaData', 'illeggibile', 'fuori', 'futura'].includes(x));
        if (d < s.inizio || d > s.fine) pr.push('fuori');
        p = { ...p0, data: d, problemi: pr, dataCorretta: true };
      }
      const pers = p.nomeReg ? persone.get(normNome(p.nomeReg)) : null;
      const it = { ...p, persona: pers, nome: pers ? pers.nome : '', mezzo: (o.mezzi && o.mezzi[p.id]) || p.mezzo };
      const voceKey = p.voce === 'assoc' ? 'assoc' : p.mese;
      it.voceKey = voceKey;
      it.chiave = chiavePagamento(p0);
      if (pers && pers.nome && pers.stato !== 'ambiguo' && pers.stato !== 'incompleto') {
        const sk = chiaveSocio(pers.nome);
        it.ref = pers.key + '|' + voceKey + '|' + p.foglio;
        const dk = p.voce === 'assoc' ? sk + '|assoc' : sk + '|' + p.mese + '|' + p.foglio;
        if (visti.has(dk)) { doppi.push({ ...it, di: visti.get(dk) }); return; }
        visti.set(dk, p.id);
        const so = soci.get(sk);
        if (p.voce === 'mese' && piuCorsi(pers)) {
          if (!differiti.has(sk)) differiti.set(sk, { so, celle: [] });
          differiti.get(sk).celle.push({ it, p, p0, pers });
          return;
        }
        let match = null;
        if (refs.has(it.ref)) { const op = refs.get(it.ref); match = { op, n: op._n, data: op.data, mezzo: mezzoOp(op, s), importo: null, perMese: null, desc: op.descCassa || '', collegato: op.fonte !== 'registro' }; }
        else if (so && p.voce === 'assoc' && so.assoc.length) match = so.assoc[0];
        else if (so && p.voce === 'mese' && so.mesi.has(p.mese)) match = so.mesi.get(p.mese)[0];
        if (match) {
          reclamate.add(match.op.id + '|' + sk + '|' + voceKey);
          const diff = [];
          if (p.data && match.data && p.data !== match.data) diff.push('data');
          if (it.mezzo && mezzoScrittura(it.mezzo) !== match.mezzo) diff.push('mezzo');
          const atteso = p.voce === 'assoc' ? match.importo : match.perMese;
          if (isNum(p.importo) && isNum(atteso) && Math.abs(atteso - p.importo) > 0.004) diff.push('importo');
          presenti.push({ ...it, match, diff });
          return;
        }
      }
      nonTrovato(it, p, p0, pers);
    });

    // 3b. chi frequenta più corsi (es. kung fu e basket, 25 € ciascuno): nel Libro Giornale il mese è una riga sola
    //     con la somma delle quote pagate. Ogni cella del registro «consuma» la sua quota dall'importo registrato
    //     per quel mese; se l'importo è già esaurito (pagata solo la quota di un corso) la cella va registrata.
    const giorni = (a, b) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 864e5 : 1e6);
    differiti.forEach(({ so, celle }, sk) => {
      const voci = so ? so.voci.filter((v) => v.mesi && v.mesi.length) : [];
      const residuo = new Map(voci.map((v) => [v, v.forzato && !isNum(v.importo) ? Infinity : num(v.importo)]));
      celle.forEach((c) => { c.imp = quotaCella(c.it); c.legata = refs.has(c.it.ref); });
      celle.sort((a, b) => (b.legata - a.legata) || ((a.p.data || '9') < (b.p.data || '9') ? -1 : (a.p.data || '9') > (b.p.data || '9') ? 1 : 0) || a.p.foglio.localeCompare(b.p.foglio));
      celle.forEach(({ it, p, p0, pers, imp, legata }) => {
        const m = p.mese;
        let v = null;
        if (legata) {
          const op = refs.get(it.ref);
          v = voci.find((x) => x.op === op && x.mesi.includes(m)) || null;
          if (!v) {
            presenti.push({ ...it, match: { op, n: op._n, data: op.data, mezzo: mezzoOp(op, s), importo: null, perMese: null, desc: op.descCassa || '', collegato: op.fonte !== 'registro' }, diff: [] });
            reclamate.add(op.id + '|' + sk + '|' + m);
            return;
          }
        } else {
          const cand = voci.filter((x) => x.mesi.includes(m) && residuo.get(x) > 0.004)
            .sort((a, b) => ((a.data === p.data) ? 0 : 1) - ((b.data === p.data) ? 0 : 1) || giorni(a.data, p.data) - giorni(b.data, p.data) || num(a.op.ord) - num(b.op.ord));
          v = cand.find((x) => residuo.get(x) >= imp - 0.004) || cand[0] || null;
        }
        if (!v) { nonTrovato(it, p, p0, pers); return; }
        const res = residuo.get(v);
        const quota = r2(Math.min(imp, res));
        residuo.set(v, res - quota);
        reclamate.add(v.op.id + '|' + sk + '|' + m);
        const diff = [];
        if (p.data && v.data && p.data !== v.data) diff.push('data');
        if (it.mezzo && mezzoScrittura(it.mezzo) !== v.mezzo) diff.push('mezzo');
        if (res !== Infinity && quota < imp - 0.004) diff.push('importo');
        presenti.push({ ...it, match: { ...v, perMese: res === Infinity ? null : quota, collegato: legata && v.op.fonte !== 'registro' }, diff });
      });
    });

    // 4. importi
    nuovi.forEach((it) => {
      const so = soci.get(chiaveSocio(it.nome));
      if (o.importi && isNum(o.importi[it.id])) { it.imp = r2(o.importi[it.id]); it.fonteImp = 'modificato'; }
      else if (isNum(it.importo)) { it.imp = it.importo; it.fonteImp = 'registro'; }
      else if (it.voce === 'assoc') { it.imp = num(par.quotaAssoc); it.fonteImp = 'quota associativa'; }
      else if (so && so.qm && !piuCorsi(it.persona)) { it.imp = so.qm; it.fonteImp = 'ultima quota'; }
      else { it.imp = quoteCorsi[it.foglio].valore; it.fonteImp = 'quota del corso'; }
      it.tipoPart = (so && so.tipo) || 'att';
    });

    // 5. una scrittura per ogni pagamento: con l'app, un incasso (versamento) è un unico movimento di denaro e
    //    può comprendere più soci pagati insieme; dal registro Excel, che non lo dice, una scrittura per socio.
    //    Soci con lo stesso cognome non vengono più uniti se hanno pagato separatamente.
    const gruppi = new Map();
    nuovi.slice().sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0)).forEach((it) => {
      const mz = mezzoScrittura(it.mezzo), fam = famiglia(it.nome), dc = it.mezzo === 'allenatore';
      const k = (it.versamento ? 'v:' + it.versamento + '|' + it.data : it.data + '|s:' + chiaveSocio(it.nome)) + '|' + mz + (dc ? '|allenatore' : '');
      if (!gruppi.has(k)) gruppi.set(k, { id: k, data: it.data, mezzo: mz, famiglia: fam, famiglie: new Set(), daConsegnare: dc, voci: [], versamento: it.versamento || null });
      const g = gruppi.get(k);
      g.famiglie.add(fam);
      g.voci.push(it);
    });
    const inRegistro = new Set();
    persone.forEach((x) => { if (x.nome) inRegistro.add(chiaveSocio(x.nome)); });
    const proposte = [];
    gruppi.forEach((g) => {
      const note = [], sospetti = [];
      const mezziReg = Array.from(new Set(g.voci.map((it) => it.mezzo)));
      if (mezziReg.includes('satispay')) note.push('Pagato con Satispay: registrato sul conto banca, senza commissione. Correggi l’importo se Satispay ha trattenuto una commissione.');
      if (mezziReg.includes('paypal')) note.push('Pagato con PayPal: registrato sul conto banca.');
      if (g.daConsegnare) note.push('Contanti ancora presso l’allenatore: l’operazione resta evidenziata in rosso finché il denaro non è consegnato in cassa.');
      const totLinee = new Set(g.voci.map((it) => it.imp));
      new Set(soci.values()).forEach((so) => {
        so.voci.forEach((v) => {
          if (v.data !== g.data || v.mezzo !== g.mezzo) return;
          const libere = v.voci.filter((vk) => !reclamate.has(v.op.id + '|' + so.key + '|' + vk));
          if (!libere.length) return;
          const forte = g.famiglie.has(famiglia(so.nome));
          if (forte || (!inRegistro.has(so.key) && totLinee.has(v.importo))) sospetti.push({ forte, n: v.op._n, op: v.op.id, desc: v.desc, importo: v.importo, mezzo: v.mezzo });
        });
      });
      const voci = g.voci;
      const nSoci = new Set(voci.map((it) => chiaveSocio(it.nome))).size;
      if (nSoci > 1) note.push('Pagamento unico per ' + nSoci + ' soci (stesso incasso nell’app): una sola scrittura.');
      proposte.push({
        id: g.id, data: g.data, mezzo: g.mezzo, mezziReg, famiglia: g.famiglia, daConsegnare: !!g.daConsegnare, voci, note, sospetti, nSoci,
        reg: voci.map((it) => it.ref),
        incluso: o.scelte && g.id in o.scelte ? !!o.scelte[g.id] : !sospetti.some((x) => x.forte)
      });
    });

    // 6. scritture (le ricevute vanno numerate solo sulle proposte incluse, in ordine di data)
    let ric = isNum(o.ricDa) ? Number(o.ricDa) : null;
    proposte.forEach((pr) => {
      const perSocio = new Map();
      pr.voci.forEach((it) => {
        const k = chiaveSocio(it.nome);
        if (!perSocio.has(k)) perSocio.set(k, { nome: it.nome, assoc: null, mesi: new Map(), tipo: it.tipoPart });
        const x = perSocio.get(k);
        if (it.voce === 'assoc') x.assoc = it;
        else x.mesi.set(it.mese, r2((x.mesi.get(it.mese) || 0) + it.imp));
      });
      const sociF = [];
      perSocio.forEach((x) => {
        const runs = [];
        Array.from(x.mesi.keys()).sort().forEach((ym) => {
          const last = runs[runs.length - 1];
          if (last && addMonths(last.a, 1) === ym) { last.a = ym; last.imp = r2(last.imp + x.mesi.get(ym)); } else runs.push({ da: ym, a: ym, imp: x.mesi.get(ym) });
        });
        const r0 = o.ricevute && pr.incluso && ric !== null ? ric++ : null;
        if (!runs.length) sociF.push({ nome: x.nome, assoc: true, impAssoc: x.assoc.imp, part: false, ric: r0 });
        runs.forEach((ru, i) => sociF.push({ nome: x.nome, assoc: i === 0 && !!x.assoc, impAssoc: x.assoc ? x.assoc.imp : 0, part: true, tipoPart: x.tipo, da: ru.da, a: ru.a, impPart: ru.imp, ric: i === 0 ? r0 : null }));
      });
      pr.soci = sociF;
      pr.scrittura = scritturaQuote({ mezzo: pr.mezzo, commissione: null, soci: sociF }, { ...s, par: { ...par, ricevute: !!o.ricevute } });
      pr.totale = pr.scrittura.totale;
    });

    // 4. da non incassare (celle grigie): un mese non è dovuto se è grigio in tutte le righe della persona
    //    (chi frequenta due corsi può dover pagare il mese per l'altro); l'iscrizione, che si paga una volta,
    //    se è grigia in almeno una riga
    const ni = new Map();
    const altri = new Map(); // persone del registro senza pagamenti: contano solo se sono già in contabilità
    const personaRiga = (nomeReg, idApp) => {
      const k = normNome(nomeReg);
      if (persone.has(k)) return persone.get(k);
      if (!altri.has(k)) {
        const L = idApp ? perApp.get(idApp) : null;
        if (L) { altri.set(k, { key: k, nomeReg: clean(nomeReg), nome: scrittoDi(L), stato: 'libro', libroId: L.id }); return altri.get(k); }
        let nome = alias[k] ? clean(alias[k]) : '';
        if (!nome) {
          const R = parseNome(nomeReg);
          let best = [], top = 0;
          sociList.forEach((so) => { const sc = punteggioNome(R, so.parsed); if (sc > top) { top = sc; best = [so]; } else if (sc && sc === top) best.push(so); });
          if (best.length === 1 && top >= 90) nome = best[0].nome;
        }
        altri.set(k, nome && soci.has(chiaveSocio(nome)) ? { key: k, nomeReg: clean(nomeReg), nome: principale(nome), stato: 'trovato' } : null);
      }
      return altri.get(k);
    };
    (lettura.righe || []).forEach((rg) => {
      const x = personaRiga(rg.nomeReg, rg.idApp);
      if (!x || !x.nome || x.stato === 'ambiguo' || x.stato === 'incompleto') return;
      const k = chiaveSocio(x.nome);
      if (!ni.has(k)) ni.set(k, { n: x.nome, m: null, i: false, f: null, nomeReg: new Set(), celle: [] });
      const y = ni.get(k);
      y.nomeReg.add(x.nomeReg);
      const fo = lettura.fogli.find((z) => z.nome === rg.foglio);
      if (fo && fo.ultimoMese && (!y.f || fo.ultimoMese > y.f)) y.f = fo.ultimoMese; // ultimo mese dei suoi corsi
      y.m = y.m === null ? new Set(rg.mesi) : new Set(rg.mesi.filter((ym) => y.m.has(ym)));
      if (rg.assoc) y.i = true;
      if (rg.assoc || rg.mesi.length) y.celle.push(rg.foglio);
    });
    // corsi di ogni socio, per sapere a quale ente va tesserato (FIP per il basket, UISP per gli altri):
    //  c = tutti i corsi dell'anno (iscrizioni e pagamenti); i = quelli che frequenta ora, cioè con l'iscrizione
    //  e con mesi ancora da fare non tutti in grigio (chi ha cambiato corso ha qui solo quello nuovo).
    //  Il libro soci mostra i corsi attuali; la cassa basket usa tutti quelli dell'anno.
    const mesiAnno = mesiEsercizio(s);
    const oraM = oggiISO().slice(0, 7);
    const fineCorso = new Map((lettura.fogli || []).map((f) => [f.nome, f.ultimoMese || mesiAnno[mesiAnno.length - 1]]));
    const frequenta = (rg) => {
      const fine = fineCorso.get(rg.foglio) || mesiAnno[mesiAnno.length - 1];
      const da = oraM < mesiAnno[0] ? mesiAnno[0] : oraM;
      if (da > fine) return true; // corso finito: conta l'iscrizione
      const grigi = new Set(rg.mesi || []);
      return mesiAnno.some((m) => m >= da && m <= fine && !grigi.has(m));
    };
    const cs = new Map();
    const aggiungiCorso = (rg, attuale) => {
      if (!rg.nomeReg || !rg.foglio) return;
      const x = personaRiga(rg.nomeReg, rg.idApp);
      if (!x || !x.nome || x.stato === 'ambiguo' || x.stato === 'incompleto') return;
      const k = chiaveSocio(x.nome);
      if (!cs.has(k)) cs.set(k, { n: x.nome, c: new Set(), i: new Set() });
      cs.get(k).c.add(rg.foglio);
      if (attuale) cs.get(k).i.add(rg.foglio);
    };
    (lettura.righe || []).forEach((rg) => aggiungiCorso(rg, frequenta(rg)));
    (lettura.pagamenti || []).forEach((rg) => aggiungiCorso(rg, false));
    const corsiSoci = Array.from(cs.values()).map((y) => {
      const o = { n: y.n, c: Array.from(y.c).sort() };
      const i = Array.from(y.i).sort();
      if (i.length && i.join('|') !== o.c.join('|')) o.i = i;
      return o;
    }).sort((a, b) => a.n.localeCompare(b.n, 'it'));
    const nonIncassare = Array.from(ni.values()).map((y) => ({ n: y.n, m: Array.from(y.m || []).sort(), i: y.i, f: y.f, nomeReg: Array.from(y.nomeReg), fogli: Array.from(new Set(y.celle)) }))
      .filter((y) => y.m.length || y.i).sort((a, b) => a.n.localeCompare(b.n, 'it'));
    // nome in contabilità di ogni persona del registro (serve alle quote da versare)
    const nomiReg = {};
    persone.forEach((x) => { if (x.nome && x.stato !== 'ambiguo' && x.stato !== 'incompleto') nomiReg[x.key] = x.nome; });
    altri.forEach((x, k) => { if (x && x.nome) nomiReg[k] = x.nome; });

    return {
      persone: Array.from(persone.values()), proposte, presenti, verificare, doppi, saltatiDaTe, quoteCorsi, nonIncassare, corsiSoci, nomiReg, gruppi: gruppiNomi,
      // per il libro soci: nomi in contabilità usati per soci collegati (da aggiungere ai loro altri nomi) e soci dell'app da collegare
      nomiDaLibro: Array.from(persone.values()).filter((x) => x.nomeDaLibro && x.libroId).map((x) => ({ id: x.libroId, nome: x.nomeDaLibro })),
      appDaLibro: Array.from(persone.values()).filter((x) => x.libroDaApp).map((x) => ({ id: x.libroDaApp, appId: x.idApp, nomeApp: x.nomeReg })),
      soci: sociList.map((x) => x.nome).sort((a, b) => a.localeCompare(b, 'it'))
    };
  }

  // un'operazione ha una ricevuta emessa se una sua riga ha il numero di ricevuta o se c'è il documento
  const haRicevuta = (op) => (op.righe || []).some((r) => isNum(r.ric)) || !!(op.ricevute && op.ricevute.length);
  // le quote dei soci avranno una ricevuta; spese, altri incassi e giroconti no
  const serveRicevuta = (op) => (op.righe || []).some((r) => { const d = clean(r.desc); return RX_ASSOC.test(d) || RX_PART.test(d) || RX_PART_NOMESE.test(d); });
  // ultima operazione (in ordine di Libro Giornale) con una ricevuta emessa
  function ultimaRicevuta(sortedOps) {
    let op = null;
    sortedOps.forEach((x) => { if (x.tipo !== 'apertura' && haRicevuta(x)) op = x; });
    if (!op) return null;
    const r = (op.righe || []).filter((y) => isNum(y.ric)).map((y) => Number(y.ric));
    const sn = (op.ricevute || []).map((y) => y.numero).filter(Boolean);
    return { op, ric: r.length ? Math.max(...r) : null, numero: sn.length ? sn[sn.length - 1] : null };
  }
  // ---------------------------------------------------------------- ordine cronologico del Libro Giornale
  // Rimette in ordine di data le operazioni che si possono spostare:
  //  - spese, altri incassi, giroconti (non avranno mai una ricevuta): sempre alla loro data;
  //  - quote senza ricevuta dopo l'ultima ricevuta emessa: in ordine di data tra loro;
  //  - operazioni con ricevuta e quote che le precedono: restano dove sono (i numeri di ricevuta seguono il Libro Giornale).
  // A parità di data resta l'ordine attuale. Restituisce i nuovi ord solo delle operazioni da cambiare.
  function ordineCronologico(sortedOps) {
    const ap = sortedOps.filter((o) => o.tipo === 'apertura');
    const ops = sortedOps.filter((o) => o.tipo !== 'apertura');
    const pos = new Map(ops.map((o, i) => [o.id, i]));
    let kRic = -1;
    ops.forEach((o, i) => { if (haRicevuta(o)) kRic = i; });
    const fissi = [], liberi = [];
    ops.forEach((o, i) => {
      const cr = haRicevuta(o);
      if (!o.data || cr || (i <= kRic && serveRicevuta(o))) fissi.push(o);
      else liberi.push({ o, coda: serveRicevuta(o) });
    });
    const prima = (a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : pos.get(a.id) - pos.get(b.id));
    liberi.sort((x, y) => prima(x.o, y.o));
    // inserisce le operazioni mobili (già in ordine di data) tra quelle ferme, ciascuna alla sua data
    const unisci = (ferme, mobili) => {
      const out = [];
      let si = 0;
      mobili.forEach((o) => {
        while (si < ferme.length && (!ferme[si].data || prima(ferme[si], o) < 0)) out.push(ferme[si++]);
        out.push(o);
      });
      while (si < ferme.length) out.push(ferme[si++]);
      return out;
    };
    // 1) spese, altri incassi e giroconti alla loro data, anche prima delle ricevute
    const alData = unisci(fissi, liberi.filter((x) => !x.coda).map((x) => x.o));
    // 2) quote senza ricevuta: dopo l'ultima operazione con ricevuta, in ordine di data con quello che segue
    const k = kRic >= 0 ? alData.indexOf(ops[kRic]) : -1;
    const nuovo = alData.slice(0, k + 1).concat(unisci(alData.slice(k + 1), liberi.filter((x) => x.coda).map((x) => x.o)));
    // nuovi ord: chi è già in ordine (sottosequenza crescente più lunga) tiene il suo, gli altri vanno in mezzo
    const ords = nuovo.map((o) => num(o.ord));
    const tails = [], prev = new Array(ords.length).fill(-1);
    ords.forEach((v, i) => {
      let lo = 0, hi = tails.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (ords[tails[m]] < v) lo = m + 1; else hi = m; }
      if (lo > 0) prev[i] = tails[lo - 1];
      tails[lo] = i;
    });
    const tiene = new Set();
    for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = prev[i]) tiene.add(i);
    const base = ap.length ? num(ap[ap.length - 1].ord) : 0;
    const out = new Array(nuovo.length);
    let i = 0, spostate = 0;
    while (i < nuovo.length) {
      if (tiene.has(i)) { out[i] = ords[i]; i++; continue; }
      let j = i;
      while (j < nuovo.length && !tiene.has(j)) j++;
      const lo = i > 0 ? out[i - 1] : Math.min(base, (j < nuovo.length ? ords[j] : base + 1) - 1);
      const hi = j < nuovo.length ? ords[j] : lo + (j - i) + 1;
      for (let t = i; t < j; t++) out[t] = lo + (hi - lo) * (t - i + 1) / (j - i + 1);
      spostate += j - i;
      i = j;
    }
    // distanze troppo piccole tra gli ord: si rinumera tutto con numeri interi
    let stretto = ap.length > 0 && out.length > 0 && !(out[0] > base);
    for (let t = 1; t < out.length && !stretto; t++) if (!(out[t] - out[t - 1] > 1e-6)) { stretto = true; break; }
    if (stretto) for (let t = 0; t < out.length; t++) out[t] = base + t + 1;
    const cambi = [];
    nuovo.forEach((o, t) => { if (Math.abs(num(o.ord) - out[t]) > 1e-12) cambi.push({ op: o, ord: out[t] }); });
    return { cambi, spostate, ordine: nuovo };
  }

  // ---------------------------------------------------------------- modifiche nell'app su pagamenti già registrati
  // Impronta dei pagamenti dell'app da cui nasce una scrittura (dati originali dell'app, non le correzioni
  // fatte nel Bilancio prima di registrare): se cambia, nell'app qualcosa è stato modificato.
  function firmaPagamenti(items, lettura) {
    const raw = new Map(((lettura && lettura.pagamenti) || []).map((p) => [p.id, p]));
    return (items || []).map((it) => {
      const p = raw.get(it.id) || it;
      return { id: String(p.id), d: p.data || null, m: mezzoScrittura(p.mezzo), i: isNum(p.importo) ? r2(p.importo) : null, v: p.voce, me: p.mese || null, f: p.foglio || null, ve: p.versamento || null, n: clean(p.nomeReg || '') };
    }).sort((a, b) => a.id.localeCompare(b.id));
  }
  const firmaUguale = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);
  // cosa è cambiato, in parole
  function differenzeFirma(prima, ora) {
    const P = new Map((prima || []).map((x) => [x.id, x])), N = new Map((ora || []).map((x) => [x.id, x]));
    const voce = (x) => (x.v === 'assoc' ? 'iscrizione' : (x.f ? x.f + ' ' : '') + (x.me ? meseNome(x.me) : ''));
    const nome = (x) => x.n || '';
    const out = [];
    P.forEach((x, id) => {
      const y = N.get(id);
      if (!y) { out.push(nome(x) + ', ' + voce(x) + ': non più in questa scrittura (eliminato o cambiato nell’app)'); return; }
      const c = [];
      if (x.i !== y.i) c.push('importo ' + (isNum(x.i) ? fmt(x.i) : 'quota') + ' → ' + (isNum(y.i) ? fmt(y.i) : 'quota'));
      if (x.d !== y.d) c.push('data ' + fmtData(x.d) + ' → ' + fmtData(y.d));
      if (x.m !== y.m) c.push('mezzo ' + x.m + ' → ' + y.m);
      if (x.me !== y.me || x.f !== y.f || x.v !== y.v) c.push(voce(x) + ' → ' + voce(y));
      if (x.ve !== y.ve) c.push('incasso unito o separato');
      if (x.n !== y.n) c.push('nome ' + x.n + ' → ' + y.n);
      if (c.length) out.push(nome(y) + ', ' + voce(y) + ': ' + c.join('; '));
    });
    N.forEach((y, id) => { if (!P.has(id)) out.push(nome(y) + ', ' + voce(y) + ': aggiunto allo stesso incasso'); });
    return out;
  }
  // Piano degli aggiornamenti: per ogni scrittura nata dall'app si confronta l'impronta salvata con i pagamenti
  // di oggi. Si rifanno da sole solo le scritture modificabili: nate dall'app, senza ricevuta, dopo l'ultima
  // ricevuta emessa e mai corrette a mano nel Bilancio; le altre vanno sistemate a mano.
  function pianoModificheApp(lettura, s, sortedOps, opz) {
    const o = opz || {};
    const A = confrontaRegistro(lettura, s, sortedOps, o);
    const perOp = new Map();
    A.presenti.forEach((it) => { const op = it.match && it.match.op; if (!op) return; if (!perOp.has(op.id)) perOp.set(op.id, []); perOp.get(op.id).push(it); });
    const U = ultimaRicevuta(sortedOps);
    const motivoBlocco = (op) => (haRicevuta(op) ? 'ha la ricevuta' : op.aMano ? 'corretta a mano nel Bilancio' : (op.mesiForzati && op.mesiForzati.length) ? 'ha mesi segnati a mano' : U && num(op.ord) < num(U.op.ord) ? 'precede l’ultima ricevuta emessa (n. ' + (U.numero || U.ric) + ')' : null);
    const piano = { baseline: [], aggiorna: [], elimina: [], nuove: [], bloccate: [] };
    const cambiate = [];
    // un socio rinominato nell'app (o dal programma) è lo stesso pagamento: il nome si confronta con quello di adesso
    const rin = rinomineRegistro(s, o.rinomine);
    const conNomeOra = (f) => (f || []).map((x) => ({ ...x, n: rin.attuale(normNome(x.n || '')) }));
    sortedOps.forEach((op) => {
      if (op.fonte !== 'registro' || !op.reg) return;
      const ora = firmaPagamenti(perOp.get(op.id) || [], lettura);
      if (!op.firmaApp) { if (ora.length) piano.baseline.push({ op, firma: ora }); return; }
      if (firmaUguale(op.firmaApp, ora) || firmaUguale(conNomeOra(op.firmaApp), conNomeOra(ora))) return;
      const x = { op, prima: op.firmaApp, ora, diff: differenzeFirma(op.firmaApp, ora) };
      const mb = motivoBlocco(op);
      if (mb) piano.bloccate.push({ ...x, motivo: mb }); else cambiate.push(x);
    });
    const regOps = sortedOps.filter((op) => op.fonte === 'registro' && op.reg && op.firmaApp);
    // nuovi pagamenti aggiunti nell'app a un incasso che ha già la sua scrittura
    const veNuovi = new Set();
    A.proposte.forEach((p) => p.voci.forEach((it) => { if (it.versamento) veNuovi.add(it.versamento); }));
    regOps.forEach((op) => {
      if (cambiate.some((x) => x.op.id === op.id) || piano.bloccate.some((x) => x.op.id === op.id)) return;
      if (!op.firmaApp.some((y) => y.ve && veNuovi.has(y.ve))) return;
      const x = { op, prima: op.firmaApp, ora: op.firmaApp, diff: ['nell’app è stato aggiunto un socio allo stesso incasso'] };
      const mb = motivoBlocco(op);
      if (mb) piano.bloccate.push({ ...x, motivo: mb + ': il nuovo pagamento viene registrato a parte' }); else cambiate.push(x);
    });
    // un pagamento spostato in un incasso (pagamento unico) che ha già una scrittura: anche quella va rifatta
    if (cambiate.length) {
      let cresce = true;
      while (cresce) {
        cresce = false;
        const ve = new Set();
        cambiate.forEach((x) => x.ora.concat(x.prima).forEach((y) => { if (y.ve) ve.add(y.ve); }));
        regOps.forEach((op) => {
          if (cambiate.some((x) => x.op.id === op.id) || piano.bloccate.some((x) => x.op.id === op.id)) return;
          if (!op.firmaApp.some((y) => y.ve && ve.has(y.ve))) return;
          const mb = motivoBlocco(op);
          const x = { op, prima: op.firmaApp, ora: op.firmaApp, diff: ['altri pagamenti uniti allo stesso incasso nell’app'] };
          if (mb) {
            // l'incasso ha già una scrittura che non si può rifare: anche le scritture collegate restano da sistemare a mano
            piano.bloccate.push({ ...x, motivo: mb });
            for (let i = cambiate.length - 1; i >= 0; i--) {
              if (cambiate[i].ora.some((y) => y.ve && op.firmaApp.some((z) => z.ve === y.ve))) piano.bloccate.push({ ...cambiate.splice(i, 1)[0], motivo: 'unita a un incasso la cui scrittura ' + mb });
            }
          } else { cambiate.push(x); cresce = true; }
        });
      }
    }
    if (!cambiate.length) return piano;
    // le scritture cambiate si tolgono e i loro pagamenti tornano proposte da registrare
    const via = new Set(cambiate.map((x) => x.op.id));
    const A2 = confrontaRegistro(lettura, s, sortedOps.filter((op) => !via.has(op.id)), o);
    const idLettura = new Set(lettura.pagamenti.map((p) => p.id));
    const propDi = new Map();
    A2.proposte.forEach((p) => { p.firma = firmaPagamenti(p.voci, lettura); p.voci.forEach((it) => propDi.set(it.id, p)); });
    const altrove = new Set(A2.presenti.map((it) => it.id));
    cambiate.forEach((x) => {
      x.props = new Set(); x.problemi = false;
      new Set(x.prima.map((y) => y.id).concat(x.ora.map((y) => y.id))).forEach((id) => {
        if (propDi.has(id)) x.props.add(propDi.get(id));
        else if (idLettura.has(id) && !altrove.has(id)) x.problemi = true; // pagamento da controllare
      });
    });
    // gruppi di scritture che condividono proposte (unioni e separazioni di incassi)
    const fatti = new Set();
    cambiate.forEach((x) => {
      if (fatti.has(x)) return;
      const ops = [x], props = new Set(x.props);
      fatti.add(x);
      let cresce = true;
      while (cresce) {
        cresce = false;
        cambiate.forEach((y) => { if (!fatti.has(y) && Array.from(y.props).some((p) => props.has(p))) { fatti.add(y); ops.push(y); y.props.forEach((p) => props.add(p)); cresce = true; } });
      }
      const P = Array.from(props);
      if (ops.some((y) => y.problemi) || P.some((p) => !p.incluso || !p.scrittura.righe.length)) {
        ops.forEach((y) => piano.bloccate.push({ ...y, motivo: 'pagamenti da controllare nel Registro pagamenti' }));
        return;
      }
      if (ops.length === 1 && P.length === 1) piano.aggiorna.push({ ...x, prop: P[0] });
      else { ops.forEach((y) => piano.elimina.push(y)); P.forEach((p) => piano.nuove.push(p)); }
    });
    return piano;
  }

  // ord delle nuove operazioni (in ordine di data): dopo l'ultima registrazione con data uguale o precedente;
  // le quote dei soci (che avranno una ricevuta) mai prima di un'operazione con una ricevuta già emessa,
  // perché i numeri di ricevuta seguono il Libro Giornale. Oppure in fondo al Libro Giornale.
  // opz.senzaRicevute: solo la data (per spiegare lo spostamento); opz.serveRicevuta === false: spese e simili
  function ordiniInserimento(sortedOps, date, cronologico, opz) {
    const maxOrd = sortedOps.reduce((m, x) => Math.max(m, num(x.ord)), 0);
    if (!cronologico) return date.map((d, i) => maxOrd + 1 + i);
    const ap = sortedOps.find((x) => x.tipo === 'apertura');
    const ops = sortedOps.filter((x) => x.tipo !== 'apertura');
    let kRic = -1;
    if (!(opz && (opz.senzaRicevute || opz.serveRicevuta === false))) ops.forEach((x, i) => { if (haRicevuta(x)) kRic = i; });
    const pos = date.map((d) => { let k = -1; ops.forEach((x, i) => { if (x.data && x.data <= d) k = i; }); return Math.max(k, kRic); });
    const out = [];
    let i = 0;
    while (i < date.length) {
      let j = i;
      while (j < date.length && pos[j] === pos[i]) j++;
      const k = pos[i];
      const lo = k >= 0 ? num(ops[k].ord) : (ap ? num(ap.ord) : 0);
      let hi = k + 1 < ops.length ? num(ops[k + 1].ord) : lo + (j - i) + 1;
      if (!(hi > lo)) hi = lo + 1;
      for (let t = i; t < j; t++) out.push(lo + (hi - lo) * (t - i + 1) / (j - i + 1));
      i = j;
    }
    return out;
  }

  // ---------------------------------------------------------------- ricevute
  // importo in lettere come nel foglio DATI: 75 -> "SETTANTACINQUE/00"
  function lettereIntero(n) {
    const U = ['', 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove', 'dieci', 'undici', 'dodici', 'tredici', 'quattordici', 'quindici', 'sedici', 'diciassette', 'diciotto', 'diciannove'];
    const D = ['', '', 'venti', 'trenta', 'quaranta', 'cinquanta', 'sessanta', 'settanta', 'ottanta', 'novanta'];
    const sotto100 = (x) => {
      if (x < 20) return U[x];
      let d = D[Math.floor(x / 10)];
      const u = x % 10;
      if (u === 1 || u === 8) d = d.slice(0, -1);
      return d + (u === 3 ? 'tré' : U[u]);
    };
    const sotto1000 = (x) => {
      const c = Math.floor(x / 100), r = x % 100;
      let s = c === 0 ? '' : (c === 1 ? 'cento' : U[c] + 'cento');
      if (c && Math.floor(r / 10) === 8) s = s.slice(0, -1);
      return s + (r ? sotto100(r) : '');
    };
    if (!n) return 'zero';
    if (n >= 1e6) {
      const mil = Math.floor(n / 1e6), r = n % 1e6;
      return (mil === 1 ? 'unmilione' : lettereIntero(mil) + 'milioni') + (r ? lettereIntero(r) : '');
    }
    const mig = Math.floor(n / 1000), r = n % 1000;
    return (mig ? (mig === 1 ? 'mille' : sotto1000(mig) + 'mila') : '') + (r ? sotto1000(r) : '');
  }
  function numeroInLettere(v) {
    const c = Math.round(Math.abs(num(v)) * 100);
    return lettereIntero(Math.floor(c / 100)).toUpperCase() + '/' + String(c % 100).padStart(2, '0');
  }
  // come la macro: solo cifre, via lo 00 iniziale, prefisso 39 se manca
  function normalizzaTelefono(v, prefisso) {
    let c = String(v == null ? '' : v).replace(/\D/g, '');
    if (!c) return '';
    if (c.startsWith('00')) c = c.slice(2);
    if (c.length <= 11) c = String(prefisso || '39') + c;
    return c;
  }
  // dati dell'associazione e testi della ricevuta (dal foglio RICEVUTA della maschera Excel)
  function enteDefault() {
    return {
      intestazione: ['Team Arti Orientali a.s.d.', 'Viale Brigata Ravenna, 8 - 15121 Alessandria (Al)', 'C.F. 96045160064', 'tel. 366/3587966', 'www.taoitalia.org', 'direzione@taoitalia.org'],
      timbro: ['TEAM ARTI ORIENTALI A.S.D.', 'Viale Brigata Ravenna, 8 15121 Alessandria', 'C.F. 96045160064'],
      citta: 'Alessandria',
      causali: { assoc: 'QUOTA ASSOCIAZIONE {es}', part: "QUOTA PARTECIPAZIONE ATTIVITA' SPORTIVA", entrambe: 'QUOTA ASS. {es} + QUOTA PART. ATT. SPORT.' },
      discipline: ['KUNG FU', 'PALLACANESTRO', 'TAI CHI CHUAN'],
      piede: ['Esente da bollo art. 7 tabella allegato B - Dpr. 26/10/1972 e successive modifiche', 'Corrispettivo non soggetto ad IVA ex art. 4 del DPR IVA e non soggetto ad imposte', 'dirette ex art. 148 del TUIR.'],
      formatoNumero: '{n}/{aa}',
      prefisso: '39',
      messaggio: 'Ricevuta n. {numero} - Team Arti Orientali a.s.d.',
      // messaggi WhatsApp per il certificato medico: uno per avviso (in scadenza tra 60 e 30 giorni, entro 30 giorni,
      // scaduto, mancante), per i minori (a chi ne fa le veci, con {nome}) e per gli adulti (del tu)
      certMsg: {
        mancante_minore: 'Le segnaliamo che, salvo nostro errore amministrativo, non abbiamo il certificato medico uso sportivo non agonistico di {nome}.\nPer partecipare alle nostre lezioni è necessario consegnarcelo il prima possibile ed entro il 31/01/2027.\nLe auguriamo un’ottima giornata',
        mancante_adulto: 'Ti segnaliamo che, salvo nostro errore amministrativo, non abbiamo il tuo certificato medico uso sportivo non agonistico.\nPer partecipare alle nostre lezioni è necessario consegnarcelo il prima possibile ed entro il 31/01/2027.\nTi auguriamo un’ottima giornata',
        scaduto_minore: 'Le segnaliamo che, salvo nostro errore amministrativo, il certificato medico uso sportivo non agonistico di {nome} risulta essere scaduto.\nPer partecipare alle nostre lezioni è necessario consegnarci un certificato in corso di validità il prima possibile ed entro il 31/01/2027.\nLe auguriamo un’ottima giornata',
        scaduto_adulto: 'Ti segnaliamo che, salvo nostro errore amministrativo, il tuo certificato medico uso sportivo non agonistico risulta essere scaduto.\nPer partecipare alle nostre lezioni è necessario consegnarci un certificato in corso di validità il prima possibile ed entro il 31/01/2027.\nTi auguriamo un’ottima giornata',
        s60_minore: 'Riteniamo farle cosa gradita segnalarle che il certificato medico uso sportivo non agonistico di {nome} scade il {scadenza}.\nVisti i tempi occorrenti per ottenere un nuovo certificato, le consigliamo di prenotare quanto prima la visita.\nLe auguriamo un’ottima giornata',
        s60_adulto: 'Riteniamo farti cosa gradita segnalarti che il tuo certificato medico uso sportivo non agonistico scade il {scadenza}.\nVisti i tempi occorrenti per ottenere un nuovo certificato, ti consigliamo di prenotare quanto prima la visita.\nTi auguriamo un’ottima giornata',
        s30_minore: 'Le segnaliamo che il certificato medico uso sportivo non agonistico di {nome} scade a breve, il {scadenza}.\nLa invitiamo a ottenere un nuovo certificato quanto prima per poter continuare a frequentare le nostre lezioni.\nLe auguriamo un’ottima giornata',
        s30_adulto: 'Ti segnaliamo che il tuo certificato medico uso sportivo non agonistico scade a breve, il {scadenza}.\nTi invitiamo a ottenere un nuovo certificato quanto prima per poter continuare a frequentare le nostre lezioni.\nTi auguriamo un’ottima giornata'
      },
      logo: '', firma: '',
      // correzione della posizione sulla carta (millimetri, percentuale) per le stampanti che non centrano il foglio A5
      stampaDx: 0, stampaDy: 0, stampaScala: 100,
      // formato carta impostato nella stampante: «A5» oppure «A4» (foglio A5 nel cassetto, stampante su A4)
      stampaCarta: 'A5'
    };
  }
  const esBreve = (s) => s.es.replace(/^(\d{4})-\d{2}(\d{2})$/, '$1-$2'); // 2026-2027 -> 2026-27
  const etichettaRicevuta = (n, s, ente, bis) => String((ente && ente.formatoNumero) || '{n}/{aa}').replace('{n}', isNum(n) ? testoRic(n, bis) : n).replace('{aa}', s.inizio.slice(2, 4)).replace('{aaaa}', s.inizio.slice(0, 4));
  const fineMese = (ym) => { const [y, m] = ym.split('-').map(Number); return ym + '-' + pad2(new Date(Date.UTC(y, m, 0)).getUTCDate()); };

  // anagrafica: la riga che corrisponde al nome usato in contabilità
  function trovaAnagrafica(lista, nomeContabilita) {
    const k = chiaveSocio(nomeContabilita);
    const diretto = (lista || []).find((a) => a.contabilita && chiaveSocio(a.contabilita) === k);
    if (diretto) return { riga: diretto, certo: true };
    const J = parseNome(nomeContabilita);
    let best = [], top = 0;
    (lista || []).forEach((a) => {
      if (a.contabilita) return; // già collegata a un altro nome
      const sc = punteggioNome(parseNome(a.socio), J);
      if (sc > top) { top = sc; best = [a]; } else if (sc && sc === top) best.push(a);
    });
    if (best.length === 1) return { riga: best[0], certo: top >= 90 };
    return { riga: null, candidati: best };
  }

  // dati della ricevuta di un socio a partire dalla sua quota in un'operazione
  function ricevutaDaOperazione(op, nomeSocio, anag, ente, s) {
    const e = { ...enteDefault(), ...(ente || {}) };
    const k = chiaveSocio(nomeSocio);
    let importo = 0, assoc = false, part = false;
    const mesi = new Set();
    (op.righe || []).forEach((r) => {
      const d = clean(r.desc);
      let m = RX_ASSOC.exec(d);
      if (m && chiaveSocio(m[1]) === k) { importo += num(r.avere) - num(r.dare); assoc = true; return; }
      m = RX_PART.exec(d) || RX_PART_NOMESE.exec(d);
      if (m && chiaveSocio(m[2]) === k) {
        importo += num(r.avere) - num(r.dare); part = true;
        if (m[3]) parsePeriodo(m[3]).forEach((x) => mesi.add(x));
      }
    });
    mesiForzatiOp(op).forEach((f) => { if (chiaveSocio(f.socio) === k) f.mesi.forEach((x) => mesi.add(x)); });
    const ms = Array.from(mesi).sort();
    const tipo = assoc && part ? 'entrambe' : assoc ? 'assoc' : 'part';
    const a = anag || {};
    return {
      socio: clean(nomeSocio), anagId: a.id || null,
      data: op.data || oggiISO(),
      pagatore: clean(a.pagatore || a.socio || ''), cf: clean(a.cf || '').toUpperCase(),
      importo: r2(importo),
      causale: String(e.causali[tipo] || '').replace('{es}', esBreve(s)),
      dal: ms.length ? ms[0] + '-01' : '', al: ms.length ? fineMese(ms[ms.length - 1]) : '',
      disciplina: clean(a.disciplina || ''),
      minore: clean(a.minore || ''), natoA: clean(a.natoA || ''), natoIl: a.natoIl || '', residenza: clean(a.residenza || ''),
      telefono: clean(a.telefono || '')
    };
  }

  // la ricevuta come immagine vettoriale A5 orizzontale (210 x 148 mm), stessa impaginazione del foglio RICEVUTA
  const xmlEsc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function ricevutaSVG(r, ente, opts) {
    const e = { ...enteDefault(), ...(ente || {}) };
    const o = opts || {};
    const SANS = "Calibri, Carlito, 'Segoe UI', Arial, sans-serif";
    const ARIAL = 'Arial, Helvetica, sans-serif';
    const SERIF = "Cambria, Caladea, 'Times New Roman', serif";
    const PT = 0.3528;
    // larghezza stimata del testo (mm): serve solo a non far sovrapporre i campi lunghi
    const larg = (t, pt, bold) => String(t).length * pt * PT * (bold ? 0.56 : 0.5);
    const txt = (x, y, t, pt, extra) => {
      const x2 = extra || {};
      if (t === '' || t == null) return '';
      let fit = '';
      if (x2.max && larg(t, pt, x2.bold) > x2.max) fit = ' textLength="' + x2.max.toFixed(1) + '" lengthAdjust="spacingAndGlyphs"';
      return '<text x="' + x + '" y="' + y + '" font-family="' + (x2.font || SANS).replace(/"/g, "'") + '" font-size="' + (pt * PT).toFixed(3) + '"' +
        (x2.bold ? ' font-weight="700"' : '') + (x2.anchor ? ' text-anchor="' + x2.anchor + '"' : '') + fit + '>' + xmlEsc(t) + '</text>';
    };
    const data = (iso) => (iso ? fmtData(iso) : '');
    let h = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 148" width="' + (o.width || '210mm') + '" height="' + (o.height || '148mm') + '">' +
      '<rect x="0" y="0" width="210" height="148" fill="#fff"/>';
    // posizioni (mm) misurate sulla stampa della maschera Excel su A5 orizzontale («MASCHERA RICEVUTA.xlsm»)
    if (e.logo) h += '<image href="' + e.logo + '" x="10.6" y="9.9" width="32.5" height="35.3" preserveAspectRatio="xMidYMid meet"/>';
    e.intestazione.forEach((t, i) => { h += txt(121.75, 20.4 + i * 3.34, t, 8); });
    const box = (y) => '<rect x="157.1" y="' + y + '" width="42.2" height="6.2" fill="none" stroke="#000" stroke-width="0.65"/>';
    h += txt(156.26, 49.4, 'RICEVUTA n.', 14, { anchor: 'end' });
    h += box(44.85);
    h += txt(178.2, 49.4, r.numeroEtichetta || '', 14, { anchor: 'middle', bold: true, max: 40 });
    h += txt(156.3, 59.4, '€', 14, { anchor: 'end' });
    h += box(54.75);
    h += txt(178.2, 59.4, isNum(r.importo) && num(r.importo) ? fmt(r.importo) : '', 14, { anchor: 'middle', bold: true, max: 40 });
    const X = 11.09;
    h += txt(X, 67.6, 'Si dichiara di aver ricevuto da', 10);
    h += txt(64.94, 67.6, r.pagatore, 10, { bold: true, max: 60 });
    h += txt(126.75, 67.6, 'Codice fiscale', 10);
    h += txt(146.8, 67.6, r.cf, 10, { bold: true, max: 52 });
    h += txt(X, 74.4, 'la somma di', 10);
    h += txt(36.2, 74.4, '€', 10);
    h += txt(43.7, 74.4, isNum(r.importo) && num(r.importo) ? numeroInLettere(r.importo) : '', 10, { bold: true, max: 154 });
    h += txt(X, 81.6, 'per', 10);
    h += txt(17.5, 81.6, r.causale, 10, { bold: true, max: 181 });
    h += txt(X, 88.4, 'Periodo dal', 10);
    h += txt(31.41, 88.4, data(r.dal), 10, { bold: true });
    h += txt(118.07, 88.4, 'al', 10);
    h += txt(121.9, 88.4, data(r.al), 10, { bold: true });
    h += txt(X, 95.4, 'Disciplina praticata', 10);
    h += txt(43.7, 95.4, r.disciplina, 10, { bold: true, max: 154 });
    h += txt(X, 103.3, 'Cognome e nome minore', 10);
    h += txt(64.94, 103.3, r.minore, 10, { bold: true, max: 133 });
    h += txt(X, 107.8, 'nato a', 10);
    h += txt(31.41, 107.8, r.natoA, 10, { bold: true, max: 120 });
    h += txt(154.9, 107.8, 'il', 10);
    h += txt(157.73, 107.8, data(r.natoIl), 10, { bold: true });
    h += txt(X, 112.4, 'residente a', 10);
    h += txt(31.41, 112.4, r.residenza, 10, { bold: true, max: 166 });
    const yPiede = [118.9, 122.2, 125.8];
    e.piede.forEach((t, i) => { h += txt(11.05, yPiede[i] || 125.8 + (i - 2) * 3.4, t, 8, { font: ARIAL, max: 110 }); });
    if (e.firma) h += '<image href="' + e.firma + '" x="124.5" y="122.4" width="51.2" height="10.2" preserveAspectRatio="xMidYMid meet" opacity="0.92"/>';
    e.timbro.forEach((t, i) => { h += txt(150.3, [125.1, 128.9, 132.3][i] || 132.3 + (i - 2) * 3.4, t, i ? 8 : 9, { anchor: 'middle', font: SERIF, bold: i === 0, max: 54 }); });
    h += txt(X, 134.6, (e.citta || '') + ', lì', 10);
    h += txt(53.9, 134.6, data(r.data), 10, { anchor: 'middle' });
    h += txt(82.3, 134.6, 'Firma', 10);
    return h + '</svg>';
  }

  // anagrafica dal foglio DATI della maschera Excel: A socio, B pagatore, C codice fiscale, D disciplina,
  // E minore, F nato a, G nato il, H residente a, I quota mensile, J telefono
  function importaAnagrafica(wb) {
    const ws = wb.getWorksheet('DATI') || wb.worksheets.find((w) => /dati|soci|anagraf/i.test(w.name));
    if (!ws) throw new Error('Nel file non trovo il foglio «DATI» con l’elenco dei soci.');
    const out = [];
    const txtC = (c) => { const v = valoreCella(ws.getCell(c)); if (v instanceof Date) return isoUTC(v); return clean(v == null ? '' : String(v)); };
    const esportato = /libro giornale/i.test(txtC('K1'));
    for (let r = 1; r <= ws.rowCount; r++) {
      const socio = txtC('A' + r);
      if (!socio || /^(nominativ|socio|cognome)/i.test(socio)) continue;
      const g = valoreCella(ws.getCell('G' + r));
      const quota = valoreCella(ws.getCell('I' + r));
      const tel = valoreCella(ws.getCell('J' + r));
      const telT = tel == null ? '' : clean(typeof tel === 'number' ? String(Math.round(tel)) : String(tel));
      const senza = /^senza/i.test(telT);
      const x = {
        socio, pagatore: txtC('B' + r), cf: txtC('C' + r).toUpperCase(), disciplina: txtC('D' + r),
        minore: txtC('E' + r), natoA: txtC('F' + r), natoIl: g instanceof Date ? isoUTC(g) : '', residenza: txtC('H' + r),
        quota: isNum(quota) ? Number(quota) : null, telefono: senza ? '' : telT
      };
      if (senza) x.senzaTelefono = true;
      // colonne K e L del file esportato dal Bilancio (nella maschera originale in L ci sono gli elenchi degli importi)
      if (esportato && txtC('K' + r)) x.contabilita = txtC('K' + r);
      if (esportato && txtC('L' + r)) x.note = txtC('L' + r);
      out.push(x);
    }
    return out;
  }
  // unisce le righe importate con l'anagrafica esistente (stesso socio = aggiornato, nuovi = aggiunti)
  function unisciAnagrafica(attuale, importata, newId) {
    const lista = (attuale || []).map((a) => ({ ...a }));
    let nuovi = 0, aggiornati = 0;
    importata.forEach((x) => {
      const k = normNome(x.socio);
      const a = lista.find((y) => normNome(y.socio) === k);
      if (a) {
        let cambiato = false;
        Object.keys(x).forEach((f) => { if (x[f] !== '' && x[f] !== null && x[f] !== a[f]) { a[f] = x[f]; cambiato = true; } });
        if (cambiato) aggiornati++;
      } else { lista.push({ id: newId(), ...x }); nuovi++; }
    });
    lista.sort((a, b) => a.socio.localeCompare(b.socio, 'it'));
    return { lista, nuovi, aggiornati };
  }

  // ---------------------------------------------------------------- libro soci
  // Un socio per riga, come nel libro cartaceo: chi esce e rientra ha più righe (stesso codice fiscale).
  // Lettere nella colonna del recesso: corso di basket del socio ancora attivo.
  const BASKET_LETTERE = { '*': 'BASKET C', m: 'BASKET M', se: 'BASKET SM el', sm: 'BASKET SM medie' };
  const BASKET_CORSI = ['BASKET C', 'BASKET M', 'BASKET SM el', 'BASKET SM medie'];
  const BASKET_NOMI = { 'BASKET C': 'Basket Castelceriolo', 'BASKET M': 'Basket Mandrogne', 'BASKET SM el': 'Basket Spinetta elementari', 'BASKET SM medie': 'Basket Spinetta medie' };
  // ente a cui si tessera chi frequenta un corso: FIP per il basket (tranne le medie di Spinetta), UISP per tutti gli altri
  const ENTI = ['UISP', 'FIP'];
  const enteCorso = (corso) => (/^basket/i.test(clean(corso || '')) && !/sm\s*medie/i.test(corso) ? 'FIP' : 'UISP');
  function entiDaCorsi(corsi) {
    const set = new Set((corsi || []).map(enteCorso));
    return ENTI.filter((x) => set.has(x));
  }
  // disciplina della ricevuta dai corsi: basket = pallacanestro, tai chi = tai chi chuan, gli altri = kung fu;
  // chi frequenta basket e kung fu ha «KUNG FU E PALLACANESTRO». Le parole sono quelle delle impostazioni.
  function disciplinaDaCorsi(corsi, ente) {
    const lista = ente && Array.isArray(ente.discipline) && ente.discipline.length ? ente.discipline : enteDefault().discipline;
    const trova = (rx, def) => lista.find((d) => rx.test(d)) || def;
    const set = new Set();
    (corsi || []).forEach((c) => { if (!clean(c)) return; set.add(isBasket(c) ? 'B' : /tai\s*chi/i.test(c) ? 'T' : 'K'); });
    const out = [];
    if (set.has('K')) out.push(trova(/kung/i, 'KUNG FU'));
    if (set.has('T')) out.push(trova(/tai/i, 'TAI CHI CHUAN'));
    if (set.has('B')) out.push(trova(/pallacanestro|basket/i, 'PALLACANESTRO'));
    return out.length > 1 ? out.slice(0, -1).join(', ') + ' E ' + out[out.length - 1] : out[0] || '';
  }
  // corsi segnati nel libro soci: basket (un corso) e, con «kungfu», anche kung fu / tai chi
  const corsiLibro = (e) => (e && e.basket ? [e.basket].concat(e.kungfu ? ['kung fu'] : []) : []);
  // corsi trovati in automatico: dal registro pagamenti (quelli frequentati ora) o, senza, dalla lettera del
  // basket nel libro; segnati nel libro basket e kung fu insieme, ci sono tutti e due anche se il registro ne ha uno
  function corsiAutomatici(e, s, contabilita) {
    // contabilita: il nome nel Libro Giornale o l'elenco dei nomi del socio (principale e altri)
    const daRegistro = [];
    [].concat(contabilita || []).forEach((n) => corsiSocio(s, n, true).forEach((c) => { if (!daRegistro.includes(c)) daRegistro.push(c); }));
    const corsi = daRegistro.length ? daRegistro.slice() : corsiLibro(e);
    if (e && e.basket && e.kungfu) {
      if (!corsi.some(isBasket)) corsi.push(e.basket);
      if (!corsi.some((c) => !isBasket(c))) corsi.push('kung fu');
    }
    return corsi;
  }
  // dai corsi scelti a mano: il corso di basket da scrivere nel libro (quello già segnato, se c'è ancora)
  // e se il socio fa anche kung fu / tai chi
  function basketDaCorsi(corsi, prima) {
    const b = (corsi || []).filter(isBasket);
    const basket = b.length ? (prima && b.includes(prima) ? prima : b[0]) : null;
    return { basket, kungfu: !!basket && (corsi || []).some((c) => !isBasket(c)) };
  }
  // numero nel libro soci: intero, con un'eventuale aggiunta («bis», «ter»…) quando lo stesso numero è stato dato
  // a più soci. Nella riga del libro: n (numero) e nBis (aggiunta, solo se c'è).
  const AGGIUNTE_LIBRO = ['bis', 'ter', 'quater', 'quinquies', 'sexies', 'septies', 'octies', 'novies', 'decies'];
  function leggiNumeroLibro(t) {
    if (typeof t === 'number') return t >= 1 && Number.isInteger(t) ? { n: t, bis: null } : null;
    const m = /^\s*(\d{1,6})\s*[-/.]?\s*([A-Za-z]+)?\s*$/.exec(String(t == null ? '' : t));
    if (!m || Number(m[1]) < 1) return null;
    const bis = m[2] ? m[2].toLowerCase() : null;
    return bis && !AGGIUNTE_LIBRO.includes(bis) ? null : { n: Number(m[1]), bis };
  }
  const haNumeroLibro = (e) => !!e && e.n !== null && e.n !== undefined && e.n !== '' && isFinite(Number(e.n));
  const bisLibroDi = (e) => (e && e.nBis && AGGIUNTE_LIBRO.includes(e.nBis) ? e.nBis : null);
  const testoNumero = (n, bis) => String(n) + (bis ? ' ' + bis : '');
  const testoNumeroLibro = (e) => (haNumeroLibro(e) ? testoNumero(Number(e.n), bisLibroDi(e)) : '');
  // per l'ordine del libro: 45, 45 bis, 45 ter, 46… (null senza numero)
  const ordineNumeroLibro = (e) => (haNumeroLibro(e) ? Number(e.n) + (bisLibroDi(e) ? (AGGIUNTE_LIBRO.indexOf(e.nBis) + 1) / 100 : 0) : null);
  // regola del bis: se lo stesso numero (con la stessa aggiunta) è di più soci, tiene il numero chi è entrato prima
  // nel libro (data della delibera di ammissione, poi data della scheda, poi ordine delle righe dell'Excel importato);
  // gli altri prendono la prima aggiunta libera di quel numero: bis, poi ter… Chi ha già un'aggiunta sua la tiene.
  // Dà le righe che cambiano: { id, n, da (aggiunta di prima o null), a (aggiunta nuova) }.
  function bisLibro(libro) {
    const gruppi = new Map();
    // una riga per id (una riga ripetuta per errore nei dati non deve far girare la regola all'infinito)
    const ids = new Set();
    (libro || []).filter((r) => r && r.id && !r.inAttesa && haNumeroLibro(r) && !ids.has(r.id) && ids.add(r.id)).forEach((r) => {
      const k = Number(r.n);
      if (!gruppi.has(k)) gruppi.set(k, []);
      gruppi.get(k).push(r);
    });
    const data = (x, y) => (x || '9999-99-99').localeCompare(y || '9999-99-99');
    const out = [];
    gruppi.forEach((g, n) => {
      if (g.length < 2) return;
      const usate = new Set(g.map((r) => bisLibroDi(r) || ''));
      if (usate.size === g.length) return; // nessun numero doppio
      const ord = g.slice().sort((a, b) => data(a.dataAmmissione, b.dataAmmissione) || data(a.dataScheda, b.dataScheda) || String(a.id).localeCompare(String(b.id), 'it', { numeric: true }));
      const visti = new Set();
      ord.forEach((r) => {
        const k = bisLibroDi(r) || '';
        if (!visti.has(k)) { visti.add(k); return; }
        const a = AGGIUNTE_LIBRO.find((b) => !usate.has(b));
        if (!a) return;
        usate.add(a); visti.add(a);
        out.push({ id: r.id, n, da: k || null, a });
      });
    });
    return out;
  }
  // numeri del libro soci: le righe indicate perdono il numero (tornano nuovi soci in attesa) e chi le seguiva
  // nell'ordine scala in avanti, prendendo i numeri liberati. Si usano gli stessi numeri di prima, dal primo
  // numero tolto in poi (restano anche eventuali buchi); gli ultimi restano liberi. Dà i numeri che cambiano.
  function togliNumeriLibro(libro, togli) {
    const T = togli instanceof Set ? togli : new Set(togli || []);
    const conN = (libro || []).filter((r) => r && r.id && !r.inAttesa && r.n !== null && r.n !== undefined && r.n !== '' && isFinite(Number(r.n)));
    const inT = conN.filter((r) => T.has(r.id));
    if (!inT.length) return [];
    const m = Math.min(...inT.map((r) => Number(r.n)));
    // i numeri scritti a mano e quelli con l'aggiunta (bis…) restano dove sono: gli altri scalano saltandoli
    const coda = conN.filter((r) => Number(r.n) >= m && !((r.nManuale || bisLibroDi(r)) && !T.has(r.id))).sort((a, b) => Number(a.n) - Number(b.n) || String(a.id).localeCompare(String(b.id)));
    // il numero di un bis tolto resta del socio che ha il numero semplice: non libera un posto
    const posti = coda.filter((r) => !(T.has(r.id) && bisLibroDi(r))).map((r) => Number(r.n));
    const out = [];
    coda.filter((r) => !T.has(r.id)).forEach((r, i) => { if (Number(r.n) !== posti[i]) out.push({ id: r.id, da: Number(r.n), a: posti[i] }); });
    return out;
  }
  const stessiCorsi = (a, b) => { const x = new Set((a || []).map((c) => clean(c).toLowerCase())), y = new Set((b || []).map((c) => clean(c).toLowerCase())); return x.size === y.size && Array.from(x).every((c) => y.has(c)); };
  const csCache = new WeakMap();
  // attuali = solo i corsi che il socio frequenta ora (se il registro li distingue)
  function corsiSocio(s, nome, attuali) {
    const src = s && s.registro && s.registro.corsiSoci;
    if (!src || !Array.isArray(src.soci) || !nome) return [];
    if (!csCache.has(src)) csCache.set(src, new Map(src.soci.filter((y) => y && y.n).map((y) => [chiaveSocio(y.n), y])));
    const y = csCache.get(src).get(chiaveSocio(nome));
    if (!y) return [];
    return (attuali && Array.isArray(y.i) && y.i.length ? y.i : y.c) || [];
  }
  const CF_MESI = 'ABCDEHLMPRST';
  const CF_OMO = 'LMNPQRSTUV';
  // data di nascita e sesso dal codice fiscale (anche con omocodia)
  function datiDaCF(cf, oggi) {
    const c = clean(cf || '').toUpperCase().replace(/\s/g, '');
    if (!/^[A-Z]{6}[0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/.test(c)) return null;
    const dig = (t) => t.split('').map((ch) => (/\d/.test(ch) ? ch : String(CF_OMO.indexOf(ch)))).join('');
    const yy = Number(dig(c.slice(6, 8))), mm = CF_MESI.indexOf(c[8]) + 1;
    let dd = Number(dig(c.slice(9, 11)));
    if (!mm) return null;
    const sesso = dd > 40 ? 'F' : 'M';
    if (dd > 40) dd -= 40;
    const cy = Number(String(oggi || oggiISO()).slice(2, 4));
    const y = (yy > cy ? 1900 : 2000) + yy;
    const d = new Date(Date.UTC(y, mm - 1, dd));
    if (d.getUTCMonth() !== mm - 1) return null;
    return { data: y + '-' + pad2(mm) + '-' + pad2(dd), sesso };
  }
  function cfValido(cf) {
    const c = clean(cf || '').toUpperCase();
    if (!/^[A-Z0-9]{16}$/.test(c) || !datiDaCF(c)) return false;
    const DISP = { 0: 1, 1: 0, 2: 5, 3: 7, 4: 9, 5: 13, 6: 15, 7: 17, 8: 19, 9: 21, A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18, N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23 };
    let sum = 0;
    for (let i = 0; i < 15; i++) {
      const ch = c[i];
      sum += i % 2 === 0 ? DISP[ch] : (/\d/.test(ch) ? Number(ch) : ch.charCodeAt(0) - 65);
    }
    return String.fromCharCode(65 + (sum % 26)) === c[15];
  }
  // «Novi Ligure (Al) - 25/02/1970» -> luogo e data
  function leggiNascita(t, oggi) {
    const x = clean(t || '');
    const m = /^(.*?)[\s\-–,]*(\d{1,2})\s*[/.]\s*(\d{1,2})\s*[/.]\s*(\d{2}|\d{4})\s*$/.exec(x);
    if (!m) return { luogo: x.replace(/[\s\-–]+$/, ''), data: null };
    let y = Number(m[4]);
    if (m[4].length === 2) { const cy = Number(String(oggi || oggiISO()).slice(2, 4)); y += y > cy ? 1900 : 2000; }
    const g = Number(m[2]), me = Number(m[3]);
    const d = new Date(Date.UTC(y, me - 1, g));
    if (d.getUTCMonth() !== me - 1 || d.getUTCDate() !== g || y < 1900) return { luogo: clean(m[1]).replace(/[\s\-–]+$/, ''), data: null };
    return { luogo: clean(m[1]).replace(/[\s\-–]+$/, ''), data: y + '-' + pad2(me) + '-' + pad2(g) };
  }
  function eta(nascita, alGiorno) {
    if (!nascita) return null;
    const a = alGiorno || oggiISO();
    let n = Number(a.slice(0, 4)) - Number(nascita.slice(0, 4));
    if (a.slice(5) < nascita.slice(5)) n--;
    return n;
  }
  const idLibro = (n) => 'n' + String(n).padStart(4, '0');
  // lettura del libro soci Excel (foglio con COGNOME, NOME, … RECESSO/ESCLUSIONE)
  function importaLibro(wb, oggi) {
    const ws = wb.worksheets.find((w) => { for (let r = 1; r <= 8; r++) if (/^cognome$/i.test(clean(String(valoreCella(w.getCell(r, 2)) || '')))) return true; return false; }) || wb.worksheets[0];
    if (!ws) throw new Error('Il file è vuoto.');
    let hr = 0;
    for (let r = 1; r <= 8; r++) if (/^cognome$/i.test(clean(String(valoreCella(ws.getCell(r, 2)) || '')))) hr = r;
    if (!hr) throw new Error('Non trovo la riga dei titoli con «COGNOME» e «NOME»: è il libro soci?');
    const dataCella = (v) => {
      if (v instanceof Date) return isoUTC(v);
      const t = clean(v == null ? '' : String(v));
      const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(t);
      if (!m) return null;
      const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      return y + '-' + pad2(m[2]) + '-' + pad2(m[1]);
    };
    const out = [], avvisi = [];
    for (let r = hr + 1; r <= ws.rowCount; r++) {
      const cognome = clean(String(valoreCella(ws.getCell(r, 2)) || ''));
      if (!cognome) continue;
      const nome = clean(String(valoreCella(ws.getCell(r, 3)) || ''));
      const nv = valoreCella(ws.getCell(r, 1));
      const nl = leggiNumeroLibro(typeof nv === 'number' ? nv : clean(String(nv == null ? '' : nv)));
      const n = nl ? nl.n : null;
      const nasc = leggiNascita(String(valoreCella(ws.getCell(r, 4)) || ''), oggi);
      const cf = clean(String(valoreCella(ws.getCell(r, 6)) || '')).toUpperCase().replace(/\s/g, '');
      const jv = valoreCella(ws.getCell(r, 10));
      const jd = dataCella(jv);
      const lettera = !jd && jv != null ? clean(String(jv)).toLowerCase() : '';
      const e = {
        id: n !== null ? idLibro(n) : 'r' + r, n, ...(nl && nl.bis ? { nBis: nl.bis } : {}), cognome: cognome.toUpperCase(), nome: nome.toUpperCase(),
        luogoNascita: nasc.luogo || '', dataNascita: nasc.data, residenza: clean(String(valoreCella(ws.getCell(r, 5)) || '')), cf,
        dataScheda: dataCella(valoreCella(ws.getCell(r, 7))), dataAmmissione: dataCella(valoreCella(ws.getCell(r, 8))),
        ultimoPagamento: dataCella(valoreCella(ws.getCell(r, 9))), dataRecesso: jd,
        basket: lettera ? (BASKET_LETTERE[lettera] || null) : null, basketCodice: lettera || null
      };
      const nota = [];
      if (n === null) nota.push(clean(String(nv == null ? '' : nv)) ? 'numero progressivo non leggibile («' + clean(String(nv)) + '»)' : 'senza numero progressivo');
      if (!nasc.data) nota.push('data di nascita non leggibile («' + clean(String(valoreCella(ws.getCell(r, 4)) || '')) + '»)');
      if (!cf) nota.push('senza codice fiscale');
      else if (!cfValido(cf)) nota.push('codice fiscale da controllare');
      if (lettera && !BASKET_LETTERE[lettera]) nota.push('lettera «' + lettera + '» nella colonna del recesso: corso da verificare');
      if (nasc.data && cf && datiDaCF(cf, oggi) && datiDaCF(cf, oggi).data !== nasc.data) nota.push('data di nascita diversa da quella del codice fiscale');
      if (nota.length) { e.daVerificare = nota; avvisi.push({ id: e.id, n: testoNumeroLibro(e), nome: e.cognome + ' ' + e.nome, note: nota }); }
      out.push(e);
    }
    // stesso numero due volte: la seconda prende un id distinto
    const ids = new Set();
    out.forEach((e) => { const a = avvisi.find((y) => y.id === e.id && !y.fatto); let id = e.id, k = 2; while (ids.has(id)) id = e.id + '-' + k++; if (a) { a.id = id; a.fatto = true; } e.id = id; ids.add(id); });
    avvisi.forEach((a) => { delete a.fatto; });
    // numeri ripetuti: regola del bis (nBisAuto: aggiunta decisa dal programma, non scritta nel file)
    const perId = new Map(out.map((e) => [e.id, e]));
    bisLibro(out).forEach((c) => {
      const e = perId.get(c.id);
      e.nBis = c.a; e.nBisAuto = true;
      const nota = 'numero ' + testoNumero(c.n, c.da) + ' ripetuto: diventa ' + testoNumero(c.n, c.a);
      // la riga va tra quelle da verificare (l'avviso e la riga hanno lo stesso elenco di note)
      const a = avvisi.find((y) => y.id === e.id);
      if (!Array.isArray(e.daVerificare)) e.daVerificare = a ? a.note : [];
      e.daVerificare.push(nota);
      if (a) { a.n = testoNumeroLibro(e); if (a.note !== e.daVerificare) a.note.push(nota); } else avvisi.push({ id: e.id, n: testoNumeroLibro(e), nome: e.cognome + ' ' + e.nome, note: e.daVerificare });
    });
    return { soci: out, avvisi };
  }

  // collegamenti e situazione di ogni riga del libro nell'esercizio s
  // ctx: { soci: situazioneSoci(...), anag: anagrafica ricevute, oggi }
  // nomi di un socio del libro nel Libro Giornale: il principale (contabilita) e gli altri (altriNomi), senza ripetizioni
  function nomiContabiliLibro(e) {
    const out = [];
    [e && e.contabilita].concat(e && Array.isArray(e.altriNomi) ? e.altriNomi : []).forEach((n) => {
      const c = clean(n || '');
      if (c && !out.some((x) => chiaveSocio(x) === chiaveSocio(c))) out.push(c);
    });
    return out;
  }
  // ---- collegamento tra il libro soci e l'app «Registro pagamenti» (e.appId = id del socio nell'app)
  // nome e cognome in qualunque ordine: «MARIO ROSSI» dell'app = «ROSSI» «MARIO» del libro
  const chiaveNomeCompleto = (n) => normNome(n).replace(/\./g, ' ').split(' ').filter(Boolean).sort().join(' ');
  const nomeAppCompleto = (so) => (so && clean(so.cognome || '') ? clean(so.cognome + ' ' + (so.nome || '')) : clean((so && so.nominativo) || ''));
  const appVivo = (so) => !!(so && so.id && !(so.eliminato === true || so.eliminato === 'true'));
  // la riga più recente di una persona: prima chi non ha la data di recesso, poi l'ammissione o la scheda più recente
  const rigaRecente = (a, b) => (a.dataRecesso ? 1 : 0) - (b.dataRecesso ? 1 : 0) || (a.inAttesa ? 0 : 1) - (b.inAttesa ? 0 : 1) ||
    String(b.dataAmmissione || b.dataScheda || '').localeCompare(String(a.dataAmmissione || a.dataScheda || ''));
  // la stessa persona nel libro: righe con lo stesso codice fiscale (chi esce e rientra) o la riga stessa
  function righePersona(libro, e) {
    if (!e) return [];
    return e.cf ? (libro || []).filter((x) => x && x.cf === e.cf) : [e];
  }
  // socio dell'app → riga del libro (la più recente della persona collegata)
  function libroPerApp(libro) {
    const m = new Map();
    (libro || []).forEach((e) => {
      if (!e || !e.appId) return;
      const r = righePersona(libro, e).slice().sort(rigaRecente)[0] || e;
      const prima = m.get(e.appId);
      if (!prima || rigaRecente(r, prima) < 0) m.set(e.appId, r);
    });
    return m;
  }
  // collegamenti nuovi da proporre: stesso nome e cognome, un solo socio nell'app e una sola persona nel libro
  // (righe con lo stesso codice fiscale contano come una), nessuno dei due già collegato. → [{ id, appId, nomeApp }]
  function collegamentiApp(sociApp, libro) {
    const righe = (libro || []).filter((e) => e && e.id);
    const giaApp = new Set(righe.map((e) => e.appId).filter(Boolean));
    const giaPersona = new Set();
    righe.forEach((e) => { if (e.appId) righePersona(righe, e).forEach((x) => giaPersona.add(x.id)); });
    const perNome = new Map();
    righe.forEach((e) => { const k = chiaveNomeCompleto(e.cognome + ' ' + e.nome); if (!k) return; if (!perNome.has(k)) perNome.set(k, []); perNome.get(k).push(e); });
    const appPerNome = new Map();
    (sociApp || []).filter(appVivo).forEach((so) => { const k = chiaveNomeCompleto(nomeAppCompleto(so)); if (!k) return; if (!appPerNome.has(k)) appPerNome.set(k, []); appPerNome.get(k).push(so); });
    const out = [];
    appPerNome.forEach((ss, k) => {
      if (ss.length !== 1 || giaApp.has(ss[0].id)) return;
      const rr = perNome.get(k);
      if (!rr || !rr.length) return;
      // omonimi con codici fiscali diversi (o senza codice fiscale): non si sceglie
      if (new Set(rr.map((e) => e.cf || 'id:' + e.id)).size > 1) return;
      if (rr.some((e) => giaPersona.has(e.id))) return;
      const e = rr.slice().sort(rigaRecente)[0];
      out.push({ id: e.id, appId: ss[0].id, nomeApp: clean(ss[0].nominativo || nomeAppCompleto(ss[0])) });
    });
    return out;
  }
  // soci collegati che nell'app hanno un nome diverso da quello del libro: [{ id, appId, so, cognome, nome, nominativo, prima }]
  // (il libro è quello giusto: nell'app si scrive cognome e nome del libro, il nominativo «NOME COGNOME» in maiuscolo)
  function nomiDaAllineare(sociApp, libro) {
    const app = new Map((sociApp || []).filter(appVivo).map((so) => [so.id, so]));
    const out = [];
    libroPerApp(libro).forEach((e, appId) => {
      const so = app.get(appId);
      if (!so || !clean(e.cognome || '') || !clean(e.nome || '')) return;
      const cognome = maiuscola(clean(e.cognome)), nome = maiuscola(clean(e.nome));
      const nominativo = clean(nome + ' ' + cognome).toUpperCase();
      const stessoNome = chiaveNomeCompleto(nomeAppCompleto(so)) === chiaveNomeCompleto(nominativo) && normNome(so.nominativo) === normNome(nominativo);
      const uguale = !!clean(so.cognome || '') && normNome(so.cognome) === normNome(cognome) && normNome(so.nome) === normNome(nome) && normNome(so.nominativo) === normNome(nominativo);
      // soloFormato: stesso nome, ma nell'app (socio del vecchio registro) manca la divisione in cognome e nome
      if (!uguale) out.push({ id: e.id, appId, so, cognome, nome, nominativo, prima: clean(so.nominativo || nomeAppCompleto(so)), soloFormato: stessoNome });
    });
    return out.sort((a, b) => a.nominativo.localeCompare(b.nominativo, 'it'));
  }
  // ---- un socio, un nome: le registrazioni scritte con un altro nome dello stesso socio si correggono
  // nomi del socio usati nelle quote del Libro Giornale: [{ nome, ops: [op…] }] (le operazioni con almeno una sua quota
  // o un mese segnato a mano a quel nome)
  function registrazioniNomi(sortedOps, nomi) {
    const per = new Map();
    (nomi || []).forEach((n) => { const k = chiaveSocio(n); if (k && !per.has(k)) per.set(k, { nome: clean(n), ops: [] }); });
    (sortedOps || []).forEach((op) => {
      if (op.tipo === 'apertura') return;
      const visti = new Set();
      sociOperazione(op).concat(mesiForzatiOp(op).map((f) => f.socio)).forEach((n) => {
        const k = chiaveSocio(n);
        if (per.has(k) && !visti.has(k)) { visti.add(k); per.get(k).ops.push(op); }
      });
    });
    return Array.from(per.values());
  }
  const RXD = [[new RegExp(RX_ASSOC.source, 'id'), 1], [new RegExp(RX_PART.source, 'id'), 2], [new RegExp(RX_PART_NOMESE.source, 'id'), 2]];
  const escRe = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // descrizione di una quota con il nome nuovo (null: non è una quota di uno dei nomi vecchi); vecchi = Set di chiaveSocio
  function rinominaDescQuota(desc, vecchi, nuovo) {
    const d = clean(desc);
    for (const [rx, g] of RXD) {
      const m = rx.exec(d);
      if (!m) continue;
      if (!vecchi.has(chiaveSocio(m[g]))) return null;
      return { desc: d.slice(0, m.indices[g][0]) + nuovo + d.slice(m.indices[g][1]), vecchio: m[g] };
    }
    return null;
  }
  // l'operazione con le quote dei nomi vecchi scritte con il nome nuovo (righe, descrizione di cassa «… socio Rossi M.»,
  // mesi segnati a mano); null se non cambia niente
  function rinominaSocioOp(op, vecchi, nuovo) {
    const nome = clean(nuovo);
    let cambiata = false;
    const scritti = new Set();
    const righe = (op.righe || []).map((r) => {
      const x = rinominaDescQuota(r.desc, vecchi, nome);
      if (!x || x.desc === r.desc) return r;
      cambiata = true; scritti.add(x.vecchio);
      return { ...r, desc: x.desc };
    });
    const out = { ...op, righe };
    if (op.descCassa) {
      let dc = op.descCassa;
      Array.from(scritti).sort((a, b) => b.length - a.length).forEach((v) => { dc = dc.replace(new RegExp('(socio\\s+)' + escRe(v) + '(?=$|[\\s,;+)])', 'gi'), '$1' + nome); });
      if (dc !== op.descCassa) { out.descCassa = dc; cambiata = true; }
    }
    if (Array.isArray(op.mesiForzati) && op.mesiForzati.some((f) => f && vecchi.has(chiaveSocio(f.socio)))) {
      const lista = [];
      op.mesiForzati.forEach((f) => {
        const n = f && vecchi.has(chiaveSocio(f.socio)) ? nome : f && f.socio;
        const y = lista.find((z) => chiaveSocio(z.socio) === chiaveSocio(n));
        if (y) y.mesi = Array.from(new Set(y.mesi.concat(f.mesi || []))).sort(); else lista.push({ ...f, socio: n, mesi: (f.mesi || []).slice() });
      });
      out.mesiForzati = lista; cambiata = true;
    }
    return cambiata ? out : null;
  }
  // impostazioni dell'esercizio con i nomi vecchi del socio scritti con il nome nuovo: abbinamenti del registro, mesi
  // da non incassare (dal registro e a mano), soci da escludere, corsi dei soci, copia del registro, cassa basket
  // dall'app. null se non cambia niente.
  function rinominaSocioImpostazioni(s, vecchi, nuovo) {
    const nome = clean(nuovo), kN = chiaveSocio(nome);
    const vec = (n) => !!n && vecchi.has(chiaveSocio(n)) && chiaveSocio(n) !== kN;
    const ns = JSON.parse(JSON.stringify(s || {}));
    let cambi = 0;
    const reg = ns.registro;
    // elenco di { n, … }: i nomi vecchi diventano il nuovo; se il nuovo c'era già, unisci(vecchia, già) li mette insieme
    const lista = (arr, unisci) => {
      if (!Array.isArray(arr) || !arr.some((y) => y && vec(y.n))) return arr;
      cambi++;
      const out = [];
      arr.forEach((y) => {
        if (!y || !vec(y.n)) { out.push(y); return; }
        const gia = out.find((z) => z && chiaveSocio(z.n) === kN) || arr.find((z) => z && z !== y && chiaveSocio(z.n) === kN && !vec(z.n));
        if (gia && unisci) { if (!out.includes(gia)) out.push(gia); unisci(y, gia); return; }
        if (gia) return; // vale quello già scritto con il nome nuovo
        out.push({ ...y, n: nome });
      });
      return out.filter((y, i) => out.indexOf(y) === i);
    };
    const uni = (a, b) => Array.from(new Set((a || []).concat(b || []))).sort();
    if (reg) {
      if (Array.isArray(reg.abbinamenti) && reg.abbinamenti.some((y) => y && vec(y.n))) { cambi++; reg.abbinamenti = reg.abbinamenti.map((y) => (y && vec(y.n) ? { ...y, n: nome } : y)); }
      if (reg.nonIncassare && Array.isArray(reg.nonIncassare.soci)) reg.nonIncassare.soci = lista(reg.nonIncassare.soci, null);
      if (Array.isArray(reg.nonIncassareManuale)) reg.nonIncassareManuale = lista(reg.nonIncassareManuale, (y, g) => { g.m = uni(g.m, y.m); });
      if (Array.isArray(reg.esclusi) && reg.esclusi.some((y) => y && vec(y.n))) { cambi++; reg.esclusi = reg.esclusi.map((y) => (y && vec(y.n) ? { ...y, n: nome } : y)); }
      if (reg.corsiSoci && Array.isArray(reg.corsiSoci.soci)) {
        reg.corsiSoci.soci = lista(reg.corsiSoci.soci, (y, g) => { g.c = uni(g.c, y.c); if (y.i || g.i) g.i = uni(g.i || g.c, y.i || y.c); });
        reg.corsiSoci.soci.sort((a, b) => String(a.n).localeCompare(String(b.n), 'it'));
      }
    }
    if (ns.registroCopia && ns.registroCopia.nomi) {
      Object.keys(ns.registroCopia.nomi).forEach((k) => { if (vec(ns.registroCopia.nomi[k])) { ns.registroCopia.nomi[k] = nome; cambi++; } });
    }
    if (ns.basketApp && ns.basketApp.ops) {
      Object.keys(ns.basketApp.ops).forEach((id) => {
        const o = ns.basketApp.ops[id];
        Object.keys(o).forEach((k) => {
          if (!vecchi.has(k) || k === kN) return;
          const y = o[k], g = o[kN];
          if (g) { g.mesi = r2(num(g.mesi) + num(y.mesi)); g.ac = r2(num(g.ac) + num(y.ac)); g.corsi = uni(g.corsi, y.corsi); g.mc = uni(g.mc, y.mc); } else o[kN] = y;
          delete o[k]; cambi++;
        });
      });
    }
    return cambi ? ns : null;
  }
  // quote di più nomi dello stesso socio lette insieme: gruppi = [[principale, altro, …]] (gli altri puntano al principale)
  function unisciQuote(soci, gruppi) {
    const fatti = new Set();
    const per = (a, b) => ((a.data || '') < (b.data || '') ? -1 : (a.data || '') > (b.data || '') ? 1 : num(a.op && a.op.ord) - num(b.op && b.op.ord));
    (gruppi || []).forEach((g) => {
      const nomi = [];
      (g || []).forEach((n) => { const c = clean(n || ''); if (c && !nomi.some((x) => chiaveSocio(x) === chiaveSocio(c))) nomi.push(c); });
      const ks = nomi.map(chiaveSocio).filter((k) => !fatti.has(k));
      if (ks.length < 2 || ks[0] !== chiaveSocio(nomi[0])) return;
      const esist = ks.map((k) => soci.get(k)).filter(Boolean);
      if (!esist.length) return;
      const base = { nome: nomi[0], key: ks[0], parsed: parseNome(nomi[0]), assoc: [], mesi: new Map(), voci: [], qm: null, tipo: null, nomi: nomi.filter((n) => ks.includes(chiaveSocio(n))) };
      esist.forEach((so) => {
        base.assoc.push(...so.assoc); base.voci.push(...so.voci);
        so.mesi.forEach((arr, ym) => base.mesi.set(ym, (base.mesi.get(ym) || []).concat(arr)));
        if (so.tipo && !base.tipo) base.tipo = so.tipo;
      });
      base.assoc.sort(per); base.voci.sort(per);
      base.mesi.forEach((arr) => arr.sort(per));
      const conQuota = base.voci.filter((v) => v.perMese);
      if (conQuota.length) base.qm = conQuota[conQuota.length - 1].perMese;
      ks.forEach((k) => { soci.set(k, base); fatti.add(k); });
    });
    return soci;
  }
  function situazioneLibro(libro, s, ctx) {
    const c = ctx || {};
    const oggi = c.oggi || oggiISO();
    const sociJ = c.soci ? Array.from(c.soci.values()) : [];
    const parsedJ = sociJ.map((x) => ({ x, p: parseNome(x.nome) }));
    const anag = c.anag || [];
    const lista = (libro || []).filter((e) => e && e.id);
    // soci segnati «da escludere» (in attesa della delibera): le quote non pagate non si segnalano
    const escl = new Set(esclusiEsercizio(s).map((y) => y.id).filter(Boolean));
    // nome nel Libro Giornale: quello scelto a mano, altrimenti l'unico che corrisponde (prima i soci attivi)
    const presi = new Map();
    // i nomi di chi è uscito prima di quest'anno non tolgono il nome a un socio di adesso (lo stesso «Rossi M.» può
    // essere oggi un'altra persona); altri nomi = con cui il socio compare nel Libro Giornale (scritti in un altro modo,
    // o del genitore che paga)
    const uscito = (e) => !!e.dataRecesso && !!s && !!s.inizio && e.dataRecesso < s.inizio;
    lista.forEach((e) => { if (e.contabilita && !uscito(e)) presi.set(chiaveSocio(e.contabilita), e.id); });
    lista.forEach((e) => { if (!uscito(e)) nomiContabiliLibro(e).forEach((n) => { if (!presi.has(chiaveSocio(n))) presi.set(chiaveSocio(n), e.id); }); });
    const auto = new Map(), autoPunti = new Map();
    // nuovo socio in attesa: se nel Libro Giornale il nome scritto non c'è, si cerca il suo pagamento per nome
    const daCercare = (e) => !e.contabilita || (e.inAttesa && c.soci && !c.soci.has(chiaveSocio(e.contabilita)));
    const ordine = lista.slice().sort((a, b) => (a.dataRecesso ? 1 : 0) - (b.dataRecesso ? 1 : 0) || (a.inAttesa ? 1 : 0) - (b.inAttesa ? 1 : 0) || num(b.n) - num(a.n));
    // un nome del Libro Giornale va in automatico a un socio solo se nessun altro socio (prima quelli senza recesso)
    // gli corrisponde altrettanto bene: con due «Rossi M.» possibili si sceglie a mano, una volta, in «Nomi da abbinare»
    const scelte = [];
    ordine.forEach((e) => {
      if (!daCercare(e)) return;
      const R = parseNome(e.nome + ' ' + e.cognome);
      let best = [], top = 0;
      parsedJ.forEach(({ x, p }) => { const sc = punteggioNome(R, p); if (sc > top) { top = sc; best = [x]; } else if (sc && sc === top) best.push(x); });
      if (best.length === 1 && top >= 60) scelte.push({ e, nome: best[0].nome, k: chiaveSocio(best[0].nome), top });
    });
    const perNomeJ = new Map();
    scelte.forEach((c) => { if (!perNomeJ.has(c.k)) perNomeJ.set(c.k, []); perNomeJ.get(c.k).push(c); });
    scelte.forEach((c) => {
      if (presi.has(c.k)) return;
      const rivali = perNomeJ.get(c.k);
      const attivi = rivali.filter((z) => !z.e.dataRecesso);
      const gara = attivi.length ? attivi : rivali;
      const max = Math.max(...gara.map((z) => z.top));
      const primi = gara.filter((z) => z.top === max);
      if (primi.length !== 1 || primi[0] !== c) return;
      presi.set(c.k, c.e.id); auto.set(c.e.id, c.nome); autoPunti.set(c.e.id, c.top);
    });
    const perCF = new Map();
    lista.forEach((e) => { if (e.cf) { if (!perCF.has(e.cf)) perCF.set(e.cf, []); perCF.get(e.cf).push(e.id); } });
    return lista.map((e) => {
      const nominativo = clean(e.cognome + ' ' + e.nome);
      const contabilita = (daCercare(e) && auto.get(e.id)) || e.contabilita || null;
      // tutti i nomi del socio nel Libro Giornale: le quote si leggono insieme
      const nomi = nomiContabiliLibro({ contabilita, altriNomi: [e.contabilita].concat(e.altriNomi || []) });
      const soN = c.soci ? nomi.map((n) => c.soci.get(chiaveSocio(n))).filter(Boolean) : [];
      // anagrafica delle ricevute
      let a = e.anagId ? anag.find((x) => x.id === e.anagId) : null;
      const kn = normNome(nominativo);
      if (!a) a = anag.find((x) => normNome(x.socio) === kn || normNome(x.minore) === kn) || null;
      if (!a && contabilita) a = anag.find((x) => x.contabilita && chiaveSocio(x.contabilita) === chiaveSocio(contabilita)) || null;
      if (!a && e.cf) a = anag.find((x) => x.cf && x.cf === e.cf && !x.minore) || null;
      // iscrizione dell'anno
      const assocTutte = soN.reduce((a, so) => a.concat(so.assoc), []).sort((a, b) => ((a.data || '') < (b.data || '') ? -1 : (a.data || '') > (b.data || '') ? 1 : 0));
      const assoc = assocTutte.length ? assocTutte[assocTutte.length - 1] : null;
      const ni = nomi.length ? (nomi.map((n) => nonIncassareSocio(s, n)).find((z) => z !== NI_VUOTO) || NI_VUOTO) : null;
      let iscr = 'da pagare', iscrData = null, iscrFonte = null;
      if (assoc) { iscr = 'pagata'; iscrData = assoc.data; iscrFonte = 'contabilità, op. n. ' + assoc.n; }
      else if (e.ultimoPagamento && e.ultimoPagamento >= s.inizio) { iscr = 'pagata'; iscrData = e.ultimoPagamento; iscrFonte = 'libro soci'; }
      else if (escl.has(e.id)) { iscr = 'da escludere'; iscrFonte = 'in attesa della delibera di esclusione'; }
      else if (ni && ni.assoc && e.ultimoPagamento && e.ultimoPagamento >= addMonths(s.inizio.slice(0, 7), -3) + '-01') { iscr = 'pagata'; iscrData = e.ultimoPagamento; iscrFonte = 'pagata prima dell’inizio dell’anno (grigia nel registro pagamenti)'; }
      else if (ni && ni.assoc) { iscr = 'non dovuta'; iscrFonte = 'grigia nel registro pagamenti'; }
      const ultimo = [e.ultimoPagamento, assoc ? assoc.data : null].filter(Boolean).sort().pop() || null;
      const attivo = !e.dataRecesso;
      const nascita = e.dataNascita || (datiDaCF(e.cf, oggi) || {}).data || null;
      const minoreOggi = nascita ? eta(nascita, oggi) < 18 : false;
      const minoreIscr = nascita ? eta(nascita, iscrData || oggi) < 18 : false;
      const genitore = e.genitore && e.genitore.cognome ? e.genitore : (a && a.minore && a.pagatore && normNome(a.pagatore) !== kn ? { nominativo: a.pagatore, cf: a.cf } : null);
      const st = (e.stagioni && e.stagioni[s.es]) || {};
      // corsi: dal registro pagamenti e, per il basket, dalla lettera del libro; da lì gli enti
      const corsi = corsiAutomatici(e, s, nomi);
      // corsi ed enti corretti a mano nella scheda per l'anno: valgono su quelli trovati
      const corsiAuto = corsi.slice();
      if (Array.isArray(st.corsi) && st.corsi.length) corsi.splice(0, corsi.length, ...st.corsi);
      const corsiManuali = Array.isArray(st.corsi) && st.corsi.length > 0;
      const entrambi = corsi.some(isBasket) && corsi.some((c) => !isBasket(c));
      let entiAuto = entiDaCorsi(corsi);
      if (!entiAuto.length) entiAuto = ['UISP'];
      const entiManuali = Array.isArray(st.enti) && ENTI.some((en) => st.enti.includes(en));
      const enti = entiManuali ? ENTI.filter((en) => st.enti.includes(en)) : entiAuto;
      const tess = {}, piatt = {};
      enti.forEach((en) => { tess[en] = !!st['tess_' + en]; piatt[en] = !!st['piatt_' + en]; });
      // segni messi prima della distinzione tra enti: valgono per l'ente del socio
      if (st.tesserato && !ENTI.some((en) => ('tess_' + en) in st)) enti.forEach((en) => { tess[en] = true; });
      if (st.piattaforma && !ENTI.some((en) => ('piatt_' + en) in st)) enti.forEach((en) => { piatt[en] = true; });
      return {
        e, id: e.id, nominativo, attivo, inAttesa: !!e.inAttesa, daEscludere: escl.has(e.id), contabilita, contabilitaAuto: !!contabilita && contabilita !== e.contabilita, anag: a,
        nomi, autoPunti: autoPunti.get(e.id) || null, appId: e.appId || null,
        iscr, iscrData, iscrFonte, ultimo, aggiornaData: !!(assoc && e.ultimoPagamento !== assoc.data), // la data giusta è quella del Libro Giornale
        nascita, eta: nascita ? eta(nascita, oggi) : null, minore: minoreOggi, minoreIscr, genitore,
        mancaGenitore: attivo && minoreIscr && !(genitore && (genitore.cf || '').length === 16),
        corsi, corsiAuto, corsiManuali, entrambi, enti, entiAuto, entiManuali, tess, piatt,
        tesserato: enti.every((en) => tess[en]), piattaforma: enti.every((en) => piatt[en]),
        storia: e.cf && perCF.get(e.cf) && perCF.get(e.cf).length > 1 ? perCF.get(e.cf).filter((id) => id !== e.id) : []
      };
    });
  }
  // nome nel Libro Giornale proposto per un nuovo socio: «Cognome N.»
  function nomeContabile(cognome, nome) {
    const ini = clean(nome || '').split(' ').filter(Boolean).map((w) => normNome(w).charAt(0).toUpperCase() + '.').join('');
    return clean(maiuscola(clean(cognome || '')) + (ini ? ' ' + ini : ''));
  }
  // valori di una riga del libro soci, nell'ordine delle colonne dell'Excel (A–K come nel LIBRO_SOCI.xlsx originale,
  // poi quelle del programma); le date sono oggetti Date (UTC). Li usano l'Excel e il PDF del libro soci (colonne A–J).
  function libroValori(x) {
    const e = x.e;
    const d = (iso) => (iso ? toDate(iso) : null);
    const lettera = {};
    Object.keys(BASKET_LETTERE).forEach((k) => { lettera[BASKET_LETTERE[k]] = k; });
    const bk = x.corsi.find((c) => lettera[c]);
    return [bisLibroDi(e) ? testoNumeroLibro(e) : e.n, e.cognome, e.nome, [e.luogoNascita, e.dataNascita ? fmtData(e.dataNascita) : ''].filter(Boolean).join(' - '), e.residenza, e.cf,
      d(e.dataScheda), d(e.dataAmmissione), d(x.ultimo), e.dataRecesso ? d(e.dataRecesso) : x.attivo ? (bk ? lettera[bk] : e.basketCodice || null) : null,
      x.attivo ? (x.iscr === 'pagata' ? fmtData(x.iscrData) : x.iscr) : '',
      x.corsi.length ? x.corsi.join(', ') : (e.basket || ''), x.attivo ? x.enti.join(' + ') : '',
      ...['UISP', 'FIP'].flatMap((en) => [x.attivo && x.enti.includes(en) ? (x.tess[en] ? 'sì' : 'no') : '', x.attivo && x.enti.includes(en) ? (x.piatt[en] ? 'sì' : 'no') : '']),
      x.minore ? 'sì' : '', x.genitore ? (x.genitore.nominativo || clean(x.genitore.cognome + ' ' + x.genitore.nome)) : '', x.genitore ? x.genitore.cf || '' : '', x.contabilita || ''];
  }
  // il libro soci in Excel: colonne A–K come nel LIBRO_SOCI.xlsx originale (stesse larghezze), a destra quelle del programma
  function libroWorkbook(ExcelJS, righe, s, titolo) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    const ws = wb.addWorksheet('Libro soci', {
      views: [{ state: 'frozen', xSplit: 4, ySplit: 3, zoomScale: 110 }],
      pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, printTitlesRow: '1:3', margins: { left: 0.118, right: 0.118, top: 0.157, bottom: 0.157, header: 0.2, footer: 0.2 } }
    });
    larghezze(ws, 'LIBRO SOCI');
    const extra = [['CORSI', 24], ['ENTI', 10], ['TESSERATO UISP', 11], ['PIATTAFORMA UISP', 11], ['TESSERATO FIP', 11], ['PIATTAFORMA FIP', 11], ['MINORE', 8], ['GENITORE', 28], ['CODICE FISCALE GENITORE', 21.88671875], ['NOME IN CONTABILITÀ', 24.33203125]];
    const nCol = 11 + extra.length;
    extra.forEach(([, w], i) => { ws.getColumn(12 + i).width = w; });
    const cal = (o) => ({ name: 'Calibri', size: 11, ...(o || {}) });
    const tutto = { left: { style: 'thin' }, right: { style: 'thin' }, top: { style: 'thin' }, bottom: { style: 'thin' } };
    ws.mergeCells(1, 1, 1, 10);
    const t1 = ws.getCell(1, 1);
    t1.value = titolo || 'LIBRO SOCI'; t1.font = cal({ bold: true }); t1.alignment = { horizontal: 'center' };
    const testa = (r, c, v) => { const x = ws.getCell(r, c); x.value = v; x.font = cal(); x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; x.border = tutto; };
    ['N. PROGRESSIVO', 'COGNOME', 'NOME', 'LUOGO E DATA NASCITA', 'RESIDENZA', 'CODICE FISCALE'].forEach((v, i) => { testa(2, i + 1, v); testa(3, i + 1, null); });
    testa(2, 7, 'AMMISSIONE'); testa(2, 8, null); testa(2, 9, null);
    testa(3, 7, 'DATA SCHEDA           ISCRIZIONE'); testa(3, 8, 'DATA DELIBERA                AMMISSIONE'); testa(3, 9, 'DATA ULTIMO           PAGAMENTO  ISCRIZIONE');
    testa(2, 10, 'RECESSO/ESCLUSIONE'); testa(3, 10, 'DATA DELIBERA                 RECESSO/ESCLUSIONE');
    testa(2, 11, 'ISCRIZIONE ' + esBreve(s)); testa(3, 11, null);
    extra.forEach(([v], i) => { testa(2, 12 + i, v); testa(3, 12 + i, null); });
    [1, 2, 3, 4, 5, 6, 11].concat(extra.map((x, i) => 12 + i)).forEach((c) => ws.mergeCellsWithoutStyle(2, c, 3, c));
    ws.mergeCellsWithoutStyle(2, 7, 2, 9);
    ws.getRow(3).height = 50.25;
    righe.forEach((x, k) => {
      const row = ws.getRow(k + 4);
      const v = libroValori(x);
      for (let i = 0; i < nCol; i++) {
        const c = row.getCell(i + 1);
        const val = v[i];
        c.value = val === undefined || val === '' ? null : val;
        c.font = cal();
        c.border = tutto;
        if (val instanceof Date) c.numFmt = DATEF;
        if (i === 9 || i >= 10) c.alignment = { horizontal: 'center' };
      }
      if (x.attivo && x.iscr === 'da pagare') row.getCell(11).font = cal({ bold: true, color: { argb: 'FFA2372C' } });
    });
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: nCol } };
    return wb;
  }

  // ---------------------------------------------------------------- Excel: costanti di stile
  const ACC = '_-* #,##0.00_-;\\-* #,##0.00_-;_-* "-"??_-;_-@_-';
  const DATEF = 'mm-dd-yy'; // formato data predefinito di Excel (n. 14): si adatta alla lingua
  const SERIF = 'Book Antiqua';
  const LG = "'Libro Giornale'";
  const RANGE = 20000;
  const q = (s) => '"' + String(s).replace(/"/g, '""').replace(/([*?~])/g, '~$1') + '"';
  const sumifD = (acc) => 'SUMIF(' + LG + '!$F$1:$F$' + RANGE + ',' + q(acc) + ',' + LG + '!$D$1:$D$' + RANGE + ')';
  const sumifA = (acc) => 'SUMIF(' + LG + '!$F$1:$F$' + RANGE + ',' + q(acc) + ',' + LG + '!$E$1:$E$' + RANGE + ')';
  const fNetto = (c) => ((c.t === 'C' || c.t === 'A') ? sumifD(c.n) + '-' + sumifA(c.n) : sumifA(c.n) + '-' + sumifD(c.n));
  function toDate(iso) {
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  // ---------------------------------------------------------------- Excel: larghezze delle colonne
  // misure lette dai fogli dei file originali (Bilancio 2026-2027.xlsx, REGISTRO_PAGAMENTI_26-27.xlsx,
  // LIBRO_SOCI.xlsx, MASCHERA_RICEVUTA.xlsm): ogni file esportato usa quelle del foglio da cui nasce.
  // [colonne, larghezza predefinita del foglio]
  const REG_STD = 'A:3.109375 B:35.33203125 C:4.88671875 D:15.109375 E-P:7.33203125';
  const REG_F7 = (b, fino) => 'A:3.109375 B:' + b + ' C:4.88671875 D:15.109375 E:7.33203125 F:7 G-' + (fino || 'O') + ':7.33203125';
  const LARGHEZZE = {
    'Libro Giornale': ['A:12.109375 B:12.33203125 C:47.5546875 D-E:12.33203125 F:36.44140625 G:9.109375 H:9.44140625', 9.109375],
    'Rendiconto Economico': ['A:34.88671875 B:10.88671875 D:34.88671875 E:10.88671875 H:9.44140625'],
    'Stato Patrimoniale': ['A:34.88671875 B:10.88671875 D:34.88671875 E:10.88671875 F:11 G:9.88671875'],
    'Bilancio Banche': ['A:24.77734375 B:14.5546875 D-E:9.44140625 F:8.88671875 G:11 H:4 I:11'],
    'Cassa': ['A:10.88671875 B:12.33203125 C:59.33203125 D-E:8.88671875 F:9.5546875 G-H:8.88671875 I:9.5546875 J:12', 9.109375],
    'Cassa basket': ['A:13.6640625 B:12.21875 C:56.5546875 D-I:12.21875 J:11.5546875 K-L:16.6640625', 9.33203125],
    'Rendiconto per Cassa': ['A:5.88671875 B:46.21875 C-D:11.109375 E:3.77734375 F:5.88671875 G:46.21875 H-I:11.109375 J:8.88671875 K:11', 8.88671875],
    'UTILIZZO CONTRIBUTI': ['A:30.88671875 B:10.33203125 C:26.109375 D:9.109375 F:9.109375'],
    'LIBRO SOCI': ['A:16 B:24.33203125 C:22 D:40 E:48 F:21.88671875 G:13.44140625 H:14.6640625 I:23.6640625 J:20.5546875 K:11.5546875', 9.109375],
    'DATI': ['A-B:28.88671875 C:20.109375 D:17.21875 E:28.5546875 F:22.44140625 G:10.109375 H:46.44140625 I-K:17'],
    'reg:cuccioli': ['A:3.109375 B:41.77734375 C:4.88671875 D:15.109375 E-P:7.33203125', 8.88671875],
    'reg:J+T': [REG_STD, 8.88671875],
    'reg:cast asilo': [REG_F7('35.33203125')],
    'reg:cast el': [REG_F7('35.33203125')],
    'reg:spinetta el': [REG_F7('43.77734375')],
    'reg:spinetta medie': [REG_F7('43.77734375', 'N')],
    'reg:sgv': [REG_F7('43.77734375')],
    'reg:kung fu': ['A:3.109375 B:35.33203125 C:4.88671875 D:15.109375 E:7 F-P:7.33203125'],
    'reg:tai chi al': [REG_STD],
    'reg:tai chi spin': [REG_F7('43.77734375')],
    'reg:BASKET C': [REG_F7('35.33203125')],
    'reg:BASKET M': [REG_F7('35.33203125')],
    'reg:BASKET SM el': [REG_F7('37')],
    'reg:BASKET SM medie': [REG_F7('37')],
    'reg:': [REG_STD]
  };
  const colN = (l) => l.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  // larghezze delle colonne di un foglio originale, da A a fino (per il PDF del libro soci)
  function larghezzeColonne(chiave, fino) {
    const L = LARGHEZZE[chiave] || ['', 9.109375];
    const out = Array.from({ length: colN(fino) }, () => L[1] || 9.109375);
    L[0].split(' ').filter(Boolean).forEach((p) => {
      const [r, w] = p.split(':');
      const [a, b] = r.split('-');
      for (let c = colN(a); c <= colN(b || a); c++) if (c <= out.length) out[c - 1] = Number(w);
    });
    return out;
  }
  function larghezze(ws, chiave) {
    const L = LARGHEZZE[chiave];
    if (!L) return;
    if (L[1]) ws.properties.defaultColWidth = L[1];
    L[0].split(' ').forEach((p) => {
      const [r, w] = p.split(':');
      const [a, b] = r.split('-');
      for (let c = colN(a); c <= colN(b || a); c++) ws.getColumn(c).width = Number(w);
    });
  }

  // ---------------------------------------------------------------- Excel: esportazione
  // opz.fogli: solo alcuni fogli (le formule che rimandano a fogli non inclusi diventano valori);
  // opz.soloOps: Set di id delle operazioni del Libro Giornale; opz.mese: mese del Registro Cassa; opz.nota: aggiunta al titolo
  const FOGLI_BILANCIO = ['Libro Giornale', 'Rendiconto Economico', 'Stato Patrimoniale', 'Bilancio Banche', 'Cassa', 'Rendiconto per Cassa', 'UTILIZZO CONTRIBUTI'];
  function esportaWorkbook(ExcelJS, s, ops, opz) {
    const o = opz || {};
    const inc = new Set(o.fogli || FOGLI_BILANCIO);
    const K = calcola(s, ops);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    wb.created = new Date();
    wb.calcProperties = { fullCalcOnLoad: true };
    const titoloEs = 'ESERCIZIO SOCIALE ' + s.es;
    const thin = { style: 'thin' }, med = { style: 'medium' };
    const font = (o) => ({ name: SERIF, size: 10, ...(o || {}) });
    const arial = (o) => ({ name: 'Arial', size: 10, ...(o || {}) });
    // una formula che rimanda a un foglio non incluso nel file diventa il suo valore
    const fuori = (formula) => { const rx = /'([^']+)'!/g; let m; while ((m = rx.exec(formula))) if (!inc.has(m[1])) return true; return false; };
    const F = (formula, result) => (fuori(formula) ? (result === undefined ? null : r2(result)) : { formula, result: result === undefined ? undefined : r2(result) });
    const titoloNota = titoloEs + (o.nota ? ' – ' + o.nota : '');
    const fineDate = toDate(s.fine);
    const finePrec = toDate((Number(s.fine.slice(0, 4)) - 1) + s.fine.slice(4));

    function titoli(ws, a, b, t1, t2, opt) {
      const o = opt || {};
      ws.mergeCells(a + '1:' + b + '1');
      ws.mergeCells(a + '2:' + b + '2');
      ws.getCell(a + '1').value = t1;
      ws.getCell(a + '1').font = font({ size: o.size1 || 24, bold: !!o.bold });
      ws.getCell(a + '1').alignment = { horizontal: 'center' };
      ws.getCell(a + '2').value = t2;
      ws.getCell(a + '2').font = font({ size: 20, bold: !!o.bold });
      ws.getCell(a + '2').alignment = { horizontal: 'center' };
      ws.getRow(1).height = o.h1 || 31.2;
      ws.getRow(2).height = o.h2 || 25.8;
    }

    const rigaLG = new Map(); // operazione → prima riga nel foglio Libro Giornale
    // ---------- Libro Giornale
    if (inc.has('Libro Giornale')) {
    const lg = wb.addWorksheet('Libro Giornale', { views: [{ zoomScale: 130 }] });
    larghezze(lg, 'Libro Giornale');
    titoli(lg, 'A', 'F', 'LIBRO GIORNALE', titoloNota);
    lg.getRow(3).height = 5.25;
    lg.getRow(4).height = 24;
    ['N. Operazione', 'Data', 'Operazione', 'Dare', 'Avere', 'Conto'].forEach((h, i) => {
      const c = lg.getRow(4).getCell(i + 1);
      c.value = h;
      c.font = arial({ bold: true });
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: i === 0 };
      c.border = { left: i === 0 ? med : thin, right: i === 5 ? med : thin, top: med, bottom: med };
    });
    let row = 5;
    (o.soloOps ? K.sorted.filter((op) => o.soloOps.has(op.id)) : K.sorted).forEach((op) => {
      const r0 = row, n = op.righe.length || 1;
      rigaLG.set(op.id, r0);
      const r1 = r0 + n - 1;
      const cA = lg.getCell(r0, 1), cB = lg.getCell(r0, 2);
      cA.value = op._n;
      cB.value = toDate(op.data);
      cB.numFmt = DATEF;
      op.righe.forEach((rg, i) => {
        const r = r0 + i;
        const x = lg.getRow(r);
        x.height = 15;
        x.getCell(3).value = rg.desc || null;
        x.getCell(4).value = isNum(rg.dare) && num(rg.dare) !== 0 ? r2(rg.dare) : null;
        x.getCell(5).value = isNum(rg.avere) && num(rg.avere) !== 0 ? r2(rg.avere) : null;
        x.getCell(6).value = rg.conto || null;
        if (isNum(rg.ric)) { x.getCell(7).value = rg.ricBis ? testoRic(rg.ric, rg.ricBis) : Number(rg.ric); x.getCell(7).font = font(); x.getCell(7).alignment = { horizontal: 'left' }; }
      });
      // bordi come nel file originale: N. e Data uniti senza righe interne, cornice media attorno all'operazione
      for (let r = r0; r <= r1; r++) {
        const top = r === r0 ? med : thin, bottom = r === r1 ? med : thin;
        for (let c = 1; c <= 6; c++) {
          const cell = lg.getCell(r, c);
          cell.font = op.daConsegnare ? font({ color: { argb: 'FFC00000' } }) : font();
          if (c <= 2) {
            const b = { left: c === 1 ? med : thin, right: thin };
            if (r === r0) b.top = med;
            if (r === r1) b.bottom = med;
            cell.border = b;
          } else cell.border = { left: thin, right: c === 6 ? med : thin, top, bottom };
          if (c === 1) cell.alignment = { horizontal: 'right', vertical: 'middle' };
          else if (c === 2) { cell.alignment = { horizontal: 'center', vertical: 'middle' }; cell.numFmt = DATEF; }
          else if (c === 4 || c === 5) { cell.numFmt = ACC; cell.alignment = { horizontal: 'right' }; }
          else cell.alignment = { horizontal: 'left', shrinkToFit: c === 3 };
        }
      }
      // unione dopo aver applicato gli stili, così ogni cella conserva i suoi bordi
      if (n > 1) { lg.mergeCellsWithoutStyle(r0, 1, r1, 1); lg.mergeCellsWithoutStyle(r0, 2, r1, 2); }
      row = r1 + 1;
    });
    const lgLast = row - 1;
    // elenco conti a lato (come nell'originale)
    const lista = (col, titolo, tipo, startRow) => {
      const h = lg.getCell(startRow, col);
      h.value = titolo; h.font = arial({ size: 16, bold: true }); h.alignment = { horizontal: 'left' };
      let r = startRow + 1;
      s.conti.filter((c) => c.t === tipo).forEach((c) => {
        const cell = lg.getCell(r, col); cell.value = c.n; cell.font = font(); cell.alignment = { horizontal: 'left' }; r++;
      });
      return r;
    };
    let rr = lista(8, 'ricavi', 'R', 4);
    lista(8, 'costi', 'C', rr + 2);
    rr = lista(15, 'crediti', 'A', 4);
    lista(15, 'debiti', 'P', rr + 3);
    lg.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printArea: 'A$1:F$' + Math.max(lgLast, 5), printTitlesRow: '1:4', margins: { left: 0.197, right: 0.197, top: 0.197, bottom: 0.197, header: 0.512, footer: 0.512 }, horizontalCentered: true };
    }

    // ---------- Rendiconto Economico
    let REF = { avanzo: "'Rendiconto Economico'!B1", disavanzo: "'Rendiconto Economico'!E1" };
    if (inc.has('Rendiconto Economico')) {
    const re = wb.addWorksheet('Rendiconto Economico', { views: [{ showGridLines: false }] });
    larghezze(re, 'Rendiconto Economico');
    titoli(re, 'A', 'E', 'RENDICONTO ECONOMICO', titoloEs);
    re.getRow(6).height = 18;
    re.getCell('A6').value = 'COSTI'; re.getCell('A6').font = font({ size: 14, bold: true });
    re.getCell('D6').value = 'RICAVI'; re.getCell('D6').font = font({ size: 14, bold: true });
    const layRE = (sezioni, colL, colV) => {
      let r = 8;
      const sezRows = [];
      sezioni.forEach((sez) => {
        const rs = r++;
        const gRows = [];
        sez.gruppi.forEach((g) => {
          const rg = r++;
          gRows.push(rg);
          const lc = re.getCell(colL + rg), vc = re.getCell(colV + rg);
          lc.value = g.label; lc.font = font({ bold: true });
          vc.numFmt = ACC; vc.font = font({ bold: true });
          if (g.single) {
            const c = g.voci[0];
            vc.value = c ? F(fNetto(c.conto), c.v) : 0;
            if (c && c.label !== g.label) lc.value = c.label;
          } else {
            const first = r;
            g.voci.forEach((vo) => {
              const a = re.getCell(colL + r), b = re.getCell(colV + r);
              a.value = vo.label; a.font = font();
              b.value = F(fNetto(vo.conto), vo.v); b.numFmt = ACC; b.font = font();
              r++;
            });
            vc.value = g.voci.length ? F('SUM(' + colV + first + ':' + colV + (r - 1) + ')', g.v) : 0;
          }
          r++; // riga vuota
        });
        const lc = re.getCell(colL + rs), vc = re.getCell(colV + rs);
        lc.value = sez.label; lc.font = font({ bold: true });
        vc.value = F(gRows.map((x) => colV + x).join('+'), sez.v); vc.numFmt = ACC; vc.font = font({ bold: true });
        sezRows.push(rs);
      });
      return { end: r, sezRows };
    };
    const lc = layRE(K.re.costi, 'A', 'B');
    const lr = layRE(K.re.ricavi, 'D', 'E');
    const T = Math.max(lc.end, lr.end);
    const setRE = (addr, v, opts) => { const c = re.getCell(addr); c.value = v; c.font = font({ bold: true }); if (opts && opts.num) c.numFmt = ACC; if (opts && opts.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } }; };
    setRE('A' + T, 'Totale costi'); setRE('B' + T, F(lc.sezRows.map((x) => 'B' + x).join('+'), K.re.totC), { num: 1 });
    setRE('D' + T, 'Totale ricavi'); setRE('E' + T, F(lr.sezRows.map((x) => 'E' + x).join('+'), K.re.totR), { num: 1 });
    const RS = T + 11;
    setRE('A' + (T + 1), "Avanzo d'esercizio"); setRE('B' + (T + 1), F('IF(B' + RS + '>0,B' + RS + ',0)', K.re.avanzo), { num: 1 });
    setRE('D' + (T + 1), "(Disavanzo d'esercizio)"); setRE('E' + (T + 1), F('IF(B' + RS + '<0,-B' + RS + ',0)', K.re.disavanzo), { num: 1 });
    setRE('A' + (T + 2), 'Totale a pareggio'); setRE('B' + (T + 2), F('SUM(B' + T + ':B' + (T + 1) + ')', K.re.totC + K.re.avanzo), { num: 1 });
    setRE('D' + (T + 2), 'Totale a pareggio'); setRE('E' + (T + 2), F('SUM(E' + T + ':E' + (T + 1) + ')', K.re.totR + K.re.disavanzo), { num: 1 });
    setRE('A' + (T + 5), 'RIEPILOGO');
    setRE('A' + (T + 7), 'TOTALE RICAVI'); setRE('B' + (T + 7), F('E' + T, K.re.totR), { num: 1, fill: 1 });
    setRE('A' + (T + 9), 'TOTALE COSTI'); setRE('B' + (T + 9), F('B' + T, K.re.totC), { num: 1, fill: 1 });
    setRE('A' + RS, 'SALDO FINALE'); setRE('B' + RS, F('B' + (T + 7) + '-B' + (T + 9), K.re.saldo), { num: 1, fill: 1 });
    for (let r = 7; r <= RS; r++) re.getRow(r).height = 13.8;
    re.pageSetup = { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, margins: { left: 0.394, right: 0.394, top: 0.394, bottom: 0.394, header: 0.512, footer: 0.512 }, printArea: 'A$1:E$' + (RS + 3) };
    REF = { avanzo: "'Rendiconto Economico'!B" + (T + 1), disavanzo: "'Rendiconto Economico'!E" + (T + 1) };
    }

    // ---------- Stato Patrimoniale
    if (inc.has('Stato Patrimoniale')) {
    const sp = wb.addWorksheet('Stato Patrimoniale', { views: [{ showGridLines: false, zoomScale: 115 }] });
    larghezze(sp, 'Stato Patrimoniale');
    titoli(sp, 'A', 'E', 'STATO PATRIMONIALE', titoloEs);
    sp.getRow(5).height = 18;
    sp.getCell('A5').value = 'ATTIVITÀ'; sp.getCell('A5').font = font({ size: 14, bold: true });
    sp.getCell('D5').value = ' PASSIVITÀ'; sp.getCell('D5').font = font({ size: 14, bold: true });
    const laySP = (gruppi, colL, colV) => {
      let r = 7;
      const gRows = [];
      gruppi.forEach((g) => {
        const rg = r++;
        gRows.push(rg);
        const a = sp.getCell(colL + rg), b = sp.getCell(colV + rg);
        a.value = g.label; a.font = font({ bold: true });
        b.numFmt = ACC; b.font = font({ bold: true });
        if (g.evid) b.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
        const first = r;
        g.voci.forEach((vo) => {
          const x = sp.getCell(colL + r), y = sp.getCell(colV + r);
          x.value = vo.label; x.font = font();
          let f = fNetto(vo.conto);
          if (vo.conto.fin === 'cassa') f += "+'Bilancio Banche'!B6";
          if (vo.conto.fin === 'banca') f += "+'Bilancio Banche'!B7";
          y.value = F(f, vo.v); y.numFmt = ACC; y.font = font();
          r++;
        });
        b.value = g.voci.length ? F('SUM(' + colV + first + ':' + colV + (r - 1) + ')', g.v) : 0;
        r++;
      });
      return { end: r, gRows };
    };
    const la = laySP(K.sp.attivo, 'A', 'B');
    const lp = laySP(K.sp.passivo, 'D', 'E');
    const TS = Math.max(la.end, lp.end);
    const setSP = (addr, v, bold, isNumber) => { const c = sp.getCell(addr); c.value = v; c.font = font({ bold: !!bold }); if (isNumber) c.numFmt = ACC; };
    setSP('A' + TS, 'TOTALE ATTIVITÀ', 1); setSP('B' + TS, F(la.gRows.map((x) => 'B' + x).join('+'), K.sp.totA), 1, 1);
    setSP('D' + TS, 'TOTALE PASSIVITÀ', 1); setSP('E' + TS, F(lp.gRows.map((x) => 'E' + x).join('+'), K.sp.totP), 1, 1);
    setSP('A' + (TS + 1), 'Disavanzo dell’esercizio'); setSP('B' + (TS + 1), F(REF.disavanzo, K.sp.disavanzo), 0, 1);
    setSP('D' + (TS + 1), 'Avanzo dell’esercizio'); setSP('E' + (TS + 1), F(REF.avanzo, K.sp.avanzo), 0, 1);
    setSP('D' + (TS + 2), 'Fondo comune'); setSP('E' + (TS + 2), r2(s.fondo), 0, 1);
    setSP('A' + (TS + 4), 'A PAREGGIO', 1); setSP('B' + (TS + 4), F('B' + TS + '+B' + (TS + 1), K.sp.parA), 1, 1);
    setSP('D' + (TS + 4), 'A PAREGGIO', 1); setSP('E' + (TS + 4), F('E' + TS + '+E' + (TS + 1) + '+E' + (TS + 2), K.sp.parP), 1, 1);
    for (let r = 7; r <= TS + 4; r++) sp.getRow(r).height = 13.8;
    sp.pageSetup = { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: 0.394, right: 0.394, top: 0.394, bottom: 0.394, header: 0.512, footer: 0.512 }, printArea: 'A$1:E$' + (TS + 4) };
    }

    // ---------- Bilancio Banche
    const cassaN = contoFin(s, 'cassa').n, bancaN = contoFin(s, 'banca').n;
    if (inc.has('Bilancio Banche')) {
    const bb = wb.addWorksheet('Bilancio Banche', { views: [{ showGridLines: false, zoomScale: 175 }] });
    larghezze(bb, 'Bilancio Banche');
    titoli(bb, 'A', 'G', "SALDO DISPONIBILITA' FINANZIARIE", titoloEs, { size1: 22, h1: 28.8 });
    const bbSet = (addr, v, bold, isNumber) => { const c = bb.getCell(addr); c.value = v; c.font = arial({ bold: !!bold }); if (isNumber) c.numFmt = ACC; };
    bbSet('A5', 'SALDI INIZIALI (AL ' + fmtData(s.inizio) + ')');
    bbSet('A6', cassaN.toUpperCase()); bbSet('B6', r2(s.saldi.cassa), 0, 1);
    bbSet('A7', 'BANCA'); bbSet('B7', r2(s.saldi.banca), 0, 1);
    bbSet('A8', 'TOTALE', 1); bbSet('B8', F('SUM(B6:B7)', num(s.saldi.cassa) + num(s.saldi.banca)), 1, 1);
    bbSet('A11', 'SALDI FINALI (AL ' + fmtData(s.fine) + ')');
    bbSet('A12', cassaN.toUpperCase()); bbSet('B12', F(sumifD(cassaN) + '-' + sumifA(cassaN) + '+B6', K.cassa.finale.cassa), 0, 1);
    bbSet('A13', 'BANCA, PAYPAL E SUMUP'); bbSet('B13', F(sumifD(bancaN) + '-' + sumifA(bancaN) + '+B7', K.cassa.finale.banca), 0, 1);
    bbSet('A14', 'TOTALE', 1); bbSet('B14', F('SUM(B12:B13)', K.cassa.finale.cassa + K.cassa.finale.banca), 1, 1);
    bb.pageSetup = { orientation: 'portrait', paperSize: 9, horizontalCentered: true, margins: { left: 0.787, right: 0.787, top: 0.984, bottom: 0.984, header: 0.512, footer: 0.512 }, printArea: 'A$1:G$16' };
    }

    // ---------- Cassa
    if (inc.has('Cassa')) {
    const cs = wb.addWorksheet('Cassa', { views: [{ showGridLines: false, zoomScale: 130 }] });
    larghezze(cs, 'Cassa');
    titoli(cs, 'A', 'I', 'REGISTRO CASSA', titoloNota);
    const hdr = (addr, v, wrap) => { const c = cs.getCell(addr); c.value = v; c.font = arial({ bold: true }); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: !!wrap }; };
    hdr('A5', 'N.    operazione', 1); hdr('B5', 'Data'); hdr('C5', 'Operazione');
    hdr('D5', etichetta(contoFin(s, 'cassa')), 1); hdr('G5', etichetta(contoFin(s, 'banca')), 1);
    hdr('D6', 'Entrate', 1); hdr('E6', 'Uscite', 1); hdr('F6', 'Saldo', 1); hdr('G6', 'Entrate', 1); hdr('H6', 'Uscite', 1); hdr('I6', 'Saldo', 1);
    // bordi dell'intestazione come nel foglio originale
    const HB = {
      5: ['-/t/m/m', 't/t/m/m', 't/m/m/m', 'm/m/m/m', '-/-/m/m', '-/m/m/m', 'm/m/m/m', '-/-/m/m', '-/m/m/m'],
      6: ['-/t/-/m', 't/t/-/m', 't/m/-/m', 'm/t/m/-', 't/t/m/-', 't/m/m/-', 'm/t/m/-', 't/t/m/-', 't/m/m/-']
    };
    const bd = (code) => { const k = ['left', 'right', 'top', 'bottom']; const o = {}; code.split('/').forEach((x, i) => { if (x === 'm') o[k[i]] = med; else if (x === 't') o[k[i]] = thin; }); return o; };
    for (let r = 5; r <= 6; r++) {
      cs.getRow(r).height = 13.8;
      for (let c = 1; c <= 9; c++) cs.getCell(r, c).border = bd(HB[r][c - 1]);
    }
    ['A5:A6', 'B5:B6', 'C5:C6', 'D5:F5', 'G5:I5'].forEach((m) => cs.mergeCellsWithoutStyle(m));
    const csRow = (r, vals, fC, fB) => {
      const x = cs.getRow(r);
      x.height = 15;
      for (let c = 1; c <= 9; c++) {
        const cell = x.getCell(c);
        cell.font = font();
        cell.border = { left: (c === 1 || c === 4) ? med : thin, right: (c === 6 || c === 9) ? med : (c === 3 ? undefined : thin), top: thin, bottom: thin };
        if (c === 1) cell.alignment = { horizontal: 'right', vertical: 'middle' };
        if (c === 2) { cell.alignment = { horizontal: 'center' }; cell.numFmt = DATEF; }
        if (c === 3) cell.alignment = { horizontal: 'left', shrinkToFit: true };
        if (c >= 4) { cell.numFmt = ACC; cell.alignment = { horizontal: 'right' }; }
      }
      vals.forEach((v, i) => { if (v !== undefined && v !== null && v !== 0) x.getCell(i + 1).value = v; });
      x.getCell(6).value = fC; x.getCell(9).value = fB;
    };
    // con un mese scelto: si parte dal saldo alla fine del mese precedente
    const csRighe = o.mese ? K.cassa.rows.filter((x) => (x.data || '').slice(0, 7) === o.mese) : K.cassa.rows;
    if (o.mese) {
      const prima = K.cassa.rows.filter((x) => (x.data || '').slice(0, 7) < o.mese).pop();
      csRow(7, [null, null, 'SALDO AL ' + fmtData(fineMese(addMonths(o.mese, -1)))], r2(prima ? prima.sc : s.saldi.cassa), r2(prima ? prima.sb : s.saldi.banca));
    } else csRow(7, [null, null, 'SALDO INIZIALE'], F("'Bilancio Banche'!B6", s.saldi.cassa), F("'Bilancio Banche'!B7", s.saldi.banca));
    for (let c = 1; c <= 9; c++) { const cell = cs.getRow(7).getCell(c); cell.border = { ...cell.border, top: med }; }
    let cr = 8;
    csRighe.forEach((x) => {
      csRow(cr, [x.n, toDate(x.data), x.desc, x.ce, x.cu, undefined, x.be, x.bu], F('F' + (cr - 1) + '+D' + cr + '-E' + cr, x.sc), F('I' + (cr - 1) + '+G' + cr + '-H' + cr, x.sb));
      if (x.op && x.op.daConsegnare) for (let c = 1; c <= 9; c++) cs.getCell(cr, c).font = font({ color: { argb: 'FFC00000' } });
      cr++;
    });
    cs.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printArea: 'A$1:I$' + Math.max(cr - 1, 7), printTitlesRow: '1:6', horizontalCentered: true, margins: { left: 0.787, right: 0.787, top: 0.394, bottom: 0.394, header: 0.512, footer: 0.512 } };
    }

    // ---------- Rendiconto per Cassa
    if (inc.has('Rendiconto per Cassa')) {
    const rc = wb.addWorksheet('Rendiconto per Cassa', { views: [{ zoomScale: 115 }] });
    larghezze(rc, 'Rendiconto per Cassa');
    titoli(rc, 'B', 'H', 'RENDICONTO PER CASSA', titoloEs, { bold: true, h1: 30.6, h2: 25.2 });
    const RV = K.rpc;
    // formula di una voce: SUMIF per i conti che vanno interi nella voce, riferimenti alle singole righe del Libro
    // Giornale per i conti divisi per descrizione (calcolati a ogni esportazione: puntano sempre alle righe giuste)
    const contiRiga = new Set(RV.imp.filter((x) => x.riga).map((x) => x.conto));
    const codeFormula = (code) => {
      const E = rpcSide(code) === 'E';
      const imp = RV.imp.filter((x) => x.code === code);
      const interi = Array.from(new Set(imp.filter((x) => !contiRiga.has(x.conto)).map((x) => x.conto)));
      const parts = interi.map((n) => (E ? sumifA(n) + '-' + sumifD(n) : sumifD(n) + '-' + sumifA(n)));
      for (const x of imp.filter((y) => contiRiga.has(y.conto))) {
        const r0 = rigaLG.get(x.op.id);
        if (!r0) return null; // riga non nel file: si scrive il valore
        const rr = r0 + x.i;
        parts.push(E ? LG + '!E' + rr + '-' + LG + '!D' + rr : LG + '!D' + rr + '-' + LG + '!E' + rr);
      }
      return parts.length ? parts.join('+') : null;
    };
    const cellV = (addr, formula, result) => { const c = rc.getCell(addr); c.value = formula ? F(formula, result) : r2(result || 0); c.numFmt = ACC; };
    const box = (r) => { for (let c = 1; c <= 9; c++) { const cell = rc.getCell(r, c); if (!cell.font || cell.font.name !== SERIF) cell.font = font(cell.font && cell.font.bold ? { bold: true } : {}); cell.border = { left: thin, right: thin, top: thin, bottom: thin }; } };
    const txt = (addr, v, o) => { const c = rc.getCell(addr); c.value = v; c.font = font({ bold: !!(o && o.bold) }); c.alignment = { horizontal: (o && o.h) || 'left', vertical: 'middle', wrapText: !!(o && o.wrap) }; };
    const dateCell = (addr, d) => { const c = rc.getCell(addr); c.value = d; c.numFmt = DATEF; c.font = font(); c.alignment = { horizontal: 'center' }; };
    const tall = [9, 20, 54, 55, 56, 58];
    RPC_ROWS.forEach((row) => {
      const r = row.r;
      rc.getRow(r).height = tall.includes(r) ? 27.6 : 13.8;
      if (row.t === 'hdr' || row.t === 'hdr2') {
        txt('B' + r, row.L, { bold: true, wrap: true }); txt('G' + r, row.R, { bold: true, wrap: true });
        dateCell('C' + r, fineDate); dateCell('D' + r, finePrec); dateCell('H' + r, fineDate); dateCell('I' + r, finePrec);
        box(r);
      } else if (row.t === 'sec') {
        txt('B' + r, row.L, { bold: true, wrap: true }); txt('G' + r, row.R, { bold: true, wrap: true }); box(r);
      } else if (row.t === 'line') {
        if (row.Lc) {
          txt('A' + r, row.Lc); txt('B' + r, row.L, { wrap: true });
          cellV('C' + r, codeFormula(row.Lc), num(RV.codes.cur[row.Lc]));
          cellV('D' + r, null, num((s.rpcPrec || {})[row.Lc]));
        }
        if (row.Rc) {
          txt('F' + r, row.Rc); txt('G' + r, row.R, { wrap: true });
          cellV('H' + r, codeFormula(row.Rc), num(RV.codes.cur[row.Rc]));
          cellV('I' + r, null, num((s.rpcPrec || {})[row.Rc]));
        }
        box(r);
      } else if (row.t === 'tot') {
        txt('B' + r, 'Totale', { h: 'right' }); txt('G' + r, 'Totale', { h: 'right' });
        cellV('C' + r, 'SUM(C' + row.Lsum[0] + ':C' + row.Lsum[1] + ')', RV.cur['L' + r]);
        cellV('D' + r, 'SUM(D' + row.Lsum[0] + ':D' + row.Lsum[1] + ')', RV.prev['L' + r]);
        cellV('H' + r, 'SUM(H' + row.Rsum[0] + ':H' + row.Rsum[1] + ')', RV.cur['R' + r]);
        cellV('I' + r, 'SUM(I' + row.Rsum[0] + ':I' + row.Rsum[1] + ')', RV.prev['R' + r]);
        box(r);
      } else if (row.t === 'diff') {
        txt('G' + r, row.R, { h: 'right' });
        cellV('H' + r, 'H' + row.of + '-C' + row.of, RV.cur['R' + r]);
        cellV('I' + r, 'I' + row.of + '-D' + row.of, RV.prev['R' + r]);
        box(r);
      } else if (row.t === 'gtot') {
        txt('B' + r, row.L, { bold: true, wrap: true }); txt('G' + r, row.R, { bold: true, wrap: true });
        cellV('C' + r, row.of.map((x) => 'C' + x).join('+'), RV.cur['L' + r]);
        cellV('D' + r, row.of.map((x) => 'D' + x).join('+'), RV.prev['L' + r]);
        cellV('H' + r, row.of.map((x) => 'H' + x).join('+'), RV.cur['R' + r]);
        cellV('I' + r, row.of.map((x) => 'I' + x).join('+'), RV.prev['R' + r]);
        box(r);
      } else if (row.t === 'res') {
        box(r);
        rc.mergeCells('A' + r + ':G' + r);
        txt('A' + r, row.A, { h: 'right' });
        const fm = { gestione: ['H49-C49', 'I49-D49'], dopoImposte: ['H50-H51', 'I50-I51'], investimenti: ['H59-C59-H60', 'I59-D59-I60'], ref52: ['H52', 'I52'], ref61: ['H61', 'I61'], complessivo: ['H64+H65', 'I64+I65'] }[row.f];
        cellV('H' + r, fm[0], RV.cur['R' + r]);
        cellV('I' + r, fm[1], RV.prev['R' + r]);
      } else if (row.t === 'imp') {
        box(r);
        rc.mergeCells('B' + r + ':G' + r);
        txt('A' + r, row.code); txt('B' + r, row.label);
        cellV('H' + r, codeFormula(row.code), RV.cur['R' + r]);
        cellV('I' + r, null, RV.prev['R' + r]);
      } else if (row.t === 'dates') {
        dateCell('H' + r, fineDate); dateCell('I' + r, finePrec);
        rc.getCell('H' + r).border = { left: thin, right: thin, top: thin, bottom: thin };
        rc.getCell('I' + r).border = { left: thin, right: thin, top: thin, bottom: thin };
      } else if (row.t === 'cb') {
        box(r);
        rc.mergeCells('B' + r + ':G' + r);
        txt('A' + r, row.code); txt('B' + r, row.label, { bold: !!row.bold });
        if (row.fin === 'cassa') { cellV('H' + r, "'Bilancio Banche'!B12", RV.cur.R70); cellV('I' + r, "'Bilancio Banche'!B6", RV.prev.R70); }
        if (row.fin === 'banca') { cellV('H' + r, "'Bilancio Banche'!B13", RV.cur.R71); cellV('I' + r, "'Bilancio Banche'!B7", RV.prev.R71); }
      }
    });
    rc.pageSetup = { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: 0.315, right: 0.315, top: 0.354, bottom: 0.354, header: 0.315, footer: 0.315 }, printArea: 'A$1:I$71' };
    }

    // ---------- Utilizzo contributi
    if (inc.has('UTILIZZO CONTRIBUTI')) {
    const uc = wb.addWorksheet('UTILIZZO CONTRIBUTI');
    larghezze(uc, 'UTILIZZO CONTRIBUTI');
    const ent = (s.contributi && s.contributi.entrate) || [], usc = (s.contributi && s.contributi.uscite) || [];
    const nU = Math.max(ent.length, usc.length, 1);
    const totE = r2(ent.reduce((x, y) => x + num(y.importo), 0)), totU = r2(usc.reduce((x, y) => x + num(y.importo), 0));
    const ucSet = (addr, v, bold, isNumber) => { const c = uc.getCell(addr); c.value = v; c.font = arial({ bold: !!bold }); if (isNumber) c.numFmt = ACC; };
    ucSet('A1', 'ENTRATE', 1); ucSet('B1', F('SUM(B2:B' + (nU + 20) + ')', totE), 1, 1);
    ucSet('C1', 'USCITE', 1); ucSet('D1', F('SUM(D2:D' + (nU + 20) + ')', totU), 1, 1);
    ucSet('E1', 'NETTO', 1); ucSet('F1', F('B1-D1', totE - totU), 1, 1);
    ent.forEach((e, i) => { ucSet('A' + (i + 2), e.desc || ''); ucSet('B' + (i + 2), r2(e.importo), 0, 1); });
    usc.forEach((e, i) => { ucSet('C' + (i + 2), e.desc || ''); ucSet('D' + (i + 2), r2(e.importo), 0, 1); });
    }

    return wb;
  }

  // ---------------------------------------------------------------- casse dei settori: basket e Scuola di Acqui Terme
  // Movimenti di cassa e banca a carico di un settore, ricavati dal Registro Cassa.
  // Basket:
  //  - quote associative: 100% per chi frequenta solo il basket, 50% per chi frequenta anche altri corsi (kung fu…);
  //  - quote mensili: quelle dei corsi di basket secondo l'app Registro pagamenti (opz.mesi: id operazione → socio → importi);
  //    senza i dati dell'app, in proporzione alle quote dei corsi del socio.
  // Scuola di Acqui Terme:
  //  - quote (associative e mensili): quelle pagate nell'app per il corso di Acqui Terme; senza i dati dell'app,
  //    dai corsi del socio come per il basket.
  // Per tutti e due:
  //  - per le operazioni con commissioni (SumUp) la parte del settore è proporzionale all'incasso netto;
  //  - op[settore] = { importo } fissa a mano la parte del settore (spese, altri incassi, correzioni); { escludi: true } la toglie.
  const isBasket = (corso) => /^basket/i.test(clean(corso || ''));
  const isAcqui = (corso) => /acqui/i.test(clean(corso || ''));
  const SETTORI = {
    basket: { k: 'basket', is: isBasket, nome: 'basket', corsi: 'corsi di basket', titolo: 'REGISTRO CASSA BASKET', daApp: false },
    acqui: { k: 'acqui', is: isAcqui, nome: 'Scuola di Acqui Terme', corsi: 'corso di Acqui Terme', titolo: 'REGISTRO CASSA SCUOLA DI ACQUI TERME', daApp: true }
  };
  function quotaCorsoSalvata(s, corso) {
    const q = ((s.registro && s.registro.quote) || []).find((x) => x.f === corso);
    return q && isNum(q.q) ? Number(q.q) : 25;
  }
  function parteSettoreOp(op, s, cr, opz, k) {
    const T = SETTORI[k] || SETTORI.basket;
    const o = opz || {};
    const flag = op[T.k];
    const entrata = r2(cr.ce + cr.be), uscita = r2(cr.cu + cr.bu);
    const colonna = (cr.ce || cr.cu) ? 'cassa' : 'diverse';
    if (flag && flag.escludi) return null;
    if (flag && isNum(flag.importo)) {
      const v = r2(Math.abs(Number(flag.importo)));
      if (!v) return null;
      return { verso: entrata >= uscita ? 'e' : 'u', colonna, importo: v, fonte: 'manuale', dettagli: ['importo indicato a mano'] };
    }
    if (!(entrata > 0)) return null;
    const { lordo, lordoQuote, dettagli } = quoteSettoreRighe(op, s, o, T.k);
    if (!(lordo > 0.004) || !(lordoQuote > 0)) return null;
    const importo = r2(Math.min(entrata, lordo * entrata / lordoQuote));
    if (Math.abs(entrata - lordoQuote) > 0.004 && importo > 0) dettagli.push('al netto delle commissioni, in proporzione');
    return { verso: 'e', colonna, importo, fonte: 'quote', dettagli };
  }
  // quote dei soci di un'operazione che spettano al settore, riga per riga (importo lordo):
  // { lordoQuote: totale delle righe con il nome del socio, lordo: parte del settore, parti: Map(indice riga → parte), dettagli }
  function quoteSettoreRighe(op, s, opz, k) {
    const T = SETTORI[k] || SETTORI.basket;
    const o = opz || {};
    const app = (o.mesi && o.mesi[op.id]) || null; // { chiave socio: { mesi: mesi di basket, ac: pagamenti di Acqui, corsi: [...] } }
    const corsiDi = (nome) => {
      const set = new Set(corsiSocio(s, nome));
      const a = app && app[chiaveSocio(nome)];
      if (a) a.corsi.forEach((c) => set.add(c));
      return Array.from(set);
    };
    let lordoQuote = 0, lordo = 0;
    const dettagli = [];
    const parti = new Map();
    const resto = new Map(); // per socio: importo dei pagamenti del settore nell'app non ancora attribuito
    (op.righe || []).forEach((r, i) => {
      const d = clean(r.desc);
      const v = r2(num(r.avere) - num(r.dare));
      let nome = null, assoc = false;
      let m = RX_ASSOC.exec(d);
      if (m) { nome = clean(m[1]); assoc = true; } else { m = RX_PART.exec(d) || RX_PART_NOMESE.exec(d); if (m) nome = clean(m[2]); }
      if (!nome) return;
      lordoQuote += v;
      const ks = chiaveSocio(nome);
      const a = app && app[ks];
      // Acqui: quanto pagato nell'app per il corso di Acqui Terme
      if (T.daApp && a && isNum(a.ac)) {
        if (!resto.has(ks)) resto.set(ks, r2(Number(a.ac)));
        const x = r2(Math.max(0, Math.min(v, resto.get(ks))));
        if (x > 0) { lordo += x; parti.set(i, x); resto.set(ks, r2(resto.get(ks) - x)); dettagli.push((assoc ? 'quota associativa ' : 'quota mensile ') + nome + (x < v - 0.004 ? ': € ' + fmt(x) : '') + ' (' + T.corsi + ' secondo l’app)'); }
        return;
      }
      const corsi = corsiDi(nome);
      const b = corsi.filter(T.is);
      if (!b.length) return;
      if (assoc) {
        const quota = b.length === corsi.length ? 1 : 0.5;
        lordo += v * quota; parti.set(i, v * quota);
        dettagli.push('quota associativa ' + nome + (quota < 1 ? ' al 50% (frequenta anche ' + corsi.filter((c) => !T.is(c)).join(', ') + ')' : ''));
        return;
      }
      if (b.length === corsi.length) { lordo += v; parti.set(i, v); dettagli.push('quota mensile ' + nome); return; }
      // anche altri corsi: la parte del basket è quella dei pagamenti dei corsi di basket nell'app
      if (!T.daApp && a && a.mesi > 0) { const x = Math.min(v, a.mesi); lordo += x; parti.set(i, x); dettagli.push('quota mensile ' + nome + ': € ' + fmt(x) + ' dei ' + T.corsi + ' secondo l’app'); return; }
      const tot = corsi.reduce((x, c) => x + quotaCorsoSalvata(s, c), 0);
      const qb = b.reduce((x, c) => x + quotaCorsoSalvata(s, c), 0);
      const parte = tot ? v * qb / tot : v;
      lordo += parte; parti.set(i, parte);
      dettagli.push('quota mensile ' + nome + ': parte ' + (T.k === 'basket' ? 'del basket' : 'della ' + T.nome) + ' in proporzione alle quote dei corsi');
    });
    return { lordo, lordoQuote, parti, dettagli };
  }
  // dai pagamenti dell'app già in contabilità: per ogni operazione e socio, i corsi pagati, l'importo dei mesi
  // di basket (mesi) e l'importo pagato per il corso di Acqui Terme, iscrizione compresa (ac)
  function basketDaRegistro(A, s) {
    const out = {};
    const qAss = s && s.par && isNum(s.par.quotaAssoc) ? Number(s.par.quotaAssoc) : 25;
    ((A && A.presenti) || []).forEach((it) => {
      const op = it.match && it.match.op;
      if (!op || !it.nome || !it.foglio) return;
      const k = chiaveSocio(it.nome);
      const x = ((out[op.id] = out[op.id] || {})[k] = (out[op.id] || {})[k] || { mesi: 0, ac: 0, corsi: [], mc: [] });
      if (!x.corsi.includes(it.foglio)) x.corsi.push(it.foglio);
      // corsi dei mesi pagati (senza l'iscrizione): servono alla disciplina della ricevuta
      if (it.voce === 'mese' && !x.mc.includes(it.foglio)) x.mc.push(it.foglio);
      const imp = isNum(it.importo) ? Number(it.importo) : (it.voce === 'mese' ? quotaCorsoSalvata(s, it.foglio) : qAss);
      if (it.voce === 'mese' && isBasket(it.foglio)) x.mesi = r2(x.mesi + imp);
      if (isAcqui(it.foglio)) x.ac = r2(x.ac + imp);
    });
    return out;
  }
  function cassaSettore(s, K, opz, k) {
    const T = SETTORI[k] || SETTORI.basket;
    const b = s[T.k] || {};
    const ini = { cassa: r2(num(b.saldoCassa)), diverse: r2(num(b.saldoDiverse)) };
    const perc = isNum(b.trattenuta) ? Number(b.trattenuta) : 20;
    let sc = ini.cassa, sd = ini.diverse, n = 0;
    const tot = { ec: 0, uc: 0, ed: 0, ud: 0 };
    const righe = [];
    K.cassa.rows.forEach((cr) => {
      const p = parteSettoreOp(cr.op, s, cr, opz, T.k);
      if (!p) return;
      const x = { n: ++n, op: cr.op, nOp: cr.op._n, data: cr.op.data, desc: cr.desc, ec: 0, uc: 0, ed: 0, ud: 0, fonte: p.fonte, dettagli: p.dettagli, daConsegnare: !!cr.op.daConsegnare };
      const kk = (p.verso === 'e' ? 'e' : 'u') + (p.colonna === 'cassa' ? 'c' : 'd');
      x[kk] = p.importo;
      sc = r2(sc + x.ec - x.uc); sd = r2(sd + x.ed - x.ud);
      x.sc = sc; x.sd = sd;
      Object.keys(tot).forEach((kk2) => { tot[kk2] = r2(tot[kk2] + x[kk2]); });
      righe.push(x);
    });
    const entrate = r2(tot.ec + tot.ed);
    const saldo = r2(sc + sd);
    const trattenuta = r2(entrate * perc / 100);
    const presso = r2(righe.filter((x) => x.daConsegnare).reduce((t, x) => t + x.ec, 0));
    return { settore: T.k, righe, ini, tot, saldoCassa: sc, saldoDiverse: sd, saldo, entrate, uscite: r2(tot.uc + tot.ud), perc, trattenuta, fondo: r2(saldo - trattenuta), presso, nPresso: righe.filter((x) => x.daConsegnare).length };
  }
  const cassaBasket = (s, K, opz) => cassaSettore(s, K, opz, 'basket');

  // ---------------------------------------------------------------- operazioni forse registrate due volte
  // Due operazioni sono «forse doppie» quando hanno gli stessi importi di costo e di ricavo (senza le commissioni, che
  // cambiano tra cassa e banca, e senza guardare se il denaro è passato dalla cassa o dalla banca), descrizioni con gli
  // stessi nomi (per esempio «Rossi M.» e «Rossi Mario») e:
  //  - date vicine: fino a 10 giorni; fino a 3 se nessuna delle due descrizioni ha nomi; lo stesso giorno se ne ha solo una;
  //  - oppure lo stesso mese scritto nelle due descrizioni («ottobre», «10/26» delle quote), entro tre mesi.
  // Mesi diversi scritti nelle descrizioni (settembre e ottobre) vogliono dire pagamenti diversi.
  // Restano fuori la scrittura di apertura e le operazioni di sole commissioni bancarie.
  // op.nonDoppio = [id…]: coppie segnate a mano come «non è un doppione».
  // (anche le abbreviazioni delle descrizioni delle quote: «Quota assoc.», «Quota part. att. sport.»)
  const PAROLE_GENERICHE = new Set(('QUOTA QUOTE ASSOCIATIVA ASSOCIAZIONE ASSOC ASS PARTECIPAZIONE PARTECIP PART ATT ATTIVITA SPORT SPORTIVA SPORTIVE SPORTIVO SPORTIVI ' +
    'CORSI CORSO SOCIO SOCI SOCIA COMPENSO COMPENSI ALLENATORE ALLENATORI ALLENATRICE ISTRUTTORE ISTRUTTORI ' +
    'BONIFICO BONIF PAGAMENTO PAGAMENTI PAG INCASSO INCASSI INCASSATO VERSAMENTO VERSAMENTI VERSATO ACCREDITO ADDEBITO DISPOSIZIONE ' +
    'SEPA SCT CRO TRN BENEFICIARIO ORDINANTE FAVORE TRAMITE SPESE SPESA COMMISSIONE COMMISSIONI COMM SUMUP POS PAYPAL ' +
    'CONTANTI CONTANTE BANCA CASSA MESE MESI ANNO DI DEL DELLA DELLO DELL DEI DEGLI DELLE DA DAL DALLA DAI AL ALLA ALLO ALL AI AGLI ALLE ' +
    'PER ED IL LO LA GLI LE UN UNA UNO CON SU IN NEL NELLA NEI NR NUM NUMERO RIC RICEVUTA RICEVUTE FATTURA FATT FT RIF').split(' '));
  const MESI_BREVI = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
  const paroleDoppio = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  // importi, nomi e mesi di un'operazione (null se non si confronta)
  function profiloDoppio(op, cm) {
    if (!op || !op.data || op.tipo === 'apertura' || !Array.isArray(op.righe)) return null;
    let c = 0, r = 0, x = 0, comm = 0;
    const fin = new Map();
    op.righe.forEach((rg) => {
      const k = cm.get(rg.conto);
      const d = num(rg.dare) - num(rg.avere);
      if (!d) return;
      if (k && k.fin) fin.set(rg.conto, (fin.get(rg.conto) || 0) + d);
      else if (k && k.t === 'C' && (k.g === 'ofin' || /spese bancarie|commission/i.test(k.n))) comm += d;
      else if (k && k.t === 'C') c += d;
      else if (k && k.t === 'R') r -= d;
      else x += d;
    });
    let firma;
    if (Math.abs(c) > 0.004 || Math.abs(r) > 0.004 || Math.abs(x) > 0.004) firma = 'C' + r2(c) + '|R' + r2(r) + '|X' + r2(x);
    else if (Math.abs(comm) > 0.004) return null; // solo commissioni bancarie: canoni, bolli…
    else if (fin.size) firma = 'G' + Array.from(fin.entries()).filter(([, v]) => Math.abs(v) > 0.004).map(([k, v]) => k + '=' + r2(v)).sort().join('|');
    else return null;
    // descrizioni: righe e descrizione di cassa, senza le frasi fisse del programma sul movimento di cassa o banca e
    // sulle commissioni («Versamento in banca», «Pagamento per cassa», «Spese transazione…»)
    const testi = op.righe.map((rg) => clean(rg.desc)).filter((t) => !/^(Versamento in|Pagamento per|Spese transazione)/i.test(t)).concat([clean(op.descCassa)]).filter(Boolean);
    const mesi = new Set();
    const nomi = [];
    const assoc = new Set(); // soci con la quota associativa (una per esercizio)
    const soci = new Map(); // soci delle righe delle quote, ciascuno con le sue parole («Rossi M.» → ROSSI, M)
    const socio = (n) => { const w = paroleDoppio(n).filter((x) => !/^\d+$/.test(x) && !PAROLE_GENERICHE.has(x)); if (w.length) soci.set(w.join(' '), w); };
    testi.forEach((t) => {
      const qa = RX_ASSOC.exec(t);
      if (qa) { assoc.add(chiaveSocio(qa[1])); socio(qa[1]); }
      const m = RX_PART.exec(t);
      if (m) socio(m[2]);
      if (m) parsePeriodo(m[3]).forEach((ym) => mesi.add(Number(ym.slice(5, 7))));
      paroleDoppio(t).forEach((w) => {
        const im = MESI.findIndex((x) => x.toUpperCase() === w);
        const ib = MESI_BREVI.indexOf(w);
        if (im >= 0 || ib >= 0) { mesi.add((im >= 0 ? im : ib) + 1); return; }
        if (/^\d+$/.test(w) || PAROLE_GENERICHE.has(w)) return;
        if (!nomi.includes(w)) nomi.push(w);
      });
    });
    mesiForzatiOp(op).forEach((f) => f.mesi.forEach((ym) => mesi.add(Number(ym.slice(5, 7)))));
    const tot = r2(op.righe.reduce((t, rg) => t + num(rg.dare), 0));
    const t = Date.parse(String(op.data).slice(0, 10) + 'T12:00:00Z');
    if (!isFinite(t)) return null; // data non leggibile: niente confronto
    return { op, firma, nomi, mesi, assoc, soci: Array.from(soci.values()), tot, t };
  }
  // stessa parola, o un'iniziale e una parola che comincia con quella lettera («M» e «MARIO»)
  // i nomi di P ci sono tutti in G: le parole intere (cognomi, nomi) uguali; un'iniziale uguale o iniziale di una parola
  // di G («M» e «MARIO»). Una parola intera non si confronta mai con un'iniziale dell'altra descrizione: «FRIGERIO» non è
  // «F» di un altro socio. Serve almeno una parola intera in comune.
  function nomiIn(P, G) {
    const usate = new Set(); // parole di G già uguali a una parola di P: non valgono più per un'iniziale («Barbieri B.»)
    let parole = 0;
    for (const a of P) {
      if (a.length < 2) continue;
      if (!G.includes(a)) return false;
      usate.add(a); parole++;
    }
    for (const a of P) {
      if (a.length > 1) continue;
      if (!G.some((b) => b === a || (b.length > 1 && b[0] === a && !usate.has(b)))) return false;
    }
    return parole > 0;
  }
  // stessa persona o stessa cosa: i nomi di una descrizione tutti nell'altra («Rossi M.» e «Rossi Mario», «Rossi»
  // e «Rossi M.»); «Rossi M.» e «Rossi L.», «Rossi M.» e «Bianchi M.» no
  const nomiSimili = (A, B) => nomiIn(A, B) || nomiIn(B, A);
  // quote: gli stessi soci, uno per uno («Marini C. e Marini R.» non è «Marini C. e Marini E.»)
  function sociUguali(X, Y) {
    if (X.length !== Y.length) return false;
    const liberi = Y.slice();
    return X.every((x) => { const k = liberi.findIndex((y) => nomiSimili(x, y)); if (k < 0) return false; liberi.splice(k, 1); return true; });
  }
  // motivo per cui due profili sembrano la stessa operazione (null se non lo sembrano)
  function motivoDoppio(A, B) {
    if (A.firma !== B.firma) return null;
    const giorni = Math.round(Math.abs(A.t - B.t) / 864e5);
    const nA = A.nomi.length, nB = B.nomi.length;
    // quote dei soci da tutte e due le parti: si confrontano i soci; altrimenti le parole delle descrizioni
    const testo = A.soci.length && B.soci.length ? (sociUguali(A.soci, B.soci) ? 'nomi' : null)
      : !nA && !nB ? 'generici' : !nA || !nB ? 'uno' : nomiSimili(A.nomi, B.nomi) ? 'nomi' : null;
    if (!testo) return null;
    // la quota associativa dello stesso socio due volte nell'esercizio, a qualunque distanza
    const socio = testo === 'nomi' && Array.from(A.assoc).some((k) => B.assoc.has(k));
    if (socio) return { giorni, mesi: null, nomi: true, assoc: true, importo: A.tot };
    let stessiMesi = null;
    if (A.mesi.size && B.mesi.size) {
      if (A.mesi.size !== B.mesi.size || Array.from(A.mesi).some((m) => !B.mesi.has(m))) return null;
      stessiMesi = Array.from(A.mesi).sort((a, b) => a - b);
    }
    const lim = stessiMesi ? (testo === 'nomi' ? 92 : 10) : (testo === 'nomi' ? 10 : testo === 'generici' ? 3 : 0);
    if (giorni > lim) return null;
    return { giorni, mesi: stessiMesi ? stessiMesi.map((m) => MESI[m - 1]) : null, nomi: testo === 'nomi', importo: A.tot };
  }
  const nonDoppie = (a, b) => (Array.isArray(a.nonDoppio) && a.nonDoppio.includes(b.id)) || (Array.isArray(b.nonDoppio) && b.nonDoppio.includes(a.id));
  // tutte le coppie dell'esercizio: { coppie: [{ a, b, giorni, mesi, nomi, importo }] (dalla più recente), perOp: Map(id → [{ altro, … }]) }
  function doppioniOps(ops, s) {
    const cm = contoMap(s);
    const gruppi = new Map();
    (ops || []).forEach((op) => {
      const P = profiloDoppio(op, cm);
      if (!P) return;
      if (!gruppi.has(P.firma)) gruppi.set(P.firma, []);
      gruppi.get(P.firma).push(P);
    });
    const coppie = [];
    gruppi.forEach((L) => {
      L.sort((x, y) => x.t - y.t);
      for (let i = 0; i < L.length; i++) {
        for (let j = i + 1; j < L.length; j++) {
          if ((L[j].t - L[i].t) / 864e5 > 92.5 && !L[i].assoc.size) break;
          const m = motivoDoppio(L[i], L[j]);
          if (!m || nonDoppie(L[i].op, L[j].op)) continue;
          const [a, b] = num(L[i].op._n) <= num(L[j].op._n) ? [L[i].op, L[j].op] : [L[j].op, L[i].op];
          coppie.push({ a, b, ...m });
        }
      }
    });
    coppie.sort((x, y) => num(y.b._n) - num(x.b._n) || num(y.a._n) - num(x.a._n));
    const perOp = new Map();
    const metti = (op, altro, m) => { if (!perOp.has(op.id)) perOp.set(op.id, []); perOp.get(op.id).push({ altro, ...m }); };
    coppie.forEach((x) => { const { a, b, ...m } = x; metti(a, b, m); metti(b, a, m); });
    return { coppie, perOp };
  }
  // operazioni già registrate simili a quella che si sta per registrare (op senza id o con l'id di quella che si modifica)
  function doppioniDi(op, ops, s) {
    const cm = contoMap(s);
    const P = profiloDoppio(op, cm);
    if (!P) return [];
    const out = [];
    (ops || []).forEach((o) => {
      if (!o || (op.id && o.id === op.id)) return;
      const Q = profiloDoppio(o, cm);
      if (!Q) return;
      const m = motivoDoppio(P, Q);
      if (m && !nonDoppie(op, o)) out.push({ altro: o, ...m });
    });
    return out.sort((x, y) => x.giorni - y.giorni || num(y.altro._n) - num(x.altro._n));
  }
  // «stesso importo, stessi nomi, a 3 giorni di distanza» e simili
  function testoDoppio(m) {
    return ['stessi importi', m.assoc ? 'quota associativa dello stesso socio' : m.nomi ? 'stessi nomi nella descrizione' : 'descrizione senza nomi da confrontare',
      m.mesi ? 'stesso mese nella descrizione (' + m.mesi.join(', ') + ')' : '',
      m.giorni === 0 ? 'stesso giorno' : m.giorni === 1 ? 'a un giorno di distanza' : 'a ' + m.giorni + ' giorni di distanza'].filter(Boolean).join(', ');
  }

  // ---------------------------------------------------------------- bilancio per centri di profitto
  // Conto economico riclassificato a valore aggiunto (lo schema del prospetto «analisi bilanci»), diviso tra i centri
  // di profitto Kung Fu Alessandria, Basket e Kung Fu Acqui Terme, mese per mese.
  // Ogni riga di costo o ricavo del Libro Giornale si divide tra i centri così:
  //  - operazione segnata come di competenza del basket o della Scuola di Acqui Terme (op.basket / op.acqui con
  //    l'importo, come per le loro casse): quell'importo va al centro sulle righe di costo o di ricavo (le commissioni
  //    solo per quanto avanza);
  //  - quote dei soci: la parte del basket e di Acqui come nelle loro casse (corsi del socio, dati dell'app);
  //  - spese bancarie: seguono le altre righe della stessa operazione (commissioni sugli incassi o sui pagamenti di un
  //    centro); da sole (canone, bolli…) sono spese bancarie generali;
  //  - il resto va a Kung Fu Alessandria, tranne le spese generali (cancelleria, telefono e posta, sede e utenze, gestione,
  //    varie, affiliazioni, imposte) e gli interessi attivi, che restano generali.
  // Nei «di cui» le spese generali si ripartiscono in proporzione ai costi diretti e ai consumi di ciascun centro, le spese
  // bancarie generali e gli interessi in proporzione alle spese bancarie dei centri (come nel prospetto originale).
  const CENTRI = [
    { k: 'ale', nome: 'Kung Fu Alessandria' },
    { k: 'bk', nome: 'Basket', settore: 'basket' },
    { k: 'aq', nome: 'Kung Fu Acqui Terme', settore: 'acqui', dal: '2026-09' } // la Scuola di Acqui Terme c'è dall'esercizio 2026-2027
  ];
  // voce del prospetto per conto; «g:» = voce generale (la parte non di un centro resta generale)
  const VOCI_CONTO = {
    'Quote sociali': 'qs', 'Quote partecipazione attività sport.': 'qp', 'Quote partecipazione corsi': 'qp',
    'Spese utilizzo impianti': 'imp', 'Costi di pubblicità': 'pub', 'Materiali di consumo': 'mcons',
    'Materiali per attività sportiva': 'msport', 'Attrezzature per palestra': 'attr',
    'Iscrizioni e tasse gara': 'gare', 'Compensi giudici di gara': 'gare',
    'Compensi soci allenatori': 'comp', 'Compensi collaboratori': 'comp', 'Rimborso spese viaggio': 'comp',
    'Acquisto cancelleria': 'g:canc', 'Spese telefoniche': 'g:tel', 'Spese postali': 'g:tel',
    'Affitto sede': 'g:sede', 'Spese manutenzione sede': 'g:sede', 'Energia elettrica, gas, acqua': 'g:sede', 'Assicurazioni': 'g:sede', 'Spese pulizia': 'g:sede',
    'Spese di gestione': 'g:gest', 'Spese varie': 'g:varie', 'Spese per visite mediche': 'g:varie',
    'Interessi attivi': 'g:pfin', 'Spese bancarie': 'banca'
  };
  // conti aggiunti al piano dei conti: la voce dal gruppo
  const VOCI_GRUPPO = {
    C: { tess: 'tess', sede: 'g:sede', gen: 'g:varie', corsi: 'altri', ofin: 'banca', trib: 'g:imposte', manc: 'g:varie' },
    R: { quote: 'qs', att: 'qp', cpub: 'cpub', cpriv: 'cpriv', pfin: 'g:pfin', rpub: 'ar', manr: 'ar', serv: 'ar' }
  };
  const VOCI_CENTRO = ['qs', 'qp', 'ar', 'tess', 'imp', 'pub', 'mcons', 'msport', 'attr', 'gare', 'altri', 'comp', 'banca', 'cpriv', 'cpub'];
  const VOCI_GENERALI = ['aff', 'canc', 'tel', 'sede', 'gest', 'varie', 'imposte', 'banca', 'pfin'];
  function voceCentri(c, rg) {
    if (!c) return null;
    let v = VOCI_CONTO[c.n] || (VOCI_GRUPPO[c.t] || {})[c.g] || null;
    if (!v) v = c.t === 'R' ? 'ar' : c.t === 'C' ? 'g:varie' : null;
    if (v === 'tess' && /affilia/i.test(clean(rg.desc || ''))) v = 'g:aff';
    return v;
  }
  const centriVuoti = () => {
    const c = {};
    CENTRI.forEach((x) => { c[x.k] = {}; VOCI_CENTRO.forEach((v) => { c[x.k][v] = 0; }); });
    const g = {};
    VOCI_GENERALI.forEach((v) => { g[v] = 0; });
    return { c, g };
  };
  // allenatori e centri: i compensi degli allenatori vanno al centro dell'allenatore, riconosciuto dal nome nella
  // descrizione (cognome e iniziale del nome, per esempio «Rossi M.»: con lo stesso cognome per due allenatori serve l'iniziale)
  const tokNome = (t) => clean(String(t || '')).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’`]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  // Ogni riga dell'elenco: { nome, dal (esercizio da cui vale, '' = sempre), quote: { ale: 60, aq: 40 } } (percentuali per centro).
  // Per un esercizio vale, per ogni allenatore, la riga con il «dal» più recente non successivo all'esercizio.
  // Le righe di prima ({ nome, centro }) valgono come 100% a quel centro, da sempre.
  function quoteAllenatore(a) {
    const src = a && (a.quote || (a.centro ? { [a.centro]: 100 } : null));
    if (!src) return null;
    const q = {};
    let tot = 0;
    CENTRI.forEach((c) => { const v = Number(src[c.k]); if (v > 0) { q[c.k] = v; tot += v; } });
    if (!(tot > 0)) return null;
    Object.keys(q).forEach((k) => { q[k] /= tot; });
    return q;
  }
  function allenatoriCentri(lista, es) {
    const per = new Map();
    (lista || []).forEach((a) => {
      const t = tokNome(a && a.nome);
      const q = quoteAllenatore(a);
      if (!t.length || !q) return;
      const dal = (a && a.dal) || '';
      if (es && dal && dal > es) return;
      const k = t.join(' ');
      const prima = per.get(k);
      if (!prima || dal >= prima.dal) per.set(k, { a, t, q, dal });
    });
    return Array.from(per.values()).map(({ a, t, q, dal }) => {
      // l'ultima parte è l'iniziale (una lettera) o il nome, se ci sono almeno due parti
      const nome = t.length > 1 ? t[t.length - 1] : '';
      const centro = Object.keys(q).sort((x, y) => q[y] - q[x])[0];
      return { nome: clean(a.nome), dal, quote: q, centro, cognome: nome ? t.slice(0, -1) : t, iniziale: nome };
    });
  }
  // centro nominato nella descrizione (per gli allenatori di più centri)
  const RX_CENTRO = { ale: /alessandria/i, bk: /basket|pallacanestro/i, aq: /acqui/i };
  // allenatore citato in un testo: { a } se uno solo, { piu: [...] } se più di uno, null se nessuno
  function allenatoreIn(testo, M) {
    const t = tokNome(testo);
    const trovati = (M || []).filter((m) => {
      for (let i = 0; i + m.cognome.length <= t.length; i++) {
        if (!m.cognome.every((x, k) => t[i + k] === x)) continue;
        if (!m.iniziale) return true;
        const vicini = [t[i - 1], t[i + m.cognome.length]].filter(Boolean);
        const ok = (x) => (m.iniziale.length === 1 ? x[0] === m.iniziale : x === m.iniziale || (x.length === 1 && x === m.iniziale[0]));
        if (vicini.some(ok)) return true;
      }
      return false;
    });
    const diversi = Array.from(new Set(trovati.map((m) => m.nome)));
    return !diversi.length ? null : diversi.length === 1 ? { a: trovati[0] } : { piu: diversi };
  }
  // ripartizione di un'operazione: per ogni riga di costo o ricavo { i, voce, v, parti: { ale, bk, aq } } e, per le
  // spese bancarie, generale: true quando restano generali
  function centriOp(op, s, cm, opz) {
    const eco = [];
    (op.righe || []).forEach((rg, i) => {
      const c = cm.get(rg.conto);
      if (!c || (c.t !== 'C' && c.t !== 'R')) return;
      const v = r2(c.t === 'R' ? num(rg.avere) - num(rg.dare) : num(rg.dare) - num(rg.avere));
      if (!v) return;
      eco.push({ i, rg, t: c.t, voce: voceCentri(c, rg), v, parti: { ale: v, bk: 0, aq: 0 } });
    });
    if (!eco.length) return eco;
    const ricavi = eco.filter((x) => x.t === 'R');
    const somma = (arr) => arr.reduce((t, x) => t + x.v, 0);
    const segnata = {};
    CENTRI.filter((x) => x.settore).forEach((x) => {
      const flag = op[x.settore];
      if (flag && flag.escludi) return;
      if (flag && isNum(flag.importo)) {
        // parte indicata a mano: prima alle righe principali (il costo o il ricavo, in proporzione tra loro), poi, se
        // avanza, alle commissioni; così il costo imputato (per esempio il compenso di un allenatore) è proprio quell'importo,
        // come nella cassa del settore, e le commissioni non imputate restano al resto dell'operazione
        const principali = ricavi.length ? ricavi : eco.filter((y) => y.voce !== 'banca');
        const altre = eco.filter((y) => !principali.includes(y));
        let daDare = Math.abs(Number(flag.importo));
        [principali.length ? principali : eco, principali.length ? altre : []].forEach((gruppo) => {
          const tot = somma(gruppo);
          if (!(tot > 0) || !(daDare > 0)) return;
          const parte = Math.min(daDare, tot);
          gruppo.forEach((y) => { y.parti[x.k] = y.v * parte / tot; });
          daDare -= parte;
        });
        segnata[x.k] = true;
        return;
      }
      if (!ricavi.length) return;
      const Q = quoteSettoreRighe(op, s, opz, x.settore);
      ricavi.forEach((y) => { if (Q.parti.has(y.i)) y.parti[x.k] = Q.parti.get(y.i); });
    });
    // compensi degli allenatori (allenatore citato nella riga o, se non c'è, nelle altre righe dell'operazione).
    // Il programma usa un centro per allenatore (la parte di Acqui è quella imputata nell'operazione); i passi 2 e 3
    // servono solo agli elenchi con più centri per allenatore:
    //  1. la parte segnata a mano per il basket o per Acqui resta a quel centro; il resto va ai centri dell'allenatore;
    //  2. se l'allenatore ha più centri e la descrizione ne nomina uno solo (Alessandria, basket, Acqui), tutto a quello;
    //  3. altrimenti si divide con le percentuali dell'allenatore per l'esercizio.
    const comp = eco.filter((y) => y.voce === 'comp');
    const M = opz && opz.allenatoriM;
    if (comp.length && M && M.length) {
      const segnati = CENTRI.filter((x) => x.settore && op[x.settore] && (op[x.settore].escludi || isNum(op[x.settore].importo))).map((x) => x.k);
      const altri = (op.righe || []).map((rg) => rg.desc).concat([op.descCassa]).filter(Boolean).join(' · ');
      comp.forEach((y) => {
        const m = allenatoreIn(y.rg.desc, M) || allenatoreIn(altri, M);
        y.allenatore = { ...(m || { nessuno: true }), manuale: segnati.length > 0 };
        if (!m || !m.a) return;
        let q = { ...m.a.quote };
        segnati.forEach((k) => { delete q[k]; });
        if (!Object.keys(q).length) return;
        if (!segnati.length && Object.keys(q).length > 1) {
          const testo = clean((y.rg.desc || '') + ' · ' + altri);
          const nominati = Object.keys(q).filter((k) => RX_CENTRO[k].test(testo));
          if (nominati.length === 1) q = { [nominati[0]]: 1 };
        }
        const tq = Object.values(q).reduce((a, b) => a + b, 0);
        const resto = y.v - segnati.reduce((a, k) => a + (y.parti[k] || 0), 0);
        CENTRI.filter((x) => x.settore && !segnati.includes(x.k)).forEach((x) => { y.parti[x.k] = resto * (q[x.k] || 0) / tq; });
      });
    }
    // spese bancarie non segnate: seguono le altre righe dell'operazione (prima i ricavi, poi i costi dei centri)
    const base = ricavi.length ? ricavi : eco.filter((y) => y.voce !== 'banca' && !String(y.voce).startsWith('g:'));
    const tb = somma(base);
    eco.filter((y) => y.voce === 'banca').forEach((y) => {
      CENTRI.filter((x) => x.settore && !segnata[x.k]).forEach((x) => {
        y.parti[x.k] = Math.abs(tb) > 0.004 ? y.v * base.reduce((t, z) => t + z.parti[x.k], 0) / tb : 0;
      });
      if (!(Math.abs(tb) > 0.004)) y.generale = true;
    });
    eco.forEach((y) => {
      const settori = y.parti.bk + y.parti.aq;
      // mai più del valore della riga
      if (Math.abs(settori) > Math.abs(y.v) + 0.004 && settori) { const f = y.v / settori; y.parti.bk *= f; y.parti.aq *= f; }
      y.parti.ale = y.v - y.parti.bk - y.parti.aq;
    });
    return eco;
  }
  // valori mese per mese di un esercizio: { es, mesi: ['2026-09'…], dati: [{ c: { ale: {qs…}, bk, aq }, g: {…} } per mese], info }
  // una riga (con le parti dei centri) in un mese, per la quota w
  function metti(P, y, w) {
    CENTRI.forEach((x) => {
      const a = y.parti[x.k] * w;
      if (!a) return;
      if (y.voce === 'banca') {
        if (x.k === 'ale' && y.generale) P.g.banca += a; else P.c[x.k].banca += a;
        return;
      }
      if (String(y.voce).startsWith('g:')) {
        const g = y.voce.slice(2);
        // la parte di un centro diverso da Alessandria va tra le sue spese (le affiliazioni nel tesseramento)
        if (x.k === 'ale' || g === 'pfin') P.g[g] += a;
        else P.c[x.k][g === 'aff' ? 'tess' : 'altri'] += a;
        return;
      }
      P.c[x.k][y.voce] += a;
    });
  }
  function datiCentri(s, ops, opz0) {
    // l'elenco degli allenatori vale con le righe dell'esercizio
    const opz = { ...(opz0 || {}), allenatoriM: opz0 && opz0.allenatori ? allenatoriCentri(opz0.allenatori, s.es) : null };
    const mesi = mesiEsercizio(s);
    const dati = mesi.map(() => centriVuoti());
    const cm = contoMap(s);
    let segnate = 0, conQuote = 0;
    const compensi = [];
    (ops || []).forEach((op) => {
      if (!op || !op.data) return;
      let i = mesi.indexOf(op.data.slice(0, 7));
      if (i < 0) i = op.data < s.inizio ? 0 : mesi.length - 1;
      if (i < 0) return;
      if ((op.basket && (op.basket.escludi || isNum(op.basket.importo))) || (op.acqui && (op.acqui.escludi || isNum(op.acqui.importo)))) segnate++;
      centriOp(op, s, cm, opz).forEach((y) => {
        // mese: quello della data dell'operazione (incasso o pagamento)
        metti(dati[i], y, 1);
        if (y.voce === 'comp') compensi.push({ op: op.id, data: op.data, desc: clean(y.rg.desc || op.descCassa || ''), v: y.v, allenatore: y.allenatore && y.allenatore.a ? y.allenatore.a.nome : null, piu: y.allenatore && y.allenatore.piu ? y.allenatore.piu : null, manuale: !!(y.allenatore && y.allenatore.manuale), parti: { ale: r2(y.parti.ale), bk: r2(y.parti.bk), aq: r2(y.parti.aq) } });
        CENTRI.forEach((x) => { if (x.k !== 'ale' && y.parti[x.k] && (y.voce === 'qs' || y.voce === 'qp')) conQuote++; });
      });
    });
    dati.forEach((P) => { Object.values(P.c).forEach((o) => Object.keys(o).forEach((k) => { o[k] = r2(o[k]); })); Object.keys(P.g).forEach((k) => { P.g[k] = r2(P.g[k]); }); });
    // centri che nell'esercizio c'erano: importi, operazioni segnate o corsi dei soci; senza i corsi dei soci,
    // anche i centri che c'erano già in quell'anno (il basket sempre, Kung Fu Acqui Terme dal 2026-2027)
    const conCorsi = !!(s.registro && s.registro.corsiSoci && (s.registro.corsiSoci.soci || []).length);
    const corsi = new Set();
    ((s.registro && s.registro.corsiSoci && s.registro.corsiSoci.soci) || []).forEach((y) => (y.c || []).forEach((c) => corsi.add(c)));
    const presenti = {};
    CENTRI.forEach((x) => {
      if (!x.settore) { presenti[x.k] = true; return; }
      const T = SETTORI[x.settore];
      presenti[x.k] = (!conCorsi && !(opz && opz.mesi) && (!x.dal || s.inizio.slice(0, 7) >= x.dal)) || Array.from(corsi).some(T.is) ||
        (ops || []).some((op) => op && op[x.settore] && isNum(op[x.settore].importo) && Number(op[x.settore].importo) !== 0) ||
        dati.some((P) => VOCI_CENTRO.some((v) => Math.abs(P.c[x.k][v]) > 0.004));
    });
    return { es: s.es, mesi, dati, info: { conApp: !!(opz && opz.mesi), conCorsi: !!(s.registro && s.registro.corsiSoci && (s.registro.corsiSoci.soci || []).length), segnate, conQuote, presenti, compensi } };
  }
  // somma di più mesi (per il progressivo)
  function sommaCentri(lista) {
    const out = centriVuoti();
    (lista || []).forEach((P) => {
      CENTRI.forEach((x) => VOCI_CENTRO.forEach((v) => { out.c[x.k][v] += P.c[x.k][v]; }));
      VOCI_GENERALI.forEach((v) => { out.g[v] += P.g[v]; });
    });
    CENTRI.forEach((x) => VOCI_CENTRO.forEach((v) => { out.c[x.k][v] = r2(out.c[x.k][v]); }));
    VOCI_GENERALI.forEach((v) => { out.g[v] = r2(out.g[v]); });
    return out;
  }
  // righe del prospetto: { id, label, tipo: 'sez' | 'voce' | 'sub' | 'tot' | 'dicui', centro }
  const RIGHE_CENTRI = (() => {
    const R = [];
    const sez = (label) => R.push({ id: 'sez-' + R.length, label, tipo: 'sez' });
    const perC = (fn) => CENTRI.forEach(fn);
    sez('RICAVI');
    perC((c) => {
      R.push({ id: 'qs.' + c.k, label: 'Quote sociali ' + c.nome, tipo: 'voce', centro: c.k });
      R.push({ id: 'qp.' + c.k, label: 'Quote partecipazione ' + c.nome, tipo: 'voce', centro: c.k });
      R.push({ id: 'ar.' + c.k, label: 'Altri ricavi ' + c.nome, tipo: 'voce', centro: c.k });
      R.push({ id: 'fatt.' + c.k, label: 'Fatturato ' + c.nome, tipo: 'sub', centro: c.k });
    });
    R.push({ id: 'fatt', label: 'Fatturato netto', tipo: 'tot' });
    sez('COSTI DIRETTI');
    perC((c) => {
      R.push({ id: 'tess.' + c.k, label: 'Tesseramento soci ' + c.nome, tipo: 'voce', centro: c.k });
      R.push({ id: 'imp.' + c.k, label: 'Spese utilizzo impianti ' + c.nome, tipo: 'voce', centro: c.k });
      R.push({ id: 'cd.' + c.k, label: 'Costi diretti ' + c.nome, tipo: 'sub', centro: c.k });
    });
    sez('CONSUMI E SERVIZI ESTERNI');
    perC((c) => {
      [['pub', 'Costi pubblicità'], ['mcons', 'Materiali di consumo'], ['msport', 'Materiali per attività sportiva'], ['attr', 'Attrezzature per palestra'],
        ['gare', 'Gare (iscrizioni, tasse e giudici)'], ['altri', 'Cancelleria e altre spese']].forEach(([v, l]) => R.push({ id: v + '.' + c.k, label: l + ' ' + c.nome, tipo: 'voce', centro: c.k }));
      R.push({ id: 'cs.' + c.k, label: 'Consumi e servizi esterni ' + c.nome, tipo: 'sub', centro: c.k });
    });
    [['aff', 'Affiliazioni (enti di promozione sportiva e federazioni)'], ['canc', 'Acquisto cancelleria'], ['tel', 'Spese telefoniche e postali'], ['sede', 'Sede, utenze, pulizia e assicurazioni'],
      ['gest', 'Spese di gestione'], ['varie', 'Spese varie'], ['imposte', 'Imposte e tasse']].forEach(([v, l]) => R.push({ id: 'g.' + v, label: l, tipo: 'voce' }));
    R.push({ id: 'csg', label: 'Consumi e servizi esterni generali', tipo: 'sub' });
    R.push({ id: 'tcs', label: 'TOTALE CONSUMI E SERVIZI ESTERNI', tipo: 'tot' });
    R.push({ id: 'va', label: 'VALORE AGGIUNTO', tipo: 'tot' });
    perC((c) => R.push({ id: 'va.' + c.k, label: 'di cui ' + c.nome, tipo: 'dicui', centro: c.k }));
    sez('COMPENSI');
    perC((c) => R.push({ id: 'comp.' + c.k, label: 'Compensi allenatori e collaboratori ' + c.nome, tipo: 'voce', centro: c.k }));
    R.push({ id: 'mol', label: 'MARGINE OPERATIVO LORDO (EBITDA)', tipo: 'tot' }); // senza ammortamenti nel piano dei conti
    perC((c) => R.push({ id: 'mol.' + c.k, label: 'di cui ' + c.nome, tipo: 'dicui', centro: c.k }));
    sez('GESTIONE FINANZIARIA');
    R.push({ id: 'g.pfin', label: 'Proventi finanziari (interessi attivi)', tipo: 'voce' });
    perC((c) => R.push({ id: 'banca.' + c.k, label: 'Spese bancarie incassi/pagamenti ' + c.nome, tipo: 'voce', centro: c.k }));
    R.push({ id: 'g.banca', label: 'Spese bancarie generali', tipo: 'voce' });
    R.push({ id: 'sgf', label: 'SALDO GESTIONE FINANZIARIA', tipo: 'sub' });
    sez('GESTIONE STRAORDINARIA');
    R.push({ id: 'cpriv', label: 'Contributi privati', tipo: 'voce' });
    R.push({ id: 'cpub', label: 'Contributi pubblici', tipo: 'voce' });
    R.push({ id: 'sgs', label: 'SALDO GESTIONE STRAORDINARIA', tipo: 'sub' });
    R.push({ id: 'rn', label: 'REDDITO NETTO', tipo: 'tot' });
    perC((c) => R.push({ id: 'rn.' + c.k, label: 'di cui ' + c.nome, tipo: 'dicui', centro: c.k }));
    // righe di costo: lo scostamento in aumento è sfavorevole (in rosso), quello in calo favorevole
    const COSTI = new Set(['tess', 'imp', 'pub', 'mcons', 'msport', 'attr', 'gare', 'altri', 'cd', 'cs', 'comp', 'banca', 'csg', 'tcs']);
    R.forEach((r) => { const k = r.id.split('.')[0]; if (r.tipo !== 'sez' && (COSTI.has(k) || (k === 'g' && r.id !== 'g.pfin'))) r.costo = true; });
    return R;
  })();
  // quote di ripartizione: in proporzione a base (solo valori positivi); senza base, al fatturato; senza fatturato, tutto ad Alessandria
  function quoteRiparto(base, fatt) {
    const pos = (o) => { const t = CENTRI.reduce((x, c) => x + Math.max(0, o[c.k]), 0); return t > 0.004 ? Object.fromEntries(CENTRI.map((c) => [c.k, Math.max(0, o[c.k]) / t])) : null; };
    return pos(base) || pos(fatt) || Object.fromEntries(CENTRI.map((c) => [c.k, c.k === 'ale' ? 1 : 0]));
  }
  // valori di tutte le righe del prospetto per un periodo (un mese o la somma di più mesi)
  function valoriCentri(P) {
    const V = {};
    const c = P.c, g = P.g;
    const fatt = {}, cd = {}, cs = {};
    CENTRI.forEach((x) => {
      const o = c[x.k];
      VOCI_CENTRO.forEach((v) => { V[v + '.' + x.k] = o[v]; });
      fatt[x.k] = V['fatt.' + x.k] = r2(o.qs + o.qp + o.ar);
      cd[x.k] = V['cd.' + x.k] = r2(o.tess + o.imp);
      cs[x.k] = V['cs.' + x.k] = r2(o.pub + o.mcons + o.msport + o.attr + o.gare + o.altri);
    });
    VOCI_GENERALI.forEach((v) => { V['g.' + v] = g[v]; });
    const somma = (o) => r2(CENTRI.reduce((t, x) => t + o[x.k], 0));
    V.fatt = somma(fatt);
    V.csg = r2(g.aff + g.canc + g.tel + g.sede + g.gest + g.varie + g.imposte);
    V.tcs = r2(somma(cd) + somma(cs) + V.csg);
    V.va = r2(V.fatt - V.tcs);
    const k = quoteRiparto(Object.fromEntries(CENTRI.map((x) => [x.k, cd[x.k] + cs[x.k]])), fatt);
    CENTRI.forEach((x) => { V['va.' + x.k] = r2(fatt[x.k] - cd[x.k] - cs[x.k] - V.csg * k[x.k]); });
    const comp = Object.fromEntries(CENTRI.map((x) => [x.k, c[x.k].comp]));
    V.mol = r2(V.va - somma(comp));
    CENTRI.forEach((x) => { V['mol.' + x.k] = r2(V['va.' + x.k] - comp[x.k]); });
    const banca = Object.fromEntries(CENTRI.map((x) => [x.k, c[x.k].banca]));
    V.sgf = r2(g.pfin - somma(banca) - g.banca);
    V.cpriv = r2(CENTRI.reduce((t, x) => t + c[x.k].cpriv, 0));
    V.cpub = r2(CENTRI.reduce((t, x) => t + c[x.k].cpub, 0));
    V.sgs = r2(V.cpriv + V.cpub);
    V.rn = r2(V.mol + V.sgf + V.sgs);
    const kf = quoteRiparto(banca, fatt);
    CENTRI.forEach((x) => { V['rn.' + x.k] = r2(V['mol.' + x.k] - banca[x.k] - (g.banca - g.pfin) * kf[x.k] + c[x.k].cpriv + c[x.k].cpub); });
    return V;
  }
  const scostamento = (a, b) => (a === null || b === null || b === undefined ? { d: null, p: null } : { d: r2(a - b), p: Math.abs(b) > 0.004 ? (a - b) / Math.abs(b) : null });
  // prospetto di un mese: tipo 'progressivo' (saldi a fine mese, dall'inizio dell'esercizio) o 'mensile' (solo il mese);
  // A esercizio in corso, B esercizio precedente (o null), i indice del mese (0 = primo mese dell'esercizio).
  // Righe: { ...riga, cur, mp (mese precedente), d1, p1, ep (stesso mese dell'esercizio precedente), d2, p2 }
  // oggi: indice dell'ultimo mese già iniziato; nei mesi dopo l'esercizio in corso non ha ancora valori (solo l'esercizio precedente)
  function prospettoCentri(A, B, tipo, i, oggi) {
    const periodo = (D, j) => (!D || j < 0 || j >= D.dati.length ? null : valoriCentri(tipo === 'mensile' ? D.dati[j] : sommaCentri(D.dati.slice(0, j + 1))));
    const futuro = isNum(oggi) && i > oggi;
    const cur = futuro ? null : periodo(A, i), mp = futuro ? null : periodo(A, i - 1), ep = periodo(B, i);
    return RIGHE_CENTRI.map((r) => {
      if (r.tipo === 'sez') return { ...r };
      // un centro che nell'esercizio precedente non c'era: niente confronto (non zero)
      const assente = r.centro && B && B.info && B.info.presenti && B.info.presenti[r.centro] === false;
      const x = { ...r, cur: cur ? cur[r.id] : null, mp: mp ? mp[r.id] : null, ep: ep && !assente ? ep[r.id] : null };
      const s1 = scostamento(x.cur, x.mp), s2 = scostamento(x.cur, x.ep);
      x.d1 = s1.d; x.p1 = s1.p; x.d2 = s2.d; x.p2 = s2.p;
      return x;
    });
  }
  // righe di dettaglio senza importi in tutti e due gli esercizi: si possono nascondere
  function righeCentriVuote(A, B) {
    const vuote = new Set(RIGHE_CENTRI.filter((r) => r.tipo === 'voce').map((r) => r.id));
    [A, B].forEach((D) => (D ? D.dati : []).forEach((P) => {
      const V = valoriCentri(P);
      vuote.forEach((id) => { if (Math.abs(V[id] || 0) > 0.004) vuote.delete(id); });
    }));
    // un centro che non c'era in nessuno dei due esercizi: via tutte le sue righe
    const c = (D, k) => !D || !D.info || !D.info.presenti || D.info.presenti[k] !== false;
    RIGHE_CENTRI.forEach((r) => { if (r.centro && !c(A, r.centro) && (!B || !c(B, r.centro))) vuote.add(r.id); });
    return vuote;
  }
  const CRITERI_CENTRI = [
    'Conto economico riclassificato a valore aggiunto, diviso tra i centri di profitto Kung Fu Alessandria, Basket e Kung Fu Acqui Terme, dal Libro Giornale (data dell’operazione).',
    'Basket e Kung Fu Acqui Terme: le quote dei soci come nelle loro casse (corsi del socio e pagamenti dell’app Registro pagamenti) e le operazioni segnate come di loro competenza, per l’importo indicato: va alle righe di costo o di ricavo dell’operazione, le commissioni bancarie solo per quanto avanza.',
    'Kung Fu Alessandria: tutto il resto, tranne le spese generali.',
    'Spese generali: cancelleria, telefono e posta, sede e utenze, gestione, varie, affiliazioni, imposte e tasse; la parte segnata per il basket o per Acqui va tra le spese di quel centro.',
    'Spese bancarie: seguono le altre righe della stessa operazione (commissioni su incassi e pagamenti di un centro); da sole (canone, bolli…) sono spese bancarie generali.',
    'Compensi degli allenatori (elenco «Allenatori e centri»): 1. la parte imputata nell’operazione al basket o alla Scuola di Acqui Terme resta a quel centro; 2. il resto va al centro dell’allenatore, riconosciuto dal nome nella descrizione; 3. senza un allenatore riconosciuto, a Kung Fu Alessandria.',
    '«Di cui»: le spese generali si ripartiscono in proporzione ai costi diretti e ai consumi di ciascun centro; le spese bancarie generali e gli interessi attivi in proporzione alle spese bancarie dei centri (senza una base, in proporzione al fatturato).',
    'Mese: quello della data dell’operazione, cioè dell’incasso o del pagamento (come nel Libro Giornale e nel Rendiconto Economico).',
    'Progressivo: saldi dall’inizio dell’esercizio alla fine del mese. Mensile: solo i valori del mese.',
    'Scostamento rispetto al mese precedente dell’esercizio in corso e allo stesso mese dell’esercizio precedente; la percentuale è sul valore di confronto (in valore assoluto) e non c’è quando questo è zero.'
  ];
  // fino: ultimo mese da mettere (con tutti: l'ultimo dell'esercizio); oggi: ultimo mese già iniziato;
  // opz.soloMesi: come «Tutti» nel programma, solo i mesi dell'esercizio in corso, un importo per mese (senza confronto)
  function bilancioCentriWorkbook(ExcelJS, A, B, fino, intest, oggi, opz) {
    const soloMesi = !!(opz && opz.soloMesi);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    wb.calcProperties = { fullCalcOnLoad: true };
    // formato italiano (virgola per i decimali, punto per le migliaia) anche dove il programma che apre il file non è in italiano
    const NF = '[$-410]#,##0.00;[Red][$-410]\\-#,##0.00;[$-410]"-"';
    const PF = '[$-410]0.0%;[Red][$-410]\\-0.0%';
    // scostamenti dei costi: rosso quando il costo aumenta
    const NFC = '[Red][$-410]#,##0.00;[$-410]\\-#,##0.00;[$-410]"-"';
    const PFC = '[Red][$-410]0.0%;[$-410]\\-0.0%;[$-410]0.0%';
    const col = (k) => { let n = k + 1, t = ''; while (n > 0) { const m = (n - 1) % 26; t = String.fromCharCode(65 + m) + t; n = Math.floor((n - 1) / 26); } return t; };
    const vuote = righeCentriVuote(A, B);
    const righe = RIGHE_CENTRI.filter((r) => !vuote.has(r.id));
    const ult = Math.max(0, Math.min(isNum(fino) ? fino : A.mesi.length - 1, A.mesi.length - 1));
    const grigio = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8E8E8' } };
    const bordo = { top: { style: 'thin', color: { argb: 'FFBFBFBF' } }, bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } }, left: { style: 'thin', color: { argb: 'FFBFBFBF' } }, right: { style: 'thin', color: { argb: 'FFBFBFBF' } } };
    const meseUp = (ym) => (ym ? meseNome(ym).toUpperCase() : '');
    // i mesi vanno dal più recente, a sinistra, indietro fino al primo dell'esercizio; il progressivo è alla data di fine mese
    const et = (tipo, ym) => (tipo === 'progressivo' ? fmtData(fineMese(ym)) : meseUp(ym));
    [['progressivo', 'Progressivo', 'SALDI PROGRESSIVI'], ['mensile', 'Mensile', 'VALORI DEL MESE']].forEach(([tipo, nome, sotto]) => {
      const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', xSplit: 1, ySplit: 5, showGridLines: false }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
      ws.getColumn(1).width = 52;
      ws.getCell('A1').value = 'BILANCIO PER CENTRI DI PROFITTO - ' + sotto;
      ws.getCell('A1').font = { bold: true, size: 13 };
      ws.getCell('A2').value = (intest ? intest + ' - ' : '') + 'Esercizio ' + A.es + (soloMesi ? '' : B ? ', confronto con l’esercizio ' + B.es : ' (esercizio precedente non disponibile)');
      if (soloMesi) {
        // una colonna per mese, dal più recente a sinistra
        for (let i = 0; i <= ult; i++) {
          const c = 2 + (ult - i);
          ws.getColumn(c).width = 13.5;
          const h = ws.getCell(col(c - 1) + '4');
          h.value = et(tipo, A.mesi[i]);
          h.font = { bold: true }; h.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; h.fill = grigio; h.border = bordo;
        }
        ws.getRow(4).height = 30;
      }
      // sette colonne per mese, con il confronto (senza «soloMesi»)
      const ultBlocchi = soloMesi ? -1 : ult;
      for (let i = 0; i <= ultBlocchi; i++) {
        const c0 = 1 + 7 * (ult - i);
        for (let k = 0; k < 7; k++) ws.getColumn(c0 + 1 + k).width = k === 3 || k === 6 ? 8.5 : 12.5;
        const etMp = i > 0 ? et(tipo, A.mesi[i - 1]) : 'MESE PRECEDENTE';
        const etEp = B && B.mesi[i] ? et(tipo, B.mesi[i]) : 'ESERCIZIO PRECEDENTE';
        ws.mergeCells(col(c0) + '4:' + col(c0 + 6) + '4');
        const h = ws.getCell(col(c0) + '4');
        h.value = et(tipo, A.mesi[i]);
        h.font = { bold: true }; h.alignment = { horizontal: 'center' }; h.fill = grigio; h.border = bordo;
        [A.es, etMp, 'SCOST. €', 'SCOST. %', B ? etEp + ' (' + B.es + ')' : etEp, 'SCOST. €', 'SCOST. %'].forEach((t, k) => {
          const x = ws.getCell(col(c0 + k) + '5');
          x.value = k === 0 ? 'ESERCIZIO ' + A.es : t;
          x.font = { bold: true, size: 8 }; x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; x.fill = grigio; x.border = bordo;
        });
      }
      ws.getRow(5).height = 30;
      ws.getCell('A4').value = 'VOCE'; ws.getCell('A4').font = { bold: true };
      const prospetti = [];
      for (let i = 0; i <= ult; i++) prospetti.push(prospettoCentri(A, B, tipo, i, oggi));
      righe.forEach((r, n) => {
        const rr = 6 + n;
        const a = ws.getCell('A' + rr);
        a.value = r.label;
        const bold = r.tipo === 'sub' || r.tipo === 'tot' || r.tipo === 'sez';
        a.font = { bold, italic: r.tipo === 'dicui', size: r.tipo === 'sez' ? 9 : 10, color: r.tipo === 'sez' ? { argb: 'FF595959' } : undefined };
        if (r.tipo === 'dicui') a.alignment = { indent: 2 };
        if (r.tipo === 'sez') return;
        if (soloMesi) {
          for (let i = 0; i <= ult; i++) {
            const x = prospetti[i].find((y) => y.id === r.id);
            const cell = ws.getCell(col(1 + (ult - i)) + rr);
            cell.value = x.cur; cell.numFmt = NF;
            if (bold) cell.font = { bold: true };
            if (r.tipo === 'dicui') cell.font = { italic: true };
            if (r.tipo === 'tot') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } };
          }
          return;
        }
        for (let i = 0; i <= ult; i++) {
          const x = prospetti[i].find((y) => y.id === r.id);
          const c0 = 1 + 7 * (ult - i);
          const C = (k) => col(c0 + k) + rr;
          const metti = (k, v, f) => { const cell = ws.getCell(C(k)); cell.value = v; cell.numFmt = f; if (bold) cell.font = { bold: true }; if (r.tipo === 'tot') cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F2F2' } }; };
          metti(0, x.cur, NF);
          metti(1, x.mp, NF);
          const nd = r.costo ? NFC : NF, pd = r.costo ? PFC : PF;
          metti(2, x.mp === null ? null : { formula: C(0) + '-' + C(1), result: x.d1 }, nd);
          metti(3, x.mp === null ? null : { formula: 'IF(' + C(1) + '=0,"",(' + C(0) + '-' + C(1) + ')/ABS(' + C(1) + '))', result: x.p1 === null ? '' : x.p1 }, pd);
          if (r.centro && B && B.info && B.info.presenti && B.info.presenti[r.centro] === false) { metti(4, '—', NF); ws.getCell(C(4)).alignment = { horizontal: 'right' }; } else metti(4, x.ep, NF);
          metti(5, x.ep === null || x.cur === null ? null : { formula: C(0) + '-' + C(4), result: x.d2 }, nd);
          metti(6, x.ep === null || x.cur === null ? null : { formula: 'IF(' + C(4) + '=0,"",(' + C(0) + '-' + C(4) + ')/ABS(' + C(4) + '))', result: x.p2 === null ? '' : x.p2 }, pd);
        }
      });
    });
    const wc = wb.addWorksheet('Criteri', { views: [{ showGridLines: false }] });
    wc.getColumn(1).width = 120;
    wc.getCell('A1').value = 'CRITERI DEL BILANCIO PER CENTRI DI PROFITTO'; wc.getCell('A1').font = { bold: true };
    CRITERI_CENTRI.forEach((t, k) => { const c = wc.getCell('A' + (3 + k)); c.value = t; c.alignment = { wrapText: true, vertical: 'top' }; });
    const info = (D, n) => { if (!D) return; const c = wc.getCell('A' + n); c.value = 'Esercizio ' + D.es + ': ' + fonteCentri(D); c.alignment = { wrapText: true }; };
    info(A, 4 + CRITERI_CENTRI.length); info(B, 5 + CRITERI_CENTRI.length);
    return wb;
  }
  // da dove vengono le quote del basket e di Acqui in un esercizio (per le note)
  // settori (basket, Acqui Terme) che c'erano nell'esercizio, per i testi: «del basket e di Acqui Terme» o «del basket»
  function settoriCentri(D) {
    const p = (D && D.info && D.info.presenti) || {};
    const s = [];
    if (p.bk !== false) s.push('basket');
    if (p.aq !== false) s.push('Acqui Terme');
    return s;
  }
  function fonteCentri(D) {
    const i = D.info || {};
    const s = settoriCentri(D);
    const di = s.length ? 'del ' + s[0] + (s[1] ? ' e di ' + s[1] : '') : '';
    const q = !s.length ? 'né basket né Acqui Terme: tutto a Kung Fu Alessandria'
      : i.conApp ? 'quote ' + di + ' con i pagamenti dell’app Registro pagamenti' : i.conCorsi ? 'quote ' + di + ' con i corsi dei soci' : 'senza i dati dell’app né i corsi dei soci: le quote vanno tutte a Kung Fu Alessandria, tranne le operazioni segnate';
    const assenti = CENTRI.filter((x) => x.settore && i.presenti && i.presenti[x.k] === false).map((x) => x.nome);
    return q + (assenti.length ? '; ' + assenti.join(' e ') + (assenti.length === 1 ? ' non c’era' : ' non c’erano') : '') + '; ' +
      (i.segnate ? i.segnate + (i.segnate === 1 ? ' operazione segnata' : ' operazioni segnate') + ' come di competenza ' + (di || 'di un settore') + '.' : 'nessuna operazione segnata a mano.');
  }
  // la cassa basket in Excel, con l'impaginazione del file «Registro cassa TAO BASKET»
  function cassaBasketWorkbook(ExcelJS, s, CB) {
    const T = SETTORI[CB.settore] || SETTORI.basket;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    wb.calcProperties = { fullCalcOnLoad: true };
    const ws = wb.addWorksheet(String(s.es || 'Cassa basket').slice(0, 31), { views: [{ state: 'frozen', ySplit: 7 }] });
    larghezze(ws, 'Cassa basket');
    const ba = (o) => ({ name: 'Book Antiqua', size: 10, ...(o || {}) });
    const ar = (o) => ({ name: 'Arial', size: 10, ...(o || {}) });
    const thin = { style: 'thin' }, med = { style: 'medium' };
    const pienoC = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
    const set = (addr, v, o) => { const c = ws.getCell(addr); c.value = v; Object.assign(c, o || {}); return c; };
    ws.mergeCells('A1:I1'); ws.mergeCells('A2:I2'); ws.mergeCells('A4:C4'); ws.mergeCells('E4:F4');
    set('A1', T.titolo, { font: ba({ size: T.titolo.length > 24 ? 20 : 24 }), alignment: { horizontal: 'center', vertical: 'middle' } });
    set('A2', 'ESERCIZIO SOCIALE ' + s.es, { font: ba({ size: 20 }), alignment: { horizontal: 'center', vertical: 'middle' } });
    ws.getRow(1).height = 31.2; ws.getRow(2).height = 25.2; ws.getRow(4).height = 25.2; ws.getRow(6).height = 27;
    const n = CB.righe.length, ult = Math.max(7, 7 + n);
    set('A4', 'FONDO DISPONIBILE', { font: ar({ size: 20, bold: true }), alignment: { horizontal: 'right', vertical: 'middle' } });
    set('E4', { formula: 'K5-L5', result: CB.fondo }, { font: ar({ size: 20, bold: true }), numFmt: '#,##0.00', alignment: { horizontal: 'right', vertical: 'middle' } });
    ['A', 'B', 'C', 'D', 'E', 'F'].forEach((c) => { ws.getCell(c + '4').border = { bottom: med }; });
    set('K4', 'SALDO CASSA', { font: ar(), fill: pienoC('FF92D050'), alignment: { horizontal: 'center' } });
    set('L4', 'TRATTENUTA', { font: ar(), fill: pienoC('FFFF0000'), alignment: { horizontal: 'center' } });
    set('K5', { formula: 'F' + ult + '+I' + ult + '+J7', result: CB.saldo }, { font: ar(), fill: pienoC('FF92D050'), numFmt: ACC, alignment: { horizontal: 'center' } });
    set('L5', { formula: '(SUM(D8:D' + ult + ')+SUM(G8:G' + ult + '))*' + CB.perc + '%', result: CB.trattenuta }, { font: ar(), fill: pienoC('FFFF0000'), numFmt: ACC, alignment: { horizontal: 'center' } });
    if (CB.nPresso) {
      set('K7', 'PRESSO ALLENATORI', { font: ar({ bold: true, color: { argb: 'FFC00000' } }), alignment: { horizontal: 'center' } });
      set('K8', CB.presso, { font: ar({ bold: true, color: { argb: 'FFC00000' } }), numFmt: ACC, alignment: { horizontal: 'center' } });
      set('K9', 'celle in rosso: contanti non ancora in cassa', { font: ar({ size: 8, italic: true, color: { argb: 'FFC00000' } }) });
    }
    const intest = ['N. operazione', 'Data', 'Operazione', 'Entrate            Cassa', 'Uscite    Cassa', 'Saldo Finale Cassa', 'Entrate Diverse', 'Uscite   Diverse', 'Saldo Finale Diverse'];
    intest.forEach((t, i) => {
      const c = ws.getRow(6).getCell(i + 1);
      c.value = t; c.font = ar({ bold: true }); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      c.border = { left: i === 3 ? med : (i === 6 ? undefined : thin), right: (i === 5 || i === 8) ? med : (i === 2 ? undefined : thin), top: med, bottom: i === 5 ? med : undefined };
    });
    set('J6', 'BLACK OPS', { font: ar() });
    set('J7', { formula: 'SUM(J8:J' + Math.max(ult, 41) + ')', result: 0 }, { font: ar() });
    const riga = (r, vals, fC, fD, top) => {
      const x = ws.getRow(r);
      x.height = 15;
      for (let c = 1; c <= 9; c++) {
        const cell = x.getCell(c);
        cell.font = ba();
        cell.border = { left: (c === 1 || c === 4) ? med : thin, right: (c === 6 || c === 9) ? med : (c === 3 ? undefined : thin), top: top ? med : thin, bottom: thin };
        if (c === 1) cell.alignment = { horizontal: 'right' };
        if (c === 2) { cell.alignment = { horizontal: 'center' }; cell.numFmt = DATEF; }
        if (c === 3) cell.alignment = { horizontal: 'left' };
        if (c >= 4) { cell.numFmt = ACC; cell.alignment = { horizontal: 'right' }; }
      }
      vals.forEach((v, i) => { if (v !== undefined && v !== null && v !== 0) x.getCell(i + 1).value = v; });
      x.getCell(6).value = fC; x.getCell(9).value = fD;
    };
    riga(7, [null, null, 'SALDO INIZIALE'], CB.ini.cassa, CB.ini.diverse, true);
    ws.getCell('C7').fill = pienoC('FFFFFF00'); ws.getCell('F7').fill = pienoC('FFFFFF00');
    CB.righe.forEach((x, i) => {
      const r = 8 + i;
      riga(r, [x.n, toDate(x.data), x.desc, x.ec, x.uc, undefined, x.ed, x.ud],
        { formula: 'F' + (r - 1) + '+D' + r + '-E' + r, result: x.sc }, { formula: 'I' + (r - 1) + '+G' + r + '-H' + r, result: x.sd });
      if (x.daConsegnare && x.ec) ws.getCell('D' + r).fill = pienoC('FFFF0000');
    });
    ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printArea: 'A$1:L$' + ult, printTitlesRow: '6:6', horizontalCentered: true, margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } };
    return wb;
  }
  // il file «Registro cassa TAO BASKET»: saldi iniziali, percentuale della trattenuta e righe (con le celle rosse dei contanti presso gli allenatori)
  function leggiCassaBasket(wb) {
    const ws = (wb.worksheets || []).find((w) => /^saldo iniziale$/i.test(testoCella(w.getCell('C7'))) || /operazione/i.test(testoCella(w.getCell('C6')))) || wb.worksheets[0];
    if (!ws) throw new Error('Il file non contiene fogli.');
    // la riga con «SALDO INIZIALE» e le intestazioni
    let rIni = 0;
    for (let r = 1; r <= Math.min(ws.rowCount, 30) && !rIni; r++) if (/^saldo iniziale$/i.test(testoCella(ws.getCell(r, 3)))) rIni = r;
    if (!rIni || !/operazione/i.test(testoCella(ws.getCell(rIni - 1, 3)))) throw new Error('Non è il registro della cassa basket: manca la riga «SALDO INIZIALE» sotto le intestazioni.');
    const numero = (c) => { const v = valoreCella(c); return typeof v === 'number' && isFinite(v) ? r2(v) : (typeof v === 'string' && parseImporto(v) !== null ? parseImporto(v) : null); };
    let perc = null;
    for (let r = 1; r < rIni && perc === null; r++) for (let c = 1; c <= 16 && perc === null; c++) {
      const v = ws.getCell(r, c).value;
      const f = v && typeof v === 'object' && v.formula ? String(v.formula) : '';
      const m = /\*\s*(\d+(?:[.,]\d+)?)\s*%/.exec(f);
      if (m) perc = Number(m[1].replace(',', '.'));
    }
    const out = { foglio: ws.name, saldoCassa: numero(ws.getCell(rIni, 6)) || 0, saldoDiverse: numero(ws.getCell(rIni, 9)) || 0, trattenuta: perc, righe: [] };
    for (let r = rIni + 1; r <= ws.rowCount; r++) {
      const d = valoreCella(ws.getCell(r, 2));
      const desc = testoCella(ws.getCell(r, 3));
      const v = { ec: numero(ws.getCell(r, 4)), uc: numero(ws.getCell(r, 5)), ed: numero(ws.getCell(r, 7)), ud: numero(ws.getCell(r, 8)) };
      if (!desc && !v.ec && !v.uc && !v.ed && !v.ud) continue;
      if (!v.ec && !v.uc && !v.ed && !v.ud) continue;
      out.righe.push({ r, n: numero(ws.getCell(r, 1)), data: d instanceof Date ? isoUTC(d) : null, desc, ...v, rosso: rosso(coloreCella(ws.getCell(r, 4))) || rosso(coloreCella(ws.getCell(r, 7))) });
    }
    return out;
  }
  // abbina le righe del registro basket alle operazioni del Libro Giornale
  //  - uscite: diventano op.basket = { importo } (la parte della spesa a carico del basket)
  //  - celle rosse: contanti ancora presso l'allenatore (op.daConsegnare)
  //  - entrate: solo confronto con il calcolo (le quote seguono l'app e la regola del 50%)
  const PAROLE_VUOTE = new Set(['quota', 'quote', 'assoc', 'associativa', 'part', 'att', 'sport', 'socio', 'soci', 'per', 'del', 'della', 'dei', 'con', 'pagamento', 'cassa', 'banca', 'alessandria']);
  // parole significative; le iniziali si legano alla parola precedente («Bianchi P.» → bianchi, bianchi_p)
  const parole = (t) => {
    const w = String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
    const out = new Set();
    w.forEach((x, i) => {
      if (x.length >= 3 && !PAROLE_VUOTE.has(x) && !/^\d+$/.test(x)) out.add(x);
      else if (x.length === 1 && /[a-z]/.test(x) && i > 0 && w[i - 1].length >= 3 && !PAROLE_VUOTE.has(w[i - 1])) out.add(w[i - 1] + '_' + x);
    });
    return out;
  };
  function somiglianza(a, b) {
    const A = parole(a), B = parole(b);
    if (!A.size || !B.size) return 0;
    let n = 0; A.forEach((w) => { if (B.has(w)) n++; });
    return n / Math.min(A.size, B.size);
  }
  const giorni = (a, b) => (a && b ? Math.round((Date.parse(a) - Date.parse(b)) / 86400000) : 999);
  function abbinaCassaBasket(T, s, K, opz) {
    const CB = cassaBasket(s, K, opz);
    const perOp = new Map(CB.righe.map((x) => [x.op.id, x]));
    const usati = new Set();
    const out = { uscite: [], rosse: [], entrate: [], nonTrovate: [], uguali: 0 };
    const scegli = (t, imp, filtro) => {
      let best = null;
      K.cassa.rows.forEach((cr) => {
        if (usati.has(cr.op.id) || !filtro(cr)) return;
        const dd = Math.abs(giorni(cr.op.data, t.data));
        if (dd > 10) return;
        const sim = somiglianza(t.desc, cr.desc + ' ' + (cr.op.righe || []).map((r) => r.desc).join(' '));
        const tot = filtro.tot(cr);
        const esatto = Math.abs(tot - imp) < 0.005;
        if (!(sim > 0 || (esatto && dd === 0))) return;
        if (dd > 3 && sim < 0.5) return;
        const p = sim * 10 - dd + (esatto ? 3 : 0) + (dd === 0 ? 2 : 0) + (perOp.has(cr.op.id) ? 1 : 0);
        if (!best || p > best.p) best = { cr, p, sim, dd };
      });
      return best;
    };
    T.righe.forEach((t) => {
      const uscita = r2((t.uc || 0) + (t.ud || 0)), entrata = r2((t.ec || 0) + (t.ed || 0));
      if (uscita > 0 && !(entrata > 0)) {
        const f = (cr) => r2(cr.cu + cr.bu) >= uscita - 0.005; f.tot = (cr) => r2(cr.cu + cr.bu);
        const b = scegli(t, uscita, f);
        if (!b) { out.nonTrovate.push({ t, verso: 'u', importo: uscita }); return; }
        usati.add(b.cr.op.id);
        const ora = perOp.get(b.cr.op.id);
        const giaUguale = ora && Math.abs(r2(ora.uc + ora.ud) - uscita) < 0.005;
        if (giaUguale) { out.uguali++; return; }
        out.uscite.push({ t, op: b.cr.op, cr: b.cr, importo: uscita, totale: r2(b.cr.cu + b.cr.bu), prima: ora ? r2(ora.uc + ora.ud) : 0 });
        return;
      }
      if (!(entrata > 0)) return;
      const f = (cr) => r2(cr.ce + cr.be) > 0; f.tot = (cr) => { const x = perOp.get(cr.op.id); return x ? r2(x.ec + x.ed) : r2(cr.ce + cr.be); };
      const b = scegli(t, entrata, f);
      if (!b) { out.nonTrovate.push({ t, verso: 'e', importo: entrata }); return; }
      usati.add(b.cr.op.id);
      const ora = perOp.get(b.cr.op.id);
      const calc = ora ? r2(ora.ec + ora.ed) : 0;
      if (Math.abs(calc - entrata) >= 0.005) out.entrate.push({ t, op: b.cr.op, importo: entrata, calcolato: calc, dettagli: ora ? ora.dettagli : [], data: b.dd ? b.cr.op.data : null });
      else out.uguali++;
      if (t.rosso && b.cr.ce > 0 && !b.cr.op.daConsegnare && !b.cr.op.consegnatoIl) out.rosse.push({ t, op: b.cr.op, importo: b.cr.ce });
    });
    // operazioni che il calcolo mette nella cassa basket ma che nel registro basket non ci sono
    out.soloNoi = CB.righe.filter((x) => !usati.has(x.op.id)).map((x) => ({ op: x.op, desc: x.desc, importo: r2(x.ec + x.ed + x.uc + x.ud), verso: x.ec + x.ed > 0 ? 'e' : 'u', dettagli: x.dettagli }));
    return out;
  }

  // ---------------------------------------------------------------- quote da versare (cruscotto)
  // Quote ancora da versare secondo il registro pagamenti (app o file Excel) alla data «oggi»:
  //  - iscrizione: una per socio, se non è pagata e non è grigia (da non incassare) in nessuno dei suoi corsi;
  //  - mesi: per ogni corso, i mesi fino a quello in corso compreso che non sono pagati né grigi;
  //  - le quote registrate nel Libro Giornale senza passare dall'app contano come pagate: per chi frequenta un
  //    solo corso basta il mese; per chi ne frequenta più d'uno l'importo del mese copre prima i corsi pagati
  //    nel registro, poi gli altri.
  // opz: { oggi, nomi: {chiave registro: nome in contabilità}, quoteCorsi: {corso: quota} }
  function quoteDaVersare(L, s, sortedOps, opz) {
    const o = opz || {};
    const oggi = o.oggi || oggiISO();
    const ora = oggi.slice(0, 7);
    const mesi = mesiEsercizio(s);
    const par = s.par || {};
    const qAss = isNum(par.quotaAssoc) ? Number(par.quotaAssoc) : 25;
    const fogli = new Map(((L && L.fogli) || []).map((f) => [f.nome, f]));
    const salvate = new Map(((s.registro && s.registro.quote) || []).map((q) => [q.f, q.q]));
    const quotaFoglio = (f) => {
      const q = o.quoteCorsi && o.quoteCorsi[f];
      if (isNum(q)) return Number(q);
      const fo = fogli.get(f);
      if (fo && isNum(fo.quota)) return Number(fo.quota);
      if (isNum(salvate.get(f))) return Number(salvate.get(f));
      return num(par.quotaMese) || 25;
    };
    const fineCorso = (f) => { const fo = fogli.get(f); return fo && fo.ultimoMese ? fo.ultimoMese : mesi[mesi.length - 1]; };
    const { soci } = sortedOps ? indiceQuote(sortedOps, s) : { soci: new Map() };
    if (o.gruppi) unisciQuote(soci, o.gruppi); // nomi dello stesso socio del libro
    const persone = new Map();
    const pers = (nomeReg) => {
      const k = normNome(nomeReg);
      if (!persone.has(k)) persone.set(k, { key: k, nomeReg: clean(nomeReg), isc: [], pagati: new Set(), assocPagata: false, nome: (o.nomi && o.nomi[k]) || '' });
      return persone.get(k);
    };
    ((L && L.righe) || []).forEach((r) => { if (r.nomeReg && r.foglio) pers(r.nomeReg).isc.push(r); });
    ((L && L.pagamenti) || []).concat((L && L.saltati) || []).forEach((p) => {
      if (!p.nomeReg) return;
      const x = pers(p.nomeReg);
      if (p.voce === 'assoc') x.assocPagata = true; else if (p.mese) x.pagati.add(p.foglio + '|' + p.mese);
    });
    const out = [], contabili = [];
    // soci esclusi dall'associazione: le loro quote non pagate non si segnalano più
    const escl = esclusiEsercizio(s);
    const esclN = new Set(escl.map((y) => chiaveSocio(y.n)));
    const ordinate = (n) => normNome(n).split(' ').filter(Boolean).sort().join(' ');
    const esclR = new Set(escl.reduce((a, y) => a.concat(Array.isArray(y.reg) ? y.reg : []), []).map(ordinate));
    persone.forEach((x) => {
      if (!x.isc.length) return;
      const escluso = esclR.has(ordinate(x.nomeReg)) || (x.nome && esclN.has(chiaveSocio(x.nome)));
      const so = x.nome ? soci.get(chiaveSocio(x.nome)) : null;
      const quota = (r) => (isNum(r.quota) ? Number(r.quota) : quotaFoglio(r.foglio));
      const corsiSocio = Array.from(new Set(x.isc.map((r) => r.foglio)));
      const voci = [];
      if (!x.assocPagata && !x.isc.some((r) => r.assoc) && !(so && so.assoc.length)) voci.push({ voce: 'assoc', foglio: null, mese: null, importo: qAss });
      mesi.forEach((ym) => {
        const corsi = x.isc.filter((r) => ym <= fineCorso(r.foglio) && !(r.mesi || []).includes(ym));
        if (!corsi.length) return;
        const pagatiReg = corsi.filter((r) => x.pagati.has(r.foglio + '|' + ym));
        let aperti = corsi.filter((r) => !x.pagati.has(r.foglio + '|' + ym));
        if (!aperti.length) return;
        const vg = so ? so.mesi.get(ym) : null;
        if (vg && vg.length) {
          // quota registrata solo in contabilità: per il prospetto dei ricavi netti conta come incassata
          if (corsiSocio.length === 1 || vg.some((v) => !isNum(v.perMese))) {
            if (aperti.length === 1) { const tot = vg.every((v) => isNum(v.perMese)) ? r2(vg.reduce((t, v) => t + v.perMese, 0)) : quota(aperti[0]); contabili.push({ foglio: aperti[0].foglio, mese: ym, importo: tot }); }
            else aperti.forEach((r) => contabili.push({ foglio: r.foglio, mese: ym, importo: quota(r) }));
            return;
          }
          let copre = r2(vg.reduce((t, v) => t + v.perMese, 0) - pagatiReg.reduce((t, r) => t + quota(r), 0));
          aperti = aperti.filter((r) => { if (copre >= quota(r) - 0.004) { copre = r2(copre - quota(r)); contabili.push({ foglio: r.foglio, mese: ym, importo: quota(r) }); return false; } return true; });
        }
        if (ym <= ora) aperti.forEach((r) => voci.push({ voce: 'mese', foglio: r.foglio, mese: ym, importo: quota(r), corrente: ym === ora }));
      });
      if (!voci.length || escluso) return;
      out.push({ key: x.key, nomeReg: x.nomeReg, nome: x.nome, corsi: corsiSocio, voci, totale: r2(voci.reduce((t, v) => t + v.importo, 0)) });
    });
    out.sort((a, b) => a.nomeReg.localeCompare(b.nomeReg, 'it'));
    const tot = r2(out.reduce((t, x) => t + x.totale, 0));
    const corrente = r2(out.reduce((t, x) => t + x.voci.filter((v) => v.corrente).reduce((u, v) => u + v.importo, 0), 0));
    return { soci: out, totale: tot, meseCorrente: corrente, scadute: r2(tot - corrente), ora, oggi, contabili };
  }
  // copia ridotta del registro (corsi, iscrizioni, pagamenti), salvata nelle impostazioni: il cruscotto
  // mostra le quote da versare anche quando l'app non è raggiungibile
  function copiaRegistro(L, A) {
    const qc = (A && A.quoteCorsi) || {};
    const pag = new Map();
    (L.pagamenti || []).concat(L.saltati || []).forEach((p) => {
      if (!p.nomeReg) return;
      const k = clean(p.nomeReg);
      if (!pag.has(k)) pag.set(k, { n: k, a: false, m: [] });
      const x = pag.get(k);
      if (p.voce === 'assoc') x.a = true; else if (p.mese && !x.m.includes(p.foglio + '|' + p.mese)) x.m.push(p.foglio + '|' + p.mese);
    });
    return {
      incassi: incassiCorsi(L, null, Object.keys(qc).reduce((o, k) => { if (qc[k] && isNum(qc[k].valore)) o[k] = Number(qc[k].valore); return o; }, {})), // per il prospetto dei ricavi netti, quando l'app non è raggiungibile
      fogli: (L.fogli || []).map((f) => ({ nome: f.nome, ultimoMese: f.ultimoMese || null, quota: qc[f.nome] && isNum(qc[f.nome].valore) ? Number(qc[f.nome].valore) : (isNum(f.quota) ? Number(f.quota) : null) })),
      righe: (L.righe || []).filter((r) => r.nomeReg).map((r) => ({ foglio: r.foglio, nomeReg: clean(r.nomeReg), assoc: !!r.assoc, mesi: (r.mesi || []).slice(), quota: isNum(r.quota) ? Number(r.quota) : null })),
      pagati: Array.from(pag.values()).map((x) => ({ ...x, m: x.m.sort() })),
      nomi: (A && A.nomiReg) || {},
      ...(Array.isArray(L.inattivi) ? { inattivi: L.inattivi.slice().sort() } : {}) // solo se il registro viene dall'app
    };
  }
  function letturaDaCopia(c) {
    const pagamenti = [];
    ((c && c.pagati) || []).forEach((x) => {
      if (x.a) pagamenti.push({ nomeReg: x.n, voce: 'assoc', foglio: null, mese: null });
      (x.m || []).forEach((k) => { const i = k.lastIndexOf('|'); pagamenti.push({ nomeReg: x.n, voce: 'mese', foglio: k.slice(0, i), mese: k.slice(i + 1) }); });
    });
    const quoteCorsi = {};
    ((c && c.fogli) || []).forEach((f) => { if (isNum(f.quota)) quoteCorsi[f.nome] = Number(f.quota); });
    return { L: { fogli: (c && c.fogli) || [], righe: (c && c.righe) || [], pagamenti, saltati: [], ...(c && Array.isArray(c.inattivi) ? { inattivi: c.inattivi } : {}) }, nomi: (c && c.nomi) || {}, quoteCorsi };
  }
  // ---------------------------------------------------------------- Registro nazionale (RAS)
  // Elenco dei tesserati della società nel Registro nazionale delle attività sportive dilettantistiche, stampato
  // in PDF dal portale (o copiato dalla pagina): «184307118 UISP MARIO ROSSI (RSSMRA80A01A182X) Atleta Praticante».
  const QUAL_RAS = [[/^atlet/i, 'Atleta'], [/^dirig/i, 'Dirigente'], [/^tecnic/i, 'Tecnico'], [/^istrut/i, 'Istruttore'], [/^allenat/i, 'Allenatore'], [/^giudic|^arbitr/i, 'Giudice/arbitro'], [/^medic/i, 'Medico']];
  function leggiRAS(testo) {
    const t = String(testo || '').replace(/\s+/g, ' '); // \s comprende lo spazio non divisibile
    const re = /(\d{6,12}) ([A-Z][A-Z.]{1,11}) ([^()]{2,100}?) ?\( ?([A-Za-z0-9]{16}) ?\)(?: (\S+))?/g;
    const out = [], visti = new Set();
    let m;
    while ((m = re.exec(t))) {
      const nome = clean(m[3].replace(/^[^A-Za-zÀ-ÿ']+/, ''));
      const cf = m[4].toUpperCase();
      const q = QUAL_RAS.find(([r]) => r.test(m[5] || ''));
      const k = m[1] + '|' + cf;
      if (visti.has(k)) continue; // la stessa riga in due file
      visti.add(k);
      out.push({ id: m[1], ente: m[2].replace(/\./g, ''), nome, cf, qual: q ? q[1] : '' });
    }
    return out;
  }
  // confronto con il libro soci (situazioneLibro): per ogni socio, tesserato nel libro e presente nel registro
  const ESITI_RAS = {
    ok: ['Nel registro', 'ok'], manca: ['Tesserato, non nel registro', 'err'], 'altro-ente': ['Nel registro con un altro ente', 'warn'],
    'da-segnare': ['Nel registro, non segnato tesserato', 'warn'], 'cf-diverso': ['Codice fiscale diverso', 'warn'],
    recesso: ['Nel registro, con data di recesso', 'muted'], 'fuori-libro': ['Nel registro, non nel libro soci', 'warn']
  };
  function confrontaRAS(sit, voci) {
    const parole = (n) => normNome(n).split(' ').filter(Boolean).sort().join(' ');
    const perCF = new Map(), perNome = new Map();
    voci.forEach((v) => {
      if (!perCF.has(v.cf)) perCF.set(v.cf, []);
      perCF.get(v.cf).push(v);
      const k = parole(v.nome);
      if (!perNome.has(k)) perNome.set(k, []);
      perNome.get(k).push(v);
    });
    const usate = new Set();
    const righe = [];
    // prima i soci attivi, poi quelli con recesso (una persona rientrata ha due righe nel libro)
    const lista = sit.filter((x) => !x.inAttesa).slice().sort((a, b) => (a.attivo ? 0 : 1) - (b.attivo ? 0 : 1));
    lista.forEach((x) => {
      const cf = clean(x.e.cf || '').toUpperCase();
      let v = cf && perCF.get(cf) ? perCF.get(cf).filter((y) => !usate.has(y)) : [];
      let cfDiverso = null;
      if (!v.length) {
        const pn = perNome.get(parole(x.nominativo));
        const libere = pn ? pn.filter((y) => !usate.has(y)) : [];
        if (libere.length && (!cf || libere.every((y) => y.cf !== cf))) { v = libere; if (cf) cfDiverso = libere[0].cf; }
      }
      if (!x.attivo) {
        if (v.length) { v.forEach((y) => usate.add(y)); righe.push({ x, enti: [], ras: v, esito: 'recesso', nota: 'Nel libro ha la data di recesso ' + fmtData(x.e.dataRecesso) + '.' }); }
        return;
      }
      v.forEach((y) => usate.add(y));
      const tesserati = x.enti.filter((en) => x.tess[en]);
      if (!tesserati.length && !v.length) return; // né tesserato né nel registro: non serve confrontarlo
      const enti = x.enti.map((en) => {
        const r = v.filter((y) => y.ente === en);
        const tess = !!x.tess[en];
        const esito = tess ? (r.length ? 'ok' : v.length ? 'altro-ente' : 'manca') : (r.length ? 'da-segnare' : null);
        return { ente: en, tess, ras: r, esito };
      });
      // nel registro con un ente che, dai corsi, il socio non avrebbe
      const extra = v.filter((y) => !x.enti.includes(y.ente));
      const ordine = ['manca', 'altro-ente', 'da-segnare', 'ok'];
      let esito = ordine.find((k) => enti.some((e) => e.esito === k)) || 'ok';
      const note = [];
      enti.forEach((e) => {
        if (e.esito === 'manca') note.push('Segnato tesserato ' + e.ente + ', ma nel registro non c’è.');
        if (e.esito === 'altro-ente') note.push('Segnato tesserato ' + e.ente + ', nel registro c’è con ' + v.map((y) => y.ente).filter((a, i, l) => l.indexOf(a) === i).join(' e ') + '.');
        if (e.esito === 'da-segnare') note.push('Nel registro con ' + e.ente + ': nel libro non è segnato tesserato ' + e.ente + '.');
      });
      if (extra.length && !enti.some((e) => e.esito === 'altro-ente')) note.push('Nel registro anche con ' + extra.map((y) => y.ente).filter((a, i, l) => l.indexOf(a) === i).join(' e ') + '.');
      if (cfDiverso) { note.unshift('Trovato per nome: nel registro il codice fiscale è ' + cfDiverso + ', nel libro ' + (cf || 'manca') + '.'); if (esito === 'ok') esito = 'cf-diverso'; }
      righe.push({ x, enti, ras: v, esito, nota: note.join(' ') });
    });
    // nel registro, ma non nel libro soci
    const fuori = new Map();
    voci.filter((y) => !usate.has(y)).forEach((y) => { if (!fuori.has(y.cf)) fuori.set(y.cf, []); fuori.get(y.cf).push(y); });
    fuori.forEach((v) => righe.push({ x: null, enti: [], ras: v, esito: 'fuori-libro', nota: v.some((y) => y.qual && y.qual !== 'Atleta') ? 'Nel registro come ' + v.map((y) => y.qual || 'tesserato').filter((a, i, l) => l.indexOf(a) === i).join(' e ').toLowerCase() + '.' : '' }));
    const n = (k) => righe.filter((r) => r.esito === k).length;
    const tessLibro = { UISP: 0, FIP: 0 }, tessOk = { UISP: 0, FIP: 0 };
    righe.forEach((r) => r.enti.forEach((e) => { if (e.tess) { tessLibro[e.ente] = (tessLibro[e.ente] || 0) + 1; if (e.esito === 'ok') tessOk[e.ente] = (tessOk[e.ente] || 0) + 1; } }));
    return {
      righe, voci: voci.length, persone: new Set(voci.map((v) => v.cf)).size,
      perEnte: voci.reduce((o, v) => { o[v.ente] = (o[v.ente] || 0) + 1; return o; }, {}),
      tessLibro, tessOk, n: { ok: n('ok'), manca: n('manca'), altro: n('altro-ente'), daSegnare: n('da-segnare'), cf: n('cf-diverso'), recesso: n('recesso'), fuori: n('fuori-libro') }
    };
  }
  function rasWorkbook(ExcelJS, s, V, info) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Registro nazionale');
    ws.columns = [{ width: 8 }, { width: 30 }, { width: 19 }, { width: 18 }, { width: 16 }, { width: 34 }, { width: 30 }, { width: 50 }];
    ws.getCell('A1').value = 'Verifica dei tesserati nel Registro nazionale delle attività sportive dilettantistiche';
    ws.getCell('A1').font = { bold: true, size: 13 };
    ws.getCell('A2').value = 'Anno sportivo ' + s.es + (info ? ' · ' + info : '') + ' · ' + V.voci + ' righe del registro, ' + V.persone + ' persone';
    const h = ws.getRow(4);
    ['N.', 'Socio', 'Codice fiscale', 'Corsi', 'Tesserato nel libro', 'Nel registro', 'Esito', 'Nota'].forEach((t, i) => { h.getCell(i + 1).value = t; h.getCell(i + 1).font = { bold: true }; h.getCell(i + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8E6DF' } }; });
    const fill = { ok: 'FFE3F1E4', warn: 'FFFFF2CC', err: 'FFF8D7D5', muted: 'FFF2F2F2' };
    V.righe.forEach((r) => {
      const es = ESITI_RAS[r.esito] || [r.esito, 'muted'];
      const row = ws.addRow([
        r.x && haNumeroLibro(r.x.e) ? (bisLibroDi(r.x.e) ? testoNumeroLibro(r.x.e) : Number(r.x.e.n)) : '', r.x ? r.x.nominativo : r.ras[0].nome, r.x ? (r.x.e.cf || '') : r.ras[0].cf, r.x ? r.x.corsi.join(', ') : '',
        r.x ? r.enti.map((e) => e.ente + (e.tess ? ' sì' : ' no')).join(' · ') : '',
        r.ras.map((y) => y.ente + ' ' + y.id + (y.qual ? ' (' + y.qual.toLowerCase() + ')' : '')).join(' · '), es[0], r.nota || ''
      ]);
      row.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill[es[1]] } }; c.alignment = { vertical: 'top', wrapText: true }; });
    });
    ws.autoFilter = 'A4:H4';
    ws.views = [{ state: 'frozen', ySplit: 4 }];
    ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4' };
    return wb;
  }

  // ---------------------------------------------------------------- verifica dell'estratto conto bancario
  // Estratto conto (righe del foglio Excel della banca) → movimenti { data, valuta, desc, importo, caus, agg }.
  // Le colonne si riconoscono dai titoli: Data (operazione), Valuta, Descrizione, Importo/EUR oppure Dare e Avere.
  function dataEstratto(v) {
    if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); return d.toISOString().slice(0, 10); }
    if (v instanceof Date && !isNaN(v)) return v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0');
    const t = clean(v);
    let m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(t);
    if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
    m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
    return m ? m[1] + '-' + m[2] + '-' + m[3] : null;
  }
  function importoEstratto(v) {
    if (typeof v === 'number') return r2(v);
    const t = clean(v).replace(/[€\s]/g, '');
    if (!t) return null;
    const n = /,\d{1,2}$/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t.replace(/,/g, ''));
    return isFinite(n) ? r2(n) : null;
  }
  const aggregatore = (desc) => (/sum\s*up/i.test(desc) ? 'SumUp' : /paypal/i.test(desc) ? 'PayPal' : null);
  function leggiEstratto(righe, nomeFile) {
    const rows = (righe || []).map((r) => (Array.isArray(r) ? r : []));
    const txt = (v) => clean(v == null ? '' : v).toLowerCase();
    let h = -1;
    for (let i = 0; i < Math.min(rows.length, 30) && h < 0; i++) {
      const c = rows[i].map(txt);
      if (c.some((x) => /^data/.test(x)) && c.some((x) => /descri|dettaglio|causale descr/.test(x))) h = i;
    }
    if (h < 0) throw new Error('Nel file non trovo la riga dei titoli con «Data» e «Descrizione».');
    // i titoli possono stare su due righe (Data operaz. / Valuta)
    const tit = rows[h].map(txt).map((x, j) => (x + ' ' + txt((rows[h + 1] || [])[j])).trim());
    const col = (rx, escl) => tit.findIndex((x, j) => rx.test(x) && !(escl || []).includes(j));
    const cData = col(/^data/);
    const cVal = col(/valuta/, [cData]);
    const cDesc = col(/descri|dettaglio/);
    const cImp = col(/^(eur|euro|importo)\b|importo/);
    const cDare = col(/dare|addebit|uscit/);
    const cAvere = col(/avere|accredit|entrat/);
    const cCaus = col(/^caus/);
    if (cImp < 0 && (cDare < 0 || cAvere < 0)) throw new Error('Nel file non trovo la colonna dell’importo («Importo», «EUR» oppure «Dare» e «Avere»).');
    const intestazione = rows.slice(0, h).map((r) => r.map((x) => clean(x == null ? '' : x)).filter(Boolean).join(' ')).filter(Boolean)[0] || '';
    const mov = [];
    rows.slice(h + 1).forEach((r, k) => {
      const data = dataEstratto(r[cData]);
      if (!data) return;
      let imp = cImp >= 0 ? importoEstratto(r[cImp]) : null;
      if (imp === null && cDare >= 0) { const d = importoEstratto(r[cDare]), a = importoEstratto(r[cAvere]); if (d !== null || a !== null) imp = r2(num(a) - Math.abs(num(d))); }
      if (imp === null) return;
      const desc = clean(r[cDesc] == null ? '' : String(r[cDesc])).replace(/\s+/g, ' ');
      mov.push({ i: mov.length, data, valuta: cVal >= 0 ? dataEstratto(r[cVal]) : null, desc, importo: imp, caus: cCaus >= 0 ? clean(r[cCaus] == null ? '' : r[cCaus]) : '', agg: aggregatore(desc), riga: h + 2 + k });
    });
    if (!mov.length) throw new Error('Nel file non trovo movimenti con data e importo.');
    const date = mov.map((m) => m.data).sort();
    return { nome: nomeFile || '', intestazione, movimenti: mov, dal: date[0], al: date[date.length - 1] };
  }
  // descrizione della banca più corta, senza le parti fisse (per la tabella; quella intera resta nel titolo)
  function descBancaBreve(d) {
    return clean(String(d || '')
      .replace(/^BONIFICO A VOSTRO FAVORE\s+/i, '')
      .replace(/\bBONIFICO (SEPA|ISTANTANEO)( DEL \d\d\.\d\d\.\d{4}( ALLE \d\d\.\d\d\.\d\d)?)?\s+/i, (m, t) => 'Bonifico ' + t.toLowerCase() + ' ')
      .replace(/\b(TRN|CRO|ID FLUSSO)\s+\S+/gi, '')
      .replace(/\b(COMM(ISSIONI)?( SERV)?|SPESE)\s+0,00\b/gi, '')
      .replace(/\s{2,}/g, ' '));
  }
  // estratto da salvare: righe compatte [data, valuta, descrizione, importo, causale], senza superare la dimensione
  // massima di un documento dell'archivio (le descrizioni si accorciano, poi restano i movimenti più recenti)
  function compattaEstratto(E, extra) {
    const base = { nome: E.nome || '', intestazione: E.intestazione || '', ...(extra || {}) };
    const fai = (lung, da) => ({ ...base, tagliato: da > 0, m: E.movimenti.slice(da).map((m) => [m.data, m.valuta || '', lung ? String(m.desc).slice(0, lung) : m.desc, m.importo, m.caus || '']) });
    for (const lung of [0, 260, 160, 100]) { const x = fai(lung, 0); if (JSON.stringify(x).length < 230000) return x; }
    let da = 0, x;
    do { da += Math.max(1, Math.ceil(E.movimenti.length / 20)); x = fai(100, da); } while (JSON.stringify(x).length >= 230000 && da < E.movimenti.length);
    return x;
  }
  function estrattoDaCompatto(x) {
    if (!x || !Array.isArray(x.m) || !x.m.length) return null;
    const mov = x.m.map((r, i) => ({ i, data: r[0], valuta: r[1] || null, desc: r[2] || '', importo: r2(num(r[3])), caus: r[4] || '', agg: aggregatore(r[2] || ''), riga: null }));
    const date = mov.map((m) => m.data).sort();
    return { nome: x.nome || '', intestazione: x.intestazione || '', movimenti: mov, dal: date[0], al: date[date.length - 1], tagliato: !!x.tagliato };
  }
  const giorniTra = (a, b) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(b + 'T12:00:00Z')) / 86400000);
  const centesimi = (v) => Math.round(num(v) * 100);
  // parole dei nomi (per accostare un bonifico alla sua registrazione quando l'importo non torna)
  const PAROLE_BANCA = new Set(['quota', 'quote', 'socio', 'soci', 'assoc', 'associazione', 'part', 'partecip', 'sport', 'versamento', 'banca', 'pagamento', 'mese', 'mensile', 'iscrizione', 'annuale', 'bonifico', 'favore', 'vostro', 'istantaneo', 'sepa', 'comm', 'spese', 'kung', 'basket', 'ottobre', 'novembre', 'settembre', 'dicembre', 'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'attività', 'attivita', 'partecipazione', 'participazione', 'assicurazione', 'iscrizioni', 'castelceriolo', 'spinetta', 'mandrogne', 'alessandria', 'marengo', 'giuliano', 'vecchio', 'acqui', 'terme', 'elementari', 'medie', 'cuccioli', 'junior', 'teen', 'adulti', 'chuan', 'castellazzo', 'team', 'arti', 'orientali', 'limited', 'sumup', 'paypal', 'dilettantistica', 'sportiva', 'lezione', 'lezioni', 'corso', 'corsi', 'saldo', 'acconto', 'figlio', 'figlia', 'anno', 'mesi', 'retta', 'mensilita', 'istantaneo', 'causale', 'della', 'delle', 'dello', 'degli', 'nella', 'informazioni']);
  const paroleBanca = (t) => new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z]+/).filter((w) => w.length >= 4 && !PAROLE_BANCA.has(w)));
  // Confronto tra estratto conto e movimenti di Banca del Registro Cassa. Si parte dall'ultimo movimento e si va
  // a ritroso: prima i movimenti uno a uno (stesso importo, data vicina), poi i versamenti SumUp/PayPal, che
  // riuniscono un blocco di incassi del registro (già al netto della commissione), infine le differenze.
  function verificaBanca(s, K, E, opz) {
    const o = opz || {};
    const banca = contoFin(s, 'banca').n;
    const RC = registroCassa(K.sorted, s);
    const reg = RC.rows.filter((r) => r.be || r.bu).map((r, k) => ({
      k, op: r.op, n: r.n, data: r.data, desc: r.desc, importo: r2(r.be - r.bu), sb: r.sb,
      sumup: r.op.righe.some((x) => /sum\s*up|paypal/i.test(x.desc || '') && x.conto !== banca), parole: paroleBanca(r.desc + ' ' + r.op.righe.map((x) => x.desc || '').join(' ')), b: null
    }));
    const B = (E.movimenti || []).filter((m) => centesimi(m.importo) !== 0).map((m) => ({ ...m, r: [], esito: null, nota: '' }));
    const ord = (a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : 0);
    const bDesc = B.slice().sort((a, b) => ord(a, b) || b.i - a.i);
    const lastReg = reg.length ? reg[reg.length - 1].data : null;
    const libero = (r) => !r.b;
    // 1. uno a uno: stesso importo, registro tra 15 giorni prima e 7 dopo la banca. Si assegnano prima le coppie
    // più vicine (stesso nome nella descrizione, poi minor distanza di date), a parità dal movimento più recente:
    // così un bonifico recente non «ruba» la registrazione di un bonifico uguale di qualche giorno prima
    const coppie = [];
    bDesc.filter((b) => !b.agg).forEach((b) => {
      const pb = paroleBanca(b.desc);
      reg.forEach((r) => {
        if (r.sumup || centesimi(r.importo) !== centesimi(b.importo)) return;
        const d = giorniTra(b.data, r.data);
        if (d < -7 || d > 15) return;
        const nome = [...r.parole].some((w) => pb.has(w));
        coppie.push({ b, r, p: (d >= 0 ? d : 0.5 - d) - (nome ? 20 : 0) }); // a parità, meglio registrato prima del giorno in banca
      });
    });
    coppie.sort((x, y) => x.p - y.p || ord(x.b, y.b) || y.b.i - x.b.i || y.r.k - x.r.k);
    const abbina = (lim) => coppie.forEach(({ b, r, p }) => { if (p > lim || b.esito || r.b) return; r.b = b; b.r = [r]; b.esito = 'ok'; });
    // prima le coppie sicure (stesso nome, o al più 3 giorni), poi i bonifici con lo stesso nome e importo diverso,
    // infine le altre coppie con lo stesso importo: così un bonifico di un altro non prende la registrazione sbagliata
    abbina(3);
    const fino = (b) => !lastReg || b.data <= lastReg;
    const nomeIn = (r, pb) => [...r.parole].some((w) => pb.has(w));
    // alcuni elementi (da 2 a 4) che sommano l'importo cercato
    const sottoinsieme = (lista, val, target) => {
      const L = lista.slice(0, 10);
      let trovato = null;
      const cerca = (i, resto, scelti) => {
        if (trovato) return;
        if (Math.abs(resto) <= 1 && scelti.length >= 2) { trovato = scelti.slice(); return; }
        if (i >= L.length || scelti.length >= 4 || Math.sign(resto) !== Math.sign(target)) return;
        scelti.push(L[i]); cerca(i + 1, resto - centesimi(val(L[i])), scelti); scelti.pop();
        cerca(i + 1, resto, scelti);
      };
      cerca(0, target, []);
      return trovato;
    };
    // un bonifico per più registrazioni dello stesso socio (per esempio due figli)
    bDesc.filter((b) => !b.esito && !b.agg && fino(b)).forEach((b) => {
      const pb = paroleBanca(b.desc);
      const cand = reg.filter((r) => libero(r) && !r.sumup && Math.sign(r.importo) === Math.sign(b.importo) && Math.abs(giorniTra(b.data, r.data)) <= 10 && nomeIn(r, pb))
        .sort((x, y) => Math.abs(giorniTra(b.data, x.data)) - Math.abs(giorniTra(b.data, y.data)));
      const x = sottoinsieme(cand, (r) => r.importo, centesimi(b.importo));
      if (x) { x.forEach((r) => { r.b = b; }); b.r = x.sort((p, q) => p.k - q.k); b.esito = 'multi'; b.nota = 'Un solo movimento in banca per ' + x.length + ' registrazioni.'; }
    });
    // più bonifici per una registrazione (per esempio quota associativa e mese pagati a parte)
    reg.filter((r) => libero(r) && !r.sumup && r.data <= (lastReg || r.data)).forEach((r) => {
      const cand = bDesc.filter((b) => !b.esito && !b.agg && fino(b) && Math.sign(b.importo) === Math.sign(r.importo) && Math.abs(giorniTra(b.data, r.data)) <= 10 && nomeIn(r, paroleBanca(b.desc)))
        .sort((x, y) => Math.abs(giorniTra(x.data, r.data)) - Math.abs(giorniTra(y.data, r.data)));
      const x = sottoinsieme(cand, (b) => b.importo, centesimi(r.importo));
      if (!x) return;
      r.b = x[0];
      x.forEach((b) => { b.r = [r]; b.esito = 'multi-b'; b.nota = 'La registrazione n. ' + r.n + ' (€ ' + fmt(r.importo) + ') riunisce ' + x.length + ' movimenti della banca: ' + x.map((y) => '€ ' + fmt(y.importo) + ' del ' + fmtData(y.data)).join(' + ') + '.'; });
    });
    bDesc.filter((b) => !b.esito && !b.agg && fino(b)).forEach((b) => {
      const pb = paroleBanca(b.desc);
      let best = null, bestD = 1e9;
      reg.forEach((r) => {
        if (!libero(r) || r.sumup || Math.sign(r.importo) !== Math.sign(b.importo)) return;
        const d = Math.abs(giorniTra(b.data, r.data));
        if (d > 10 || ![...r.parole].some((w) => pb.has(w))) return;
        if (d < bestD) { bestD = d; best = r; }
      });
      if (best) { best.b = b; b.r = [best]; b.esito = 'importo'; b.nota = 'Stesso nome ma importo diverso: in banca € ' + fmt(b.importo) + ', nel registro € ' + fmt(best.importo) + ' (differenza € ' + fmt(r2(b.importo - best.importo)) + ').'; }
    });
    abbina(1e9);
    // 2. versamenti SumUp/PayPal: blocco di incassi del registro prima del giorno del versamento
    // con «stretto», solo gli incassi dal giorno del versamento precedente in poi (quelli prima sono suoi)
    const candidati = (b, solo, giorniMax, stretto) => reg.filter((r) => libero(r) && r.importo > 0 && (solo ? r.sumup : true) && r.data <= b.data && giorniTra(b.data, r.data) <= giorniMax && !(stretto && b.prima && r.data < b.prima))
      .sort((x, y) => (x.data < y.data ? 1 : x.data > y.data ? -1 : y.k - x.k));
    // incassi consecutivi, partendo dal più recente. Con «interi» il blocco è fatto di giornate intere (SumUp versa
    // gli incassi di un giorno, o del fine settimana): al più 2 giornate saltate in cima. Senza, si può fermare a
    // metà giornata e saltare fino a 6 incassi in cima, che vanno al versamento dopo
    const consecutivi = (b, solo, interi, stretto) => {
      const target = centesimi(b.importo);
      const cand = candidati(b, solo, 12, stretto);
      for (const lista of [cand.filter((r) => r.data < b.data), cand]) {
        const gruppi = [];
        lista.forEach((r) => { const g = gruppi[gruppi.length - 1]; if (interi && g && g[0].data === r.data) g.push(r); else gruppi.push([r]); });
        for (let s0 = 0; s0 < Math.min(gruppi.length, interi ? 3 : 7); s0++) {
          let tot = 0;
          for (let e = s0; e < gruppi.length; e++) {
            tot += gruppi[e].reduce((t, r) => t + centesimi(r.importo), 0);
            if (Math.abs(tot - target) <= 1) return [].concat(...gruppi.slice(s0, e + 1));
            if (tot > target + 1) break;
          }
        }
      }
      return null;
    };
    // non consecutivi: alcuni incassi SumUp dei giorni appena prima (preferendo i più recenti)
    const sparsi = (b) => {
      const L = candidati(b, true, 7).filter((r) => r.data < b.data).slice(0, 24);
      let trovato = null, passi = 0;
      const cerca = (i, resto, scelti) => {
        if (trovato || ++passi > 200000) return;
        if (Math.abs(resto) <= 1) { trovato = scelti.slice(); return; }
        if (resto < 0 || i >= L.length) return;
        scelti.push(L[i]); cerca(i + 1, resto - centesimi(L[i].importo), scelti); scelti.pop();
        cerca(i + 1, resto, scelti);
      };
      cerca(0, centesimi(b.importo), []);
      return trovato;
    };
    const versamenti = bDesc.filter((b) => b.agg && b.importo > 0);
    versamenti.forEach((b) => { const p = versamenti.find((x) => x.agg === b.agg && x.data < b.data); b.prima = p ? p.data : null; }); // versamento precedente
    const assegna = (b, righe, esito, nota) => { righe.forEach((r) => { r.b = b; }); b.r = righe.slice().sort((p, q) => p.k - q.k); b.esito = esito; b.nota = nota || ''; };
    // prima tutti i blocchi esatti di soli incassi SumUp: un versamento che non torna non deve prendere gli incassi degli altri
    [true, false].forEach((stretto) => [true, false].forEach((interi) => versamenti.forEach((b) => { if (!b.esito) { const x = consecutivi(b, true, interi, stretto); if (x) assegna(b, x, 'blocco'); } })));
    // movimenti SumUp/PayPal in uscita (rari): uno a uno
    bDesc.filter((b) => b.agg && b.importo < 0 && !b.esito).forEach((b) => {
      const r = reg.find((x) => libero(x) && centesimi(x.importo) === centesimi(b.importo) && Math.abs(giorniTra(b.data, x.data)) <= 15);
      if (r) { r.b = b; b.r = [r]; b.esito = 'ok'; }
    });
    // versamenti: blocchi con incassi registrati senza la riga della commissione SumUp, poi incassi non consecutivi
    versamenti.forEach((b) => { if (!b.esito) { const x = consecutivi(b, false, true) || consecutivi(b, false, false); if (x) assegna(b, x, 'blocco'); } });
    versamenti.forEach((b) => { if (!b.esito) { const x = sparsi(b); if (x) assegna(b, x, 'blocco-sparso'); } });
    // versamento che non torna: gli incassi SumUp dei giorni appena prima, con la differenza
    versamenti.filter((b) => !b.esito && fino(b)).forEach((b) => {
      const cand = candidati(b, true, 4, true).filter((r) => r.data < b.data);
      if (!cand.length) return;
      // gli incassi dello stesso giorno (o del fine settimana) vanno insieme
      let tot = 0, migliore = null;
      cand.forEach((r, i) => { tot += centesimi(r.importo); const fineGiorno = !cand[i + 1] || cand[i + 1].data !== r.data; if (fineGiorno && (!migliore || Math.abs(tot - centesimi(b.importo)) < Math.abs(migliore.tot - centesimi(b.importo)))) migliore = { tot, n: i + 1 }; });
      const diff = r2(b.importo - migliore.tot / 100);
      if (Math.abs(diff) > Math.max(60, b.importo / 2)) return;
      const righe = cand.slice(0, migliore.n);
      assegna(b, righe, 'importo', 'Il versamento SumUp è di € ' + fmt(b.importo) + ', gli incassi con carta registrati ' + (righe[0].data === righe[righe.length - 1].data ? 'il ' + fmtData(righe[0].data) : 'dal ' + fmtData(righe[righe.length - 1].data) + ' al ' + fmtData(righe[0].data)) + ' sommano € ' + fmt(migliore.tot / 100) + ' (differenza € ' + fmt(diff) + '): ' + (diff > 0 ? 'manca un incasso o un importo è più basso' : 'c’è un incasso in più o un importo è più alto') + '.');
    });
    // stesso importo con data lontana (solo fino all'ultimo movimento registrato)
    bDesc.filter((b) => !b.esito && !b.agg && fino(b)).forEach((b) => {
      let best = null, bestD = 1e9;
      reg.forEach((r) => {
        if (!libero(r) || centesimi(r.importo) !== centesimi(b.importo)) return;
        const d = Math.abs(giorniTra(b.data, r.data));
        if (d <= 60 && d < bestD) { bestD = d; best = r; }
      });
      if (best) { best.b = b; b.r = [best]; b.esito = 'data'; b.nota = 'Stesso importo, ma ' + bestD + ' giorni di distanza tra banca e registro.'; }
    });
    // 4. quello che resta
    B.forEach((b) => {
      if (b.esito) return;
      if (b.data < s.inizio || (b.agg && giorniTra(b.data, s.inizio) <= 3 && !reg.some((r) => r.data < b.data))) {
        b.esito = 'prec'; b.nota = 'Riguarda probabilmente l’esercizio precedente (movimenti prima del ' + fmtData(s.inizio) + ').';
      } else if (lastReg && b.data > lastReg) {
        b.esito = 'da-registrare'; b.nota = 'Dopo l’ultimo movimento del Registro Cassa (' + fmtData(lastReg) + ').';
      } else {
        b.esito = 'manca-reg';
        if (b.agg) {
          // il blocco più vicino, per aiutare a trovare l'errore
          const cand = reg.filter((r) => libero(r) && r.importo > 0 && r.data < b.data && giorniTra(b.data, r.data) <= 7).sort((x, y) => (x.data < y.data ? 1 : -1));
          let tot = 0, migliore = null;
          cand.forEach((r) => { tot = r2(tot + r.importo); if (!migliore || Math.abs(tot - b.importo) < Math.abs(migliore - b.importo)) migliore = tot; });
          b.nota = 'Nessun blocco di incassi del registro dà questo importo' + (migliore !== null ? ': il più vicino somma € ' + fmt(migliore) + ' (differenza € ' + fmt(r2(b.importo - migliore)) + ').' : '.');
        }
      }
    });
    const regLib = reg.filter(libero).map((r) => {
      let esito = 'manca-banca', nota = '';
      if (r.data < E.dal) { esito = 'fuori'; nota = 'Prima dell’inizio dell’estratto conto (' + fmtData(E.dal) + ').'; }
      else if (r.data > E.al) { esito = 'dopo'; nota = 'Dopo la fine dell’estratto conto (' + fmtData(E.al) + '): si verifica con un estratto più recente.'; }
      else if (giorniTra(E.al, r.data) <= (r.sumup ? 2 : 1)) { esito = 'non-ancora'; nota = r.sumup ? 'Incasso SumUp non ancora versato in banca alla data dell’estratto.' : 'Alla fine dell’estratto conto: forse non ancora arrivato in banca.'; }
      else if (r.sumup) nota = 'Incasso SumUp che non entra in nessun versamento.';
      return { r, esito, nota };
    });
    // righe del confronto, dalla più recente
    const righe = B.map((b) => ({ data: b.data, b, r: b.r, esito: b.esito, nota: b.nota }))
      .concat(regLib.map((x) => ({ data: x.r.data, b: null, r: [x.r], esito: x.esito, nota: x.nota })))
      .sort((x, y) => (x.data < y.data ? 1 : x.data > y.data ? -1 : (y.b ? y.b.i : -1) - (x.b ? x.b.i : -1)));
    const conta = (es) => righe.filter((x) => es.includes(x.esito));
    const somma = (l, lato) => r2(l.reduce((t, x) => t + (lato === 'b' ? (x.b ? x.b.importo : 0) : x.r.reduce((u, r) => u + r.importo, 0)), 0));
    const diffB = conta(['manca-reg']), diffR = conta(['manca-banca']), daReg = conta(['da-registrare']), nonAnc = conta(['non-ancora']), imp = conta(['importo']), dat = conta(['data']);
    // saldo: registro alla data di fine dell'estratto e saldo dato dalla banca. La differenza dovrebbe essere spiegata
    // dalle righe senza abbinamento; i movimenti dell'esercizio precedente si compensano con il saldo iniziale
    const rAl = RC.rows.filter((r) => r.data && r.data <= E.al);
    const saldoReg = rAl.length ? rAl[rAl.length - 1].sb : num(s.saldi.banca);
    const saldoBanca = isNum(o.saldoBanca) ? r2(Number(o.saldoBanca)) : null;
    const spiegata = r2(somma(diffB, 'b') + somma(daReg, 'b') - somma(diffR, 'r') - somma(nonAnc.filter((x) => x.data <= E.al), 'r') + imp.reduce((t, x) => t + x.b.importo - x.r.reduce((u, r) => u + r.importo, 0), 0));
    return {
      estratto: E, righe, lastReg, banca,
      n: { banca: B.length, abbinati: B.filter((b) => ['ok', 'blocco', 'blocco-sparso', 'multi', 'multi-b'].includes(b.esito)).length, versamenti: versamenti.length, versamentiOk: versamenti.filter((b) => /blocco/.test(b.esito || '')).length },
      diffBanca: { n: diffB.length, tot: somma(diffB, 'b') }, diffRegistro: { n: diffR.length, tot: somma(diffR, 'r') },
      daRegistrare: { n: daReg.length, tot: somma(daReg, 'b') }, nonAncora: { n: nonAnc.length, tot: somma(nonAnc, 'r') },
      importo: { n: imp.length }, data: { n: dat.length }, prec: { n: conta(['prec']).length, tot: somma(conta(['prec']), 'b') },
      saldo: { al: E.al, registro: r2(saldoReg), banca: saldoBanca, diff: saldoBanca === null ? null : r2(saldoBanca - saldoReg), spiegata }
    };
  }
  const ESITI_BANCA = {
    ok: ['Abbinato', 'ok'], blocco: ['Blocco di incassi abbinato', 'ok'], 'blocco-sparso': ['Incassi sparsi abbinati', 'ok'], multi: ['Abbinato a più registrazioni', 'ok'], 'multi-b': ['Abbinato, più bonifici', 'ok'],
    data: ['Data diversa', 'warn'], importo: ['Importo diverso', 'err'], 'manca-reg': ['In banca, non nel registro', 'err'], 'manca-banca': ['Nel registro, non in banca', 'err'],
    'da-registrare': ['Da registrare', 'warn'], 'non-ancora': ['Non ancora in banca', 'warn'], prec: ['Esercizio precedente', 'muted'], fuori: ['Prima dell’estratto', 'muted'], dopo: ['Dopo l’estratto', 'muted']
  };
  function verificaBancaWorkbook(ExcelJS, s, V) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    const ws = wb.addWorksheet('Verifica banca', { views: [{ state: 'frozen', ySplit: 5 }] });
    const E = V.estratto;
    ws.getCell('A1').value = 'VERIFICA ESTRATTO CONTO – ' + (E.intestazione || 'banca') ; ws.getCell('A1').font = { bold: true, size: 13 };
    ws.getCell('A2').value = 'Estratto dal ' + fmtData(E.dal) + ' al ' + fmtData(E.al) + ' (' + V.n.banca + ' movimenti) confrontato con il conto «' + V.banca + '» del Registro Cassa, esercizio ' + s.es + '. Ultimo movimento del registro: ' + (V.lastReg ? fmtData(V.lastReg) : '—') + '.';
    ws.getCell('A3').value = 'Abbinati ' + V.n.abbinati + ' su ' + V.n.banca + ' · versamenti SumUp abbinati ' + V.n.versamentiOk + ' su ' + V.n.versamenti + ' · in banca non nel registro ' + V.diffBanca.n + ' (€ ' + fmt(V.diffBanca.tot) + ') · nel registro non in banca ' + V.diffRegistro.n + ' (€ ' + fmt(V.diffRegistro.tot) + ') · da registrare ' + V.daRegistrare.n + ' (€ ' + fmt(V.daRegistrare.tot) + ')' + (V.saldo.banca !== null ? ' · saldo banca € ' + fmt(V.saldo.banca) + ', registro € ' + fmt(V.saldo.registro) + ', differenza € ' + fmt(V.saldo.diff) : '');
    const tit = ['Data banca', 'Descrizione banca', 'Importo banca', 'Data registro', 'N.', 'Registro Cassa', 'Importo registro', 'Esito', 'Nota'];
    ws.getRow(5).values = tit; ws.getRow(5).font = { bold: true };
    ws.getRow(5).eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE4E4E4' } }; c.border = { bottom: { style: 'thin' } }; });
    const colori = { ok: null, warn: 'FFFFF2CC', err: 'FFF8D7D4', muted: 'FFEFEFEF' };
    const NF = '#,##0.00;[Red]-#,##0.00';
    const dt = (iso) => (iso ? new Date(iso + 'T00:00:00Z') : null);
    let r = 6;
    V.righe.forEach((x) => {
      const es = ESITI_BANCA[x.esito] || [x.esito, 'muted'];
      const regs = x.r.length ? x.r : [null];
      regs.forEach((rg, j) => {
        const row = ws.getRow(r);
        row.values = [j === 0 && x.b ? dt(x.b.data) : null, j === 0 && x.b ? x.b.desc : null, j === 0 && x.b ? x.b.importo : null, rg ? dt(rg.data) : null, rg ? rg.n : null, rg ? rg.desc : null, rg ? rg.importo : null, j === 0 ? es[0] : null, j === 0 ? x.nota || null : null];
        row.getCell(1).numFmt = 'dd/mm/yyyy'; row.getCell(4).numFmt = 'dd/mm/yyyy'; row.getCell(3).numFmt = NF; row.getCell(7).numFmt = NF;
        if (colori[es[1]]) for (let c = 1; c <= 9; c++) row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colori[es[1]] } };
        r++;
      });
      if (x.r.length > 1) { const row = ws.getRow(r); row.getCell(6).value = x.esito === 'multi' ? 'Totale delle registrazioni' : 'Totale del blocco'; row.getCell(6).font = { italic: true }; row.getCell(7).value = r2(x.r.reduce((t, y) => t + y.importo, 0)); row.getCell(7).numFmt = NF; row.getCell(7).font = { italic: true }; r++; }
    });
    [11, 70, 13, 11, 6, 52, 13, 26, 60].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.getColumn(2).alignment = { wrapText: true, vertical: 'top' }; ws.getColumn(9).alignment = { wrapText: true, vertical: 'top' };
    ws.autoFilter = 'A5:I5';
    ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '5:5' };
    return wb;
  }

  // ---------------------------------------------------------------- ricavi netti dei corsi (controllo di gestione)
  // Per ogni corso di kung fu e tai chi e ogni mese: incassi dei soci (quote mensili pagate, in qualunque modo,
  // più gli importi scritti nelle caselle grigie), uscite per i docenti e per la palestra, risultato del mese e
  // progressivo. Basket e Scuola di Acqui Terme hanno la loro cassa: qui entra solo la loro trattenuta.
  const ETICHETTE_CORSI = { cuccioli: 'CUCCIOLI', 'j+t': 'JUNIOR-TEEN', 'kung fu': 'ADULTI', 'tai chi al': 'TAI CHI AL', 'tai chi spin': 'TAI CHI SPINETTA', 'cast asilo': 'CAST ASILO', 'cast el': 'CAST ELEM', 'spinetta el': 'SPINETTA ELEM', 'spinetta medie': 'SPINETTA MEDIE', sgv: 'SAN GIULIANO' };
  const etichettaCorso = (nome) => ETICHETTE_CORSI[clean(nome).toLowerCase()] || clean(nome).toUpperCase();
  // Regola dell'associazione per chi non ha la data di nascita: sono adulti solo i soci di Tai Chi e di Kung Fu Adulti
  // (foglio «KUNG FU», etichetta ADULTI), tutti gli altri sono minorenni. corsi: nomi o titoli dei corsi del socio →
  // true (minorenne), false (adulto), null (nessun corso: non si sa)
  const corsoAdulti = (n) => { const t = clean(n || ''); return !!t && (/tai\s*-?\s*chi|adult/i.test(t) || etichettaCorso(t) === 'ADULTI'); };
  const minoreDaCorsi = (corsi) => { const l = (corsi || []).filter((c) => clean(c || '')); return l.length ? !l.some(corsoAdulti) : null; };
  // incassi per «corso|mese»: { q: quote pagate, nd: importi delle caselle grigie }
  // quota di un pagamento senza importo: quella della riga, poi quella del corso, poi quella generale
  function incassiCorsi(L, s, quoteCorsi) {
    const out = {};
    const qc = quoteCorsi || {};
    const salvate = new Map(((s && s.registro && s.registro.quote) || []).map((q) => [q.f, q.q]));
    const fogli = new Map(((L && L.fogli) || []).map((f) => [f.nome, f]));
    const quotaRiga = new Map();
    ((L && L.righe) || []).forEach((r) => { if (r.nomeReg && isNum(r.quota)) quotaRiga.set(r.foglio + '|' + normNome(r.nomeReg), Number(r.quota)); });
    const qMese = s && s.par && isNum(s.par.quotaMese) ? Number(s.par.quotaMese) : 25;
    const add = (k, campo, v) => { if (!(v > 0)) return; const x = (out[k] = out[k] || { q: 0, nd: 0 }); x[campo] = r2(x[campo] + v); };
    ((L && L.pagamenti) || []).concat((L && L.saltati) || []).forEach((p) => {
      if (p.voce !== 'mese' || !p.foglio || !p.mese) return;
      let v = isNum(p.importo) ? Number(p.importo) : null;
      if (v === null) {
        const q = quotaRiga.get(p.foglio + '|' + normNome(p.nomeReg || '')); const f = fogli.get(p.foglio);
        v = isNum(q) ? q : isNum(qc[p.foglio]) ? Number(qc[p.foglio]) : f && isNum(f.quota) ? Number(f.quota) : isNum(salvate.get(p.foglio)) ? Number(salvate.get(p.foglio)) : qMese;
      }
      add(p.foglio + '|' + p.mese, 'q', v);
    });
    ((L && L.righe) || []).forEach((r) => { Object.keys(r.importiNd || {}).forEach((ym) => { if (/^\d{4}-\d{2}$/.test(ym)) add(r.foglio + '|' + ym, 'nd', Number(r.importiNd[ym]) || 0); }); });
    return out;
  }
  // costo di un corso in un mese: importo scritto, oppure quello del mese prima (confermato o ancora da confermare)
  function costoCorsoMese(costi, corso, tipo, mesi, i) {
    const m = ((costi && costi[corso]) || {})[tipo] || {};
    const v = m[mesi[i]];
    // numero: importo scritto; { c: numero }: importo del mese prima confermato
    if (isNum(v)) return { v: r2(Number(v)), stato: i === 0 ? 'iniziale' : 'nuovo' };
    if (v && typeof v === 'object' && isNum(v.c)) return { v: r2(Number(v.c)), stato: i === 0 ? 'iniziale' : 'confermato' };
    if (i === 0) return { v: 0, stato: 'vuoto' };
    const prima = costoCorsoMese(costi, corso, tipo, mesi, i - 1);
    return { v: prima.v, stato: 'da confermare' };
  }
  // opz: { L (lettura del registro) | incassi (dalla copia), fogli, Q (quote da versare), basket, acqui (trattenute) }
  function ricaviNetti(s, opz) {
    const o = opz || {};
    // colonne nell'ordine del file «RICAVI NETTI» caricato, altrimenti in quello del prospetto originale
    const ordine = s.gestione && Array.isArray(s.gestione.ordine) ? s.gestione.ordine : [];
    const chiavi = Object.keys(ETICHETTE_CORSI);
    const pos = (n) => { const i = ordine.indexOf(n); if (i >= 0) return i; const j = chiavi.indexOf(clean(n).toLowerCase()); return j >= 0 ? 1000 + j : 2000; };
    const fogli = (o.fogli || (o.L && o.L.fogli) || []).filter((f) => f && f.nome && !isBasket(f.nome) && !isAcqui(f.nome))
      .map((f, k) => ({ f, k })).sort((a, b) => pos(a.f.nome) - pos(b.f.nome) || a.k - b.k).map((x) => x.f);
    const tutti = mesiEsercizio(s);
    const fine = fogli.reduce((m, f) => (f.ultimoMese && f.ultimoMese > m ? f.ultimoMese : m), '');
    const mesi = tutti.filter((ym) => !fine || ym <= fine);
    const inc = {};
    const base = o.incassi || incassiCorsi(o.L, s, o.quoteCorsi);
    Object.keys(base).forEach((k) => { inc[k] = { q: num(base[k].q), nd: num(base[k].nd), lg: 0 }; });
    ((o.Q && o.Q.contabili) || []).forEach((c) => { const k = c.foglio + '|' + c.mese; const x = (inc[k] = inc[k] || { q: 0, nd: 0, lg: 0 }); x.lg = r2(x.lg + num(c.importo)); });
    const gialli = new Set();
    ((o.Q && o.Q.soci) || []).forEach((x) => x.voci.forEach((v) => { if (v.voce === 'mese' && v.foglio && v.mese) gialli.add(v.foglio + '|' + v.mese); }));
    const costi = (s.gestione && s.gestione.costi) || {};
    const corsi = fogli.map((f) => ({ nome: f.nome, etichetta: etichettaCorso(f.nome) }));
    const righe = mesi.map(() => ({}));
    const prog = {};
    const totaleMese = [];
    mesi.forEach((ym, i) => {
      let tot = 0;
      corsi.forEach((c) => {
        const x = inc[c.nome + '|' + ym] || { q: 0, nd: 0, lg: 0 };
        const d = costoCorsoMese(costi, c.nome, 'd', mesi, i), p = costoCorsoMese(costi, c.nome, 'p', mesi, i);
        const incassi = r2(x.q + x.nd + x.lg);
        const risultato = r2(incassi - d.v - p.v);
        prog[c.nome] = r2((prog[c.nome] || 0) + risultato);
        righe[i][c.nome] = { incassi, quote: x.q, nd: x.nd, lg: x.lg, docenti: d.v, statoD: d.stato, palestra: p.v, statoP: p.stato, risultato, progressivo: prog[c.nome], giallo: gialli.has(c.nome + '|' + ym) };
        tot += prog[c.nome];
      });
      totaleMese.push(r2(tot));
    });
    const basket = r2(num(o.basket)), acqui = r2(num(o.acqui));
    const finale = totaleMese.length ? totaleMese[totaleMese.length - 1] : 0;
    return { mesi, corsi, righe, totaleMese, basket, acqui, totaleGenerale: r2(finale + basket + acqui) };
  }
  // il prospetto in Excel, con l'impaginazione del file «RICAVI NETTI»
  function ricaviNettiWorkbook(ExcelJS, s, RN) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    wb.calcProperties = { fullCalcOnLoad: true };
    const ws = wb.addWorksheet('Ricavi netti ' + String(s.es || '').slice(2, 4) + '-' + String(s.es || '').slice(7, 9), { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
    const NF = '_-* #,##0_-;\\-* #,##0_-;_-* "-"??_-;_-@_-';
    const giallo = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };
    const celleRis = []; // risultati del mese: rosso se negativo, verde se positivo, anche dopo una modifica in Excel
    const col = (k) => { let n = k + 1, t = ''; while (n > 0) { const m = (n - 1) % 26; t = String.fromCharCode(65 + m) + t; n = Math.floor((n - 1) / 26); } return t; };
    const nC = RN.corsi.length;
    const cTot = col(1 + 2 * nC); // colonna del totale
    ws.getColumn(1).width = 15;
    for (let k = 0; k < nC; k++) { ws.getColumn(2 + 2 * k).width = 9.5; ws.getColumn(3 + 2 * k).width = 9.5; }
    ws.getColumn(2 + 2 * nC).width = 12;
    const set = (addr, v, x) => { const c = ws.getCell(addr); c.value = v; Object.assign(c, x || {}); return c; };
    set('A1', 'MESE');
    RN.corsi.forEach((c, k) => { const a = col(1 + 2 * k), b = col(2 + 2 * k); ws.mergeCells(a + '1:' + b + '1'); set(a + '1', c.etichetta, { alignment: { horizontal: 'center' } }); });
    set(cTot + '1', 'TOTALE', { font: { bold: true }, alignment: { horizontal: 'center' } });
    const MESI_UP = ['GENNAIO', 'FEBBRAIO', 'MARZO', 'APRILE', 'MAGGIO', 'GIUGNO', 'LUGLIO', 'AGOSTO', 'SETTEMBRE', 'OTTOBRE', 'NOVEMBRE', 'DICEMBRE'];
    RN.mesi.forEach((ym, i) => {
      const r0 = 2 + 5 * i;
      set('A' + r0, MESI_UP[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(2, 4));
      set('A' + (r0 + 1), 'Incassi soci'); set('A' + (r0 + 2), 'Uscite docenti'); set('A' + (r0 + 3), 'Uscite palestra');
      set('A' + (r0 + 4), 'TOTALE', { font: { bold: true }, fill: giallo });
      const progr = [];
      RN.corsi.forEach((c, k) => {
        const a = col(1 + 2 * k), b = col(2 + 2 * k);
        const x = RN.righe[i][c.nome];
        set(a + (r0 + 1), x.incassi, { numFmt: NF, fill: x.giallo ? giallo : undefined });
        set(a + (r0 + 2), x.docenti, { numFmt: NF, font: x.statoD === 'da confermare' ? { italic: true, color: { argb: 'FF7F7F7F' } } : undefined });
        set(a + (r0 + 3), x.palestra, { numFmt: NF, font: x.statoP === 'da confermare' ? { italic: true, color: { argb: 'FF7F7F7F' } } : undefined });
        set(a + (r0 + 4), { formula: a + (r0 + 1) + '-' + a + (r0 + 2) + '-' + a + (r0 + 3), result: x.risultato }, { numFmt: NF, font: { bold: true } }); // colore dalla formattazione condizionale
        celleRis.push(a + (r0 + 4));
        set(b + (r0 + 4), { formula: i === 0 ? a + (r0 + 4) : b + (r0 - 1) + '+' + a + (r0 + 4), result: x.progressivo }, { numFmt: NF });
        progr.push(b + (r0 + 4));
      });
      ws.mergeCells(cTot + r0 + ':' + cTot + (r0 + 4));
      set(cTot + r0, { formula: progr.join('+') || '0', result: RN.totaleMese[i] }, { numFmt: NF, alignment: { vertical: 'middle' } });
    });
    if (celleRis.length) {
      const dxf = (argb) => ({ fill: { type: 'pattern', pattern: 'solid', bgColor: { argb } } });
      ws.addConditionalFormatting({ ref: celleRis.join(' '), rules: [
        { type: 'cellIs', operator: 'lessThan', formulae: ['0'], style: dxf('FFFF0000'), priority: 1 },
        { type: 'cellIs', operator: 'greaterThan', formulae: ['0'], style: dxf('FF00B050'), priority: 2 }
      ] });
    }
    let r = 2 + 5 * RN.mesi.length + 1;
    const ultimo = cTot + (2 + 5 * (RN.mesi.length - 1));
    const extra = [];
    // etichette sulle ultime tre coppie di colonne, come nel prospetto originale
    const riga = (testo, v, argb, grassetto) => {
      const a = col(Math.max(1, 2 * nC - 5)), b = col(2 * nC);
      ws.mergeCells(a + r + ':' + b + r);
      set(a + r, testo, { font: grassetto ? { bold: true } : undefined, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb } }, alignment: { horizontal: 'center' } });
      set(cTot + r, v, { numFmt: NF });
      return cTot + r++;
    };
    extra.push(riga('BASKET', RN.basket, 'FF00B0F0'));
    if (RN.acqui) extra.push(riga('SCUOLA ACQUI TERME', RN.acqui, 'FF00B0F0'));
    r += 2;
    riga('TOTALE GENERALE', { formula: [ultimo].concat(extra).join('+'), result: RN.totaleGenerale }, 'FF92D050', true);
    ws.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1', margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } };
    return wb;
  }
  // costi del primo mese dal file «RICAVI NETTI»: per ogni corso (intestazioni della riga 1) uscite docenti e palestra
  function leggiCostiRicaviNetti(wb, corsiNoti) {
    const ws = wb.worksheets[0];
    if (!ws) throw new Error('Il file non contiene fogli.');
    let rTit = 0;
    for (let r = 1; r <= Math.min(ws.rowCount, 10) && !rTit; r++) if (/^mese$/i.test(testoCella(ws.getCell(r, 1)))) rTit = r;
    if (!rTit) throw new Error('Non trovo la riga dei titoli con «MESE» nella prima colonna.');
    // primo blocco: le righe tra il primo mese e il secondo
    let rDoc = 0, rPal = 0;
    for (let r = rTit + 1; r <= Math.min(ws.rowCount, rTit + 12); r++) {
      const t = testoCella(ws.getCell(r, 1)).toLowerCase();
      if (!rDoc && /docent/.test(t)) rDoc = r;
      if (!rPal && /palestr/.test(t)) rPal = r;
      if (rDoc && rPal) break;
    }
    if (!rDoc && !rPal) throw new Error('Nel primo mese non trovo le righe «Uscite docenti» e «Uscite palestra».');
    const noti = new Map((corsiNoti || []).map((n) => [clean(n).toLowerCase(), n]));
    Object.keys(ETICHETTE_CORSI).forEach((k) => { const n = (corsiNoti || []).find((x) => clean(x).toLowerCase() === k); if (n) noti.set(ETICHETTE_CORSI[k].toLowerCase(), n); });
    const val = (c) => {
      const v = c.value;
      if (typeof v === 'number') return r2(v);
      if (v && typeof v === 'object' && 'result' in v && isNum(v.result)) return r2(Number(v.result));
      const f = v && typeof v === 'object' && v.formula ? String(v.formula) : typeof v === 'string' ? v.replace(/^=/, '') : '';
      if (/^[\d\s.,+\-]+$/.test(f)) return r2(f.replace(/,/g, '.').split(/(?=[+-])/).reduce((t, x) => t + (Number(x.replace(/\s/g, '')) || 0), 0));
      return 0;
    };
    const out = [], ignoti = [];
    for (let c = 2; c <= Math.min(ws.columnCount, 80); c++) {
      const tit = testoCella(ws.getCell(rTit, c));
      if (!tit || /^totale/i.test(tit)) continue;
      const corso = noti.get(tit.toLowerCase());
      if (!corso) { ignoti.push(tit); continue; }
      if (out.some((x) => x.corso === corso)) continue;
      out.push({ corso, etichetta: tit, d: rDoc ? val(ws.getCell(rDoc, c)) : 0, p: rPal ? val(ws.getCell(rPal, c)) : 0 });
    }
    return { mese: testoCella(ws.getCell(rTit + 1, 1)), corsi: out, ignoti };
  }

  // dati del cruscotto
  function cruscotto(s, K, CB, DC, CA) {
    const t = { ce: 0, cu: 0, be: 0, bu: 0 };
    K.cassa.rows.forEach((r) => { t.ce += r.ce; t.cu += r.cu; t.be += r.be; t.bu += r.bu; });
    Object.keys(t).forEach((k) => { t[k] = r2(t[k]); });
    const cassa = { iniziale: r2(num(s.saldi && s.saldi.cassa)), entrate: t.ce, uscite: t.cu, saldo: r2(K.cassa.finale.cassa), presso: r2(DC.totale), nPresso: DC.ops.length };
    cassa.disponibile = r2(cassa.saldo - cassa.presso);
    const banca = { iniziale: r2(num(s.saldi && s.saldi.banca)), entrate: t.be, uscite: t.bu, saldo: r2(K.cassa.finale.banca) };
    return {
      risultato: r2(K.re.saldo), ricavi: r2(K.re.totR), costi: r2(K.re.totC),
      fondoBasket: CB.fondo, fondoAcqui: CA ? CA.fondo : 0, risultatoKungFu: r2(K.re.saldo - CB.fondo - (CA ? CA.fondo : 0)),
      cassa, banca, totale: r2(cassa.saldo + banca.saldo), disponibile: r2(cassa.disponibile + banca.saldo)
    };
  }
  function cruscottoWorkbook(ExcelJS, s, D, Q, opz) {
    const o = opz || {};
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    wb.calcProperties = { fullCalcOnLoad: true };
    const ar = (x) => ({ name: 'Arial', size: 10, ...(x || {}) });
    const thin = { style: 'thin' };
    const bordo = { left: thin, right: thin, top: thin, bottom: thin };
    const ws = wb.addWorksheet('Cruscotto', { views: [{ showGridLines: false }] });
    [46, 16, 16, 16].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    const set = (addr, v, x) => { const c = ws.getCell(addr); c.value = v; Object.assign(c, x || {}); return c; };
    ws.mergeCells('A1:D1'); ws.mergeCells('A2:D2');
    set('A1', 'CRUSCOTTO', { font: { name: 'Book Antiqua', size: 22 }, alignment: { horizontal: 'center' } });
    set('A2', 'ESERCIZIO SOCIALE ' + s.es + ' – situazione al ' + fmtData(o.oggi || oggiISO()), { font: { name: 'Book Antiqua', size: 13 }, alignment: { horizontal: 'center' } });
    ws.getRow(1).height = 30;
    const riga = (r, label, v, x) => {
      set('A' + r, label, { font: ar({ bold: true, size: 12 }), border: bordo });
      set('B' + r, v, { font: ar({ bold: true, size: 12, color: v < 0 ? { argb: 'FFC00000' } : undefined }), numFmt: ACC, border: bordo });
      if (x) set('C' + r, x, { font: ar({ italic: true, size: 9, color: { argb: 'FF595959' } }) });
    };
    riga(4, 'RISULTATO D’ESERCIZIO', D.risultato, 'ricavi € ' + fmt(D.ricavi) + ' − costi € ' + fmt(D.costi));
    riga(5, 'RISULTATO KUNG FU', { formula: 'B4-B6-B7', result: D.risultatoKungFu }, 'risultato d’esercizio − fondo basket − fondo Scuola di Acqui Terme');
    riga(6, 'FONDO DISPONIBILE BASKET', D.fondoBasket, 'dalla Cassa basket');
    riga(7, 'FONDO DISPONIBILE SCUOLA DI ACQUI TERME', D.fondoAcqui || 0, 'dalla Cassa Scuola di Acqui Terme');
    set('A9', 'CASH FLOW', { font: ar({ bold: true, size: 12 }) });
    ['', 'CASSA', 'BANCA', 'TOTALE'].forEach((h, i) => { const c = ws.getRow(10).getCell(i + 1); c.value = h; c.font = ar({ bold: true }); c.alignment = { horizontal: 'center' }; c.border = bordo; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EDE7' } }; });
    const cf = [
      ['Saldo iniziale', D.cassa.iniziale, D.banca.iniziale],
      ['Entrate', D.cassa.entrate, D.banca.entrate],
      ['Uscite', D.cassa.uscite, D.banca.uscite],
      ['Saldo da contabilità', { formula: 'B11+B12-B13', result: D.cassa.saldo }, { formula: 'C11+C12-C13', result: D.banca.saldo }],
      ['Denaro presso gli allenatori', D.cassa.presso, null],
      ['DISPONIBILE', { formula: 'B14-B15', result: D.cassa.disponibile }, { formula: 'C14-C15', result: D.banca.saldo }]
    ];
    cf.forEach((x, i) => {
      const r = 11 + i;
      const bold = i === 3 || i === 5;
      set('A' + r, x[0], { font: ar({ bold, color: i === 4 ? { argb: 'FFC00000' } : undefined }), border: bordo });
      set('B' + r, x[1], { font: ar({ bold, color: i === 4 ? { argb: 'FFC00000' } : undefined }), numFmt: ACC, border: bordo });
      set('C' + r, x[2], { font: ar({ bold }), numFmt: ACC, border: bordo });
      set('D' + r, { formula: 'B' + r + '+C' + r, result: r2(num(isNum(x[1]) ? x[1] : x[1] && x[1].result) + num(isNum(x[2]) ? x[2] : x[2] && x[2].result)) }, { font: ar({ bold }), numFmt: ACC, border: bordo });
    });
    if (Q) {
      set('A18', 'QUOTE DA VERSARE', { font: ar({ bold: true, size: 12 }) });
      set('A19', Q.soci.length + (Q.soci.length === 1 ? ' socio' : ' soci') + ' (dettaglio nel foglio «Quote da versare»)', { font: ar() });
      set('B19', Q.totale, { font: ar({ bold: true }), numFmt: ACC });
      set('A20', 'di cui mesi precedenti', { font: ar() }); set('B20', Q.scadute, { font: ar(), numFmt: ACC });
      set('A21', 'di cui mese in corso (' + meseNome(Q.ora) + ')', { font: ar() }); set('B21', Q.meseCorrente, { font: ar(), numFmt: ACC });
      const wq = wb.addWorksheet('Quote da versare', { views: [{ state: 'frozen', ySplit: 1 }] });
      [34, 22, 14, 18, 12].forEach((w, i) => { wq.getColumn(i + 1).width = w; });
      ['Socio', 'Corso', 'Voce', 'Mese', 'Importo'].forEach((h, i) => { const c = wq.getRow(1).getCell(i + 1); c.value = h; c.font = ar({ bold: true }); c.border = bordo; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EDE7' } }; });
      let r = 2;
      Q.soci.forEach((x) => {
        x.voci.forEach((v, i) => {
          const row = wq.getRow(r++);
          [i === 0 ? x.nomeReg : '', v.foglio || '', v.voce === 'assoc' ? 'Iscrizione' : 'Quota mensile', v.mese ? meseNome(v.mese) : '', v.importo].forEach((val, j) => {
            const c = row.getCell(j + 1); c.value = val; c.font = ar({ bold: j === 0 }); c.border = bordo; if (j === 4) c.numFmt = ACC;
          });
        });
      });
      const tr = wq.getRow(r);
      tr.getCell(1).value = 'TOTALE'; tr.getCell(1).font = ar({ bold: true });
      tr.getCell(5).value = { formula: 'SUM(E2:E' + (r - 1) + ')', result: Q.totale }; tr.getCell(5).font = ar({ bold: true }); tr.getCell(5).numFmt = ACC;
      wq.pageSetup = { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' };
    }
    ws.pageSetup = { orientation: 'portrait', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1 };
    return wb;
  }

  // ---------------------------------------------------------------- Excel: registro pagamenti, situazione soci, anagrafica, ricevute
  const XLSX_T = { style: 'thin' };
  const BORDO = { left: XLSX_T, right: XLSX_T, top: XLSX_T, bottom: XLSX_T };
  const MEZZO_COLORE = { sumup: 'FF92D050', banca: 'FFFFFF00', paypal: 'FFFFC000', satispay: 'FF00B0F0' };
  const GRIGIO_REG = { theme: 0, tint: -0.4999847407452621 }; // bianco scurito al 50%, come nel registro
  const pieno = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: typeof c === 'string' ? { argb: c } : c });
  const ggmm = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
  const impBreve = (v) => (Math.abs(v - Math.round(v)) < 0.005 ? String(Math.round(v)) : fmt(v));
  function nomiFogli() {
    const usati = new Set();
    return (n) => {
      const b = clean(String(n || '').replace(/[[\]:*?/\\]/g, ' ')).slice(0, 31) || 'Foglio';
      let x = b, k = 2;
      while (usati.has(x.toLowerCase())) x = b.slice(0, 28) + ' ' + k++;
      usati.add(x.toLowerCase());
      return x;
    };
  }
  // il registro pagamenti come il file originale: un foglio per corso, nelle celle la data del pagamento
  // (e l'importo se diverso dalla quota), colore del mezzo di pagamento, in grigio i mesi da non incassare,
  // legenda dei colori in fondo. Il file si può ricaricare nel Bilancio.
  function registroWorkbook(ExcelJS, L, s) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    const mesi = mesiEsercizio(s);
    const ar = (sz, o) => ({ name: 'Arial', size: sz, ...(o || {}) });
    const online = L.origine === 'online';
    const nomeFoglio = nomiFogli();
    (L.fogli || []).forEach((f) => {
      const rows = (L.righe || []).filter((r) => r.foglio === f.nome).map((r) => ({ r, celle: new Map() }));
      const perRiga = new Map(), perNome = new Map();
      rows.forEach((x) => { if (!online && x.r.riga) perRiga.set(x.r.riga, x); const k = normNome(x.r.nomeReg); if (!perNome.has(k)) perNome.set(k, x); });
      const pag = (L.pagamenti || []).filter((p) => p.foglio === f.nome).map((p) => ({ p, rosso: false }))
        .concat((L.saltati || []).filter((p) => p.foglio === f.nome).map((p) => ({ p, rosso: true })));
      let nMesi = Math.min(mesi.length, (f.mesi && f.mesi.length) || 11);
      pag.forEach((y) => {
        const p = y.p;
        let x = (!online && p.riga && perRiga.get(p.riga)) || perNome.get(normNome(p.nomeReg));
        if (!x) {
          x = { r: { foglio: f.nome, nomeReg: p.nomeReg, assoc: false, mesi: [], cert: '', scad: null }, celle: new Map() };
          rows.push(x); perNome.set(normNome(p.nomeReg), x);
        }
        const key = p.voce === 'assoc' ? 'I' : p.mese || '?';
        if (p.voce !== 'assoc' && mesi.indexOf(p.mese) >= nMesi) nMesi = mesi.indexOf(p.mese) + 1;
        if (!x.celle.has(key)) x.celle.set(key, []);
        x.celle.get(key).push(y);
      });
      const ms = mesi.slice(0, nMesi);
      const last = 5 + ms.length;
      const ws = wb.addWorksheet(nomeFoglio(f.nome), {
        views: [{ zoomScale: 130 }],
        pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, verticalCentered: true, margins: { left: 0.25, right: 0.25, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } }
      });
      larghezze(ws, LARGHEZZE['reg:' + f.nome] ? 'reg:' + f.nome : 'reg:');
      for (let c = 6; c <= last; c++) if (!ws.getColumn(c).width) ws.getColumn(c).width = 7.33203125;
      ws.mergeCells(1, 1, 1, last);
      const t1 = ws.getCell(1, 1);
      t1.value = f.titolo || f.nome; t1.font = ar(20, { bold: true }); t1.alignment = { horizontal: 'center' };
      ws.getRow(1).height = 24.6;
      const h2 = ws.getRow(2);
      h2.height = 15;
      ['', 'Nominativo', 'cert.', 'data scad.', 'I'].concat(ms.map((ym) => INIZIALI_MESI[Number(ym.slice(5, 7)) - 1])).forEach((v, i) => {
        const c = h2.getCell(i + 1);
        c.value = v || null; c.border = BORDO;
        c.font = ar(i === 2 || i === 3 || i === 0 ? 10 : 12);
        if (i >= 2) c.alignment = { horizontal: 'center' };
        if (i >= 4) c.numFmt = '@';
      });
      const atteso = (p) => (p.voce === 'assoc' ? num(s.par && s.par.quotaAssoc) : isNum(f.quota) ? Number(f.quota) : null);
      const testo = (p) => {
        if (!online) return p.testo || '';
        const d = ggmm(p.data);
        const a = atteso(p);
        return clean(d + (isNum(p.importo) && (a === null || Math.abs(Number(p.importo) - a) > 0.005) ? ' ' + impBreve(Number(p.importo)) : ''));
      };
      rows.forEach((x, k) => {
        const row = ws.getRow(k + 3);
        row.height = 15;
        const r = x.r;
        for (let c = 1; c <= last; c++) { const cell = row.getCell(c); cell.border = BORDO; cell.font = ar(c === 2 || c >= 5 ? 12 : 10); if (c >= 3) cell.alignment = { horizontal: 'center' }; if (c >= 5) cell.numFmt = '@'; }
        row.getCell(1).value = k + 1;
        row.getCell(2).value = r.nomeReg || null;
        row.getCell(3).value = r.cert || null;
        if (r.scad) { row.getCell(4).value = toDate(r.scad); row.getCell(4).numFmt = DATEF; }
        row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CERT_ARGB[statoCert(r.scad, oggiISO()).fase] } };
        const metti = (c, key, grigia) => {
          const cell = row.getCell(c);
          const lista = x.celle.get(key);
          if (lista && lista.length) {
            cell.value = lista.map((y) => testo(y.p)).filter(Boolean).join(' ') || null;
            const y = lista[0];
            const col = y.rosso ? 'FFFF0000' : (y.p.colore && /^[0-9A-F]{8}$/.test(y.p.colore) ? y.p.colore : MEZZO_COLORE[y.p.mezzo]);
            if (col) cell.fill = pieno(col);
            if (!y.rosso && y.p.mezzo === 'allenatore') cell.font = ar(12, { bold: true, color: { argb: 'FFC00000' } });
          } else if (grigia) cell.fill = pieno(GRIGIO_REG);
        };
        metti(5, 'I', r.assoc);
        ms.forEach((ym, i) => metti(6 + i, ym, (r.mesi || []).includes(ym)));
      });
      // legenda dei colori, come in fondo ai fogli originali
      const lr = ws.getRow(rows.length + 5);
      [['SATISPAY', 'FF00B0F0'], ['POS', 'FF92D050'], ['BANCA', 'FFFFFF00'], ['CASH', null], ['PAYPAL', 'FFFFC000']].forEach(([v, col], i) => {
        const c = lr.getCell(5 + i);
        c.value = v; c.font = ar(10); c.alignment = { horizontal: 'center' }; c.border = BORDO;
        if (col) c.fill = pieno(col);
      });
    });
    if (!wb.worksheets.length) wb.addWorksheet('Registro').getCell('A1').value = 'Nessun corso nel registro.';
    return wb;
  }
  // situazione soci: colonne come nel registro pagamenti (N., Nominativo, I, mesi), una riga per socio
  function situazioneSociWorkbook(ExcelJS, list, s, opz) {
    const o = opz || {};
    const mesi = mesiEsercizio(s);
    const now = o.mese || mesi[0];
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    const ar = (sz, x) => ({ name: 'Arial', size: sz, ...(x || {}) });
    const ws = wb.addWorksheet('Situazione soci', {
      views: [{ state: 'frozen', xSplit: 2, ySplit: 2, zoomScale: 130 }],
      pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, printTitlesRow: '1:2', margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } }
    });
    ws.properties.defaultColWidth = 8.88671875;
    const last = 4 + mesi.length;
    ws.getColumn(1).width = 3.109375;
    ws.getColumn(2).width = 35.33203125;
    for (let c = 3; c < last; c++) ws.getColumn(c).width = 7.33203125;
    ws.getColumn(last).width = 9.5546875;
    ws.mergeCells(1, 1, 1, last);
    const t1 = ws.getCell(1, 1);
    t1.value = 'SITUAZIONE SOCI – ESERCIZIO ' + s.es + (o.oggi ? ' – al ' + fmtData(o.oggi) : '');
    t1.font = ar(16, { bold: true }); t1.alignment = { horizontal: 'center' };
    ws.getRow(1).height = 24.6;
    ['', 'Nominativo', 'I'].concat(mesi.map((ym) => INIZIALI_MESI[Number(ym.slice(5, 7)) - 1]), ['Versato €']).forEach((v, i) => {
      const c = ws.getCell(2, i + 1);
      c.value = v || null; c.font = ar(i === last - 1 ? 10 : 12); c.border = BORDO; if (i >= 2) c.alignment = { horizontal: 'center' };
    });
    const ROSSO = 'FFFFC7CE';
    list.forEach((x, k) => {
      const row = ws.getRow(k + 3);
      row.height = 15;
      const ni = nonIncassareSocio(s, x.nome);
      for (let c = 1; c <= last; c++) { const cell = row.getCell(c); cell.border = BORDO; cell.font = ar(c === 1 || c === last ? 10 : 12); if (c >= 3) cell.alignment = { horizontal: 'center' }; if (c >= 3 && c < last) cell.numFmt = '@'; }
      row.getCell(1).value = k + 1;
      row.getCell(2).value = x.nome;
      const ci = row.getCell(3);
      if (x.assoc.length) ci.value = ggmm(x.assoc[x.assoc.length - 1].data);
      else ci.fill = pieno(ni.assoc ? GRIGIO_REG : ROSSO);
      const anyPart = x.mesi.size > 0;
      mesi.forEach((ym, i) => {
        const cell = row.getCell(4 + i);
        if (x.mesi.has(ym)) {
          const v = x.part.find((p) => p.mesi.includes(ym));
          cell.value = v ? ggmm(v.data) : '✓';
          if (x.forzati && x.forzati.has(ym)) cell.font = ar(12, { italic: true });
        } else if (ni.mesi.has(ym)) cell.fill = pieno(GRIGIO_REG);
        else if (anyPart && ym <= now) cell.fill = pieno(ROSSO);
      });
      const tv = row.getCell(last);
      tv.value = r2(x.totale); tv.numFmt = ACC; tv.alignment = { horizontal: 'right' };
    });
    const base = list.length + 5;
    [['data', null, 'pagato: data del pagamento (in corsivo se segnato a mano)'], ['', ROSSO, 'da versare / scaduto'], ['', GRIGIO_REG, 'da non incassare (grigio nel registro o segnato a mano)']].forEach(([v, col, txt], i) => {
      const c = ws.getCell(base + i, 3);
      c.value = v || null; c.border = BORDO; c.font = ar(10); c.alignment = { horizontal: 'center' };
      if (col) c.fill = pieno(col);
      const d = ws.getCell(base + i, 4); d.value = txt; d.font = ar(10);
    });
    return wb;
  }
  // anagrafica soci come il foglio DATI della maschera delle ricevute (stesse colonne e larghezze);
  // in K il nome nel Libro Giornale, in L le note. Si può reimportare con «Importa dal foglio DATI».
  function anagraficaWorkbook(ExcelJS, list, opz) {
    const o = opz || {};
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    const ws = wb.addWorksheet('DATI', { views: [{ state: 'frozen', ySplit: 1 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' } });
    larghezze(ws, 'DATI');
    ws.getColumn(12).width = 40;
    const ar = (x) => ({ name: 'Arial', size: 10, ...(x || {}) });
    const tit = ['SOCIO', 'RICEVUTO DA (CHI PAGA)', 'CODICE FISCALE', 'DISCIPLINA', 'MINORE', 'NATO A', 'NATO IL', 'RESIDENTE A', 'QUOTA MENSILE', 'TELEFONO', 'NOME NEL LIBRO GIORNALE', 'NOTE'];
    tit.forEach((v, i) => { const c = ws.getCell(1, i + 1); c.value = v; c.font = ar({ bold: true }); c.fill = pieno('FFE2EDE7'); c.border = { bottom: XLSX_T }; c.alignment = { vertical: 'middle' }; });
    list.forEach((a, k) => {
      const row = ws.getRow(k + 2);
      const v = [a.socio, a.pagatore, a.cf, a.disciplina, a.minore, a.natoA, a.natoIl ? toDate(a.natoIl) : null, a.residenza,
        isNum(a.quota) ? Number(a.quota) : null, clean(a.telefono || '') || (a.senzaTelefono ? 'SENZA NUMERO TELEFONICO' : null),
        (o.link && o.link.get(a.id)) || a.contabilita || null, a.note || null];
      v.forEach((val, i) => {
        const c = row.getCell(i + 1);
        c.value = val === '' || val === undefined ? null : val;
        c.font = ar();
        if (val instanceof Date) c.numFmt = DATEF;
      });
    });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: tit.length } };
    return wb;
  }
  // ricevute emesse e quote ancora senza ricevuta; ogni colonna ha la larghezza del campo corrispondente
  // nella maschera delle ricevute (fogli MASCHERA e DATI) o nel Libro Giornale
  function ricevuteWorkbook(ExcelJS, emesse, senza, s, titolo) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Bilancio ASD';
    const ar = (x) => ({ name: 'Arial', size: 10, ...(x || {}) });
    const foglio = (nome, col, righe) => {
      const ws = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 2 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:2' } });
      ws.mergeCells(1, 1, 1, col.length);
      const t1 = ws.getCell(1, 1);
      t1.value = (titolo || 'RICEVUTE') + ' – ' + nome.toUpperCase() + ' – ESERCIZIO ' + s.es;
      t1.font = ar({ bold: true, size: 12 });
      col.forEach(([t, w], i) => {
        ws.getColumn(i + 1).width = w;
        const c = ws.getCell(2, i + 1);
        c.value = t; c.font = ar({ bold: true }); c.fill = pieno('FFE2EDE7'); c.border = { bottom: XLSX_T }; c.alignment = { vertical: 'middle', wrapText: true };
      });
      righe.forEach((v, k) => {
        const row = ws.getRow(k + 3);
        v.forEach((val, i) => {
          const c = row.getCell(i + 1);
          c.value = val === '' || val === undefined ? null : val;
          c.font = ar();
          if (val instanceof Date) { c.numFmt = DATEF; c.alignment = { horizontal: 'center' }; }
          if (col[i][2] === 'eur') c.numFmt = ACC;
        });
      });
      ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: col.length } };
      return ws;
    };
    foglio('Ricevute emesse', [
      ['N. RICEVUTA', 11.109375], ['DATA', 10.109375], ['RICEVUTO DA', 28.88671875], ['CODICE FISCALE', 20.109375], ['IMPORTO €', 17, 'eur'],
      ['CAUSALE', 59.6640625], ['PERIODO DAL', 10.109375], ['AL', 10.109375], ['DISCIPLINA', 17.21875], ['MINORE', 28.5546875],
      ['NATO A', 22.44140625], ['NATO IL', 10.109375], ['RESIDENTE A', 46.44140625], ['SOCIO IN CONTABILITÀ', 28.88671875], ['N. OPERAZIONE', 12.109375], ['STATO', 17]
    ], emesse.map((r) => [r.numero, toDate(r.data), r.pagatore, r.cf, isNum(r.importo) ? r2(r.importo) : null, r.causale, toDate(r.dal), toDate(r.al), r.disciplina, r.minore,
      r.natoA, toDate(r.natoIl), r.residenza, r.socio, r.op ? r.op._n : null, [r.stampata ? 'stampata' : '', r.inviata ? 'WhatsApp' : ''].filter(Boolean).join(', ')]));
    foglio('Quote senza ricevuta', [['N. OPERAZIONE', 12.109375], ['DATA', 12.33203125], ['SOCIO', 28.88671875], ['IMPORTO €', 12.33203125, 'eur']],
      senza.map((x) => [x.op._n, toDate(x.op.data), x.socio, isNum(x.importo) ? r2(x.importo) : null]));
    return wb;
  }

  // ---------------------------------------------------------------- rendiconti come immagine (JPG)
  // stessa impaginazione dei fogli Excel: colonne A–E larghe come nel file originale, Book Antiqua,
  // stesse righe, stessi grassetti e stesse celle evidenziate in giallo
  function reportSVG(tipo, s, K) {
    const U = 15; // pixel per unità di larghezza di colonna di Excel (circa 7 pixel a 100%)
    const k = U / 7;
    const px = (ptv) => ptv * 96 / 72 * k;
    const foglio = tipo === 'sp' ? 'Stato Patrimoniale' : 'Rendiconto Economico';
    const lw = {};
    LARGHEZZE[foglio][0].split(' ').forEach((x) => { const [c, w] = x.split(':'); lw[c] = Number(w); });
    const cw = [lw.A, lw.B, 8.43, lw.D, lw.E].map((w) => w * U);
    const M = 48;
    const W = Math.round(cw.reduce((a, b) => a + b, 0) + 2 * M);
    const cx = [M]; cw.forEach((w, i) => cx.push(cx[i] + w));
    const R = new Map();
    const riga = (r) => { if (!R.has(r)) R.set(r, { h: 13.8, celle: [] }); return R.get(r); };
    const cella = (r, c, v, o) => { riga(r).celle.push({ c, v, ...(o || {}) }); };
    const titoloEs = 'ESERCIZIO SOCIALE ' + s.es;
    const titoli = (t1) => {
      cella(1, -1, t1, { sz: 24 }); riga(1).h = 31.2;
      cella(2, -1, titoloEs, { sz: 20 }); riga(2).h = 25.8;
    };
    let last;
    if (tipo !== 'sp') {
      const re = K.re;
      titoli('RENDICONTO ECONOMICO');
      riga(6).h = 18;
      cella(6, 0, 'COSTI', { sz: 14, b: 1 }); cella(6, 3, 'RICAVI', { sz: 14, b: 1 });
      const lay = (sezioni, cL, cV) => {
        let r = 8;
        sezioni.forEach((sez) => {
          const rs = r++;
          sez.gruppi.forEach((g) => {
            const rg = r++;
            if (g.single) {
              const c = g.voci[0];
              cella(rg, cL, c && c.label !== g.label ? c.label : g.label, { b: 1 }); cella(rg, cV, c ? c.v : 0, { b: 1, n: 1 });
            } else {
              cella(rg, cL, g.label, { b: 1 }); cella(rg, cV, g.v, { b: 1, n: 1 });
              g.voci.forEach((vo) => { cella(r, cL, vo.label); cella(r, cV, vo.v, { n: 1 }); r++; });
            }
            r++;
          });
          cella(rs, cL, sez.label, { b: 1 }); cella(rs, cV, sez.v, { b: 1, n: 1 });
        });
        return r;
      };
      const T = Math.max(lay(re.costi, 0, 1), lay(re.ricavi, 3, 4));
      const tot = (r, c, v, o) => cella(r, c, v, { b: 1, ...(o || {}) });
      tot(T, 0, 'Totale costi'); tot(T, 1, re.totC, { n: 1 }); tot(T, 3, 'Totale ricavi'); tot(T, 4, re.totR, { n: 1 });
      tot(T + 1, 0, 'Avanzo d\'esercizio'); tot(T + 1, 1, re.avanzo, { n: 1 }); tot(T + 1, 3, '(Disavanzo d\'esercizio)'); tot(T + 1, 4, re.disavanzo, { n: 1 });
      tot(T + 2, 0, 'Totale a pareggio'); tot(T + 2, 1, re.totC + re.avanzo, { n: 1 }); tot(T + 2, 3, 'Totale a pareggio'); tot(T + 2, 4, re.totR + re.disavanzo, { n: 1 });
      tot(T + 5, 0, 'RIEPILOGO');
      tot(T + 7, 0, 'TOTALE RICAVI'); tot(T + 7, 1, re.totR, { n: 1, giallo: 1 });
      tot(T + 9, 0, 'TOTALE COSTI'); tot(T + 9, 1, re.totC, { n: 1, giallo: 1 });
      tot(T + 11, 0, 'SALDO FINALE'); tot(T + 11, 1, re.saldo, { n: 1, giallo: 1 });
      last = T + 11;
    } else {
      const sp = K.sp;
      titoli('STATO PATRIMONIALE');
      riga(5).h = 18;
      cella(5, 0, 'ATTIVITÀ', { sz: 14, b: 1 }); cella(5, 3, ' PASSIVITÀ', { sz: 14, b: 1 });
      const lay = (gruppi, cL, cV) => {
        let r = 7;
        gruppi.forEach((g) => {
          cella(r, cL, g.label, { b: 1 }); cella(r, cV, g.v, { b: 1, n: 1, giallo: !!g.evid });
          r++;
          g.voci.forEach((vo) => { cella(r, cL, vo.label); cella(r, cV, vo.v, { n: 1 }); r++; });
          r++;
        });
        return r;
      };
      const TS = Math.max(lay(sp.attivo, 0, 1), lay(sp.passivo, 3, 4));
      cella(TS, 0, 'TOTALE ATTIVITÀ', { b: 1 }); cella(TS, 1, sp.totA, { b: 1, n: 1 });
      cella(TS, 3, 'TOTALE PASSIVITÀ', { b: 1 }); cella(TS, 4, sp.totP, { b: 1, n: 1 });
      cella(TS + 1, 0, 'Disavanzo dell’esercizio'); cella(TS + 1, 1, sp.disavanzo, { n: 1 });
      cella(TS + 1, 3, 'Avanzo dell’esercizio'); cella(TS + 1, 4, sp.avanzo, { n: 1 });
      cella(TS + 2, 3, 'Fondo comune'); cella(TS + 2, 4, num(s.fondo), { n: 1 });
      cella(TS + 4, 0, 'A PAREGGIO', { b: 1 }); cella(TS + 4, 1, sp.parA, { b: 1, n: 1 });
      cella(TS + 4, 3, 'A PAREGGIO', { b: 1 }); cella(TS + 4, 4, sp.parP, { b: 1, n: 1 });
      last = TS + 4;
    }
    const FONT = "'Book Antiqua', 'Palatino Linotype', Palatino, 'URW Palladio L', P052, 'TeX Gyre Pagella', Georgia, serif";
    let y = M, body = '';
    for (let r = 1; r <= last; r++) {
      const x = riga(r);
      const h = px(x.h);
      x.celle.forEach((c) => {
        const fs = px(c.sz || 10);
        const base = y + h / 2 + fs * 0.34;
        const pes = c.b ? ' font-weight="700"' : '';
        if (c.c < 0) {
          body += '<text x="' + (W / 2) + '" y="' + base.toFixed(1) + '" font-size="' + fs.toFixed(1) + '" text-anchor="middle"' + pes + '>' + xmlEsc(c.v) + '</text>';
          return;
        }
        const x0 = cx[c.c], w = cw[c.c], pad = 3 * k;
        if (c.n) {
          if (c.giallo) body += '<rect x="' + x0.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" fill="#FFFF00"/>';
          const v = num(c.v);
          const tx = Math.abs(v) < 0.005 ? '-' : fmt(v);
          body += '<text x="' + (x0 + w - pad - (Math.abs(v) < 0.005 ? 6 * k : 0)).toFixed(1) + '" y="' + base.toFixed(1) + '" font-size="' + fs.toFixed(1) + '" text-anchor="end"' + pes + '>' + xmlEsc(tx) + '</text>';
        } else {
          const t = String(c.v == null ? '' : c.v);
          const stima = t.length * fs * (c.b ? 0.53 : 0.49);
          const lim = (c.sz ? w + cw[c.c + 1] : w) - 2 * pad;
          const fit = stima > lim ? ' textLength="' + lim.toFixed(1) + '" lengthAdjust="spacingAndGlyphs"' : '';
          body += '<text x="' + (x0 + pad).toFixed(1) + '" y="' + base.toFixed(1) + '" font-size="' + fs.toFixed(1) + '"' + pes + fit + '>' + xmlEsc(t) + '</text>';
        }
      });
      y += h;
    }
    const H = Math.round(y + M);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<rect width="100%" height="100%" fill="#fff"/><g font-family="' + FONT.replace(/"/g, '&quot;') + '" fill="#000">' + body + '</g></svg>';
    return { svg, width: W, height: H };
  }

  // ---------------------------------------------------------------- Excel: importazione
  function cellVal(cell) {
    if (!cell) return null;
    if (cell.isMerged && cell.master && cell.master.address !== cell.address) return null;
    let v = cell.value;
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('result' in v) v = v.result;
      else if (v.richText) v = v.richText.map((t) => t.text).join('');
      else if ('text' in v) v = v.text;
      else if (v.error) v = null;
      else if ('formula' in v || 'sharedFormula' in v) v = null;
    }
    if (v && typeof v === 'object' && v.error) v = null;
    return v === undefined ? null : v;
  }
  function formulaSemplice(cell) {
    const v = cell && cell.value;
    if (v && typeof v === 'object' && typeof v.formula === 'string' && /^[\d.,+\-\s]+$/.test(v.formula)) {
      return r2(v.formula.replace(/\s/g, '').split(/(?=[+-])/).reduce((t, p) => t + Number(p), 0));
    }
    return null;
  }
  function dateISO(v) {
    if (v instanceof Date) {
      return v.getUTCFullYear() + '-' + String(v.getUTCMonth() + 1).padStart(2, '0') + '-' + String(v.getUTCDate()).padStart(2, '0');
    }
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
      return dateISO(d);
    }
    if (typeof v === 'string') {
      const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(v.trim());
      if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
      if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
    }
    return null;
  }
  function importaWorkbook(wb, opts) {
    const o = opts || {};
    const lg = wb.getWorksheet('Libro Giornale');
    if (!lg) throw new Error('Nel file manca il foglio «Libro Giornale».');
    const t2 = String(cellVal(lg.getCell('A2')) || '');
    const m = /(\d{4})\s*[-\/]\s*(\d{4})/.exec(t2);
    const es = m ? m[1] + '-' + m[2] : (o.es || '2026-2027');
    const s = nuoveImpostazioni(es);
    const ops = [];
    let cur = null;
    const maxR = lg.actualRowCount ? Math.max(lg.rowCount, lg.actualRowCount) : lg.rowCount;
    for (let r = 5; r <= maxR; r++) {
      const row = lg.getRow(r);
      const a = cellVal(row.getCell(1));
      const desc = cellVal(row.getCell(3));
      const d = cellVal(row.getCell(4));
      const e = cellVal(row.getCell(5));
      const f = cellVal(row.getCell(6));
      const g = cellVal(row.getCell(7));
      if (isNum(a) && typeof a !== 'boolean') {
        cur = { n: Number(a), data: dateISO(cellVal(row.getCell(2))), righe: [] };
        ops.push(cur);
      }
      if (!cur) continue;
      if ((desc !== null && desc !== '') || isNum(d) || isNum(e) || (f !== null && f !== '')) {
        cur.righe.push({
          desc: desc == null ? '' : clean(desc),
          dare: isNum(d) && Number(d) !== 0 ? r2(d) : null,
          avere: isNum(e) && Number(e) !== 0 ? r2(e) : null,
          conto: f == null ? '' : clean(f),
          ...((lr) => (lr && lr.bis ? { ric: lr.n, ricBis: lr.bis } : { ric: lr ? lr.n : null }))(leggiNumeroRic(g))
        });
      }
    }
    // "Raccolte pubbliche di fondi" nel file originale vale sia come costo (in Dare) sia come ricavo (in Avere):
    // le righe in Dare vanno sul conto di costo, così i rendiconti coincidono con quelli del file
    ops.forEach((op) => op.righe.forEach((r) => {
      if (r.conto === 'Raccolte pubbliche di fondi' && r.dare && !r.avere) r.conto = 'Spese per raccolte pubbliche di fondi';
    }));
    // descrizioni del Registro Cassa
    const descCassa = new Map();
    const cs = wb.getWorksheet('Cassa');
    if (cs) {
      for (let r = 8; r <= cs.rowCount; r++) {
        const n = cellVal(cs.getCell(r, 1)), dsc = cellVal(cs.getCell(r, 3));
        if (isNum(n) && dsc) descCassa.set(Number(n), clean(dsc));
      }
    }
    const bb = wb.getWorksheet('Bilancio Banche');
    if (bb) {
      s.saldi.cassa = r2(num(cellVal(bb.getCell('B6'))));
      s.saldi.banca = r2(num(cellVal(bb.getCell('B7'))));
    }
    const sp = wb.getWorksheet('Stato Patrimoniale');
    if (sp) {
      for (let r = 1; r <= Math.min(sp.rowCount, 200); r++) {
        if (clean(cellVal(sp.getCell(r, 4))).toLowerCase() === 'fondo comune') {
          const c = sp.getCell(r, 5);
          const v = cellVal(c);
          s.fondo = isNum(v) ? r2(v) : (formulaSemplice(c) || 0);
          break;
        }
      }
    }
    const rc = wb.getWorksheet('Rendiconto per Cassa');
    if (rc) {
      const codes = new Set(RPC_CODES.map((x) => x.code));
      for (let r = 1; r <= Math.min(rc.rowCount, 200); r++) {
        const cl = clean(cellVal(rc.getCell(r, 1))), cr = clean(cellVal(rc.getCell(r, 6)));
        if (codes.has(cl)) { const v = cellVal(rc.getCell(r, 4)); if (isNum(v) && Number(v) !== 0) s.rpcPrec[cl] = r2(v); }
        if (codes.has(cr)) { const v = cellVal(rc.getCell(r, 9)); if (isNum(v) && Number(v) !== 0) s.rpcPrec[cr] = r2(v); }
      }
    }
    const uc = wb.getWorksheet('UTILIZZO CONTRIBUTI');
    if (uc) {
      for (let r = 2; r <= Math.min(uc.rowCount, 500); r++) {
        const a = cellVal(uc.getCell(r, 1)), b = cellVal(uc.getCell(r, 2)), c = cellVal(uc.getCell(r, 3)), d = cellVal(uc.getCell(r, 4));
        if (a || isNum(b)) s.contributi.entrate.push({ desc: clean(a), importo: r2(num(b)) });
        if (c || isNum(d)) s.contributi.uscite.push({ desc: clean(c), importo: r2(num(d)) });
      }
    }
    // conti non presenti nel piano predefinito
    const cm = contoMap(s);
    const nuovi = new Map();
    ops.forEach((op) => op.righe.forEach((r) => {
      if (!r.conto || cm.has(r.conto)) return;
      const x = nuovi.get(r.conto) || { d: 0, a: 0 };
      x.d += num(r.dare); x.a += num(r.avere);
      nuovi.set(r.conto, x);
    }));
    nuovi.forEach((x, nome) => { s.conti.push({ n: nome, t: x.d >= x.a ? 'C' : 'R', g: '', rpc: '' }); });
    // operazioni finali: se un numero è ripetuto o fuori sequenza vale la posizione nel giornale
    // (il Registro Cassa è numerato in sequenza), e la differenza viene segnalata
    const seen = new Set();
    const base = ops.length ? ops[0].n : 0;
    const numerazione = [];
    const out = ops.map((op, i) => {
      const atteso = base + i;
      if (op.n !== atteso) numerazione.push({ scritto: op.n, atteso, desc: (op.righe[0] || {}).desc || '' });
      let id = 'i' + String(atteso).padStart(4, '0');
      while (seen.has(id)) id += 'b';
      seen.add(id);
      return {
        id, ord: i, data: op.data, righe: op.righe,
        descCassa: descCassa.get(atteso) || null,
        tipo: i === 0 && op.n === 0 ? 'apertura' : 'importata'
      };
    });
    return { settings: s, ops: out, contiAggiunti: Array.from(nuovi.keys()), numerazione };
  }

  // ---------------------------------------------------------------- nuovo esercizio
  function nuovoEsercizio(s, ops) {
    const K = calcola(s, ops);
    const [y1, y2] = s.es.split('-').map(Number);
    const ns = JSON.parse(JSON.stringify(s));
    ns.es = (y1 + 1) + '-' + (y2 + 1);
    ns.inizio = (Number(s.inizio.slice(0, 4)) + 1) + s.inizio.slice(4);
    ns.fine = (Number(s.fine.slice(0, 4)) + 1) + s.fine.slice(4);
    ns.saldi = { cassa: K.cassa.finale.cassa, banca: K.cassa.finale.banca };
    ns.fondo = r2(num(s.fondo) + K.re.saldo);
    ns.rpcPrec = {};
    delete ns.rpcRighe; // le imputazioni confermate riga per riga valgono solo per le operazioni del loro esercizio
    Object.keys(K.rpc.codes.cur).forEach((k) => { if (Math.abs(K.rpc.codes.cur[k]) > 0.004) ns.rpcPrec[k] = K.rpc.codes.cur[k]; });
    const avanzo = K.re.saldo;
    const apertura = {
      id: 'a' + ns.es.replace('-', ''), ord: 0, data: null, tipo: 'apertura', descCassa: null,
      righe: avanzo >= 0
        ? [{ desc: 'Avanzo dell’esercizio ' + s.es, dare: r2(avanzo), avere: null, conto: "Avanzo dell'esercizio", ric: null },
          { desc: 'Accantonamento a fondo comune', dare: null, avere: r2(avanzo), conto: 'Fondo comune', ric: null }]
        : [{ desc: 'Utilizzo fondo comune', dare: r2(-avanzo), avere: null, conto: 'Fondo comune', ric: null },
          { desc: 'Disavanzo dell’esercizio ' + s.es, dare: null, avere: r2(-avanzo), conto: 'Disavanzo dell’esercizio', ric: null }]
    };
    return { settings: ns, apertura, riepilogo: { saldi: ns.saldi, fondo: ns.fondo, avanzo } };
  }

  // ---- certificato medico: verde oltre 60 giorni, giallo sopra i 30 e fino a 60, arancione da 30 giorni in giù
  // (come i due avvisi), rosso se scaduto o mancante. Chi non ha la data di scadenza non ha consegnato il certificato.
  const CERT_GIALLO = 60, CERT_ARANCIO = 30;
  const CERT_ARGB = { verde: 'FF5DB075', giallo: 'FFFFE14D', arancione: 'FFF7A346', scaduto: 'FFE0574A', mancante: 'FFE0574A' };
  // giorno di calendario a Roma di un istante (le date del Foglio Google arrivano come mezzanotte italiana in UTC)
  function dataRoma(d) {
    try { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  // scadenza in «AAAA-MM-GG» da come arriva (testo, data del foglio, gg/mm/aaaa); '' se non c'è o non è una data
  function dataCert(v) {
    if (v === null || v === undefined || v === '' || v === false || v === true) return '';
    let t;
    if (v instanceof Date) t = isNaN(v) ? '' : dataRoma(v);
    else {
      const s = clean(String(v));
      let m;
      if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s))) t = s;
      else if ((m = /^(\d{4})-(\d{2})-(\d{2})T/.exec(s))) { const d = new Date(s); t = isNaN(d) ? s.slice(0, 10) : dataRoma(d); }
      else if ((m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/.exec(s))) t = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad2(m[2]) + '-' + pad2(m[1]);
      else t = '';
    }
    if (!t) return '';
    const [y, mo, g] = t.split('-').map(Number);
    const d = new Date(Date.UTC(y, mo - 1, g));
    if (y < 2000 || y > 2100 || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== g) return '';
    return t;
  }
  const giorniCert = (da, a) => Math.round((Date.parse(a + 'T12:00:00Z') - Date.parse(da + 'T12:00:00Z')) / 864e5);
  // I minori fino a 6 anni non compiuti non hanno l'obbligo del certificato: fase «esente» (grigio), niente avvisi,
  // fino al giorno del sesto compleanno.
  const CERT_ETA_MIN = 6;
  const fineEsenzioneCert = (nascita) => (nascita ? String(Number(nascita.slice(0, 4)) + CERT_ETA_MIN) + nascita.slice(4, 10) : '');
  // → { fase, scad, giorni } (giorni alla scadenza: 0 il giorno stesso, negativi se scaduto); con la data di nascita
  // anche { nasc } e, per chi ha meno di 6 anni, fase «esente» e { fino } (il sesto compleanno)
  function statoCert(scad, oggi, nascita) {
    const o = oggi || oggiISO();
    const d = dataCert(scad);
    const g = d ? giorniCert(o, d) : null;
    const nasc = dataCert(nascita);
    if (nasc && eta(nasc, o) < CERT_ETA_MIN) return { fase: 'esente', scad: d, giorni: g, nasc, fino: fineEsenzioneCert(nasc) };
    const st = !d ? { fase: 'mancante', scad: '', giorni: null } : { fase: g < 0 ? 'scaduto' : g <= CERT_ARANCIO ? 'arancione' : g <= CERT_GIALLO ? 'giallo' : 'verde', scad: d, giorni: g };
    if (nasc) st.nasc = nasc;
    return st;
  }
  // la scadenza tra il programma e l'app. base = valore dell'app all'ultimo allineamento (undefined: mai allineati).
  // Cambiata da una parte sola vince quella; cambiata da tutte e due (o al primo allineamento) la scadenza più lontana.
  // → { v, prog: il programma va aggiornato, app: l'app va aggiornata }
  function unisciCert(prog, app, base) {
    const p = dataCert(prog), a = dataCert(app);
    const lontana = () => (p && a ? (p > a ? p : a) : p || a);
    let v;
    if (base === undefined) v = lontana();
    else {
      const b = dataCert(base);
      const cp = p !== b, ca = a !== b;
      v = !ca ? p : !cp ? a : p === a ? p : lontana();
    }
    return { v, prog: v !== p, app: v !== a };
  }
  // ---- avvisi su WhatsApp: in scadenza tra 60 e 30 giorni («s60»), entro 30 giorni («s30»), scaduto, mancante.
  // I colori restano quelli delle fasi qui sopra; oltre i 60 giorni nessun messaggio.
  const AVVISO_PRIMO = 60, AVVISO_SECONDO = 30;
  const CERT_AVVISI = ['s60', 's30', 'scaduto', 'mancante'];
  function avvisoCert(st) {
    if (!st || st.fase === 'esente') return '';
    if (st.fase === 'mancante' || st.fase === 'scaduto') return st.fase;
    if (st.giorni === null || st.giorni === undefined) return '';
    return st.giorni <= AVVISO_SECONDO ? 's30' : st.giorni <= AVVISO_PRIMO ? 's60' : '';
  }
  // testo del messaggio WhatsApp: {nome}, {scadenza}, {giorni}, {associazione}
  function testoMsgCert(modello, d) {
    const g = d && d.giorni;
    return String(modello || '')
      .replace(/\{nome\}/g, (d && d.nome) || '')
      .replace(/\{scadenza\}/g, d && d.scad ? fmtData(d.scad) : '')
      .replace(/\{giorni\}/g, g === null || g === undefined ? '' : String(Math.abs(g)))
      .replace(/\{associazione\}/g, (d && d.associazione) || '');
  }

  const Core = {
    CERT_GIALLO, CERT_ARANCIO, dataCert, statoCert, unisciCert, testoMsgCert, CERT_AVVISI, AVVISO_PRIMO, AVVISO_SECONDO, avvisoCert, CERT_ETA_MIN, fineEsenzioneCert,
    r2, num, isNum, clean, fmt, parseImporto, fmtData, oggiISO, addMonths, fineMese, ymLabel, meseNome,
    RE, SP, TIPI, RPC_ROWS, RPC_CODES, CONTI_DEFAULT, rpcSide, rpcSection, gruppiPerTipo,
    nuoveImpostazioni, mesiEsercizio, chiaveMese, contoMap, contoFin, etichetta,
    ordina, numera, totaliOp, saldiConti, valoreConto, registroCassa, descCassaAuto,
    rendicontoEconomico, statoPatrimoniale, rendicontoCassa, calcola, imputazioniCassa, voceCassaConto, chiaveRigaRpc, RPC_DEFINITE, RPC_RIGHE, RPC_FUORI,
    parsePeriodo, formatPeriodo, situazioneSoci, statoSocio, chiaveSocio,
    commissione, scritturaQuote, scritturaSpesa, scritturaIncasso, scritturaGiroconto, prossimaRicevuta, leggiNumeroRic, testoRic, testoRicRiga, rigaConRic, storicoVoci,
    numeroInLettere, normalizzaTelefono, enteDefault, etichettaRicevuta, trovaAnagrafica, ricevutaDaOperazione, ricevutaSVG, importaAnagrafica, unisciAnagrafica, BASKET_LETTERE, BASKET_CORSI, BASKET_NOMI, datiDaCF, cfValido, leggiNascita, eta, idLibro, importaLibro, situazioneLibro, nomeContabile, libroValori, libroWorkbook, larghezzeColonne, reportSVG, registroWorkbook, situazioneSociWorkbook, anagraficaWorkbook, ricevuteWorkbook, FOGLI_BILANCIO, ENTI, enteCorso, entiDaCorsi, corsiSocio, disciplinaDaCorsi, corsiLibro, corsiAutomatici, basketDaCorsi, stessiCorsi, togliNumeriLibro, AGGIUNTE_LIBRO, leggiNumeroLibro, haNumeroLibro, testoNumeroLibro, ordineNumeroLibro, bisLibro, esBreve,
    mesiForzatiOp, sociOperazione, REG_MEZZI, ultimaRicevuta, haRicevuta, serveRicevuta, ordineCronologico, firmaPagamenti, differenzeFirma, pianoModificheApp, cassaBasket, basketDaRegistro, cassaSettore, parteSettoreOp, doppioniOps, doppioniDi, testoDoppio, isAcqui, SETTORI, CENTRI, RIGHE_CENTRI, CRITERI_CENTRI, centriOp, datiCentri, sommaCentri, valoriCentri, prospettoCentri, righeCentriVuote, bilancioCentriWorkbook, fonteCentri, settoriCentri, allenatoriCentri, allenatoreIn, quoteAllenatore, ricaviNetti, ricaviNettiWorkbook, leggiCostiRicaviNetti, leggiRAS, confrontaRAS, rasWorkbook, ESITI_RAS, esclusiEsercizio, leggiEstratto, verificaBanca, verificaBancaWorkbook, ESITI_BANCA, dataEstratto, descBancaBreve, compattaEstratto, estrattoDaCompatto, incassiCorsi, costoCorsoMese, etichettaCorso, corsoAdulti, minoreDaCorsi, isBasket, cassaBasketWorkbook, leggiCassaBasket, abbinaCassaBasket, quoteDaVersare, copiaRegistro, letturaDaCopia, cruscotto, cruscottoWorkbook, contantiDaConsegnare, dataConsegna, leggiRegistro, letturaDaArchivio, confrontaRegistro, registroSalvato, registroDaSalvare, grigio, nonIncassareSalvati, nonIncassareSocio, chiavePagamento, ordiniInserimento, normNome, parseNome, punteggioNome, proponiNome, mezzoScrittura,
    esportaWorkbook, importaWorkbook, nuovoEsercizio,
    nomiContabiliLibro, chiaveNomeCompleto, nomeAppCompleto, libroPerApp, collegamentiApp, nomiDaAllineare, unisciQuote, rinomineRegistro, maiuscola,
    registrazioniNomi, rinominaSocioOp, rinominaSocioImpostazioni
  };
  root.Core = Core;
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
})(typeof window !== 'undefined' ? window : globalThis);

