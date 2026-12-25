/* Sổ chi tiêu
 *
 * Mỗi khoản mua giống như một struct trong C:
 *   { id, date: "2026-12-25", name: "Rau muống", amount: 15000, cat: "cho", at: lúc ghi (mili giây),
 *     up: lúc sửa gần nhất (nếu có sửa), by: mã người ghi (chỉ có khi khoản đến từ sổ của người khác) }
 * Các khoản cùng tháng nằm chung một tài liệu tên "thang-2026-12":
 *   items là các khoản, gone là mã khoản đã xóa và lúc xóa,
 *   same là mã khoản đã xóa vì trùng, kèm mã khoản được giữ lại, kept là những khoản đã được trả lời là không trùng.
 * Mức chi và tên hạng mục nằm trong tài liệu "cai-dat". Trong mã, một hạng mục gọi là một nhóm (group).
 */
'use strict';
{
/* ---------- Tiện ích ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const two = n => String(n).padStart(2, '0');
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const empty = o => !Object.keys(o).length;
const sum = list => list.reduce((s, x) => s + x.amount, 0);
const upper = s => s.charAt(0).toUpperCase() + s.slice(1);
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const icon = id => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>`;
// Chỉ vẽ lại khi nội dung thật sự đổi, để không làm mất ô đang gõ
const put = (el, html) => { if (el.drawn !== html) { el.innerHTML = html; el.drawn = html; } };
// Bỏ dấu để tìm: "Rau muống" → "rau muong"
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/* ---------- Ngày tháng, theo giờ của máy ---------- */
const WEEK = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const ymd = d => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
const today = () => ymd(new Date());
const toDate = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8) || 1);
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return ymd(d); };
const addMonths = (m, n) => ymd(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)).slice(0, 7);
const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
const dmy = s => +s.slice(8) + '/' + +s.slice(5, 7) + '/' + s.slice(0, 4);
function dayName(s) {
  const t = today(), name = s === t ? 'Hôm nay' : s === addDays(t, -1) ? 'Hôm qua' : WEEK[toDate(s).getDay()];
  return name + ', ' + (s.slice(0, 4) === t.slice(0, 4) ? dmy(s).slice(0, -5) : dmy(s));
}

/* ---------- Tiền ---------- */
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const brief = x => String(x < 10 ? Math.round(x * 10) / 10 : Math.round(x)).replace('.', ',');
const dong = n => fmt(n) + '\u00a0đ';          // số và chữ đ không bị tách xuống hàng
const short = n => n >= 999.5e6 ? brief(n / 1e9) + 'tỷ' : n >= 999.5e3 ? brief(n / 1e6) + 'tr' : brief(n / 1e3) + 'k';

const UNIT = 'tỷ|tỉ|ty|triệu|trieu|tr|nghìn|nghin|ngàn|ngan|k|n';
// "15k" → 15000 · "1tr2" → 1200000 · "25.000" → 25000 · "25" → 25000 (dưới 1000 thì hiểu là nghìn)
function parseMoney(text) {
  const s = text.normalize('NFC').toLowerCase().replace(/\s+/g, '').replace(/(đồng|vnđ|vnd|đ)$/, '');
  const num = t => /^\d+([.,]\d{1,2})?$/.test(t) ? +t.replace(',', '.') : +t.replace(/[.,]/g, '');
  const m = s.match(new RegExp('^(\\d[\\d.,]*)(' + UNIT + ')(\\d{1,3}|rưỡi|ruoi)?$'));
  if (m) {
    const unit = /^t[ỷỉy]/.test(m[2]) ? 1e9 : m[2][0] === 't' ? 1e6 : 1e3;
    const tail = m[3] ? +('0.' + (/\d/.test(m[3]) ? m[3] : 5)) : 0;
    return Math.round((num(m[1]) + tail) * unit);
  }
  if (!/^\d[\d.,]*$/.test(s)) return 0;
  const n = num(s);
  return Math.round(n < 1000 ? n * 1000 : n);
}
// Tách giá ghi kèm sau tên: "rau muống 15k" → { name: "rau muống", amount: 15000 }
function splitName(text) {
  const s = text.normalize('NFC').trim();
  const m = s.match(new RegExp('^(.*\\S)\\s+(\\d[\\d.,]*\\s*(?:' + UNIT + ')(?:\\d{1,3}|\\s*rưỡi|\\s*ruoi)?|\\d{1,3}(?:[.,]\\d{3})+|\\d{4,9})\\s*(?:đồng|vnđ|vnd|đ)?$', 'i'));
  const amount = m ? parseMoney(m[2]) : 0;
  return m && amount % 500 === 0 ? {name: m[1], amount} : {name: s, amount: 0};
}

/* ---------- Hạng mục chi tiêu: mã, tên, từ gợi ý ---------- */
const CATS = {
  cho: ['Đi chợ', 'thịt,cá,tôm,cua,mực,gà,vịt,trứng,rau,củ,quả,trái cây,hoa quả,gạo,đậu,đậu phụ,đậu hũ,nấm,hành,tỏi,ớt,gừng,chanh,cà chua,cà rốt,cà tím,khoai,bắp cải,dưa,bí,mướp,mắm,nước mắm,muối,đường,bột ngọt,mì chính,hạt nêm,dầu ăn,nước tương,xì dầu,gia vị,bơ,chuối,cam,xoài,táo,nho,ổi,bưởi,dưa hấu,sầu riêng,mì gói,mì tôm,miến,xương,sườn,giò,chả,sữa,sữa chua,sữa tươi,chợ,siêu thị,thực phẩm,bò,ba chỉ,ghẹ,ngao,nghêu,nếp,cải,xà lách,su hào,bầu,măng,giá đỗ,lạc,hạt tiêu,mít,nhãn,vải thiều,thanh long,phô mai,xúc xích,lạp xưởng,bột mì,bún tươi,bún khô,winmart,bách hóa xanh'],
  an: ['Ăn uống', 'cơm,phở,bún,hủ tiếu,mì quảng,bánh,bánh mì,xôi,cháo,kem,chè,trà,trà đá,trà sữa,cà phê,cafe,cf,bia,nước,nước ngọt,nước suối,nước mía,nước dừa,sinh tố,nhậu,lẩu,nướng,ăn,ăn sáng,ăn trưa,ăn tối,ăn vặt,gà rán,pizza,nhà hàng,quán,buffet,mì,gỏi,nem,chả giò,ốc,kẹo,rượu,bít tết,bò bít tết,sushi,kfc,highlands,trứng vịt lộn,hột vịt lộn,khoai tây chiên,thịt xiên,thịt nướng,thịt quay,heo quay,vịt quay,gà quay,gà nướng,cá nướng,mực nướng'],
  nha: ['Đồ dùng nhà', 'bột giặt,nước giặt,nước xả,xà phòng,xà bông,nước rửa chén,nước rửa bát,nước lau sàn,giấy,giấy vệ sinh,khăn giấy,khăn,bàn chải,kem đánh răng,dầu gội,sữa tắm,bóng đèn,pin,túi rác,chổi,nồi,chảo,chén,bát,đũa,ly,cốc,chăn,gối,thớt,dao,quạt,bếp,nước rửa,nước lau,nước tẩy,nước súc miệng,bàn,ghế,tủ,tủ lạnh,nệm,đệm,màn,rèm,ga giường,ổ cắm,máy,tivi,điều hòa,ấm siêu tốc,móc áo,sửa,thuốc diệt,thuốc muỗi,thuốc chuột'],
  xe: ['Đi lại', 'xăng,đổ xăng,xăng dầu,grab,taxi,xe,xe ôm,xe buýt,vé xe,gửi xe,giữ xe,rửa xe,sửa xe,vá xe,thay nhớt,thay dầu,nhớt,lốp,vỏ xe,vé tàu,vé máy bay,cầu đường,phí đường,be,gojek,xanh sm,bảo dưỡng'],
  hoadon: ['Hóa đơn', 'điện,tiền điện,tiền nước,internet,wifi,tiền mạng,truyền hình,gas,ga,tiền nhà,thuê nhà,tiền trọ,tiền phòng,nạp điện thoại,cước điện thoại,thẻ điện thoại,nạp thẻ,thẻ cào,4g,5g,chung cư,tiền rác,bảo hiểm,trả góp,phí quản lý'],
  mac: ['Quần áo', 'quần,áo,quần áo,giày,dép,váy,đầm,túi xách,balo,mũ,nón,tất,vớ,đồ lót,may đồ,giặt,giặt ủi,giặt là,thắt lưng,ví,đồ bộ,đồng hồ'],
  suc: ['Sức khỏe', 'thuốc,nhà thuốc,khám,khám bệnh,bác sĩ,nha sĩ,bệnh viện,xét nghiệm,khẩu trang,vitamin,gym,tập gym,cắt tóc,gội đầu,mỹ phẩm,son,kem chống nắng,sữa rửa mặt,kính,răng,nha khoa,tóc,làm móng,nail,spa,massage,kem dưỡng,sữa dưỡng,nước hoa,nước tẩy trang,nước muối,bông băng,băng vệ sinh'],
  con: ['Con cái', 'bỉm,tã,sữa bột,học phí,tiền học,học thêm,sách,vở,bút,đồ chơi,cặp sách,đồng phục,bán trú,tiền ăn bán trú'],
  vui: ['Giải trí', 'phim,xem phim,vé xem phim,karaoke,game,du lịch,khách sạn,netflix,spotify,youtube,truyện,vé số,đá bóng,bơi'],
  qua: ['Quà, hiếu hỉ', 'quà,hoa,sinh nhật,mừng cưới,đám cưới,cưới,phúng viếng,đám giỗ,đám ma,giỗ,lì xì,từ thiện,biếu,nhang,đồ cúng,vàng mã,quà sinh nhật,mừng'],
  khac: ['Khác', 'điện thoại,thuốc lá,sạc,ốp lưng,máy tính,sửa điện thoại'],
};
const WORDS = [];
for (const cat in CATS) CATS[cat][1].split(',').forEach(w => WORDS.push({w, bare: plain(w), cat}));
WORDS.sort((a, b) => b.w.length - a.w.length);

/* ---------- Nơi lưu ----------
 * local: phần nằm trên máy này, trong localStorage của trình duyệt.
 * base:  phần trên máy chủ, chỉ có khi mở sổ trong Claude.
 * Cái người dùng thấy = base, rồi đè local lên trên. Đặt ở trang web riêng thì base luôn trống.
 */
const PRE = 'so-chi-tieu.', cloud = !!(window.claude && window.claude.use);
// Trong ứng dụng Android, phần vỏ viết bằng Java đưa sẵn cho trang đối tượng "may": kho lưu của máy, chọn, lưu và gửi tệp, chép chữ
const may = window.may || null;
let ls = null;
try {
  ls = !may ? window.localStorage : {
    getItem: k => may.lay(k) || null,
    setItem: (k, v) => { if (!may.ghi(k, v)) throw new Error('Máy không ghi được'); },
    removeItem: k => may.xoa(k),
  };
  ls.setItem(PRE + 'thu', '1'); ls.removeItem(PRE + 'thu');
} catch (e) { ls = null; }

let who = '';            // mở trong Claude thì mỗi tài khoản một ngăn riêng trên máy
let base = {}, views = {}, lists = {}, memo = null, full = false;
let local = readLocal();

function readLocal() {
  const out = {}, head = PRE + who + 'doc.';
  if (ls) (may ? JSON.parse(may.ten()) : Object.keys(ls)).forEach(k => {
    if (k.indexOf(head) === 0) try { out[k.slice(head.length)] = JSON.parse(ls.getItem(k)); } catch (e) { /* bỏ qua mục hỏng */ }
  });
  return out;
}
function keep(name) {
  if (local[name] && empty(local[name])) delete local[name];
  if (!ls) return;
  try {
    const k = PRE + who + 'doc.' + name;
    if (local[name]) ls.setItem(k, JSON.stringify(local[name])); else ls.removeItem(k);
    full = false;
  } catch (e) { full = true; }
}
function merge(to, from) {
  for (const k in from) to[k] = isObj(from[k]) ? merge(isObj(to[k]) ? to[k] : {}, from[k]) : from[k];
  return to;
}
const doc = name => views[name] || (views[name] = merge(merge({}, base[name] || {}), local[name] || {}));
const forget = name => { delete views[name]; delete lists[name]; memo = null; };

// Mọi thay đổi đều đi qua đây: patch là phần cần sửa, giá trị null nghĩa là xóa
function change(name, patch) {
  if (!cloud && ls && !full) reread(name);       // cửa sổ khác có thể vừa ghi vào cùng sổ này
  const d = local[name] = merge(local[name] || {}, patch);
  if (!cloud) {
    ['items', 'gone', 'same', 'kept'].forEach(k => {
      for (const id in d[k]) if (d[k][id] === null) delete d[k][id];
      if (k !== 'items' && d[k] && empty(d[k])) delete d[k];
    });
  }
  keep(name); forget(name); pushAll();
}
function reread(name) {
  let d = null;
  try { d = JSON.parse(ls.getItem(PRE + who + 'doc.' + name)); } catch (e) { return; }
  if (isObj(d)) local[name] = d; else delete local[name];
}
if (!cloud) window.addEventListener('storage', e => {
  const head = PRE + who + 'doc.';
  if (!ls || (e.key && e.key.indexOf(head) !== 0)) return;
  if (e.key) { reread(e.key.slice(head.length)); forget(e.key.slice(head.length)); } else { local = readLocal(); views = {}; lists = {}; memo = null; }
  render();
});

/* Gửi lên máy chủ khi mở trong Claude */
let col = null, sync = cloud ? 'wait' : 'off', busy = false, timer = 0;

async function connect() {
  timer = setTimeout(() => { if (sync !== 'on') { sync = 'slow'; render(); } }, 10000);
  let db = null, uid = null;
  try {
    const got = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    db = got[0]; uid = got[1] && await got[1].id();
  } catch (e) { /* coi như không có */ }
  if (!db || !uid) { clearTimeout(timer); sync = 'none'; render(); return; }
  // Khoản ghi trước khi nối được thì chuyển sang ngăn của tài khoản này
  const early = local;
  who = uid + '.'; local = readLocal(); views = {}; lists = {}; memo = null;
  Object.keys(early).forEach(n => {
    local[n] = merge(local[n] || {}, early[n]); keep(n);
    if (ls && !full) ls.removeItem(PRE + 'doc.' + n);
  });
  col = db.collection('data/users/' + uid);
  listen();
}
const listen = () => { if (col) col.onSnapshot(take, lost); };
function take(snap) {
  const live = !snap.metadata.fromCache, ids = {};
  snap.docs.forEach(d => { ids[d.id] = 1; base[d.id] = d.data(); });
  if (live) {
    Object.keys(base).forEach(n => { if (!ids[n]) delete base[n]; });
    clearTimeout(timer); sync = 'on';
  }
  views = {}; lists = {}; memo = null;
  render(); pushAll();
}
function lost(e) {
  clearTimeout(timer);
  if (e && e.code === 'unavailable') { sync = 'slow'; setTimeout(listen, 15000); } else { sync = 'lost'; col = null; }
  render();
}
// Gửi lần lượt từng tài liệu; phần nào gửi xong mới xóa khỏi máy
async function pushAll() {
  if (busy) return;
  busy = true;
  let name;
  while (col && (name = Object.keys(local)[0])) {
    const sent = JSON.parse(JSON.stringify(local[name]));
    try { await send(name, sent); } catch (e) {
      const c = String(e && e.code);
      sync = c === 'quota_exceeded' ? 'quota' : c === 'invalid_argument' ? 'view' : /revoked|granted|capability/.test(c) ? 'lost' : 'slow';
      if (sync === 'lost') col = null;
      render(); break;
    }
    base[name] = merge(merge({}, base[name] || {}), sent);
    settle(local[name], sent); keep(name); forget(name);
    if (sync === 'slow' || sync === 'quota') { sync = 'on'; render(); }
  }
  busy = false;
}
async function send(name, data) {
  const ref = col.doc(name);
  try { await ref.update(data); } catch (e) {
    if (!e || e.code !== 'invalid_argument') throw e;
    const now = await ref.get();                       // chưa có tài liệu này thì tạo mới
    if (now.exists || now.metadata.fromCache) throw e;
    await ref.set(data);
  }
}
function settle(to, sent) {
  for (const k in sent) {
    if (isObj(sent[k]) && isObj(to[k])) { settle(to[k], sent[k]); if (empty(to[k])) delete to[k]; }
    else if (to[k] === sent[k]) delete to[k];
  }
}

/* ---------- Đọc sổ ---------- */
const newest = (a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : (b.at || 0) - (a.at || 0);
const good = x => isObj(x) && x.amount > 0 && typeof x.name === 'string' && /^\d{4}-\d\d-\d\d$/.test(x.date);
function itemsIn(m) {
  const n = 'thang-' + m, all = doc(n).items || {};
  return lists[n] || (lists[n] = Object.keys(all).filter(id => good(all[id])).map(id => Object.assign({id}, all[id])).sort(newest));
}
const months = () => Object.keys(Object.assign({}, base, local)).filter(n => /^thang-\d{4}-\d\d$/.test(n)).map(n => n.slice(6)).sort().reverse();
const everything = () => [].concat.apply([], months().map(itemsIn));
function perDay(m) { const t = {}; itemsIn(m).forEach(x => { t[x.date] = (t[x.date] || 0) + x.amount; }); return t; }
// Mốc tô màu ô ngày: ngày chi nhiều hơn 9 phần 10 số ngày khác thì sáng nhất
function busyDay(m) { const v = Object.values(perDay(m)).sort((a, b) => a - b); return v[Math.floor((v.length - 1) * .9)] || 1; }

function groups() {
  const mine = doc('cai-dat').cats || {}, own = Object.keys(mine).filter(id => !CATS[id] && isObj(mine[id]) && mine[id].name);
  const one = id => ({id, name: String((mine[id] && mine[id].name) || CATS[id][0]), off: !!(mine[id] && mine[id].off), icon: CATS[id] ? id : 'khac'});
  return Object.keys(CATS).slice(0, -1).concat(own, 'khac').map(one);
}
const group = id => { const all = groups(); return all.find(g => g.id === id) || all[all.length - 1]; };      // mục lạ thì tính vào "Khác"

// Nhớ món đã mua: tên không dấu → lần mua gần nhất và số lần mua
function past() {
  if (memo) return memo;
  memo = new Map();
  everything().forEach(x => {
    const key = plain(x.name), o = memo.get(key);
    if (o) o.times++; else memo.set(key, Object.assign({key, times: 1}, x));
  });
  return memo;
}
/* Hai người cùng ghi một lần chi thì thành hai khoản có mã khác nhau, máy không thể biết chắc.
 * Cùng ngày, cùng số tiền mà do hai người ghi thì chỉ nghi là trùng và hỏi, không tự xóa.
 * Đã trả lời "không trùng" thì kept giữ số tiền lúc đó, nên sau này sửa sang số tiền khác vẫn được hỏi lại. */
const kept = x => (doc('thang-' + x.date.slice(0, 7)).kept || {})[x.id] === x.amount;
function twins() {
  const m = past(), box = new Map();
  if (m.twins) return m.twins;
  everything().forEach(x => { const k = x.date + ' ' + x.amount, g = box.get(k); if (g) g.push(x); else box.set(k, [x]); });
  return m.twins = Array.from(box.values()).filter(g => g.some(x => (x.by || '') !== (g[0].by || '')) && !g.every(kept));
}
// Tiếng Việt để từ chính lên trước (bún chả, cơm sườn), nên lấy từ gợi ý đứng sớm nhất trong tên.
// Cùng một chỗ thì từ dài thắng (sữa bột, không phải sữa), vì WORDS đã xếp dài trước ngắn sau.
function guess(name) {
  const old = past().get(plain(name));
  if (old) return old.cat;
  const typed = ' ' + name.normalize('NFC').toLowerCase().replace(/[^\p{L}\d]+/gu, ' ').trim() + ' ', bare = ' ' + plain(name) + ' ';
  let at = Infinity, cat = 'khac';
  const look = (text, key, min) => WORDS.forEach(o => {
    const i = o.bare.split(' ').length < min ? -1 : text.indexOf(' ' + o[key] + ' ');
    if (i >= 0 && i < at) { at = i; cat = o.cat; }
  });
  if (typed === bare) look(bare, 'bare', 1);          // gõ không dấu
  else look(typed, 'w', 1);
  if (at === Infinity) look(bare, 'bare', 2);         // đặt dấu kiểu khác: "điều hoà" cũng là "điều hòa"
  return cat;
}

/* ---------- Ghi sổ ---------- */
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
// Sửa và xóa đều đóng dấu thời gian, để khi hai người gộp sổ thì biết bên nào mới hơn
const when = x => (x && (x.up || x.at)) || 0;
function saveItem(x, oldDate) {
  const n = 'thang-' + x.date.slice(0, 7), o = oldDate ? 'thang-' + oldDate.slice(0, 7) : n, id = x.id;
  const gone = (doc(n).gone || {})[id] || 0, last = Math.max(gone, when((doc(n).items || {})[id]), when((doc(o).items || {})[id]));
  const item = {date: x.date, name: x.name, amount: x.amount, cat: x.cat, at: x.at};
  if (x.by) item.by = x.by;
  if (last) item.up = Math.max(Date.now(), last + 1);
  change(n, Object.assign({items: {[id]: item}}, gone && {gone: {[id]: null}, same: {[id]: null}}));
  if (o !== n) change(o, {items: {[id]: null}});
}
function dropItem(x) {
  // Khoản giống nó của người kia vẫn còn thì nhớ là xóa vì trùng: bỏ khoản này để giữ khoản kia
  const g = twins().find(g => g.some(y => y.id === x.id)), y = g && g.find(y => (y.by || '') !== (x.by || ''));
  change('thang-' + x.date.slice(0, 7), Object.assign({items: {[x.id]: null}, gone: {[x.id]: Math.max(Date.now(), when(x) + 1)}}, y && {same: {[x.id]: y.id}}));
}

/* ---------- Gộp sổ của hai người ----------
 * Mỗi khoản có mã riêng, nên nhận cùng một tệp nhiều lần cũng không bị lặp.
 * Cùng một khoản mà hai bên khác nhau thì lấy bên sửa sau; bên nào xóa sau cùng thì khoản đó bị xóa ở cả hai.
 * Hai bên sửa đúng cùng một lúc thì so nội dung, miễn là máy nào tính cũng ra cùng một bên.
 * own = true khi tệp là bản sao của chính mình: khoản đã lỡ xóa thì lấy lại.
 * Hàm chỉ tính ra phần cần sửa (patch), không tự ghi vào kho. */
function combine(mine, theirs, own, from, me) {
  const index = docs => {
    const live = {}, dead = {};
    for (const n in docs) {
      const items = docs[n].items || {}, gone = docs[n].gone || {}, same = docs[n].same || {};
      for (const id in items) if (items[id] && !(live[id] && when(live[id].x) >= when(items[id]))) live[id] = {n, x: items[id]};
      for (const id in gone) if (gone[id] > (dead[id] ? dead[id].t : 0)) dead[id] = {n, t: gone[id], same: same[id] || ''};
    }
    for (const id in dead) if (live[id]) { if (dead[id].t > when(live[id].x)) delete live[id]; else delete dead[id]; }
    return {live, dead};
  };
  const a = index(mine), b = index(theirs), patch = {}, r = {patch, ids: [], added: 0, fixed: 0, removed: 0};
  const told = x => [x.date, x.name, x.amount, x.cat].join('\n'), newer = (x, y) => when(x) === when(y) ? told(x) > told(y) : when(x) > when(y);
  const set = (n, kind, id, v) => { const d = patch[n] || (patch[n] = {}); (d[kind] || (d[kind] = {}))[id] = v; };
  // Hai người cùng thấy một cặp trùng mà mỗi người xóa một bên: gộp thẳng thì mất cả hai, nên giữ lại một, theo người xóa sau.
  // Bên nào tính cũng ra cùng một khoản, vì chỉ dựa vào hai lúc xóa. x là khoản của mình, y là khoản của người kia.
  const root = (side, id) => { let k = side.dead[id].same; for (let i = 0; i < 9 && side.dead[k] && side.dead[k].same; i++) k = side.dead[k].same; return k; };
  if (!own) Object.keys(a.dead).map(id => [root(a, id), id]).concat(Object.keys(b.dead).map(id => [id, root(b, id)])).forEach(([x, y]) => {
    const p = a.live[x], q = b.live[y], cutX = b.dead[x], cutY = a.dead[y];
    if (!p || !q || !cutX || !cutY || when(p.x) >= cutX.t || when(q.x) >= cutY.t) return;
    if (cutY.t > cutX.t || (cutY.t === cutX.t && x < y)) {
      p.x = Object.assign({}, p.x, {up: cutX.t + 1}); set(p.n, 'items', x, p.x); delete b.dead[x];
    } else { q.x = Object.assign({}, q.x, {up: cutY.t + 1}); cutX.same = y; }
  });
  for (const id in b.live) {
    const {n, x} = b.live[id], old = a.live[id], cut = a.dead[id];
    if (old ? !newer(x, old.x) : cut && !own && when(x) < cut.t) continue;
    const item = Object.assign({}, x), by = x.by || (own ? '' : from);
    if (by && by !== me) item.by = by; else delete item.by;
    if (cut) { set(cut.n, 'gone', id, null); set(cut.n, 'same', id, null); if (when(x) <= cut.t) item.up = Math.max(Date.now(), cut.t + 1); }
    if (old && old.n !== n) set(old.n, 'items', id, null);
    set(n, 'items', id, item);
    a.live[id] = {n, x: item};
    if (!old) r.added++; else if (told(old.x) !== told(x)) r.fixed++; else continue;
    r.ids.push(id);
  }
  if (!own) for (const id in b.dead) {
    const {n, t} = b.dead[id], old = a.live[id], cut = a.dead[id];
    if (old ? t <= when(old.x) : cut && cut.t >= t) continue;
    if (old) { set(old.n, 'items', id, null); delete a.live[id]; r.removed++; }
    set(old ? old.n : n, 'gone', id, t);
    if (b.dead[id].same) set(old ? old.n : n, 'same', id, b.dead[id].same);
  }
  // Người kia đã trả lời "không trùng" thì khỏi hỏi lại ở đây, miễn là số tiền vẫn như lúc trả lời
  for (const n in theirs) {
    const had = (mine[n] || {}).kept || {}, got = theirs[n].kept || {};
    for (const id in got) { const l = a.live[id]; if (l && l.n === n && l.x.amount === got[id] && had[id] !== got[id]) set(n, 'kept', id, got[id]); }
  }
  return r;
}
const okId = id => typeof id === 'string' && /^[a-z0-9]{4,40}$/.test(id) && id !== 'constructor';
// Tệp do người khác gửi: chỉ giữ những phần đúng kiểu
function readBook(from) {
  const docs = {};
  Object.keys(from).filter(n => /^thang-\d{4}-\d\d$/.test(n) && isObj(from[n])).forEach(n => {
    const src = from[n], d = docs[n] = {items: {}, gone: {}, same: {}, kept: {}};
    if (isObj(src.items)) Object.keys(src.items).forEach(id => {
      const x = src.items[id];
      if (!okId(id) || !good(x) || x.amount > 1e12 || x.date.slice(0, 7) !== n.slice(6) || ymd(toDate(x.date)) !== x.date) return;
      const y = d.items[id] = {date: x.date, name: x.name.slice(0, 80), amount: Math.round(x.amount), cat: String(x.cat).slice(0, 40), at: +x.at || 0};
      if (+x.up > 0) y.up = +x.up;
      if (okId(x.by)) y.by = x.by;
    });
    if (isObj(src.gone)) Object.keys(src.gone).forEach(id => { if (okId(id) && +src.gone[id] > 0) d.gone[id] = +src.gone[id]; });
    if (isObj(src.same)) Object.keys(src.same).forEach(id => { if (okId(id) && okId(src.same[id])) d.same[id] = src.same[id]; });
    if (isObj(src.kept)) Object.keys(src.kept).forEach(id => { if (okId(id) && +src.kept[id] > 0) d.kept[id] = +src.kept[id]; });
  });
  return docs;
}
const person = (id, unnamed) => { const p = (doc('cai-dat').people || {})[id]; return (p && p.name) || unnamed || 'người kia'; };

/* ---------- Trạng thái màn hình ---------- */
const S = {tab: 'day', date: today(), month: today().slice(0, 7), q: '', find: false, range: '1', from: '', to: '', by: 'nhom', picks: [], top: 10, limit: 200};
const F = {cat: 'cho', picked: false, auto: false, taps: [], edit: null, back: null, err: ''};
let now = today();

function state() {
  return {on: now, S: Object.assign({}, S), F: Object.assign({}, F), name: $('name').value, money: $('money').value, day: $('date').value};
}
function saveDraft() { if (ls) try { ls.setItem(PRE + 'nhap', JSON.stringify(state())); } catch (e) { /* không sao */ } }
function restore(d, whole) {
  if (!d || !d.F || d.on !== now) return;
  if (whole) { Object.assign(S, d.S); S.find = S.find || !!S.q; }
  Object.assign(F, d.F);
  if (F.edit) { S.tab = 'day'; S.date = F.edit.date; }
  $('name').value = d.name || ''; $('money').value = d.money || ''; $('date').value = d.day || '';
}
// Sổ có thể mở qua nửa đêm: sang ngày mới thì "hôm nay" phải đổi theo
function tick() {
  const t = today();
  if (t === now) return;
  if (S.date === now) S.date = t;
  if (S.month === now.slice(0, 7)) S.month = t.slice(0, 7);
  now = t; render();
}

/* ---------- Vẽ màn hình ---------- */
function render() {
  ['day', 'month', 'find', 'set'].forEach(t => { $('t-' + t).hidden = t !== S.tab; });
  document.querySelectorAll('nav button').forEach(b => {
    if (b.dataset.tab === S.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  lift(0);
  ({day: drawDay, month: drawMonth, find: drawFind, set: drawSet})[S.tab]();
  drawNote();
  if (!$('dup').hidden) drawTwins();
}
const lift = px => $('toast').style.setProperty('--len', px + 'px');        // nâng thông báo lên để không che thanh tổng của các mục đang chọn
// Máy để chữ to thì cả ứng dụng to theo, trừ những chỗ hẹp (tờ tiền, ô ngày, thanh dưới): ở đó chữ chỉ to đến mức còn vừa ô
function fit() {
  const z = $('que').offsetHeight / 100 || 1, w = (innerWidth < 760 ? innerWidth : innerWidth / 2) / 360;
  for (const [k, v] of [['--z', z], ['--hep', Math.min(1, 1.1 * w / z)], ['--vua', Math.min(1, 1.3 * w / z)]]) document.documentElement.style.setProperty(k, v.toFixed(3));
  document.documentElement.classList.toggle('to', z / w >= 1.45);
}
function figure(id, n) {
  const t = fmt(n);
  $(id).textContent = t; $(id).parentNode.style.setProperty('--n', t.length * .52);     // số dài thì chữ nhỏ lại cho vừa màn hình
}
const dot = cat => `<span class="dot">${icon(group(cat).icon)}</span>`;
// Hạng mục và giờ ghi; khoản ghi bù cho ngày khác thì không có giờ
function kind(x) {
  const d = new Date(x.at);
  return esc(group(x.cat).name) + (x.at && ymd(d) === x.date ? ', ' + two(d.getHours()) + ':' + two(d.getMinutes()) : '');
}
function row(x) {
  return `<button type="button" class="row" data-id="${esc(x.id)}" data-date="${x.date}"><span class="g">${dot(x.cat)}<span class="what"><b>${esc(x.name)}</b><small>${kind(x)}${x.by ? ', ' + esc(person(x.by)) : ''}</small></span><span class="much">${fmt(x.amount)}</span></span></button>`;
}
// Một thanh của biểu đồ: dài ngắn theo số tiền so với mục nhiều nhất (max), phần trăm tính trên tổng (all)
const share = (part, all) => part ? (Math.round(part / all * 100) || '<1') + '%' : '0%';
function bar(r, max, all) {
  const tag = r.mark ? 'div' : 'button type="button"';          // r.mark: thanh của một người, chỉ để xem
  return `<${tag} class="rank" data-key="${esc(r.key || '')}"><span class="g"><span class="dot">${r.mark ? esc(r.mark) : icon(r.icon) + icon('check')}</span><b>${esc(r.name)}${r.times > 1 ? ` <em>×${r.times}</em>` : ''}</b><span class="much">${fmt(r.amount)}</span><span class="bar"><i style="--w:${max ? (r.amount / max).toFixed(4) : 0}"></i><small>${esc(share(r.amount, all))}</small></span></span></${tag.split(' ')[0]}>`;
}
const HEADS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(t => `<i>${t}</i>`).join('');
function cell(date, amount, top, on) {
  const lv = amount ? Math.min(5, 1 + Math.floor(amount / top * 4)) : 0;
  return `<button type="button" class="cell l${lv}${date === now ? ' now' : ''}" data-date="${date}"${on ? ' aria-current="date"' : ''}${date > now ? ' disabled' : ''} aria-label="${dayName(date)}: ${amount ? fmt(amount) + ' đồng' : 'chưa ghi gì'}"><b>${+date.slice(8)}</b><span>${amount ? short(amount) : ''}</span></button>`;
}

function drawDay() {
  const m = S.date.slice(0, 7), list = itemsIn(m).filter(x => x.date === S.date), spent = sum(itemsIn(m)), budget = doc('cai-dat').budget || 0;
  $('day-label').textContent = dayName(S.date);
  $('jump').value = S.date; $('jump').max = $('date').max = now;
  $('next').disabled = S.date >= now;
  figure('day-sum', sum(list));
  const mName = m === now.slice(0, 7) ? 'Tháng này' : `Tháng ${+m.slice(5)}:`, left = budget - spent;
  put($('day-sub'), `${mName} <strong>${dong(spent)}</strong>` + (!budget ? '' : left >= 0 ? `, còn <strong>${dong(left)}</strong>` : ` <span class="over">Vượt mức ${dong(-left)}</span>`));
  const mon = addDays(S.date, -((toDate(S.date).getDay() + 6) % 7)), top = busyDay(m);
  put($('week'), HEADS + [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(mon, i); return cell(d, perDay(d.slice(0, 7))[d], top, d === S.date); }).join(''));
  $('list-h').textContent = list.length ? list.length + ' khoản đã ghi' : S.date === now ? 'Hôm nay chưa ghi khoản nào' : 'Ngày này chưa ghi khoản nào';
  put($('list'), list.map(row).join('') || (sync === 'wait' ? '<p class="empty">Đang mở sổ…</p>' : everything().length ? '' : '<p class="empty">Gõ tên món, chạm các tờ tiền đã trả rồi bấm Ghi. Chạm vào một khoản đã ghi để sửa hoặc xóa.</p>'));
  drawForm();
}
function drawForm() {
  const e = F.edit;
  $('form-h').hidden = !e && S.date === now;
  $('form-h').textContent = e ? 'Sửa khoản đã ghi' : 'Ghi cho ' + lower(dayName(S.date));
  $('save').textContent = e ? 'Lưu' : 'Ghi';
  $('edit').hidden = !e;
  $('less').hidden = !$('money').value;
  $('money').style.setProperty('--dai', Math.min(1, 8.7 / ($('money').value.length || 1)).toFixed(2));      // số dài thì chữ nhỏ lại
  put($('cat'), groups().filter(g => !g.off || g.id === F.cat).map(g => `<option value="${esc(g.id)}">${esc(g.name)}</option>`).join(''));
  $('cat').value = F.cat;
  put($('cat-i'), `<use href="#i-${group(F.cat).icon}"/>`);
  document.querySelectorAll('.bill').forEach(b => {
    const n = F.taps.filter(v => v === +b.dataset.v).length;
    b.lastChild.hidden = !n; b.lastChild.textContent = n;
  });
  // Món hay mua: chạm để điền lại. Đang gõ thì lọc theo chữ đã gõ.
  const typed = plain(splitName($('name').value).name), all = Array.from(past().values());
  const hits = all.filter(o => typed ? (' ' + o.key).includes(' ' + typed) : o.date >= addDays(now, -90)).sort((a, b) => b.times - a.times || newest(a, b));
  $('again').hidden = !!e || !all.length;
  put($('again'), hits.slice(0, 12).map(o => `<button type="button" data-key="${esc(o.key)}"><span>${esc(o.name)} <b>${short(o.amount)}</b></span></button>`).join('') || '<p>Món này chưa mua lần nào.</p>');
  // Dòng nhắc dưới ô số tiền
  const v = $('money').value, n = parseMoney(v), old = !n && typed && past().get(typed);
  $('hint').className = F.err ? 'err' : '';
  put($('hint'), F.err || (n ? (v === fmt(n) ? '' : `= ${dong(n)}`) : old ? `Lần trước ${dong(old.amount)}, ${lower(dayName(old.date))}. <button type="button" id="same">Lấy giá này</button>` : 'Chạm tờ tiền để cộng, hoặc gõ 25 là 25.000'));
}

function drawMonth() {
  const m = S.month, cur = m === now.slice(0, 7), list = itemsIn(m), total = sum(list), budget = doc('cai-dat').budget || 0;
  $('m-label').textContent = 'Tháng ' + +m.slice(5) + '/' + m.slice(0, 4);
  $('m-next').disabled = cur;
  figure('m-sum', total);
  // So với tháng trước; tháng đang chạy thì chỉ so đến cùng ngày
  const p = addMonths(m, -1), day = +now.slice(8), old = itemsIn(p), gap = total - sum(cur ? old.filter(x => +x.date.slice(8) <= day) : old);
  const that = (cur ? 'cùng kỳ ' : '') + 'tháng ' + +p.slice(5);
  put($('m-sub'), !list.length ? 'Chưa ghi khoản nào' : !old.length ? list.length + ' khoản' : gap ? `${gap > 0 ? 'Nhiều hơn' : 'Ít hơn'} <strong>${dong(Math.abs(gap))}</strong> so với ${that}` : 'Bằng ' + that);
  $('m-meter').hidden = !budget;
  if (budget) {
    const part = total / budget, left = budget - total, dim = daysIn(m), rest = dim - day, pct = Math.round(part * 100) + '%', at = day / dim * 100;
    const words = left < 0 ? `Mức chi ${dong(budget)}. <span class="over">Vượt ${dong(-left)}</span>`
      : `Đã tiêu ${pct} của mức ${dong(budget)}, còn <strong>${dong(left)}</strong>` + (cur && rest ? ` cho ${rest} ngày tới, mỗi ngày khoảng <strong>${dong(Math.floor(left / rest / 1000) * 1000)}</strong>.` : '.');
    put($('m-meter'), `<div class="meter${left < 0 ? ' full' : ''}" role="img" aria-label="Đã tiêu ${pct} mức chi tháng"><u style="width:${Math.min(100, part * 100)}%"></u>${cur ? `<s style="left:${at}%"></s><em style="left:${Math.min(90, Math.max(10, at))}%">hôm nay</em>` : ''}</div><p class="sub">${words}</p>`);
  }
  const per = perDay(m), top = busyDay(m), lead = (toDate(m + '-01').getDay() + 6) % 7;
  let days = '';
  for (let d = 1; d <= daysIn(m); d++) { const s = m + '-' + two(d); days += cell(s, per[s], top); }
  put($('cal'), HEADS + '<i></i>'.repeat(lead) + days);

  const by = {}, each = {};
  list.forEach(x => { const g = group(x.cat).id, w = x.by || ''; by[g] = (by[g] || 0) + x.amount; each[w] = (each[w] || 0) + x.amount; });
  const rank = o => Object.keys(o).sort((a, b) => o[b] - o[a]), cats = rank(by), folk = rank(each);
  put($('rank'), cats.map(id => bar({key: id, name: group(id).name, icon: group(id).icon, amount: by[id]}, by[cats[0]], total)).join('')
    || '<p class="empty">Ghi vài khoản mua là chỗ này cho biết tiền vào mục nào nhiều nhất.</p>');
  $('who-box').hidden = folk.length < 2;           // chỉ hiện khi tháng này có khoản của cả hai người
  put($('who'), folk.map(id => { const t = id ? person(id, 'Người kia') : 'Bạn'; return bar({name: t, mark: upper(t.trim()).charAt(0), amount: each[id]}, each[folk[0]], total); }).join(''));
  $('big-box').hidden = list.length < 2;
  put($('big'), list.slice().sort((a, b) => b.amount - a.amount).slice(0, 5).map(row).join(''));
}

/* ---------- Tổng kết: chọn khoảng ngày, xem biểu đồ, chọn mục để cộng ---------- */
// Khoảng đang xem, tính cả hai ngày đầu và cuối. open: khoảng kéo dài đến nay.
function span() {
  const r = S.range, m = now.slice(0, 7), open = from => ({from, to: now, open: true});
  if (r === 'chon') return {from: S.from, to: S.to};
  if (/^\d{4}-\d\d$/.test(r)) return {from: r + '-01', to: r + '-' + two(daysIn(r))};
  if (r === 'tuan') return open(addDays(now, -((toDate(now).getDay() + 6) % 7)));
  if (r === '3') return open(addMonths(m, -2) + '-01');
  if (r === 'nam') return open(m.slice(0, 4) + '-01-01');
  if (r === 'all') { const all = everything(), first = all.length ? all[all.length - 1].date : now; return open(first < now ? first : now); }
  return open(m + '-01');
}
// Tên không dấu của món, nhớ lại để không phải tính nhiều lần
const flats = new Map();
const flat = name => { if (!flats.has(name)) flats.set(name, plain(name)); return flats.get(name); };
/* Cộng tiền trong khoảng đang xem:
 *   list   các khoản trong khoảng (khớp chữ đang tìm)
 *   rows   các thanh của biểu đồ, nhiều tiền đứng trước: {key, name, icon, amount, times: số lần mua nếu xem theo món}
 *   hits   các khoản của những mục đang chọn; chưa chọn mục nào thì là tất cả */
function tally() {
  const p = span(), q = plain(S.q), mon = S.by === 'mon', all = Object.create(null), by = Object.create(null);
  groups().forEach(g => { all[g.id] = g; });
  const cat = x => all[x.cat] ? x.cat : 'khac', key = x => mon ? flat(x.name) || x.name : cat(x);
  const list = [].concat.apply([], months().filter(m => m >= p.from.slice(0, 7) && (p.open || m <= p.to.slice(0, 7))).map(itemsIn))
    .filter(x => x.date >= p.from && (p.open || x.date <= p.to) && (!q || (' ' + flat(x.name)).includes(' ' + q)));
  list.forEach(x => {
    const k = key(x), r = by[k] || (by[k] = {key: k, name: mon ? x.name : all[k].name, icon: all[cat(x)].icon, amount: 0});
    r.amount += x.amount; if (mon) r.times = (r.times || 0) + 1;
  });
  // Mục đang chọn mà khoảng này không chi thì vẫn hiện, để còn bỏ chọn được
  S.picks = S.picks.filter(k => {
    const g = mon ? past().get(k) : all[k];
    if (!by[k] && g) by[k] = {key: k, name: g.name, icon: mon ? group(g.cat).icon : g.icon, amount: 0};
    return by[k];
  });
  const rows = Object.keys(by).map(k => by[k]).sort((a, b) => b.amount - a.amount);
  return Object.assign(p, {list, rows, total: sum(list), picked: S.picks.map(k => by[k].name), hits: S.picks.length ? list.filter(x => S.picks.includes(key(x))) : list});
}
function drawFind() {
  const t = tally(), got = sum(t.hits), n = S.picks.length, q = S.q.trim(), m = now.slice(0, 7), last = addMonths(m, -1), mon = S.by === 'mon';
  const days = Math.round((toDate(t.to) - toDate(t.from)) / 864e5) + 1, near = v => dong(Math.round(v / 1000) * 1000 || v);
  // Khoảng thời gian
  const opt = (v, name) => `<option value="${v}">${name}</option>`, old = months().filter(k => k < last && (itemsIn(k).length || k === S.range));
  if (/^\d{4}-/.test(S.range) && S.range < last && !old.includes(S.range)) old.push(S.range), old.sort().reverse();
  put($('q-range'), opt('1', 'Tháng này') + opt(last, 'Tháng trước') + opt('tuan', 'Tuần này') + opt('3', '3 tháng nay') + opt('nam', 'Năm nay') + opt('all', 'Từ trước đến nay') + opt('chon', 'Tự chọn ngày')
    + (old.length ? `<optgroup label="Tháng khác">${old.map(k => opt(k, `Tháng ${+k.slice(5)}/${k.slice(0, 4)}`)).join('')}</optgroup>` : ''));
  $('q-range').value = S.range;
  ['from', 'to'].forEach(k => { $('q-' + k).max = now; $('q-' + k).value = t[k]; $('q-' + k + '-t').textContent = dmy(t[k]); });
  $('q-box').hidden = !S.find;
  $('q-open').setAttribute('aria-expanded', S.find);
  // Tổng tiền
  const what = n > 2 ? n + (mon ? ' món' : ' hạng mục') : t.picked.join(' và ');
  figure('q-sum', got);
  $('q-sub').textContent = !t.list.length ? 'Không có khoản nào'
    : n ? `${what}: ${t.hits.length} khoản, bằng ${share(got, t.total)} của ${dong(t.total)}`
    : t.list.length + ' khoản' + (q ? t.list.length > 1 ? `, trung bình mỗi khoản ${near(got / t.list.length)}` : '' : days > 1 ? `, trung bình mỗi ngày ${near(got / days)}` : '');
  // Biểu đồ. Chọn hay bỏ chọn chỉ đổi màu thanh, không vẽ lại.
  const real = t.rows.filter(r => r.amount), top = real[0], low = real[real.length - 1];
  document.querySelectorAll('#q-by button').forEach(b => b.setAttribute('aria-pressed', b.dataset.by === S.by));
  put($('q-most'), real.length > 1 ? `Nhiều nhất là <b>${esc(top.name)}</b>, ít nhất là <b>${esc(low.name)}</b>. Chạm vào một hay nhiều ${mon ? 'món' : 'mục'} để cộng riêng.` : '');
  const shown = t.rows.filter((r, i) => !mon || i < S.top || S.picks.includes(r.key)), rest = t.rows.length - shown.length;
  put($('chart'), shown.map(r => bar(r, top && top.amount, t.total)).join('')
    + (rest ? `<button type="button" class="more">Xem thêm ${Math.min(20, rest)} món</button>` : '')
    || `<p class="empty">${q ? `Không thấy món nào khớp “${esc(q)}” trong khoảng này.` : 'Chưa có khoản nào trong khoảng này.'}</p>` + (S.range !== 'all' && everything().length ? `<button type="button" class="more" data-all>${q ? 'Tìm trong cả sổ' : 'Xem cả sổ'}</button>` : ''));
  $('chart').classList.toggle('some', n > 0);
  $('chart').querySelectorAll('.rank').forEach(b => b.setAttribute('aria-pressed', S.picks.includes(b.dataset.key)));
  const idle = mon || q || !t.list.length ? [] : groups().filter(g => !g.off && g.id !== 'khac' && !t.rows.some(r => r.key === g.id));
  $('q-none').textContent = idle.length ? 'Chưa chi: ' + idle.map(g => g.name).join(' · ') : '';
  $('b-copy').hidden = $('found-box').hidden = !t.list.length;
  $('pick').hidden = !n;
  $('pick-sum').textContent = dong(got); $('pick-what').textContent = (n > 2 ? n + (mon ? ' món: ' : ' mục: ') : '') + t.picked.join(' + ');
  lift($('pick').offsetHeight);
  // Các khoản, xếp theo ngày
  const per = {}; t.hits.forEach(x => { per[x.date] = (per[x.date] || 0) + x.amount; });
  let d = '';
  put($('found'), t.hits.slice(0, S.limit).map(x => (x.date === d ? '' : `<p class="day"><span>${dayName(d = x.date)}</span><span class="much">${fmt(per[d])}</span></p>`) + row(x)).join('')
    + (t.hits.length > S.limit ? `<button type="button" class="more">Xem thêm ${Math.min(200, t.hits.length - S.limit)} khoản</button>` : '')
    || '<p class="empty">Khoảng này chưa chi cho mục đang chọn.</p>');
}

let down = null, downReady = !cloud;
function drawSet() {
  const all = everything(), set = doc('cai-dat');
  $('set-sub').textContent = all.length ? fmt(all.length) + ' khoản, ghi từ ' + dmy(all[all.length - 1].date) : 'Chưa có khoản nào trong sổ';
  if (document.activeElement !== $('budget')) $('budget').value = set.budget ? fmt(set.budget) : '';
  budgetHint();
  $('where').textContent = sync === 'on' ? 'Sổ được giữ trong tài khoản Claude của bạn và chỉ mình bạn xem được. Mở trên máy khác vẫn thấy đủ.'
    : cloud ? 'Sổ đang nằm trong trình duyệt này, chưa được giữ trong tài khoản Claude.'
    : (may ? 'Ứng dụng không vào mạng, sổ chỉ nằm trong máy này. Đổi máy hay gỡ ứng dụng' : 'Sổ chỉ nằm trong máy này, không gửi đi đâu. Đổi máy hay xóa dữ liệu trình duyệt') + ' là mất, nên thỉnh thoảng hãy lưu một bản sao.' + (set.saved ? ' Lần lưu gần nhất: ' + dmy(set.saved) + '.' : '');
  $('home').hidden = cloud || installed || !!inApp;
  put($('home-text'), !IOS ? `<p>${homeTip()}</p>` : `<ol><li>Bấm nút Chia sẻ ${shareIcon} của Safari. Không thấy nút này thì bấm nút ba chấm trước.</li>
    <li>Kéo danh sách lên, chọn “Thêm vào MH chính”. Không thấy dòng này thì bấm dòng cuối cùng, “Xem thêm” hoặc “Sửa tác vụ…”.</li>
    <li>Bấm “Thêm”, rồi từ đó ghi trong ứng dụng ở màn hình chính. Sổ mở bằng Safari là một sổ khác.</li></ol>`);
  $('home-ok').hidden = !install || IOS;
  $('b-save').hidden = $('b-xlsx').hidden = $('b-send').hidden = !downReady;
  if (document.activeElement !== $('me')) $('me').value = set.me || '';
  const last = Object.keys(set.people || {}).filter(id => set.people[id].got).sort((a, b) => set.people[b].got < set.people[a].got ? -1 : 1)[0];
  $('sync-note').textContent = last ? `Đã nhận sổ của ${person(last)} ngày ${dmy(set.people[last].got)}.` : '';
  put($('groups'), groups().map(g => `<div class="group${g.off ? ' off' : ''}" data-id="${esc(g.id)}">${icon(g.icon)}<input id="g-${esc(g.id)}" type="text" maxlength="24" value="${esc(g.name)}" aria-label="Tên hạng mục ${esc(g.name)}"><button type="button" aria-label="${g.off ? 'Hiện' : 'Ẩn'} nhóm ${esc(g.name)}">${g.off ? 'Hiện' : 'Ẩn'}</button></div>`).join(''));
}
// Mức chi: 5 → 5 triệu, 5000 → 5 triệu, 5000000 → 5 triệu
function parseBudget(t) {
  const s = t.replace(/\s/g, ''), n = +s;
  return /^\d+$/.test(s) && n < 1e5 ? n * (n < 100 ? 1e6 : 1e3) : parseMoney(t);
}
function budgetHint() {
  const v = $('budget').value, n = parseBudget(v);
  $('budget-hint').textContent = n ? (v === fmt(n) ? 'Khoảng ' + dong(Math.round(n / 30 / 1000) * 1000) + ' mỗi ngày.' : '= ' + dong(n)) : '';
}

/* Dòng thông báo dưới đầu trang */
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = !!may || navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
const inApp = (navigator.userAgent.match(/Zalo|Instagram|FBA[NV]/) || [])[0];
// Đã bấm "Đã hiểu" thì thôi; riêng iPhone thì sau một tuần nhắc lại, vì Safari có thể tự xóa sổ của trang lâu không mở
const seen = ls && ls.getItem(PRE + 'da-hieu');
let install = null, knows = IOS ? seen > addDays(now, -7) : !!seen;
const shareIcon = icon('share').replace('"i"', '"i in-line"');
const homeTip = () => IOS ? `Bấm nút Chia sẻ ${shareIcon} của Safari, kéo danh sách lên, chọn “Thêm vào MH chính”, rồi ghi trong ứng dụng ở đó. Sổ mở bằng Safari là một sổ khác.`
  : (install ? '' : 'Bấm nút ⋮ rồi chọn “Thêm vào màn hình chính” để dùng như ứng dụng. ') + 'Không có mạng vẫn ghi được.';
let doubt = false;        // dòng thông báo đang nói về khoản nghi trùng
function drawNote() {
  const t = !ls && sync !== 'on' && sync !== 'wait' ? (may ? 'Máy không cho ứng dụng lưu' : 'Trình duyệt này không cho lưu') + '. Những gì bạn ghi sẽ mất khi đóng sổ.'
    : full ? `Bộ nhớ của ${may ? 'máy' : 'trình duyệt'} đã đầy nên khoản mới có thể không giữ được. Hãy lưu một bản sao trong Cài đặt.`
    : {slow: 'Chưa nối được với nơi lưu. Bạn cứ ghi tiếp, khoản mới được giữ trên máy này và tự gửi khi có mạng.',
       lost: 'Mất kết nối với nơi lưu. Hãy mở lại trang; khoản mới vẫn được giữ trên máy này.',
       none: 'Sổ đang nằm trong trình duyệt này. Muốn giữ lâu dài và xem trên máy khác, hãy đăng nhập Claude rồi mở lại.',
       view: 'Bạn chỉ có quyền xem nên khoản mới chỉ nằm trên máy này.',
       quota: 'Nơi lưu đã đầy. Khoản mới đang được giữ trên máy này.'}[sync]
    || (!cloud && inApp ? `Bạn đang mở sổ bên trong ${inApp[0] === 'F' ? 'Facebook' : inApp}. Hãy mở trang này bằng ${IOS ? 'Safari' : 'Chrome'} rồi mới ghi, vì sổ ở đây là một sổ khác.` : '')
    || '';
  const all = t ? [] : twins(), x = all.length && all[0][0], tip = !t && !x && !cloud && !installed && !knows;
  doubt = !!x;
  $('note').hidden = !(t || doubt || tip) || S.tab !== 'day';
  put($('note-text'), t || (tip ? homeTip() : !doubt ? '' : all.length > 1 ? `Có ${fmt(all.length)} khoản có thể bị ghi trùng.` : `Khoản ${dong(x.amount)} ngày ${+x.date.slice(8)}/${+x.date.slice(5, 7)} có thể bị ghi trùng.`));
  $('note-ok').hidden = !doubt && !tip;
  $('note-ok').textContent = doubt ? 'Xem' : install && !IOS ? 'Thêm vào màn hình chính' : 'Đã hiểu';
}

let undo = null, hide = 0;
function say(text, back, ms) {
  $('toast-text').textContent = text; $('undo').hidden = !back; undo = back || null;
  $('toast').className = 'on'; clearTimeout(hide); hide = setTimeout(() => { $('toast').className = ''; }, ms || 6000);
}

/* ---------- Hộp hỏi khoản nghi ghi trùng ---------- */
let drawn = 0;            // lúc hộp vừa hiện hay danh sách vừa dồn lên: bỏ qua cú chạm quá gần, kẻo chạm đúp trúng nhầm nút Xóa
const TWINS = 30;         // mỗi lần chỉ hỏi bấy nhiêu cặp, trả lời bớt thì hiện tiếp
const calm = () => { const t = Date.now(), ok = t - drawn >= 350; if (ok) drawn = t; return ok; };
function drawTwins() {
  const all = twins(), n = all.length;
  $('dup').hidden = !n;
  $('dup-h').textContent = n > 1 ? `Có ${fmt(n)} khoản có thể bị ghi trùng` : 'Khoản này có thể bị ghi trùng';
  put($('dup-list'), all.slice(0, TWINS).map(g => `<div class="twin" data-id="${esc(g[0].id)}"><p class="day"><span>${dayName(g[0].date)}</span><span class="much">${dong(g[0].amount)}</span></p>`
    + g.map(x => `<div class="g">${dot(x.cat)}<span class="what"><b>${esc(x.name)}</b><small>${kind(x)}, ${x.by ? esc(person(x.by)) : 'bạn'} ghi</small></span><button type="button" data-id="${esc(x.id)}" aria-label="Xóa ${esc(x.name)}">Xóa</button></div>`).join('')
    + `<button type="button" class="more">Không trùng, giữ cả ${g.length > 2 ? g.length : 'hai'}</button></div>`).join(''));
  $('dup-all').hidden = n < 3;
}
function openTwins() { const box = $('dup').firstElementChild; drawn = Date.now(); $('dup').hidden = false; drawTwins(); box.scrollTop = 0; box.focus(); }
// Nhớ câu trả lời "không trùng" cho các cặp này; trả về hàm hoàn tác
function keepTwins(list) {
  const answer = {}, was = {}, write = p => Object.keys(p).forEach(n => change(n, {kept: p[n]}));
  list.forEach(g => g.forEach(x => {
    const n = 'thang-' + x.date.slice(0, 7);
    if (!answer[n]) { answer[n] = {}; was[n] = {}; }
    answer[n][x.id] = x.amount; was[n][x.id] = (doc(n).kept || {})[x.id] || null;
  }));
  write(answer);
  return () => write(was);
}
$('dup-list').onclick = e => {
  const b = e.target.closest('button'), box = b && b.closest('.twin'), g = box && twins().find(g => g[0].id === box.dataset.id);
  if (!g || !calm()) return;
  const x = g.find(x => x.id === b.dataset.id);
  if (x) { dropItem(x); say(`Đã xóa ${x.name}, ${dong(x.amount)}`, () => saveItem(x)); }
  else say(`Đã giữ cả ${g.length > 2 ? g.length : 'hai'} khoản ${dong(g[0].amount)}`, keepTwins([g]));
  render();
  $('dup').firstElementChild.focus();
};
$('dup-all').onclick = () => { if (calm()) { say('Đã giữ lại tất cả', keepTwins(twins().slice(0, TWINS))); render(); } };
$('dup-no').onclick = () => { $('dup').hidden = true; };

/* ---------- Ô ghi khoản mua ---------- */
const setMoney = n => { $('money').value = n > 0 ? fmt(n) : ''; };
function clearForm() {
  Object.assign(F, {cat: 'cho', picked: false, auto: false, taps: [], edit: null, err: ''});
  $('name').value = ''; setMoney(0);
}
function edited() { F.err = ''; drawForm(); saveDraft(); }
function go(tab) { S.tab = tab; render(); $('scroll').scrollTop = 0; }
function startEdit(x) {
  F.back = S.tab === 'day' ? null : {tab: S.tab, top: $('scroll').scrollTop};
  Object.assign(F, {cat: x.cat, picked: true, auto: false, taps: [], edit: x, err: ''});
  $('name').value = x.name; setMoney(x.amount); $('date').value = x.date;
  S.date = x.date; $('toast').className = ''; go('day'); saveDraft();
}
function endEdit() {           // sửa xong thì quay lại đúng chỗ vừa đứng
  const b = F.back;
  F.back = null; clearForm(); saveDraft();
  if (b) { S.tab = b.tab; render(); $('scroll').scrollTop = b.top; } else render();
}

put($('notes'), [[2000, '#ecdfd4', '#cdb5a2', '#4d3423'], [5000, '#d3e3ee', '#a3c2d9', '#173f5f'], [10000, '#f4eac6', '#dac47e', '#574007'], [20000, '#cbe6f7', '#8cc3ea', '#0b4474'],
  [50000, '#fad9e2', '#eba7bb', '#74173c'], [100000, '#d5ecd3', '#9dcd9d', '#16502a'], [200000, '#fad8ca', '#e9a288', '#7a2412'], [500000, '#c6e7ec', '#84c3cf', '#06475a']]
  .map(b => `<button type="button" class="bill" data-v="${b[0]}" style="--a:${b[1]};--b:${b[2]};--k:${b[3]}" aria-label="Cộng ${fmt(b[0])} đồng">${fmt(b[0])}<em hidden></em></button>`).join(''));

$('name').oninput = () => {
  const p = splitName($('name').value);
  if (F.auto || !$('money').value) { F.auto = p.amount > 0; F.taps = []; setMoney(p.amount); }
  if (!F.picked) F.cat = p.name ? guess(p.name) : 'cho';
  edited();
};
$('name').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing && !parseMoney($('money').value)) { e.preventDefault(); $('money').focus(); }
};
$('money').oninput = () => { F.auto = false; F.taps = []; edited(); };
$('money').onfocus = () => {           // bỏ dấu chấm cho dễ sửa, chọn sẵn cả số để gõ là thay luôn
  const m = $('money'), n = parseMoney(m.value); if (!n) return;
  const raw = m.value = n < 1000 ? String(n / 1000).replace('.', ',') : String(n);
  const pick = () => { if (document.activeElement === m && m.value === raw) m.setSelectionRange(0, raw.length); };
  drawForm(); pick(); setTimeout(pick, 0);         // chọn lại lần nữa, vì ngón tay vừa chạm làm mất vùng chọn
};
$('money').onblur = () => { setMoney(parseMoney($('money').value)); drawForm(); };
$('cat').onchange = () => { F.cat = $('cat').value; F.picked = true; edited(); };
$('notes').onclick = e => {
  const b = e.target.closest('.bill'); if (!b) return;
  const v = +b.dataset.v, had = parseMoney($('money').value);
  F.auto = false; F.taps.push(v); setMoney(had + v); edited();
};
$('less').onclick = () => {
  const v = F.taps.pop();
  F.auto = false; setMoney(v ? Math.max(0, parseMoney($('money').value) - v) : 0); edited();
};
$('hint').onclick = e => {
  if (e.target.id !== 'same') return;
  setMoney(past().get(plain($('name').value)).amount); edited();
};
$('again').onclick = e => {
  const b = e.target.closest('button'), o = b && past().get(b.dataset.key); if (!o) return;
  $('name').value = o.name; F.cat = o.cat; F.picked = true; F.auto = false; F.taps = []; setMoney(o.amount);
  edited(); $('again').scrollLeft = 0;
};
$('form').onsubmit = e => {
  e.preventDefault(); tick();
  const amount = parseMoney($('money').value), p = splitName($('name').value), old = F.edit;
  if (!(amount > 0) || amount > 1e12) {
    F.err = amount ? 'Số tiền lớn quá, bạn xem lại giúp.' : 'Nhập số tiền trước đã.';
    drawForm(); $('money').focus(); return;
  }
  const date = old ? $('date').value : S.date;
  if (!date || date > now) { F.err = 'Chọn ngày mua, muộn nhất là hôm nay.'; drawForm(); return; }
  const name = upper(p.name || group(F.cat).name);
  const x = {id: old ? old.id : newId(), date, name, amount, cat: F.cat, at: old ? old.at : Date.now(), by: old && old.by};
  saveItem(x, old && old.date);
  if (old) {
    S.date = date; endEdit();
    say('Đã sửa ' + name, () => saveItem(old, date));
  } else {
    const typing = document.activeElement === $('name') || document.activeElement === $('money');
    clearForm(); saveDraft(); render();
    if (typing) $('name').focus();       // đang gõ bàn phím thì sẵn sàng cho món tiếp theo
    say(`Đã ghi ${name}, ${dong(amount)}`, () => dropItem(x));
  }
};
$('cancel').onclick = endEdit;
$('del').onclick = () => { const x = F.edit; dropItem(x); endEdit(); say(`Đã xóa ${x.name}, ${dong(x.amount)}`, () => saveItem(x)); };
$('undo').onclick = () => { if (undo) { undo(); undo = null; render(); } };
$('toast').onclick = () => { $('toast').className = ''; };           // chạm vào thông báo thì đóng, vì nó có thể đang che một nút

/* ---------- Chuyển ngày, chuyển trang ---------- */
function openDay(d) { if (!d || d > now) return; if (F.edit) { F.back = null; clearForm(); } S.date = d; go('day'); saveDraft(); }
$('prev').onclick = () => openDay(addDays(S.date, -1));
$('next').onclick = () => openDay(addDays(S.date, 1));
$('jump').onchange = () => openDay($('jump').value);
$('jump').onclick = () => { try { $('jump').showPicker(); } catch (e) { /* trình duyệt tự mở lịch */ } };
$('week').onclick = $('cal').onclick = e => { const b = e.target.closest('.cell'); if (b) openDay(b.dataset.date); };
$('m-prev').onclick = () => { S.month = addMonths(S.month, -1); render(); };
$('m-next').onclick = () => { S.month = addMonths(S.month, 1); render(); };
$('rank').onclick = e => {
  const b = e.target.closest('.rank'); if (!b) return;
  Object.assign(S, {q: '', find: false, by: 'nhom', picks: [b.dataset.key], range: S.month === now.slice(0, 7) ? '1' : S.month, limit: 200}); $('q').value = ''; go('find');
};
$('list').onclick = $('big').onclick = $('found').onclick = e => {
  if (e.target.closest('.more')) { S.limit += 200; render(); return; }
  const b = e.target.closest('.row'), x = b && itemsIn(b.dataset.date.slice(0, 7)).find(i => i.id === b.dataset.id);
  if (x) startEdit(x);
};
const look = change => { Object.assign(S, {top: 10, limit: 200}, change); drawFind(); };        // đổi cách xem ở trang Tổng kết
$('q').oninput = () => look({q: $('q').value});
$('q').onkeydown = e => { if (e.key === 'Enter') $('q').blur(); };         // cất bàn phím để thấy kết quả
$('q-open').onclick = () => {
  $('q').value = ''; look({find: !S.find, q: ''});
  if (S.find) $('q').focus();
};
$('q-range').onchange = () => {
  const p = span(), range = $('q-range').value;
  look(range === 'chon' ? {range, from: p.from, to: p.to} : {range});
  if (range === 'chon') $('q-from').onclick();
};
['from', 'to'].forEach(k => {
  const el = $('q-' + k);
  el.onclick = () => { try { el.showPicker(); } catch (e) { /* trình duyệt tự mở lịch */ } };
  el.onchange = () => {
    const {from, to} = span(), p = {range: 'chon', from, to}, v = el.value > now ? now : el.value;
    if (!v) { drawFind(); return; }
    p[k] = v; if (p.from > p.to) p.from = p.to = v;          // ngày đầu vượt ngày cuối thì ngày kia theo sang
    look(p);
  };
});
$('q-by').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.by !== S.by) look({by: b.dataset.by, picks: []}); };
$('chart').onclick = e => {
  const b = e.target.closest('button'), k = b && b.dataset.key; if (!b) return;
  if (b.hasAttribute('data-all')) look({range: 'all'});
  else if (k === undefined) { S.top += 20; drawFind(); }
  else { S.limit = 200; S.picks = S.picks.includes(k) ? S.picks.filter(x => x !== k) : S.picks.concat(k); drawFind(); }
};
$('unpick').onclick = () => { S.limit = 200; S.picks = []; drawFind(); };
document.querySelector('nav').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (F.edit) { F.back = null; clearForm(); }
  if (b.dataset.tab === 'day') S.date = now;
  if (b.dataset.tab === 'month') S.month = now.slice(0, 7);
  go(b.dataset.tab); saveDraft();
};
$('note-ok').onclick = $('home-ok').onclick = e => {
  if (doubt && e.currentTarget === $('note-ok')) { openTwins(); return; }
  if (install && !IOS) { install.prompt(); install = null; }
  knows = true; if (ls) try { ls.setItem(PRE + 'da-hieu', now); } catch (err) { /* không sao */ }
  render();
};
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; render(); });

// Nút lùi của Android: thôi sửa, rồi về trang ghi hôm nay, sau đó mới thoát
window.lui = () => {
  if (!$('ask').hidden) $('ask-no').onclick();
  else if (!$('dup').hidden) $('dup').hidden = true;
  else if (F.edit) endEdit();
  else if (S.tab !== 'day' || S.date !== now) { S.date = now; go('day'); }
  else return false;
  return true;
};
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !($('ask').hidden && $('dup').hidden)) window.lui(); });

/* ---------- Cài đặt ---------- */
$('budget').oninput = budgetHint;
$('budget').onchange = () => {
  const n = parseBudget($('budget').value);
  if (n === (doc('cai-dat').budget || 0)) return;
  change('cai-dat', {budget: n}); $('budget').value = n ? fmt(n) : ''; budgetHint();
  say(n ? `Đã đặt mức chi ${dong(n)} mỗi tháng` : 'Đã bỏ mức chi mỗi tháng');
};
$('groups').onchange = e => {
  const id = e.target.closest('.group').dataset.id, name = e.target.value.trim();
  if (name) change('cai-dat', {cats: {[id]: {name}}});
  $('groups').drawn = ''; render();
};
$('groups').onclick = e => {
  if (!e.target.closest('button')) return;
  const id = e.target.closest('.group').dataset.id;
  change('cai-dat', {cats: {[id]: {off: !group(id).off}}}); render();
};
$('new-group').onsubmit = e => {
  e.preventDefault();
  const name = $('group').value.trim(); if (!name) { $('group').focus(); return; }
  change('cai-dat', {cats: {['n' + newId()]: {name}}}); $('group').value = ''; render(); say('Đã thêm hạng mục ' + name);
};

/* ---------- Bản sao, gửi và nhận sổ, Excel, chép tổng kết ---------- */
function base64(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s);
}
async function saveFile(filename, data, type) {
  if (cloud) {
    try { await down.save({filename, data}); return true; } catch (e) {
      const c = e && e.code;
      if (c !== 'declined') say(c === 'host_unavailable' ? 'Ứng dụng đang mở chưa lưu được tệp. Hãy mở sổ bằng trình duyệt.' : c === 'rate_limited' ? 'Đợi một chút rồi bấm lại nhé.' : 'Chưa lưu được tệp. Bạn thử lại sau nhé.');
      return false;
    }
  }
  if (may) {                           // Android hỏi chỗ cất tệp, xong thì phần vỏ gọi mayXong: true là đã cất, false là người dùng đổi ý, null là lỗi
    const ok = await new Promise(done => { window.mayXong = done; may.luu(filename, type, base64(data)); }).catch(() => null);
    if (ok === null) say('Chưa lưu được tệp. Máy có còn trống bộ nhớ không?');
    return !!ok;
  }
  const file = new File([data], filename, {type});
  if (IOS && navigator.canShare && navigator.canShare({files: [file]})) {
    try { await navigator.share({files: [file]}); return true; } catch (e) { return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
$('me').onchange = () => { change('cai-dat', {me: $('me').value.trim()}); };
/* Tệp sổ: dùng chung cho bản sao và cho việc gửi người kia. from là mã của sổ này, name là tên người ghi.
 * Đuôi .txt vì Bluetooth của Android và nút chia sẻ của Chrome không nhận .json. Dòng đầu để người lỡ mở ra đọc biết phải làm gì. */
function book() {
  if (!doc('cai-dat').id) change('cai-dat', {id: newId()});
  const set = doc('cai-dat'), docs = {'cai-dat': {budget: set.budget || 0, cats: set.cats || {}, people: set.people || {}}};
  months().forEach(m => {
    const n = 'thang-' + m, out = docs[n] = {items: {}};
    itemsIn(m).forEach(x => { out.items[x.id] = Object.assign({}, x); delete out.items[x.id].id; });
    ['gone', 'same', 'kept'].forEach(k => { const all = doc(n)[k] || {}; out[k] = {}; Object.keys(all).forEach(id => { if (all[id]) out[k][id] = all[id]; }); });
  });
  return 'Đây là tệp của ứng dụng Sổ chi tiêu. Hãy mở Sổ chi tiêu, vào Cài đặt, bấm “Nhận sổ” rồi chọn tệp này.\n\n'
    + JSON.stringify({app: 'so-chi-tieu', saved: now, from: set.id, name: set.me || '', docs});
}
const bookName = () => ['so-chi-tieu'].concat(plain(doc('cai-dat').me || '').split(' ').filter(Boolean), now).join('-') + '.txt';
$('b-save').onclick = async () => {
  if (await saveFile(bookName(), book(), 'text/plain')) { change('cai-dat', {saved: now}); render(); say('Đã tạo bản sao'); }
};
$('b-send').onclick = async () => {
  if (!everything().length) { say('Sổ chưa có khoản nào để gửi.'); return; }
  const filename = bookName(), data = book();
  if (may) { try { may.gui(filename, base64(data)); } catch (e) { say('Chưa tạo được tệp. Máy có còn trống bộ nhớ không?'); } return; }
  const file = new File([data], filename, {type: 'text/plain'});
  if (!cloud && navigator.canShare && navigator.canShare({files: [file]})) { try { await navigator.share({files: [file]}); } catch (e) { /* người dùng đổi ý */ } return; }
  if (await saveFile(filename, data, 'text/plain')) say(`Đã lưu tệp ${filename}. Hãy gửi tệp đó cho người kia.`, null, 12000);
};
$('b-load').onclick = $('b-get').onclick = () => { if (may) may.chon(); else $('file').click(); };
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = '';
  if (f) receive(await new Response(f).text());
};
// Ứng dụng Android gọi window.nhan khi người dùng đã chọn tệp, hoặc chạm vào tệp sổ trong Zalo rồi chọn mở bằng Sổ chi tiêu
window.nhan = () => { const t = may && may.tep(); if (t) receive(t); };
let waiting = null;
function receive(text) {
  let data = null;
  try { data = JSON.parse(text.slice(text.indexOf('{'))); } catch (e) { /* báo ở dưới */ }
  if (!isObj(data) || data.app !== 'so-chi-tieu' || !isObj(data.docs)) {
    say(/^PK/.test(text) ? 'Đây là tệp Excel, chỉ để xem. Hãy nhờ người kia bấm “Gửi sổ” rồi gửi lại tệp mới.' : 'Tệp này không phải của Sổ chi tiêu.', null, 10000); return;
  }
  const from = okId(data.from) ? data.from : '', set = doc('cai-dat');
  if (!from || from === set.id) { mergeIn(data, true); return; }
  if ((set.people || {})[from]) { mergeIn(data, false); return; }
  // Lần đầu gặp sổ này: hỏi một câu cho chắc
  waiting = data;
  const n = Object.keys(data.docs).reduce((s, k) => s + (isObj(data.docs[k]) && isObj(data.docs[k].items) ? Object.keys(data.docs[k].items).length : 0), 0);
  $('ask-text').textContent = `Tệp có ${fmt(n)} khoản${data.name ? ', người ghi là ' + String(data.name).slice(0, 24) : ''}.`;
  $('toast').className = ''; $('ask').hidden = false; $('ask-other').focus();
}
$('ask-other').onclick = () => { $('ask').hidden = true; mergeIn(waiting, false); };
$('ask-mine').onclick = () => { $('ask').hidden = true; mergeIn(waiting, true); };
$('ask-no').onclick = () => { $('ask').hidden = true; waiting = null; };
function mergeIn(data, own) {
  waiting = null;
  const before = cloud ? null : JSON.stringify(local), set = isObj(data.docs['cai-dat']) ? data.docs['cai-dat'] : {}, mine = doc('cai-dat');
  const from = okId(data.from) ? data.from : '', name = String(data.name || '').trim().slice(0, 24), me = own ? from || mine.id : mine.id;
  const all = {}, theirs = readBook(data.docs), up = {}, cats = {}, people = {}, twin = {};
  // Nhóm tự tạo thì lấy về, trừ khi bên này đã có nhóm trùng tên thì dùng luôn nhóm đó.
  // Tên nhóm đã đổi, mức chi và tên mình chỉ lấy từ bản sao của chính mình.
  if (isObj(set.cats)) Object.keys(set.cats).forEach(id => {
    const g = set.cats[id];
    if (!/^[a-z0-9]{2,40}$/.test(id) || !isObj(g) || (mine.cats || {})[id] || (!own && CATS[id])) return;
    const title = String(g.name || '').trim().slice(0, 24), same = !CATS[id] && plain(title) && groups().find(h => plain(h.name) === plain(title));
    if (same) { twin[id] = same.id; return; }
    cats[id] = {off: own && !!g.off}; if (title) cats[id].name = title;
  });
  Object.keys(theirs).forEach(n => Object.values(theirs[n].items).forEach(x => { x.cat = twin[x.cat] || x.cat; }));
  months().forEach(m => { all['thang-' + m] = doc('thang-' + m); });
  const r = combine(all, theirs, own, from, me);
  Object.keys(r.patch).forEach(n => change(n, r.patch[n]));
  if (isObj(set.people)) Object.keys(set.people).forEach(id => {
    const p = set.people[id];
    if (okId(id) && id !== me && id !== from && isObj(p) && p.name && !(mine.people || {})[id]) people[id] = {name: String(p.name).slice(0, 24)};
  });
  if (own) {
    if (from && from !== mine.id) up.id = from;
    if (name && !mine.me) up.me = name;
    if (!mine.budget && set.budget > 0) up.budget = Math.round(set.budget);
  } else people[from] = name ? {name, got: now} : {got: now};
  if (!empty(cats)) up.cats = cats;
  if (!empty(people)) up.people = people;
  if (!empty(up)) change('cai-dat', up);
  render();
  const what = [r.added && `thêm ${fmt(r.added)} khoản`, r.fixed && `sửa ${fmt(r.fixed)} khoản`, r.removed && `xóa ${fmt(r.removed)} khoản`].filter(Boolean).join(', ');
  const back = before && what ? () => {
    const old = JSON.parse(before);
    new Set(Object.keys(old).concat(Object.keys(local))).forEach(n => { if (old[n]) local[n] = old[n]; else delete local[n]; keep(n); });
    views = {}; lists = {}; memo = null;
  } : null;
  say(what ? `Đã nhận ${own ? 'bản sao' : 'sổ của ' + person(from)}: ${what}` : 'Sổ của bạn đã có đủ, không có gì mới', back, 12000);
  if (!own && twins().some(g => g.some(x => r.ids.includes(x.id)))) openTwins();         // khoản vừa nhận có vẻ trùng thì hỏi luôn
}
$('b-xlsx').onclick = async () => {
  const all = everything();
  if (!all.length) { say('Sổ chưa có khoản nào để xuất.'); return; }
  if (await saveFile('so-chi-tieu-' + now + '.xlsx', makeXlsx(all.slice().reverse()), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')) say(`Đã xuất ${fmt(all.length)} khoản ra Excel`);
};
$('b-copy').onclick = async () => {
  const t = tally(), each = Object.create(null), mineName = doc('cai-dat').me || 'Tôi', month = S.range === '1' ? now.slice(0, 7) : /^\d{4}-/.test(S.range) ? S.range : '';
  const lines = t.rows.filter(r => r.amount && (!S.picks.length || S.picks.includes(r.key))), more = lines.slice(40);
  t.hits.forEach(x => { const p = x.by ? person(x.by) : mineName; each[p] = (each[p] || 0) + x.amount; });
  const text = 'Chi tiêu ' + (month ? `tháng ${+month.slice(5)}/${month.slice(0, 4)}` + (t.open ? `, đến ngày ${dmy(now)}` : '') : t.from === t.to ? 'ngày ' + dmy(t.from) : `từ ngày ${dmy(t.from)} đến ngày ${dmy(t.to)}`)
    + (S.q.trim() ? `\nCác món có chữ “${S.q.trim()}”` : '') + `\nTổng: ${dong(sum(t.hits))}, ${t.hits.length} khoản\n\n` + lines.slice(0, 40).map(r => `${r.name}: ${dong(r.amount)}`).join('\n')
    + (more.length ? `\n${more.length} món khác: ${dong(sum(more))}` : '')
    + (t.hits.some(x => x.by) ? '\n\n' + Object.keys(each).map(p => `${p}: ${dong(each[p])}`).join('\n') : '');
  const words = text.replace(/\u00a0/g, ' ');
  try { if (may) may.chep(words); else await navigator.clipboard.writeText(words); say('Đã chép. Dán vào Zalo hay tin nhắn là được.'); } catch (e) { say('Trình duyệt không cho chép. Bạn dùng “Xuất ra Excel” nhé.'); }
};

/* Tạo tệp .xlsx: một gói zip không nén, bên trong là vài tệp XML */
const CRC = Array.from({length: 256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n >>> 0; });
function zip(files) {
  const enc = new TextEncoder(), parts = [], index = [];
  const le = (n, size) => Array.from({length: size}, (_, i) => n >>> 8 * i & 255);     // số nguyên, byte thấp trước
  const size = list => list.reduce((s, p) => s + p.length, 0);
  files.forEach(([path, text]) => {
    const name = enc.encode(path), data = enc.encode(text);
    let crc = -1; for (const b of data) crc = crc >>> 8 ^ CRC[(crc ^ b) & 255];
    const head = [].concat(le(20, 2), le(0x800, 2), le(0, 2), le(0, 2), le(0x5c21, 2), le((crc ^ -1) >>> 0, 4), le(data.length, 4), le(data.length, 4), le(name.length, 2), le(0, 2));
    index.push(Uint8Array.from([].concat(le(0x02014b50, 4), le(20, 2), head, le(0, 2), le(0, 2), le(0, 2), le(0, 4), le(size(parts), 4))), name);
    parts.push(Uint8Array.from(le(0x04034b50, 4).concat(head)), name, data);
  });
  const end = Uint8Array.from([].concat(le(0x06054b50, 4), le(0, 4), le(files.length, 2), le(files.length, 2), le(size(index), 4), le(size(parts), 4), le(0, 2)));
  const all = parts.concat(index, [end]), out = new Uint8Array(size(all));
  let at = 0; all.forEach(p => { out.set(p, at); at += p.length; });
  return out;
}
function makeXlsx(items) {
  const two_ = items.some(x => x.by), mineName = doc('cai-dat').me || 'Tôi', end = two_ ? 'F' : 'E';
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/', S_ = M + 'spreadsheetml/2006/main', R = M + 'officeDocument/2006/relationships';
  const text = (ref, v, s) => `<c r="${ref}" s="${s || 0}" t="inlineStr"><is><t xml:space="preserve">${esc(String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''))}</t></is></c>`;
  const serial = d => (Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)) - Date.UTC(1899, 11, 30)) / 864e5;    // Excel đếm ngày từ 30/12/1899
  const rows = items.map((x, i) => { const r = i + 2; return `<row r="${r}"><c r="A${r}" s="2"><v>${serial(x.date)}</v></c>${text('B' + r, WEEK[toDate(x.date).getDay()])}${text('C' + r, x.name)}${text('D' + r, group(x.cat).name)}<c r="E${r}" s="3"><v>${x.amount}</v></c>${two_ ? text('F' + r, x.by ? person(x.by) : mineName) : ''}</row>`; }).join('');
  const heads = ['Ngày', 'Thứ', 'Món', 'Hạng mục', 'Số tiền (đ)'].concat(two_ ? 'Người ghi' : []).map((h, i) => text('ABCDEF'[i] + 1, h, 1)).join('');
  const cols = [12, 12, 34, 18, 16].concat(two_ ? 16 : []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${M}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${M}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${S_}" xmlns:r="${R}"><bookViews><workbookView/></bookViews><sheets><sheet name="Chi tiêu" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${M}package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${S_}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${X}<worksheet xmlns="${S_}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData><row r="1">${heads}</row>${rows}</sheetData><autoFilter ref="A1:${end}${items.length + 1}"/></worksheet>`],
  ]);
}

/* ---------- Hoa văn xoắn như trên tờ tiền ---------- */
{
  const ring = (R, wave, lobes, lines) => {
    let d = '';
    for (let k = 0; k < lines; k++) for (let i = 0; i <= 240; i++) {
      const t = i * Math.PI / 120, r = R * (1 + wave * Math.cos(lobes * t + 2 * Math.PI * k / lines));
      d += (i ? 'L' : 'M') + (220 + r * Math.cos(t)).toFixed(1) + ' ' + (220 + r * Math.sin(t)).toFixed(1);
    }
    return d;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 440" fill="none" stroke="#fff" stroke-width=".7" opacity=".17"><path d="${ring(172, .24, 16, 8)}"/><path d="${ring(96, .3, 9, 8)}"/><path d="${ring(38, .45, 6, 6)}"/></svg>`;
  document.documentElement.style.setProperty('--guil', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}

/* ---------- Chạy ---------- */
function start(d) {
  let draft = null;
  if (ls) try { draft = JSON.parse(ls.getItem(PRE + 'nhap')); } catch (e) { /* không có thì thôi */ }
  if (d && d.F) restore(d, true); else restore(draft);
  $('q').value = S.q;
  fit(); render();
  if (!cloud) return;
  connect();
  window.claude.use('downloads').then(x => { down = x; downReady = !!x; render(); }, () => {});
}
setInterval(() => { tick(); if (sync === 'slow' || sync === 'on') pushAll(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { fit(); tick(); pushAll(); } });
window.addEventListener('online', pushAll);
window.addEventListener('resize', fit);
document.addEventListener('touchstart', () => {}, {passive: true});    // để iPhone hiện trạng thái :active

const hot = cloud && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(state);
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);

if (may) { document.documentElement.classList.add('may'); window.nhan(); }
// Bản mới của trang web: máy tự tải về khi có mạng. Rời ứng dụng quá 5 phút rồi quay lại thì chuyển sang bản mới;
// rời ít hơn thì thôi, vì có thể người dùng vừa sang chỗ chọn tệp. Chữ đang gõ vẫn còn nhờ bản nháp.
if (!cloud && !may && window.isSecureContext && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, old = sw.controller;
  let fresh = false, asked = Date.now(), left = 0;
  sw.addEventListener('controllerchange', () => { fresh = !!old; });
  sw.register('sw.js').then(r => document.addEventListener('visibilitychange', () => {
    const t = Date.now();
    if (document.hidden) left = t;
    else if (fresh && left && t - left > 3e5) location.reload();
    else if (t - asked > 36e5) { asked = t; r.update().catch(() => {}); }
  })).catch(() => {});
}
if (!cloud && !may && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
window.ready = true;
}
