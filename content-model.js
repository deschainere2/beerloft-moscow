'use strict';

// Menu and announcements returned by the shared editor.
const Content = (() => {
  const sections = ['items', 'offers', 'events'];
  const dateFormat = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Moscow'});
  const display = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'long', year:'numeric', timeZone:'Europe/Moscow'});
  const today = () => dateFormat.format(new Date());
  const dayLabel = day => display.format(new Date(day+'T12:00:00+03:00'));
  const portions = cat => cat===7 ? ['250 г','500 г','750 г'] : cat===14 ? ['0,3 л','0,5 л','1 л'] : null;
  const priceIndex = cat => cat===7 ? 0 : 1;
  const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
  const picture = (image, root='') => !image || typeof image!=='string' ? '' : /^[0-9a-f]{10}$/.test(image)
    ? `${root}assets/menu/${image}.webp`
    : /^data:image\/(?:webp|jpeg);base64,[a-zA-Z0-9+/]+={0,2}$/.test(image) ? image : '';
  const status = (row, day=today()) => row.hidden ? 'Скрыто'
    : (row.end || row.date) < day ? 'Завершено' : row.start > day ? 'Запланировано' : '';
  const serialize = value => JSON.stringify(value, null, 2)+'\n';
  const isDate = value => /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0,10) === value;
  const price = n => Number.isInteger(n) && n > 0 && n <= 999999;
  const short = (s,max) => typeof s === 'string' && s.length<=max && !!s.trim();
  function validate(data) {
    const fail = () => { throw Error('Проверьте формат данных меню, акций и афиши.') };
    if (!Array.isArray(data?.categories) || !Array.isArray(data.tables) || data.categories.length!==17 ||
        !data.categories.every(c=>short(c.name,100) && /^[a-z0-9-]+$/.test(c.slug)) ||
        !data.tables.every(t=>Number.isSafeInteger(t[0]) && [2,4,6].includes(t[1]))) fail();
    for (const section of sections) {
      const rows = data[section], ids = new Set();
      if (!Array.isArray(rows)) fail();
      for (const x of rows) {
        if (typeof x.id!=='string' || !/^\d{1,18}$/.test(x.id) || ids.has(x.id) ||
            !short(x.name,130) || (x.hint && !short(x.hint,600)) ||
            (x.hidden!==undefined && typeof x.hidden!=='boolean') ||
            (x.image && (!picture(x.image) || x.image.length>160000))) fail();
        ids.add(x.id);
        if (section==='items') {
          if (!Number.isInteger(x.cat) || !data.categories[x.cat] || !short(x.size,40) || !price(x.price)) fail();
          if (portions(x.cat) && !x.volumes) fail();
          if (x.volumes && (!portions(x.cat) || !Array.isArray(x.volumes) || x.volumes.length!==3 ||
              !x.volumes.every(price) || x.volumes[priceIndex(x.cat)]!==x.price)) fail();
        } else if (section==='offers') {
          if (!short(x.badge,14) || (x.start && !isDate(x.start)) || (x.end && !isDate(x.end)) ||
              (x.start && x.end && x.start>x.end)) fail();
        } else if (!isDate(x.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time)) fail();
      }
    }
    if (new TextEncoder().encode(serialize(data)).length > 3*1024*1024)
      throw Error('В меню больше 3 МБ данных. Уменьшите число новых фотографий.');
    return data;
  }
  async function load(url, timeoutMs=10000) {
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),timeoutMs);
    try {
      const res = await fetch(url, {cache:'no-store',credentials:'omit',signal:controller.signal});
      if (!res.ok) throw Error('Не удалось загрузить меню. Обновите страницу.');
      return validate(await res.json());
    } finally {clearTimeout(timeout)}
  }
  return {sections, today, dayLabel, portions, priceIndex, esc, picture, status, serialize, validate, load};
})();
if (typeof module !== 'undefined') module.exports = Content;
