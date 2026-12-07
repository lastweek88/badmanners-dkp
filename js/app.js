const SUPABASE_URL="https://ikghimwmqgqjsaeoxbnj.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_a_eu-V76-XmhI9UVBIvuww_2JcCfu2H";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
let currentUser=null,currentProfile=null;
let players=[];
let events=[];
let eventPlans=[];
let loot=[];
let lootItems=[];
let lootRequests=[];
let dailyRewardClaims=[];
let dailyRewardBusy=false;
let guildCashTransactions=[];
let guildCashDistributions=[];
let guildCashAllocations=[];
let auctions=[];
let auctionBids=[];
let rouletteGames=[];
let rouletteEntries=[];
let rouletteRounds=[];
let rouletteSpinBusy=false;
let manualRouletteGames=[];
let manualRouletteEntries=[];
let manualRouletteRounds=[];
let history=[];
// v8.3.3 realtime/roulette runtime state
let realtimeChannel=null;
let realtimeReloadTimer=null;
const rouletteShown=new Set();

function initials(name){return name.slice(0,2).toUpperCase()}
function fmt(n){return Number(n).toLocaleString("ru-RU",{minimumFractionDigits:n%1?1:0,maximumFractionDigits:1})}
function go(page){
 localStorage.setItem("bm_active_page",page);
 if(location.hash!=="#"+page) window.history.replaceState(null,"","#"+page);
 document.querySelectorAll(".page").forEach(x=>x.classList.remove("active"));
 document.getElementById(page).classList.add("active");
 document.querySelectorAll(".nav button").forEach(x=>x.classList.toggle("active",x.dataset.page===page));
 const titles={dashboard:"Главная",events:"События",players:"Игроки",loot:"Лут",auctions:"Аукционы",roulette:"Рулетка",history:"История DKP",ranking:"Рейтинг",dkpguide:"Как получать DKP"};
 document.getElementById("topTitle").textContent=titles[page];
 window.scrollTo({top:0,behavior:"smooth"});
}
document.querySelectorAll(".nav button").forEach(b=>b.addEventListener("click",()=>go(b.dataset.page)));
const bootPage=((location.hash||"").replace("#","")||localStorage.getItem("bm_active_page"));if(bootPage&&document.getElementById(bootPage))go(bootPage);

function eventRow(e){
 return `<tr><td><div class="event-name">${e.name}</div><div class="event-type">${e.type}</div></td>
 <td>${e.start}<div class="sub">${e.end}</div></td>
 <td><span class="badge ${e.status==="Принято"?"accepted":"pending"}">${e.status}</span></td>
 <td>${e.count}</td><td class="cyan"><b>${fmt(e.dkp)}</b></td>
 <td><button class="btn" onclick="eventDetails(${e.id})">Подробнее</button></td></tr>`;
}
function renderEvents(){
 const q=(document.getElementById("eventSearch").value||"").toLowerCase(), s=document.getElementById("eventStatus").value;
 document.getElementById("eventsTable").innerHTML=events.filter(e=>(!q||e.name.toLowerCase().includes(q))&&(!s||e.status===s)).map(eventRow).join("");
}
function renderDashboard(){
 document.getElementById("dashEvents").innerHTML=events.slice(0,4).map(e=>`<tr><td><div class="event-name">${e.name}</div><div class="event-type">${e.type}</div></td><td>${e.start}</td><td>${e.count}</td><td class="cyan"><b>${fmt(e.dkp)}</b></td></tr>`).join("");
 renderRank("dashRank",5); renderRank("fullRank",players.length);
}
function renderRank(id,n){
 const arr=[...players].sort((a,b)=>b.dkp-a.dkp).slice(0,n);
 document.getElementById(id).innerHTML=arr.length?arr.map((p,i)=>`<div class="rank-item"><div class="rank-no">${i+1}</div><div class="player-avatar">${initials(p.name)}</div><div class="rank-name">${esc(p.name)}<div class="rank-class">${esc(p.race||"—")} • ${esc(p.playerClass||"—")}</div></div><div class="rank-dkp">${fmt(p.dkp)}</div></div>`).join(""):'<div class="empty">Игроков пока нет.</div>';
}
function renderPlayers(){
 const q=(document.getElementById("playerSearch").value||"").toLowerCase();
 const race=(document.getElementById("raceFilter")?.value||"");
 const arr=players.filter(p=>p.name.toLowerCase().includes(q)&&(!race||p.race===race)).sort((a,b)=>b.dkp-a.dkp);
 const canStaff=["admin","officer"].includes(currentProfile?.role), isAdmin=currentProfile?.role==="admin";
 document.getElementById("playersTable").innerHTML=arr.length?arr.map((p,i)=>`<tr><td>${i+1}</td><td><div class="event-name">${esc(p.name)}</div><div class="sub">ID #${String(p.id).padStart(3,"0")}${p.character_name?` • ${esc(p.character_name)}`:""}</div></td><td>${esc(p.race||"—")}</td><td>${esc(p.playerClass||"—")}</td><td class="cyan"><b>${fmt(p.dkp)}</b></td><td><span class="badge ${p.status==="active"?"accepted":"cancelled"}">${p.status==="active"?"Активен":"Неактивен"}</span></td><td>${p.loot}</td><td>${(()=>{const a=accountLinks.find(x=>Number(x.player_id)===p.id);return a?`<span class="badge accepted">${esc(a.nickname||"Аккаунт")}</span>`:`<span class="sub">Не привязан</span>`})()}</td><td><div class="actions"><button class="btn" onclick="playerDetails(${p.id})">Профиль</button>${canStaff?`<button class="btn primary" onclick="openDkpModal(${p.id})">± DKP</button><button class="btn" onclick="editPlayer(${p.id})">Изменить</button>`:""}${isAdmin?`<button class="btn" onclick="managePlayerAccount(${p.id})">Аккаунт</button><button class="btn danger" onclick="deletePlayer(${p.id})">Удалить</button>`:""}</div></td></tr>`).join(""):`<tr><td colspan="9" class="empty">Игроков пока нет. ${canStaff?'Нажмите «Добавить игрока».':''}</td></tr>`;
}

function stockIssued(item){return loot.filter(l=>Number(l.item_id)===Number(item.id)&&l.status==="Выдан").length}
function stockRemaining(item){return Math.max(0,Number(item.stock_total||1)-stockIssued(item))}
function availableLootItems(){return lootItems.filter(x=>stockRemaining(x)>0)}
let lootActiveTab="stock",lootStockPage=1,lootHistoryPage=1,lootRequestsPage=1;
const LOOT_PAGE_SIZE=15;
function setLootTab(tab){
 if(!["stock","requests","history"].includes(tab))return;
 lootActiveTab=tab;
 ["stock","requests","history"].forEach(t=>{
   const pane=document.getElementById("loot"+t[0].toUpperCase()+t.slice(1)+"Pane");if(pane)pane.hidden=t!==tab;
   const btn=document.querySelector(`[data-loot-tab="${t}"]`);if(btn){btn.classList.toggle("active",t===tab);btn.setAttribute("aria-selected",String(t===tab));}
 });
}
function lootPager(id,page,total,which,size){
 size=size||LOOT_PAGE_SIZE;const el=document.getElementById(id);if(!el)return;
 const pages=Math.max(1,Math.ceil(total/size));page=Math.max(1,Math.min(page,pages));
 el.innerHTML=`<span>Найдено: ${total} · По ${size} на странице</span><div class="actions"><button class="btn" ${page<=1?'disabled':''} onclick="changeLootPage('${which}',-1)">← Назад</button><span>${page} / ${pages}</span><button class="btn" ${page>=pages?'disabled':''} onclick="changeLootPage('${which}',1)">Вперёд →</button></div>`;
}
function changeLootPage(which,delta){
 if(which==='stock')lootStockPage+=delta;
 else if(which==='history')lootHistoryPage+=delta;
 else lootRequestsPage+=delta;
 renderLoot();
}
function renderLootHistory(){
 const q=(document.getElementById("lootSearch")?.value||"").trim().toLowerCase();
 const historyStatus=document.getElementById("lootHistoryStatus")?.value||"";
 const rows=[...loot].filter(x=>(x.item+" "+x.source+" "+x.winner).toLowerCase().includes(q)&&(!historyStatus||x.status===historyStatus)).sort((a,b)=>new Date(b.raw_date||0)-new Date(a.raw_date||0));
 lootHistoryPage=Math.min(Math.max(1,lootHistoryPage),Math.max(1,Math.ceil(rows.length/LOOT_PAGE_SIZE)));
 document.getElementById("lootTable").innerHTML=rows.length?rows.slice((lootHistoryPage-1)*LOOT_PAGE_SIZE,lootHistoryPage*LOOT_PAGE_SIZE).map(x=>`<tr><td><div class="item">${esc(x.item)}</div></td><td>${esc(x.source||"—")}</td><td>${esc(x.date)}</td><td><b>${esc(x.winner)}</b></td><td class="price">${fmt(x.price)} DKP</td><td><span class="badge ${x.status==="Выдан"?"accepted":"cancelled"}">${esc(x.status)}</span></td><td><button class="btn" onclick="lootDetails(${x.id})">Подробнее</button></td></tr>`).join(""):'<tr><td colspan="7" class="empty">Записей не найдено.</td></tr>';
 lootPager('lootHistoryPager',lootHistoryPage,rows.length,'history');
}

/* ===== Лут: склад (v8.10) — умный поиск, фильтры, карточки ===== */
const LOOT_RACE_RU={Cora:"Кора",Bellato:"Беллато",Accretia:"Аккретия",All:"Все расы"};
const LOOT_CAT_RU={armor:"Броня",weapon:"Оружие",accessory:"Аксессуары",other:"Прочее"};
const LOOT_CAT_COLOR={armor:"#8fb8d6",weapon:"#d56b72",accessory:"#d7ae54",other:"#777"};
const LOOT_TYPE_ORDER=["Торс","Голова","Руки","Ноги","Ступни","Однорук","Двурук","Булава","Топор","Копа","Лук","Пулик","ПУ","Посох","Нож","Кольцо","Реликвия","Антиграв","Амулет","Прочее"];
const LOOT_GRADE_ORDER=["Белая","Тип A","Инт","Тип C","СП","Леон","Палмас","Реликт","Эланка"];
let lootView="cards",lootTagSet=new Set(),lootSearchTimer=null;
try{const v=localStorage.getItem("lootView");if(v==="cards"||v==="table")lootView=v}catch(e){}
function lootNorm(s){return String(s==null?"":s).toLowerCase().replace(/ё/g,"е")}
function lootNameTokens(name){return lootNorm(name).replace(/^\s*\d+\s*\(\s*\d+\s*\)/,"").split(/[^a-zа-я0-9+]+/).filter(w=>w.length>=2&&!/^\d+$/.test(w))}
function lootHay(x){return lootNorm([x.name,x.item_type,x.grade,x.notes,x.item_level,x.item_level?x.item_level+" ур":"",x.race,LOOT_RACE_RU[x.race],LOOT_CAT_RU[x.category],x.enhancement==null?"":(x.enhancement?"+"+x.enhancement:"+0"),x.default_cost].filter(v=>v!==null&&v!==undefined&&v!=="").join(" "))}
function lootSearchInput(){clearTimeout(lootSearchTimer);lootSearchTimer=setTimeout(()=>{lootStockPage=1;renderLootStock()},120)}
function lootFilterChanged(){lootStockPage=1;renderLootStock()}
function setLootView(v){lootView=v;try{localStorage.setItem("lootView",v)}catch(e){}lootStockPage=1;renderLootStock()}
function toggleLootTag(t){lootTagSet.has(t)?lootTagSet.delete(t):lootTagSet.add(t);lootStockPage=1;renderLootStock()}
function resetLootFilters(){
 for(const id of ["lootStockSearch","lootCategory","lootType","lootGrade","lootRace"]){const el=document.getElementById(id);if(el)el.value=""}
 const s=document.getElementById("lootSort");if(s)s.value="name";const a=document.getElementById("lootAfford");if(a)a.checked=false;
 lootTagSet.clear();lootStockPage=1;renderLootStock();
}
function lootFillSelect(id,firstLabel,vals){
 const el=document.getElementById(id);if(!el)return;const key=vals.join("|");if(el.dataset.key===key)return;
 const cur=el.value;el.innerHTML=`<option value="">${firstLabel}</option>`+vals.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join("");
 el.value=vals.includes(cur)?cur:"";el.dataset.key=key;
}
function lootOrdered(vals,order){return [...new Set(vals)].sort((a,b)=>{const ia=order.indexOf(a),ib=order.indexOf(b);return (ia<0?999:ia)-(ib<0?999:ib)||String(a).localeCompare(String(b),"ru")})}
function lootMe(){return players.find(p=>p.id===Number(currentProfile?.player_id))}
function lootFiltered(avail,me){
 const q=lootNorm(document.getElementById("lootStockSearch")?.value||"").trim(),toks=q?q.split(/\s+/):[];
 const cat=document.getElementById("lootCategory")?.value||"",type=document.getElementById("lootType")?.value||"",grade=document.getElementById("lootGrade")?.value||"";
 const race=document.getElementById("lootRace")?.value||"",sort=document.getElementById("lootSort")?.value||"name",afford=!!document.getElementById("lootAfford")?.checked;
 const lvl=x=>Number(x.item_level)||0,cost=x=>Number(x.default_cost)||0;
 const rows=avail.filter(x=>{
  if(cat&&x.category!==cat)return false;if(type&&x.item_type!==type)return false;if(grade&&x.grade!==grade)return false;
  if(race){const r=String(x.race||"All");if(race==="All"?r!=="All":(r!==race&&r!=="All"))return false}
  if(afford&&me&&me.dkp<cost(x))return false;
  if(lootTagSet.size){const nt=lootNameTokens(x.name);for(const t of lootTagSet)if(!nt.includes(t))return false}
  if(toks.length){const h=lootHay(x);for(const t of toks)if(!h.includes(t))return false}
  return true;
 });
 const byName=(a,b)=>String(a.name).localeCompare(String(b.name),"ru");
 const cmp={name:byName,slot:(a,b)=>(LOOT_TYPE_ORDER.indexOf(a.item_type)+1||999)-(LOOT_TYPE_ORDER.indexOf(b.item_type)+1||999)||lvl(b)-lvl(a)||byName(a,b),
  price_asc:(a,b)=>cost(a)-cost(b)||byName(a,b),price_desc:(a,b)=>cost(b)-cost(a)||byName(a,b),
  level_desc:(a,b)=>lvl(b)-lvl(a)||byName(a,b),level_asc:(a,b)=>lvl(a)-lvl(b)||byName(a,b),
  stock_desc:(a,b)=>stockRemaining(b)-stockRemaining(a)||byName(a,b)}[sort]||byName;
 return rows.sort(cmp);
}
function lootItemBadges(x){
 const out=[];
 if(x.item_type)out.push(`<span class="lb lb-slot">${esc(x.item_type)}</span>`);
 if(x.grade)out.push(`<span class="lb">${esc(x.grade)}</span>`);
 if(x.enhancement!==null&&x.enhancement!==undefined)out.push(`<span class="lb ${x.enhancement?'lb-enh':''}">${x.enhancement?'+'+x.enhancement:'+0'}</span>`);
 if(x.item_level)out.push(`<span class="lb">${esc(x.item_level)} ур.</span>`);
 if(x.race&&x.race!=="All")out.push(`<span class="lb lb-race">${esc(LOOT_RACE_RU[x.race]||x.race)}</span>`);
 return out.join("")||`<span class="lb">${esc(x.notes||"Без характеристик")}</span>`;
}
function lootItemActions(x,ctx){
 let h="";
 if(ctx.me){const already=ctx.pendingMine.has(Number(x.id)),enough=ctx.me.dkp>=Number(x.default_cost);h+=`<button class="btn ${enough&&!already?'primary':''}" ${enough&&!already?`onclick="requestLoot(${x.id})"`:'disabled'}>${already?'Заявка отправлена':enough?'Хочу забрать':'Не хватает DKP'}</button>`}
 if(ctx.canStaff)h+=`<button class="btn" onclick="editLootItem(${x.id})">Изменить</button>`;
 if(ctx.isAdmin)h+=`<button class="btn danger" onclick="deleteLootItem(${x.id})">Удалить</button>`;
 return h;
}
function lootItemCard(x,ctx){
 const total=Math.max(1,Number(x.stock_total)||1),rem=stockRemaining(x),pct=Math.max(0,Math.min(100,rem/total*100));
 return `<div class="loot-card" style="--c:${LOOT_CAT_COLOR[x.category]||'#777'}"><div class="lc-head"><div class="lc-name">${esc(x.name)}</div><div class="lc-price">${fmt(x.default_cost)}<small>DKP</small></div></div><div class="lc-badges">${lootItemBadges(x)}</div><div class="lc-stock"><span>В наличии: <b>${rem}</b> / ${total}</span><div class="lc-bar"><i style="width:${pct}%"></i></div></div><div class="lc-actions">${lootItemActions(x,ctx)}</div></div>`;
}
function lootItemRow(x,ctx){
 const total=Math.max(1,Number(x.stock_total)||1),rem=stockRemaining(x),issued=stockIssued(x);
 return `<tr><td><div class="loot-item-name">${esc(x.name)}</div><div class="lc-badges" style="margin-top:6px">${lootItemBadges(x)}</div></td><td>${esc(x.item_type||LOOT_CAT_RU[x.category]||x.category)}</td><td class="cyan"><b>${fmt(x.default_cost)} DKP</b></td><td><div class="loot-stock">${rem} / ${total}</div><div class="loot-stock-bar"><i style="width:${Math.max(0,Math.min(100,rem/total*100))}%"></i></div><div class="loot-item-meta">Выдано: ${issued}</div></td><td><div class="actions">${lootItemActions(x,ctx)}</div></td></tr>`;
}
function renderLootStock(){
 const canStaff=canManagePlayers(),isAdmin=currentProfile?.role==="admin",me=lootMe();
 const pendingMine=new Set(lootRequests.filter(r=>r.status==="pending"&&Number(r.player_id)===Number(me?.id)).map(r=>Number(r.item_id)));
 const ctx={me,pendingMine,canStaff,isAdmin};
 const avail=availableLootItems();
 // динамические фильтры (слот / грейд) — только то, что реально есть на складе
 lootFillSelect("lootType","Все слоты",lootOrdered(avail.map(x=>x.item_type).filter(Boolean),LOOT_TYPE_ORDER));
 lootFillSelect("lootGrade","Любой грейд",lootOrdered(avail.map(x=>x.grade).filter(Boolean),LOOT_GRADE_ORDER));
 const aw=document.getElementById("lootAffordWrap");if(aw)aw.hidden=!me;
 // быстрые теги из названий (слова, которые повторяются у 2+ предметов)
 const slotWords=new Set(avail.map(x=>lootNorm(x.item_type)).filter(Boolean)),cnt={};
 avail.forEach(x=>new Set(lootNameTokens(x.name)).forEach(t=>{if(!slotWords.has(t))cnt[t]=(cnt[t]||0)+1}));
 const tags=Object.keys(cnt).filter(t=>cnt[t]>=2||lootTagSet.has(t)).sort((a,b)=>cnt[b]-cnt[a]||a.localeCompare(b,"ru")).slice(0,18);
 document.getElementById("lootChips").innerHTML=tags.map(t=>`<button type="button" class="chip ${lootTagSet.has(t)?'active':''}" onclick="toggleLootTag('${esc(t)}')">${esc(t)} <small>${cnt[t]||0}</small></button>`).join("");
 const filtered=lootFiltered(avail,me),size=lootView==="cards"?24:LOOT_PAGE_SIZE;
 lootStockPage=Math.min(Math.max(1,lootStockPage),Math.max(1,Math.ceil(filtered.length/size)));
 const pageRows=filtered.slice((lootStockPage-1)*size,lootStockPage*size);
 const anyFilter=lootTagSet.size||["lootStockSearch","lootCategory","lootType","lootGrade","lootRace"].some(id=>document.getElementById(id)?.value)||document.getElementById("lootAfford")?.checked||(document.getElementById("lootSort")?.value||"name")!=="name";
 document.getElementById("lootReset").hidden=!anyFilter;
 document.getElementById("lootViewCards").classList.toggle("active",lootView==="cards");document.getElementById("lootViewTable").classList.toggle("active",lootView==="table");
 document.getElementById("catalogCount").textContent=`${avail.length} доступно`;
 document.getElementById("lootSummaryStock").textContent=avail.length;
 document.getElementById("lootSummaryPending").textContent=lootRequests.filter(r=>r.status==='pending').length;
 document.getElementById("lootSummaryIssued").textContent=loot.filter(x=>x.status==='Выдан').length;
 document.getElementById("lootTabPending").textContent=lootRequests.filter(r=>r.status==='pending').length;
 const cards=document.getElementById("lootCards"),tw=document.getElementById("lootTableWrap");
 cards.hidden=lootView!=="cards";tw.hidden=lootView!=="table";
 const emptyHtml='<div class="empty">Нет предметов по выбранным фильтрам.</div>';
 cards.innerHTML=pageRows.length?pageRows.map(x=>lootItemCard(x,ctx)).join(""):emptyHtml;
 document.getElementById("catalogTable").innerHTML=pageRows.length?pageRows.map(x=>lootItemRow(x,ctx)).join(""):'<tr><td colspan="5" class="empty">Нет предметов по выбранным фильтрам.</td></tr>';
 lootPager('lootStockPager',lootStockPage,filtered.length,'stock',size);
}
function renderLoot(){renderLootHistory();renderLootStock();renderLootRequests()}

function auctionItemText(item){if(!item)return "—";return `${item.name} • ${item.item_type}${item.grade?" • "+item.grade:""}${item.enhancement===null||item.enhancement===undefined?"":item.enhancement?" • +"+item.enhancement:" • 0"}`}
let auctionFinalizeBusy=false;
function auctionTimeLeft(a){if(!a?.expires_at)return null;return Math.max(0,Math.ceil((new Date(a.expires_at).getTime()-Date.now())/1000))}
function clockText(sec){sec=Math.max(0,Number(sec)||0);const m=Math.floor(sec/60),s=sec%60;return `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`}
async function autoFinishExpiredAuction(){if(auctionFinalizeBusy)return;const a=auctions.find(x=>x.status==="open"&&x.expires_at&&auctionTimeLeft(x)<=0);if(!a||!auctionBids.some(b=>b.auction_id===a.id))return;auctionFinalizeBusy=true;const {data,error}=await db.rpc("finish_auction",{p_auction_id:a.id});auctionFinalizeBusy=false;if(error){if(!/уже заверш|ещё не истёк/i.test(error.message||""))console.warn(error);return}const r=Array.isArray(data)?data[0]:data;await loadData();const w=players.find(p=>p.id===Number(r?.winner_id));toast(r?.used_roulette?`Время вышло. Ничья решена рулеткой: ${w?.name||"победитель"}`:`Аукцион завершён. Победитель: ${w?.name||"—"}`)}
function tickAuctionClock(){const a=auctions.find(x=>x.status==="open");if(!a)return;const el=document.getElementById("auctionCountdown");if(!a.expires_at){if(el)el.textContent="ЖДЁМ ПЕРВУЮ СТАВКУ";return}const left=auctionTimeLeft(a);if(el)el.textContent=clockText(left);if(left<=0)autoFinishExpiredAuction()}
setInterval(tickAuctionClock,1000);
function auctionStatusText(s){return s==="open"?"Идёт":s==="completed"?"Завершён":"Отменён"}
function renderAuctions(){
 const box=document.getElementById("activeAuction"), hist=document.getElementById("auctionHistoryTable"); if(!box||!hist)return;
 const a=auctions.find(x=>x.status==="open"), canStaff=canManagePlayers();
 if(!a){box.innerHTML='<div class="card empty">Сейчас активного аукциона нет.</div>'}
 else{
  const item=lootItems.find(x=>x.id===a.item_id), bids=auctionBids.filter(x=>x.auction_id===a.id), high=bids.length?Math.max(...bids.map(x=>x.amount)):0;
  const leaders=bids.filter(x=>x.amount===high).map(x=>x.player_id).filter((v,i,ar)=>ar.indexOf(v)===i), me=players.find(p=>p.id===currentProfile?.player_id);
  const next=high?high+a.step_amount:a.start_cost; let myAction="";
  if(me){let bid=next,label=`Поставить ${fmt(next)} DKP`;if(me.dkp<next&&me.dkp>high){bid=me.dkp;label=`ALL-IN ${fmt(me.dkp)} DKP`}else if(me.dkp===high&&high>0&&!leaders.includes(me.id)){bid=high;label=`ALL-IN ${fmt(high)} DKP • ничья`};const ok=me.status==="active"&&me.dkp>=a.start_cost&&((me.dkp>=next)||(me.dkp>=high&&high>0&&!leaders.includes(me.id)));myAction=`<button class="btn primary" ${ok?'onclick="placeAuctionBid('+a.id+')"':'disabled'}>${ok?label:'Недостаточно DKP для следующей ставки'}</button><div class="sub" style="margin-top:7px">Ваш баланс: ${fmt(me.dkp)} DKP</div>`}
  else myAction='<div class="sub">Ваш аккаунт не связан с игроком — ставки недоступны.</div>';
  const topNames=leaders.map(id=>players.find(p=>p.id===id)?.name||`#${id}`);
  const rows=[...bids].sort((x,y)=>y.amount-x.amount||new Date(x.created_at)-new Date(y.created_at)).slice(0,20).map(b=>`<tr><td>${fmtDate(b.created_at)}</td><td><b>${esc(players.find(p=>p.id===b.player_id)?.name||'#'+b.player_id)}</b></td><td class="cyan"><b>${fmt(b.amount)} DKP</b>${b.is_all_in?' <span class="badge pending">ALL-IN</span>':''}</td></tr>`).join("");
  box.innerHTML=`<div class="card" style="padding:18px"><div class="section-head"><div><h2 style="margin-bottom:5px">${esc(auctionItemText(item))}</h2><div class="sub"><span class="live-dot"></span>LIVE • Аукцион #${a.id} • старт ${fmt(a.start_cost)} • шаг ${a.step_percent}% = ${fmt(a.step_amount)} DKP • интервал ${a.bid_interval_seconds||30} сек.</div></div><span class="badge accepted">ИДЁТ</span></div><div class="grid stats" style="grid-template-columns:repeat(4,1fr);margin:16px 0"><div class="card stat"><div class="label">Текущая ставка</div><div class="value yellow">${high?fmt(high):'—'}</div><div class="sub">${high?'DKP':'ставок ещё нет'}</div></div><div class="card stat"><div class="label">Лидер</div><div class="value" style="font-size:18px">${topNames.length?esc(topNames.join(' / ')):'—'}</div><div class="sub">${leaders.length>1?'НИЧЬЯ — после таймера будет рулетка':leaders.length?'текущий лидер':'ожидаем первую ставку'}</div></div><div class="card stat"><div class="label">Следующая ставка</div><div class="value cyan">${fmt(next)}</div><div class="sub">DKP</div></div><div class="card stat"><div class="label">До завершения</div><div class="value" id="auctionCountdown">${a.expires_at?clockText(auctionTimeLeft(a)):'—'}</div><div class="sub">${a.expires_at?'после каждой ставки таймер сбрасывается':'таймер начнётся с первой ставки'}</div></div></div><div class="actions" style="margin-bottom:16px">${myAction}${canStaff?`<button class="btn danger" onclick="cancelAuctionModal(${a.id})">Отменить аукцион</button>`:""}</div><div class="section-head"><h2>Ставки</h2><span class="sub">${bids.length} операций</span></div><div class="table-wrap"><table class="table"><thead><tr><th>Время</th><th>Игрок</th><th>Ставка</th></tr></thead><tbody>${rows||'<tr><td colspan="3" class="empty">Ставок пока нет. Таймер ещё не запущен.</td></tr>'}</tbody></table></div></div>`;setTimeout(tickAuctionClock,0);
 }
 const closed=auctions.filter(x=>x.status!=="open");hist.innerHTML=closed.length?closed.map(a=>{const item=lootItems.find(x=>x.id===a.item_id),w=players.find(p=>p.id===a.winner_id);return `<tr><td><b>${esc(item?.name||'—')}</b></td><td>${fmtDate(a.created_at)}</td><td>${fmt(a.start_cost)} DKP</td><td class="yellow">${a.winning_bid==null?'—':fmt(a.winning_bid)+' DKP'}</td><td>${esc(w?.name||'—')}</td><td><span class="badge ${a.status==='completed'?'accepted':'cancelled'}">${auctionStatusText(a.status)}</span></td><td><button class="btn" onclick="auctionDetails(${a.id})">Подробнее</button></td></tr>`}).join(""):'<tr><td colspan="7" class="empty">Завершённых аукционов пока нет.</td></tr>';
}
function newAuction(){if(!canManagePlayers())return toast("Недостаточно прав");if(auctions.some(a=>a.status==="open"))return toast("Сначала завершите текущий аукцион");if(!availableLootItems().length)return toast("Нет доступных предметов");showModal("Начать аукцион","Таймер стартует после первой ставки и полностью сбрасывается после каждой новой ставки.",`<form onsubmit="createAuction(event)"><div class="form-grid"><div class="field full"><label>Предмет *</label><select class="select" id="aucItem" style="width:100%" onchange="syncAuctionCost()">${availableLootItems().map(x=>`<option value="${x.id}">${esc(auctionItemText(x))} (${stockRemaining(x)} шт.)</option>`).join('')}</select></div><div class="field"><label>Стартовая цена *</label><input class="input" id="aucStart" type="number" min="0" step="1" style="width:100%"></div><div class="field"><label>Шаг, % от старта *</label><select class="select" id="aucStep" style="width:100%"><option value="5">5%</option><option value="10" selected>10%</option><option value="20">20%</option></select></div><div class="field"><label>Интервал после последней ставки *</label><select class="select" id="aucInterval" style="width:100%" onchange="toggleCustomAuctionInterval()"><option value="15">15 секунд</option><option value="30" selected>30 секунд</option><option value="60">1 минута</option><option value="120">2 минуты</option><option value="300">5 минут</option><option value="custom">Своё значение</option></select></div><div class="field" id="aucCustomWrap" style="display:none"><label>Свой интервал, секунд</label><input class="input" id="aucCustomInterval" type="number" min="10" max="600" step="1" value="30" style="width:100%"></div><div class="field full"><div class="sub">После первой ставки начинается обратный отсчёт. Каждая новая ставка запускает полный интервал заново. Когда время истекает, текущий лидер автоматически получает предмет и с него списывается финальная ставка. При равной максимальной ALL-IN ставке используется серверная рулетка.</div></div></div><div class="actions" style="margin-top:18px"><button class="btn primary" id="aucCreateBtn">Начать аукцион</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`);syncAuctionCost()}
function toggleCustomAuctionInterval(){const v=document.getElementById("aucInterval")?.value,w=document.getElementById("aucCustomWrap");if(w)w.style.display=v==="custom"?"block":"none"}
function syncAuctionCost(){const x=lootItems.find(i=>i.id===Number(document.getElementById("aucItem")?.value));if(x&&document.getElementById("aucStart"))document.getElementById("aucStart").value=x.default_cost}
async function createAuction(e){e.preventDefault();const item=Number(document.getElementById("aucItem").value),start=Number(document.getElementById("aucStart").value),step=Number(document.getElementById("aucStep").value),raw=document.getElementById("aucInterval").value,interval=Number(raw==="custom"?document.getElementById("aucCustomInterval").value:raw);if(!Number.isInteger(start)||start<0)return toast("Проверьте стартовую цену");if(!Number.isInteger(interval)||interval<10||interval>600)return toast("Интервал должен быть от 10 до 600 секунд");const btn=document.getElementById("aucCreateBtn");btn.disabled=true;btn.textContent="Создание...";const {error}=await db.rpc("create_auction",{p_item_id:item,p_start_cost:start,p_step_percent:step,p_bid_interval_seconds:interval});if(error){btn.disabled=false;btn.textContent="Начать аукцион";return toast("Ошибка: "+error.message)}closeModal();toast("Аукцион начат. Таймер запустится после первой ставки");await loadData();go("auctions")}
async function placeAuctionBid(id){const {data,error}=await db.rpc("place_auction_bid",{p_auction_id:id});if(error)return toast("Ошибка: "+error.message);toast(`Ставка ${fmt(data)} DKP принята`);await loadData();go("auctions")}
async function finishAuction(id){const a=auctions.find(x=>x.id===id),b=auctionBids.filter(x=>x.auction_id===id);if(!b.length)return toast("Ставок ещё нет");const high=Math.max(...b.map(x=>x.amount)),leaders=[...new Set(b.filter(x=>x.amount===high).map(x=>x.player_id))];const msg=leaders.length>1?`Максимальная ставка ${fmt(high)} DKP у ${leaders.length} игроков. После подтверждения Supabase ОДИН РАЗ выберет победителя рулеткой и сразу спишет DKP. Продолжить?`:`Завершить аукцион? Победитель получит предмет за ${fmt(high)} DKP.`;if(!confirm(msg))return;const {data,error}=await db.rpc("finish_auction",{p_auction_id:id});if(error)return toast("Ошибка: "+error.message);await loadData();const r=Array.isArray(data)?data[0]:data,w=players.find(p=>p.id===Number(r?.winner_id));showModal(r?.used_roulette?"Результат рулетки":"Аукцион завершён",`${w?.name||'Победитель'} • ${fmt(r?.winning_bid||high)} DKP`,`<div class="card stat" style="text-align:center;padding:30px"><div class="label">${r?.used_roulette?'ПОБЕДИТЕЛЬ РУЛЕТКИ':'ПОБЕДИТЕЛЬ АУКЦИОНА'}</div><div class="value" style="font-size:32px;margin:12px 0">${esc(w?.name||'—')}</div><div class="yellow"><b>${fmt(r?.winning_bid||high)} DKP</b></div></div><div class="sub" style="margin-top:12px">Результат уже сохранён в Supabase. Повторно прокрутить эту рулетку нельзя.</div><div style="margin-top:18px"><button class="btn primary" onclick="closeModal();go('loot')">К истории лута</button></div>`);renderAuctions()}
function cancelAuctionModal(id){showModal("Отменить аукцион","Ставки не списывают DKP, поэтому при отмене возврат не требуется.",`<form onsubmit="cancelAuction(event,${id})"><div class="field"><label>Причина *</label><input class="input" id="aucCancelReason" required maxlength="200" style="width:100%"></div><div class="actions" style="margin-top:18px"><button class="btn danger">Отменить аукцион</button><button class="btn" type="button" onclick="closeModal()">Назад</button></div></form>`)}
async function cancelAuction(e,id){e.preventDefault();const reason=document.getElementById("aucCancelReason").value.trim();const {error}=await db.rpc("cancel_auction",{p_auction_id:id,p_reason:reason});if(error)return toast("Ошибка: "+error.message);closeModal();toast("Аукцион отменён");await loadData();go("auctions")}
function auctionDetails(id){const a=auctions.find(x=>x.id===id);if(!a)return;const item=lootItems.find(x=>x.id===a.item_id),bs=auctionBids.filter(x=>x.auction_id===id).sort((x,y)=>new Date(x.created_at)-new Date(y.created_at));showModal(`Аукцион #${a.id}`,auctionItemText(item),`<div class="participant"><span>Старт</span><b>${fmt(a.start_cost)} DKP</b></div><div class="participant"><span>Шаг</span><b>${a.step_percent}% = ${fmt(a.step_amount)} DKP</b></div><div class="participant"><span>Интервал</span><b>${a.bid_interval_seconds||30} сек.</b></div><div class="participant"><span>Статус</span><b>${auctionStatusText(a.status)}</b></div>${a.winning_bid!=null?`<div class="participant"><span>Финальная ставка</span><b class="yellow">${fmt(a.winning_bid)} DKP</b></div>`:''}${a.winner_id?`<div class="participant"><span>Победитель</span><b>${esc(players.find(p=>p.id===a.winner_id)?.name||'#'+a.winner_id)}</b></div>`:''}${a.cancel_reason?`<div class="participant"><span>Причина отмены</span><b>${esc(a.cancel_reason)}</b></div>`:''}<div class="section-head" style="margin-top:18px"><h2>История ставок</h2></div>${bs.map(b=>`<div class="participant"><span>${fmtDate(b.created_at)} • ${esc(players.find(p=>p.id===b.player_id)?.name||'#'+b.player_id)}</span><b class="cyan">${fmt(b.amount)} DKP${b.is_all_in?' • ALL-IN':''}</b></div>`).join('')||'<div class="empty">Ставок нет.</div>'}`)}



const roulettePalette=['#e53935','#fb8c00','#fdd835','#43a047','#00acc1','#1e88e5','#3949ab','#8e24aa','#d81b60','#6d4c41','#7cb342','#00897b','#5e35b1','#c0ca33','#f4511e','#039be5','#ad1457','#546e7a','#7e57c2','#26a69a','#ef6c00','#9e9d24','#00838f','#c62828','#2e7d32','#1565c0','#6a1b9a','#283593','#558b2f','#0277bd','#4527a0','#bf360c','#880e4f','#4e342e','#37474f','#33691e','#006064','#311b92','#b71c1c','#827717','#01579b','#1b5e20','#4a148c','#e65100','#263238','#00695c','#512da8','#c2185b','#455a64'];
function rouletteModeText(m){return m==='winner'?'Победитель':'На выбывание'}
function rouletteStatusText(s){return s==='open'?'Готова':s==='running'?'Идёт':s==='completed'?'Завершена':'Отменена'}
function roulettePlayerName(id){return players.find(p=>p.id===Number(id))?.name||`#${id}`}
function manualEntryName(id){return manualRouletteEntries.find(e=>Number(e.id)===Number(id))?.display_name||`#${id}`}
function rouletteColor(playerId,gameId){const ids=rouletteEntries.filter(e=>e.roulette_id===gameId).map(e=>Number(e.player_id)).sort((a,b)=>a-b);return roulettePalette[Math.max(0,ids.indexOf(Number(playerId)))%roulettePalette.length]}
function manualColor(entryId,gameId){const es=manualRouletteEntries.filter(e=>Number(e.roulette_id)===Number(gameId)).sort((a,b)=>a.sort_order-b.sort_order);return roulettePalette[Math.max(0,es.findIndex(e=>Number(e.id)===Number(entryId)))%roulettePalette.length]}
function genericWheelHtml(ids,nameFn,colorFn,wheelId='standaloneWheel'){
 const n=ids.length;if(!n)return '<div class="empty">Участников пока нет.</div>';const step=360/n;
 const stops=ids.map((id,i)=>`${colorFn(id)} ${i*step}deg ${(i+1)*step}deg`).join(',');
 const labels=ids.map((id,i)=>{const center=(i+.5)*step;return `<div class="game-wheel-label" style="transform:rotate(${center-90}deg) translateX(42px)"><span style="transform:rotate(${90-center}deg)">${esc(nameFn(id))}</span></div>`}).join('');
 return `<div class="roulette-stage"><div class="roulette-pointer">▼</div><div class="game-wheel" id="${wheelId}" style="background:conic-gradient(from 0deg,${stops})">${labels}<div class="game-wheel-center">BM</div></div></div>`;
}
function rouletteWheelHtml(ids,gameId,wheelId='standaloneWheel'){return genericWheelHtml(ids,roulettePlayerName,id=>rouletteColor(id,gameId),wheelId)}
function manualWheelHtml(ids,gameId,wheelId='standaloneWheel'){return genericWheelHtml(ids,manualEntryName,id=>manualColor(id,gameId),wheelId)}
function renderRoulette(){
 const box=document.getElementById('activeRoulette'),hist=document.getElementById('rouletteHistoryTable');if(!box||!hist)return;
 const dg=rouletteGames.find(x=>['open','running'].includes(x.status)),mg=manualRouletteGames.find(x=>['open','running'].includes(x.status));
 if(mg)renderManualRouletteActive(box,mg); else if(dg)renderDkpRouletteActive(box,dg); else box.innerHTML='<div class="card empty">Сейчас активной рулетки нет.</div>';
 const rows=[];
 rouletteGames.filter(x=>['completed','cancelled'].includes(x.status)).forEach(g=>{const es=rouletteEntries.filter(e=>e.roulette_id===g.id);rows.push({date:g.created_at,html:`<tr><td><b>${esc(g.title)}</b><div class="sub">DKP</div></td><td>${rouletteModeText(g.mode)}</td><td>${es.length}</td><td>${fmt(g.entry_cost)} DKP</td><td>${g.winner_id?`<b>${esc(roulettePlayerName(g.winner_id))}</b>`:'—'}</td><td><span class="badge ${g.status==='completed'?'accepted':'cancelled'}">${rouletteStatusText(g.status)}</span></td><td><button class="btn" onclick="rouletteDetails(${g.id})">Подробнее</button></td></tr>`})});
 manualRouletteGames.filter(x=>['completed','cancelled'].includes(x.status)).forEach(g=>{const es=manualRouletteEntries.filter(e=>e.roulette_id===g.id);rows.push({date:g.created_at,html:`<tr><td><b>${esc(g.title)}</b><div class="sub">РУЧНАЯ / БЕСПЛАТНО</div></td><td>${rouletteModeText(g.mode)}</td><td>${es.length}</td><td>Бесплатно</td><td>${g.winner_entry_id?`<b>${esc(manualEntryName(g.winner_entry_id))}</b>`:'—'}</td><td><span class="badge ${g.status==='completed'?'accepted':'cancelled'}">${rouletteStatusText(g.status)}</span></td><td><button class="btn" onclick="manualRouletteDetails(${g.id})">Подробнее</button></td></tr>`})});
 rows.sort((a,b)=>new Date(b.date)-new Date(a.date));hist.innerHTML=rows.length?rows.map(x=>x.html).join(''):'<tr><td colspan="7" class="empty">Истории пока нет.</td></tr>';
}
function renderDkpRouletteActive(box,g){
 const canStaff=canManagePlayers(),me=players.find(p=>p.id===currentProfile?.player_id),entries=rouletteEntries.filter(e=>e.roulette_id===g.id),active=entries.filter(e=>e.is_active),joined=me&&entries.some(e=>e.player_id===me.id),full=entries.length>=g.max_players;
 const legend=entries.map(e=>`<div class="roulette-chip" style="opacity:${e.is_active?1:.35}"><span class="roulette-color" style="background:${rouletteColor(e.player_id,g.id)}"></span>${esc(roulettePlayerName(e.player_id))}${e.is_active?'':' • выбыл'}</div>`).join('');
 const rounds=rouletteRounds.filter(r=>r.roulette_id===g.id).sort((a,b)=>a.round_no-b.round_no);let action='';
 if(g.status==='open'){if(me&&!joined)action=`<button class="btn primary" ${full||me.dkp<g.entry_cost?'disabled':''} onclick="joinRoulette(${g.id})">${full?'Мест нет':me.dkp<g.entry_cost?'Недостаточно DKP':`Участвовать — ${fmt(g.entry_cost)} DKP`}</button>`;else if(joined)action='<span class="badge accepted">ВЫ УЧАСТВУЕТЕ</span>';else if(!me)action='<span class="sub">Аккаунт не связан с игроком.</span>';if(canStaff)action+=` <button class="btn" ${entries.length<2?'disabled':''} onclick="startRoulette(${g.id})">Начать</button> <button class="btn danger" onclick="cancelRoulette(${g.id})">Отменить</button>`}
 else if(g.status==='running'&&canStaff)action=`<button class="btn primary" ${rouletteSpinBusy?'disabled':''} onclick="spinStandaloneRoulette(${g.id})">${g.mode==='winner'?'КРУТИТЬ':'КРУТИТЬ ДАЛЬШЕ'}</button> <button class="btn danger" onclick="cancelRoulette(${g.id})">Отменить</button>`;
 const ids=(g.status==='running'?active:entries).map(e=>e.player_id);box.innerHTML=`<div class="card" style="padding:18px"><div class="section-head"><div><h2>${esc(g.title)}</h2><div class="sub">DKP • ${rouletteModeText(g.mode)} • вход ${fmt(g.entry_cost)} DKP • прокрут ${g.spin_seconds} сек. • ${entries.length}/${g.max_players}</div></div><span class="badge accepted">${rouletteStatusText(g.status)}</span></div>${ids.length>=2?rouletteWheelHtml(ids,g.id):'<div class="empty">Для запуска нужно минимум 2 участника.</div>'}<div class="roulette-legend">${legend}</div><div class="actions">${action}</div>${rounds.length?`<div class="section-head" style="margin-top:18px"><h2>Раунды</h2></div>${rounds.map(r=>`<div class="participant"><span>Раунд ${r.round_no}</span><b>${r.result_type==='winner'?'Победитель':'Выбыл'}: ${esc(roulettePlayerName(r.selected_player_id))}</b></div>`).join('')}`:''}</div>`;
}
function renderManualRouletteActive(box,g){
 const canStaff=canManagePlayers(),entries=manualRouletteEntries.filter(e=>e.roulette_id===g.id).sort((a,b)=>a.sort_order-b.sort_order),active=entries.filter(e=>e.is_active),rounds=manualRouletteRounds.filter(r=>r.roulette_id===g.id).sort((a,b)=>a.round_no-b.round_no),ids=(g.status==='running'?active:entries).map(e=>e.id);
 const legend=entries.map(e=>`<div class="roulette-chip" style="opacity:${e.is_active?1:.35}"><span class="roulette-color" style="background:${manualColor(e.id,g.id)}"></span>${esc(e.display_name)}${e.is_active?'':' • выбыл'}</div>`).join('');let action='';
 if(canStaff&&g.status==='open')action=`<button class="btn primary" onclick="startManualRoulette(${g.id})">НАЧАТЬ</button> <button class="btn danger" onclick="cancelManualRoulette(${g.id})">Отменить</button>`;
 else if(canStaff&&g.status==='running')action=`<button class="btn primary" ${rouletteSpinBusy?'disabled':''} onclick="spinManualRoulette(${g.id})">${g.mode==='winner'?'КРУТИТЬ':'КРУТИТЬ ДАЛЬШЕ'}</button> <button class="btn danger" onclick="cancelManualRoulette(${g.id})">Отменить</button>`;
 box.innerHTML=`<div class="card" style="padding:18px"><div class="section-head"><div><h2>${esc(g.title)}</h2><div class="sub">РУЧНАЯ / БЕСПЛАТНО • ${rouletteModeText(g.mode)} • ${entries.length} участников • прокрут ${g.spin_seconds} сек.</div></div><span class="badge accepted">${rouletteStatusText(g.status)}</span></div>${manualWheelHtml(ids,g.id)}<div class="roulette-legend">${legend}</div><div class="actions">${action}</div>${rounds.length?`<div class="section-head" style="margin-top:18px"><h2>Раунды</h2></div>${rounds.map(r=>`<div class="participant"><span>Раунд ${r.round_no}</span><b>${r.result_type==='winner'?'Победитель':'Выбыл'}: ${esc(manualEntryName(r.selected_entry_id))}</b></div>`).join('')}`:''}</div>`;
}
function newRouletteGame(){if(!canManagePlayers())return toast('Недостаточно прав');if(rouletteGames.some(g=>['open','running'].includes(g.status))||manualRouletteGames.some(g=>['open','running'].includes(g.status)))return toast('Сначала завершите текущую рулетку');showModal('Создать рулетку','Выберите обычную DKP-регистрацию или бесплатный ручной список.',`<form onsubmit="createRouletteGame(event)"><div class="form-grid"><div class="field full"><label>Тип участников *</label><select class="select" id="rgType" onchange="toggleRouletteCreateType()" style="width:100%"><option value="dkp">Игроки гильдии / DKP</option><option value="manual">Ручной список / бесплатно</option></select></div><div class="field full"><label>Название *</label><input class="input" id="rgTitle" value="Розыгрыш" maxlength="80" required style="width:100%"></div><div class="field"><label>Режим *</label><select class="select" id="rgMode" style="width:100%"><option value="winner">Победитель — 1 прокрут</option><option value="elimination">На выбывание</option></select></div><div class="field"><label>Время прокрута, сек. *</label><input class="input" id="rgSpin" type="number" min="2" max="60" value="8" required style="width:100%"></div><div id="rgDkpFields" class="field full"><div class="form-grid"><div class="field"><label>Количество мест *</label><input class="input" id="rgMax" type="number" min="2" max="50" value="10" style="width:100%"></div><div class="field"><label>Вход, DKP *</label><input class="input" id="rgCost" type="number" min="0" step="1" value="100" style="width:100%"></div></div></div><div id="rgManualFields" class="field full hidden"><label>Ники участников — по одному в строке или через запятую *</label><textarea class="input" id="rgNames" rows="10" placeholder="Arian&#10;BeTeP&#10;EnemyCora&#10;StreamViewer" style="width:100%;resize:vertical"></textarea><div class="sub" style="margin-top:6px">От 2 до 50 ников. Аккаунты BadManners не нужны, DKP не списывается.</div></div></div><div class="actions" style="margin-top:18px"><button class="btn primary">Создать</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`)}
function toggleRouletteCreateType(){const manual=document.getElementById('rgType')?.value==='manual';document.getElementById('rgDkpFields')?.classList.toggle('hidden',manual);document.getElementById('rgManualFields')?.classList.toggle('hidden',!manual)}
async function createRouletteGame(e){e.preventDefault();const type=document.getElementById('rgType').value,title=document.getElementById('rgTitle').value.trim(),mode=document.getElementById('rgMode').value,spin=Number(document.getElementById('rgSpin').value);let error;if(type==='manual'){const names=document.getElementById('rgNames').value.split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);if(names.length<2||names.length>50)return toast('Нужно от 2 до 50 ников');({error}=await db.rpc('create_manual_roulette',{p_title:title,p_mode:mode,p_spin_seconds:spin,p_names:names}))}else{const max=Number(document.getElementById('rgMax').value),cost=Number(document.getElementById('rgCost').value);({error}=await db.rpc('create_roulette',{p_title:title,p_mode:mode,p_max_players:max,p_entry_cost:cost,p_spin_seconds:spin}))}if(error)return toast('Ошибка: '+error.message);closeModal();await loadData();go('roulette')}
async function joinRoulette(id){const {error}=await db.rpc('join_roulette',{p_roulette_id:id});if(error)return toast('Ошибка: '+error.message);toast('Вы участвуете в рулетке');await loadData();go('roulette')}
async function startRoulette(id){if(!confirm('Закрыть набор участников и запустить рулетку?'))return;const {error}=await db.rpc('start_roulette',{p_roulette_id:id});if(error)return toast('Ошибка: '+error.message);await loadData();go('roulette')}
async function cancelRoulette(id){if(!confirm('Отменить эту рулетку?'))return;const {error}=await db.rpc('cancel_roulette',{p_roulette_id:id});if(error)return toast('Ошибка: '+error.message);await loadData();go('roulette')}
async function startManualRoulette(id){const {error}=await db.rpc('start_manual_roulette',{p_roulette_id:id});if(error)return toast('Ошибка: '+error.message);await loadData();go('roulette')}
async function cancelManualRoulette(id){if(!confirm('Отменить эту рулетку?'))return;const {error}=await db.rpc('cancel_manual_roulette',{p_roulette_id:id});if(error)return toast('Ошибка: '+error.message);await loadData();go('roulette')}
function animateGenericSpin(ids,selected,spinSeconds,wheelId,result,nameFn,mode,winnerId,winnerNameFn){const idx=ids.map(Number).indexOf(Number(selected)),step=360/ids.length,center=(idx+.5)*step,turns=6+Math.max(0,Math.floor(spinSeconds/3)),rotation=turns*360-center,wheel=document.getElementById(wheelId);if(wheel){wheel.style.setProperty('--spin-time',`${spinSeconds}s`);requestAnimationFrame(()=>requestAnimationFrame(()=>{wheel.classList.add('spinning');wheel.style.transform=`rotate(${rotation}deg)`}))}setTimeout(async()=>{if(result)result.innerHTML=mode==='winner'?`ПОБЕДИТЕЛЬ: <span class="yellow">${esc(nameFn(selected))}</span>`:`ВЫБЫВАЕТ: <span class="yellow">${esc(nameFn(selected))}</span>`;rouletteSpinBusy=false;await loadData();if(winnerId&&result&&mode!=='winner')result.innerHTML+=`<div style="margin-top:10px">ПОБЕДИТЕЛЬ: <span class="yellow">${esc(winnerNameFn(winnerId))}</span></div>`;},spinSeconds*1000+150)}
async function spinStandaloneRoulette(id){if(rouletteSpinBusy)return;const g=rouletteGames.find(x=>x.id===id);if(!g)return;const active=rouletteEntries.filter(e=>e.roulette_id===id&&e.is_active),ids=active.map(e=>e.player_id);if(ids.length<2)return toast('Недостаточно участников');rouletteSpinBusy=true;showModal('РУЛЕТКА',g.mode==='winner'?'Определяем победителя':'Раунд на выбывание',rouletteWheelHtml(ids,g.id,'liveGameWheel')+'<div class="roulette-result" id="gameSpinResult">КРУТИМ...</div>');const {data,error}=await db.rpc('spin_roulette',{p_roulette_id:id});if(error){rouletteSpinBusy=false;closeModal();return toast('Ошибка: '+error.message)}const r=Array.isArray(data)?data[0]:data;animateGenericSpin(ids,Number(r.selected_player_id),g.spin_seconds,'liveGameWheel',document.getElementById('gameSpinResult'),roulettePlayerName,g.mode,Number(r.winner_id||0),roulettePlayerName)}
async function spinManualRoulette(id){if(rouletteSpinBusy)return;const g=manualRouletteGames.find(x=>x.id===id);if(!g)return;const active=manualRouletteEntries.filter(e=>e.roulette_id===id&&e.is_active).sort((a,b)=>a.sort_order-b.sort_order),ids=active.map(e=>e.id);if(ids.length<2)return toast('Недостаточно участников');rouletteSpinBusy=true;showModal('РУЛЕТКА',g.mode==='winner'?'Определяем победителя':'Раунд на выбывание',manualWheelHtml(ids,g.id,'liveManualWheel')+'<div class="roulette-result" id="manualSpinResult">КРУТИМ...</div>');const {data,error}=await db.rpc('spin_manual_roulette',{p_roulette_id:id});if(error){rouletteSpinBusy=false;closeModal();return toast('Ошибка: '+error.message)}const r=Array.isArray(data)?data[0]:data;animateGenericSpin(ids,Number(r.selected_entry_id),g.spin_seconds,'liveManualWheel',document.getElementById('manualSpinResult'),manualEntryName,g.mode,Number(r.winner_entry_id||0),manualEntryName)}
function rouletteDetails(id){const g=rouletteGames.find(x=>x.id===id);if(!g)return;const es=rouletteEntries.filter(e=>e.roulette_id===id),rs=rouletteRounds.filter(r=>r.roulette_id===id).sort((a,b)=>a.round_no-b.round_no);showModal(`Рулетка #${g.id}`,g.title,`<div class="participant"><span>Тип</span><b>DKP</b></div><div class="participant"><span>Режим</span><b>${rouletteModeText(g.mode)}</b></div><div class="participant"><span>Вход</span><b>${fmt(g.entry_cost)} DKP</b></div><div class="participant"><span>Участники</span><b>${es.length}</b></div>${rs.map(r=>`<div class="participant"><span>Раунд ${r.round_no}</span><b>${r.result_type==='winner'?'Победитель':'Выбыл'}: ${esc(roulettePlayerName(r.selected_player_id))}</b></div>`).join('')}${g.winner_id?`<div class="participant"><span>Итоговый победитель</span><b class="yellow">${esc(roulettePlayerName(g.winner_id))}</b></div>`:''}`)}
function manualRouletteDetails(id){const g=manualRouletteGames.find(x=>x.id===id);if(!g)return;const es=manualRouletteEntries.filter(e=>e.roulette_id===id).sort((a,b)=>a.sort_order-b.sort_order),rs=manualRouletteRounds.filter(r=>r.roulette_id===id).sort((a,b)=>a.round_no-b.round_no);showModal(`Ручная рулетка #${g.id}`,g.title,`<div class="participant"><span>Тип</span><b>РУЧНАЯ / БЕСПЛАТНО</b></div><div class="participant"><span>Режим</span><b>${rouletteModeText(g.mode)}</b></div><div class="participant"><span>Участники</span><b>${es.length}</b></div><div class="roulette-legend">${es.map(e=>`<div class="roulette-chip"><span class="roulette-color" style="background:${manualColor(e.id,g.id)}"></span>${esc(e.display_name)}</div>`).join('')}</div>${rs.map(r=>`<div class="participant"><span>Раунд ${r.round_no}</span><b>${r.result_type==='winner'?'Победитель':'Выбыл'}: ${esc(manualEntryName(r.selected_entry_id))}</b></div>`).join('')}${g.winner_entry_id?`<div class="participant"><span>Итоговый победитель</span><b class="yellow">${esc(manualEntryName(g.winner_entry_id))}</b></div>`:''}`)}

function setupRealtime(){
 if(realtimeChannel) db.removeChannel(realtimeChannel);
 realtimeChannel=db.channel('badmanners-live-v83')
  .on('postgres_changes',{event:'*',schema:'public',table:'auction_bids'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'auctions'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'dkp_transactions'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'loot_requests'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'daily_reward_claims'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'guild_cash_transactions'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'guild_cash_distribution_players'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'roulette_games'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'roulette_entries'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'roulette_rounds'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'manual_roulette_games'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'manual_roulette_entries'},queueRealtimeReload)
  .on('postgres_changes',{event:'*',schema:'public',table:'manual_roulette_rounds'},queueRealtimeReload)
  .subscribe(status=>{if(status==='SUBSCRIBED')console.log('BadManners LIVE connected')});
}
// v8.7.8: independent 3-second fallback for live auction updates.
// Reads only auction tables; never reloads the page or changes balances.
let auctionPollBusy=false;
let auctionPollStarted=false;
async function refreshAuctionLive(){
 if(auctionPollBusy || !currentUser || document.hidden || !document.getElementById('auctions')?.classList.contains('active'))return;
 auctionPollBusy=true;
 try{
  const [a,b]=await Promise.all([
   db.from('auctions').select('id,item_id,start_cost,step_percent,step_amount,bid_interval_seconds,expires_at,status,winner_id,winning_bid,loot_id,created_at,closed_at,cancelled_at,cancel_reason,roulette_used,roulette_started_at,roulette_participants').order('created_at',{ascending:false}),
   db.from('auction_bids').select('id,auction_id,player_id,amount,is_all_in,created_at').order('created_at',{ascending:false})
  ]);
  if(a.error || b.error)throw a.error||b.error;
  const nextAuctions=a.data||[], nextBids=b.data||[];
  const signature=x=>JSON.stringify(x);
  if(signature(nextAuctions)!==signature(auctions) || signature(nextBids)!==signature(auctionBids)){
   auctions=nextAuctions;auctionBids=nextBids;renderAuctions();
  }
 }catch(err){console.warn('BadManners auction refresh:',err)}
 finally{auctionPollBusy=false}
}
function startAuctionPolling(){
 if(auctionPollStarted)return;
 auctionPollStarted=true;
 setInterval(refreshAuctionLive,3000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshAuctionLive()});
}
function queueRealtimeReload(){
 clearTimeout(realtimeReloadTimer);
 realtimeReloadTimer=setTimeout(async()=>{try{await loadData()}catch(e){console.warn('Realtime refresh:',e)}},120);
}
function maybeShowLatestRoulette(){
 const a=auctions.find(x=>x.status==='completed'&&x.roulette_used&&x.winner_id&&x.roulette_started_at);
 if(!a||rouletteShown.has(a.id))return;
 const age=Date.now()-new Date(a.roulette_started_at).getTime();
 if(age>45000)return;
 rouletteShown.add(a.id);
 setTimeout(()=>showRouletteAnimation(a),150);
}
function showRouletteAnimation(a){
 const ids=[...new Set((a.roulette_participants||[]).map(Number))];
 if(ids.length<2)return;
 const names=ids.map(id=>players.find(p=>p.id===id)?.name||`#${id}`);
 const winnerIndex=Math.max(0,ids.indexOf(Number(a.winner_id)));
 // Минимум 12 визуальных секторов. Количество всегда кратно числу участников,
 // поэтому каждый получает одинаковое число секторов и визуально равный шанс.
 const sectorCount=Math.max(12,Math.ceil(12/ids.length)*ids.length);
 const step=360/sectorCount;
 const winnerSectors=[];
 let pieces='';
 for(let i=0;i<sectorCount;i++){
   const participantIndex=i%ids.length;
   if(participantIndex===winnerIndex)winnerSectors.push(i);
   const center=i*step+step/2;
   pieces+=`<div class="roulette-divider" style="transform:rotate(${i*step}deg)"></div>`;
   pieces+=`<div class="roulette-name" style="transform:rotate(${center}deg) translateX(28px)"><span>${esc(names[participantIndex])}</span></div>`;
 }
 showModal('РУЛЕТКА',`Равная максимальная ставка • ${fmt(a.winning_bid)} DKP`,`<div class="roulette-stage"><div class="roulette-pointer">▼</div><div class="roulette-wheel" id="rouletteWheel">${pieces}<div class="roulette-center">BM</div></div><div class="roulette-result" id="rouletteResult">КРУТИМ...</div></div>`);
 const wheel=document.getElementById('rouletteWheel');
 const result=document.getElementById('rouletteResult');
 // Цвет каждого сектора строится по тем же границам, что и разделители.
 // Поэтому фон и линии всегда совпадают даже если участников/секторов станет больше.
 const sectorColors=[];
 for(let i=0;i<sectorCount;i++){
   const c=i%2===0?'#151515':'#292929';
   sectorColors.push(`${c} ${i*step}deg ${(i+1)*step}deg`);
 }
 wheel.style.background=`conic-gradient(from 0deg,${sectorColors.join(',')})`;
 // Выбираем один из секторов победителя только для красивой точки остановки.
 // Сам победитель уже зафиксирован Supabase. Указатель находится сверху (-90°),
 // поэтому центр выигрышного сектора поворачиваем именно под верхний указатель.
 const stopSector=winnerSectors[Math.abs(Number(a.id)||0)%winnerSectors.length];
 const targetCenter=stopSector*step+step/2;
 const alignToPointer=((270-targetCenter)%360+360)%360;
 const finalDeg=360*8+alignToPointer;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{wheel.classList.add('spinning');wheel.style.transform=`rotate(${finalDeg}deg)`;}));
 setTimeout(()=>{if(result)result.innerHTML=`ПОБЕДИТЕЛЬ: <span class="yellow">${esc(names[winnerIndex])}</span>`;},6100);
}

function renderHistory(){
 document.getElementById("historyTable").innerHTML=history.length?history.map(r=>`<tr><td>${esc(r[0])}</td><td><b>${esc(r[1])}</b></td><td>${esc(r[2])}</td><td class="${r[3].startsWith("+")?"positive":"yellow"}"><b>${esc(r[3])}</b></td></tr>`).join(""):'<tr><td colspan="4" class="empty">Операций DKP пока нет.</td></tr>';
}
function eventDetails(id){
 const e=events.find(x=>x.id===id); if(!e)return;
 const rows=(e.participants||[]).map(p=>`<div class="participant"><span>${esc(p.name)}</span><span class="cyan">+${fmt(p.dkp)}</span></div>`).join("")||'<div class="empty">Участников нет.</div>';
 showModal(esc(e.name),`${esc(e.start)} • ${esc(e.status)}`,`<div class="grid stats" style="grid-template-columns:repeat(3,1fr);margin-bottom:18px"><div class="card stat"><div class="label">Участники</div><div class="value">${e.count}</div></div><div class="card stat"><div class="label">Базовый DKP</div><div class="value cyan">${fmt(e.dkp)}</div></div><div class="card stat"><div class="label">Статус</div><div class="value" style="font-size:17px">${esc(e.status)}</div></div></div><b style="font-size:12px;color:#8ba6b5">УЧАСТНИКИ И НАЧИСЛЕНИЯ</b>${rows}<div style="margin-top:18px"><button class="btn" onclick="closeModal()">Закрыть</button></div>`);
}
const PLAYER_LOOT_CATS={
 armor:{label:"Броня",color:"#3f7ee8"},
 weapon:{label:"Оружие",color:"#ff8a18"},
 accessory:{label:"Бижутерия",color:"#e45858"},
 other:{label:"Прочее",color:"#9b6bd6"}
};
function playerLootCategory(item){
 const def=lootItems.find(x=>Number(x.id)===Number(item.item_id));
 return PLAYER_LOOT_CATS[def?.category]?def.category:"other";
}
function playerLootMeta(item){
 const def=lootItems.find(x=>Number(x.id)===Number(item.item_id));
 if(!def)return esc(item.source||"—");
 const bits=[def.item_type,def.grade];
 if(def.enhancement!==null&&def.enhancement!==undefined)bits.push(def.enhancement===0?"0":"+"+def.enhancement);
 if(def.item_level)bits.push("ур. "+def.item_level);
 return bits.filter(Boolean).map(esc).join(" • ")||esc(item.source||"—");
}
function playerDetails(id,days=0){
 const p=players.find(x=>x.id===id); if(!p)return;
 const cutoff=days?Date.now()-days*86400000:0;
 const wins=loot.filter(x=>Number(x.winner_id)===Number(id)&&x.status==="Выдан"&&(!cutoff||new Date(x.raw_date).getTime()>=cutoff));
 const groups={armor:[],weapon:[],accessory:[],other:[]};
 wins.forEach(x=>groups[playerLootCategory(x)].push(x));
 const order=["weapon","accessory","armor","other"];
 const summary=order.map(k=>`<div class="player-loot-cat" style="--cat:${PLAYER_LOOT_CATS[k].color}"><div class="pl-label">${PLAYER_LOOT_CATS[k].label}</div><div class="pl-count">${groups[k].length}</div></div>`).join("");
 const sections=order.filter(k=>groups[k].length).map(k=>{
   const c=PLAYER_LOOT_CATS[k];
   const rows=groups[k].map(x=>`<div class="player-loot-row"><div><div class="player-loot-name">${esc(x.item)}</div><div class="player-loot-meta">${playerLootMeta(x)}</div></div><div class="player-loot-cost" style="color:${c.color}">${fmt(x.price)} DKP</div><div class="player-loot-date">${esc(x.date)}</div></div>`).join("");
   return `<div class="player-loot-section" style="--cat:${c.color}"><div class="player-loot-section-head"><div class="player-loot-section-title"><span class="player-loot-dot"></span>${c.label}</div><b style="color:${c.color}">${groups[k].length}</b></div>${rows}</div>`;
 }).join("")||'<div class="empty">За выбранный период выданного лута нет.</div>';
 const recent=history.filter(x=>x[1]===p.name).slice(0,3).map(x=>`<div class="participant"><span>${esc(x[2])}</span><span class="${x[3].startsWith("+")?"positive":"yellow"}">${x[3]}</span></div>`).join("")||'<div class="empty">Операций DKP пока нет.</div>';
 showModal(esc(p.name),`${esc(p.race||"—")} / ${esc(p.playerClass||"—")} • ${p.status==="active"?"активен":"неактивен"}`,`
 <div class="grid stats" style="grid-template-columns:repeat(2,1fr);margin-bottom:16px">
   <div class="card stat"><div class="label">DKP</div><div class="value cyan">${fmt(p.dkp)}</div></div>
   <div class="card stat"><div class="label">Получено лута</div><div class="value">${wins.length}</div></div>
 </div>
 <div class="player-loot-filters">
   <button class="btn ${days===0?"active":""}" onclick="playerDetails(${id},0)">Всё время</button>
   <button class="btn ${days===30?"active":""}" onclick="playerDetails(${id},30)">30 дней</button>
   <button class="btn ${days===90?"active":""}" onclick="playerDetails(${id},90)">90 дней</button>
 </div>
 <b style="font-size:12px;color:#8ba6b5">ПОЛУЧЕННЫЙ ЛУТ ПО КАТЕГОРИЯМ</b>
 <div class="player-loot-summary">${summary}</div>
 <div class="player-loot-scroll">${sections}</div>
 <div style="margin-top:20px"><b style="font-size:12px;color:#8ba6b5">ПОСЛЕДНИЕ ОПЕРАЦИИ DKP</b>${recent}<div class="actions" style="margin-top:10px"><button class="btn" onclick="closeModal();go('history')">ВСЯ ИСТОРИЯ DKP</button></div></div>`);
}


function shortId(id){return id?String(id).slice(0,8)+"…":"—"}
async function refreshAccountLinks(){
 if(currentProfile?.role!=="admin"){accountLinks=[];return}
 const {data,error}=await db.rpc("get_account_links");
 if(error){accountLinks=[];throw error} accountLinks=data||[];
}
function managePlayerAccount(playerId){
 if(currentProfile?.role!=="admin")return toast("Только Admin может менять привязку");
 const p=players.find(x=>x.id===playerId);if(!p)return;
 const linked=accountLinks.find(x=>Number(x.player_id)===playerId);
 const opts=accountLinks.filter(a=>a.player_id==null||Number(a.player_id)===playerId).map(a=>`<option value="${a.profile_id}" ${linked?.profile_id===a.profile_id?'selected':''}>${esc(a.nickname||'Без ника')} • ${(a.role||'player').toUpperCase()} • ${shortId(a.profile_id)}</option>`).join('');
 showModal("Аккаунт игрока",`${esc(p.name)} • привязка для участия в аукционах`, `<form onsubmit="savePlayerAccount(event,${playerId})"><div class="field"><label>АККАУНТ</label><select class="select" id="accountProfile" style="width:100%"><option value="">— Не привязан —</option>${opts}</select></div><div class="sub" style="margin-top:12px">В списке отображаются аккаунты из profiles, которые ещё не заняты другим игроком. Один аккаунт = один игрок.</div><div class="actions" style="margin-top:18px"><button class="btn primary" type="submit">Сохранить</button>${linked?`<button class="btn danger" type="button" onclick="unlinkPlayerAccount('${linked.profile_id}')">Отвязать</button>`:''}<button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`);
}
async function savePlayerAccount(e,playerId){e.preventDefault();const profileId=document.getElementById("accountProfile").value;if(!profileId)return toast("Выберите аккаунт или нажмите «Отвязать»");const {error}=await db.rpc("link_account_to_player",{p_profile_id:profileId,p_player_id:playerId});if(error)return toast("Ошибка: "+error.message);closeModal();toast("Аккаунт привязан");await refreshAccountLinks();if(currentProfile.id===profileId)currentProfile.player_id=playerId;await loadData();}
async function unlinkPlayerAccount(profileId){if(!confirm("Отвязать аккаунт от игрока? Ставки от этого аккаунта будут недоступны, пока его не привяжут снова."))return;const {error}=await db.rpc("unlink_account_from_player",{p_profile_id:profileId});if(error)return toast("Ошибка: "+error.message);closeModal();toast("Аккаунт отвязан");if(currentProfile.id===profileId)currentProfile.player_id=null;await refreshAccountLinks();await loadData();}

function openDkpModal(id){
 if(!canManagePlayers())return toast("Недостаточно прав");
 const p=players.find(x=>x.id===id);if(!p)return;
 showModal("Изменить DKP",`${p.name} • текущий баланс: ${fmt(p.dkp)} DKP`,`
 <form class="form-grid" onsubmit="saveDkpTransaction(event,${p.id})">
   <div class="field"><label>Операция</label><select class="select" id="dkpMode" style="width:100%"><option value="add">Начислить (+)</option><option value="subtract">Списать (-)</option></select></div>
   <div class="field"><label>Количество DKP *</label><input class="input" id="dkpAmount" type="number" min="1" step="1" required style="width:100%" placeholder="Например: 50"></div>
   <div class="field full"><label>Причина *</label><input class="input" id="dkpReason" maxlength="150" required style="width:100%" placeholder="Например: участие в рейде / штраф / ручная корректировка"></div>
   <div class="field full"><div class="sub">Операция будет записана в истории DKP. Баланс может стать отрицательным — это будет отображаться как долг игрока.</div></div>
   <div class="field full"><div class="actions"><button class="btn primary" id="dkpSaveBtn" type="submit">Сохранить операцию</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></div>
 </form>`);
}
async function saveDkpTransaction(e,playerId){
 e.preventDefault();
 if(!["admin","officer"].includes(currentProfile?.role))return toast("Недостаточно прав");
 const p=players.find(x=>x.id===playerId);if(!p)return toast("Игрок не найден");
 const raw=Number(document.getElementById("dkpAmount").value);
 const reason=document.getElementById("dkpReason").value.trim();
 const mode=document.getElementById("dkpMode").value;
 if(!Number.isInteger(raw)||raw<=0)return toast("DKP должно быть целым числом больше 0");
 if(!reason)return toast("Укажите причину операции");
 const amount=mode==="subtract"?-raw:raw;
 
 const btn=document.getElementById("dkpSaveBtn");btn.disabled=true;btn.textContent="Сохранение...";
 const {error}=await db.from("dkp_transactions").insert({player_id:playerId,amount,reason,created_by:currentUser.id});
 if(error){btn.disabled=false;btn.textContent="Сохранить операцию";return toast("Ошибка: "+error.message)}
 closeModal();toast(`${p.name}: ${amount>0?"+":""}${amount} DKP`);await loadData();
}

function lootDetails(id){
 const x=loot.find(a=>a.id===id);if(!x)return;
 const canCancel=currentProfile?.role==="admin"&&x.status==="Выдан";
 showModal(x.item,`${x.source}`,`<div class="participant"><span>Получатель</span><b>${esc(x.winner)}</b></div><div class="participant"><span>Стоимость</span><b class="yellow">${fmt(x.price)} DKP</b></div><div class="participant"><span>Дата выдачи</span><span>${esc(x.date)}</span></div><div class="participant"><span>Статус</span><span class="badge ${x.status==="Выдан"?"accepted":"cancelled"}">${esc(x.status)}</span></div>${x.status==="Отменено"?`<div class="participant"><span>Дата отмены</span><span>${esc(x.cancelled_at||"—")}</span></div><div class="participant"><span>Причина отмены</span><span>${esc(x.cancel_reason||"—")}</span></div>`:""}<div style="margin-top:18px" class="actions">${canCancel?`<button class="btn danger" onclick="openCancelLoot(${x.id})">Отменить выдачу</button>`:""}<button class="btn" onclick="closeModal()">Закрыть</button></div>`);
}
function openCancelLoot(id){
 const x=loot.find(a=>a.id===id);if(!x||currentProfile?.role!=="admin")return toast("Недостаточно прав");
 showModal("Отменить выдачу",`${esc(x.item)} → ${esc(x.winner)}`,`<form onsubmit="cancelLoot(event,${id})"><div class="field"><label>Причина отмены *</label><input class="input" id="cancelLootReason" maxlength="200" required style="width:100%" placeholder="Например: предмет выдан не тому игроку"></div><div class="card" style="padding:12px;margin-top:14px"><b>Игроку будет возвращено ${fmt(x.price)} DKP.</b><div class="sub">Старая запись не удалится: выдача получит статус «Отменено», а возврат DKP появится отдельной операцией в истории.</div></div><div class="actions" style="margin-top:18px"><button class="btn danger" id="cancelLootBtn" type="submit">Подтвердить отмену</button><button class="btn" type="button" onclick="closeModal()">Назад</button></div></form>`);
}
async function cancelLoot(e,id){
 e.preventDefault();if(currentProfile?.role!=="admin")return toast("Недостаточно прав");const reason=document.getElementById("cancelLootReason").value.trim();if(!reason)return toast("Укажите причину отмены");const btn=document.getElementById("cancelLootBtn");btn.disabled=true;btn.textContent="Отмена...";const {error}=await db.rpc("cancel_loot_award",{p_loot_id:id,p_reason:reason});if(error){btn.disabled=false;btn.textContent="Подтвердить отмену";return toast("Ошибка: "+error.message)}closeModal();toast("Выдача отменена, DKP возвращены");await loadData();go("loot");
}
function showModal(title,sub,body){document.getElementById("modalTitle").textContent=title;document.getElementById("modalSub").textContent=sub;document.getElementById("modalBody").innerHTML=body;document.getElementById("modalBg").classList.add("show")}
function closeModal(){document.getElementById("modalBg").classList.remove("show")}
function toast(msg){const t=document.getElementById("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2400)}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]))}
function canManagePlayers(){return ["admin","officer"].includes(currentProfile?.role)}
function newPlayer(){
 if(!canManagePlayers())return toast("Недостаточно прав");
 showModal("Добавить игрока","Новый участник будет сохранён в Supabase",`<form id="playerForm" class="form-grid" onsubmit="savePlayer(event)"><div class="field"><label>Ник *</label><input class="input" id="pfNickname" style="width:100%" required maxlength="50" placeholder="Например: Raptor"></div><div class="field"><label>Имя персонажа</label><input class="input" id="pfCharacter" style="width:100%" maxlength="50" placeholder="Можно оставить пустым"></div><div class="field"><label>Раса</label><select class="select" id="pfRace" style="width:100%"><option value="">—</option><option>Accretia</option><option>Bellato</option><option>Cora</option></select></div><div class="field"><label>Класс</label><input class="input" id="pfClass" style="width:100%" maxlength="50" placeholder="Например: Launcher"></div><div class="field"><label>Статус</label><select class="select" id="pfStatus" style="width:100%"><option value="active">Активен</option><option value="inactive">Неактивен</option></select></div><div class="field full"><div class="sub">Начальный DKP = 0. Начисления и списания будут храниться отдельными операциями.</div></div><div class="field full"><div class="actions"><button class="btn primary" id="playerSaveBtn" type="submit">Добавить</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></div></form>`);
}
async function savePlayer(e,id=null){
 e.preventDefault(); if(!canManagePlayers())return toast("Недостаточно прав");
 const payload={nickname:document.getElementById("pfNickname").value.trim(),character_name:document.getElementById("pfCharacter").value.trim()||null,race:document.getElementById("pfRace").value||null,class:document.getElementById("pfClass").value.trim()||null,status:document.getElementById("pfStatus").value};
 if(!payload.nickname)return toast("Укажите ник");
 const btn=document.getElementById("playerSaveBtn");btn.disabled=true;btn.textContent="Сохранение...";
 const result=id?await db.from("players").update(payload).eq("id",id):await db.from("players").insert(payload);
 if(result.error){btn.disabled=false;btn.textContent="Сохранить";toast("Ошибка: "+result.error.message);return}
 closeModal();toast(id?"Игрок обновлён":"Игрок добавлен");await loadData();
}
function editPlayer(id){
 if(!canManagePlayers())return toast("Недостаточно прав"); const p=players.find(x=>x.id===id);if(!p)return;
 showModal("Изменить игрока",`ID #${String(p.id).padStart(3,"0")}`,`<form id="playerForm" class="form-grid" onsubmit="savePlayer(event,${p.id})"><div class="field"><label>Ник *</label><input class="input" id="pfNickname" style="width:100%" required maxlength="50" value="${esc(p.name)}"></div><div class="field"><label>Имя персонажа</label><input class="input" id="pfCharacter" style="width:100%" maxlength="50" value="${esc(p.character_name||"")}"></div><div class="field"><label>Раса</label><select class="select" id="pfRace" style="width:100%"><option value="">—</option><option ${p.race==="Accretia"?"selected":""}>Accretia</option><option ${p.race==="Bellato"?"selected":""}>Bellato</option><option ${p.race==="Cora"?"selected":""}>Cora</option></select></div><div class="field"><label>Класс</label><input class="input" id="pfClass" style="width:100%" maxlength="50" value="${esc(p.playerClass||"")}"></div><div class="field"><label>Статус</label><select class="select" id="pfStatus" style="width:100%"><option value="active" ${p.status==="active"?"selected":""}>Активен</option><option value="inactive" ${p.status==="inactive"?"selected":""}>Неактивен</option></select></div><div class="field full"><div class="actions"><button class="btn primary" id="playerSaveBtn" type="submit">Сохранить</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></div></form>`);
}
async function deletePlayer(id){
 if(currentProfile?.role!=="admin")return toast("Удалять игроков может только Admin"); const p=players.find(x=>x.id===id);if(!p)return;
 if(!confirm(`Удалить игрока ${p.name}? Связанные DKP-операции будут удалены. Это действие нельзя отменить.`))return;
 const {error}=await db.from("players").delete().eq("id",id);if(error)return toast("Ошибка: "+error.message);toast("Игрок удалён");await loadData();
}
function newEventPlan(){if(!canManagePlayers())return toast('Недостаточно прав');const d=new Date(Date.now()+86400000);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());const local=d.toISOString().slice(0,16);showModal('Запланировать событие','Событие появится в расписании. DKP сейчас не начисляются.',`<form onsubmit="saveEventPlan(event)"><div class="field"><label>Название *</label><input class="input" id="planName" maxlength="100" required placeholder="Например: Застав ПБ"></div><div class="form-grid" style="margin-top:12px"><div class="field"><label>Дата и время *</label><input class="input" id="planDate" type="datetime-local" value="${local}" required></div><div class="field"><label>Описание</label><input class="input" id="planDescription" maxlength="200" placeholder="Например: сбор у ГШ"></div></div><div class="sub" style="margin-top:12px">Это только напоминание в расписании. Когда событие начнётся или завершится, создай обычное событие через «Создать событие» для начисления DKP.</div><div class="modal-actions"><button class="btn primary" id="planSaveBtn">СОХРАНИТЬ ПЛАН</button><button type="button" class="btn" onclick="closeModal()">ОТМЕНА</button></div></form>`)}
async function saveEventPlan(e){e.preventDefault();if(!canManagePlayers())return toast('Недостаточно прав');const name=document.getElementById('planName').value.trim(),description=document.getElementById('planDescription').value.trim()||null,raw=document.getElementById('planDate').value;if(!name||!raw)return toast('Заполните название и дату');const date=new Date(raw);if(Number.isNaN(date.getTime())||date.getTime()<=Date.now())return toast('Для расписания выберите будущую дату и время');const btn=document.getElementById('planSaveBtn');btn.disabled=true;btn.textContent='Сохранение...';const {error}=await db.rpc('create_event_plan',{p_name:name,p_description:description,p_event_date:date.toISOString()});if(error){btn.disabled=false;btn.textContent='СОХРАНИТЬ ПЛАН';return toast('Ошибка: '+error.message)}closeModal();toast('Событие добавлено в расписание');await loadData()}
async function cancelEventPlan(id){if(!canManagePlayers())return toast('Недостаточно прав');if(!confirm('Удалить это запланированное событие из расписания?'))return;const {error}=await db.rpc('cancel_event_plan',{p_plan_id:id});if(error)return toast('Ошибка: '+error.message);toast('План удалён');await loadData()}
function renderEventPlans(){const box=document.getElementById('eventPlansList');if(!box)return;const upcoming=eventPlans.filter(x=>x.status==='planned').sort((a,b)=>new Date(a.event_date)-new Date(b.event_date));box.innerHTML=upcoming.length?upcoming.map(x=>`<div class="participant" style="align-items:center;gap:14px"><div style="flex:1;min-width:0"><b>${esc(x.name)}</b><div class="sub">${fmtDate(x.event_date)}${x.description?' • '+esc(x.description):''}</div></div><span class="badge pending">ЗАПЛАНИРОВАНО</span>${canManagePlayers()?`<button class="btn danger" onclick="cancelEventPlan(${x.id})">УДАЛИТЬ</button>`:''}</div>`).join(''):'<div class="empty">Запланированных событий пока нет.</div>'}

// v8.9.5: on a real page reload, show every event that is still marked as planned, regardless of calendar date.
async function maybeShowTodayPlansPopup(){
 try{
  const nav=performance.getEntriesByType?performance.getEntriesByType('navigation')[0]:null;
  const isReload=nav?nav.type==='reload':(performance.navigation&&performance.navigation.type===1);
  if(!isReload)return;
  const plans=(eventPlans||[]).filter(p=>p.status==='planned'&&p.event_date)
   .sort((a,b)=>new Date(a.event_date)-new Date(b.event_date));
  if(!plans.length)return;
  const dateFmt=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Kyiv',day:'2-digit',month:'2-digit',year:'numeric'});
  const timeFmt=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Kyiv',hour:'2-digit',minute:'2-digit',hour12:false});
  const rows=plans.map(p=>{
   const d=new Date(p.event_date);
   const valid=!Number.isNaN(d.getTime());
   const date=valid?dateFmt.format(d):'Дата не указана';
   const time=valid?timeFmt.format(d):'—';
   return `<div class="today-plan-row"><div class="today-plan-time">${esc(time)}</div><div class="today-plan-info"><b>${esc(p.name)}</b><div class="today-plan-date">${esc(date)}</div>${p.description?`<div class="sub">${esc(p.description)}</div>`:''}</div></div>`;
  }).join('');
  showModal('ЗАПЛАНИРОВАННЫЕ АКТИВНОСТИ','',`<div class="today-plans-list">${rows}</div><div class="modal-actions"><button class="btn primary" onclick="closeModal()">ОК</button></div>`);
 }catch(e){console.warn('Planned event popup:',e);}
}

function newEvent(){
 if(!canManagePlayers())return toast("Недостаточно прав");
 if(!players.length)return toast("Сначала добавьте хотя бы одного игрока");
 const now=new Date(); now.setMinutes(now.getMinutes()-now.getTimezoneOffset()); const local=now.toISOString().slice(0,16);
 const participantRows=[...players].sort((a,b)=>a.name.localeCompare(b.name,"ru")).map(p=>`<div class="participant" style="gap:12px"><label style="display:flex;align-items:center;gap:9px;flex:1;cursor:pointer"><input type="checkbox" class="event-player-check" value="${p.id}" onchange="toggleEventPlayer(${p.id})"> <span><b>${esc(p.name)}</b><span class="sub" style="display:block">${esc(p.race||"—")} • ${esc(p.playerClass||"—")}</span></span></label><input class="input event-player-dkp" id="eventDkp_${p.id}" type="number" min="0" step="1" value="0" oninput="this.dataset.manual='true'" disabled style="width:90px;text-align:right" title="DKP игрока"></div>`).join("");
 showModal("Создать событие","Выберите участников и начисление DKP",`<form id="eventForm" onsubmit="saveEvent(event)"><div class="form-grid"><div class="field full"><label>Название *</label><input class="input" id="efName" style="width:100%" maxlength="100" required placeholder="Например: Заставные Пит-Боссы"></div><div class="field"><label>Дата и время *</label><input class="input" id="efDate" style="width:100%" type="datetime-local" value="${local}" required></div><div class="field"><label>Базовый DKP *</label><input class="input" id="efDkp" style="width:100%" type="number" min="0" step="1" value="10" required oninput="applyBaseDkp()"></div><div class="field full"><label>Описание</label><input class="input" id="efDescription" style="width:100%" maxlength="200" placeholder="Например: boss / ChipWar / рейд"></div></div><div class="section-head" style="margin-top:18px"><h2>Участники</h2><button class="btn" type="button" onclick="selectAllEventPlayers(true)">Выбрать всех</button></div><div class="card" style="max-height:300px;overflow:auto">${participantRows}</div><div class="sub" style="margin-top:10px">Базовый DKP автоматически ставится выбранным игрокам. Для отдельного игрока значение можно изменить вручную.</div><div style="margin-top:18px;display:flex;gap:8px"><button class="btn primary" id="eventSaveBtn" type="submit">Создать событие</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`);
 applyBaseDkp();
}
function toggleEventPlayer(id){const c=document.querySelector(`.event-player-check[value="${id}"]`),i=document.getElementById(`eventDkp_${id}`);if(!c||!i)return;i.disabled=!c.checked;if(c.checked){if(i.dataset.manual!=="true")i.value=document.getElementById("efDkp")?.value||"0"}else{i.dataset.manual="false";i.value="0"}}
function applyBaseDkp(){const v=Number(document.getElementById("efDkp")?.value||0);document.querySelectorAll(".event-player-check:checked").forEach(c=>{const i=document.getElementById(`eventDkp_${c.value}`);if(i&&i.dataset.manual!=="true")i.value=v})}
function selectAllEventPlayers(on){document.querySelectorAll(".event-player-check").forEach(c=>{c.checked=on;toggleEventPlayer(c.value)});if(on)applyBaseDkp()}
async function saveEvent(e){
 e.preventDefault(); if(!canManagePlayers())return toast("Недостаточно прав");
 const name=document.getElementById("efName").value.trim(), description=document.getElementById("efDescription").value.trim()||null, base=Number(document.getElementById("efDkp").value), rawDate=document.getElementById("efDate").value;
 const selected=[...document.querySelectorAll(".event-player-check:checked")].map(c=>({player_id:Number(c.value),dkp_amount:Number(document.getElementById(`eventDkp_${c.value}`).value||0)}));
 if(!name)return toast("Укажите название события"); if(!rawDate)return toast("Укажите дату события"); if(!Number.isFinite(base)||base<0)return toast("Проверьте базовый DKP"); if(!selected.length)return toast("Выберите хотя бы одного участника"); if(selected.some(x=>!Number.isFinite(x.dkp_amount)||x.dkp_amount<0))return toast("Проверьте DKP участников");
 const btn=document.getElementById("eventSaveBtn");btn.disabled=true;btn.textContent="Сохранение...";
 const {data,error}=await db.rpc("create_dkp_event",{p_name:name,p_description:description,p_event_date:new Date(rawDate).toISOString(),p_default_dkp:base,p_participants:selected});
 if(error){btn.disabled=false;btn.textContent="Создать событие";toast("Ошибка: "+error.message);return}
 closeModal();toast("Событие создано, DKP начислены");await loadData();go("events");
}
function newLootItem(){
 if(!canManagePlayers())return toast("Недостаточно прав");
 showModal("Добавить предмет","Укажите предмет, стоимость одной штуки и количество на складе",`<form onsubmit="saveLootItem(event)"><div class="form-grid"><div class="field full"><label>Название *</label><input class="input" id="liName" style="width:100%" maxlength="120" required placeholder="Название предмета"></div><div class="field"><label>Категория *</label><select class="select" id="liCategory" style="width:100%" onchange="updateLootItemFields()"><option value="armor">Броня</option><option value="weapon">Оружие</option><option value="accessory">Аксессуары</option><option value="other">Прочее</option></select></div><div class="field" id="liTypeField"><label>Тип *</label><select class="select" id="liType" style="width:100%"></select></div><div class="field" id="liGradeField"><label>Грейд *</label><select class="select" id="liGrade" style="width:100%"></select></div><div class="field" id="liEnhField"><label>Заточка *</label><select class="select" id="liEnh" style="width:100%">${[0,1,2,3,4,5,6,7].map(n=>`<option value="${n}">${n?"+"+n:"0"}</option>`).join("")}</select></div><div class="field" id="liRaceField"><label>Раса *</label><select class="select" id="liRace" style="width:100%"><option>All</option><option>Accretia</option><option>Bellato</option><option>Cora</option></select></div><div class="field" id="liLevelField"><label>Уровень</label><input class="input" id="liLevel" type="number" min="1" step="1" style="width:100%" placeholder="Например: 55"></div><div class="field"><label>Базовая стоимость DKP *</label><input class="input" id="liCost" type="number" min="0" step="1" value="0" required style="width:100%"></div><div class="field"><label>Количество на складе *</label><input class="input" id="liStock" type="number" min="1" max="100000" step="1" value="1" required style="width:100%"></div><div class="field full"><label>Комментарий</label><input class="input" id="liNotes" maxlength="200" style="width:100%" placeholder="Необязательно"></div></div><div style="margin-top:18px" class="actions"><button class="btn primary" id="liSaveBtn" type="submit">Добавить</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`);updateLootItemFields();
}
function updateLootItemFields(){
 const c=document.getElementById("liCategory")?.value;if(!c)return;
 const types={armor:["Торс","Голова","Ноги","Ступни","Руки"],weapon:["Однорук","Двурук","Булава","Топор","Копа","Лук","Пулик","ПУ","Посох","Нож"],accessory:["Кольцо","Реликвия","Антиграв","Амулет"],other:["Прочее"]};
 const grades={armor:["Белая","Инт","Тип C","СП","Палмас","Реликт"],weapon:["Тип A","Инт","Тип C","Леон","Реликт","Эланка"]};
 const other=c==="other", acc=c==="accessory";
 document.getElementById("liType").innerHTML=types[c].map(x=>`<option>${x}</option>`).join("");
 for(const id of ["liTypeField","liRaceField","liLevelField"])document.getElementById(id).style.display=other?"none":"";
 document.getElementById("liGradeField").style.display=(acc||other)?"none":"";
 document.getElementById("liEnhField").style.display=(acc||other)?"none":"";
 document.getElementById("liGrade").innerHTML=(acc||other)?"":grades[c].map(x=>`<option>${x}</option>`).join("");
}
async function saveLootItem(e){
 e.preventDefault();if(!canManagePlayers())return toast("Недостаточно прав");
 const category=document.getElementById("liCategory").value, acc=category==="accessory"||category==="other";
 const payload={name:document.getElementById("liName").value.trim(),category,item_type:category==="other"?null:document.getElementById("liType").value,grade:acc?null:document.getElementById("liGrade").value,enhancement:acc?null:Number(document.getElementById("liEnh").value),race:category==="other"?"All":document.getElementById("liRace").value,item_level:category==="other"?null:(document.getElementById("liLevel").value?Number(document.getElementById("liLevel").value):null),default_cost:Number(document.getElementById("liCost").value),stock_total:Number(document.getElementById("liStock").value),notes:document.getElementById("liNotes").value.trim()||null,created_by:currentUser.id};
 if(!payload.name)return toast("Укажите название");if(!Number.isInteger(payload.stock_total)||payload.stock_total<1)return toast("Количество должно быть от 1");if(!Number.isInteger(payload.default_cost)||payload.default_cost<0)return toast("Проверьте стоимость DKP");
 const btn=document.getElementById("liSaveBtn");btn.disabled=true;btn.textContent="Сохранение...";const {error}=await db.from("loot_items").insert(payload);if(error){btn.disabled=false;btn.textContent="Добавить";return toast("Ошибка: "+error.message)}closeModal();toast("Предмет добавлен в список");await loadData();go("loot");
}
function editLootItem(id){
 if(!canManagePlayers())return toast("Недостаточно прав");const x=lootItems.find(a=>a.id===id);if(!x)return;
 showModal("Изменить предмет","Изменения применятся к списку предметов. Уже выданный лут в истории останется как был.",`<form onsubmit="saveLootItemEdit(event,${id})"><div class="form-grid"><div class="field full"><label>Название *</label><input class="input" id="liName" style="width:100%" maxlength="120" required value="${esc(x.name)}"></div><div class="field"><label>Категория *</label><select class="select" id="liCategory" style="width:100%" onchange="updateLootItemFields()"><option value="armor" ${x.category==="armor"?"selected":""}>Броня</option><option value="weapon" ${x.category==="weapon"?"selected":""}>Оружие</option><option value="accessory" ${x.category==="accessory"?"selected":""}>Аксессуары</option><option value="other" ${x.category==="other"?"selected":""}>Прочее</option></select></div><div class="field" id="liTypeField"><label>Тип *</label><select class="select" id="liType" style="width:100%"></select></div><div class="field" id="liGradeField"><label>Грейд *</label><select class="select" id="liGrade" style="width:100%"></select></div><div class="field" id="liEnhField"><label>Заточка *</label><select class="select" id="liEnh" style="width:100%">${[0,1,2,3,4,5,6,7].map(n=>`<option value="${n}">${n?"+"+n:"0"}</option>`).join("")}</select></div><div class="field" id="liRaceField"><label>Раса *</label><select class="select" id="liRace" style="width:100%"><option ${x.race==="All"?"selected":""}>All</option><option ${x.race==="Accretia"?"selected":""}>Accretia</option><option ${x.race==="Bellato"?"selected":""}>Bellato</option><option ${x.race==="Cora"?"selected":""}>Cora</option></select></div><div class="field" id="liLevelField"><label>Уровень</label><input class="input" id="liLevel" type="number" min="1" step="1" style="width:100%" value="${x.item_level??""}"></div><div class="field"><label>Базовая стоимость DKP *</label><input class="input" id="liCost" type="number" min="0" step="1" required style="width:100%" value="${x.default_cost}"></div><div class="field"><label>Всего штук *</label><input class="input" id="liStock" type="number" min="1" max="100000" step="1" required style="width:100%" value="${x.stock_total||1}"></div><div class="field full"><label>Комментарий</label><input class="input" id="liNotes" maxlength="200" style="width:100%" value="${esc(x.notes||"")}"></div></div><div style="margin-top:18px" class="actions"><button class="btn primary" id="liSaveBtn" type="submit">Сохранить</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`);
 updateLootItemFields();document.getElementById("liType").value=x.item_type;if(x.grade)document.getElementById("liGrade").value=x.grade;if(x.enhancement!==null)document.getElementById("liEnh").value=x.enhancement;
}
async function saveLootItemEdit(e,id){
 e.preventDefault();if(!canManagePlayers())return toast("Недостаточно прав");const category=document.getElementById("liCategory").value,acc=category==="accessory"||category==="other";const payload={name:document.getElementById("liName").value.trim(),category,item_type:category==="other"?null:document.getElementById("liType").value,grade:acc?null:document.getElementById("liGrade").value,enhancement:acc?null:Number(document.getElementById("liEnh").value),race:category==="other"?"All":document.getElementById("liRace").value,item_level:category==="other"?null:(document.getElementById("liLevel").value?Number(document.getElementById("liLevel").value):null),default_cost:Number(document.getElementById("liCost").value),stock_total:Number(document.getElementById("liStock").value),notes:document.getElementById("liNotes").value.trim()||null};if(!payload.name)return toast("Укажите название");if(!Number.isInteger(payload.stock_total)||payload.stock_total<1)return toast("Количество должно быть от 1");if(!Number.isInteger(payload.default_cost)||payload.default_cost<0)return toast("Проверьте стоимость DKP");const btn=document.getElementById("liSaveBtn");btn.disabled=true;btn.textContent="Сохранение...";const {error}=await db.from("loot_items").update(payload).eq("id",id);if(error){btn.disabled=false;btn.textContent="Сохранить";return toast("Ошибка: "+error.message)}closeModal();toast("Предмет обновлён");await loadData();go("loot");
}
async function deleteLootItem(id){
 if(currentProfile?.role!=="admin")return toast("Удалять предметы может только Admin");const x=lootItems.find(a=>a.id===id);if(!x)return;if(!confirm(`Удалить «${x.name}» из списка?\n\nЕсли предмет уже выдавался, Supabase запретит удаление.`))return;const {error}=await db.rpc("delete_loot_item",{p_item_id:id});if(error)return toast("Ошибка: "+error.message);toast("Предмет удалён");await loadData();go("loot");
}


function lootRequestStatus(s){return s==="pending"?"Ожидает":s==="approved"?"Выдано":s==="rejected"?"Отклонено":"Отменено"}
function renderLootRequests(){
 const body=document.getElementById("lootRequestsTable"),badge=document.getElementById("lootRequestCount");if(!body||!badge)return;
 const canStaff=canManagePlayers();
 const arr=[...lootRequests].sort((a,b)=>(a.status==="pending"?0:1)-(b.status==="pending"?0:1)||new Date(b.created_at)-new Date(a.created_at));
 lootRequestsPage=Math.min(Math.max(1,lootRequestsPage),Math.max(1,Math.ceil(arr.length/LOOT_PAGE_SIZE)));
 const pending=arr.filter(r=>r.status==="pending").length;badge.textContent=pending;
 body.innerHTML=arr.length?arr.slice((lootRequestsPage-1)*LOOT_PAGE_SIZE,lootRequestsPage*LOOT_PAGE_SIZE).map(r=>{
   const p=players.find(x=>x.id===Number(r.player_id)),item=lootItems.find(x=>x.id===Number(r.item_id));
   const actions=canStaff&&r.status==="pending"?`<div class="actions"><button class="btn primary" onclick="approveLootRequest(${r.id})">Выдано</button><button class="btn danger" onclick="rejectLootRequest(${r.id})">Отклонить</button></div>`:`<button class="btn" onclick="lootRequestDetails(${r.id})">Подробнее</button>`;
   return `<tr><td>${fmtDate(r.created_at)}</td><td><b>${esc(p?.name||"#"+r.player_id)}</b></td><td><b>${esc(item?.name||"#"+r.item_id)}</b><div class="sub">${esc(item?.item_type||"")}${item?.grade?" • "+esc(item.grade):""}</div></td><td class="cyan"><b>${fmt(r.requested_cost)} DKP</b></td><td><span class="badge ${r.status==="approved"?"accepted":r.status==="pending"?"pending":"cancelled"}">${lootRequestStatus(r.status)}</span></td><td>${actions}</td></tr>`;
 }).join(""):'<tr><td colspan="6" class="empty">Заявок пока нет.</td></tr>';
 lootPager('lootRequestsPager',lootRequestsPage,arr.length,'requests');
}
function lootRequestDetails(id){
 const r=lootRequests.find(x=>Number(x.id)===Number(id));if(!r)return;
 const p=players.find(x=>x.id===Number(r.player_id)),item=lootItems.find(x=>x.id===Number(r.item_id));
 showModal(`Заявка #${r.id}`,lootRequestStatus(r.status),`<div class="participant"><span>Игрок</span><b>${esc(p?.name||"#"+r.player_id)}</b></div><div class="participant"><span>Предмет</span><b>${esc(item?.name||"#"+r.item_id)}</b></div><div class="participant"><span>Стоимость</span><b class="cyan">${fmt(r.requested_cost)} DKP</b></div><div class="participant"><span>Создана</span><b>${fmtDate(r.created_at)}</b></div>${r.player_note?`<div class="participant"><span>Комментарий игрока</span><b>${esc(r.player_note)}</b></div>`:""}${r.resolution_note?`<div class="participant"><span>Решение</span><b>${esc(r.resolution_note)}</b></div>`:""}`);
}
function requestLoot(itemId){
 const item=lootItems.find(x=>Number(x.id)===Number(itemId)),me=players.find(p=>p.id===Number(currentProfile?.player_id));if(!item||!me)return toast("Аккаунт не связан с игроком");
 showModal("Хочу забрать",`${esc(item.name)} • ${fmt(item.default_cost)} DKP`,`<form onsubmit="submitLootRequest(event,${itemId})"><div class="participant"><span>Ваш баланс</span><b>${fmt(me.dkp)} DKP</b></div><div class="participant"><span>После выдачи</span><b class="${me.dkp>=item.default_cost?"positive":"yellow"}">${fmt(me.dkp-item.default_cost)} DKP</b></div><div class="field" style="margin-top:14px"><label>Комментарий</label><input class="input" id="lootRequestNote" maxlength="200" style="width:100%" placeholder="Необязательно"></div><div class="sub" style="margin-top:10px">Это заявка, а не автоматическая выдача. DKP спишутся только после подтверждения Admin/Officer.</div><div class="actions" style="margin-top:18px"><button class="btn primary" id="lootRequestBtn">Отправить заявку</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`);
}
async function submitLootRequest(e,itemId){
 e.preventDefault();const btn=document.getElementById("lootRequestBtn");btn.disabled=true;btn.textContent="Отправка...";
 const note=document.getElementById("lootRequestNote").value.trim()||null;
 const {data,error}=await db.rpc("create_loot_request",{p_item_id:itemId,p_note:note});
 if(error){btn.disabled=false;btn.textContent="Отправить заявку";return toast("Ошибка: "+error.message)}
 const requestId=Number(data);closeModal();await loadData();
 const notify=await db.functions.invoke("telegram-notify",{body:{request_id:requestId}});
 if(notify.error)toast("Заявка сохранена, но Telegram не отправился");else toast("Заявка отправлена • Admin получил уведомление");
 go("loot");
}
async function approveLootRequest(id){
 const r=lootRequests.find(x=>Number(x.id)===Number(id)),p=players.find(x=>x.id===Number(r?.player_id)),item=lootItems.find(x=>x.id===Number(r?.item_id));if(!r)return;
 if(!confirm(`Подтвердить выдачу?\n\n${p?.name||"#"+r.player_id} ← ${item?.name||"#"+r.item_id}\nСписать ${r.requested_cost} DKP`))return;
 const {error}=await db.rpc("approve_loot_request",{p_request_id:id,p_note:null});if(error)return toast("Ошибка: "+error.message);
 toast("Заявка подтверждена, лут выдан");await loadData();go("loot");
}
async function rejectLootRequest(id){
 if(!canManagePlayers())return toast("Недостаточно прав");
 showModal(`Отклонить заявку #${id}`,"DKP не списываются.",`<form onsubmit="submitRejectLootRequest(event,${id})"><div class="field"><label>Причина</label><input class="input" id="rejectLootNote" maxlength="200" style="width:100%" placeholder="Например: предмет уже отдан"></div><div class="actions" style="margin-top:18px"><button class="btn danger">Отклонить</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`);
}
async function submitRejectLootRequest(e,id){
 e.preventDefault();const note=document.getElementById("rejectLootNote").value.trim()||null;const {error}=await db.rpc("reject_loot_request",{p_request_id:id,p_note:note});if(error)return toast("Ошибка: "+error.message);closeModal();toast("Заявка отклонена");await loadData();go("loot");
}

function newLoot(){
 if(!canManagePlayers())return toast("Недостаточно прав");if(!availableLootItems().length)return toast("Нет доступных предметов");
 const active=players.filter(p=>p.status==="active").sort((a,b)=>a.name.localeCompare(b.name,"ru"));if(!active.length)return toast("Нет активных игроков");
 showModal("Выдать лут","DKP спишутся автоматически. Если средств не хватает, баланс станет отрицательным.",`<form onsubmit="awardLoot(event)"><div class="form-grid"><div class="field full"><label>Предмет *</label><select class="select" id="awardItem" style="width:100%" onchange="updateAwardPreview()">${availableLootItems().map(x=>`<option value="${x.id}">${esc(x.name)} (${stockRemaining(x)} шт.) — ${esc(x.item_type)}${x.grade?" / "+esc(x.grade):""}${x.enhancement===null?"":x.enhancement?" / +"+x.enhancement:" / 0"}</option>`).join("")}</select></div><div class="field full"><label>Получатель *</label><select class="select" id="awardPlayer" style="width:100%" onchange="updateAwardPreview()">${active.map(p=>`<option value="${p.id}">${esc(p.name)} — ${fmt(p.dkp)} DKP</option>`).join("")}</select></div><div class="field"><label>Стоимость DKP *</label><input class="input" id="awardCost" type="number" min="0" step="1" style="width:100%" oninput="updateAwardPreview()"></div><div class="field"><label>После выдачи</label><div class="card" id="awardPreview" style="padding:12px;min-height:42px"></div></div><div class="field full"><label>Комментарий</label><input class="input" id="awardComment" maxlength="200" style="width:100%" placeholder="Необязательно"></div><div class="field full"><div class="sub">Supabase повторно проверит баланс непосредственно перед выдачей. Если DKP недостаточно, баланс игрока станет отрицательным — долг отобразится в профиле.</div></div></div><div style="margin-top:18px" class="actions"><button class="btn primary" id="awardBtn" type="submit">Выдать лут</button><button class="btn" type="button" onclick="closeModal()">Отмена</button></div></form>`);const item=lootItems.find(x=>x.id===Number(document.getElementById("awardItem").value));document.getElementById("awardCost").value=item?.default_cost??0;updateAwardPreview();
}
function updateAwardPreview(){
 const p=players.find(x=>x.id===Number(document.getElementById("awardPlayer")?.value)), cost=Number(document.getElementById("awardCost")?.value||0), box=document.getElementById("awardPreview"),btn=document.getElementById("awardBtn");if(!p||!box)return;const left=p.dkp-cost,ok=Number.isInteger(cost)&&cost>=0;box.innerHTML=ok?`<b class="${left<0?"yellow":"positive"}">${fmt(p.dkp)} → ${fmt(left)} DKP</b>${left<0?`<div class="sub">После выдачи баланс будет отрицательным (долг ${fmt(Math.abs(left))} DKP).</div>`:""}`:`<b class="yellow">Проверьте стоимость DKP</b>`;if(btn)btn.disabled=!ok;
}
async function awardLoot(e){
 e.preventDefault();if(!canManagePlayers())return toast("Недостаточно прав");const itemId=Number(document.getElementById("awardItem").value),playerId=Number(document.getElementById("awardPlayer").value),cost=Number(document.getElementById("awardCost").value),comment=document.getElementById("awardComment").value.trim()||null,p=players.find(x=>x.id===playerId);if(!Number.isInteger(cost)||cost<0)return toast("Проверьте стоимость");if(!p)return toast("Игрок не найден");const btn=document.getElementById("awardBtn");btn.disabled=true;btn.textContent="Выдача...";const {error}=await db.rpc("award_loot",{p_item_id:itemId,p_player_id:playerId,p_cost:cost,p_comment:comment});if(error){btn.disabled=false;btn.textContent="Выдать лут";return toast("Ошибка: "+error.message)}closeModal();toast(`Лут выдан. Списано ${cost} DKP`);await loadData();go("loot");
}


function kyivDateKey(v=new Date()){
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit',day:'2-digit'}).format(v);
}
function renderGuildTreasury(){
 const box=document.getElementById('guildTreasuryBox');if(!box)return;
 const balance=guildCashTransactions.reduce((n,x)=>n+Number(x.amount||0),0);
 const income=guildCashTransactions.filter(x=>Number(x.amount)>0).reduce((n,x)=>n+Number(x.amount||0),0);
 const distributed=Math.abs(guildCashTransactions.filter(x=>x.kind==='distribution').reduce((n,x)=>n+Number(x.amount||0),0));
 const pending=guildCashAllocations.filter(x=>x.status==='pending');
 const canStaff=canManagePlayers();
 const recent=guildCashTransactions.slice(0,8).map(x=>`<div class="treasury-row"><div><b>${esc(x.item_name||x.source||'Операция')}</b><div class="sub">${esc(x.note||x.source||'—')}</div></div><div class="treasury-amount ${Number(x.amount)>=0?'positive':'yellow'}">${Number(x.amount)>=0?'+':''}${fmt(x.amount)} CS</div><div class="treasury-date">${fmtDate(x.created_at)}</div></div>`).join('');
 const pendingHtml=pending.length?`<div class="treasury-pending"><div class="label">ОЖИДАЮТ ВЫДАЧИ</div>${pending.slice(0,12).map(a=>`<div class="participant"><span>${esc(players.find(p=>Number(p.id)===Number(a.player_id))?.name||'#'+a.player_id)} • <b>${fmt(a.amount)} CS</b></span>${canStaff?`<button class="btn" onclick="markGuildCashIssued(${a.id})">ВЫДАНО</button>`:'<span class="badge pending">ОЖИДАЕТ</span>'}</div>`).join('')}</div>`:'';
 box.innerHTML=`<div class="treasury-top"><div class="treasury-main"><div class="label">ДОСТУПНО В БЮДЖЕТЕ</div><div class="value">${fmt(balance)} CS</div></div><div class="treasury-stat"><div class="label">ПОЛУЧЕНО ВСЕГО</div><div class="value positive">${fmt(income)} CS</div></div><div class="treasury-stat"><div class="label">РАСПРЕДЕЛЕНО</div><div class="value">${fmt(distributed)} CS</div></div><div class="treasury-stat"><div class="label">ОЖИДАЮТ ВЫДАЧИ</div><div class="value yellow">${pending.length}</div></div></div>${canStaff?`<div class="treasury-actions"><button class="btn primary" onclick="newGuildCashIncome()">+ ДОБАВИТЬ ДОХОД</button><button class="btn" onclick="newGuildCashAdjustment()">− СПИСАТЬ СРЕДСТВА</button><button class="btn" ${balance<=0?'disabled':''} onclick="newGuildCashDistribution()">РАСПРЕДЕЛИТЬ</button></div>`:''}<div class="label">ПОСЛЕДНИЕ ОПЕРАЦИИ</div><div class="treasury-history">${recent||'<div class="empty">Операций пока нет.</div>'}</div>${pendingHtml}`;
}
function newGuildCashIncome(){if(!canManagePlayers())return toast('Недостаточно прав');showModal('Добавить Cash Shop','Доход от продажи гильдейского лута.',`<form class="cash-income-form" onsubmit="saveGuildCashIncome(event)"><div class="cash-income-grid"><div class="cash-field"><label>Сумма, CS *</label><input class="input" id="cashIncomeAmount" type="number" min="1" step="1" placeholder="Например: 13230" required></div><div class="cash-field"><label>Источник</label><input class="input" id="cashIncomeSource" value="Продажа предмета"></div><div class="cash-field full"><label>Предмет</label><input class="input" id="cashIncomeItem" placeholder="Например: Тип C броненаручи +6"></div><div class="cash-field full"><label>Комментарий</label><textarea class="input" id="cashIncomeNote" rows="3" placeholder="Например: продано на аукционе"></textarea></div></div><div class="modal-actions"><button class="btn primary">ДОБАВИТЬ</button><button type="button" class="btn" onclick="closeModal()">ОТМЕНА</button></div></form>`)}
async function saveGuildCashIncome(e){e.preventDefault();const amount=Number(document.getElementById('cashIncomeAmount').value);const {error}=await db.rpc('add_guild_cash_income',{p_amount:amount,p_source:document.getElementById('cashIncomeSource').value.trim(),p_item_name:document.getElementById('cashIncomeItem').value.trim()||null,p_note:document.getElementById('cashIncomeNote').value.trim()||null});if(error)return toast('Ошибка: '+error.message);closeModal();toast(`В бюджет добавлено ${fmt(amount)} CS`);await loadData()}
function newGuildCashAdjustment(){if(!canManagePlayers())return toast('Недостаточно прав');const balance=guildCashTransactions.reduce((n,x)=>n+Number(x.amount||0),0);showModal('Списать средства из бюджета',`Текущий баланс: ${fmt(balance)} CS. Списание может увести бюджет в минус.`,`<form onsubmit="saveGuildCashAdjustment(event)"><div class="field"><label>Сумма списания, CS *</label><input class="input" id="cashAdjustAmount" type="number" min="1" step="1" required placeholder="Например: 5000"></div><div class="field" style="margin-top:12px"><label>Причина списания *</label><textarea class="input" id="cashAdjustReason" rows="3" maxlength="250" required placeholder="Например: оплата услуг / компенсация игрокам"></textarea></div><div class="sub" style="margin-top:10px">Операция попадёт в историю бюджета с отрицательной суммой и указанной причиной.</div><div class="modal-actions"><button class="btn danger primary" id="cashAdjustBtn">СПИСАТЬ</button><button type="button" class="btn" onclick="closeModal()">ОТМЕНА</button></div></form>`)}
async function saveGuildCashAdjustment(e){e.preventDefault();if(!canManagePlayers())return toast('Недостаточно прав');const amount=Number(document.getElementById('cashAdjustAmount').value),reason=document.getElementById('cashAdjustReason').value.trim();if(!Number.isSafeInteger(amount)||amount<=0)return toast('Укажите положительную целую сумму');if(!reason)return toast('Укажите причину списания');const btn=document.getElementById('cashAdjustBtn');btn.disabled=true;btn.textContent='Списание...';const {error}=await db.rpc('adjust_guild_cash_balance',{p_amount:-amount,p_reason:reason});if(error){btn.disabled=false;btn.textContent='СПИСАТЬ';return toast('Ошибка: '+error.message)}closeModal();toast(`Списано ${fmt(amount)} CS`);await loadData()}
function newGuildCashDistribution(){if(!canManagePlayers())return toast('Недостаточно прав');const balance=guildCashTransactions.reduce((n,x)=>n+Number(x.amount||0),0);const active=players.filter(p=>p.status==='active');showModal('Распределить Cash Shop',`В бюджете: ${fmt(balance)} CS`,`<div class="treasury-checks">${active.map(p=>`<label class="treasury-check"><input type="checkbox" class="cash-dist-player" value="${p.id}" checked onchange="updateGuildCashPreview()"><span>${esc(p.name)}</span></label>`).join('')}</div><div class="treasury-preview" id="cashDistPreview"></div><label>Комментарий</label><input class="input" id="cashDistNote" placeholder="Например: распределение за первую неделю"><div class="modal-actions"><button class="btn primary" onclick="saveGuildCashDistribution()">ПОДТВЕРДИТЬ</button><button class="btn" onclick="closeModal()">ОТМЕНА</button></div>`);updateGuildCashPreview()}
function updateGuildCashPreview(){const el=document.getElementById('cashDistPreview');if(!el)return;const balance=guildCashTransactions.reduce((n,x)=>n+Number(x.amount||0),0),ids=[...document.querySelectorAll('.cash-dist-player:checked')],count=ids.length,each=count?Math.floor(balance/count):0,total=each*count;el.innerHTML=`Выбрано: <b>${count}</b><br>На одного: <b class="yellow">${fmt(each)} CS</b><br>Распределится: <b>${fmt(total)} CS</b><br>Останется: <b>${fmt(balance-total)} CS</b>`}
async function saveGuildCashDistribution(){const ids=[...document.querySelectorAll('.cash-dist-player:checked')].map(x=>Number(x.value));if(!ids.length)return toast('Выберите хотя бы одного игрока');if(!confirm(`Распределить текущий бюджет между ${ids.length} игроками?`))return;const {data,error}=await db.rpc('create_guild_cash_distribution',{p_player_ids:ids,p_note:document.getElementById('cashDistNote').value.trim()||null});if(error)return toast('Ошибка: '+error.message);closeModal();const r=Array.isArray(data)?data[0]:data;toast(`Начислено по ${fmt(r?.amount_per_player||0)} CS`);await loadData()}
async function markGuildCashIssued(id){const {error}=await db.rpc('mark_guild_cash_issued',{p_allocation_id:id});if(error)return toast('Ошибка: '+error.message);toast('Cash Shop отмечен как выданный');await loadData()}
function renderDailyReward(){
 const box=document.getElementById('dailyRewardBox');if(!box)return;
 const me=players.find(p=>p.id===Number(currentProfile?.player_id));
 if(!me){box.innerHTML='<div class="empty">Аккаунт не связан с игроком.</div>';return}
 const mine=dailyRewardClaims.filter(x=>Number(x.player_id)===Number(me.id)).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
 const today=kyivDateKey(),claimedToday=mine.some(x=>x.claim_date===today),nextDay=(mine.length%7)+1;
 const completedInCycle=claimedToday&&mine.length%7===0?7:mine.length%7;
 const days=Array.from({length:7},(_,i)=>{const d=i+1,done=d<=completedInCycle,current=!claimedToday&&d===nextDay;return `<div class="daily-day ${done?'done':''} ${current?'current':''} ${d===7?'final-day':''}"><b>${d}</b><span>${d<7?'+5':'+50'}</span>${done?'<div class="positive">✓</div>':''}</div>`}).join('');
 const last=mine[mine.length-1];
 const status=claimedToday?`Сегодня уже получено: <b>${last?.reward_type==='cash_shop'?'14 000 CASH SHOP':'+'+fmt(last?.dkp_amount||0)+' DKP'}</b>`:nextDay===7?'Сегодня: <b class="yellow">50 DKP / Cash Shop</b>':`Сегодня: <b class="positive">+5 DKP</b>`;
 const pending=dailyRewardClaims.filter(x=>x.reward_type==='cash_shop'&&x.cash_status==='pending');
 const adminPending=canManagePlayers()&&pending.length?`<div class="cash-pending"><b class="yellow">CASH SHOP ожидает выдачи: ${pending.length}</b>${pending.map(x=>`<div class="participant"><span>${esc(players.find(p=>p.id===Number(x.player_id))?.name||'#'+x.player_id)} • 14 000 Cash Shop • ${fmtDate(x.created_at)}</span><button class="btn" onclick="markDailyCashIssued(${x.id})">ВЫДАНО</button></div>`).join('')}</div>`:'';
 box.innerHTML=`<div class="daily-days">${days}</div><div class="daily-actions"><div><div>${status}</div><div class="sub">7-й день: 50 DKP или 14 000 Cash Shop.</div></div><button class="btn primary" ${claimedToday||dailyRewardBusy?'disabled':''} onclick="claimDailyReward()">${claimedToday?'ПОЛУЧЕНО':nextDay===7?'ПОЛУЧИТЬ НАГРАДУ':'ЗАБРАТЬ +5 DKP'}</button></div>${adminPending}`;
}
async function claimDailyReward(){
 if(dailyRewardBusy)return;dailyRewardBusy=true;renderDailyReward();
 const {data,error}=await db.rpc('claim_daily_reward');
 if(error){dailyRewardBusy=false;renderDailyReward();return toast('Ошибка: '+error.message)}
 const r=Array.isArray(data)?data[0]:data;const claimId=Number(r.claim_id);
 await loadData();
 db.functions.invoke('telegram-notify',{body:{daily_claim_id:claimId}}).then(({error})=>{if(error)console.warn('Daily Telegram notify failed',error)});
 if(Number(r.day_no)===7){showDailyRoulette(r)}else toast(`Ежедневная награда: +${r.dkp_amount} DKP`);
 dailyRewardBusy=false;renderDailyReward();
}
function dailyWheelHtml(){
 return `<div class="roulette-stage"><div class="daily-pointer">▼</div><div class="daily-wheel daily-wheel-two" id="dailyWheel"><div class="daily-half-label daily-half-dkp">+50 DKP</div><div class="daily-half-label daily-half-cash">14K</div><div class="daily-center">DAY 7</div></div><div class="daily-wheel-legend">+50 DKP · 14 000 Cash Shop</div><div class="daily-result" id="dailyResult">КРУТИМ...</div></div>`;
}
function showDailyRoulette(r){
 showModal('ДЕНЬ 7 — НАГРАДА','50 DKP или 14 000 Cash Shop',dailyWheelHtml());
 const wheel=document.getElementById('dailyWheel'),result=document.getElementById('dailyResult'),isCash=r.reward_type==='cash_shop';
 // Result is already determined by Supabase. This animation only displays it.
 // Pointer is at the top. Cash wedge center = 9deg, DKP center = 189deg.
 const finalDeg=360*8+(isCash?351:171);
 wheel.style.setProperty('--daily-spin','8s');requestAnimationFrame(()=>requestAnimationFrame(()=>{wheel.classList.add('spinning');wheel.style.transform=`rotate(${finalDeg}deg)`}));
 setTimeout(()=>{if(result)result.innerHTML=isCash?'🏆 <span class="yellow">14 000 CASH SHOP</span>':'🎁 <span class="positive">+50 DKP</span>';},8150);
}
async function markDailyCashIssued(id){
 if(!canManagePlayers())return toast('Недостаточно прав');if(!confirm('Отметить 14 000 Cash Shop как выданные игроку?'))return;
 const {error}=await db.rpc('mark_daily_cash_issued',{p_claim_id:id});if(error)return toast('Ошибка: '+error.message);toast('Cash Shop отмечен как выданный');await loadData();
}

async function loadData(){
 const [pr,tx,ev,plans,ep,lt,li,lr,dr,gct,gcd,gca,au,ab,rg,re,rr,mrg,mre,mrr]=await Promise.all([
  db.from("players").select("id,nickname,character_name,race,class,status,created_at"),
  db.from("dkp_transactions").select("id,player_id,amount,reason,created_at,loot_id").order("created_at",{ascending:false}),
  db.from("events").select("id,name,description,event_date,default_dkp,status,created_at").order("event_date",{ascending:false}),
  db.from("event_plans").select("id,name,description,event_date,status,created_at").order("event_date",{ascending:true}),
  db.from("event_participants").select("event_id,player_id,dkp_amount"),
  db.from("loot").select("id,name,description,cost,status,winner_id,awarded_at,created_at,item_id,cancelled_at,cancelled_by,cancel_reason").order("created_at",{ascending:false}),
  db.from("loot_items").select("id,name,category,item_type,grade,enhancement,race,item_level,default_cost,stock_total,notes,created_at").order("name",{ascending:true}),
  db.from("loot_requests").select("id,player_id,item_id,requested_cost,status,player_note,created_at,resolved_at,resolution_note,loot_id").order("created_at",{ascending:false}),
  db.from("daily_reward_claims").select("id,player_id,claim_date,day_no,reward_type,dkp_amount,cash_shop_amount,cash_status,created_at,cash_issued_at").order("created_at",{ascending:false}),
  db.from("guild_cash_transactions").select("id,amount,kind,source,item_name,note,distribution_id,created_at").order("created_at",{ascending:false}),
  db.from("guild_cash_distributions").select("id,amount_per_player,total_amount,player_count,note,created_at").order("created_at",{ascending:false}),
  db.from("guild_cash_distribution_players").select("id,distribution_id,player_id,amount,status,issued_at"),
  db.from("auctions").select("id,item_id,start_cost,step_percent,step_amount,bid_interval_seconds,expires_at,status,winner_id,winning_bid,loot_id,created_at,closed_at,cancelled_at,cancel_reason,roulette_used,roulette_started_at,roulette_participants").order("created_at",{ascending:false}),
  db.from("auction_bids").select("id,auction_id,player_id,amount,is_all_in,created_at").order("created_at",{ascending:false}),
  db.from("roulette_games").select("id,title,mode,max_players,entry_cost,spin_seconds,status,winner_id,created_at,started_at,completed_at,cancelled_at").order("created_at",{ascending:false}),
  db.from("roulette_entries").select("id,roulette_id,player_id,is_active,joined_at,eliminated_at"),
  db.from("roulette_rounds").select("id,roulette_id,round_no,selected_player_id,active_player_ids,result_type,created_at").order("round_no",{ascending:true}),
  db.from("manual_roulette_games").select("id,title,mode,spin_seconds,status,winner_entry_id,created_at,started_at,completed_at,cancelled_at").order("created_at",{ascending:false}),
  db.from("manual_roulette_entries").select("id,roulette_id,display_name,sort_order,is_active,eliminated_at"),
  db.from("manual_roulette_rounds").select("id,roulette_id,round_no,selected_entry_id,active_entry_ids,result_type,created_at").order("round_no",{ascending:true})
 ]);
 const err=[pr,tx,ev,plans,ep,lt,li,lr,dr,gct,gcd,gca,au,ab,rg,re,rr,mrg,mre,mrr].find(x=>x.error)?.error;if(err) throw err;
 const txs=tx.data||[], parts=ep.data||[], rawPlayers=pr.data||[];
 const balances={};txs.forEach(t=>balances[t.player_id]=(balances[t.player_id]||0)+Number(t.amount||0));
 const lootWins={};(lt.data||[]).forEach(x=>{if(x.winner_id&&x.status==="awarded")lootWins[x.winner_id]=(lootWins[x.winner_id]||0)+1});
 players=rawPlayers.map(p=>({id:p.id,name:p.nickname||p.character_name||`#${p.id}`,character_name:p.character_name,race:p.race,playerClass:p.class,dkp:balances[p.id]||0,loot:lootWins[p.id]||0,status:p.status}));
 eventPlans=plans.data||[];events=(ev.data||[]).map(e=>{const ps=parts.filter(x=>x.event_id===e.id);const participants=ps.map(x=>({name:players.find(p=>p.id===x.player_id)?.name||`#${x.player_id}`,dkp:Number(x.dkp_amount||0),player_id:x.player_id}));return{id:e.id,name:e.name,type:e.description||"event",start:fmtDate(e.event_date),end:"",status:e.status==="completed"?"Принято":e.status==="cancelled"?"Отменено":"Ожидает решения",count:ps.length,dkp:e.default_dkp||0,people:participants.map(x=>x.name),participants}});
 lootItems=li.data||[];dailyRewardClaims=dr.data||[];guildCashTransactions=gct.data||[];guildCashDistributions=gcd.data||[];guildCashAllocations=gca.data||[];lootRequests=(lr.data||[]).map(x=>({...x,id:Number(x.id),player_id:Number(x.player_id),item_id:Number(x.item_id),requested_cost:Number(x.requested_cost)}));
 auctions=au.data||[];auctionBids=ab.data||[];rouletteGames=rg.data||[];rouletteEntries=(re.data||[]).map(x=>({...x,player_id:Number(x.player_id),roulette_id:Number(x.roulette_id)}));rouletteRounds=rr.data||[];manualRouletteGames=mrg.data||[];manualRouletteEntries=(mre.data||[]).map(x=>({...x,id:Number(x.id),roulette_id:Number(x.roulette_id)}));manualRouletteRounds=mrr.data||[];
 const awardSequence={};
 const awardNumber={};
 [...(lt.data||[])].filter(x=>x.status==="awarded"&&x.item_id!=null).sort((a,b)=>new Date(a.awarded_at||a.created_at)-new Date(b.awarded_at||b.created_at)||Number(a.id)-Number(b.id)).forEach(x=>{awardSequence[x.item_id]=(awardSequence[x.item_id]||0)+1;awardNumber[x.id]=awardSequence[x.item_id]});
 loot=(lt.data||[]).map(x=>({id:x.id,item:x.name,rarity:"",source:(x.description||"—")+(awardNumber[x.id]?` • Выдача ${awardNumber[x.id]}/${lootItems.find(i=>Number(i.id)===Number(x.item_id))?.stock_total||1}`:""),date:fmtDate(x.awarded_at||x.created_at),raw_date:x.awarded_at||x.created_at,winner_id:x.winner_id?Number(x.winner_id):null,winner:players.find(p=>p.id===x.winner_id)?.name||"—",price:x.cost||0,status:x.status==="awarded"?"Выдан":x.status==="cancelled"?"Отменено":"Ожидает",item_id:x.item_id,cancelled_at:fmtDate(x.cancelled_at),cancel_reason:x.cancel_reason}));
 history=txs.map(t=>[fmtDate(t.created_at),players.find(p=>p.id===t.player_id)?.name||`#${t.player_id}`,t.reason,(Number(t.amount)>=0?"+":"")+Number(t.amount)]);
 document.getElementById("activePlayers").textContent=players.filter(p=>p.status==="active").length;
 document.getElementById("totalPlayers").textContent=`из ${players.length} участников`;
 document.getElementById("lootCount").textContent=loot.filter(x=>x.status==="Выдан").length;
 document.getElementById("attendanceValue").textContent=events.length?"—":"—";
 const me=players.find(p=>p.id===currentProfile?.player_id);document.getElementById("myDkp").textContent=me?fmt(me.dkp):"0";
 const sorted=[...players].sort((a,b)=>b.dkp-a.dkp),pos=me?sorted.findIndex(p=>p.id===me.id)+1:0;document.getElementById("myRank").textContent=pos?`#${pos} в рейтинге`:"профиль не связан с игроком";
 renderDashboard();renderDailyReward();renderGuildTreasury();renderEventPlans();renderEvents();renderPlayers();renderLoot();renderAuctions();renderRoulette();renderHistory();
 maybeShowLatestRoulette();
}
function fmtDate(v){if(!v)return"—";const d=new Date(v);return isNaN(d)?String(v):d.toLocaleString("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"})}
async function openSession(session){
 currentUser=session?.user||null;if(!currentUser){document.getElementById("authScreen").classList.remove("hidden");return}
 const {data,error}=await db.from("profiles").select("id,nickname,role,player_id").eq("id",currentUser.id).single();
 if(error||!data){await db.auth.signOut();document.getElementById("authError").textContent="Для пользователя не найден профиль в таблице profiles.";return}
 currentProfile=data;document.getElementById("userName").textContent=data.nickname||currentUser.email;document.getElementById("userAvatar").textContent=initials(data.nickname||"BM");document.getElementById("userRole").textContent=(data.role||"player").toUpperCase();document.querySelectorAll(".staff-only").forEach(el=>el.style.display=["admin","officer"].includes(data.role)?"":"none");document.getElementById("authScreen").classList.add("hidden");
 const hashPage=(location.hash||"").replace("#","");const saved=(hashPage&&document.getElementById(hashPage))?hashPage:localStorage.getItem("bm_active_page");if(saved&&document.getElementById(saved))go(saved);
 try{await refreshAccountLinks();await loadData();await maybeShowTodayPlansPopup();setupRealtime();startAuctionPolling()}catch(e){toast("Ошибка загрузки: "+e.message)}
}
async function logout(){if(realtimeChannel)await db.removeChannel(realtimeChannel);await db.auth.signOut();location.reload()}
document.getElementById("loginForm").addEventListener("submit",async e=>{e.preventDefault();const btn=document.getElementById("loginBtn"),err=document.getElementById("authError");btn.disabled=true;btn.textContent="Вход...";err.textContent="";const {data,error}=await db.auth.signInWithPassword({email:document.getElementById("loginEmail").value.trim(),password:document.getElementById("loginPassword").value});btn.disabled=false;btn.textContent="Войти";if(error){err.textContent="Не удалось войти: "+error.message;return}await openSession(data.session)});
(async()=>{const {data}=await db.auth.getSession();await openSession(data.session)})();
