'use strict';

const $ = selector => document.querySelector(selector);
const {esc, validate, picture, draftKey, dayLabel, serialize, sections} = Content;
const api = 'https://api.github.com/repos/deschainere2/beerloft-moscow/contents/content.json';
const edit = $('#edit'), form = $('#form'), release = $('#release');
const field = key => form.elements.namedItem(key);
const labels = {
  items:['Меню','Добавить позицию','Новая позиция','Изменить позицию'],
  offers:['Акции','Добавить акцию','Новая акция','Изменить акцию'],
  events:['Афиша','Добавить событие','Новое событие','Изменить событие']
};
const fmt = new Intl.NumberFormat('ru-RU');
const norm = s=>s.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
const svg = key=>`<svg aria-hidden="true"><use href="../assets/icons.svg#${key}"/></svg>`;
let original, data, base, isLocal, section, active, modified, conflicts, draftVersion, lastCategory;
let photo, processing = false, publishing = false;
let revisions = [];

async function gitHash(raw) {
  const bytes=new TextEncoder().encode(raw);
  const buffer=new TextEncoder().encode(`blob ${bytes.length}\0${raw}`);
  const hash=await crypto.subtle.digest('SHA-1',buffer);
  return Array.from(new Uint8Array(hash), x=>x.toString(16).padStart(2,'0')).join('');
}

function diff() {
  const changes=[];
  for(const key of sections){
    const old=new Map(original[key].map(x=>[x.id,x]));
    for(const row of data[key]){
      const prev=old.get(row.id);
      if(!prev || [...new Set([...Object.keys(row),...Object.keys(prev)])].some(k=>JSON.stringify(row[k])!==JSON.stringify(prev[k]))){
        const price=prev && prev.price!==row.price ? ` (${prev.price} → ${row.price} ₽)` : '';
        changes.push(`${prev?'Изменено':'Добавлено'} — ${row.name}${price}`);
      }
      old.delete(row.id);
    }
    for(const row of old.values()) changes.push(`Удалено — ${row.name}`);
  }
  return changes;
}
function state() {
  revisions=diff();
  const dirty=revisions.length>0;
  $('#status').textContent=conflicts?'Версия сайта изменилась. Сохраните копию и сбросьте черновик.':
    dirty?`Изменений в черновике — ${revisions.length}. Гости их пока не видят.`:
    isLocal?'Прямая публикация через GitHub.':'Можно попробовать редактор без входа. Для публикации понадобится доступ к репозиторию на GitHub.';
  $('#reset').hidden=!dirty;
  $('#publish').disabled=!dirty;
  const preview=$('#preview');
  const cat=lastCategory ?? ( $('#category').value!=='' ? Number($('#category').value) : 0 );
  const target=section!=='items' ? section : `${cat>=12?'bar':'menu'}/${data.categories[cat].slug}`;
  preview.href=`../${dirty?'?preview=1':''}#${target}`;
  preview.firstChild.nodeValue=dirty?'Предпросмотр ':'На сайт ';
}
function render() {
  const items=section==='items', q=norm($('#query').value), cat=$('#category').value;
  const rows=data[section].filter(x=>!items || ((!cat || +cat===x.cat) && norm(x.name).includes(q)));
  const day=Content.today();
  if(section==='events') rows.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  $('#count').textContent=(items?'Позиций':section==='offers'?'Акций':'Событий')+' — '+rows.length;
  $('#rows').innerHTML=rows.map(x=>{
    const src=picture(x.image,'../');
    const status=Content.status(x,day);
    const sub=items?`${data.categories[x.cat].name} · ${x.volumes?'3 порции':x.size}`
      :section==='events'?dayLabel(x.date)+' в '+x.time
      :[x.start?'С '+dayLabel(x.start):'',x.end?'по '+dayLabel(x.end):''].filter(Boolean).join(' ') || 'Без ограничения по дате';
    const value=items?fmt.format(x.price)+'\u00a0₽':x.badge;
    const icon=items?'fork-knife':section==='events'?'calendar-blank':'receipt';
    return `<button class="row" data-id="${x.id}">
      ${src?`<img class="thumb" loading="lazy" src="${src}" width="82" height="60" alt="">`:`<span class="thumb blank">${svg(icon)}</span>`}
      <span class="name"><b>${esc(x.name)}</b><small>${esc(sub)}</small>${status?`<em>${status}</em>`:''}</span>
      ${value?`<span class="price">${esc(value)}</span>`:''}${svg('caret-right')}</button>`;
  }).join('') || `<div class="empty"><img src="../assets/mark.svg" alt="" width="112" height="112">
    <h2>${items?'Нет совпадений':section==='events'?'Афиша пока пуста':'Акций пока нет'}</h2>
    <p>${items?'Попробуйте другое название или раздел.':section==='events'?'Добавьте ближайший матч, концерт или турнир.':'Расскажите о скидке или подарке для гостей.'}</p>
    <button class="plain" id="empty">${items?'Сбросить фильтры':labels[section][1]}</button></div>`;
}
function filters() {
  const params=new URLSearchParams(location.hash.split('?')[1]);
  $('#query').value=params.get('q')||'';
  $('#category').value=data.categories[Number(params.get('cat'))]?params.get('cat')||'':'';
}
function route() {
  if(edit.open && !cancelEdit()){
    history.replaceState(null,'','#'+section);
    return;
  }
  const key=location.hash.slice(1).split('?')[0];
  section=sections.includes(key)?key:'items';
  document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+section?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  $('#title').textContent=labels[section][0];
  document.title=labels[section][0]+' · Редактор Beer Loft';
  $('#add span').textContent=labels[section][1];
  $('#filters').hidden=section!=='items';
  filters();
  lastCategory=null;
  state();
  render();
  window.scrollTo(0,0);
}
function filterList() {
  const params=new URLSearchParams();
  if($('#query').value) params.set('q',$('#query').value);
  if($('#category').value) params.set('cat',$('#category').value);
  history.replaceState(null,'','#items'+(params.size?'?'+params:''));
  lastCategory=null;
  state();
  render();
}

function showPicture(value) {
  photo=value;
  $('#thumbnail').hidden=$('#remove-pic').hidden=!photo;
  if(photo) $('#thumbnail').src=picture(photo,'../');
  else $('#thumbnail').removeAttribute('src');
}
async function resize(file) {
  if(!['image/jpeg','image/webp','image/png'].includes(file.type) || file.size>15*1024*1024)
    throw Error('Выберите JPG, PNG или WebP до 15 МБ.');
  const bitmap=await createImageBitmap(file).catch(()=>null);
  if(!bitmap) throw Error('Файл не читается. Выберите другую фотографию.');
  try {
    const canvas=document.createElement('canvas');
    for(const edge of [840,680,480,360]){
      const scale=Math.min(1,edge/Math.max(bitmap.width,bitmap.height));
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));
      canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#242321';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      let url=canvas.toDataURL('image/webp',0.8);
      if(!url.startsWith('data:image/webp;')) url=canvas.toDataURL('image/jpeg',0.8);
      if(url.length<=150000) return url;
    }
  } finally { bitmap.close() }
  throw Error('Не удалось сжать фотографию. Выберите картинку поменьше.');
}
function portions() {
  const cat=Number(field('cat').value);
  const choices=Content.portions(cat);
  $('#single').hidden=!!choices;
  field('price').disabled=field('size').disabled=!!choices;
  $('#portions').hidden=!choices;
  $('#portions').innerHTML=choices?choices.map((label,i)=>`<label>${label}, ₽
    <input type="number" name="p${i}" value="${active?.volumes?.[i]??''}" min="1" max="999999" step="1" inputmode="numeric" required></label>`).join(''):'';
}
function openEdit(row) {
  active=row;
  form.reset();
  modified=false;
  $('#error').textContent='';
  $('#edit-title').textContent=labels[section][row?3:2];
  $('#delete').hidden=!row;
  ['item','offer','event'].forEach((name,i)=>{
    const part=$('#'+name+'-fields');
    part.disabled=part.hidden=sections[i]!==section;
  });
  field('title').value=row?.name||'';
  field('hint').value=row?.hint||'';
  field('visible').checked=!row?.hidden;
  field('cat').value=row?.cat??Number($('#category').value);
  field('price').value=row?.price??'';
  field('size').value=row?.size||'';
  field('date').value=row?.date||Content.today();
  field('time').value=row?.time||'';
  for(const key of ['start','end','badge']) field(key).value=row?.[key]||'';
  field('end').min=field('start').value;
  showPicture(row?.image||'');
  portions();
  edit.showModal();
  edit.scrollTop=0;
}
function cancelEdit() {
  if(processing || (modified && !confirm('Закрыть без сохранения правок в этой записи?'))) return false;
  modified=false;
  edit.close();
  return true;
}
function entry() {
  const value=key=>field(key).value.trim();
  const x={id:active?.id||String(Date.now()), name:value('title')};
  if(section==='items'){
    x.cat=Number(value('cat'));
    const opts=Content.portions(x.cat);
    const idx=Content.priceIndex(x.cat);
    if(opts) x.volumes=opts.map((_,i)=>+value('p'+i));
    x.price=opts?x.volumes[idx]:+value('price');
    x.size=opts?opts[idx]:value('size');
    if([14,16].includes(x.cat)) x.bar=true;
  }else if(section==='offers'){
    x.badge=value('badge');
    for(const k of ['start','end']) if(value(k)) x[k]=value(k);
  }else{
    x.date=value('date');
    x.time=value('time');
  }
  if(value('hint')) x.hint=value('hint');
  if(photo || section==='items') x.image=photo;
  if(!field('visible').checked) x.hidden=true;
  return x;
}
function persist(row) {
  try {
    const latest=JSON.parse(localStorage.getItem(draftKey));
    if((latest?.version??null)!==draftVersion) throw Error('Черновик уже изменили в другой вкладке. Обновите страницу.');
    let list=data[section].slice();
    if(active) {
      const i=list.findIndex(t=>t.id===active.id);
      if(row) list[i]=row;
      else list.splice(i,1);
    }else list.unshift(row);
    const next=validate({...data,[section]:list});
    const version=crypto.randomUUID();
    localStorage.setItem(draftKey,JSON.stringify({base,version,data:next}));
    draftVersion=version;
    data=next;
    modified=false;
    edit.close();
    if(section==='items' && row) {
      if(!norm(row.name).includes(norm($('#query').value))) $('#query').value='';
      if($('#category').value) $('#category').value=row.cat;
      filterList();
      lastCategory=row.cat;
    }
    state();
    render();
    if(!revisions.length) clearDraft();
    const button=row && $(`[data-id="${row.id}"]`);
    (button || $('#add')).focus({preventScroll:true});
    if(button) button.scrollIntoView({block:'nearest'});
  }catch(error){
    $('#error').textContent=error instanceof DOMException?'Разрешите хранение данных или освободите место в браузере.':error.message;
  }
}
function clearDraft(){
  if((JSON.parse(localStorage.getItem(draftKey))?.version??null)===draftVersion){
    localStorage.removeItem(draftKey);
    draftVersion=null;
  }
}

async function checkPublication(){
  $('#summary').replaceChildren(...revisions.map(change=>{
    const line=document.createElement('div');
    line.textContent=change;
    return line;
  }));
  $('#manual').hidden=$('#direct').hidden=$('#backup').hidden=true;
  const progress=$('#progress');
  if((JSON.parse(localStorage.getItem(draftKey))?.version??null)!==draftVersion) {
    $('#status').textContent='Черновик изменился в другой вкладке. Обновите страницу перед публикацией.';
    return;
  }
  progress.textContent='Сверяем версию меню…';
  release.showModal();
  try {
    if(conflicts) throw Error('Пока вы редактировали черновик, сайт обновился. Скачайте копию черновика, затем сбросьте его и сверьте свои правки с новой версией.');
    if(isLocal){
      progress.textContent='Изменения опубликуются от имени пользователя, который вошёл в GitHub CLI на этом компьютере.';
      $('#direct').hidden=false;
      return;
    }
    const response=await fetch(api+'?ref=main',{
      cache:'no-store', credentials:'omit', headers:{Accept:'application/vnd.github.object+json'},
      signal:AbortSignal.timeout(15000)
    });
    if(!response.ok) throw Error('Не удалось сверить файл с GitHub. Повторите позже.');
    const {sha}=await response.json();
    if(sha!==base){
      if(sha===await gitHash(serialize(data))){
        progress.textContent='GitHub уже получил эту версию. Обновите редактор после публикации.';
        return;
      }
      throw Error('Кто-то обновил сайт. Сохраните копию, дождитесь публикации и загрузите свежие данные.');
    }
    progress.textContent='';
    $('#manual').hidden=false;
  }catch(e){
    progress.textContent=e.name==='Error'?e.message:'GitHub недоступен. Проверьте подключение и повторите позже.';
    $('#backup').hidden=false;
  }
}
function download(){
  const url=URL.createObjectURL(new Blob([serialize(data)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='content.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function publishLocal(){
  publishing=true;
  const send=$('#send'), progress=$('#progress');
  send.disabled=true;
  send.textContent='Публикуем…';
  progress.textContent='';
  try{
    const response=await fetch('./publish',{method:'POST',headers:{'Content-Type':'application/json','X-BeerLoft-Editor':'1'},body:JSON.stringify({base,data})});
    const result=await response.json();
    if(!response.ok || !result.sha) throw Error(result.error||'Проверьте доступ к GitHub.');
    original=data;
    base=result.sha;
    clearDraft();
    state();
    $('#summary').textContent='';
    $('#direct').hidden=true;
    progress.textContent='Правки переданы на GitHub. Они появятся на сайте после обновления GitHub Pages.';
  }catch(e){
    progress.textContent=e.name==='Error'?e.message:'Не удалось подтвердить публикацию. Проверьте состояние на GitHub.';
    $('#backup').hidden=false;
  }finally{
    send.textContent='Опубликовать на сайте';
    send.disabled=false;
    publishing=false;
  }
}

async function start(){
  const response=await fetch('../content.json',{cache:'no-store'});
  if(!response.ok) throw Error(location.hostname==='127.0.0.1'?
    'Проверьте подключение и вход в GitHub CLI (gh auth login), затем обновите страницу.':
    'Меню недоступно. Проверьте соединение и обновите страницу.');
  isLocal=location.hostname==='127.0.0.1' && response.headers.get('X-BeerLoft-Local')==='1';
  const raw=await response.text();
  original=validate(JSON.parse(raw));
  base=await gitHash(raw);
  data=original;
  draftVersion=null;
  try {
    const saved=JSON.parse(localStorage.getItem(draftKey));
    if(saved){
      draftVersion=saved.version;
      data=validate(saved.data);
      conflicts=base!==saved.base;
      base=saved.base;
      if(!diff().length){
        clearDraft();
        conflicts=false;
        base=await gitHash(raw);
      }
    }
  }catch{
    if(!confirm('Не удалось открыть сохранённый черновик. Удалить его и заново загрузить меню?')) throw Error('Исправьте черновик или откройте редактор в другом браузере.');
    localStorage.removeItem(draftKey);
    draftVersion=null;
  }
  const opts=data.categories.map((cat,i)=>`<option value="${i}">${esc(cat.name)}</option>`).join('');
  $('#category').innerHTML='<option value="">Все разделы</option>'+opts;
  $('#cat').innerHTML=opts;
  $('#loading').hidden=true;
  $('#workspace').hidden=$('.tools').hidden=false;

  $('#query').addEventListener('input',filterList);
  $('#category').addEventListener('change',filterList);
  $('#add').addEventListener('click',()=>openEdit(null));
  $('#rows').addEventListener('click',e=>{
    if(e.target.closest('#empty')){
      if(section!=='items') openEdit(null);
      else {
        $('#query').value=$('#category').value='';
        filterList();
      }
    }
    const row=e.target.closest('[data-id]');
    if(row) openEdit(data[section].find(x=>x.id===row.dataset.id));
  });
  form.addEventListener('input',()=>{modified=true;$('#error').textContent=''});
  $('#cat').addEventListener('change',portions);
  field('start').addEventListener('input',()=>field('end').min=field('start').value);
  field('photo').addEventListener('change',async e=>{
    const file=e.target.files[0];
    if(!file) return;
    processing=true;
    modified=true;
    for(const key of ['#save','#delete','#remove-pic']) $(key).disabled=true;
    e.target.disabled=true;
    $('#save').textContent='Обрабатываем фото…';
    try{ showPicture(await resize(file)) }
    catch(error){ $('#error').textContent=error.message }
    finally{
      processing=false;
      e.target.value='';
      e.target.disabled=false;
      $('#save').textContent='Сохранить в черновик';
      for(const key of ['#save','#delete','#remove-pic']) $(key).disabled=false;
    }
  });
  $('#remove-pic').addEventListener('click',()=>{showPicture('');modified=true});
  form.addEventListener('submit',e=>{e.preventDefault();if(!processing) persist(entry())});
  $('#delete').addEventListener('click',()=>{
    if(active && confirm(`Удалить «${active.name}» из черновика? С сайта запись исчезнет после публикации.`)) persist(null);
  });
  $('#edit .close').addEventListener('click',cancelEdit);
  edit.addEventListener('cancel',e=>{e.preventDefault();cancelEdit()});
  $('#reset').addEventListener('click',()=>{
    if(confirm('Удалить все неопубликованные изменения из этого браузера?')){
      clearDraft();
      location.reload();
    }
  });
  $('#publish').addEventListener('click',checkPublication);
  $('#release .close').addEventListener('click',()=>{if(!publishing) release.close()});
  release.addEventListener('cancel',e=>{if(publishing)e.preventDefault()});
  $('#send').addEventListener('click',publishLocal);
  $('#download').addEventListener('click',download);
  $('#backup').addEventListener('click',download);
  window.addEventListener('beforeunload',event=>{
    if(modified || processing || publishing){event.preventDefault();event.returnValue=true}
  });
  window.addEventListener('hashchange',route);
  window.addEventListener('storage',e=>{
    if(e.key===draftKey) $('#status').textContent='Черновик изменился в другой вкладке. Обновите страницу.';
  });
  route();
}
start().catch(e=>{
  $('#loading').hidden=false;
  $('#loading').textContent=e.name==='Error'?e.message:'Не удалось открыть редактор. Проверьте соединение и разрешите браузеру хранить данные.';
});
