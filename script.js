const $=s=>document.querySelector(s);
const rp=n=>'Rp'+Math.round(n).toLocaleString('id-ID');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const day=(t=Date.now())=>{const d=new Date(t);return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const load=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){toast('Data gagal disimpan di perangkat ini. Salin cadangan sekarang.');return false}};
let timer;function toast(t){const m=$('#msg');m.textContent=t;m.hidden=false;clearTimeout(timer);timer=setTimeout(()=>m.hidden=true,3500)}

/* Menu awal hanya contoh, ganti dengan menu asli kantin */
let db=load('kb_data')||{menu:[['Nasi uduk',5000,30],['Mie goreng',4000,30],['Gorengan',1000,60],['Es teh',3000,40],['Air mineral',3000,24],['Sosis bakar',2000,30]].map(([n,h,s])=>({n,h,s})),tx:[],ex:[],kas:{}};
let cart={};
const save=()=>store('kb_data',db);

/* ---------- PIN ---------- */
let auth=load('kb_auth');
const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('kantin:'+s)))].map(b=>b.toString(16).padStart(2,'0')).join('');
function lockView(){
  $('#hint').textContent=auth?'Masukkan PIN untuk membuka kasir.':'Buat PIN atau kata sandi, minimal 6 karakter.';
  $('#pin').placeholder=auth?'PIN':'PIN baru';$('#pin2').hidden=!!auth;
}
async function enter(){
  const p=$('#pin').value,err=t=>$('#err').textContent=t,lk=load('kb_lock')||{n:0,until:0};
  if(Date.now()<lk.until)return err(`Akses ditolak. Coba lagi dalam ${Math.ceil((lk.until-Date.now())/1000)} detik.`);
  if(!auth){
    if(p.length<6)return err('PIN minimal 6 karakter.');
    if(p!==$('#pin2').value)return err('Kedua PIN belum sama.');
    auth=await hash(p);store('kb_auth',auth);
  }else if(await hash(p)!==auth){
    lk.n++;const block=lk.n>=3;
    store('kb_lock',block?{n:0,until:Date.now()+60000}:lk);$('#pin').value='';
    return err(block?'Peringatan: PIN salah 3 kali. Akses ditolak selama 60 detik.':`PIN salah. Sisa percobaan: ${3-lk.n}.`);
  }
  store('kb_lock',{n:0,until:0});err('');$('#pin').value=$('#pin2').value='';
  $('#lock').hidden=true;$('#app').hidden=false;show('kasir');
}
$('#enter').onclick=enter;
$('#lock').onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')enter()};
$('#out').onclick=()=>{$('#app').hidden=true;$('#lock').hidden=false;lockView()};

/* ---------- Navigasi ---------- */
const pages={kasir:'Kasir',belanja:'Belanja',rekap:'Rekap',menu:'Menu',data:'Cadangan'};
$('nav').innerHTML=Object.entries(pages).map(([k,v])=>`<button data-go="${k}">${v}</button>`).join('');
function show(id){
  for(const k in pages)$('#'+k).hidden=k!==id;
  document.querySelectorAll('[data-go]').forEach(b=>b.dataset.go===id?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  render();
}

/* ---------- Tampilan ---------- */
const total=()=>Object.entries(cart).reduce((a,[i,q])=>a+db.menu[i].h*q,0);
const sum=(a,k)=>a.reduce((s,x)=>s+x[k],0);
const none=t=>`<p>${t}</p>`;
function render(){
  $('#menus').innerHTML=db.menu.map((m,i)=>`<button data-add="${i}" ${(cart[i]||0)>=m.s?'disabled':''}>${esc(m.n)}<small>${rp(m.h)}, ${m.s?'stok '+m.s:'habis'}</small></button>`).join('')||none('Belum ada menu. Tambahkan di halaman Menu.');
  renderCart();
  $('#exps').innerHTML=db.ex.filter(e=>day(e.t)===day()).map(e=>`<div class="row"><span>${esc(e.ket)}</span><b>${rp(e.rp)}</b><button data-delex="${e.t}">Hapus</button></div>`).join('')||none('Belum ada belanja hari ini.');
  $('#mlist').innerHTML=db.menu.map((m,i)=>`<div class="row"><span>${esc(m.n)}</span>${rp(m.h)}, stok ${m.s}<button data-delm="${i}">Hapus</button></div>`).join('')||none('Belum ada menu.');
  const at=load('kb_backup_at');
  $('#binfo').textContent=at?'Cadangan otomatis terakhir: '+new Date(at).toLocaleString('id-ID'):'Belum ada cadangan otomatis.';
  report();
}
function renderCart(){
  $('#cart').innerHTML=Object.entries(cart).map(([i,q])=>`<div class="row"><span>${esc(db.menu[i].n)}<br><small>${rp(db.menu[i].h*q)}</small></span><button data-q="${i}" data-d="-1" aria-label="Kurangi">−</button>${q}<button data-q="${i}" data-d="1" aria-label="Tambah">+</button></div>`).join('')||none('Ketuk menu untuk menambah pesanan.');
  const t=total();$('#total').textContent=rp(t);
  $('#quick').innerHTML=[t,5000,10000,20000,50000].map((v,i)=>`<button data-cash="${v}" style="min-height:44px">${i?rp(v):'Uang pas'}</button>`).join('');
  change();
}
function change(){
  const t=total(),c=+$('#cash').value,d=c-t;
  $('#change').textContent=!t||!c?'':d<0?'Uang kurang '+rp(-d):'Kembalian '+rp(d);
  $('#pay').disabled=!t||d<0;
}
function report(){
  const d=$('#date').value||day(),tx=db.tx.filter(x=>day(x.t)===d),ex=db.ex.filter(x=>day(x.t)===d);
  const inc=sum(tx,'total'),out=sum(ex,'rp'),sold={};
  tx.forEach(x=>x.items.forEach(i=>sold[i.n]=(sold[i.n]||0)+i.q));
  const k=db.kas[d],stat=(l,v,c='')=>`<div class="card ${c}"><label>${l}</label><p class="big">${v}</p></div>`;
  $('#report').innerHTML=`<div class="stats">${stat('Pendapatan',rp(inc),'hi')}${stat('Belanja modal',rp(out))}${stat('Selisih pendapatan dan belanja',rp(inc-out))}${stat('Jumlah transaksi',tx.length)}</div>
  <div class="card"><h2>Menu terlaris</h2>${Object.entries(sold).sort((a,b)=>b[1]-a[1]).map(([n,q],i)=>`<div class="row"><span>${i+1}. ${esc(n)}</span><b>${q} porsi</b></div>`).join('')||none('Belum ada penjualan pada tanggal ini.')}</div>
  <div class="card"><h2>Cocokkan uang laci</h2><label for="kas">Hasil penjualan yang ada di laci, tanpa uang kembalian awal (Rp)</label><input id="kas" type="number" min="0" data-d="${d}" value="${k??''}"><p>${k==null?'':k===inc?'Cocok dengan catatan.':(k<inc?'Kurang ':'Lebih ')+rp(Math.abs(k-inc))}</p></div>
  <div class="card"><h2>Riwayat transaksi</h2>${[...tx].reverse().map(x=>`<div class="row"><span>${new Date(x.t).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})} · ${x.items.map(i=>esc(i.n)+' ×'+i.q).join(', ')}</span><b>${rp(x.total)}</b><button data-void="${x.t}">Batalkan</button></div>`).join('')||none('Belum ada transaksi.')}</div>`;
}

/* ---------- Aksi ---------- */
let armed;
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const a=b.dataset;
  if(a.go)show(a.go);
  if(a.add){cart[a.add]=(cart[a.add]||0)+1;render()}
  if(a.q){const i=a.q,n=Math.min(cart[i]+ +a.d,db.menu[i].s);n>0?cart[i]=n:delete cart[i];render()}
  if(a.cash){$('#cash').value=a.cash;change()}
  if(a.delex||a.delm||a.void){
    if(armed!==b){armed=b;b.textContent='Yakin?';return}
    if(a.delex)db.ex=db.ex.filter(x=>x.t!=a.delex);
    if(a.delm){db.menu.splice(a.delm,1);cart={}}
    if(a.void){
      const x=db.tx.find(x=>x.t==a.void);
      if(day(x.t)===day())x.items.forEach(i=>{const m=db.menu.find(m=>m.n===i.n);if(m)m.s+=i.q});
      db.tx=db.tx.filter(y=>y!==x);
    }
    save();render();
  }
});
$('#cash').oninput=change;
$('#clear').onclick=()=>{cart={};$('#cash').value='';render()};
$('#pay').onclick=()=>{
  const t=total(),c=+$('#cash').value;if(!t||c<t)return;
  const items=Object.entries(cart).map(([i,q])=>{const m=db.menu[i];m.s-=q;return{n:m.n,q,h:m.h}});
  db.tx.push({t:Date.now(),items,total:t});
  if(save())toast('Transaksi tersimpan. Kembalian '+rp(c-t));
  cart={};$('#cash').value='';render();
};
$('#fx').onsubmit=e=>{e.preventDefault();const f=e.target;db.ex.push({t:Date.now(),ket:f.ket.value.trim(),rp:+f.rp.value});if(save())toast('Pengeluaran tersimpan');f.reset();render()};
$('#fm').onsubmit=e=>{
  e.preventDefault();const f=e.target,o={n:f.n.value.trim(),h:+f.h.value,s:Math.floor(+f.s.value)};
  const m=db.menu.find(m=>m.n.toLowerCase()===o.n.toLowerCase());
  m?Object.assign(m,o):db.menu.push(o);
  cart={};if(save())toast('Menu tersimpan');f.reset();render();
};
$('#fr').onsubmit=e=>{e.preventDefault();report()};
$('#report').onchange=e=>{if(e.target.id==='kas'){const d=e.target.dataset.d;e.target.value===''?delete db.kas[d]:db.kas[d]=+e.target.value;save();report()}};

/* ---------- Cadangan ---------- */
$('#copy').onclick=async()=>{const x=$('#box');x.value=JSON.stringify(db);x.select();try{await navigator.clipboard.writeText(x.value);toast('Cadangan disalin')}catch(e){toast('Teks sudah dipilih, salin secara manual')}};
$('#auto').onclick=()=>{const b=load('kb_backup');b?$('#box').value=JSON.stringify(b):toast('Belum ada cadangan otomatis')};
$('#restore').onclick=e=>{
  try{
    const d=JSON.parse($('#box').value);
    if(![d.menu,d.tx,d.ex].every(Array.isArray))throw 0;
    d.menu.forEach(m=>{m.h=+m.h;m.s=+m.s});
    if(armed!==e.target){armed=e.target;return toast('Data sekarang akan diganti. Ketuk sekali lagi.')}
    db={...d,kas:d.kas||{}};cart={};armed=null;if(save())toast('Data dipulihkan');render();
  }catch(x){toast('Teks cadangan tidak dikenali')}
};
/* Cadangan pukul 17.00; bila aplikasi tertutup, disusulkan saat dibuka lagi */
function autoBackup(){
  const due=new Date();due.setHours(17,0,0,0);if(Date.now()<due)due.setDate(due.getDate()-1);
  if((load('kb_backup_at')||0)<due&&store('kb_backup',db))store('kb_backup_at',Date.now());
}
autoBackup();setInterval(autoBackup,60000);
$('#date').value=day();lockView();
