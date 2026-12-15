'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const {items,categories,tables}=data;
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const fmt=new Intl.NumberFormat('ru-RU');
const money=n=>fmt.format(n)+'\u00a0₽';
const ico=name=>`<svg class="ico" aria-hidden="true"><use href="assets/icons.svg#${name}"/></svg>`;
const get=id=>items.find(x=>x.id===String(id));
const image=(x)=>x.image?`assets/menu/${x.image}.webp`:'';
const modal=$('#modal'),inside=$('#inside');
const photos=['Кирпичный зал','Зал с деревянными стенами','Барная стойка','Столы у окна','Вход с улицы Мнёвники'];
let current=0, slide=0, group=4, selected=1, onMap=false, viewer=0, activeMenu='', pendingBar='', list={}, flashTimer;
function notify(msg){
  $('#status').textContent=msg;
  clearTimeout(flashTimer);
  flashTimer=setTimeout(()=>$('#status').textContent='',2400);
}
function openDialog(html,kind=''){
  inside.innerHTML=html;
  modal.className=kind;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function closeDialog(){
  if(modal.open)modal.close();
}
function booking(){
  group=4;selected=1;onMap=false;
  openDialog(`<h2 id="modal-title" class="heading-4">Забронировать стол</h2>
  <p>Посмотрите столы и назовите понравившийся номер при звонке. Свободные места и время подтвердит администратор.</p>
  <div class="guests" role="group" aria-label="Количество мест">${[2,4,6].map(n=>`<button class="option" data-group="${n}">На ${n===2?'двоих':n===4?'четверых':'шестерых'}</button>`).join('')}</div>
  <div id="table-view"></div>
  <div class="actions"><a class="btn primary" href="tel:+79031878587">${ico('phone')}+7 903 187 85 87</a>
  <a class="btn ghost" href="https://beerloftbar.ru/zabronirovat-stol" target="_blank" rel="noopener">Форма бара ${ico('arrow-up-right')}</a></div>
  <p class="fine">Форма откроется на сайте ресторана. В ней нужно заново выбрать стол.</p>`,'booking');
  drawTable();
}
function drawTable(){
  $$('[data-group]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.group===group));
  const options=tables.filter(t=>t[1]===group).map(([num])=>`<button class="option" data-table="${num}" aria-pressed="${selected===num}" aria-label="Стол ${num}">${num}</button>`).join('');
  $('#table-view').innerHTML=`<img class="table-view ${onMap?'map':''}" width="640" height="360" src="assets/${onMap?'plan':'tables/'+selected}.webp" alt="${onMap?'Схема зала с номерами столов':'Стол № '+selected}">
    <div class="row" id="table-caption"><span id="table-label" aria-live="polite">Стол № ${selected}</span><button data-action="map" class="link">${onMap?'Фото стола':'Схема зала'}</button></div>
    <div class="tables" role="group" aria-label="Номер стола">${options}</div>`;
}
function showPhoto(n){
  viewer=(n+photos.length)%photos.length;
  const src=`assets/room${viewer+1}.webp`;
  const focus=modal.open?document.activeElement?.dataset.action:null;
  openDialog(`<img src="${src}" width="1000" height="667" alt="${photos[viewer]}"><div class="row">
    <button class="icon-btn" data-action="photo-prev" aria-label="Предыдущее фото">${ico('arrow-left')}</button>
    <h2 id="modal-title" aria-live="polite">${photos[viewer]} · ${viewer+1} из 5</h2>
    <button class="icon-btn" data-action="photo-next" aria-label="Следующее фото">${ico('arrow-right')}</button></div>`,'viewer');
  if(focus)modal.querySelector(`[data-action="${focus}"]`)?.focus({preventScroll:true});
}
async function changeSlide(n){
  slide=(slide+n+photos.length)%photos.length;
  const dest=slide, cover=$('#scene'), next=new Image();
  next.src=`assets/room${dest+1}.webp`;
  try{await next.decode()}catch{notify('Не удалось открыть фото. Попробуйте ещё раз.');return}
  if(slide!==dest)return;
  const prev=cover.cloneNode();
  prev.removeAttribute('id');
  prev.alt='';
  cover.after(prev);
  cover.src=next.src;
  cover.alt=photos[dest];
  if(!motion.matches){
    prev.animate([{opacity:.84},{opacity:0}],{duration:500,easing:'cubic-bezier(.22,1,.36,1)'}).finished.then(()=>prev.remove());
  }else prev.remove();
  $('#num').textContent='0'+(dest+1);
  $('.track').style.setProperty('--at',dest*100+'%');
}
function card(x,short=false){
  const pic=image(x);
  const size=x.cat===7?x.size:x.volumes?'за 0,5 л':x.size;
  return `<article class="dish">
    <button class="dish-open" data-item="${x.id}">${short||!pic?'':`<img class="${[12,13,16].includes(x.cat)?'contain':''}" loading="lazy" src="${pic}" width="640" height="450" alt="">`}<span>${x.name}</span></button>
    <div class="row"><div><span class="price">${money(x.price)}</span> <small>${size}</small></div>
    <button class="icon-btn" data-item="${x.id}" aria-label="Выбрать ${x.name.replaceAll('"','&quot;')}">${ico('plus')}</button></div>
  </article>`;
}
const portions=x=>x.cat===7?['250 г','500 г','750 г']:['0,3 л','0,5 л','1 л'];
let chosen,volume,count;
function detail(id){
  const x=get(id);
  chosen=x;volume=x.cat===7?0:1;count=1;
  const volumes=x.volumes?`<div class="volume" role="group" aria-label="Объём">${x.volumes.map((p,i)=>`<button class="option" data-vol="${i}" aria-pressed="${i===volume}">${portions(x)[i]} <span>${money(p)}</span></button>`).join('')}</div>`:'';
  const extra=x.hint?`<p>${x.hint}</p>`:'';
  openDialog(`${x.image?`<img class="product ${[12,13,16].includes(x.cat)?'contain':''}" src="${image(x)}" alt="" width="620" height="400">`:''}
    <h2 class="heading-4" id="modal-title">${x.name}</h2>
    <p>${categories[x.cat].name}${!x.volumes?' · '+x.size:''}${x.bar?' · Только в ресторане':''}</p>${extra}${volumes}
    <div class="actions"><div class="quantity">
    <button data-action="less" aria-label="Уменьшить количество">${ico('minus')}</button>
    <output id="pieces">1</output>
    <button data-action="more" aria-label="Увеличить количество">${ico('plus')}</button></div>
    <button class="btn primary" data-action="add">В список <span id="amount">${money(x.price)}</span></button></div>`,'detail');
  updateAmount();
}
function updateAmount(){
  $('#pieces').textContent=count;
  $('#amount').textContent=money(count*(chosen.volumes?.[volume]??chosen.price));
  $$('[data-vol]').forEach(el=>el.setAttribute('aria-pressed',+el.dataset.vol===volume));
  $('[data-action="less"]').disabled=count<=1;
  $('[data-action="more"]').disabled=count>=99;
}
function getLine(key){
  const [id,v]=key.split(':');
  const x=get(id);
  return {...x,key,size:x.volumes?portions(x)[v]:x.size,count:list[key],total:(x.volumes?.[v]??x.price)*list[key]};
}
function lines(){return Object.keys(list).map(getLine)}
function total(){return lines().reduce((s,l)=>s+l.total,0)}
function updateList(){
  const n=lines().reduce((s,l)=>s+l.count,0);
  $('.counter').hidden=!n;
  $('.counter').textContent=n;
  $('.bag').setAttribute('aria-label',`Список блюд, выбрано ${n}`);
  $('.list-price').textContent=n?money(total()):'';
  try{localStorage.setItem('beerloft.list',JSON.stringify(list))}catch{}
}
function viewList(){
  const rows=lines().map(t=>`<div class="row order">
    <div>${t.name}<small>${t.size} · ${money(t.total)}${t.bar?' · В баре':''}</small></div>
    <div class="quantity"><button aria-label="${t.count===1?'Удалить':'Уменьшить'}" data-sub="${t.key}">${ico(t.count===1?'x':'minus')}</button>${t.count}
    <button aria-label="Увеличить" data-inc="${t.key}" ${t.count>=99?'disabled':''}>${ico('plus')}</button></div></div>`).join('');
  openDialog(`<h2 id="modal-title" class="heading-4">Мой список</h2>${!rows?`<div class="empty"><p>Выберите блюда в меню, чтобы посчитать сумму на компанию.</p><a class="btn primary" href="#menu" data-action="to-menu">Открыть меню</a></div>`:
  `<div>${rows}</div><div class="summary"><span>Без скидок</span><span class="price">${money(total())}</span></div>
  <button id="copy" data-action="copy" class="link">${ico('copy')}Скопировать список</button>
  <p class="fine">Список не отправлен в ресторан. Для самовывоза еды позвоните с 12:00 до 22:30. Скидку и итоговую стоимость подтвердит сотрудник.</p>
  <div class="actions"><a href="tel:+79031878587" class="btn primary">${ico('phone')}Позвонить в бар</a>
  <a href="https://eda.yandex.ru/moscow/r/beer_loft" class="btn ghost" target="_blank" rel="noopener">Доставка ${ico('arrow-up-right')}</a></div>`}`,'cart');
}
async function copyList(){
  const s=lines().map(t=>`${t.name}, ${t.size} × ${t.count} — ${money(t.total)}`).join('\n')+`\nБез скидок ${money(total())}`;
  try{
    await navigator.clipboard.writeText(s);
    $('#copy').textContent='Список скопирован';
  }catch{
    if(!$('#copy-text')){
      const area=document.createElement('textarea');
      area.id='copy-text';area.readOnly=true;area.setAttribute('aria-label','Список для копирования');area.value=s;
      $('#copy').after(area);
    }
    $('#copy-text').select();$('#copy').textContent='Скопируйте выделенный текст';
  }
}
function mobile(open){
  document.body.classList.toggle('menu-open',open);
  $('#hamburger').setAttribute('aria-expanded',open);
  $('#hamburger').setAttribute('aria-label',open?'Закрыть навигацию':'Открыть навигацию');
  $('#main').inert=open;
  $('footer').inert=open;
}
function navState(){
  $('#header').classList.toggle('solid',window.scrollY>32);
  let loc=activeMenu;
  if(!loc){
    ['events','offers','gallery','contacts'].forEach(s=>{
      if($('#'+s).getBoundingClientRect().top<=130)loc=s;
    });
    if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-4)loc='contacts';
  }
  $$('#nav a').forEach(a=>a.hash==='#'+loc?a.setAttribute('aria-current','location'):a.removeAttribute('aria-current'));
}
let accepted=false;
try{accepted=sessionStorage.getItem('beerloft.adult')==='yes'}catch{}
function renderProducts(){
  const q=$('#search').value.trim().toLocaleLowerCase('ru').replaceAll('ё','е');
  const group=items.filter(t=>q?((activeMenu==='bar')===(t.cat>=12)&&t.name.toLocaleLowerCase('ru').replaceAll('ё','е').includes(q)):t.cat===current);
  const simple=!group.some(x=>x.image)||q.length>0;
  $('#products').classList.toggle('compact',simple);
  $('#category-name').textContent=q?'Найдено позиций — '+group.length:categories[current].name;
  $('#products').innerHTML=group.length?group.map(t=>card(t,simple)).join(''):`<div class="empty"><p>В этом разделе совпадений нет. Попробуйте другое название.</p><button class="link" data-action="reset">Сбросить поиск</button></div>`;
  $$('#categories a').forEach(l=>l.dataset.idx==current&&!q?l.setAttribute('aria-current','page'):l.removeAttribute('aria-current'));
}
function arrows(){
  const el=$('#categories');
  $('[data-action="cat-back"]').disabled=el.scrollLeft<2;
  $('[data-action="cat-next"]').disabled=el.scrollLeft+el.clientWidth>=el.scrollWidth-2;
}
function showCatalog(which,slug){
  activeMenu=which;
  const bar=which==='bar';
  const idx=categories.findIndex(c=>c.slug===slug);
  current=idx>=0&&bar===(idx>=12)?idx:(bar?14:0);
  $('#menu-title').textContent=bar?'Барная карта':'Меню кухни';
  document.title=categories[current].name+' · Beer Loft';
  $$('.tabs a').forEach(a=>a.hash==='#'+which?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  $('#categories').innerHTML=categories.map((c,i)=>bar===(i>=12)?`<a data-idx="${i}" href="#${which}/${c.slug}">${c.name}</a>`:'').join('');
  $('#search').value='';
  $('#search').setAttribute('aria-label',bar?'Поиск по бару':'Поиск по кухне');
  $('#search').placeholder=bar?'Поиск по бару':'Поиск по кухне';
  renderProducts();
  const link=$('#categories [aria-current]');
  $('#categories').scrollLeft=link.offsetLeft-$('#categories').offsetLeft-24;
  arrows();
  window.scrollTo({top:0,behavior:'instant'});
}
function route(){
  const [part,slug]=location.hash.slice(1).split('/');
  const menu=part==='menu'||part==='bar';
  mobile(false);
  if(part==='bar'&&!accepted){
    pendingBar=slug||'bar';
    openDialog(`<h2 id="modal-title" class="heading-4">Вам уже есть 18 лет?</h2><p>В барной карте есть информация об алкогольных напитках.</p>
      <div class="actions"><button class="btn primary" data-action="adult">Да, мне есть 18</button><button class="btn ghost" data-action="kitchen">К меню кухни</button></div>`,'age');
    return;
  }
  pendingBar='';
  closeDialog();
  $('#catalog').hidden=!menu;
  $('#home').hidden=menu;
  document.body.classList.toggle('in-menu',menu);
  if(menu)showCatalog(part,slug);
  else{
    activeMenu='';
    document.title='Beer Loft — гастропаб на Мнёвниках в Москве';
    const target=document.getElementById(part||'home');
    if(target)target.scrollIntoView({behavior:part==='home'||!part||motion.matches?'instant':'smooth'});
  }
  navState();
}
const actions={
  book:booking,close:closeDialog,list:viewList,copy:copyList,
  previous:()=>changeSlide(-1),next:()=>changeSlide(1),
  'photo-prev':()=>showPhoto(viewer-1),'photo-next':()=>showPhoto(viewer+1),
  map:()=>{onMap=!onMap;drawTable();$('[data-action="map"]').focus({preventScroll:true})},
  more:()=>{count=Math.min(99,count+1);updateAmount()},
  less:()=>{count=Math.max(1,count-1);updateAmount()},
  add:()=>{
    const k=chosen.id+':'+volume;
    list[k]=Math.min(99,(list[k]||0)+count);
    updateList();closeDialog();notify(`В списке · ${chosen.name} × ${list[k]}`);
  },
  'cat-back':()=>$('#categories').scrollBy({left:-$('#categories').clientWidth*.8,behavior:motion.matches?'instant':'smooth'}),
  'cat-next':()=>$('#categories').scrollBy({left:$('#categories').clientWidth*.8,behavior:motion.matches?'instant':'smooth'}),
  reset:()=>{$('#search').value='';renderProducts();$('#search').focus()},
  adult:()=>{
    accepted=true;pendingBar='';
    try{sessionStorage.setItem('beerloft.adult','yes')}catch{}
    route();
  },
  kitchen:()=>{pendingBar='';closeDialog();location.hash='menu'},
  'to-menu':closeDialog,
  terms:()=>openDialog(`<h2 id="modal-title" class="heading-4">Условия использования</h2>
    <p>Перед вами портфолио с концептом сайта Beer Loft. Фотографии и название заведения взяты с <a href="https://beerloftbar.ru/">сайта ресторана</a>. Меню и цены приведены для знакомства и могут измениться.</p>
    <p>Данные о свободных местах не загружаются. Заказ и бронь оформляет ресторан после подтверждения. Список блюд сохраняется в вашем браузере, выбор возраста — до закрытия вкладки.</p>
    <p>Для бронирования и доставки используются внешние сервисы с собственными условиями. Информация об алкоголе предназначена для совершеннолетних посетителей.</p>`),
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button,a');
  if(!b)return;
  if(b.matches('a,.bag')&&b.closest('#header'))mobile(false);
  if(b.matches('a[href^="#"]')&&b.hash===location.hash&&!e.ctrlKey&&!e.metaKey){
    e.preventDefault();route();return;
  }

  const a=b.dataset;
  if(a.action)actions[a.action]?.();
  if(a.photo!==undefined)showPhoto(+a.photo);
  if(a.item)detail(a.item);
  if(a.group){
    group=+a.group;selected=tables.find(t=>t[1]===group)[0];onMap=false;drawTable();
  }
  if(a.table){
    selected=+a.table;onMap=false;drawTable();$(`[data-table="${selected}"]`).focus({preventScroll:true});
  }
  if(a.vol!==undefined){volume=+a.vol;updateAmount()}
  if(a.inc||a.sub){
    const k=a.inc||a.sub;
    list[k]+=a.inc?1:-1;
    if(list[k]<=0)delete list[k];
    const y=modal.scrollTop;
    updateList();viewList();modal.scrollTop=y;
    const newEl=modal.querySelector(`[data-${a.inc?'inc':'sub'}="${k}"]`)||$('.close');
    newEl.focus({preventScroll:true});
  }
});
modal.addEventListener('click',e=>{if(e.target===modal)closeDialog()});
modal.addEventListener('close',()=>{if(pendingBar){pendingBar='';location.hash='menu'}});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape')mobile(false);
  if(modal.open&&modal.classList.contains('viewer')){
    if(e.key==='ArrowRight')showPhoto(viewer+1);
    if(e.key==='ArrowLeft')showPhoto(viewer-1);
  }
});
$('#hamburger').addEventListener('click',()=>mobile(!document.body.classList.contains('menu-open')));
$$('#nav a').forEach((a,i)=>a.style.setProperty('--lag',Math.min(400,i*60)+'ms'));
$('#search').addEventListener('input',renderProducts);
$('#categories').addEventListener('scroll',arrows,{passive:true});
window.addEventListener('resize',()=>{if(innerWidth>940)mobile(false);if(activeMenu)arrows()});
window.addEventListener('hashchange',route);
let queued=false;
window.addEventListener('scroll',()=>{
  if(queued)return;
  queued=true;
  requestAnimationFrame(()=>{navState();queued=false});
},{passive:true});
function updateHours(){
  const time=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',weekday:'short',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
  const day=time.find(t=>t.type==='weekday').value;
  const h=Number(time.find(t=>t.type==='hour').value);
  const late=day==='Fri'||day==='Sat';
  $('#today').textContent=(day==='Sat'||day==='Sun')&&h<2?'Открыто до 02:00':'Сегодня 12:00 — '+(late?'02:00':'00:00');
}
updateHours();
setInterval(updateHours,60000);
$('#featured').innerHTML=['721','79','124','77'].map(id=>card(get(id))).join('');
$('#film').innerHTML=[2,1,3,0,4].map(i=>`<button data-photo="${i}" aria-label="Открыть фото — ${photos[i]}"><img loading="lazy" width="1000" height="667" src="assets/room${i+1}.webp" alt="${photos[i]}"></button>`).join('');
try{
  const saved=JSON.parse(localStorage.getItem('beerloft.list')||'{}');
  for(const [k,v] of Object.entries(saved)){
    if(/^\d+:[012]$/.test(k)&&get(k.split(':')[0])&&Number.isInteger(v)&&v>0&&v<=99)list[k]=v;
  }
}catch{}
updateList();
if(!motion.matches&&'IntersectionObserver' in window){
  const phrase=$('.phrase');
  let i=0;
  phrase.innerHTML=phrase.innerHTML.replace(/[А-Яа-яЁё.,]+/g,w=>`<span style="transition-delay:${i++*75}ms">${w}</span>`);
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries)if(entry.isIntersecting){
      entry.target.classList.add('lit');
      observer.unobserve(entry.target);
    }
  },{rootMargin:'0px 0px -14% 0px'});
  $$('.phrase span').forEach(el=>observer.observe(el));
}
route();
