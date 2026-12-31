{
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const STATE={rest:['Resting','light-dark(#b9b3a6,#6c675d)'],buds:['Buds','light-dark(#a9825a,#a9825a)'],flowers:['Flowers','light-dark(#e58aa8,#d4738f)'],leaves:['Leaves','light-dark(#4f9a57,#4f9a57)'],fruit:['Fruit or seeds','light-dark(#c8321a,#e0573d)'],colour:['Leaves turning','light-dark(#e6a021,#e6a021)']};
const TORONTO=[43.6505,-79.3625];
let finds=[], trees=[], species=[], byName={}, fams=[], store=null, zh=0, mapMode='mine', loaded=false, bigMap=null, afterClose=null;
const shards={}, cache={};
const json=u=>cache[u]??=fetch(u).then(r=>{if(!r.ok)throw Error(u);return r.json()});
const css=n=>{const d=document.createElement('i');d.style.color=`var(${n})`;document.body.append(d);const c=getComputedStyle(d).color;d.remove();return c};

/* ---------- storage ---------- */
const note=t=>{const n=$('#note');n.hidden=!t;n.textContent=t||''};
async function boot(){
  const fail=()=>{loaded=true;note('Your log could not be opened. Close the app and open it again.');render()};
  try{store=await platform.store()}catch{return fail()}
  store.trees.onSnapshot(s=>{trees=s.docs.map(d=>({...d.data(),id:d.id}));render()},fail);
  store.finds.onSnapshot(s=>{finds=s.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>(b.takenAt||b.savedAt||'').localeCompare(a.takenAt||a.savedAt||''));loaded=true;render()},fail);
}
const clean=o=>JSON.parse(JSON.stringify(o,(k,v)=>k==='id'?undefined:v));
async function save(kind,doc){ // whole-document write; throws so the caller can tell the person
  if(!store)throw Error('no store');
  platform.persist();const ref=doc.id?store[kind].doc(doc.id):store[kind].doc();
  await ref.set(clean(doc));return ref.id;
}
const saveError=e=>e?.code==='quota_exceeded'?'Your log is full. Delete a few finds, then save again.':'That did not save. Close other apps, then save again.';

/* ---------- names ---------- */
const src=f=>f.photo?platform.photos.url(f.photo):'';
const pic=(f,c='')=>src(f)?`<img class="${c}" src="${esc(src(f))}" alt="${esc(f.everyday)}">`:`<div class="${c}" style="aspect-ratio:4/5;background:var(--tint)"></div>`;
const parens=f=>[f.english&&f.english.toLowerCase()!==f.everyday?.toLowerCase()?f.english:'',f.chinese].filter(Boolean).join(', ');
const nameBlock=f=>`<h1 class="la name">${esc(f.latin)}</h1><p class="every">${esc(f.everyday)}${parens(f)?` <span class="sub" style="font-weight:400;font-size:17px">(${esc(parens(f))})</span>`:''}</p>`;
const day=s=>{const m=/^(\d+)-(\d+)-(\d+)/.exec(s||'');return m?`${MON[m[2]-1]} ${+m[3]}, ${m[1]}`:''};
const plants=()=>{const m=new Map;for(const f of finds){if(!m.has(f.latin))m.set(f.latin,[]);m.get(f.latin).push(f)}return [...m.values()]};
const local=()=>{const d=new Date;return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16)};

/* ---------- main views ---------- */
const TABS=['log','islands','places','trees'];
function route(){const h=location.hash.slice(1),t=TABS.includes(h)?h:'log';
  for(const x of TABS)$('#'+x).hidden=x!==t;
  $$('nav a').forEach(a=>a.getAttribute('href')==='#'+t?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  scrollTo(0,0);render()}
const shown=()=>TABS.find(t=>!$('#'+t).hidden);
function render(){({log:drawLog,islands:drawIslands,places:drawPlaces,trees:drawTrees})[shown()]()}

function drawLog(){
  const ps=plants(),el=$('#log');
  if(!finds.length){el.innerHTML=loaded?`<div class="cap"><h1>Photograph your first plant</h1><p style="margin-top:10px">Tap Add photo, and the plant joins your collection.</p>${platform.installed()?'':'<p style="margin-top:10px">First, add this app to your Home Screen: tap Share, then Add to Home Screen. Your log lives inside the app you open from there.</p>'}<div class="row"><button data-settings="1" style="border-color:#fff">Set up naming or restore a backup</button></div></div>`:'<div class="p"><p style="padding-top:24px">Opening your log…</p></div>';return}
  const f=finds.find(src)||finds[0],fam=new Set(finds.map(x=>x.family).filter(Boolean)).size,s=(n,a,b)=>`<div><b>${n}</b>${n===1?a:b}</div>`;
  el.innerHTML=`<div class="hero"><button data-plant="${esc(f.latin)}">${pic(f)}<span class="cap" style="display:block"><span class="la">${esc(f.latin)}</span>${esc(f.everyday)}${parens(f)?` (${esc(parens(f))})`:''}<br><small>${f.takenAt?'Newest find, '+esc(day(f.takenAt)):'From your collection'}</small></span></button></div>
  <div class="count">${s(ps.length,'plant','plants')}${s(finds.length,'photo','photos')}${s(fam,'family','families')}</div>
  <div class="grid">${ps.map(g=>`<button data-plant="${esc(g[0].latin)}">${pic(g.find(src)||g[0])}<span class="la">${esc(g[0].latin)}</span>${esc(g[0].everyday)}<br><small>${esc(g[0].chinese)}${g.length>1?`, ${g.length} photos`:''}</small></button>`).join('')}</div>`;
}

/* Families as islands: circles packed group by group, sized by number of genera */
let packed=null;
function pack(list){
  const W=380,groups=[];for(const f of list){let g=groups.find(x=>x.n===f[3]);if(!g)groups.push(g={n:f[3],c:[]});g.c.push({f,r:Math.max(17,2.75*Math.sqrt(f[4]))})}
  let y0=0;
  for(const g of groups){g.y=y0+24;const top=y0+38;const put=[];
    for(const c of g.c.sort((a,b)=>b.r-a.r)){c.lab=c.r<40;const h=c.lab?c.r+22:c.r,w=c.lab?Math.max(c.r,38):c.r;
      let best=null;
      for(let y=top+c.r;!best&&y<top+2000;y+=4)for(let x=w+4;x<=W-w-4;x+=4){
        const ok=put.every(p=>Math.hypot(p.x-x,p.y-y)>p.r+c.r+6&&!(Math.abs(p.x-x)<p.w+w+4&&((c.lab&&p.y+p.r>y&&p.y-p.r<y+h&&Math.hypot(Math.max(0,Math.abs(p.x-x)-w),Math.max(0,p.y-(y+c.r+12)))<p.r+10)||(p.lab&&y+c.r>p.y&&y-c.r<p.y+p.h&&Math.hypot(Math.max(0,Math.abs(p.x-x)-p.w),Math.max(0,y-(p.y+p.r+12)))<c.r+10)||(c.lab&&p.lab&&Math.abs((p.y+p.r)-(y+c.r))<18))));
        if(ok){best={x,y};break}}
      Object.assign(c,best,{w,h});put.push(c)}
    y0=Math.max(...put.map(p=>p.y+p.h))+20}
  return{groups,H:y0}}
async function drawIslands(){
  const el=$('#islands');if(!fams.length)return;
  const extra=[...new Map(finds.filter(f=>f.family&&!fams.some(x=>x[0]===f.family)).map(f=>[f.family,[f.family,f.familyEn||f.family,f.familyZh||f.family,'Also found',30,0]])).values()];
  const list=[...fams,...extra],P=pack(list),got=new Set(finds.map(f=>f.family)),n=list.filter(f=>got.has(f[0])).length;
  const T=zh?['植物科群岛',`已发现 ${n} 科,共 ${list.length} 科`]:['Plant families',`You have found ${n} of ${list.length}. Bigger circles hold more kinds of plants.`];
  el.innerHTML=`<div class="p" style="padding-top:20px"><div class="row" style="margin:0;justify-content:space-between"><h1>${T[0]}</h1>${flip()}</div><p class="sub" style="margin:8px 0 14px">${T[1]}</p></div>
  <svg id="isl" viewBox="0 0 380 ${P.H}"><defs>${P.groups.flatMap(g=>g.c).map((c,i)=>(c.i=i,`<clipPath id="k${i}"><circle cx="${c.x}" cy="${c.y}" r="${c.r}"/></clipPath>`)).join('')}</defs>${P.groups.map(g=>`<text class="h" x="8" y="${g.y}">${esc(zh?(GROUPZH[g.n]||'其他发现'):g.n)}</text>`+g.c.map(c=>{const f=c.f,on=got.has(f[0]),ph=on&&finds.find(x=>x.family===f[0]&&src(x)),nm=zh?f[2]:f[1];
    return `<g role="button" tabindex="0" data-fam="${esc(f[0])}" aria-label="${esc(nm)}${on?', found':''}"><circle cx="${c.x}" cy="${c.y}" r="${c.r}" style="fill:${on?'var(--deep)':'var(--tint)'};stroke:${on?'var(--red)':'var(--sub)'};stroke-width:${on?3:1};stroke-dasharray:${on?'none':'3 4'}"/>${ph?`<image href="${esc(src(ph))}" x="${c.x-c.r}" y="${c.y-c.r}" width="${c.r*2}" height="${c.r*2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#k${c.i})"/><circle cx="${c.x}" cy="${c.y}" r="${c.r}" style="fill:none;stroke:var(--red);stroke-width:3"/>`:''}<text x="${c.x}" y="${c.lab?c.y+c.r+16:c.y+5}" ${ph&&!c.lab?'style="fill:#fff;stroke:#10231a;stroke-width:3;paint-order:stroke"':''}>${esc(nm)}</text></g>`}).join('')).join('')}</svg>
  <p class="p sub" style="padding-top:20px">Families follow the iNaturalist classification. The smallest circles are drawn larger than scale so you can tap them.</p>`;
}
const flip=()=>`<div class="seg" role="group" aria-label="Illustration language"><button data-zh="0" aria-pressed="${!zh}">EN</button><button data-zh="1" aria-pressed="${!!zh}">中文</button></div>`;
function famSheet(id){
  const f=fams.find(x=>x[0]===id),mine=plants().filter(g=>g[0].family===id),have=new Set(finds.map(x=>x.latin)),z=mine[0]?.[0];
  const near=species.filter(s=>s[1]===id&&s[5]>0&&!have.has(s[0])).sort((a,b)=>b[5]-a[5]).slice(0,12);
  open(`<div class="in" style="padding-top:64px"><h1>${esc(f?.[1]||z?.familyEn||id)} family</h1><p class="sub"><i>${esc(id)}</i>, ${esc(f?.[2]||z?.familyZh||'')}</p>
  ${mine.length?`<h2>In your log</h2><div class="grid" style="padding:0">${mine.map(g=>`<button data-plant="${esc(g[0].latin)}">${pic(g.find(src)||g[0])}<span class="la">${esc(g[0].latin)}</span>${esc(g[0].everyday)}</button>`).join('')}</div>`:''}
  <h2>${near.length?'Others have seen these in downtown Toronto':'Nothing recorded in downtown Toronto yet'}</h2>${near.length?`<ul class="list">${near.map(s=>`<li><span><i>${esc(s[0])}</i>${s[6]?`<br>${esc(s[6])}, ${esc(s[7])}`:''}</span><small>${s[5]} ${s[5]===1?'sighting':'sightings'}</small></li>`).join('')}</ul><p class="sub">Checked sightings from iNaturalist, around downtown east and Tommy Thompson Park.</p>`:''}</div>`);
}

/* ---------- maps ---------- */
async function makeMap(el,view=TORONTO,z=14){
  const m=L.map(el,{preferCanvas:true,zoomControl:true,minZoom:3,maxZoom:18,attributionControl:true}).setView(view,z);
  m.attributionControl.setPrefix('').addAttribution('<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a>, data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>');
  const[c,a,rg]=await Promise.all([json('data/city.json'),json('data/america.json'),json('data/region.json')]);if(!el.isConnected)return m;
  const g=(type,co,o)=>L.geoJSON({type:'Feature',geometry:{type,coordinates:co}},{interactive:false,style:o}).addTo(m);
  const land=g('MultiPolygon',a.flatMap(s=>s[1].map(r=>[r])),{color:css('--sub'),weight:.6,fillColor:css('--tint'),fillOpacity:.4});
  const city=L.layerGroup([]);const cg=(t,co,o)=>L.geoJSON({type:'Feature',geometry:{type:t,coordinates:co}},{interactive:false,style:o}).addTo(city);
  cg('MultiPolygon',rg.water,{stroke:false,fillColor:css('--water'),fillOpacity:1});cg('MultiPolygon',rg.park,{stroke:false,fillColor:css('--park'),fillOpacity:1});
  [[1,1.5],[2,2.5],[3,4]].forEach(([k,w])=>cg('MultiLineString',rg.road.filter(r=>r[1]===k).map(r=>r[0]),{color:css('--road'),weight:w}));
  cg('MultiPolygon',c.water,{stroke:false,fillColor:css('--water'),fillOpacity:1});cg('MultiPolygon',c.park,{stroke:false,fillColor:css('--park'),fillOpacity:1});
  cg('MultiLineString',c.rail,{color:css('--sub'),weight:1,dashArray:'4 3'});cg('MultiLineString',c.path,{color:css('--sub'),weight:.7,opacity:.6});
  [[0,1.2],[1,2],[2,3],[3,4]].forEach(([k,w])=>cg('MultiLineString',c.road.filter(r=>r[1]===k).map(r=>r[0]),{color:css('--road'),weight:w}));
  const lab=(t,la,lo,k='')=>L.marker([la,lo],{interactive:false,keyboard:false,icon:L.divIcon({className:'lb '+k,html:esc(t),iconSize:null})});
  const marks=L.layerGroup(MARKS.map(x=>lab(...x))),st=L.layerGroup(c.labels.map(x=>lab(...x,'st')));
  const lv=()=>{const z=m.getZoom();z>=9?(city.addTo(m),land.remove()):(city.remove(),land.addTo(m));z>=13?marks.addTo(m):marks.remove();z>=16?st.addTo(m):st.remove()};m.on('zoomend',lv);lv();
  return m}
const pin=f=>L.marker([f.lat,f.lon],{title:f.everyday,alt:f.everyday,icon:L.divIcon({className:'',iconSize:[46,46],html:`<div class="pin" style="width:46px;height:46px;background-color:#133d29;${src(f)?`background-image:url('${esc(src(f))}')`:''}"></div>`})});
let overlay=null;
async function drawPlaces(){
  const el=$('#places'),at=finds.filter(f=>f.lat!=null),un=finds.filter(f=>f.lat==null);
  if(!$('#bigmap')){el.innerHTML=`<div class="p" style="padding:20px 16px 12px"><h1>Places</h1><p id="msum" class="sub" style="margin:6px 0 12px"></p><div class="seg" role="group" aria-label="Map layer">${[['mine','My photos'],['heat','My heat map'],['all','Everyone']].map(([k,t])=>`<button data-mode="${k}">${t}</button>`).join('')}</div></div><div id="bigmap" class="map"></div><div class="p" id="under"></div>`;
    bigMap=makeMap($('#bigmap')).then(m=>(at.length&&m.fitBounds(at.map(f=>[f.lat,f.lon]),{maxZoom:15,padding:[40,40]}),m))}
  $$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mapMode));
  $('#msum').textContent=mapMode==='all'?'Where other people have recorded plants around downtown Toronto, from iNaturalist.':at.length?`${at.length} of ${finds.length} photos are on the map.`:'No photos are on the map yet.';
  $('#under').innerHTML=`${un.length?`<h2>Waiting for a place</h2><p class="sub">These photos came without a location. Open one and tap the map to place it.</p><div class="grid" style="padding:12px 0;grid-template-columns:repeat(auto-fill,minmax(96px,1fr))">${un.map(f=>`<button data-find="${esc(f.id)}">${pic(f)}<small>${esc(f.everyday)}</small></button>`).join('')}</div>`:''}
  <h2>Happening in Toronto’s parks</h2>${PLACES.map((p,i)=>`<div class="place"><h3>${p.n}</h3><p>${p.t}</p><div class="row" style="margin-top:6px"><button data-go="${i}">Show on map</button><a href="${p.u}">${p.src}</a></div></div>`).join('')}`;
  const m=await bigMap,mode=mapMode;m.invalidateSize();
  const pts=mode==='all'?await json('data/nearby.json'):at.map(f=>[f.lat,f.lon]);if(mode!==mapMode)return;
  overlay?.remove();overlay=null;
  if(mode==='mine')overlay=L.layerGroup(at.map(f=>pin(f).on('click',()=>findSheet(f.id)))).addTo(m);
  else if(pts.length)overlay=L.heatLayer(pts,{radius:mode==='all'?16:34,blur:mode==='all'?14:26,max:mode==='all'?6:1.3,maxZoom:mode==='all'?18:12,minOpacity:.25,gradient:{.3:'#7fb77e',.6:'#f0b429',1:'#c8321a'}}).addTo(m);
}
/* Range map: half-degree squares on an Albers projection */
const rad=Math.PI/180;
function albers(lo,la){const n=(Math.sin(29.5*rad)+Math.sin(60*rad))/2,C=Math.cos(29.5*rad)**2+2*n*Math.sin(29.5*rad),r=a=>Math.sqrt(C-2*n*Math.sin(a*rad))/n,t=n*(lo+92)*rad;return[r(la)*Math.sin(t),r(45)-r(la)*Math.cos(t)]}
async function rangeMap(cv,latin,where){
  const s=byName[latin],out=$('#rnote');
  const a=await json('data/america.json');let cells=[];
  if(s&&s[3]>=0){const d=await json(`data/ranges/${s[3]}.json`);cells=d[latin]||[]}
  if(!cv.isConnected||cv.dataset.w!==where)return;
  const box=where==='on'?[[-95.5,41.5],[-74,41.5],[-74,57],[-95.5,57],[-85,57]]:[[-125,22],[-80,22],[-52,46],[-60,60],[-140,68],[-100,73],[-160,60]];
  const q=box.map(p=>albers(...p)),x0=Math.min(...q.map(p=>p[0])),x1=Math.max(...q.map(p=>p[0])),y0=Math.min(...q.map(p=>p[1])),y1=Math.max(...q.map(p=>p[1]));
  const W=cv.clientWidth,H=Math.round(W*(y1-y0)/(x1-x0)),dpr=Math.min(2,devicePixelRatio||1);cv.style.height=H+'px';cv.width=W*dpr;cv.height=H*dpr;
  const c=cv.getContext('2d');c.scale(dpr,dpr);const P=(lo,la)=>{const p=albers(lo,la);return[(p[0]-x0)/(x1-x0)*W,H-(p[1]-y0)/(y1-y0)*H]};
  const path=r=>{c.beginPath();r.forEach((p,i)=>c[i?'lineTo':'moveTo'](...P(...p)));c.closePath()};
  c.fillStyle=css('--bg');for(const[,rs]of a)for(const r of rs){path(r);c.fill()}
  let on=0;for(let i=0;i<cells.length;i+=2){const k=cells[i],y=24+Math.floor(k/240)/2,x=-170+(k%240)/2;c.fillStyle=`rgba(200,50,26,${.22+.085*cells[i+1]})`;path([[x,y],[x+.5,y],[x+.5,y+.5],[x,y+.5]]);c.fill();on++}
  c.strokeStyle=css('--sub');c.lineWidth=.6;for(const[n,rs]of a)for(const r of rs){path(r);c.stroke()}
  c.strokeStyle=css('--ink');c.lineWidth=1.8;for(const r of a.find(x=>x[0]==='Ontario')[1]){path(r);c.stroke()}
  out.textContent=on?`Stronger red means more sightings. ${s[4].toLocaleString()} checked sightings across North America, from iNaturalist. Planted garden and street trees are mostly left out.`:'There is no sighting data for this plant in the prototype yet.';
}

/* ---------- sheet ---------- */
const dlg=$('#sheet');let maps=[];
const endSheet=()=>{const f=afterClose;afterClose=null;f?.()};
function open(html){closeMaps();endSheet();$('#body').innerHTML=html;if(!dlg.open){dlg.showModal();document.documentElement.style.overflow='hidden'}dlg.scrollTop=0}
function closeMaps(){maps.forEach(p=>p.then(m=>m.remove()));maps=[]}
dlg.addEventListener('close',()=>{if(dlg.open)return;/* already reopened: this event arrives late */closeMaps();document.documentElement.style.overflow='';$('#body').innerHTML='';endSheet()});
$('#close').onclick=()=>dlg.close();

const yearStrip=y=>{if(!Array.isArray(y)||y.length!==12)return'';const now=new Date().getMonth();const u=[...new Set(y)].filter(k=>STATE[k]);
  return `<h2>Its year in Toronto</h2><div class="year">${y.map((k,i)=>`<div class="${i===now?'now':''}" style="--c:${(STATE[k]||STATE.rest)[1]}" title="${MON[i]}: ${(STATE[k]||STATE.rest)[0]}"><span></span>${MON[i][0]}</div>`).join('')}</div><div class="key">${u.map(k=>`<span style="--c:${STATE[k][1]}">${STATE[k][0]}</span>`).join('')}</div>`};
const DOING={rest:'It is usually resting this month.',buds:'It is usually in bud this month.',flowers:'It is usually in flower this month.',leaves:'It is usually in leaf this month.',fruit:'It usually has fruit or seeds this month.',colour:'Its leaves are usually turning this month.'};
const facts=f=>{const m=new Date().getMonth(),old=f.takenAt&&+f.takenAt.slice(5,7)-1!==m,k=DOING[f.year?.[m]];return `${old&&k?`<h2>Right now</h2><p>${k}</p>`:''}${f.now?`<h2>${old?`When you took this, ${esc(day(f.takenAt))}`:'Right now'}</h2><p>${esc(f.now)}</p>`:''}${f.recognise?.length?`<h2>Know it next time</h2><ul>${f.recognise.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${f.lookalike?`<p class="sub" style="margin-top:8px">Easy to confuse: ${esc(f.lookalike)}</p>`:''}`};
function plate(latin){const ps=PLATES[latin];if(!ps)return'';return `<div class="row" style="justify-content:space-between;margin-top:32px"><h2 style="margin:0">${zh?'手绘图版':'Drawn by hand'}</h2>${flip()}</div>${ps.map(p=>`<figure class="plate"><div class="fig"><img src="${p.src}" alt="Old botanical drawing of ${esc(latin)}">${(p.labs||[]).map(l=>`<span class="t" style="left:${l[0]}%;top:${l[1]}%">${l[2+zh]}</span>`).join('')}</div></figure><small>${p.cap?p.cap[zh]+(zh?'。':'. '):''}${p.url?`<a href="${p.url}">${esc(p.by)}</a>`:esc(p.by)}</small>`).join('')}`}
let current='';
function plantSheet(latin){
  const g=finds.filter(f=>f.latin===latin),f=g[0];if(!f)return;current=latin;const s=byName[latin],tr=trees.filter(t=>t.latin===latin);
  open(`${pic(g.find(src)||f,'shot')}<div class="in">${nameBlock(f)}
  ${f.family?`<p class="sub" style="margin-top:8px">${esc(f.familyEn||f.family)} family (${[`<i>${esc(f.family)}</i>`,esc(f.familyZh)].filter(Boolean).join(', ')})${f.order?`, order <i>${esc(f.order)}</i>`:''}</p>`:''}
  ${f.confidence!=='high'?`<p class="warn">This name is ${f.confidence==='low'?'a guess':'probable'}.${f.why?' '+esc(f.why):''}</p>`:''}
  ${facts(f)}${yearStrip(f.year)}
  ${f.animals?`<h2>Animals</h2><p>${esc(f.animals)}</p>`:''}${f.origin?`<h2>Where it comes from</h2><p>${esc(f.origin)}</p>`:''}
  <h2>Where it grows</h2><div class="seg" role="group" aria-label="Map area"><button data-range="na" aria-pressed="true">North America</button><button data-range="on" aria-pressed="false">Ontario</button></div><canvas class="range" data-w="na" role="img" aria-label="Range map of ${esc(latin)}"></canvas><p id="rnote" class="sub" style="margin-top:6px">Loading the map…</p>${s?.[5]?`<p class="sub">${s[5]} of those sightings are in downtown Toronto.</p>`:''}
  <div id="plate">${plate(latin)}</div>
  <h2>Your photos</h2><div class="grid" style="padding:0">${g.map(x=>`<button data-find="${esc(x.id)}">${pic(x)}<small>${esc(day(x.takenAt)||'No date')}${x.lat==null?', no place':''}</small></button>`).join('')}</div>
  ${tr.length?`<h2>Trees you follow</h2>${tr.map(treeRow).join('')}`:''}
  <h2>Read more</h2><div class="row"><a href="https://en.wikipedia.org/wiki/${encodeURIComponent(latin.replace(/ /g,'_'))}">English</a><a href="https://zh.wikipedia.org/w/index.php?search=${encodeURIComponent(f.chinese||latin)}">More in Chinese</a></div></div>`);
  rangeMap($('canvas.range'),latin,'na').catch(()=>{const r=$('#rnote');if(r)r.textContent='The map did not load. Close this page and open it again.'})}

/* when-and-where editor, shared by a new photo and a saved find */
const whenWhere=f=>`<label class="f" for="when">When<input type="datetime-local" id="when" value="${esc(f.takenAt||'')}"></label><small>${f.dateFrom==='photo'?'Read from the photo.':f.dateFrom==='today'?'The photo has no date, so this is now. Change it if it is older.':f.takenAt?'':'No date yet.'}</small>
<p style="font-weight:600;margin-top:14px">Where</p><small id="wherenote">${f.lat!=null?(f.placeFrom==='photo'?'Read from the photo. Tap the map to correct it.':'Tap the map to move it.'):'The photo has no location. Tap the map where you saw it.'}</small><div class="map s" id="pick"></div>${navigator.geolocation?'<div class="row"><button id="here">Use where I am now</button></div>':''}`;
function pickMap(f,on){const p=makeMap($('#pick'),f.lat!=null?[f.lat,f.lon]:TORONTO,f.lat!=null?16:14);maps.push(p);
  p.then(m=>{let k=null;const put=()=>{k?.remove();if(f.lat!=null)k=L.circleMarker([f.lat,f.lon],{radius:10,color:'#fff',weight:3,fillColor:'#c8321a',fillOpacity:1,interactive:false}).addTo(m)};put();
    const h=$('#here');if(h)h.onclick=()=>{h.disabled=true;h.textContent='Finding you…';navigator.geolocation.getCurrentPosition(g=>{h.disabled=false;h.textContent='Use where I am now';if(!h.isConnected)return;f.lat=+g.coords.latitude.toFixed(5);f.lon=+g.coords.longitude.toFixed(5);f.placeFrom='phone';put();m.setView([f.lat,f.lon],17);$('#wherenote').textContent='Placed where you are. Tap the map to correct it.'},()=>{h.disabled=false;h.textContent='Use where I am now';if(h.isConnected)$('#wherenote').textContent='Your phone did not share a location. Tap the map instead.'},{enableHighAccuracy:true,timeout:15000,maximumAge:30000})};
    m.on('click',e=>{f.lat=+e.latlng.lat.toFixed(5);f.lon=+e.latlng.lng.toFixed(5);f.placeFrom='you';put();$('#wherenote').textContent='Placed. Tap again to move it.';on?.()})})}
function findSheet(id){
  const o=finds.find(f=>f.id===id);if(!o)return;const f={...o},t=trees.find(x=>x.id===f.treeId);
  open(`${pic(f,'shot s')}<div class="in">${nameBlock(f)}<div class="row"><button data-plant="${esc(f.latin)}">Open plant page</button>${t?`<button data-tree="${esc(t.id)}">Open ${esc(t.name)}</button>`:''}</div>
  <h2>This photo</h2>${whenWhere(f)}<div class="row"><button class="main" id="keep">Save changes</button><button class="red" id="del">Delete photo</button></div><p id="msg" role="status" style="margin-top:8px"></p>
  ${t?'':`<h2>Follow this one</h2><p class="sub">Give this tree or shrub its own name and add photos of it through the year.</p><label class="f" for="tname">Its name<input type="text" id="tname" maxlength="40" autocomplete="off"></label><div class="row"><button id="follow">Follow it</button></div>`}</div>`);
  pickMap(f);
  const msg=x=>{const m=$('#msg');if(m)m.textContent=x};
  $('#when').oninput=e=>{f.takenAt=e.target.value||null;f.dateFrom='you'};
  $('#keep').onclick=async e=>{e.target.disabled=true;try{await save('finds',f);msg('Saved.')}catch(x){msg(saveError(x))}e.target.disabled=false};
  let sure=false;$('#del').onclick=async e=>{if(!sure){sure=true;e.target.textContent=`Delete this ${f.everyday} photo for good`;return}
    e.target.disabled=true;try{await store.finds.doc(id).delete();if(f.photo)platform.photos.delete(f.photo).catch(()=>{});dlg.close()}catch(x){msg(saveError(x));e.target.disabled=false}};
  if(!t)$('#follow').onclick=async e=>{const n=$('#tname').value.trim();if(!n){$('#tname').focus();msg('');return}
    e.target.disabled=true;try{const tid=await save('trees',{name:n,latin:f.latin,everyday:f.everyday,since:local()});await save('finds',{...f,treeId:tid});dlg.close();location.hash='trees'}catch(x){msg(saveError(x));e.target.disabled=false}}}

/* ---------- followed trees ---------- */
const ofTree=t=>finds.filter(f=>f.treeId===t.id);
const treeRow=t=>{const p=ofTree(t),f=p.find(src);return `<button class="tree" data-tree="${esc(t.id)}">${f?pic(f):'<span></span>'}<span><b>${esc(t.name)}</b><br><i>${esc(t.latin)}</i><br>${esc(t.everyday)}<br><small>${p.length} ${p.length===1?'photo':'photos'}</small></span></button>`};
function drawTrees(){$('#trees').innerHTML=`<div class="p" style="padding-top:20px"><h1>My trees</h1><p class="sub" style="margin:6px 0 16px">Single trees and shrubs you visit through the year.</p>${trees.map(treeRow).join('')||'<p class="warn">You are not following any yet. Open one of your photos and choose Follow it.</p>'}</div>`}
function treeSheet(id){
  const t=trees.find(x=>x.id===id);if(!t)return;const p=ofTree(t).slice().sort((a,b)=>(a.takenAt||'').localeCompare(b.takenAt||'')),f=p[0]||t,got=new Set(p.filter(x=>x.takenAt).map(x=>+x.takenAt.slice(5,7)-1));
  open(`<div class="in" style="padding-top:64px"><h1>${esc(t.name)}</h1><p style="margin-top:6px"><i>${esc(t.latin)}</i>, ${esc(t.everyday)} ${parens({...t,...f})?`(${esc(parens({...t,...f}))})`:''}</p>
  <div class="strip" tabindex="0" aria-label="Photos of ${esc(t.name)}">${p.map(x=>`<figure>${pic(x)}<small>${esc(day(x.takenAt)||'No date')}</small></figure>`).join('')}</div>
  <div class="row"><label class="btn"><input type="file" id="file-tree" accept="image/*">Add a new photo of ${esc(t.name)}</label></div><p id="msg" role="status" style="margin-top:8px"></p>
  <h2>Months you have caught</h2><div class="year">${MON.map((m,i)=>`<div style="--c:${got.has(i)?'light-dark(#4f9a57,#4f9a57)':'var(--tint)'}"><span></span>${m[0]}</div>`).join('')}</div><p class="sub" style="margin-top:8px">${got.size} of 12 months have a dated photo.</p>
  ${facts(f)}<h2>Rename</h2><label class="f" for="rename">Name<input type="text" id="rename" maxlength="40" value="${esc(t.name)}" autocomplete="off"></label><div class="row"><button id="ren">Save name</button><button data-plant="${esc(t.latin)}">Open plant page</button></div></div>`);
  $('#file-tree').onchange=e=>{const x=e.target.files[0];if(x)newPhoto(x,t)};
  $('#ren').onclick=async()=>{const n=$('#rename').value.trim();if(!n)return;try{await save('trees',{...t,name:n});dlg.close()}catch(x){$('#msg').textContent=saveError(x)}}}

/* ---------- new photo ---------- */
async function readMeta(file){const o={takenAt:null,lat:null,lon:null};
  try{const d=await exifr.parse(file,{reviveValues:false});const m=/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(d?.DateTimeOriginal||d?.CreateDate||'');if(m&&+m[1])Object.assign(o,{takenAt:`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`,dateFrom:'photo'})}catch{}
  try{const g=await exifr.gps(file);if(g&&isFinite(g.latitude)&&isFinite(g.longitude)&&(g.latitude||g.longitude))Object.assign(o,{lat:+g.latitude.toFixed(5),lon:+g.longitude.toFixed(5),placeFrom:'photo'})}catch{}
  if(!o.takenAt)Object.assign(o,{takenAt:local(),dateFrom:'today'});return o}
async function shrink(file,max=1600){const u=URL.createObjectURL(file);try{const i=new Image;i.src=u;await i.decode();const k=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);return await new Promise((r,j)=>c.toBlob(b=>b?r(b):j(Error('photo')),'image/jpeg',.85))}finally{URL.revokeObjectURL(u)}}
const FORMAT=`Reply with only one JSON object, all text in plain English unless stated, short sentences:
{"isPlant":true,"latin":"accepted scientific name, Genus species, or only the genus if the species cannot be told","everyday":"what people usually call it in daily life, lower case, often one word","english":"full standard English common name","chinese":"formal Chinese name in simplified characters","family":"Latin family name","familyEn":"everyday family name without the word family, e.g. Beech","familyZh":"Chinese family name","order":"Latin order name","confidence":"high|medium|low","why":"what in the photo supports the name, and what would confirm it","now":"one or two sentences on what this plant is doing at the date given, in Toronto","recognise":["three short traits to know it by next time, at least one that works in winter"],"lookalike":"the plant it is most easily confused with, and the difference","year":["12 values, January to December in Toronto, each one of rest, buds, flowers, leaves, fruit, colour"],"animals":"one or two sentences on animals tied to it","origin":"where it is native, and whether it is native, introduced or invasive in Ontario","alternatives":[{"latin":"","everyday":""}]}
Give up to 3 alternatives. Never claim more certainty than the photo allows. If there is no plant, reply {"isPlant":false}.`;
const ERR={rate_limited:'Claude is busy or your key has reached its limit. Try again in a little while.',bad_key:'Claude did not accept your key. Check it in Settings.',no_credit:'Your Claude API account has no credit left. Add some, then try again.',offline:'There is no connection. Try again when you have signal, or type the name.',refused:'Claude could not name this photo. Try one that shows only the plant.'};
function settle(d){const a=v=>typeof v==='string'?v.slice(0,600):'',o={};
  for(const k of['latin','everyday','english','chinese','family','familyEn','familyZh','order','why','now','lookalike','animals','origin'])o[k]=a(d[k]);
  o.confidence=['high','medium','low'].includes(d.confidence)?d.confidence:'medium';o.recognise=Array.isArray(d.recognise)?d.recognise.slice(0,4).map(a):[];
  o.year=Array.isArray(d.year)&&d.year.length===12?d.year.map(x=>STATE[x]?x:'rest'):[];
  const s=byName[o.latin];if(s){o.family=s[1];o.order=s[2]}const f=fams.find(x=>x[0]===o.family);if(f){o.familyEn=f[1];o.familyZh=f[2]}
  return o}
async function newPhoto(file,tree){
  const ctl=new AbortController,url=URL.createObjectURL(file);let info=null,blob=null,busy=false;
  open(`<img class="shot" src="${url}" alt="Your new photo"><div class="in"><div id="id"></div><div id="ww"></div><div class="row" id="act"></div><p id="msg" role="status" style="margin-top:8px"></p></div>`);
  afterClose=()=>{ctl.abort();URL.revokeObjectURL(url)};
  const live=()=>!ctl.signal.aborted;
  const meta=await readMeta(file);if(!live())return;
  try{blob=await shrink(file)}catch{$('#id').innerHTML='<h1>This photo could not be opened</h1><p style="margin-top:8px">Choose a JPEG, PNG or HEIC photo.</p>';return}
  if(!live())return;
  $('#ww').innerHTML=`<h2>When and where</h2>${whenWhere(meta)}`;pickMap(meta);$('#when').oninput=e=>{meta.takenAt=e.target.value||null;meta.dateFrom='you'};
  const ready=()=>{$('#act').innerHTML='<button class="main" id="keep">Add to my log</button>';$('#keep').onclick=async e=>{e.target.disabled=true;e.target.textContent='Saving…';
    try{if(!store)throw Error('no store');let photo='',lost=false;try{photo=(await platform.photos.upload(blob)).id}catch{lost=true}
      if(lost&&!e.target.dataset.go){e.target.dataset.go=1;e.target.disabled=false;e.target.textContent='Save without the photo';$('#msg').textContent='The photo could not be stored. You can still save the name, date and place.';return}
      const latin=info.latin;await save('finds',{...info,...meta,photo,treeId:tree?.id||null,savedAt:local()});if(!live())return;afterClose=()=>{ctl.abort();URL.revokeObjectURL(url)};
      if(tree)treeSheet(tree.id);else{dlg.close();location.hash='log';const w=setInterval(()=>{if(finds.some(f=>f.latin===latin)){clearInterval(w);plantSheet(latin)}},100);setTimeout(()=>clearInterval(w),4000)}
    }catch(x){$('#msg').textContent=saveError(x);e.target.disabled=false;e.target.textContent='Add to my log'}}};
  const show=()=>{const old=finds.filter(f=>f.latin===info.latin).length;
    $('#id').innerHTML=`${nameBlock(info)}<p style="margin-top:10px"><b>${info.confidence==='high'?'Quite sure.':info.confidence==='low'?'Only a guess.':'Probably.'}</b> ${esc(info.why)}</p>${old?`<p class="warn">You have met this plant before. It has ${old} ${old===1?'photo':'photos'} in your log.</p>`:finds.some(f=>f.family===info.family)?'':`<p class="warn">New family for you: ${esc(info.familyEn||info.family)} (${esc(info.familyZh)}).</p>`}${facts({...info,takenAt:meta.takenAt})}
    <h2>Not right?</h2><div class="row">${(info.alts||[]).map(a=>`<button data-alt="${esc(a.latin)}">${esc(a.everyday||a.latin)}</button>`).join('')}</div><label class="f" for="other">Type the plant’s name<input type="text" id="other" maxlength="80" autocomplete="off"></label><div class="row"><button id="useother">Use this name</button></div>`;
    $$('[data-alt]').forEach(b=>b.onclick=()=>name(b.dataset.alt));$('#useother').onclick=()=>{const v=$('#other').value.trim();v?name(v):$('#other').focus()};ready()};
  async function name(told){
    if(busy)return;busy=true;$('#act').innerHTML='';$('#id').innerHTML='<h1>Naming it…</h1><p class="sub" style="margin-top:6px">This can take up to a minute. You can check the date and place below meanwhile.</p><div class="spin"></div>';
    const where=meta.lat!=null&&(Math.abs(meta.lat-43.7)>.6||Math.abs(meta.lon+79.4)>.8)?`near latitude ${meta.lat.toFixed(0)}, longitude ${meta.lon.toFixed(0)}`:'in Toronto, Canada';
    try{
      const d=await platform.name(`You are a careful field botanist. The photo shows one plant, taken ${where} on ${(meta.takenAt||local()).slice(0,10)}. ${told?`The person who took it says it is: ${JSON.stringify(told)}. Use that name, corrected to the accepted scientific name, and set confidence to how well the photo fits it.`:'Identify the main plant.'} It may be a planted street or garden tree.\n${FORMAT}`,blob,ctl.signal);
      if(!live())return;busy=false;
      if(!d?.isPlant||!d.latin){retry('I could not find a plant in this photo','Try one closer to the leaves, bark, buds or fruit.');return}
      info=settle(d);info.alts=(Array.isArray(d.alternatives)?d.alternatives:[]).filter(a=>a?.latin&&a.latin!==info.latin).slice(0,3).map(a=>({latin:String(a.latin),everyday:String(a.everyday||'')}));show();
    }catch(e){busy=false;if(!live())return;e.code==='no_key'?byHand('Which plant is it?','Type its name below, or turn on automatic naming in Settings.'):retry('No name yet',ERR[e.code]||'Something interrupted the naming. Your photo is still here.')}
  }
  const retry=(h,t)=>{byHand(h,t);$('#again').hidden=false};
  // Naming by hand: matches the plant list by Latin, everyday or Chinese name, else keeps what was typed
  function byHand(h,t){
    $('#act').innerHTML='';
    $('#id').innerHTML=`<h1>${h}</h1><p style="margin-top:8px">${esc(t)}</p><div class="row"><button class="main" id="again" hidden>Try again</button><button id="toset">Open Settings</button></div><label class="f" for="hand">Name of the plant<input type="text" id="hand" maxlength="80" list="plants" autocomplete="off" autocapitalize="off"></label><datalist id="plants">${species.filter(x=>x[6]).map(x=>`<option value="${esc(x[6])}">${esc(x[0])} ${esc(x[7])}</option>`).join('')}</datalist><div class="row"><button id="usehand">Use this name</button></div>`;
    $('#again').onclick=()=>name();$('#toset').onclick=()=>settings();
    $('#usehand').onclick=()=>{const v=$('#hand').value.trim();if(!v){$('#hand').focus();return}
      const k=v.toLowerCase(),s=species.find(x=>x[0].toLowerCase()===k||(x[6]&&x[6].toLowerCase()===k)||x[7]===v);
      info=settle({latin:s?s[0]:v[0].toUpperCase()+v.slice(1),everyday:s?.[6]||v,chinese:s?.[7]||'',family:s?.[1]||'',order:s?.[2]||'',confidence:'high'});
      $('#id').innerHTML=nameBlock(info);ready()};
  }
  if(tree){const f=ofTree(tree)[0];info=f?settle(f):settle(tree);info.now='';$('#id').innerHTML=`<h1>${esc(tree.name)}</h1><p style="margin-top:6px"><i>${esc(tree.latin)}</i>, ${esc(tree.everyday)}</p>`;ready()}else name();
}
$('#file-new').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)newPhoto(f)};

/* ---------- settings ---------- */
function settings(){
  const has=!!platform.key.get();
  open(`<div class="in" style="padding-top:64px"><h1>Settings</h1>
  <h2>Automatic naming</h2><p>${has?'On. Claude names each photo you add.':'Off. Add a Claude API key and Claude names each photo you add.'}</p>
  <label class="f" for="akey">Claude API key<input type="password" id="akey" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${has?'Saved. Paste a new one to replace it':'sk-ant-…'}"></label>
  <div class="row"><button class="main" id="savekey">Save key</button>${has?'<button class="red" id="dropkey">Remove key</button>':''}</div><p id="kmsg" role="status" style="margin-top:8px"></p>
  <p class="sub">Create a key at <a href="https://platform.claude.com/settings/keys">platform.claude.com</a>. Claude API use is billed separately from a Claude subscription, so set a low monthly limit there. The key stays on this phone. Only the photo you are naming, its date and a rough area are sent to Claude.</p>
  <h2>Backup</h2><p>Your log is kept on this phone only. Deleting the app deletes it, so save a backup now and then.</p>
  <div class="row"><button id="bsave">Save a backup</button><label class="btn"><input type="file" id="file-restore" accept=".json,application/json">Restore a backup</label></div><p id="bmsg" role="status" style="margin-top:8px"></p>
  <h2>About</h2><p class="sub">Sightings come from <a href="https://www.inaturalist.org">iNaturalist</a> open data, the street map from <a href="https://openfreemap.org">OpenFreeMap</a> and OpenStreetMap, and the old plates from the <a href="https://www.biodiversitylibrary.org">Biodiversity Heritage Library</a>. Claude writes the facts for each plant, so check them before relying on them. Never eat a plant based on this app.</p></div>`);
  $('#savekey').onclick=()=>{const v=$('#akey').value.trim();if(!/^sk-ant-/.test(v)){$('#kmsg').textContent='A Claude key starts with sk-ant-. Copy the whole key and paste it again.';return}try{platform.key.set(v);settings();$('#kmsg').textContent='Saved. Your next photo will be named automatically.'}catch{$('#kmsg').textContent='The key could not be saved on this phone.'}};
  if(has)$('#dropkey').onclick=()=>{platform.key.set('');settings()};
  let ready=null;$('#bsave').onclick=async e=>{const b=e.target,m=$('#bmsg');
    try{if(!ready){b.disabled=true;m.textContent='Packing your log…';ready=await platform.backup();b.disabled=false}
      if(navigator.canShare?.({files:[ready]})){try{await navigator.share({files:[ready]});m.textContent='Backup handed over.'}catch(x){if(x.name==='NotAllowedError'){b.textContent='Choose where to save it';m.textContent='Your backup is ready.';return}m.textContent=x.name==='AbortError'?'Backup not saved.':'The backup could not be shared.'}}
      else{const a=document.createElement('a');a.href=URL.createObjectURL(ready);a.download=ready.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);m.textContent='Backup saved to your downloads.'}
      ready=null;b.textContent='Save a backup'}catch{b.disabled=false;ready=null;m.textContent='The backup could not be made. Try again.'}};
  $('#file-restore').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const m=$('#bmsg');m.textContent='Restoring…';try{const n=await platform.restore(f);platform.persist();m.textContent=`Restored ${n} ${n===1?'photo':'photos'}.`}catch(x){m.textContent=x?.code==='not_backup'?'That file is not a nature log backup. Choose the .json file.':saveError(x)}};
}
$('#gear').onclick=settings;

/* ---------- taps ---------- */
document.addEventListener('click',e=>{const b=e.target.closest('[data-plant],[data-find],[data-tree],[data-fam],[data-zh],[data-mode],[data-go],[data-range],[data-settings]');if(!b)return;const d=b.dataset;
  if(d.settings)settings();else if(d.plant)plantSheet(d.plant);else if(d.find)findSheet(d.find);else if(d.tree)treeSheet(d.tree);else if(d.fam)famSheet(d.fam);
  else if(d.zh){zh=+d.zh;if(dlg.open){const p=$('#plate');if(p)p.innerHTML=plate(current)}if(shown()==='islands')drawIslands()}
  else if(d.mode){mapMode=d.mode;drawPlaces()}
  else if(d.go){bigMap.then(m=>m.setView(PLACES[d.go].at,15));$('#bigmap').scrollIntoView({block:'center'})}
  else if(d.range){$$('[data-range]').forEach(x=>x.setAttribute('aria-pressed',x===b));const c=$('canvas.range');c.dataset.w=d.range;rangeMap(c,current,d.range)}});
document.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.dataset?.fam){e.preventDefault();famSheet(e.target.dataset.fam)}});
addEventListener('hashchange',route);
Promise.all([json('data/species.json'),json('data/families.json')]).then(([s,f])=>{species=s;byName=Object.fromEntries(s.map(x=>[x[0],x]));fams=f;if(shown()==='islands')drawIslands()}).catch(()=>note('Part of the page did not load. Close it and open it again.'));
route();boot();
}
