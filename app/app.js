/*
 * Learning Academy — moteur de la plateforme (prototype).
 * Le même fichier sert le site publié (étudiants) et l'outil formateur local :
 * <html data-build="trainer"> active les outils formateur.
 * Les contenus (catalogue, modules, chapitres .md) sont lus dans un dossier séparé.
 */
(function(){
'use strict';
const BL=window.LA_BLOCS;
const {norm,ip,TYPES,SIM_MODELS,KNOWN_KEYS,parseBlock,parseStep,validate,scanActivities}=BL;
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const ICON=(n,s)=>'<svg class="ic'+(s?' '+s:'')+'" aria-hidden="true"><use href="#i-'+n+'"/></svg>';
const FENCE=/^\s*(```|~~~)/;
const root=document.documentElement;
const TRAINER=root.dataset.build==='trainer';
const CFG=window.LA_CONFIG||{};
let uid=0;
function toast(msg,kind){const t=$('toast');t.innerHTML=ICON(kind==='ko'?'alert':'check','sm')+' '+esc(msg);t.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('show'),2800);}
const md=id=>{const s=$(id);return s?s.textContent.replace(/^\n+/,''):'';};

/* ===== Progression de l'étudiant : uniquement dans ce navigateur (pas de compte) ===== */
const PROG=(()=>{
  const KEY='learning-academy:progression:v1';let d={done:{},acts:{},last:null};
  if(!TRAINER){try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x&&typeof x==='object')d=Object.assign(d,x);}catch(e){}}
  return{d,save(){if(TRAINER)return;try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}},
    reset(){d.done={};d.acts={};d.last=null;this.save();}};
})();
let RENDER_CTX=null,RENDER_N=0;
function renderMd(src,ctx,opt){RENDER_CTX=ctx||null;RENDER_N=0;try{return md2html(src,opt);}finally{RENDER_CTX=null;}}
function onActResult(st){
  if(!st.key||!st.done)return;
  const prev=PROG.d.acts[st.key];
  if(!prev||(prev.h>0&&!st.hints))PROG.d.acts[st.key]={h:st.hints};
  PROG.save();
}
const ACTS={}; // état en mémoire de chaque activité rendue
function actHead(type,b){
  const t=TYPES[type];
  let h=`<div class="head"><span class="type">${ICON(t.icon,'sm')} ${t.label}</span>`;
  if(type!=='simulation')h+='<span class="tag t-mut">Entraînement</span>';
  if(norm(b.one('statut'))==='complement')h+='<span class="tag t-comp">Complément pédagogique</span>';
  if(b.one('duree'))h+=`<span class="tag t-mut">${ICON('clock','sm')} ${esc(b.one('duree'))}</span>`;
  if(b.one('source'))h+=`<span class="tag t-off">Source : ${esc(b.one('source'))}</span>`;
  return h+'</div>';
}
function hintsHtml(b){return b.all('indice').map((x,i)=>`<div class="hint" data-h="${i}"><b>${ICON('bulb','sm')} Indice ${i+1}</b>${inline(x)}</div>`).join('');}
function footHtml(b,label){
  const n=b.all('indice').length;
  return `<div class="feedback" data-fb></div>${hintsHtml(b)}<div class="act-foot"><button class="btn primary" data-check>${ICON('check')} ${label||'Vérifier'}</button>`+
    (n?`<button class="btn" data-hint>${ICON('bulb')} <span>Indice (0/${n})</span></button>`:'')+`<span class="tag t-mut act-status" data-status>Non commencée</span></div>`;
}
function renderActivity(type,lines){
  const id='a'+(++uid),b=parseBlock(lines),errs=validate(type,b),key=RENDER_CTX?RENDER_CTX+'#'+(RENDER_N++):null;
  if(errs.length)return `<div class="activity act-error" data-type="${type}"><div class="head"><span class="type">${ICON('alert','sm')} ${TYPES[type].label}</span><b>Bloc à corriger</b></div><div class="body"><ul>${errs.map(x=>'<li>'+esc(x)+'</li>').join('')}</ul></div></div>`;
  ACTS[id]={type,b,tries:0,hints:0,key};
  let body='';
  if(type==='quiz'){
    const opts=b.items.map(i=>i.text.match(/^\[([ xX])\]\s+(.+)$/)),multi=opts.filter(o=>/x/i.test(o[1])).length>1;
    body=`<p class="q">${inline(b.one('question'))}</p>${multi?'<p class="note" style="margin-top:-6px">Plusieurs réponses possibles.</p>':''}`+
      opts.map((o,k)=>`<label class="opt"><input type="${multi?'checkbox':'radio'}" name="${id}" value="${k}"><span>${inline(o[2])}</span></label>`).join('')+footHtml(b);
  }
  if(type==='association'){
    const pairs=b.items.map(i=>i.text.split(/\s=\s/));
    const choices=[...new Set(pairs.map(p=>p[1].trim()).concat(b.all('distracteur')))].sort((x,y)=>x.localeCompare(y,'fr',{numeric:true}));
    body=(b.one('consigne')?`<p class="q">${inline(b.one('consigne'))}</p>`:'')+'<div class="assoc">'+pairs.map((p,k)=>
      `<div class="line"><label for="${id}-${k}">${String.fromCharCode(65+k)}. ${inline(p[0])}</label><select id="${id}-${k}" data-k="${k}"><option value="">Choisir…</option>${choices.map(c=>`<option>${esc(c)}</option>`).join('')}</select><span class="mark" aria-hidden="true"></span></div>`).join('')+'</div>'+footHtml(b);
  }
  if(type==='ordre'){
    const its=b.items.filter(i=>i.ordered).map((i,k)=>({t:i.text,k}));
    let sh=its.slice(),s=its.length*7+3;
    for(let k=sh.length-1;k>0;k--){s=(s*9301+49297)%233280;const j=Math.floor(s/233280*(k+1));[sh[k],sh[j]]=[sh[j],sh[k]];}
    if(sh.every((x,k)=>x.k===k))sh.push(sh.shift());
    body=(b.one('consigne')?`<p class="q">${inline(b.one('consigne'))}</p>`:'')+`<ol class="ord">${sh.map(x=>`<li data-k="${x.k}"><span class="ord-n"></span><span>${inline(x.t)}</span><span class="mv"><button type="button" data-up aria-label="Monter">${ICON('arrow-up','sm')}</button><button type="button" data-down aria-label="Descendre">${ICON('arrow-down','sm')}</button></span></li>`).join('')}</ol>`+footHtml(b);
  }
  if(type==='reponse'){
    const t=norm(b.one('type')||'texte');
    const fields=b.items.length?b.items.map(i=>{const p=i.text.split(/\s=\s/);return{label:p[0],exp:p[1]};}):[{label:'Votre réponse',exp:b.one('attendu')}];
    ACTS[id].fields=fields;ACTS[id].kind=t;
    body=`<p class="q">${inline(b.one('question'))}</p><div class="fields">${fields.map((f,k)=>`<div><label for="${id}-${k}">${inline(f.label)}</label><input type="text" id="${id}-${k}" data-k="${k}" autocomplete="off" spellcheck="false" ${t==='ipv4'?'placeholder="ex. 10.0.0.1" inputmode="decimal"':t==='nombre'?'inputmode="decimal"':''}><div class="field-msg" data-msg></div></div>`).join('')}</div>`+footHtml(b);
  }
  if(type==='tp'){
    const steps=b.items.map(i=>parseStep(i.text));ACTS[id].steps=steps;
    const box=(k,ic,lab)=>b.one(k)?`<p class="note" style="color:var(--text)">${ICON(ic,'sm')}<span><b>${lab} :</b> ${inline(b.one(k))}</span></p>`:'';
    body=`<h3 style="font-size:1.15rem">${inline(b.one('titre'))}</h3><div class="tp-meta">${b.one('duree')?`<span>${ICON('clock','sm')} ${esc(b.one('duree'))}</span>`:''}${b.one('outil')?`<span>${ICON('terminal','sm')} ${esc(b.one('outil'))}</span>`:''}</div>`+
      box('contexte','info','Contexte')+box('precaution','alert','Précaution')+box('repli','refresh','Solution de repli')+
      `<div class="row" style="margin-top:14px"><div class="progress" style="flex:1"><span data-tpbar style="width:0%"></span></div><small data-tpcount class="meta"></small></div>`+
      `<ol class="stepper">${steps.map((s,k)=>{
        const tag={declaratif:'',resultat:'<span class="tag t-mut">Résultat</span>',reponse:'<span class="tag t-mut">Réponse</span>',facultatif:'<span class="tag t-mut">Facultatif</span>',retour:'<span class="tag t-mut">Retour formateur</span>'}[s.kind];
        let ctl='';
        if(s.kind==='declaratif'||s.kind==='facultatif')ctl=`<label class="chk"><input type="checkbox" data-done>C'est fait</label>`;
        if(s.kind==='retour')ctl=`<label class="chk"><input type="checkbox" data-done>Échange réalisé avec le formateur</label>`;
        if(s.kind==='resultat')ctl=`<span class="res" role="radiogroup" aria-label="Résultat de l'étape ${k+1}"><label><input type="radio" name="${id}-r${k}" value="ok" data-res>Réussi</label><label><input type="radio" name="${id}-r${k}" value="ko" data-res>Échec</label></span><input type="text" placeholder="Valeur ou message observé" aria-label="Observation de l'étape ${k+1}">`;
        if(s.kind==='reponse')ctl=`<input type="text" data-ans aria-label="Réponse de l'étape ${k+1}" autocomplete="off"><button class="btn sm" data-stepcheck type="button">Vérifier</button><span data-stepmsg class="note" style="margin:0"></span>`;
        return `<li data-step="${k}" data-kind="${s.kind}"><div class="step-title">${inline(s.txt)} ${tag}</div><div class="step-ctl">${ctl}</div></li>`;}).join('')}</ol>`+
      (b.all('critere').length?`<div class="tp-box"><h4>Critères de réussite</h4><ul style="margin:0;padding-left:20px">${b.all('critere').map(c=>'<li>'+inline(c)+'</li>').join('')}</ul></div>`:'')+
      `<div class="blocage" data-blocage><label class="lbl" for="${id}-bl">Décrivez le blocage : ce que vous avez fait, ce que vous avez observé</label><textarea id="${id}-bl"></textarea><div class="row" style="margin-top:8px"><button class="btn sm primary" data-blsave type="button">Enregistrer</button></div></div>`+
      `<div class="act-foot"><button class="btn" data-blocker type="button">${ICON('flag')} Signaler un blocage</button><span class="tag t-mut act-status" data-status>Non commencé</span></div>`;
  }
  if(type==='simulation'){
    body=(b.one('consigne')?`<p class="q">${inline(b.one('consigne'))}</p>`:'')+`<div data-sim="${norm(b.one('modele'))}"></div>`;
  }
  return `<div class="activity" data-act="${id}" data-type="${type}">${actHead(type,b)}<div class="body">${body}</div></div>`;
}

/* Interactions : un seul gestionnaire par activité, branché après rendu */
function setStatus(el,txt,cls){const s=el.querySelector('[data-status]');if(s){s.className='tag act-status '+cls;s.textContent=txt;}}
function feedback(el,ok,msg,expl){const f=el.querySelector('[data-fb]');f.className='feedback show '+(ok?'ok':'ko');f.innerHTML=esc(msg)+(expl?`<span class="expl">${inline(expl)}</span>`:'');}
function resultStatus(el,st){
  if(st.done)setStatus(el,st.hints?`Réussie avec aide (${st.hints} indice${st.hints>1?'s':''})`:'Réussie sans aide',st.hints?'t-mut':'t-ok');
  else setStatus(el,'Commencée, à retravailler','t-warn');
}
const CHECK={
  quiz(el,st){
    const opts=st.b.items.map(i=>i.text.match(/^\[([ xX])\]\s+(.+)$/));const inputs=[...el.querySelectorAll('input[name]')];
    if(!inputs.some(i=>i.checked)){feedback(el,false,'Choisissez au moins une réponse.');return false;}
    let ok=true;inputs.forEach((inp,k)=>{const good=/x/i.test(opts[k][1]);const lab=inp.closest('.opt');lab.classList.remove('ok','ko');
      if(inp.checked)lab.classList.add(good?'ok':'ko');if(inp.checked!==good)ok=false;});
    st.done=ok;feedback(el,ok,ok?'Bonne réponse.':'Ce n\'est pas tout à fait ça.',ok||st.tries>=2?st.b.one('explication'):(st.b.all('indice').length?'Vous pouvez demander un indice.':''));
  },
  association(el,st){
    const pairs=st.b.items.map(i=>i.text.split(/\s=\s/));let ok=0,filled=0;
    el.querySelectorAll('select').forEach(s=>{const k=+s.dataset.k,m=s.nextElementSibling,line=s.closest('.line');s.classList.remove('ok','ko');line.classList.remove('is-ok','is-ko');m.innerHTML='';
      if(!s.value)return;filled++;if(s.value===pairs[k][1].trim()){ok++;s.classList.add('ok');line.classList.add('is-ok');m.innerHTML=ICON('check');}else{s.classList.add('ko');line.classList.add('is-ko');m.innerHTML=ICON('x');}});
    if(!filled){feedback(el,false,'Faites au moins une association.');return false;}
    st.done=ok===pairs.length;feedback(el,st.done,st.done?`Toutes les associations sont correctes (${ok}/${pairs.length}).`:`${ok}/${pairs.length} correctes.`,st.done||st.tries>=2?st.b.one('explication'):'');
  },
  ordre(el,st){
    const lis=[...el.querySelectorAll('.ord li')];let ok=0;
    lis.forEach((li,pos)=>{li.classList.remove('is-ok','is-ko');const g=+li.dataset.k===pos;li.classList.add(g?'is-ok':'is-ko');if(g)ok++;});
    st.done=ok===lis.length;feedback(el,st.done,st.done?'L\'ordre est correct.':`${ok}/${lis.length} étapes à la bonne place (en vert).`,st.done||st.tries>=2?st.b.one('explication'):'');
  },
  reponse(el,st){
    const t=st.kind,canon=v=>{if(t==='ipv4'){const p=ip.parse(v);return p?p.join('.'):null;}if(t==='nombre'){const n=parseFloat(String(v).replace(',','.'));return isNaN(n)?null:n;}return norm(v);};
    const same=(v,exp)=>exp.split('|').some(x=>{const a=canon(v),b=canon(x);if(a===null||b===null)return false;if(t==='nombre')return Math.abs(a-b)<=(parseFloat((st.b.one('tolerance')||'0').replace(',','.'))||0);return a===b;});
    const errs=st.b.all('erreur').map(x=>x.split('=>').map(s=>s.trim()));
    let ok=0,filled=0,msgs=[];
    el.querySelectorAll('input[data-k]').forEach(inp=>{const k=+inp.dataset.k,f=st.fields[k],msg=inp.parentElement.querySelector('[data-msg]');inp.classList.remove('ok','ko');msg.textContent='';
      const v=inp.value.trim();if(!v)return;filled++;
      if(canon(v)===null){inp.classList.add('ko');msg.textContent=t==='ipv4'?'Format attendu : quatre nombres de 0 à 255 séparés par des points.':'Format attendu : un nombre.';return;}
      if(same(v,f.exp)){ok++;inp.classList.add('ok');return;}
      inp.classList.add('ko');
      const spec=errs.find(e=>same(v,e[0]));if(spec){msg.textContent=spec[1];return;}
      const other=st.fields.findIndex((g,j)=>j!==k&&same(v,g.exp));
      if(other>=0)msg.textContent=`Cette valeur correspond à « ${st.fields[other].label.replace(/[*_`]/g,'')} ».`;
    });
    if(!filled){feedback(el,false,'Saisissez au moins une réponse.');return false;}
    st.done=ok===st.fields.length;
    feedback(el,st.done,st.done?(st.fields.length>1?'Toutes les valeurs sont correctes.':'Bonne réponse.'):(st.fields.length>1?`${ok}/${st.fields.length} valeurs correctes.`:'Ce n\'est pas la réponse attendue.'),st.done||st.tries>=2?st.b.one('explication'):'');
  }
};
function hydrate(root){
  root.querySelectorAll('.activity[data-act]:not([data-ready])').forEach(el=>{
    el.dataset.ready='1';const st=ACTS[el.dataset.act];if(!st)return;
    const chk=el.querySelector('[data-check]');
    if(chk)chk.onclick=()=>{st.tries++;if(CHECK[st.type](el,st)===false){st.tries--;return;}resultStatus(el,st);onActResult(st);};
    const prev=st.key&&PROG.d.acts[st.key];if(prev)setStatus(el,prev.h?'Déjà réussie avec aide':'Déjà réussie','t-ok');
    const hb=el.querySelector('[data-hint]');
    if(hb)hb.onclick=()=>{const hs=el.querySelectorAll('.hint');if(st.hints<hs.length){hs[st.hints].classList.add('show');st.hints++;}hb.querySelector('span').textContent=`Indice (${st.hints}/${hs.length})`;if(st.hints===hs.length)hb.disabled=true;};
    if(st.type==='ordre'){
      const ol=el.querySelector('.ord');
      const num=()=>{[...ol.children].forEach((li,k)=>{li.querySelector('.ord-n').textContent=k+1;li.querySelector('[data-up]').disabled=k===0;li.querySelector('[data-down]').disabled=k===ol.children.length-1;li.classList.remove('is-ok','is-ko');});};
      ol.addEventListener('click',e=>{const bt=e.target.closest('button');if(!bt)return;const li=bt.closest('li');
        if(bt.hasAttribute('data-up')&&li.previousElementSibling)ol.insertBefore(li,li.previousElementSibling);
        if(bt.hasAttribute('data-down')&&li.nextElementSibling)ol.insertBefore(li.nextElementSibling,li);
        num();(bt.disabled?li.querySelector('button:not(:disabled)'):bt).focus();});
      num();
    }
    if(st.type==='tp')wireTp(el,st);
  });
  root.querySelectorAll('[data-sim]:not([data-ready])').forEach(el=>{el.dataset.ready='1';(SIM[el.dataset.sim]||(()=>{}))(el);});
}
function wireTp(el,st){
  const lis=[...el.querySelectorAll('[data-step]')];
  function update(){
    let first=-1,done=0,req=0;
    lis.forEach((li,k)=>{const kind=li.dataset.kind;let d=false;
      if(li.querySelector('[data-done]'))d=li.querySelector('[data-done]').checked;
      if(kind==='resultat')d=!!li.querySelector('[data-res]:checked');
      if(kind==='reponse')d=li.dataset.ok==='1';
      li.classList.toggle('done',d);li.classList.remove('cur');
      if(kind!=='facultatif'){req++;if(d)done++;}
      if(!d&&first<0&&kind!=='facultatif')first=k;});
    if(first>=0)lis[first].classList.add('cur');
    el.querySelector('[data-tpbar]').style.width=(req?done/req*100:0)+'%';
    el.querySelector('[data-tpcount]').textContent=`${done}/${req} étapes`;
    if(st.blocked)return;
    if(done===req)setStatus(el,'Terminé','t-ok');else if(done)setStatus(el,'En cours','t-mut');
  }
  el.addEventListener('change',update);
  lis.forEach((li,k)=>{const b=li.querySelector('[data-stepcheck]');if(!b)return;
    b.onclick=()=>{const v=norm(li.querySelector('[data-ans]').value),ok=st.steps[k].expected.some(x=>norm(x)===v),m=li.querySelector('[data-stepmsg]');
      li.dataset.ok=ok?'1':'0';m.innerHTML=ok?`<span style="color:var(--ok)">${ICON('check','sm')} Correct</span>`:`<span style="color:var(--ko)">${ICON('x','sm')} Pas encore : relisez la consigne</span>`;update();};});
  el.querySelector('[data-blocker]').onclick=()=>{el.querySelector('[data-blocage]').classList.toggle('show');};
  el.querySelector('[data-blsave]').onclick=()=>{if(!el.querySelector('textarea').value.trim()){el.querySelector('textarea').focus();return;}
    st.blocked=true;setStatus(el,'Blocage documenté','t-warn');el.querySelector('[data-blocage]').classList.remove('show');toast('Blocage enregistré : le formateur pourra le consulter (fonction future).');};
  update();
}

/* ===== Simulations (composants développés, insérés par leur nom) ===== */
const OSI=[[7,'Application','Fournit les services réseau aux applications (HTTP, DNS…).','Quel service est demandé ?','Application'],[6,'Présentation','Représentation des données : format, codage, éventuellement chiffrement.','Les données sont-elles dans un format compris ?','Application'],[5,'Session','Organisation et maintien du dialogue entre applications.','Le dialogue est-il établi et maintenu ?','Application'],[4,'Transport','Communication de bout en bout entre programmes, via des ports (TCP, UDP).','Les données arrivent-elles au bon programme ?','Transport'],[3,'Réseau','Adressage logique (IP) et acheminement entre réseaux.','Le paquet peut-il atteindre le réseau de destination ?','Internet'],[2,'Liaison de données','Échange de trames sur un même réseau local, adresses MAC.','La trame atteint-elle l\'équipement voisin ?','Accès réseau'],[1,'Physique','Transmission des bits sous forme de signaux (câble, fibre, ondes).','Le signal passe-t-il ?','Accès réseau']];
const SIM={
  osi(el){
    el.innerHTML='<div class="osi"><div class="layers"></div><div class="osi-detail" aria-live="polite"></div></div>';
    const L=el.querySelector('.layers'),D=el.querySelector('.osi-detail');
    const show=n=>{const x=OSI.find(o=>o[0]===n);L.querySelectorAll('.layer').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.n===n));
      D.innerHTML=`<span class="tag t-mut">Couche ${x[0]}</span><h3 style="margin-top:8px">${x[1]}</h3><p>${x[2]}</p><p><b>Question à se poser :</b> ${x[3]}</p><p class="meta" style="margin:0">Correspondance TCP/IP (indicative) : <b>${x[4]}</b></p>`;};
    OSI.forEach(o=>{const b=document.createElement('button');b.type='button';b.className='layer';b.dataset.n=o[0];b.innerHTML=`<span class="n">${o[0]}</span><span>${o[1]}</span><span class="tcpip">${o[4]}</span>`;b.onclick=()=>show(o[0]);L.appendChild(b);});
    show(4);
  },
  encapsulation(el){
    const steps=[['Données de l\'application (requête HTTP)',['data']],['Transport : ajout de l\'en-tête TCP → segment',['tcp','data']],['Réseau : ajout de l\'en-tête IP → paquet',['ip','tcp','data']],['Liaison : en-tête et remorque Ethernet → trame',['eth','ip','tcp','data','teth']],['Physique : la trame est transmise sous forme de bits',['bits']]];
    const lab={data:['h-data','Données HTTP'],tcp:['h-tcp','TCP'],ip:['h-ip','IP'],eth:['h-eth','Ethernet'],teth:['t-eth','FCS']};let i=0;
    el.innerHTML='<p class="step-label" aria-live="polite"></p><div class="encap"></div><div class="row" style="justify-content:center"><button class="btn" type="button" data-p>'+ICON('arrow-left')+' Étape précédente</button><button class="btn primary" type="button" data-n>Étape suivante '+ICON('arrow-right')+'</button></div><p class="note" style="justify-content:center">Représentation simplifiée : tailles et champs omis.</p>';
    const r=()=>{el.querySelector('.step-label').textContent=`Étape ${i+1}/${steps.length} — ${steps[i][0]}`;
      el.querySelector('.encap').innerHTML='<div class="pdu">'+(steps[i][1][0]==='bits'?'<span class="h-data">0110 1001 0010 1110 1011 0001 …</span>':steps[i][1].map(k=>`<span class="${lab[k][0]}">${lab[k][1]}</span>`).join(''))+'</div>';
      el.querySelector('[data-p]').disabled=i===0;el.querySelector('[data-n]').disabled=i===steps.length-1;};
    el.querySelector('[data-p]').onclick=()=>{i--;r();};el.querySelector('[data-n]').onclick=()=>{i++;r();};r();
  },
  masque(el){
    const opts=['192.168.10.10/24','172.16.5.20/16','10.0.0.1/8','192.168.1.130/25'];
    el.innerHTML=`<div class="row"><label class="lbl" style="margin:0">Adresse <select style="width:auto;margin-left:8px">${opts.map(o=>`<option>${o}</option>`).join('')}</select></label><label class="chk"><input type="checkbox" checked>Afficher les bits</label></div><div class="ipline"></div><div class="bits"></div><div class="hyp"><span class="oct net" style="font-size:11px;padding:2px 8px">réseau</span><span class="oct host" style="font-size:11px;padding:2px 8px">hôte</span></div>`;
    const sel=el.querySelector('select'),cb=el.querySelector('input'),bitsEl=el.querySelector('.bits');
    const r=()=>{const [a,p]=sel.value.split('/'),o=a.split('.').map(Number),pre=+p,full=Math.floor(pre/8);
      el.querySelector('.ipline').innerHTML=o.map((x,i)=>`<span class="oct ${i<full?'net':'host'}">${x}</span>`).join('<span>.</span>')+`<span class="oct">/${pre}</span>`;
      const bits=o.map(x=>x.toString(2).padStart(8,'0')).join('');let h='';for(let i=0;i<32;i++){h+=i<pre?`<span class="bn">${bits[i]}</span>`:bits[i];if(i%8===7&&i<31)h+=' . ';}
      bitsEl.innerHTML=h+(pre%8?'<br><small>Ici, la frontière réseau/hôte passe à l\'intérieur du 4ᵉ octet.</small>':'');};
    sel.onchange=r;cb.onchange=()=>{bitsEl.hidden=!cb.checked;};r();
  },
  'sous-reseau-24'(el){
    let seed=Date.now()%100000,cur;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
    el.innerHTML=`<p class="q">Ces deux adresses sont-elles dans le même réseau ?</p><div class="ipline" data-pair></div><div class="row"><button class="btn" type="button" data-a="1">Même réseau</button><button class="btn" type="button" data-a="0">Réseaux différents</button><span class="spacer"></span><button class="btn ghost" type="button" data-new>${ICON('refresh')} Nouvel exercice</button></div><div class="feedback" data-gfb></div><p class="note" data-seed></p>`;
    const n=()=>{const s=seed,r=k=>Math.floor(rnd()*k),b=[192,168,r(255)],same=rnd()<.5,b2=same?b:[192,168,(b[2]+1+r(5))%255],a1=[...b,1+r(253)],a2=[...b2,1+r(253)];
      cur=ip.info(a1,24).net===ip.info(a2,24).net;el.querySelector('[data-pair]').innerHTML=`<span class="oct">${a1.join('.')}/24</span><span>et</span><span class="oct">${a2.join('.')}/24</span>`;
      el.querySelector('[data-seed]').textContent='Exercice généré (graine '+s+') : la correction est calculée, pas saisie.';el.querySelector('[data-gfb]').className='feedback';};
    el.querySelector('[data-new]').onclick=n;
    el.querySelectorAll('[data-a]').forEach(bt=>bt.onclick=()=>{const g=(bt.dataset.a==='1')===cur,f=el.querySelector('[data-gfb]');f.className='feedback show '+(g?'ok':'ko');f.textContent=g?'Correct : en /24, on compare les trois premiers octets.':'Non : en /24, comparez les trois premiers octets des deux adresses.';});
    n();
  }
};

/* =====================================================================
   2. RENDU MARKDOWN SÛR (le HTML brut est neutralisé, rien n'est exécuté)
   ===================================================================== */
function inline(raw){
  const codes=[];
  let s=String(raw).replace(/`([^`]+)`/g,(m,c)=>{codes.push(c);return '\u0000'+(codes.length-1)+'\u0000';});
  s=esc(s);
  s=s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g,(m,a)=>`<span class="md-img">${ICON('image')} Image non importée${a?' : '+a:''}</span>`);
  s=s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(m,t,u)=>{
    if(/^#item:/.test(u))return `<a href="${u}" data-item-link="${u.slice(6)}">${t}</a>`;
    const safe=/^(https?:\/\/|mailto:)/i.test(u);
    return safe?`<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`:t;});
  s=s.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>');
  s=s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g,'$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g,(m,i)=>'<code>'+esc(codes[+i])+'</code>');
}
const CALLOUTS={perimetre:['','compass','Périmètre'],analogie:['analogy','bulb','Analogie'],attention:['warn','alert','Attention'],complement:['comp','puzzle','Complément pédagogique'],retenir:['ok','check-circle','À retenir']};
const isBlockStart=l=>FENCE.test(l)||/^#{1,6}\s/.test(l)||/^\s*>/.test(l)||/^\s*([-*+]|\d+[.)])\s+/.test(l)||/^\s*\|/.test(l)||/^\s*(-{3,}|\*{3,})\s*$/.test(l);
const cells=r=>r.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(c=>c.trim());
function minLevel(L){let c=false,m=7;L.forEach(l=>{if(FENCE.test(l)){c=!c;return;}const h=!c&&l.match(/^(#{1,6})\s/);if(h)m=Math.min(m,h[1].length);});return m;}
function md2html(src,opt){
  opt=opt||{};
  const L=String(src).replace(/\r\n?/g,'\n').split('\n'),out=[];let i=0;
  const shift=opt.shift!=null?opt.shift:2-Math.min(minLevel(L),6);
  while(i<L.length){
    const l=L[i];
    const f=l.match(/^\s*(```|~~~)\s*([\w+-]*)\s*(.*)$/);
    if(f){const buf=[];i++;while(i<L.length&&!L[i].trim().startsWith(f[1])){buf.push(L[i]);i++;}i++;const lang=f[2].toLowerCase();
      if(TYPES[lang]){out.push(renderActivity(lang,buf));continue;}
      if(lang==='mermaid'){out.push(`<figure class="md-mermaid"><figcaption>Schéma Mermaid : la plateforme affichera le diagramme et son alternative textuelle (la maquette montre la source)</figcaption><pre><code>${esc(buf.join('\n'))}</code></pre></figure>`);continue;}
      if(lang==='terminal'){out.push(`<div class="terminal-wrap"><pre><code>${buf.map(x=>{const e=esc(x);return /^(C:\\.*?&gt;|\$ )/.test(x)?e.replace(/^(C:\\.*?&gt;|\$ )/,'<span class="prompt">$1</span>'):e;}).join('\n')}</code></pre>${/illustratif/i.test(f[3])?`<p class="note">${ICON('info','sm')}<span>Sortie illustrative : les valeurs varient selon votre machine.</span></p>`:''}</div>`);continue;}
      out.push(`<pre${lang?` data-lang="${esc(lang)}"`:''}><code>${esc(buf.join('\n'))}</code></pre>`);continue;}
    const h=l.match(/^(#{1,6})\s+(.*)$/);
    if(h){const n=Math.max(2,Math.min(h[1].length+shift,6));out.push(`<h${n}>${inline(h[2])}</h${n}>`);i++;continue;}
    if(/^\s*(-{3,}|\*{3,})\s*$/.test(l)){out.push('<hr>');i++;continue;}
    if(/^\s*\|/.test(l)&&i+1<L.length&&/^\s*\|?\s*:?-{2,}/.test(L[i+1])){
      const head=cells(l);i+=2;const rows=[];
      while(i<L.length&&/^\s*\|/.test(L[i])){rows.push(cells(L[i]));i++;}
      out.push('<table><thead><tr>'+head.map(c=>`<th>${inline(c)}</th>`).join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>`<td>${inline(c)}</td>`).join('')+'</tr>').join('')+'</tbody></table>');continue;}
    if(/^\s*>/.test(l)){const buf=[];while(i<L.length&&/^\s*>/.test(L[i])){buf.push(L[i].replace(/^\s*>\s?/,''));i++;}
      const c=buf[0].match(/^\[!(\w+)\]\s*(.*)$/),k=c&&CALLOUTS[norm(c[1])];
      if(k){out.push(`<div class="callout ${k[0]}"><div class="k">${ICON(k[1],'sm')} ${esc(c[2]||k[2])}</div>${md2html(buf.slice(1).join('\n'),{shift})}</div>`);continue;}
      out.push('<div class="callout">'+md2html(buf.join('\n'),{shift})+'</div>');continue;}
    if(/^\s*([-*+]|\d+[.)])\s+/.test(l)){
      const ord=/^\s*\d/.test(l),items=[];
      while(i<L.length&&(/^\s*([-*+]|\d+[.)])\s+/.test(L[i])||(/^\s{2,}\S/.test(L[i])&&items.length))){
        if(/^\s*([-*+]|\d+[.)])\s+/.test(L[i]))items.push(L[i].replace(/^\s*([-*+]|\d+[.)])\s+/,''));else items[items.length-1]+=' '+L[i].trim();i++;}
      out.push(`<${ord?'ol':'ul'}>`+items.map(t=>{const c=t.match(/^\[([ xX])\]\s+(.*)$/);return '<li>'+(c?(c[1]===' '?ICON('square')+' ':ICON('check-square')+' ')+inline(c[2]):inline(t))+'</li>';}).join('')+`</${ord?'ol':'ul'}>`);continue;}
    if(!l.trim()){i++;continue;}
    const buf=[];while(i<L.length&&L[i].trim()&&!isBlockStart(L[i])){buf.push(L[i].trim());i++;}
    if(!buf.length){buf.push(L[i]);i++;}
    out.push('<p>'+inline(buf.join(' '))+'</p>');
  }
  return out.join('\n');
}


/* =====================================================================
   SOURCES DES CONTENUS
   - site publié : lecture des fichiers par le réseau (fetch), lecture seule ;
   - outil formateur : dossier choisi sur le disque (Chrome / Edge), lecture et écriture.
   ===================================================================== */
const HttpSource=base=>({kind:'http',writable:false,label:'contenus du site (lecture seule)',
  async read(path){const r=await fetch(base+path,{cache:'no-cache'});if(!r.ok)throw new Error(`« ${path} » introuvable (${r.status})`);return r.text();}});
function FolderSource(dir,label){
  return{kind:'folder',writable:true,label,
    async _dir(parts,create){let d=dir;for(const p of parts)d=await d.getDirectoryHandle(p,{create});return d;},
    async read(path){const parts=path.split('/'),f=parts.pop();const d=await this._dir(parts,false);return(await(await d.getFileHandle(f)).getFile()).text();},
    async write(path,text){const parts=path.split('/'),f=parts.pop();const d=await this._dir(parts,true);const h=await d.getFileHandle(f,{create:true});const w=await h.createWritable();await w.write(text);await w.close();},
    async has(path){try{const parts=path.split('/'),f=parts.pop();const d=await this._dir(parts,false);await d.getFileHandle(f);return true;}catch(e){return false;}},
    async hasDir(name){try{await dir.getDirectoryHandle(name);return true;}catch(e){return false;}}
  };
}
let SRC=HttpSource(CFG.contenus||'contenus/');

/* ===== Chargement du catalogue et des modules ===== */
const COVERS={bleu:'c-net',vert:'c-db',orange:'c-dev',violet:'c-import'};
let COURSES={},CAT=null,LOAD_ERR=null,LOAD_WARN=[];
async function loadAll(){
  COURSES={};LOAD_ERR=null;LOAD_WARN=[];
  try{CAT=JSON.parse(await SRC.read('catalogue.json'));if(!Array.isArray(CAT.modules))throw new Error('« catalogue.json » : la liste « modules » est absente.');}
  catch(e){LOAD_ERR=e.message||String(e);CAT={modules:[]};return;}
  for(const dir of CAT.modules){
    if(typeof dir!=='string'||!BL.SAFE_DIR.test(dir)){LOAD_WARN.push(`Nom de dossier refusé dans catalogue.json : « ${dir} ».`);continue;}
    try{COURSES[dir]=buildCourse(dir,JSON.parse(await SRC.read(dir+'/module.json')));}
    catch(e){LOAD_WARN.push(`Module « ${dir} » non chargé : ${e.message||e}`);}
  }
}
function buildCourse(dir,raw){
  const c={id:dir,raw,code:raw.code||'',title:raw.titre||dir,domain:raw.domaine||'',level:raw.niveau||'',duration:raw.duree||'',desc:raw.description||'',
    status:raw.statut==='complement'?'comp':'off',cover:COVERS[raw.couleur]||'c-import',icon:/^[a-z-]+$/.test(raw.icone||'')?raw.icone:'book',
    items:[{id:'overview',kind:'overview',title:'Présentation du module'}]};
  raw.sequences=Array.isArray(raw.sequences)?raw.sequences:[];
  raw.sequences.forEach(seq=>{
    if(seq.groupe)c.items.push({group:seq.groupe});
    seq.elements=Array.isArray(seq.elements)?seq.elements:[];
    seq.elements.forEach(el=>{
      const okFile=el.fichier&&BL.SAFE_FILE.test(el.fichier);
      if(el.fichier&&!okFile)LOAD_WARN.push(`${dir} : nom de fichier refusé « ${el.fichier} ».`);
      c.items.push({id:String(el.id||'el'+(++uid)),kind:el.type==='tp'?'tp':'chapter',num:el.numero||null,title:el.titre||el.id,minutes:el.duree_min||null,parent:el.parent,file:okFile?el.fichier:null,raw:el,seq});
    });
  });
  return c;
}
async function getText(c,it){
  if(it.text!=null)return it.text;
  if(!it.file)return null;
  try{it.text=await SRC.read(c.id+'/'+it.file);it.loadError=null;}catch(e){it.loadError=e.message||String(e);return null;}
  return it.text;
}

const itemsOf=c=>c.items.filter(x=>!x.group);
const findItem=(c,id)=>c.items.find(x=>x.id===id);
const fullTitle=c=>c.code&&!norm(c.title).startsWith(norm(c.code))?c.code+' — '+c.title:c.title;
const shortTitle=it=>it.kind==='overview'?'Présentation':it.kind==='tp'?it.title.split(' — ')[0]:(it.num?'Chapitre '+it.num:it.title);
const keyOf=(c,it)=>c.id+'/'+it.id;
function stateOf(c,it){if(TRAINER)return it.file||it.text!=null?'done':'todo';if(PROG.d.done[keyOf(c,it)])return'done';return PROG.d.last===keyOf(c,it)?'doing':'todo';}
const stIcon=s=>s==='done'?'check-circle':s==='doing'?'circle-dot':'circle';
function courseStats(c){const list=itemsOf(c).filter(x=>x.kind!=='overview'),done=list.filter(x=>PROG.d.done[keyOf(c,x)]).length;return{total:list.length,done,pct:list.length?Math.round(done/list.length*100):0};}

/* =====================================================================
   NAVIGATION : une adresse = un écran (le bouton Retour du navigateur fonctionne)
   ===================================================================== */
const ROUTES=TRAINER?{courses:'cours',library:'ajouter',guide:'activite'}:{home:'accueil',courses:'cours',progress:'progression'};
const DEFAULT=TRAINER?'cours':'accueil';
function nav(path){if(location.hash==='#/'+path)route();else location.hash='#/'+path;}
const goView=v=>nav(ROUTES[v]);
const openItem=(cid,iid)=>nav('cours/'+cid+'/'+(iid||'overview'));
let state={view:null,course:null,item:null};
const ed={c:null,it:null,dirty:false};
function route(){
  if(TRAINER&&state.view==='editor'&&ed.dirty)saveEd(true);
  const p=(location.hash.replace(/^#\/?/,'')||DEFAULT).split('/').map(decodeURIComponent);
  let view=Object.keys(ROUTES).find(k=>ROUTES[k]===p.join('/'))||(TRAINER?'courses':'home');
  if(p[0]==='cours'&&p[1]){const c=COURSES[p[1]];if(c){view='course';state.course=c;state.item=findItem(c,p[2])?p[2]:'overview';}else view='courses';}
  if(TRAINER&&p[0]==='editer'&&p[1]){const c=COURSES[p[1]],it=c&&findItem(c,p[2]);if(c&&it&&it.kind!=='overview'){view='editor';ed.c=c;ed.it=it;}else view='courses';}
  state.view=view;
  document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id==='v-'+view));
  const railKey=view==='course'||view==='editor'?'courses':view;
  document.querySelectorAll('.rail [data-go]').forEach(b=>b.setAttribute('aria-current',b.dataset.go===railKey?'page':'false'));
  renderCrumb();
  if(view==='home')renderHome();
  if(view==='courses')renderCatalogue();
  if(view==='progress')renderProgress();
  if(view==='course')renderCourse();
  if(view==='editor')renderEditor();
  window.scrollTo(0,0);
  const h=document.querySelector('#v-'+view+' h1');if(h){h.setAttribute('tabindex','-1');h.focus({preventScroll:true});}
}
function renderCrumb(){
  const sep=ICON('chevron-right'),a=(path,t)=>`<a href="#/${path}">${esc(t)}</a>`,b=t=>`<b aria-current="page">${esc(t)}</b>`,L=TRAINER?'Cours':'Mes cours';
  let h='';
  switch(state.view){
    case 'home':h=b('Accueil');break;
    case 'courses':h=b(L);break;
    case 'progress':h=b('Ma progression');break;
    case 'library':h=b('Ajouter un cours');break;
    case 'guide':h=b('Créer une activité');break;
    case 'course':{const c=state.course,it=findItem(c,state.item);
      h=a('cours',L)+sep+(it.kind==='overview'?b(c.code||c.title):a('cours/'+c.id+'/overview',c.code||c.title)+sep+(it.parent&&findItem(c,it.parent)?a('cours/'+c.id+'/'+it.parent,shortTitle(findItem(c,it.parent)))+sep:'')+b(shortTitle(it)));break;}
    case 'editor':h=a('cours','Cours')+sep+a('cours/'+ed.c.id+'/overview',ed.c.code||ed.c.title)+sep+b('Modifier · '+shortTitle(ed.it));break;
  }
  $('crumb').innerHTML=h;
}
document.addEventListener('click',e=>{
  const g=e.target.closest('[data-go]');if(g){e.preventDefault();goView(g.dataset.go);return;}
  const o=e.target.closest('[data-open]');if(o){e.preventDefault();const [c,i]=o.dataset.open.split(':');openItem(c,i);return;}
  const l=e.target.closest('[data-item-link]');if(l){e.preventDefault();openItem(state.course.id,l.dataset.itemLink);}
});
window.addEventListener('hashchange',route);
const THEME_KEY='learning-academy:theme';
let savedTheme=null;try{savedTheme=localStorage.getItem(THEME_KEY);}catch(e){}
if(savedTheme==='dark'||savedTheme==='light')root.dataset.theme=savedTheme;
else if(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)root.dataset.theme='dark';
$('theme').onclick=()=>{const t=root.dataset.theme==='dark'?'light':'dark';root.dataset.theme=t;try{localStorage.setItem(THEME_KEY,t);}catch(e){}};

function loadErrorCard(){
  if(!LOAD_ERR)return '';
  if(TRAINER)return `<div class="card placeholder"><div class="big">${ICON('upload','lg')}</div><h3>Ouvrez le dossier de votre site</h3><p class="meta" style="justify-content:center;max-width:60ch;margin:0 auto">Choisissez le dossier <b>docs</b> de votre dépôt (celui qui contient <code>contenus/</code>). L'outil y lira les cours et y enregistrera vos modifications.</p><div class="row" style="justify-content:center;margin-top:14px"><button class="btn primary" data-open-folder>${ICON('upload')} Ouvrir le dossier docs</button></div><p class="note" style="justify-content:center">${ICON('info','sm')}<span>Détail technique : ${esc(LOAD_ERR)}</span></p></div>`;
  return `<div class="card placeholder"><div class="big">${ICON('alert','lg')}</div><h3>Les cours n'ont pas pu être chargés</h3><p class="meta" style="justify-content:center;max-width:62ch;margin:0 auto">Si vous avez ouvert <code>index.html</code> par un double-clic, le navigateur bloque la lecture des fichiers de cours : utilisez un serveur local (voir LISEZMOI) ou la version en ligne.</p><p class="note" style="justify-content:center">${ICON('info','sm')}<span>Détail technique : ${esc(LOAD_ERR)}</span></p></div>`;
}
function warnCard(){return LOAD_WARN.length&&TRAINER?`<div class="callout warn" style="margin-top:18px"><div class="k">${ICON('alert','sm')} Points à vérifier dans les contenus</div><ul>${LOAD_WARN.map(w=>'<li>'+esc(w)+'</li>').join('')}</ul></div>`:'';}

/* ===== Accueil (étudiant) ===== */
function renderHome(){
  const all=Object.values(COURSES);
  let hero='';
  const last=PROG.d.last&&PROG.d.last.split('/'),lc=last&&COURSES[last[0]],li=lc&&findItem(lc,last[1]);
  if(li){hero=`<span class="eyebrow">Reprendre où vous en étiez</span><h1 id="t-home">${esc(li.title)}</h1><p>${esc(lc.code||lc.title)} · ${esc(shortTitle(li))}</p><div class="progress on-dark"><span style="width:${courseStats(lc).pct}%"></span></div><div class="row" style="margin-top:20px"><button class="btn light" data-open="${lc.id}:${li.id}">Continuer ${ICON('arrow-right')}</button><button class="btn ghost-light" data-open="${lc.id}:overview">Voir le module</button></div>`;}
  else if(all.length){const c=all[0];hero=`<span class="eyebrow">Bienvenue</span><h1 id="t-home">${esc(fullTitle(c))}</h1><p>${esc(c.desc||'Commencez votre premier module.')}</p><div class="row" style="margin-top:20px"><button class="btn light" data-open="${c.id}:overview">Commencer ${ICON('arrow-right')}</button></div>`;}
  else hero=`<span class="eyebrow">Bienvenue</span><h1 id="t-home">Learning Academy</h1><p>Aucun cours disponible pour le moment.</p>`;
  $('home-hero').innerHTML=hero;
  const vals=Object.values(PROG.d.acts),ch=all.reduce((n,c)=>n+courseStats(c).done,0),tot=all.reduce((n,c)=>n+courseStats(c).total,0);
  $('stat-ch').textContent=`${ch} / ${tot}`;$('stat-ok').textContent=vals.filter(v=>!v.h).length;$('stat-help').textContent=vals.filter(v=>v.h).length;
  $('home-courses').innerHTML=loadErrorCard()||all.map(courseCard).join('');
}
/* ===== Catalogue ===== */
function courseCard(c){
  const n=itemsOf(c).filter(x=>x.kind!=='overview').length,st=courseStats(c),avail=itemsOf(c).filter(x=>x.kind!=='overview'&&x.file).length;
  const firstWithFile=(itemsOf(c).find(x=>x.kind!=='overview'&&x.file)||itemsOf(c).find(x=>x.kind!=='overview')||{}).id;
  const btn=TRAINER?`<div class="row"><a class="btn primary" href="#/editer/${c.id}/${firstWithFile||''}">${ICON('pen','sm')} Modifier</a><button class="btn" data-open="${c.id}:overview">${ICON('eye','sm')} Aperçu étudiant</button></div>`
    :`<button class="btn ${st.done?'primary':''}" data-open="${c.id}:overview">${st.done?'Continuer':'Commencer'}</button>`;
  return `<div class="card module-card"><div class="cover ${c.cover}">${ICON(c.icon,'xl')}</div><div class="row">${c.domain?`<span class="tag t-off">${esc(c.domain)}</span>`:''}${c.level?`<span class="tag t-mut">${esc(c.level)}</span>`:''}${c.status==='comp'?'<span class="tag t-comp">Complément</span>':''}</div>
    <h3>${esc(fullTitle(c))}</h3><p class="meta">${c.duration?`<span>${ICON('clock','sm')} ${esc(c.duration)}</span>`:''}<span>${ICON('book','sm')} ${n} étapes${TRAINER?` · ${avail} rédigée${avail>1?'s':''}`:''}</span></p>
    ${TRAINER?'':`<div class="progress" aria-label="Progression ${st.pct} %"><span style="width:${st.pct}%"></span></div>`}${btn}</div>`;
}
function renderCatalogue(){
  const all=Object.values(COURSES);
  $('catalogue').innerHTML=loadErrorCard()||(all.length?all.map(courseCard).join(''):`<p class="meta">Aucun cours dans le catalogue.</p>`);
  $('catalogue-warn').innerHTML=warnCard();
}
/* ===== Progression (étudiant) ===== */
function renderProgress(){
  const all=Object.values(COURSES);
  $('prog-list').innerHTML=all.map(c=>{const s=courseStats(c),acts=Object.entries(PROG.d.acts).filter(([k])=>k.startsWith(c.id+'/'));
    return `<div class="card"><h3>${esc(fullTitle(c))}</h3><div class="row" style="margin:10px 0"><div class="progress" style="flex:1"><span style="width:${s.pct}%"></span></div><b>${s.pct} %</b></div>
      <div class="status-list"><div class="status"><span>Étapes terminées</span><span class="tag t-ok">${s.done} / ${s.total}</span></div><div class="status"><span>Activités réussies sans aide</span><span class="tag t-ok">${acts.filter(([,v])=>!v.h).length}</span></div><div class="status"><span>Activités réussies avec indices</span><span class="tag t-mut">${acts.filter(([,v])=>v.h).length}</span></div></div>
      <div class="row" style="margin-top:14px"><button class="btn" data-open="${c.id}:overview">Ouvrir le module</button></div></div>`;}).join('')||'<p class="meta">Aucun cours.</p>';
}
if(!TRAINER){
  $('prog-reset').onclick=function(){if(this.dataset.armed!=='1'){this.dataset.armed='1';this.querySelector('span').textContent='Confirmer : tout effacer';setTimeout(()=>{this.dataset.armed='0';this.querySelector('span').textContent='Effacer ma progression';},4000);return;}
    PROG.reset();this.dataset.armed='0';this.querySelector('span').textContent='Effacer ma progression';toast('Progression effacée sur cet appareil');renderProgress();};
}

/* ===== Cours : plan à gauche, contenu à droite, pages précédente / suivante ===== */
let courseToken=0;
async function renderCourse(){
  const c=state.course,it=findItem(c,state.item),list=itemsOf(c),idx=list.indexOf(it),token=++courseToken;
  if(!TRAINER&&it.kind!=='overview'){PROG.d.last=keyOf(c,it);PROG.save();}
  const st=courseStats(c);
  let g='';for(const x of c.items){if(x.group)g=x.group;if(x===it)break;}
  let body='';
  if(it.kind==='overview'){
    body=`<div class="item-head"><div class="row">${c.domain?`<span class="tag t-off">${esc(c.domain)}</span>`:''}${c.level?`<span class="tag t-mut">${esc(c.level)}</span>`:''}${c.duration?`<span class="tag t-mut">${ICON('clock','sm')} ${esc(c.duration)}</span>`:''}</div><h1>${esc(fullTitle(c))}</h1>${c.desc?`<p class="lead">${esc(c.desc)}</p>`:''}</div>
      ${TRAINER?'':`<div class="row" style="margin-bottom:8px"><div class="progress" style="flex:1;max-width:360px"><span style="width:${st.pct}%"></span></div><span class="meta">${st.done}/${st.total} étapes terminées</span></div>`}
      <h2>Déroulé</h2><ol class="ov-list">`+c.items.filter(x=>x.kind!=='overview').map(x=>{
        if(x.group)return `<li class="plan-group" style="padding-left:4px">${esc(x.group)}</li>`;
        const s=stateOf(c,x);
        return `<li class="st-${s}"><a href="#/cours/${c.id}/${encodeURIComponent(x.id)}"${x.parent?' style="margin-left:28px"':''}><span class="num">${s==='done'&&!TRAINER?ICON('check'):x.kind==='tp'?ICON('flask'):x.num||'•'}</span><span><b>${esc(x.title)}</b><br><small>${x.kind==='tp'?'TP · ':''}${x.minutes?'≈ '+x.minutes+' min':''}${x.file?'':' · à venir'}</small></span>${ICON('chevron-right')}</a></li>`;}).join('')+'</ol>';
  } else {
    body=`<div class="item-head"><div class="row">${g?`<span class="tag t-mut">${esc(g)}</span>`:''}<span class="tag ${it.kind==='tp'?'t-warn':'t-off'}">${it.kind==='tp'?ICON('flask','sm')+' TP':'Chapitre'+(it.num?' '+it.num:'')}</span>${it.minutes?`<span class="tag t-mut">${ICON('clock','sm')} ${it.minutes} min</span>`:''}<span class="tag t-mut" id="act-count" hidden></span></div>
      <h1>${esc(it.title)}</h1><div class="item-actions" id="item-actions"></div></div><div id="item-zone"><p class="meta">Chargement…</p></div>`;
  }
  const prev=list[idx-1],next=list[idx+1];
  body+=`<nav class="pager" aria-label="Pages du cours">${prev?`<a href="#/cours/${c.id}/${encodeURIComponent(prev.id)}" class="prev"><small>${ICON('arrow-left','sm')} Précédent</small><b>${esc(prev.title)}</b></a>`:'<span class="empty"></span>'}${next?`<a href="#/cours/${c.id}/${encodeURIComponent(next.id)}" class="next"><small>Suivant ${ICON('arrow-right','sm')}</small><b>${esc(next.title)}</b></a>`:'<span class="empty"></span>'}</nav>`;
  $('course-main').innerHTML=body;
  renderPlan(c,it,[]);
  if(it.kind==='overview')return;
  const src=await getText(c,it);
  if(token!==courseToken)return;
  const zone=$('item-zone'),acts=$('item-actions');
  if(src==null){
    zone.innerHTML=it.loadError?`<div class="callout warn"><div class="k">${ICON('alert','sm')} Fichier introuvable</div><p>${esc(it.loadError)}</p></div>`:
      `<div class="card placeholder"><div class="big">${ICON('file','lg')}</div><h3>${TRAINER?'Chapitre encore vide':'Contenu à venir'}</h3><p class="meta" style="justify-content:center">${TRAINER?'Aucun fichier .md n\'est associé à cette étape.':'Ce chapitre sera bientôt disponible.'}</p>${TRAINER?`<div class="row" style="justify-content:center;margin-top:10px"><a class="btn primary" href="#/editer/${c.id}/${encodeURIComponent(it.id)}">${ICON('pen')} Rédiger ce chapitre</a></div>`:''}</div>`;
    if(TRAINER)acts.innerHTML='';
    else acts.innerHTML=markBtn(c,it);
  } else {
    zone.innerHTML=`<div class="md-body" id="item-body">${renderMd(src,keyOf(c,it))}</div>`;
    const n=scanActivities(src).length,ac=$('act-count');if(n){ac.hidden=false;ac.innerHTML=`${ICON('puzzle','sm')} ${n} activité${n>1?'s':''}`;}
    acts.innerHTML=TRAINER?`<button class="btn" data-proj>${ICON('play')} Projeter</button><a class="btn primary" href="#/editer/${c.id}/${encodeURIComponent(it.id)}">${ICON('pen')} Modifier</a>`:markBtn(c,it);
    hydrate(zone);
    const pj=acts.querySelector('[data-proj]');if(pj)pj.onclick=()=>openProj(slidesFromMd(src,c,it),fullTitle(c),it.title);
  }
  const mk=acts.querySelector('[data-mark]');if(mk)mk.onclick=()=>{const k=keyOf(c,it);if(PROG.d.done[k])delete PROG.d.done[k];else PROG.d.done[k]=true;PROG.save();renderCourse();};
  const secs=[...document.querySelectorAll('#item-body > h2')];secs.forEach((h,k)=>h.id='sec-'+k);
  renderPlan(c,it,secs);
}
const markBtn=(c,it)=>{const d=PROG.d.done[keyOf(c,it)];return `<button class="btn ghost" data-mark>${ICON(d?'check-circle':'circle')} ${d?'Terminé':'Marquer comme terminé'}</button>`;};
function renderPlan(c,it,secs){
  const st=courseStats(c);
  let h=`<summary><div class="kicker"><span>Plan du module</span>${ICON('chevron-right','sm chev')}</div><h2>${esc(fullTitle(c))}</h2>${TRAINER?'':`<div class="progress"><span style="width:${st.pct}%"></span></div><small>${st.done}/${st.total} étapes terminées</small>`}</summary><ul class="plan-list">`;
  c.items.forEach(x=>{
    if(x.group){h+=`<li class="plan-group">${esc(x.group)}</li>`;return;}
    const cur=x.id===it.id,s=x.kind==='overview'?'todo':stateOf(c,x),ic=x.kind==='overview'?'info':x.kind==='tp'&&s!=='done'?'flask':stIcon(s);
    h+=`<li class="plan-item st-${s}${x.parent?' child':''}${cur?' current':''}${x.kind!=='overview'&&!x.file&&x.text==null?' nomock':''}"><a href="#/cours/${c.id}/${encodeURIComponent(x.id)}"${cur?' aria-current="page"':''}>${ICON(ic)}<span>${x.num?x.num+'. ':''}${esc(x.title)}</span>${x.minutes?`<small>${x.minutes} min</small>`:''}</a>`;
    if(cur&&secs.length)h+='<ul class="plan-sections">'+secs.map((s,k)=>`<li><a href="#sec-${k}" data-sec="${k}">${esc(s.textContent)}</a></li>`).join('')+'</ul>';
    h+='</li>';
  });
  const plan=$('plan');plan.innerHTML=h+'</ul>';
  plan.querySelectorAll('[data-sec]').forEach(a=>a.onclick=e=>{e.preventDefault();const t=$('sec-'+a.dataset.sec);t.scrollIntoView({behavior:'smooth',block:'start'});t.setAttribute('tabindex','-1');t.focus({preventScroll:true});});
  if(window.innerWidth<=1100)plan.removeAttribute('open');else plan.setAttribute('open','');
}

/* =====================================================================
   OUTIL FORMATEUR (présent seulement si <html data-build="trainer">)
   ===================================================================== */
let saveEd=()=>{},renderEditor=()=>{},updateSourceChip=()=>{},openFolder=null;
if(TRAINER){
const slug=s=>norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'sans-titre';
function uniqueFile(c,base,extra){let f=base+'.md',k=2;const used=new Set(itemsOf(c).map(x=>x.file).filter(Boolean).concat(extra||[]));while(used.has(f))f=base+'-'+(k++)+'.md';return f;}
const fileBase=(kind,num,title)=>(kind==='tp'?'tp-':(num?String(num).padStart(2,'0')+'-':''))+slug(String(title).replace(/^(tp|chapitre)\s*[\d.]*\s*[—–:-]?\s*/i,''));
async function writeModule(c){if(SRC.writable)await SRC.write(c.id+'/module.json',JSON.stringify(c.raw,null,2)+'\n');}

/* ----- Dossier de travail : lecture et écriture directe des fichiers ----- */
updateSourceChip=function(){
  const chip=$('src-chip');
  chip.className='tag '+(SRC.writable?'t-ok':'t-warn');
  chip.innerHTML=SRC.writable?`${ICON('check','sm')} Dossier : ${esc(SRC.label||"ouvert")}`:`${ICON('lock','sm')} Lecture seule`;
  chip.title=SRC.writable?'Les modifications sont enregistrées directement dans ce dossier.':'Ouvrez le dossier docs de votre dépôt pour pouvoir enregistrer.';
  $('folder-btn').querySelector('span').textContent=SRC.writable?'Changer de dossier':'Ouvrir le dossier docs';
};
openFolder=async function(handle){
  let dir=null,label=handle.name;
  const sub=async(h,n)=>{try{return await h.getDirectoryHandle(n);}catch(e){return null;}};
  const hasCat=async h=>{try{await h.getFileHandle('catalogue.json');return true;}catch(e){return false;}};
  if(await hasCat(handle))dir=handle;
  else if(await sub(handle,'contenus')){dir=await sub(handle,'contenus');label+='/contenus';}
  else{const d=await sub(handle,'docs');const c=d&&await sub(d,'contenus');if(c){dir=c;label+='/docs/contenus';}}
  if(!dir){toast('Ce dossier ne contient ni « contenus/ » ni « catalogue.json ».','ko');return false;}
  SRC=FolderSource(dir,label);await loadAll();updateSourceChip();route();
  toast(LOAD_ERR?'Dossier ouvert, mais le catalogue est illisible':'Dossier ouvert : '+label,LOAD_ERR?'ko':'');return true;
};
async function pickFolder(){
  if(!window.showDirectoryPicker){toast('Ce navigateur ne permet pas d\'écrire dans un dossier : utilisez Chrome ou Edge.','ko');return;}
  try{const h=await window.showDirectoryPicker({mode:'readwrite',id:'learning-academy'});await openFolder(h);}
  catch(e){if(e&&e.name!=='AbortError')toast('Impossible d\'ouvrir le dossier : '+(e.message||e),'ko');}
}
$('folder-btn').onclick=pickFolder;
document.addEventListener('click',e=>{if(e.target.closest('[data-open-folder]')){e.preventDefault();pickFolder();}});

/* ----- Création d'un module (import d'un .md ou module vide) ----- */
async function createModule(meta,chapters){
  if(!SRC.writable&&!confirmMemory())return null;
  const base=slug(meta.code||meta.title);let id=base,k=2;
  while(COURSES[id]||(SRC.writable&&await SRC.hasDir(id)))id=base+'-'+(k++);
  const used=[],els=[];let n=0,lastCh=null;
  chapters.forEach((ch,i)=>{
    const tp=/^tp\b/i.test(ch.title),m=ch.title.match(/^chapitre\s+(\d+)/i);
    if(!tp&&!ch.intro)n=m?+m[1]:n+1;
    const title=tp||ch.intro?ch.title:ch.title.replace(/^chapitre\s+\d+\s*[—–:-]\s*/i,'');
    const num=tp||ch.intro?null:n,elId=tp?'tp-'+(i+1):ch.intro?'intro':'ch-'+String(n).padStart(2,'0');
    let f=fileBase(tp?'tp':'chapitre',num,ch.intro?'introduction':title)+'.md',j=2;while(used.includes(f))f=f.replace(/(-\d+)?\.md$/,'-'+(j++)+'.md');used.push(f);
    const el={id:elId,type:tp?'tp':'chapitre',titre:title,fichier:f};if(num)el.numero=num;if(ch.minutes)el.duree_min=ch.minutes;if(tp&&lastCh)el.parent=lastCh;
    if(!tp&&!ch.intro)lastCh=elId;els.push({el,text:ch.body});
  });
  const raw={code:meta.code||'',titre:meta.title,domaine:meta.domain,niveau:meta.level,duree:meta.duration||'',description:'',statut:meta.status==='comp'?'complement':'reference',couleur:'violet',icone:'file',
    sequences:[{groupe:'',elements:els.map(x=>x.el)}]};
  if(SRC.writable){
    for(const x of els)await SRC.write(id+'/'+x.el.fichier,x.text);
    await SRC.write(id+'/module.json',JSON.stringify(raw,null,2)+'\n');
    CAT.modules.push(id);await SRC.write('catalogue.json',JSON.stringify(CAT,null,2)+'\n');
  }
  const c=buildCourse(id,raw);COURSES[id]=c;
  itemsOf(c).forEach(it=>{const x=els.find(e=>e.el.id===it.id);if(x)it.text=x.text;});
  return c;
}
function confirmMemory(){toast('Aucun dossier ouvert : le cours est créé en mémoire seulement (perdu à la fermeture).','ko');return true;}
function meta(){return{title:$('m-title').value.trim(),code:$('m-code').value.trim(),domain:$('m-domain').value,level:$('m-level').value,duration:$('m-duration').value.trim(),status:$('m-status').value};}
$('imp-add').onclick=async()=>{
  const m=meta();if(!m.title){toast('Indiquez un titre.','ko');$('m-title').focus();return;}
  const c=await createModule(m,pending.r.chaps);if(!c)return;
  pending=null;$('imp-result').hidden=true;$('imp-empty').hidden=false;['m-title','m-code','m-duration'].forEach(x=>{$(x).value='';$(x).dataset.auto='0';});
  toast(SRC.writable?`Module créé dans le dossier « ${c.id} »`:'Module créé en mémoire');openItem(c.id,'overview');
};
$('new-course').onclick=async()=>{
  const m=meta();if(!m.title){toast('Indiquez au moins un titre dans « Informations du cours ».','ko');$('m-title').focus();return;}
  const c=await createModule(m,[{title:'Chapitre 1 — Premier chapitre',body:STARTER}]);if(!c)return;
  nav(`editer/${c.id}/${itemsOf(c).find(x=>x.kind!=='overview').id}`);
};
const STARTER='# Introduction\n\nRédigez ici le contenu du chapitre en Markdown.\n\n> [!retenir]\n> Une idée clé à retenir.\n';

/* ----- Éditeur de chapitre : Markdown + aperçu en direct ----- */
const edText=$('ed-text'),edPrev=$('ed-preview');
function edState(mem){const t=$('ed-state');
  if(ed.dirty){t.className='tag t-warn';t.innerHTML=ICON('pen','sm')+' Modifications non enregistrées';}
  else if(mem||!SRC.writable){t.className='tag t-warn';t.innerHTML=ICON('lock','sm')+' En mémoire seulement';}
  else{t.className='tag t-ok';t.innerHTML=ICON('check','sm')+' Enregistré';}
  $('ed-file').textContent=ed.it.file?`${ed.c.id}/${ed.it.file}`:'nouveau fichier, créé au premier enregistrement';
}
let edToken=0;
renderEditor=async function(){
  const c=ed.c,it=ed.it,token=++edToken;ed.dirty=false;
  $('ed-course').innerHTML=`${ICON('book','sm')} ${esc(fullTitle(c))}`;
  let g='',opts='';
  c.items.forEach(x=>{if(x.group){if(g)opts+='</optgroup>';g=x.group;opts+=`<optgroup label="${esc(x.group)}">`;return;}if(x.kind==='overview')return;
    opts+=`<option value="${esc(x.id)}"${x===it?' selected':''}>${x.num?x.num+'. ':''}${esc(x.title)}${x.file||x.text!=null?'':' (vide)'}</option>`;});
  $('ed-chapter').innerHTML=opts+(g?'</optgroup>':'');
  $('ed-title').value=it.title;edText.value='';edText.disabled=true;edState();
  const t=await getText(c,it);if(token!==edToken)return;
  edText.disabled=false;edText.value=t||'';
  if(it.loadError)toast('Fichier introuvable : '+it.loadError,'ko');
  edPreview(true);edState();
};
let edDeb;
function edPreview(reset){
  const ratio=reset?0:edPrev.scrollTop/Math.max(1,edPrev.scrollHeight-edPrev.clientHeight),v=edText.value;
  edPrev.innerHTML=`<h1 style="margin-top:18px">${esc($('ed-title').value||'Sans titre')}</h1>`+(v.trim()?renderMd(v):'<p class="meta">Commencez à écrire à gauche : l\'aperçu s\'affiche ici.</p>');
  hydrate(edPrev);edPrev.scrollTop=ratio*(edPrev.scrollHeight-edPrev.clientHeight);
  const acts=scanActivities(v),bad=acts.filter(a=>a.errors.length),words=v.replace(/```[\s\S]*?```/g,' ').split(/\s+/).filter(Boolean).length;
  $('ed-diag').innerHTML=`<span class="tag t-mut">${ICON('clock','sm')} ≈ ${Math.max(1,Math.round(words/180))} min de lecture</span><span class="tag t-mut">${ICON('puzzle','sm')} ${acts.length} activité${acts.length>1?'s':''}</span>`+
    (bad.length?bad.map(a=>`<button class="tag t-ko" type="button" data-line="${a.line}" title="${esc(a.errors.join(' '))}">${ICON('x-circle','sm')} Ligne ${a.line} : ${TYPES[a.type].label.toLowerCase()} à corriger</button>`).join(''):acts.length?`<span class="tag t-ok">${ICON('check-circle','sm')} Tous les blocs sont valides</span>`:'');
}
function edChanged(){ed.dirty=true;edState();clearTimeout(edDeb);edDeb=setTimeout(()=>edPreview(),200);}
edText.addEventListener('input',edChanged);$('ed-title').addEventListener('input',edChanged);
$('ed-diag').onclick=e=>{const b=e.target.closest('[data-line]');if(!b)return;const n=+b.dataset.line,L=edText.value.split('\n');
  const start=L.slice(0,n-1).join('\n').length+(n>1?1:0);edText.focus({preventScroll:true});edText.setSelectionRange(start,start+L[n-1].length);
  edText.scrollTop=(n-3)*parseFloat(getComputedStyle(edText).lineHeight);};
saveEd=async function(silent){
  const c=ed.c,it=ed.it,text=edText.value,t=$('ed-title').value.trim();
  it.text=text;if(t){it.title=t;it.raw.titre=t;}ed.dirty=false;
  const o=$('ed-chapter').querySelector(`option[value="${CSS.escape(it.id)}"]`);if(o)o.textContent=(it.num?it.num+'. ':'')+it.title;
  if(!SRC.writable){edState(true);toast('Gardé en mémoire : ouvrez le dossier docs pour enregistrer sur le disque.','ko');return;}
  try{
    if(!it.file){it.file=uniqueFile(c,fileBase(it.kind,it.num,it.title));it.raw.fichier=it.file;}
    await SRC.write(c.id+'/'+it.file,text);await writeModule(c);
    if(state.view==='editor'&&ed.it===it)edState();
    toast(silent?'Modifications enregistrées automatiquement':`Enregistré dans ${c.id}/${it.file}`);
  }catch(e){ed.dirty=true;if(ed.it===it)edState();toast('Échec de l\'enregistrement : '+(e.message||e),'ko');}
};
$('ed-save').onclick=()=>saveEd();
$('ed-chapter').onchange=e=>nav(`editer/${ed.c.id}/${encodeURIComponent(e.target.value)}`);
$('ed-view').onclick=()=>nav(`cours/${ed.c.id}/${encodeURIComponent(ed.it.id)}`);
function newChapter(c){
  const n=Math.max(0,...itemsOf(c).map(x=>x.num||0))+1;let id='ch-'+String(n).padStart(2,'0'),k=2;while(findItem(c,id))id='ch-'+String(n).padStart(2,'0')+'-'+(k++);
  let seq=c.raw.sequences[c.raw.sequences.length-1];if(!seq){seq={groupe:'',elements:[]};c.raw.sequences.push(seq);}
  const el={id,type:'chapitre',numero:n,titre:'Nouveau chapitre'};seq.elements.push(el);
  const it={id,kind:'chapter',num:n,title:el.titre,minutes:null,file:null,raw:el,seq,text:STARTER};c.items.push(it);return it;
}
$('ed-add-chap').onclick=async()=>{if(ed.dirty)await saveEd(true);const it=newChapter(ed.c);nav(`editer/${ed.c.id}/${it.id}`);setTimeout(()=>{ed.dirty=true;edState();$('ed-title').focus();$('ed-title').select();},80);};
document.querySelectorAll('#v-editor [data-mode]').forEach(b=>b.onclick=()=>{$('ed-layout').dataset.mode=b.dataset.mode;
  document.querySelectorAll('#v-editor [data-mode]').forEach(x=>x.setAttribute('aria-pressed',x===b));if(b.dataset.mode!=='edit')edPreview();});
function insert(before,after,placeholder,linePrefix){
  edText.focus();const a=edText.selectionStart,z=edText.selectionEnd,had=z>a,sel=edText.value.slice(a,z)||placeholder||'';
  let txt;
  if(linePrefix){const atLineStart=a===0||edText.value[a-1]==='\n';txt=(atLineStart?'':'\n')+sel.split('\n').map(l=>linePrefix+l).join('\n');}
  else txt=before+sel+after;
  edText.setRangeText(txt,a,z,'end');
  if(!linePrefix&&!had){const st=a+before.length;edText.setSelectionRange(st,st+sel.length);}
  edChanged();
}
const block=t=>{const a=edText.selectionStart,v=edText.value,pre=a===0||v.slice(0,a).endsWith('\n\n')?'':(v[a-1]==='\n'?'\n':'\n\n');insert(pre+t+'\n\n','','');};
const INS={
  h:()=>insert('','','Titre de section','# '),
  b:()=>insert('**','**','texte en gras'),
  i:()=>insert('*','*','texte en italique'),
  ul:()=>insert('','','élément','- '),
  table:()=>block('| Colonne 1 | Colonne 2 |\n|---|---|\n| Valeur | Valeur |'),
  code:()=>block('```\ncommande\n```'),
  slide:()=>block('---')
};
document.querySelectorAll('#v-editor [data-ins]').forEach(b=>b.onclick=()=>INS[b.dataset.ins]());
$('ed-callout').onchange=e=>{const v=e.target.value;if(!v)return;block(`> [!${v}]\n> ${v==='analogie'?'Votre analogie.\n> **Limite :** ce que l\'analogie ne montre pas.':'Votre texte.'}`);e.target.value='';};
$('ed-activity').onchange=e=>{const v=e.target.value;if(!v)return;block(TPL[v]);e.target.value='';};
edText.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();
  if(k==='s'){e.preventDefault();saveEd();}else if(k==='b'){e.preventDefault();INS.b();}else if(k==='i'){e.preventDefault();INS.i();}});
document.addEventListener('keydown',e=>{if(state.view==='editor'&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&e.target!==edText){e.preventDefault();saveEd();}});
window.addEventListener('beforeunload',e=>{if(state.view==='editor'&&ed.dirty){e.preventDefault();e.returnValue='';}});
$('ed-export').onclick=async()=>{
  if(ed.dirty)await saveEd(true);const c=ed.c;
  let out=`---\ntitre: ${c.title}\n${c.code?'code: '+c.code+'\n':''}${c.duration?'duree: '+c.duration+'\n':''}---\n`;
  for(const x of itemsOf(c).filter(x=>x.kind!=='overview')){
    let code=false;const body=((await getText(c,x))||'').trim().split('\n').map(l=>{if(FENCE.test(l))code=!code;return !code&&/^#{1,5}\s/.test(l)?'#'+l:l;}).join('\n');
    out+=`\n# ${x.kind==='tp'?x.title:'Chapitre '+(x.num||'')+' — '+x.title}\n\n${body}\n`;
  }
  const blob=new Blob([out],{type:'text/markdown;charset=utf-8'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=(c.code||c.id).replace(/[^\w-]+/g,'_')+'.md';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  toast('Fichier .md exporté');
};
function frontMatter(src){
  const m=src.match(/^---\n([\s\S]*?)\n---\n?/);if(!m)return{meta:{},body:src};
  const meta={};m[1].split('\n').forEach(x=>{const k=x.match(/^([\wÀ-ÿ-]+)\s*:\s*(.*)$/);if(k)meta[norm(k[1])]=k[2].replace(/^["']|["']$/g,'');});
  return{meta,body:src.slice(m[0].length)};
}
function headings(L){const hs=[];let c=false;L.forEach((l,i)=>{if(FENCE.test(l)){c=!c;return;}const m=!c&&l.match(/^(#{1,6})\s+(.+)$/);if(m)hs.push({i,lvl:m[1].length,t:m[2].trim()});});return hs;}
function splitRule(L,mode){
  const hs=headings(L);
  if(mode==='auto'){
    const ch=hs.filter(h=>/^(chapitre|tp)\b/i.test(h.t.replace(/[*_`]/g,'')));
    if(ch.filter(h=>/^chapitre/i.test(h.t.replace(/[*_`]/g,''))).length>=2){const lvl=ch[0].lvl;return{label:`titres « Chapitre … » et « TP … » (niveau ${lvl})`,re:new RegExp('^#{'+lvl+'}\\s+((?:Chapitre|TP)\\b.*)$','i')};}
    for(let lvl=1;lvl<=4;lvl++){if(hs.filter(h=>h.lvl===lvl).length>=2)return{label:`titres de niveau ${lvl}`,re:new RegExp('^#{'+lvl+'}\\s+(.+)$')};}
    return{label:'titres de niveau 1',re:/^#\s+(.+)$/};
  }
  return{label:`titres de niveau ${mode}`,re:new RegExp('^#{'+mode+'}\\s+(.+)$')};
}
function analyse(text,mode){
  const src=text.replace(/\r\n?/g,'\n').replace(/^\s*\n/,'');const {meta,body}=frontMatter(src);
  const L=body.split('\n'),rule=splitRule(L,mode),re=rule.re;
  let inCode=false,ignored=0,fences=0,mermaid=0,tables=0,images=0,rawHtml=0,h1=null;
  const chapters=[];let cur={title:null,lines:[]};
  for(let i=0;i<L.length;i++){const l=L[i];
    if(FENCE.test(l)){if(!inCode){fences++;if(/mermaid/.test(l))mermaid++;}inCode=!inCode;cur.lines.push(l);continue;}
    if(inCode){if(/^#{1,6}\s/.test(l))ignored++;cur.lines.push(l);continue;}
    if(/^#\s+/.test(l)&&!h1)h1=l.replace(/^#\s+/,'').trim();
    if(/^\s*\|/.test(l)&&i+1<L.length&&/^\s*\|?\s*:?-{2,}/.test(L[i+1]))tables++;
    images+=(l.match(/!\[[^\]]*\]\(/g)||[]).length;
    rawHtml+=(l.replace(/`[^`]*`/g,'').match(/<\/?[a-zA-Z][^>]*>/g)||[]).length;
    const m=l.match(re);
    if(m){if(cur.title!==null||cur.lines.join('').trim())chapters.push(cur);cur={title:m[1].trim(),lines:[]};}
    else cur.lines.push(l);
  }
  chapters.push(cur);
  let intro=null;if(chapters.length&&chapters[0].title===null){intro=chapters.shift();if(!intro.lines.join('').trim())intro=null;}
  const chaps=chapters.filter(c=>c.title!==null).map(c=>{const b=c.lines.join('\n'),words=b.replace(/```[\s\S]*?```/g,' ').split(/\s+/).filter(Boolean).length;return{title:c.title.replace(/[*_`]/g,''),body:b,minutes:Math.max(1,Math.round(words/180)),acts:scanActivities(b)};});
  if(intro)chaps.unshift({title:'Introduction',body:intro.lines.join('\n'),minutes:1,intro:true,acts:scanActivities(intro.lines.join('\n'))});
  return{meta,chaps,rule:rule.label,stats:{ignored,fences,mermaid,tables,images,rawHtml,unclosed:inCode},h1};
}
let pending=null,fileName='';
function loadFile(text,name){
  if(text.length>5e6){toast('Fichier trop volumineux pour la maquette (5 Mo maximum).');return;}
  ['m-title','m-code','m-duration'].forEach(id=>{if($(id).dataset.auto==='1')$(id).value='';});
  fileName=name;pending={text};refreshImport();
}
function refreshImport(){
  if(!pending)return;
  const r=analyse(pending.text,$('m-split').value);pending.r=r;
  const firstChap=r.chaps.find(c=>!c.intro);
  if(!$('m-title').value||$('m-title').dataset.auto==='1'){$('m-title').value=r.meta.titre||r.meta.title||(r.h1&&(!firstChap||r.h1!==firstChap.title)?r.h1.replace(/[*_`]/g,''):'')||fileName.replace(/\.(md|markdown|txt)$/i,'');$('m-title').dataset.auto='1';}
  if(r.meta.code&&!$('m-code').value){$('m-code').value=r.meta.code;$('m-code').dataset.auto='1';}
  if(r.meta.duree&&!$('m-duration').value){$('m-duration').value=r.meta.duree;$('m-duration').dataset.auto='1';}
  const s=r.stats,n=r.chaps.filter(c=>!c.intro).length,ntp=r.chaps.filter(c=>/^tp\b/i.test(c.title)).length,rep=[];
  const add=(ico,txt)=>rep.push(`<li><span class="ico ico-${ico}" aria-hidden="true">${ICON(ico)}</span><span>${txt}</span></li>`);
  n?add('check-circle',`${n-ntp} chapitre(s)${ntp?' et '+ntp+' TP':''} détecté(s), découpage sur les ${r.rule}`):add('x-circle','Aucun chapitre détecté : vérifiez le niveau de titre choisi pour le découpage.');
  const acts=r.chaps.flatMap(c=>c.acts.map(a=>Object.assign({chap:c.title},a))),bad=acts.filter(a=>a.errors.length);
  if(acts.length){const by={};acts.forEach(a=>by[a.type]=(by[a.type]||0)+1);
    add('puzzle',`${acts.length} activité(s) interactive(s) : `+Object.entries(by).map(([t,k])=>`${k} ${TYPES[t].label.toLowerCase()}`).join(', '));}
  else add('info','Aucun bloc d\'activité : le cours sera affiché en lecture seule. Voir « Créer une activité » pour en ajouter.');
  bad.forEach(a=>add('x-circle',`Bloc ${TYPES[a.type].label.toLowerCase()} à corriger (${esc(a.chap)}, ligne ${a.line} du chapitre) : ${esc(a.errors.join(' '))}`));
  add('info',`${s.fences-acts.length} bloc(s) de code, dont ${s.mermaid} schéma(s) Mermaid · ${s.tables} tableau(x)`);
  if(s.ignored)add('alert',`${s.ignored} ligne(s) commençant par « # » dans des blocs de code : ignorées pour le découpage (correct).`);
  if(s.images)add('alert',`${s.images} image(s) référencée(s) : à fournir séparément, non importées.`);
  if(s.rawHtml)add('shield',`${s.rawHtml} balise(s) HTML brute(s) neutralisée(s) : affichées comme du texte, jamais exécutées.`);
  if(s.unclosed)add('x-circle','Un bloc de code n\'est pas refermé (```) : la fin du fichier risque d\'être mal découpée.');
  const verdict=!n||s.unclosed?['t-ko','À corriger']:(bad.length||s.images||s.mermaid?['t-warn','Importable avec réserves']:['t-ok','Prêt']);
  $('imp-verdict').className='tag '+verdict[0];$('imp-verdict').textContent=verdict[1];
  $('imp-file').textContent=`${fileName} · ${(pending.text.length/1024).toFixed(1)} Ko · ${pending.text.split('\n').length} lignes`;
  $('imp-report').innerHTML=rep.join('');
  $('imp-count').textContent=r.chaps.length;
  $('imp-chaps').innerHTML=r.chaps.map((c,i)=>`<li><a href="#" tabindex="-1" style="pointer-events:none"><span class="num">${c.intro?ICON('info'):i+(r.chaps[0].intro?0:1)}</span><span><b>${esc(c.title)}</b><br><small>≈ ${c.minutes} min${c.acts.length?' · '+c.acts.length+' activité(s)':''}</small></span><span></span></a></li>`).join('');
  $('imp-add').disabled=!n;$('imp-empty').hidden=true;$('imp-result').hidden=false;
}
['m-title','m-code','m-duration'].forEach(id=>$(id).addEventListener('input',e=>e.target.dataset.auto='0'));
$('m-split').onchange=refreshImport;
const readFile=f=>{const rd=new FileReader();rd.onload=()=>loadFile(rd.result,f.name);rd.readAsText(f,'utf-8');};
$('md-file').onchange=e=>{const f=e.target.files[0];if(f)readFile(f);e.target.value='';};
$('md-sample').onclick=()=>loadFile(md('src-sample'),'exemple_initiation_git.md');
const drop=$('drop');
['dragenter','dragover'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.add('over');}));
['dragleave','drop'].forEach(t=>drop.addEventListener(t,e=>{e.preventDefault();drop.classList.remove('over');}));
drop.addEventListener('drop',e=>{const f=e.dataTransfer.files[0];if(!f)return;if(!/\.(md|markdown|txt)$/i.test(f.name)){toast('Format attendu : fichier Markdown (.md).');return;}readFile(f);});
const TPL={
  quiz:'```quiz\nquestion: Quelle couche OSI utilise les adresses IP ?\n- [ ] La couche liaison de données\n- [x] La couche réseau\n- [ ] La couche transport\nexplication: L\'adressage logique (IP) et l\'acheminement relèvent de la couche 3.\nindice: Une adresse IP permet de joindre un autre réseau.\nduree: 2 min\n```',
  association:'```association\nconsigne: Associez chaque protocole à sa fonction.\n- HTTP = Obtenir une page Web\n- DNS = Traduire un nom en adresse IP\n- SMTP = Envoyer un courriel\ndistracteur: Attribuer une adresse IP automatiquement\nindice: Le « N » de DNS signifie « Name ».\n```',
  ordre:'```ordre\nconsigne: Remettez dans l\'ordre la démarche de diagnostic.\n1. Vérifier la liaison physique\n2. Vérifier la configuration IP\n3. Tester la passerelle avec ping\n4. Tester la résolution de noms\n5. Tester le service\nindice: On part des couches basses.\n```',
  reponse:'```reponse\nquestion: Pour `10.1.2.3/24`, donnez l\'adresse de réseau et l\'adresse de diffusion.\ntype: ipv4\n- Adresse de réseau = 10.1.2.0\n- Adresse de diffusion = 10.1.2.255\nindice: En /24, seul le dernier octet désigne l\'hôte.\nexplication: Partie hôte à 0 pour le réseau, à 255 pour la diffusion.\n```',
  tp:'```tp\ntitre: Tester la joignabilité d\'un serveur\nduree: 20 min\noutil: Invite de commandes\ncontexte: Vous vérifiez qu\'un serveur de la salle répond.\nprecaution: N\'interrompez pas les services des autres postes.\nrepli: Utilisez la sortie fournie par le formateur.\n- Ouvrez l\'invite de commandes (déclaratif)\n- Exécutez `ping 192.168.1.1` (résultat)\n- Quel protocole ping utilise-t-il ? = ICMP (réponse)\n- Montrez votre résultat au formateur (retour)\ncritere: Le résultat du ping est interprété.\n```',
  simulation:'```simulation\nmodele: encapsulation\nconsigne: Faites défiler les étapes et nommez l\'unité de données à chaque couche.\n```'
};
const REF=[
  ['quiz','Question à choix unique ou multiple','question · <code>- [x]</code> juste · <code>- [ ]</code> faux · explication · indice (répétable)'],
  ['association','Relier des éléments deux à deux (listes déroulantes)','consigne · <code>- élément = correspondance</code> · distracteur (répétable) · indice'],
  ['ordre','Remettre des étapes dans l\'ordre','consigne · <code>1. 2. 3.</code> dans l\'ordre correct (affichées mélangées) · indice'],
  ['reponse','Saisie libre contrôlée : texte, nombre ou adresse IPv4','question · type · attendu (alternatives <code>a | b</code>) ou <code>- Champ = réponse</code> · tolerance · <code>erreur: valeur =&gt; message</code>'],
  ['tp','TP guidé pas à pas, avec blocage documentable','titre · duree · outil · contexte · precaution · repli · critere · étapes <code>- texte (déclaratif | résultat | réponse | facultatif | retour)</code> ; étape réponse : <code>question ? = attendu</code>'],
  ['simulation','Composant interactif développé, inséré par son nom','modele : <code>osi</code>, <code>encapsulation</code>, <code>masque</code>, <code>sous-reseau-24</code> · consigne'],
  ['encadrés','Encadrés pédagogiques (hors activité)','<code>&gt; [!perimetre]</code> · <code>[!analogie]</code> (avec <b>Limite :</b>) · <code>[!attention]</code> · <code>[!complement]</code> · <code>[!retenir]</code>'],
  ['autres','Terminal et projection','<code>```terminal illustratif</code> ajoute la mention « sortie illustrative » · une ligne <code>---</code> force une nouvelle diapositive en projection']
];
let curType='quiz';
$('types').innerHTML=Object.keys(TPL).map(t=>`<button type="button" data-t="${t}" aria-pressed="${t===curType}">${ICON(TYPES[t].icon,'sm')} ${TYPES[t].label}</button>`).join('');
$('ref').innerHTML='<thead><tr><th>Bloc</th><th>Usage</th><th>Clés</th></tr></thead><tbody>'+REF.map(r=>`<tr><td><code>${r[0]}</code></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')+'</tbody>';
function preview(){
  const v=$('editor').value;$('preview').innerHTML=md2html(v,{shift:0});hydrate($('preview'));
  const acts=scanActivities(v),bad=acts.filter(a=>a.errors.length).length;
  $('preview-state').innerHTML=!acts.length?'<span class="tag t-mut">Aucun bloc détecté</span>':bad?`<span class="tag t-ko">${ICON('x-circle','sm')} ${bad} bloc à corriger</span>`:`<span class="tag t-ok">${ICON('check-circle','sm')} Bloc valide</span>`;
}
function setType(t){curType=t;$('types').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t));$('editor').value=TPL[t];preview();}
$('types').onclick=e=>{const b=e.target.closest('[data-t]');if(b)setType(b.dataset.t);};
let deb;$('editor').addEventListener('input',()=>{clearTimeout(deb);deb=setTimeout(preview,250);});
$('reset-block').onclick=()=>setType(curType);
$('copy-block').onclick=()=>{const v=$('editor').value;
  const done=()=>toast('Bloc copié : collez-le dans votre fichier .md');
  if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(v).then(done,()=>{$('editor').select();document.execCommand('copy');done();});
  else{$('editor').select();try{document.execCommand('copy');}catch(e){}done();}};
setType('quiz');

}
function slidesFromMd(src,c,it){
  const L=src.split('\n'),secs=[];let s={title:null,lines:[]},inCode=false;
  const top=minLevel(L),sre=new RegExp('^#{'+top+'}\\s+(.+)$');
  for(const l of L){if(FENCE.test(l))inCode=!inCode;
    const m=!inCode&&l.match(sre);
    if(m){if(s.title||s.lines.join('').trim())secs.push(s);s={title:m[1],lines:[]};}
    else if(!inCode&&/^\s*-{3,}\s*$/.test(l)){secs.push(s);s={title:s.title,lines:[],cont:true};}
    else s.lines.push(l);}
  secs.push(s);
  const slides=[{html:`<div class="kicker">${esc(fullTitle(c))}${it.minutes?' · '+it.minutes+' min':''}</div><h1>${esc(it.title)}</h1>`}];
  secs.forEach(sec=>{
    const blocks=[];let b=[],code=false;
    sec.lines.forEach(l=>{if(FENCE.test(l))code=!code;if(!code&&!l.trim()&&!FENCE.test(l)){if(b.length){blocks.push(b.join('\n'));b=[];}}else b.push(l);});
    if(b.length)blocks.push(b.join('\n'));
    let part=[],len=0,k=sec.cont?1:0;
    const flush=()=>{slides.push({html:(sec.title?`<h2>${inline(sec.title)}${k?' <span style="color:var(--muted);font-size:.6em">(suite)</span>':''}</h2>`:'')+md2html(part.join('\n\n'),{shift:1})});k++;part=[];len=0;};
    blocks.forEach(bl=>{const isAct=/^\s*```\s*(quiz|association|ordre|reponse|tp|simulation)/.test(bl);
      if(part.length&&(isAct||len+bl.length>900))flush();part.push(bl);len+=isAct?900:bl.length;});
    if(part.length)flush();
  });
  return slides.filter(x=>x.html.replace(/<[^>]+>/g,'').trim());
}
const P=$('proj');let slides=[],si=0,t0=0,tick=null,lastFocus=null;
function openProj(sl,title,sub){
  slides=sl;si=0;$('p-title').textContent=title;$('p-sub').textContent=sub;lastFocus=document.activeElement;
  P.classList.add('open');P.classList.remove('blanked');document.body.style.overflow='hidden';P.focus();
  t0=Date.now();clearInterval(tick);$('p-timer').textContent='00:00';tick=setInterval(()=>{const s=Math.floor((Date.now()-t0)/1000);$('p-timer').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');},1000);
  renderSlide();
}
function renderSlide(){$('p-slide').innerHTML=slides[si].html;hydrate($('p-slide'));$('p-count').textContent=(si+1)+' / '+slides.length;
  $('p-bar').style.width=((si+1)/slides.length*100)+'%';$('p-prev').disabled=si===0;$('p-next').disabled=si===slides.length-1;P.querySelector('.stage').scrollTop=0;}
function closeProj(){P.classList.remove('open');document.body.style.overflow='';clearInterval(tick);
  if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen().catch(()=>{});if(lastFocus)lastFocus.focus();}
function full(){try{if(!document.fullscreenElement)P.requestFullscreen&&P.requestFullscreen().catch(()=>{});else document.exitFullscreen();}catch(e){}}
const next=()=>{if(si<slides.length-1){si++;renderSlide();}},prev=()=>{if(si>0){si--;renderSlide();}};
$('p-next').onclick=next;$('p-prev').onclick=prev;$('p-close').onclick=closeProj;$('p-full').onclick=full;
document.addEventListener('keydown',e=>{
  if(!P.classList.contains('open'))return;
  if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))return;
  if(['ArrowRight','PageDown',' '].includes(e.key)&&e.target.tagName!=='BUTTON'){e.preventDefault();next();}
  else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();prev();}
  else if(e.key==='Escape'){if(!document.fullscreenElement)closeProj();}
  else if(e.key==='b'||e.key==='B')P.classList.toggle('blanked');
  else if(e.key==='f'||e.key==='F')full();
  else if(e.key==='Home'){si=0;renderSlide();}else if(e.key==='End'){si=slides.length-1;renderSlide();}
});


/* ===== Démarrage ===== */
async function init(){
  await loadAll();
  updateSourceChip();
  route();
}
// Exposé uniquement pour les tests automatisés du prototype
window.__LA={openFolder:a=>openFolder(a),PROG,get COURSES(){return COURSES;},get SRC(){return SRC;},md2html,scanActivities};
init();
})();
