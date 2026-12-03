// Shared theme and quiz; map code runs only on the map page.
const $ = id => document.getElementById(id);
if (localStorage.getItem('theme') === 'light') document.body.classList.add('light');
$('theme').addEventListener('click', () => {
 document.body.classList.toggle('light');
 localStorage.setItem('theme', document.body.classList.contains('light') ? 'light' : 'dark');
});
if ($('quiz')) $('quiz').addEventListener('submit', event => {
 event.preventDefault();
 const answers = new FormData(event.target);
 let score = 0;
 [0,1,2,0].forEach((answer,i) => { if (Number(answers.get('q'+i)) === answer) score++; });
 $('score').textContent = `You scored ${score}/4!`;
});
if ($('map')) startMap();
async function startMap() {
 const BASE = 'https://fbritoferreira.github.io/gta6';
 if (typeof L === 'undefined') { $('status').textContent = 'Map library unavailable. Check internet connection.'; return; }
 const map = L.map('map', {crs:L.CRS.Simple,minZoom:0,maxZoom:7,preferCanvas:true}).setView([-128,128],2);
 L.tileLayer(BASE+'/tiles/night/{z}/{z},{y},{x}.webp', {tileSize:256,maxNativeZoom:5,noWrap:true,attribution:'Open GTA 6 Map / GTADB • CC BY 4.0'}).addTo(map);
 const layer = L.layerGroup().addTo(map);
 const visited = new Set(JSON.parse(localStorage.getItem('visited') || '[]'));
 const favorites = new Set(JSON.parse(localStorage.getItem('favorites') || '[]'));
 let places = [];
 const category = p => String(p.category || p.type || 'Other');
 // Match category names to a color and a recognizable symbol.
 const markerStyles = [
  [/restaurant|food|cafe|coffee|diner|pizza|burger/i, 'food', '🍴'],
  [/gas|fuel|petrol/i, 'fuel', '⛽'],
  [/night|bar|club|liquor/i, 'nightlife', '♫'],
  [/vehicle|car|garage|parking|auto/i, 'vehicle', '🚗'],
  [/shop|store|retail|market|mall/i, 'shop', '🛒'],
  [/safehouse|house|residen|apartment|hotel|motel/i, 'home', '⌂'],
  [/collectible|secret|treasure/i, 'collectible', '◆'],
  [/park|nature|forest|beach|wildlife|swamp/i, 'nature', '🌴'],
  [/mission|activity|sport|event/i, 'activity', '⚑'],
  [/landmark|attraction|monument/i, 'landmark', '★'],
  [/building|office|industrial|business/i, 'building', '▦']
 ];
 function markerStyle(name) {
  return markerStyles.find(rule => rule[0].test(name)) || [null, 'other', '•'];
 }
 function markerIcon(p) {
  const [, color, symbol] = markerStyle(category(p));
  const state = (visited.has(key(p)) ? ' is-visited' : '') + (favorites.has(key(p)) ? ' is-favorite' : '');
  return L.divIcon({className:'location-icon', html:`<span class="map-pin pin-${color}${state}">${symbol}</span>`, iconSize:[26,26], iconAnchor:[13,13], popupAnchor:[0,-13]});
 }
 function buildLegend(categories) {
  $('legend').replaceChildren();
  categories.forEach(name => {
   const [,color,symbol] = markerStyle(name);
   const button = document.createElement('button');
   button.className = 'legend-item';
   const pin = document.createElement('span');
   pin.className = 'map-pin pin-' + color;
   pin.textContent = symbol;
   const label = document.createElement('span'); label.textContent = name;
   button.append(pin,label);
   button.onclick = () => { $('category').value = $('category').value === name ? '' : name; render(); };
   $('legend').append(button);
  });
 }
 const key = p => String(p.id ?? (p.name+'@'+p.x+','+p.y));
 function save() {localStorage.setItem('visited',JSON.stringify([...visited]));localStorage.setItem('favorites',JSON.stringify([...favorites]));}
 function popup(p) {
  const box = document.createElement('div');
  const heading = document.createElement('h3'); heading.textContent=p.name || 'Unnamed location';box.append(heading);
  const info = document.createElement('p');info.textContent=[category(p),p.district,p.description].filter(Boolean).join(' • ');box.append(info);
  for (const [set,label] of [[visited,'Visited'],[favorites,'Favorite']]) {
   const button=document.createElement('button');button.textContent=(set.has(key(p))?'✓ ':'')+label;
   button.addEventListener('click',()=>{if(set.has(key(p)))set.delete(key(p));else set.add(key(p));save();render();});box.append(button);
  } return box;
 }
 function render() {
  layer.clearLayers(); $('results').replaceChildren();
  const term=$('search').value.toLowerCase();
  const matches=places.filter(p=>[p.name,p.district,p.area,p.type,category(p)].join(' ').toLowerCase().includes(term) && (!$('category').value || category(p)===$('category').value) && (!$('favorites').checked || favorites.has(key(p))) && (!$('hideVisited').checked || !visited.has(key(p))));
  matches.forEach((p,i)=>{
   const marker=L.marker([-p.y,p.x],{icon:markerIcon(p),title:p.name || 'Unnamed location',alt:p.name || 'Unnamed location'}).bindPopup(()=>popup(p)).addTo(layer);
   if(i<100){const b=document.createElement('button');b.textContent=p.name || 'Unnamed location';b.onclick=()=>{map.setView([-p.y,p.x],5);marker.openPopup();};$('results').append(b);}
  });
  const done=places.filter(p=>visited.has(key(p))).length;
  $('progress').max=places.length||1;$('progress').value=done;
  $('count').textContent=`${matches.length} matching / ${places.length} total • ${done} visited (first 100 listed)`;
 }
 $('search').value=new URLSearchParams(location.search).get('search')||'';
 ['search','category','favorites','hideVisited'].forEach(id=>$(id).addEventListener(id==='search'?'input':'change',render));
 $('reset').onclick=()=>{ $('search').value='';$('category').value='';$('favorites').checked=false;$('hideVisited').checked=false;render();map.setView([-128,128],2);};
 $('fullscreen').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else if($('map').requestFullscreen)$('map').requestFullscreen();};
 document.addEventListener('fullscreenchange',()=>map.invalidateSize());
 try {
  const datasets=await Promise.all(['locations','places'].map(async name=>{const response=await fetch(BASE+'/data/'+name+'.json');if(!response.ok)throw Error(name);return response.json();}));
  const unique=new Map();datasets.flat().filter(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)).forEach(p=>unique.set(key(p),p));places=[...unique.values()];
  if(!places.length)throw Error('No positioned places');
  [...new Set(places.map(category))].sort().forEach(c=>{const option=document.createElement('option');option.value=c;option.textContent=c;$('category').append(option);});
  buildLegend([...new Set(places.map(category))].sort());
  $('status').textContent='Community data loaded';render();
  if(places.length)map.fitBounds(places.map(p=>[-p.y,p.x]),{padding:[15,15],maxZoom:3});
 } catch(error){$('status').textContent='Could not load location data. Check your internet or open the source map below.';console.error(error);}
}
