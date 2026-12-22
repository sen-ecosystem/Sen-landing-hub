/* ── v8 : recherche locale garantie (fonctionne sans moteur IA configuré) ── */
async function stAiLocalSearch(q){
  q=(q||'').toLowerCase().trim(); if(!q) return [];
  var ps=[];
  try{
    if(typeof supa==='function'){ ps = await supa('products','select=id,name,price,category,images,vendor_id&is_active=eq.true&limit=80'); }
    if(Array.isArray(ps) && ps.length && typeof attachVendors==='function'){ ps = await attachVendors(ps); }
    if(!Array.isArray(ps)) ps=[];
    var words=q.split(/\s+/).filter(function(w){return w.length>1;});
    return ps.map(function(p){
      var hay=((p.name||'')+' '+(p.category||'')+' '+((p.vendors&&p.vendors.shop_name)||'')).toLowerCase();
      var score=0; words.forEach(function(w){ if(hay.indexOf(w)>-1) score+=2; });
      if(hay.indexOf(q)>-1) score+=5;
      return {p:p,score:score};
    }).filter(function(x){return x.score>0;}).sort(function(a,b){return b.score-a.score;}).map(function(x){return x.p;});
  }catch(e){}
  return ps || [];
}
/* ══════════════════════════════════════════════
   SEN TEW — AI.JS v1.7 (SÉCURISÉ + MULTI-MODÈLES + ÉCO + ÉVÉNEMENTS)
   - Bascule automatique entre modèles si le service est saturé
   - Historique de conversation conservé (localStorage)
   - Nio Far connaît : badges 🌿 ÉCO / ✅ OFFICIEL + calendrier Magal/Ramadan/Korité/Tabaski
   ══════════════════════════════════════════════ */
var ST_AI = {
  MODELS:['gemini-2.5-flash','gemini-2.5-flash-lite','gemini-2.0-flash','gemini-2.0-flash-lite','gemini-2.5-flash'],
  CTX: '',
  ready: false
};

/* La clé est lue depuis l'appareil, jamais depuis le code */
function stAiKey(){ try { return localStorage.getItem('st_ai_key') || ''; } catch(e) { return ''; } }
function stAiSetKey(k){ try { if (k) { localStorage.setItem('st_ai_key', String(k||'').trim()); } else { localStorage.removeItem('st_ai_key'); } } catch(e) {} }
function stAiHasKey(){ var k = stAiKey(); return k.length > 20; }

/* ── HISTORIQUE CONVERSATION (persistant) ── */
function stChatLoad(){
  try{ return JSON.parse(localStorage.getItem('st_niofar_history')||'[]'); }
  catch(e){ return []; }
}
function stChatSave(list){
  try{
    if(list.length > 50) list = list.slice(list.length-50);
    localStorage.setItem('st_niofar_history', JSON.stringify(list));
  }catch(e){}
}
function stChatAdd(who, text){
  var h = stChatLoad();
  h.push({who:who, text:text, t:Date.now()});
  stChatSave(h);
}
function stChatClear(){ localStorage.removeItem('st_niofar_history'); }

function stSleep(ms){ return new Promise(function(res){ setTimeout(res, ms); }); }

/* ── Réponses locales instantanées (infos officielles, sans moteur IA) ── */
function stLocalFallback(q){
  q = String(q||'').toLowerCase();
  if(/livraison|livrer|délai|delai/.test(q))
    return '🚚 Livraison : 24-48h à Dakar, 2-5 jours en régions. Livraison gratuite dès 20 000 FCFA ! Tu peux suivre ta commande en temps réel dans « Mes commandes ».';
  if(/paiement|payer|wave|orange|free money|carte/.test(q))
    return '💵 Le paiement se fait aujourd’hui à la livraison (espèces à la réception du colis). Le paiement mobile money et la carte bancaire seront activés prochainement.';
  if(/retour|rembourse|remboursement|échanger|echanger/.test(q))
    return '🔄 Retour possible sous 7 jours si le produit a un défaut. Remboursement sous 48h après validation.';
  if(/promo|code|réduction|reduction|coupon/.test(q))
    return '🏷️ Regarde la bannière promos en haut de l’accueil et la page « Bons promo » — les codes actifs y sont affichés !';
  if(/vendeur|vendre|boutique/.test(q))
    return '🏪 Pour vendre sur SEN TEW : va dans « Devenir vendeur », crée ta boutique en 5 minutes, c’est gratuit !';
  if(/éco|eco|environnement|bio|planète|planete/.test(q))
    return '🌿 Nos produits marqués 🌿 ÉCO sont locaux, artisanaux ou recyclés. Conseil : privilégie le retrait sur place et réutilise les emballages — bon pour ta poche et pour la planète.';
  return null;
}

/* ── Appel du moteur IA avec bascule multi-modèles ── */
async function stAskModel(model, prompt){
  var r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent?key='+stAiKey(),{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({
      contents:[{parts:[{text:(ST_AI.CTX?('CONTEXTE CATALOGUE SEN TEW :\n'+ST_AI.CTX+'\n\n'):'')+prompt}]}],
      generationConfig:{maxOutputTokens:1500,temperature:0.6}
    })
  });
  var j = await r.json();
  var t = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0] && j.candidates[0].content.parts[0].text;
  var errMsg = (j && j.error && j.error.message) || '';
  var saturated = r.status===503 || r.status===429 || /overload|high demand|unavailable|quota|rate/i.test(errMsg);
  return {text:t, saturated:saturated, error:errMsg};
}

async function stAsk(prompt){
  if(!stAiHasKey()) {
    var loc = stLocalFallback(prompt);
    if (loc) return loc;
    return 'ℹ️ Le moteur IA n\'est pas activé sur cet appareil. Je peux encore répondre aux questions courantes (livraison, paiement, retours, vendeurs) ou tu peux utiliser la recherche du catalogue.';
  }
  var local = stLocalFallback(prompt);
  if(local) return local;
  for(var i=0;i<ST_AI.MODELS.length;i++){
    try{
      var res = await stAskModel(ST_AI.MODELS[i], prompt);
      if(res.text) return res.text;
      if(res.saturated || res.error){ await stSleep(1200); continue; }
    }catch(e){ await stSleep(800); }
  }
  var _local=await stAiLocalSearch((window.__lastSearchQuery||''));
if(_local.length){return '🛍️ J\'ai trouvé '+_local.length+' produit(s) correspondant(s) : '+_local.slice(0,5).map(function(p){return p.name+' ('+(p.price||0).toLocaleString('fr-FR')+' F'+((p.vendors&&p.vendors.shop_name)?' — '+p.vendors.shop_name:'')+')';}).join(' · ');}
return '⏳ Erreur IA : '+(window.stAiLastError||'quota dépassé — réessaie dans 1 min')+' 🙏';
}

/* ── Charge le catalogue une fois ── */
async function stAiInit(){
  if(ST_AI.ready) return;
  try{
    var rows = (typeof supa==='function') ? await supa('products','is_active=eq.true&limit=80&select=name,price,category,description') : [];
    rows = rows || [];
    ST_AI.CTX = rows.map(function(p){
      return '- '+(p.name||'')+' | '+(p.price||0)+' FCFA | '+(p.category||'')+' | '+String(p.description||'').slice(0,80);
    }).join('\n');
    var byCat = {};
    rows.forEach(function(p){
      var cat = (p.category||'Autre').trim() || 'Autre';
      var price = Number(p.price)||0;
      if(price<=0) return;
      if(!byCat[cat]) byCat[cat] = [];
      byCat[cat].push(price);
    });
    var stats = [];
    Object.keys(byCat).forEach(function(cat){
      var arr = byCat[cat];
      var min = Math.min.apply(null, arr);
      var max = Math.max.apply(null, arr);
      var avg = Math.round(arr.reduce(function(a,b){return a+b;},0) / arr.length);
      stats.push(cat+' : '+min+'–'+max+' FCFA (moyenne '+avg+' FCFA)');
    });
    ST_AI.PRICE_STATS = stats.join('\n');
    ST_AI.ready = true;
  }catch(e){ ST_AI.ready = true; }
}

/* ═══ 1. RECHERCHE INTELLIGENTE ═══ */
async function stAiSearch(userQuery){
  if (!stAiHasKey()) {
    var words = String(userQuery||'').toLowerCase().split(/\s+/).filter(function(w){ return w.length > 1; });
    return {keywords: words.length ? words : [String(userQuery||'')], category:'', maxPrice:null};
  }
  var __ctx='';
  try{
    var __v=(typeof supa==='function') ? await supa('vendors','select=shop_name,category,city&limit=60') : [];
    var __p=(typeof supa==='function') ? await supa('products','select=name,category&is_active=eq.true&limit=60') : [];
    if(Array.isArray(__v)&&__v.length)__ctx+='BOUTIQUES RÉELLES SEN TEW : '+__v.map(function(v){return v.shop_name+' ('+(v.category||'')+', '+(v.city||'')+')';}).join(' | ')+'. ';
    if(Array.isArray(__p)&&__p.length)__ctx+='PRODUITS RÉELS EN VENTE : '+__p.map(function(p){return p.name+' ('+(p.category||'')+')';}).join(' | ')+'.';
  }catch(e){}
  var raw = await stAsk(
    'Tu es le moteur de recherche de SEN TEW, marketplace sénégalaise. Tu connais les badges 🌿 ÉCO (produits locaux/artisanaux/recyclés) et ✅ OFFICIEL (boutique officielle SEN TEW Official) et les mets en avant quand c\'est pertinent. '+
    'CONTEXTE RÉEL DE LA BASE : '+(__ctx||'aucune donnée')+' — Si la recherche correspond à une de ces boutiques ou un de ces produits, cite-les par leur nom exact. Analyse cette recherche client et réponds UNIQUEMENT en JSON strict : '+
    '{"keywords":["mot1","mot2"],"category":"categorie ou vide","maxPrice":nombre_ou_null}. '+
    'Recherche : "'+userQuery+'"'
  );
  try{
    var m = raw.match(/\{[\s\S]*\}/);
    return m ? JSON.parse(m[0]) : {keywords:[userQuery],category:'',maxPrice:null};
  }catch(e){ return {keywords:[userQuery],category:'',maxPrice:null}; }
}

/* ═══ 2. ASSISTANT « Nio Far » (avec mémoire) ═══ */
async function stAiChat(question){
  stChatAdd('client', question);
  if (!stAiHasKey()) {
    var local = stLocalFallback(question);
    if (!local) {
      var found = await stAiLocalSearch(question);
      if (found && found.length) {
        local = '🛍️ J\'ai trouvé ' + found.length + ' produit(s) dans le catalogue : ' + found.slice(0,5).map(function(p){ return p.name + ' (' + Number(p.price||0).toLocaleString('fr-FR') + ' F' + ((p.vendors && p.vendors.shop_name) ? ' — ' + p.vendors.shop_name : '') + ')'; }).join(' · ');
      }
    }
    var honest = 'ℹ️ Le moteur IA n\'est pas activé sur cet appareil.' + (local ? ' Voici une réponse issue des informations officielles SEN TEW :' : '');
    var rep = local ? (local) : 'ℹ️ Le moteur IA n\'est pas activé sur cet appareil. Utilise la recherche du catalogue (recherche-ia.html) ou consulte l\'aide (aide.html).';
    stChatAdd('niofar', rep);
    return rep;
  }
  var rep = await stAsk(
    'Tu es « Nio Far », l’assistant shopping de SEN TEW (marketplace sénégalaise). SEN TEW valorise l\'éco-responsabilité : les produits marqués 🌿 ÉCO sont locaux, artisanaux ou recyclés — quand un client demande un conseil éco, recommande ces produits, le retrait sur place et la réutilisation des emballages. Événements du calendrier : Magal (déc-jan), Ramadan (fév-mars 2027), Korité (mars 2027), Tabaski (mai 2027). '+
    'Réponds en français, chaleureux et concis (max 80 mots), avec des prix en FCFA tirés du catalogue. '+
    'Ne vends que des produits du catalogue ci-dessus. Question client : '+question
  );
  stChatAdd('niofar', rep);
  return rep;
}

/* ═══ 3. SUPPORT CLIENT ═══ */
async function stAiSupport(probleme){
  return stAsk(
    'Tu es le support SEN TEW. Règles : livraison 24-48h (ville) / 2-5j (régions), '+
    'retour 7 jours si défaut, paiement à la livraison uniquement (le paiement en ligne sera activé prochainement), remboursement sous 48h. '+
    'Réponds avec empathie, en français, max 60 mots, et propose une solution concrète. Problème : '+probleme
  );
}

/* ═══ 4. PHOTO IA VENDEUR ═══ */
async function stAiPhoto(file){
  if(!stAiHasKey()) return null;
  await stAiInit();
  var b64 = await new Promise(function(res){
    var fr = new FileReader();
    fr.onload = function(){ res(String(fr.result).split(',')[1]); };
    fr.readAsDataURL(file);
  });
  var priceCtx = ST_AI.PRICE_STATS
    ? ('\n\nFOURCHETTES DE PRIX RÉELLES SUR SEN TEW PAR CATÉGORIE :\n'+ST_AI.PRICE_STATS+'\n')
    : '';
  for(var i=0;i<ST_AI.MODELS.length;i++){
    try{
      var r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+ST_AI.MODELS[i]+':generateContent?key='+stAiKey(),{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({
          contents:[{parts:[
            {text:'Tu es l’assistant vendeur de SEN TEW. Analyse cette photo et réponds UNIQUEMENT en JSON strict : {"name":"nom commercial court","category":"une de : Mode, Électronique, Beauté, Maison, Alimentation, Artisanat, Autre","description":"description vendeuse de 2 phrases en français","price":prix_en_FCFA_nombre}.'+priceCtx},
            {inline_data:{mime_type:file.type||'image/jpeg',data:b64}}
          ]}],
          generationConfig:{maxOutputTokens:1200,temperature:0.4}
        })
      });
      var j = await r.json();
      var t = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0] && j.candidates[0].content.parts[0].text;
      if(t){ var m = t.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : null; }
    }catch(e){}
  }
  return null;
}

/* ═══ 5. TRADUCTION (MyMemory gratuit, sans clé) ═══ */
async function stTranslate(text, targetLang){
  targetLang = targetLang || 'fr';
  try{
    var r = await fetch('https://api.mymemory.translated.net/get?q='+encodeURIComponent(text)+'&langpair=autodetect|'+targetLang);
    var j = await r.json();
    var t = j && j.responseData && j.responseData.translatedText;
    return (t && t.toUpperCase().indexOf('MYMEMORY')<0) ? t : text;
  }catch(e){ return text; }
}

stAiInit();
