/* ================================================================
   SEN TEW — PAYROLL ENGINE v1.1 (multi-pays / panafricain)
   Moteur générique de calcul de bulletin de paie.
   Les taux par pays sont stockés dans Supabase (table payroll_configs)
   et modifiables depuis l'admin (Paramètres > Pays) sans toucher au code.
   Si la table est vide/inaccessible, on retombe sur les valeurs par
   défaut ci-dessous (DEFAULT_COUNTRY_CONFIGS), pré-remplies à partir
   de sources officielles quand disponibles.
   ================================================================ */

var PAYROLL = { configs: {}, ready: false };

var DEFAULT_COUNTRY_CONFIGS = {
  SN: {
    code:'SN', name:'Sénégal', currency:'XOF', fiable:true,
    pension_name:'IPRES', pension_employee:5.6, pension_employer:8.4, pension_ceiling:432000,
    family_name:'CSS (prestations familiales)', family_employer:7.0,
    at_mp_name:'Accident du travail', at_mp_employer:2.0,
    other_employer:[{name:'CFCE', rate:3.0}],
    trimf:true,
    ir_brackets:[[0,50000,0],[50000,166667,20],[166667,333333,26],[333333,666667,31],[666667,null,37]],
    notes:'Taux IPRES/CSS confirmés (CLEISS). IR mensuel simplifié. TRIMF calculée séparément.'
  },
  CI: {
    code:'CI', name:"Côte d'Ivoire", currency:'XOF', fiable:false,
    pension_name:'CNPS Retraite', pension_employee:6.3, pension_employer:7.7, pension_ceiling:3375000,
    family_name:'CNPS Prestations familiales', family_employer:5.0,
    at_mp_name:'Accident du travail', at_mp_employer:2.0,
    other_employer:[{name:'CMU (forfait/mois)', flat:1000}],
    trimf:false,
    ir_brackets:[[0,75000,0],[75000,240000,15],[240000,800000,20],[800000,2400000,25],[2400000,null,35]],
    notes:'⚠️ Taux CNPS et barème IGR à FAIRE VALIDER par un comptable ivoirien.'
  },
  CM: {
    code:'CM', name:'Cameroun', currency:'XAF', fiable:false,
    pension_name:'CNPS Pension', pension_employee:4.2, pension_employer:4.2, pension_ceiling:750000,
    family_name:'CNPS Allocations familiales', family_employer:7.0,
    at_mp_name:'Risques professionnels', at_mp_employer:2.5,
    other_employer:[],
    trimf:false,
    ir_brackets:[[0,166667,0],[166667,250000,10],[250000,416667,15],[416667,833333,25],[833333,null,35]],
    notes:'⚠️ IRPP annuel converti en mensuel — à FAIRE VALIDER par un comptable camerounais.'
  },
  ML: {
    code:'ML', name:'Mali', currency:'XOF', fiable:false,
    pension_name:'INPS Vieillesse', pension_employee:3.6, pension_employer:5.4, pension_ceiling:0,
    family_name:'INPS Prestations familiales', family_employer:8.0,
    at_mp_name:'AMO (assurance maladie)', at_mp_employer:3.06,
    other_employer:[],
    trimf:false,
    ir_brackets:[[0,175000,0],[175000,600000,5],[600000,1200000,13],[1200000,1800000,20],[1800000,2400000,28],[2400000,3500000,34],[3500000,null,37]],
    notes:'⚠️ Taux INPS/ITS à FAIRE VALIDER par un comptable malien.'
  },
  AUTRE: {
    code:'AUTRE', name:'Autre pays (personnalisé)', currency:'XOF', fiable:false,
    pension_name:'Caisse retraite', pension_employee:0, pension_employer:0, pension_ceiling:0,
    family_name:'Prestations familiales', family_employer:0,
    at_mp_name:'Accident du travail', at_mp_employer:0,
    other_employer:[],
    trimf:false,
    ir_brackets:[[0,null,0]],
    notes:'Configure librement ce pays depuis Paramètres > Pays (aucun taux pré-rempli).'
  }
};

/* ================= HEURES, MAJORATIONS, CONGÉS (réglables par pays) =================
   Stockés dans payroll_configs.config_json.hours. Mêmes valeurs et mêmes règles que
   les fonctions SQL sentew_payroll_hours_config / sentew_payroll_calc.
   Sénégal : loi n° 2026-18 (art. 241, 244, 245, 249, 254) et CCNI du 30/12/2019
   (art. 26, 49, 72). Autres pays : taux vides, à saisir dans Admin > Pays. */
var PAYROLL_HOUR_LINES = [
  ['hs1','Heures sup. 1re tranche'],['hs2','Heures sup. 2e tranche'],['night','Heures sup. de nuit'],
  ['sunday','Heures sup. dimanche / repos, de jour'],['sunday_night','Heures sup. dimanche / repos, de nuit'],
  ['holiday','Heures sup. jour férié, de jour'],['holiday_night','Heures sup. jour férié, de nuit'],
  ['holiday_normal','Jour férié travaillé, durée normale']
];
var DEFAULT_HOURS_SN = {
  monthly_hours:173.33, leave_days_per_month:2, working_days_month:26,
  lines:[
    {code:'hs1',label:'Heures sup. 41e à 48e heure',rate:15},
    {code:'hs2',label:'Heures sup. au-delà de la 48e heure',rate:40},
    {code:'night',label:'Heures sup. de nuit (22 h - 5 h)',rate:60},
    {code:'sunday',label:'Heures sup. dimanche / repos, de jour',rate:60},
    {code:'sunday_night',label:'Heures sup. dimanche / repos, de nuit',rate:100},
    {code:'holiday',label:'Heures sup. jour férié, de jour',rate:60},
    {code:'holiday_night',label:'Heures sup. jour férié, de nuit',rate:100},
    {code:'holiday_normal',label:'Jour férié travaillé dans les 40 h',rate:0}
  ],
  source:'Loi n° 2026-18 (art. 241, 244, 245, 249, 254) ; CCNI du 30/12/2019 (art. 26, 49, 72). Base 26 jours ouvrables par mois : à valider par un comptable.'
};
function payrollHoursConfig(cfg){
  if(cfg && cfg.hours && typeof cfg.hours==='object' && !Array.isArray(cfg.hours)) return cfg.hours;
  if(!cfg || String(cfg.code||'').toUpperCase()==='SN') return DEFAULT_HOURS_SN;
  return {monthly_hours:null, leave_days_per_month:null, working_days_month:null,
    lines:PAYROLL_HOUR_LINES.map(function(l){return {code:l[0],label:l[1],rate:null};}),
    source:'À renseigner et à valider par un comptable local.'};
}
/* Arrondi au plus proche, identique au round() de PostgreSQL pour des montants positifs. */
function _payRound(x,d){ var f=Math.pow(10,d||0); return Math.floor(x*f+0.5+1e-7)/f; }

function _payrollSupaUrl(){
  if (typeof SUPA !== 'undefined' && SUPA) return SUPA;
  if (typeof SUPA_URL !== 'undefined' && SUPA_URL) return SUPA_URL;
  return 'https://tjqkruhwmjzgfvtouqza.supabase.co';
}
function _payrollKey(){
  if (typeof SUPA_KEY !== 'undefined' && SUPA_KEY) return SUPA_KEY;
  return '';
}

function _payrollAdminToken(){
  try{
    var s = sessionStorage.getItem('sentew_admin') || localStorage.getItem('sentew_admin');
    if(!s) return '';
    var o = JSON.parse(s);
    if(o && o.token) return o.token;
    if(typeof o === 'string' && /^[0-9a-f-]{36}$/i.test(o)) return o;
  }catch(e){}
  return '';
}
/* Les taux viennent de la table payroll_configs : le format historique
   utilise 'other' / 'amount_flat', le format moteur 'other_employer' / 'flat'.
   On accepte les deux pour que le calcul soit identique au serveur. */
function _payrollNormalizeConfig(cfg){
  if(!cfg) return cfg;
  var c = JSON.parse(JSON.stringify(cfg));
  if(!Array.isArray(c.other_employer)){
    var src = Array.isArray(c.other) ? c.other : [];
    c.other_employer = src.map(function(o){
      var x = {name:o.name || 'Autre'};
      if(o.flat != null) x.flat = o.flat;
      else if(o.amount_flat != null && o.amount_flat > 0) x.flat = o.amount_flat;
      if(o.rate != null) x.rate = o.rate;
      return x;
    });
  }
  return c;
}

async function payrollInit(){
  PAYROLL.configs = JSON.parse(JSON.stringify(DEFAULT_COUNTRY_CONFIGS));
  var loaded = false;
  var tok = _payrollAdminToken();
  /* Lecture reservee a l'admin (session verifiee serveur) : plus de lecture directe par cle publique. */
  if(tok){
    try{
      var r = await fetch(_payrollSupaUrl()+'/rest/v1/rpc/sentew_admin_payroll_configs_list', {
        method:'POST',
        headers:{apikey:_payrollKey(), Authorization:'Bearer '+_payrollKey(), 'Content-Type':'application/json'},
        body: JSON.stringify({p_token: tok})
      });
      if(r.ok){
        var j = await r.json().catch(function(){ return null; });
        if(j && j.ok && Array.isArray(j.configs) && j.configs.length){
          j.configs.forEach(function(row){
            PAYROLL.configs[row.code] = _payrollNormalizeConfig(Object.assign({code:row.code, name:row.name, currency:row.currency}, row.config_json || {}));
          });
          loaded = true;
        }
      }
    }catch(e){}
  }
  /* Tant que le script SQL n'est pas execute : ancienne lecture (si encore ouverte). */
  if(!loaded){
    try{
      var r2 = await fetch(_payrollSupaUrl()+'/rest/v1/payroll_configs?select=*', {headers:{apikey:_payrollKey(), Authorization:'Bearer '+_payrollKey()}});
      if(r2.ok){
        var rows = await r2.json();
        if(Array.isArray(rows) && rows.length){
          rows.forEach(function(row){ PAYROLL.configs[row.code] = _payrollNormalizeConfig(row.config_json ? Object.assign({code:row.code,name:row.name,currency:row.currency}, row.config_json) : row); });
        }
      }
    }catch(e){ /* table absente ou fermee => on garde les defaults */ }
  }
  Object.keys(PAYROLL.configs).forEach(function(k){ PAYROLL.configs[k] = _payrollNormalizeConfig(PAYROLL.configs[k]); });
  PAYROLL.ready = true;
  return PAYROLL.configs;
}

async function payrollSaveConfig(code, cfg){
  cfg.code = code;
  var tok = _payrollAdminToken();
  if(!tok) return false;
  try{
    var r = await fetch(_payrollSupaUrl()+'/rest/v1/rpc/sentew_admin_payroll_config_save', {
      method:'POST',
      headers:{apikey:_payrollKey(), Authorization:'Bearer '+_payrollKey(), 'Content-Type':'application/json'},
      body: JSON.stringify({p_token: tok, p_code: code, p_name: cfg.name, p_currency: cfg.currency, p_config: cfg})
    });
    if(!r.ok) return false;
    var j = await r.json().catch(function(){ return null; });
    if(j && j.ok){ PAYROLL.configs[code] = cfg; return true; }
    return false;
  }catch(e){ return false; }
}

function calcIR(taxable, brackets){
  var ir = 0;
  for(var i=0;i<brackets.length;i++){
    var lo=brackets[i][0], hi=brackets[i][1], rate=brackets[i][2];
    if(taxable<=lo) continue;
    var top = (hi===null || hi===undefined) ? taxable : Math.min(taxable, hi);
    if(top>lo) ir += (top-lo)*rate/100;
  }
  return Math.max(0, _payRound(ir));
}

function calcTRIMF(brut){
  if(brut<=0) return 0;
  if(brut<50000) return 100;
  if(brut<100000) return 300;
  if(brut<150000) return 600;
  if(brut<200000) return 1000;
  if(brut<300000) return 1500;
  if(brut<400000) return 2000;
  if(brut<600000) return 3000;
  return 4000;
}

/* hours (facultatif) : {hs1:8, hs2:0, night:0, sunday:0, sunday_night:0, holiday:0, holiday_night:0,
   holiday_normal:0, absence_hours:0, leave_days:0, leave_reference:0}
   b.errors liste ce qui empêche un calcul complet (le serveur refuse alors la création). */
function calcBulletinPan(countryCode, base, bonus, ded, hours){
  var cfg = (PAYROLL.configs && PAYROLL.configs[countryCode]) || DEFAULT_COUNTRY_CONFIGS[countryCode] || DEFAULT_COUNTRY_CONFIGS.SN;
  var pos = function(x){ return Math.max(0, Number(x)||0); };
  base = _payRound(pos(base)); bonus = _payRound(pos(bonus)); ded = _payRound(pos(ded));
  var hin = (hours && typeof hours==='object') ? hours : {};
  var hc = payrollHoursConfig(cfg), mh = Number(hc.monthly_hours)||0, errors = [];
  var hourly = mh>0 ? _payRound(base/mh, 2) : 0;

  var hoursLines = [], overtime = 0;
  (Array.isArray(hc.lines)?hc.lines:[]).forEach(function(l){
    var h = _payRound(pos(hin[l.code]), 2);
    if(!(h>0)) return;
    if(!(mh>0)){ errors.push('Heures mensuelles non renseignées pour ce pays (Admin > Pays).'); return; }
    if(l.rate==null || l.rate===''){ errors.push('Taux de majoration non renseigné : '+l.label+' (Admin > Pays).'); return; }
    var amt = _payRound(h*hourly*(100+Number(l.rate))/100);
    overtime += amt;
    hoursLines.push({code:l.code, label:l.label, hours:h, rate:Number(l.rate), amount:amt});
  });

  var absH = _payRound(pos(hin.absence_hours), 2), absAmt = 0;
  if(absH>0){
    if(!(mh>0)) errors.push('Heures mensuelles non renseignées pour ce pays (Admin > Pays).');
    else if(absH>mh) errors.push('Les heures d\'absence dépassent les heures mensuelles.');
    else absAmt = Math.min(_payRound(absH*hourly), base);
  }

  var days = _payRound(pos(hin.leave_days), 2), ref = _payRound(pos(hin.leave_reference)), refEst = false;
  var dpm = Number(hc.leave_days_per_month)||0, wdm = Number(hc.working_days_month)||0, leaveDed = 0, leaveAll = 0;
  if(days>31) errors.push('Nombre de jours de congé invalide.');
  else if(days>0){
    if(!(dpm>0) || !(wdm>0)) errors.push('Réglages des congés non renseignés pour ce pays (Admin > Pays).');
    else{
      if(!ref){ ref = base*12; refEst = true; }
      leaveDed = Math.min(_payRound(days*base/wdm), base-absAmt);
      leaveAll = _payRound(ref*days/(12*12*dpm));
    }
  }

  var brut = base - absAmt - leaveDed + overtime + leaveAll + bonus;

  var pensionBase = cfg.pension_ceiling>0 ? Math.min(brut, cfg.pension_ceiling) : brut;
  var pensionEmp   = _payRound(pensionBase * (cfg.pension_employee||0) / 100);
  var pensionPatr  = _payRound(pensionBase * (cfg.pension_employer||0) / 100);

  var familyPatr = _payRound(brut * (cfg.family_employer||0) / 100);
  var atmpPatr    = _payRound(brut * (cfg.at_mp_employer||0) / 100);

  var otherPatr = 0, otherLines = [];
  (cfg.other_employer||[]).forEach(function(o){
    var isFlat = Number(o.flat)>0;
    var amt = isFlat ? _payRound(Number(o.flat)) : _payRound(brut*(o.rate||0)/100);
    otherPatr += amt;
    otherLines.push({name:o.name, amount:amt, rate:isFlat?null:(o.rate||0)});
  });

  var trimf = cfg.trimf ? calcTRIMF(brut) : 0;
  var taxable = brut - pensionEmp;
  var ir = calcIR(taxable, cfg.ir_brackets||[[0,null,0]]);
  var net = brut - pensionEmp - ir - trimf - ded;
  var coutEmployeur = brut + pensionPatr + familyPatr + atmpPatr + otherPatr;

  return {
    country:cfg.name, currency:cfg.currency, pension_name:cfg.pension_name,
    family_name:cfg.family_name, at_mp_name:cfg.at_mp_name, fiable:cfg.fiable,
    base:base, bonus:bonus, monthlyHours:mh, hourlyRate:hourly, hoursLines:hoursLines, overtime:overtime,
    absenceHours:absH, absenceAmount:absAmt,
    leaveDays:days, leaveReference:days>0?ref:0, leaveReferenceEstimated:refEst, leaveDaysPerMonth:dpm,
    leaveDeduction:leaveDed, leaveAllowance:leaveAll, errors:errors,
    pensionBase:pensionBase, pensionEmpRate:cfg.pension_employee||0, pensionPatrRate:cfg.pension_employer||0,
    familyRate:cfg.family_employer||0, atmpRate:cfg.at_mp_employer||0, taxable:taxable,
    brut:brut, pensionEmp:pensionEmp, pensionPatr:pensionPatr,
    familyPatr:familyPatr, atmpPatr:atmpPatr,
    otherLines:otherLines, otherPatr:otherPatr,
    trimf:trimf, ir:ir, ded:ded,
    net:Math.max(0, Math.round(net)), coutEmployeur:Math.round(coutEmployeur)
  };
}

/* Bulletin enregistré : on relit les montants figés par le serveur à la création.
   Modifier un taux ensuite ne change donc pas un bulletin déjà établi. */
function payrollBulletin(s){
  var d = s && s.payroll_details;
  if(typeof d==='string'){ try{ d=JSON.parse(d); }catch(e){ d=null; } }
  if(!d || d.brut==null || d.net==null){
    return calcBulletinPan((s&&s.country)||'SN', s.base_salary, s.bonuses, s.deductions, s.hours_input);
  }
  var k = d.config_snapshot||{}, N = function(x){ return Number(x)||0; }, h = k.hours||{};
  var ceil = N(k.pension_ceiling), brut = N(d.brut);
  return {
    country:d.country, currency:d.currency||'XOF', pension_name:d.pension_name||'Retraite',
    family_name:d.family_name||'Prestations familiales', at_mp_name:d.at_mp_name||'Accident du travail', fiable:d.fiable!==false,
    base:N(d.base_salary), bonus:N(d.bonuses), monthlyHours:N(d.monthly_hours), hourlyRate:N(d.hourly_rate),
    hoursLines:(d.hours_lines||[]).map(function(l){return {code:l.code,label:l.label,hours:N(l.hours),rate:N(l.rate),amount:N(l.amount)};}),
    overtime:N(d.overtime_total), absenceHours:N(d.absence_hours), absenceAmount:N(d.absence_amount),
    leaveDays:N(d.leave_days), leaveReference:N(d.leave_reference), leaveReferenceEstimated:!!d.leave_reference_estimated,
    leaveDaysPerMonth:N(h.leave_days_per_month), leaveDeduction:N(d.leave_deduction), leaveAllowance:N(d.leave_allowance), errors:[],
    pensionBase:d.pension_base!=null?N(d.pension_base):(ceil>0?Math.min(brut,ceil):brut),
    pensionEmpRate:N(k.pension_employee), pensionPatrRate:N(k.pension_employer),
    familyRate:N(k.family_employer), atmpRate:N(k.at_mp_employer), taxable:N(d.taxable),
    brut:brut, pensionEmp:N(d.pension_employee), pensionPatr:N(d.pension_employer),
    familyPatr:N(d.family_employer), atmpPatr:N(d.at_mp_employer),
    otherLines:(d.other_employer||[]).map(function(o){return {name:o.name,amount:N(o.amount),rate:o.rate==null?null:N(o.rate)};}),
    otherPatr:N(d.other_employer_total), trimf:N(d.trimf), ir:N(d.income_tax), ded:N(d.deductions),
    net:N(d.net), coutEmployeur:N(d.employer_cost)
  };
}

/* Champs du formulaire Salaires (communs à admin.html et js/admin-finance.js). */
function _payEsc(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
function payrollHoursFieldsHtml(countryCode, handler, cls){
  var cfg = (PAYROLL.configs && PAYROLL.configs[countryCode]) || DEFAULT_COUNTRY_CONFIGS[countryCode] || DEFAULT_COUNTRY_CONFIGS.SN;
  var hc = payrollHoursConfig(cfg), mh = Number(hc.monthly_hours)>0, missing = !mh;
  function field(id, lbl, off, step, ph){
    return '<label'+(cls?' class="lb"':'')+'>'+_payEsc(lbl)+'<input id="'+id+'" type="number" min="0" step="'+step+'" inputmode="decimal" placeholder="'+(ph||'0')+'"'+(cls?' class="'+cls+'"':'')+(off?' disabled':'')+' oninput="'+handler+'"></label>';
  }
  var h = '';
  (hc.lines||[]).forEach(function(l){
    var none = l.rate==null || l.rate==='';
    if(none) missing = true;
    h += field('salH_'+l.code, l.label+(none?' (taux à renseigner)':(Number(l.rate)>0?' +'+String(l.rate).replace('.',',')+' %':' (taux normal)')), none||!mh, '0.25');
  });
  var noLeave = !(Number(hc.leave_days_per_month)>0 && Number(hc.working_days_month)>0);
  if(noLeave) missing = true;
  h += field('salH_absence_hours','Heures d\'absence non payées', !mh, '0.25');
  h += field('salH_leave_days','Congés payés pris (jours ouvrables)', noLeave, '0.5');
  h += field('salH_leave_reference','Total perçu sur les 12 mois de référence', noLeave, '1', '12 x salaire de base');
  return {html:h, missing:missing, monthly:hc.monthly_hours};
}
function payrollReadHours(){
  var out = {};
  PAYROLL_HOUR_LINES.map(function(l){return l[0];}).concat(['absence_hours','leave_days','leave_reference']).forEach(function(k){
    var el = document.getElementById('salH_'+k), v = el && !el.disabled ? parseFloat(el.value) : 0;
    if(v) out[k] = v;
  });
  return Object.keys(out).length ? out : null;
}

function payrollCountryOptions(selected){
  return Object.keys(PAYROLL.configs).map(function(k){
    var c = PAYROLL.configs[k];
    var flag = c.fiable ? '' : ' ⚠️';
    return '<option value="'+k+'"'+(k===selected?' selected':'')+'>'+c.name+flag+'</option>';
  }).join('');
}
