'use strict';
const APP_VERSION='@@VERSION@@';
const L=Ledger, $=id=>document.getElementById(id), main=$('main'), modal=$('modal'), bar=$('bar');
const android=typeof Device!=='undefined', dev=android?Device:null;
const today=()=>L.day(), year=()=>today().slice(0,4), esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
image:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M3 17l6-6 4 4 3-3 5 5 M17 8a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0',share:'M12 16V3 M7 8l5-5 5 5 M5 11H3v10h18V11h-2',
home:'M3 10l9-7 9 7v10H3z M9 20v-7h6v7',list:'M3 6h17v15H3z M3 6l14-3v3 M21 11h-7v5h7z',cal:'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18 M8 14h1m5 0h1m-7 3h1',me:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',add:'M12 5v14M5 12h14',eye:'M2 12Q12 -3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',blind:'M3 3l18 18M2 12q2-4 5-5M17 17q-8 6-15-5M10 5q7-1 12 7l-2 3',right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',close:'M5 5l14 14M19 5L5 19',edit:'M4 16l13-13 4 4-13 13-5 1zM14 6l4 4',check:'M4 12l5 5 11-11',report:'M3 3v18h18M7 15l4-6 4 3 6-8',bell:'M4 17h16l-2-3V9a6 6 0 1 0-12 0v5zM10 20q2 2 4 0',box:'M3 7l9-4 9 4-9 5zM3 7v10l9 5 9-5V7M12 12v10',shield:'M12 2L3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6',dots:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',history:'M3 12a9 9 0 1 0 3-7L3 8M3 3v5h5M12 7v5l4 2',bin:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7',cash:'M2 5h20v14H2zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 12h.5m13 0h.5',bank:'M2 9l10-6 10 6H2zM5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',coin:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M9 8l3 4 3-4m-3 4v5m-3-5h6m-6 2h6',swap:'M3 7h18l-5-4M21 17H3l5 4',down:'M5 9l7 7 7-7',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',up:'M5 15l7-7 7 7',folder:'M2 5h8l2 3h10v12H2z',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',grid:'M4 3h16v18H4zM4 9h16M4 15h16M11 9v12'};
const icon=(k,n=21)=>`<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]||paths.box}"/></svg>`;
const categoryIcon=k=>({term:'cal',stock:'report',wealth:'report',flex:'coin',house:'home',insurance:'shield',debt:'list',loan:'swap',metal:'coin',other:'dots'}[k]||k);
let db,screen='home',stack=[],dlg='',blocked=false,mode='group',selected='',range=30,point='',month=today().slice(0,7),chosen='',calMode='due',filters={},edit='',draft={},settleKey='',catKey='',preview=null,restore=null,reportYear=year(),alarm=null,waiting=false;
const act=(key,v='')=>`data-act="${key}" data-v="${esc(v)}"`;
const btn=(key,content,v='',cl='plain',label='')=>`<button type="button" class="${cl}" ${act(key,v)} ${label?`aria-label="${esc(label)}"`:''}>${content}</button>`;
const icb=(key,k,label,v='')=>btn(key,icon(k),v,'icon',label);
const badge=(text,cl='')=>`<span class="badge ${cl}">${esc(text)}</span>`;
const empty=t=>`<p class="empty">${esc(t)}</p>`;
const note=t=>`<p class="hint">${esc(t)}</p>`;
const find=id=>db.items.find(x=>x.id===id);
const titles={home:'立核资产',list:'资产明细',cal:'到期日历',me:'我的',report:'收益与年报',rates:'外币汇率',cats:'分类管理',trash:'回收站',backup:'备份与恢复',excel:'Excel 导入导出',alerts:'提醒设置',history:'变更记录',past:'已处理记录'};
const opts=(items,value)=>items.map(t=>{let [v,label]=Array.isArray(t)?t:[t,t];return `<option value="${esc(v)}" ${String(value)===String(v)?'selected':''}>${esc(label)}</option>`}).join('');
const pick=(key,title,items,value)=>`<label><span>${esc(title)}</span><select name="${key}">${opts(items,value)}</select></label>`;
const fld=(k,title,value='',type='text',ph='',more='')=>`<label><span>${esc(title)}</span><input name="${k}" type="${type==='money'?'text':type}" ${type==='money'?'inputmode="decimal"':''} placeholder="${esc(ph)}" value="${esc(value)}" ${more} autocomplete="off"></label>`;
const pair=(a,b)=>`<div class="pair">${a}${b}</div>`;
const ck=(key,title,on)=>`<label class="ck"><input type="checkbox" name="${key}" ${on?'checked':''}><span>${esc(title)}</span></label>`;
const submit=(t='保存')=>`<div class="submit"><button class="primary" type="submit">${esc(t)}</button></div>`;
const section=(title,inner,link='')=>`<section><div class="st"><h2>${esc(title)}</h2>${link}</div>${inner}</section>`;
const row=(iconKey,label,action,value='',hint='')=>btn(action,`<i>${icon(iconKey,20)}</i><span>${esc(label)}</span><small>${esc(hint)}</small>${icon('right',16)}`,value,'menu');
const stat=(t,n,c='')=>`<div class="stat"><small>${esc(t)}</small><strong class="${c}">${esc(n)}</strong></div>`;
function num(n){return L.cents(n).replace(/\B(?=(\d{3})+\.)/g,',')}
function money(n,cur='CNY',sign=false){if(db.prefs.hide)return '••••••';if(n==null)return '—';return (sign&&n>0?'+':'')+(n<0?'−':'')+(cur==='CNY'?'¥ ':cur+' ')+(['JPY','KRW'].includes(cur)?String(Math.abs(n)/100):num(Math.abs(n)))}
const pct=(v,t)=>t?(v/t*100).toFixed(1).replace(/\.0$/,'')+'%':'—';
function motionSettings(){
 let reduced=false;
 try{
    reduced=!!((window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)||(android&&dev.reduceMotion&&dev.reduceMotion()));
 }catch(_){}
 document.documentElement.dataset.motion=reduced?'off':'on';
}
function moveIn(el,from,duration=200){
 if(!el||!el.animate||document.documentElement.dataset.motion==='off')return;
 try{
    if(el._enter)el._enter.cancel();
    el._enter=el.animate([{opacity:.42,transform:from},{opacity:1,transform:'none'}],{duration,easing:'cubic-bezier(.2,.75,.22,1)'});
 }catch(_){}
}
function createdNotice(){
 const el=$('toast');
 el.innerHTML='<i>'+icon('check',17)+'</i><span>记录已创建</span>';
 el.classList.add('created','show');
 moveIn(el.querySelector&&el.querySelector('i'),'scale(.64)',220);
 clearTimeout(alarm);alarm=setTimeout(()=>el.classList.remove('show'),1850);
}
function openPicture(){
 modalBox('picture','图片预览',
    `<div class="preview-area"><canvas id="photoCanvas" role="img" aria-label="总资产、分类占比和金额"></canvas></div>
    <div class="photo-actions">
      <div class="spread">${ck('picMask','隐藏金额',db.prefs.hide)}<small>仅对本图生效</small></div>
      <p id="photoHint" class="hint"></p>
      <div class="${android?'pair':'downloadOnly'}">
       ${btn('imageOut',icon('download',19)+(android?'保存到相册':'下载 PNG'),'save',android?'minor':'primary')}
       ${android?btn('imageOut',icon('share',19)+'分享','share','primary'):''}
      </div>
    </div>`,false);
 paintPicture(!!db.prefs.hide);
}
function paintPicture(mask){
 const canvas=$('photoCanvas');
 try{
    const model=OverviewPicture.summary(db,mask);
    OverviewPicture.draw(canvas,model);
    $('photoHint').textContent=mask?'已隐藏金额，图中仍保留分类名称和占比。':'图中含真实金额。保存或分享前请核对内容。';
 }catch(err){close();throw err}
}
function pictureBusy(value){
 waiting=value;
 if(modal.querySelectorAll)for(const el of modal.querySelectorAll('button,input'))el.disabled=value;
}
function exportPicture(op){
 if(dlg!=='picture'||waiting)return;
 const canvas=$('photoCanvas');
 const url=canvas.toDataURL('image/png');
 L.check(url.startsWith('data:image/png;base64,'),'无法生成 PNG，请重试');
 if(android){
    L.check(dev.picture(op,url.slice(url.indexOf(',')+1)),'正在处理图片，请稍候');
    pictureBusy(true);
 }else{
    let link=document.createElement('a');
    link.download='立核资产_演示_'+today()+'.png';link.href=url;
    document.body.appendChild(link);link.click();link.remove();
 }
}
function toast(t){let el=$('toast');el.classList.remove('created');el.textContent=t;el.classList.add('show');clearTimeout(alarm);alarm=setTimeout(()=>el.classList.remove('show'),3100)}
function theme(){document.documentElement.dataset.theme=db.prefs.theme==='system'?(android?dev.dark():window.matchMedia('(prefers-color-scheme: dark)').matches)?'dark':'light':db.prefs.theme}
function commit(fn,title='',rollback=false){
 let tmp=JSON.parse(JSON.stringify(db));fn(tmp);L.checkState(tmp);
 if(title)L.log(tmp,title,today(),rollback?null:db);
 const t=L.totals(tmp);
 tmp.summary=(t.missing.length?'部分 ':'')+'¥ '+num(t.a);
 if(android)L.check(dev.save(JSON.stringify(tmp),rollback),'保存失败，原账本未更改。请检查存储空间');
 db=tmp;point='';theme();
}
function safeRun(fn){try{fn()}catch(e){toast(e.message||'操作未能完成')}}
function modalBox(tag,title,inside,form=true){
 $('toast').classList.remove('show');
 dlg=tag;document.body.classList.add('lock');
 modal.innerHTML=`<div class="shade" ${act('close')}></div><div class="sheet${tag==='picture'?' photo-sheet':''}" role="dialog" aria-modal="true"><div class="handle"></div><header><h2>${esc(title)}</h2>${icb('close','close','关闭')}</header>${form?`<form id="entry" novalidate>${inside}</form>`:inside}</div>`;
}
function close(){
 if(dlg==='update'){dev.update('cancel',updateId);updateStage=''}
 if(dlg==='settle')settleDraft={};
 if(dlg==='picture'&&$('photoCanvas'))$('photoCanvas').width=1;
 dlg='';modal.innerHTML='';document.body.classList.remove('lock');if(!waiting){preview=restore=null}
}
function go(next,root=false){
 const changed=screen!==next;
 if(root){stack=[];filters={};chosen='';calMode='due';month=today().slice(0,7)}
 else if(next!==screen)stack.push(screen);
 close();screen=next;render();window.scrollTo(0,0);
 if(changed)moveIn(main,root?'translateY(7px)':'translateX(12px)',210);
}
function back(){
 if(waiting)return true;
 if(dlg){close();return true}
 if(stack.length){screen=stack.pop();render();window.scrollTo(0,0);moveIn(main,'translateX(-10px)',190);return true}
 if(screen!=='home'){go('home',true);return true}return false
}
window.goBack=back;
function header(title,extra='',sub=''){
 return `<header class="pagehead"><div>${stack.length?icb('back','left','返回'):''}<div><h1>${esc(title)}</h1>${sub?`<small>${esc(sub)}</small>`:''}</div></div>${extra}</header>`
}
const plus=()=>btn('new',icon('add',17)+'创建','','create');
const eye=()=>icb('hide',db.prefs.hide?'blind':'eye',db.prefs.hide?'显示金额':'隐藏金额');
const dot=c=>`<span class="dot" style="background:${c}"></span>`;
function caution(t){return t.missing.length?btn('page',`${t.missing.length} 笔缺少 ${[...new Set(t.missing)].join('、')} 汇率，暂未计入。去补录`,'rates','warn'):''}
function urgency(x){let n=L.urgent(x);if(n>7)return '';return badge(n<0?'! 已到期，待处理':n===0?'! 今日到期':(n<=3?'! ':'')+'还剩 '+n+' 天',n<=0?'red':n<=3?'amber':'')}
function decor(){
 let lines='';
 for(let i=0;i<17;i++)lines+=`<path d="M-8 ${170+i*4} C90 ${95+i*7},142 ${256-i*3},248 ${182-i*4} S351 ${50+i*5},450 ${92+i*3}"/>`;
 return `<svg class="silk" viewBox="0 0 420 245" preserveAspectRatio="none" aria-hidden="true"><g stroke="#EAC58E" stroke-width=".55" fill="none">${lines}</g></svg>`
}
function pieData(t){
 const list=(mode==='bank'?t.banks:t.groups).filter(g=>g.value>0);
 const active=list.find(g=>g.id===selected);
 const center=`<small>${esc(active?active.name:mode==='bank'?'持有机构':'资产类别')}</small><b>${active?pct(active.value,t.a):list.length+' '+(mode==='bank'?'家':'类')}</b>${active?`<em>${money(active.value)}</em>`:''}`;
 const drill=active?btn('drill','查看「'+esc(active.name)+'」明细',active.id,'minor'):'';
 return {list,active,center,drill};
}
function donut(t){
 const {list,active,center,drill}=pieData(t);
 let legend='',arcs='',offset=-Math.PI/2;
 const coord=angle=>`${90+71*Math.cos(angle)} ${90+71*Math.sin(angle)}`;
 list.forEach((g,i)=>{
   const color=mode==='bank'?L.colors[i%L.colors.length]:g.color;
   const span=2*Math.PI*g.value/t.a,gap=Math.min(.015,span*.10),current=g===active;
   const geometry=list.length===1?'circle cx="90" cy="90" r="71"':`path d="M${coord(offset+gap)} A71 71 0 ${span-gap*2>Math.PI?1:0} 1 ${coord(offset+span-gap)}"`;
   arcs+=`<${geometry} class="slice${current?' raised':active?' muted':''}" fill="none" stroke="${color}" stroke-width="17" ${act('segment',g.id)}/>`;
   legend+=`<button class="legend${current?' selected':''}" type="button" ${act('segment',g.id)} aria-pressed="${current}">${dot(color)}<span>${esc(g.name)}</span><b>${pct(g.value,t.a)}</b></button>`;
   offset+=span;
 });
 return `<div class="split"><div class="donut"><svg aria-hidden="true" viewBox="0 0 180 180">${arcs||'<circle cx="90" cy="90" r="71" fill="none" stroke="var(--line)" stroke-width="15"/>'}</svg><div id="chartLabel" class="center" aria-live="polite">${center}</div></div>
 <div class="legends">${legend||`<strong>还没有资产</strong>${note('创建第一笔记录后，在这里查看资金分布。')}${btn('new','添加资产','','link')}`}</div></div><div id="chartDrill">${drill}</div>`;
}
// Update only the selection. Retaining the real SVG nodes lets deselection and rapid taps interpolate.
function chooseSegment(v){
 selected=selected===v?'':v;
 if(!main.querySelectorAll||!$('chartLabel')){render();return}
 const {active,center,drill}=pieData(L.totals(db));
 for(const el of main.querySelectorAll('.slice')){
   const on=!!active&&el.dataset.v===selected;
   el.classList.toggle('raised',on);el.classList.toggle('muted',!!active&&!on);
 }
 for(const el of main.querySelectorAll('.legend')){
   const on=!!active&&el.dataset.v===selected;
   el.classList.toggle('selected',on);el.setAttribute('aria-pressed',String(on));
 }
 $('chartLabel').innerHTML=center;
 $('chartDrill').innerHTML=drill;
 moveIn($('chartLabel'),'scale(.93)',175);
}
function trend(){
 const hs=db.history, start=range?L.add(today(),1-range):db.created;
 const prev=hs.filter(h=>h.date<start).pop();
 let list=hs.filter(h=>h.date>=start);
 if(prev&&(!list.length||list[0].date!==start))list.unshift({...prev,date:start});
 if(list.length&&list[list.length-1].date!==today())list.push({...list[list.length-1],date:today()});
 if(list.length<2)return empty('已有 '+list.length+' 天记录。跨日后可查看资产趋势。');
 const min=Math.min(...list.map(h=>h.a)),max=Math.max(...list.map(h=>h.a)),span=Math.max(1,L.gap(today(),list[0].date));
 const coords=list.map(h=>[8+304*L.gap(h.date,list[0].date)/span,max===min?55:95-81*(h.a-min)/(max-min)]);
 const ix=Math.max(0,point===''?list.length-1:Math.min(+point,list.length-1)), h=list[ix];
 let path=coords.map((v,i)=>(i?'L':'M')+v.join(' ')).join(' ');
 const targets=coords.map((p,i)=>`<circle cx="${p[0]}" cy="${p[1]}" r="8" fill="transparent" ${act('point',i)}/>`).join('');
 return `<div class="period">${[[7,'7天'],[30,'30天'],[183,'半年'],[365,'一年'],[0,'全部']].map(([n,v])=>btn('range',v,n,range===n?'chosen':'plain')).join('')}</div>
 <svg class="chart" viewBox="0 0 320 112"><defs><linearGradient id="grad" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#c19856" stop-opacity=".28"/><stop offset="1" stop-color="#c19856" stop-opacity="0"/></linearGradient></defs><path d="M7 14H313 M7 55H313 M7 95H313" stroke="var(--line)" fill="none" stroke-dasharray="4 4"/><path d="${path}L312 111H8Z" fill="url(#grad)"/><path d="${path}" stroke="#bd9150" stroke-width="2.4" fill="none"/><circle cx="${coords[ix][0]}" cy="${coords[ix][1]}" r="4" fill="#bd9150"/>${targets}</svg>
 <div class="spread"><small>${list[0].date}</small><small>${today()}</small></div>
 <input aria-label="选择历史快照" type="range" id="slider" min="0" max="${list.length-1}" value="${ix}">
 <b>${h.date}</b><div class="metrics">${stat('总资产',money(h.a))}${db.prefs.debt?stat('负债',money(h.l))+stat('净资产',money(h.net)):''}</div>`;
}
function home(){
 const all=L.live(db),t=L.totals(db),p=db.prefs;
 const prev=db.history.filter(h=>h.date.slice(0,7)<today().slice(0,7)).pop();
 const due=all.filter(x=>L.urgent(x)<=3).sort((a,b)=>a.due.localeCompare(b.due));
 const info=t.groups.length;
 let list=db.cats.filter(c=>!c.parent&&!c.hidden&&(p.debt||c.kind!=='debt')).map(c=>{
   let set=all.filter(x=>L.group(db,x).id===c.id);
   let tot=L.totals(db,set),amount=c.kind==='debt'?tot.l:tot.a;
   let urgent=set.filter(x=>L.urgent(x)<=3);
   let alert=urgent.some(x=>L.urgent(x)<=0);
   return {v:amount,n:set.length,html:btn('group',`<i class="catIcon" style="color:${c.color}">${icon(categoryIcon(c.kind),22)}</i><div class="grow"><b>${esc(c.name)}</b>${urgent.length?' '+badge('! '+urgent.length,alert?'red':'amber'):''}<small>${set.length} 笔${tot.missing.length?' · 缺汇率':''}</small></div><div class="end"><strong>${money(amount)}</strong><small>${c.kind==='debt'?'单独统计':pct(amount,t.a)}</small></div>${icon('right',15)}`,c.id,'line')};
 });
 let show=filters.showempty||!info?list:list.filter(c=>c.n);
 return `<div class="hero">${decor()}<header><h1><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="#ECD199" stroke-width="1.8"><path d="M2 7l10-6 10 6-10 6z M2 12l10 6 10-6M2 17l10 6 10-6"/></svg>立核资产</h1>${plus()}</header>
 <div class="balance"><div>总资产 <span>CNY</span>${eye()}${btn('picture',icon('image',17)+'生成图片','','photo-entry')}</div><strong class="${num(t.a).length>14?'long':''}"><em>¥</em>${p.hide?'••••••':num(t.a)}</strong></div>
 <div class="metrics">${p.debt?stat('净资产',money(t.net))+stat('总负债',money(t.l)):stat('持有资产',all.filter(x=>x.kind!=='debt').length+' 笔')}${stat('较上月',prev?money(t.a-prev.a,'CNY',true):'暂无对比')}</div></div>
 <div class="body overlap">
 ${due.length?btn('tab',`${icon('bell',20)}<div class="grow"><b>${due.length} 笔到期待办</b><small>最近 ${due[0].due} · 折合 ${money(L.sum(due.map(x=>L.converted(db,x)||0)))}</small></div>${icon('right',16)}`,'cal','duebox'):''}
 ${caution(t)}
 ${section('资产分布',donut(t),`<div class="switch">${btn('mode','分类','group',mode==='group'?'chosen':'plain')}${btn('mode','机构','bank',mode==='bank'?'chosen':'plain')}</div>`)}
 ${section('分类明细',show.map(x=>x.html).join('')+(show.length<list.length?btn('emptycats','显示空分类','','minor'):''),btn('page','管理分类','cats','link'))}
 ${section('资产趋势',p.chart?trend():'',icb('fold',p.chart?'up':'down','折叠或展开趋势'))}
 ${btn('page','查看收益与年度报告','report','minor')}${!android?note('本地演示环境 · 数据仅在本次预览中保留'):''}</div>`;
}


function itemRow(x){
 const c=L.cat(db,x.cat),p=db.prefs;
 let lines=[x.bank||'',x.rate?'年化 '+esc(x.rate)+'%':'',x.due?(x.event|| (x.kind==='debt'?'还款':'到期'))+' '+x.due:'',x.asof?'估值 '+x.asof:''].filter(Boolean);
 let over=x.asof&&+p.stale&&L.gap(today(),x.asof)>p.stale;
 return btn('detail',`<div class="grow"><div class="spread"><b>${esc(x.name)}</b><strong>${money(x.value,x.cur)}</strong></div><small>${esc([c.name,...lines].join(' · '))}</small>${x.status==='live'?urgency(x)+(over?badge('估值待更新','amber'):''):badge(x.status==='trash'?'已删除':'已处理 '+x.closed)}${x.cur!=='CNY'?badge(L.converted(db,x)==null?'缺少汇率':money(L.converted(db,x))):''}</div>${icon('right',15)}`,x.id,'line');
}
function itemsView(){
 let list=L.live(db);const f=filters;
 if(f.cat)list=list.filter(x=>L.category(db,f.cat).includes(x.cat));
 if(f.org)list=list.filter(x=>(x.bank||'未指定')===f.org);
 if(f.q)list=list.filter(x=>[x.name,x.bank,x.notes,x.code].join(' ').toLowerCase().includes(f.q.toLowerCase()));
 list.sort((x,y)=>f.sort==='amount'?(L.converted(db,y)||0)-(L.converted(db,x)||0):f.sort==='name'?x.name.localeCompare(y.name,'zh'):f.sort==='date'?L.urgent(x)-L.urgent(y):y.updated.localeCompare(x.updated));
 let t=L.totals(db,list);
 return caution(t)+`<section><div class="spread"><b>${list.length} 笔记录</b>${btn('resetfilter','清除筛选','','link')}</div><div class="metrics">${stat('资产合计',money(t.a))}${list.some(x=>x.kind==='debt')?stat('负债合计',money(t.l)):''}</div>${list.map(itemRow).join('')||empty('没有符合条件的记录')}${btn('new',icon('add',18)+'添加记录','','minor')}</section>`;
}
function catChoices(keep='',includeHidden=true){
 return db.cats.filter(c=>!c.parent).reduce((a,c)=>a.concat([c],db.cats.filter(d=>d.parent===c.id)),[]).filter(c=>includeHidden||c.id===keep||(!c.hidden&&!(c.parent&&L.cat(db,c.parent).hidden))).map(c=>[c.id,(c.parent?'　':'')+c.name]);
}
function listPage(){
 let f=filters,orgs=[...new Set(L.live(db).map(x=>x.bank||'未指定'))];
 return header(f.cat?L.cat(db,f.cat).name:'资产明细',`<div>${eye()}${plus()}</div>`)+`<div class="body"><div class="search">${icon('search',18)}<input id="search" placeholder="搜索名称、机构或备注" value="${esc(f.q)}"></div><div class="filters">
 <select aria-label="分类筛选" id="catFilter">${opts([['','全部分类'],...catChoices()],f.cat)}</select><select id="orgFilter" aria-label="机构筛选">${opts([['','全部机构'],...orgs],f.org)}</select><select id="sortFilter" aria-label="排序">${opts([['updated','最近修改'],['date','到期最近'],['amount','金额最高'],['name','名称排序']],f.sort)}</select></div><div id="items">${itemsView()}</div>${btn('page','收益与年度报告','report','minor')}</div>`;
}
function formData(){
 const f=$('entry'),r={};
 for(let el of f.elements)if(el.name)r[el.name]=el.type==='checkbox'?el.checked:el.value;
 return r
}
function editForm(x=null,changes=null){
 if(!changes){edit=x?x.id:'';draft=x?L.formFor(x):{cat:filters.cat||'cash',cur:'CNY',asof:today(),basis:'365'}}
 else draft=changes;
 const f=draft,c=L.cat(db,f.cat),k=c.kind,asksBank=!['cash','goods','metal','house'].includes(k),debt=k==='debt';
 let fields=pick('cat','资产大类',catChoices(f.cat,false),f.cat);
 if(debt)fields+=pick('debt','负债类型',L.debtNames,f.debt);
 if(asksBank)fields+=fld('bank',['bank','term','wealth','flex'].includes(k)?'银行或平台 *':'机构（选填）',f.bank,'text','机构名称','maxlength="60"');
 fields+=fld('name',debt?'负债名称':'资产名称',f.name,'text',c.name,'maxlength="70"');
 let label=({bank:'余额',term:'本金',debt:'剩余待还',stock:'持仓市值',wealth:'当前价值',insurance:'现金价值',goods:'当前估值',house:'当前估值',loan:'尚未收回'})[k]||'金额';
 let cur=pick('cur','币种',L.currencies,f.cur);
 if(k==='metal')fields+=pair(fld('weight','重量 *',f.weight,'money'),pick('unit','单位',['克','千克','盎司'],f.unit))+pair(fld('price','每单位价格 *',f.price,'money'),cur);
 else fields+=`<div class="pair moneyrow">${fld('value',label+(k==='wealth'?'':' *'),f.value,'money',k==='wealth'?'未填时使用本金':'0.00')}${cur}</div>`;
 if(k==='bank')fields+=note('只填写活期余额，剔除已单独记录的定期和理财。');
 if(['wealth','stock','flex'].includes(k))fields+=fld('cost',k==='stock'?'持仓总成本':'本金',f.cost,'money','选填，用于收益分析');
 if(['term','wealth','flex'].includes(k)){
    let annual=fld('rate','年化利率 %'+(k==='term'?' *':''),f.rate,'money','例如 2.15');
    fields+=k==='flex'?annual:pair(annual,pick('basis','单利计息基数',[['365','365 天'],['360','360 天'],['366','366 天']],f.basis))+pair(fld('start','起息日'+(k==='term'?' *':''),f.start,'date'),fld('due','到期日'+(k==='term'?' *':''),f.due,'date'));
 }
 if(k==='stock')fields+=pair(fld('code','证券代码',f.code),fld('qty','持仓数量',f.qty,'money'));
 if(k==='insurance')fields+=fld('face','保额（不纳入资产）',f.face,'money')+pick('event','保单提醒事项',['到期','缴费'],f.event);
 if(['insurance','loan','debt','other'].includes(k))fields+=fld('due',debt?'还款日':k==='loan'?'约定收回日':'提醒日期',f.due,'date');
 if(L.valuation.includes(k))fields+=fld('asof','估值日期',f.asof||today(),'date');
 fields+='<div id="calc"></div>'+`<label><span>备注</span><textarea name="notes" maxlength="500" placeholder="选填">${esc(f.notes)}</textarea></label>`;
 modalBox('edit',edit?'修改记录':(debt?'新增负债':'创建资产'),fields+submit(edit?'保存修改':'保存记录'));calc();
}
function calc(){
 if(dlg!=='edit')return;
 let f=formData(),c=L.cat(db,f.cat);
 $('calc').innerHTML='';
 if(!c||!['metal','term','wealth'].includes(c.kind))return;
 try{
   let x=L.rec(db,{...f,bank:f.bank||'预览'}),e=L.estimate(x);
   if(e)$('calc').innerHTML=note(`共 ${e.days} 天，预计利息 ${money(e.interest,x.cur)}，预计本息 ${money(e.total,x.cur)}`);
   if(x.kind==='metal')$('calc').innerHTML=note('当前估值 '+money(x.value,x.cur));
 }catch(_){}
}
const kv=(a,b)=>b==null||b===''?'':`<div class="kv"><small>${esc(a)}</small><b>${esc(b)}</b></div>`;
function detail(key){
 const x=find(key),kind=x.kind,e=L.estimate(x),active=x.status==='live',trash=x.status==='trash';
 let body=`<div class="big">${money(x.value,x.cur)}</div>`+urgency(x)+kv('分类',L.cname(db,x))+kv('机构',x.bank)+kv('类型',x.debt)+kv('折合人民币',x.cur==='CNY'?'':L.converted(db,x)==null?'暂缺汇率':money(L.converted(db,x)))+
 kv('年化利率',x.rate?x.rate+'%':'')+kv('起息日',x.start)+kv(x.event==='缴费'?'缴费日':kind==='debt'?'还款日':'到期日',x.due)+kv('估值日期',x.asof)+kv('证券代码',x.code)+kv('数量',x.qty)+kv('重量',x.weight?x.weight+' '+x.unit:'')+kv('单位价格',x.price?(db.prefs.hide?'••••••':x.price):'')+kv('成本或本金',x.cost!=null?money(x.cost,x.cur):'')+kv('保额',x.face!=null?money(x.face,x.cur):'');
 if(e)body+=kv('存期 / 计息基数',e.days+' 天 / '+x.basis+' 天')+kv('预计利息',money(e.interest,x.cur))+kv('预计到期本息',money(e.total,x.cur));
 if(x.cost!=null)body+=kv('浮动盈亏',money(x.value-x.cost,x.cur,true));
 body+=kv('最后更新',x.updated)+kv('备注',x.notes)+kv('处理日期',x.closed)+kv('实际金额',x.real!=null?money(x.real,x.cur):'')+kv('资金去向',x.target)+kv('处理备注',x.extra);
 if(x.credit!=null&&x.target)body+=kv('本次增加余额',money(x.credit,x.cur,true));
 if(x.income!=null&&['term','wealth'].includes(kind))body+=kv('本次计入收益',money(x.income,x.cur,true));
 if(active){
   if(kind==='insurance'&&x.event==='缴费')body+=btn('edit','更新缴费日期',key,'minor');
   else if(x.due||['term','wealth','debt','loan','stock','flex'].includes(kind))body+=btn('settle',kind==='debt'?'确认结清负债':x.due?'处理到期 / 结清':'处理资金',key,'primary');
   body+=pair(btn('edit','修改',key,'minor'),btn('remove','删除',key,'danger'));
 }else if(trash)body+=btn('recover','恢复到原分类',key,'primary');
 modalBox('detail',x.name,body,false);
}
let settleDraft={};
function settlementFields(f=formData()){
 return {...f,create:f.create==='1',included:f.credit===false};
}
function settlement(key,changes=null){
 settleKey=key;
 const x=find(key),deposit=x.kind==='term',term=deposit||x.kind==='wealth',debt=x.kind==='debt';
 const targets=L.recipients(db,x);
 if(!changes){
   settleDraft={mode:debt?'manual':'cash',real:L.defaultAmount(x),rate:x.rate||'',start:today(),gains:true,
     target:targets.length?targets[0].id:'',create:!targets.length,newKind:'bank',newBank:x.bank||'',credit:true};
 }else Object.assign(settleDraft,changes);
 const f=settleDraft,transfers=['cash','principal'].includes(f.mode),roll=['both','principal'].includes(f.mode);
 const choices=[['cash',deposit?'本息一起转入':'全部转入活期或现金']];
 if(term)choices.push(['both','本息一起续存'],['principal','本金续存，利息转入账户']);
 choices.push(['manual','只归档，不转账']);
 let body=debt?'':pick('mode','处理方式',choices,f.mode);
 const est=deposit?L.estimate(x):null;
 if(est)body+=`<div class="basis"><span>本金 <b>${money(x.value,x.cur)}</b></span><span>预计利息 <b>${money(est.interest,x.cur)}</b></span></div>`;
 body+=fld('real',debt?'实际还款金额':(term?'实际本息合计':'实际到账金额')+' · '+x.cur,f.real,'money');
 if(deposit)body+=note(x.due>today()?'尚未到期，提前支取请按银行实际到账金额填写。':'已按年利率 '+x.rate+'% 预填本息，请核对银行实际到账金额。');
 if(transfers){
   const label='转入账户（同币种 · '+x.cur+'）';
   let account='';
   if(f.create){
     account+=`<input name="create" type="hidden" value="1"><div class="spread"><b>${label}</b>${targets.length?btn('existingTarget','选择已有账户','','link'):''}</div>`;
     account+=note(targets.length?'新账户余额从 0 开始，确认时一起保存。':'暂无同币种账户。请在下方新建，确认时一起保存。');
     account+=pick('newKind','新建账户类型',[['bank','活期与钱包'],['cash','现金']],f.newKind);
     const name=fld('newName','账户名称',f.newName,'text',f.newKind==='bank'?'如 工资卡':'如 备用金','maxlength="70"');
     account+=f.newKind==='bank'?pair(fld('newBank','银行或平台',f.newBank,'text','请填写','maxlength="60"'),name):name;
   }else{
     const list=targets.map(t=>[t.id,(t.bank?t.bank+' · ':'')+t.name+'  '+money(t.value,t.cur)]);
     account+=`<div class="spread"><label for="payee">${label}</label>${btn('createTarget',icon('add',16)+'新建账户','','link')}</div><select name="target" id="payee">${opts(list,f.target)}</select>`;
     account+=ck('credit',f.mode==='principal'?'把利息加到余额':'把到账金额加到余额',f.credit)+note('如果你已在本账本里加过这笔钱，请取消勾选。');
   }
   body+='<div id="accountFields" class="payee">'+account+'</div>';
 }
 if(roll)body+=fld('rate','新年化利率 %',f.rate,'money')+pair(fld('start','新起息日',f.start,'date'),fld('due','新到期日',f.due,'date'));
 if(term){
   body+=ck('gains',deposit?'把利息记入收益':'把盈亏记入收益',f.gains)+note('只做统计，不加余额。已登记过就取消勾选。');
   if(!L.rate(db,x.cur))body+='<div id="fxFields">'+fld('fx','收益折算汇率 · 1 '+x.cur+' 兑人民币',f.fx,'money','填写后同时保存今日汇率')+'</div>';
 }
 if(f.mode==='manual')body+=note(debt?'只结清负债，不扣减账户余额。':'这笔记录将归档，其他账户余额不变。');
 body+='<div id="outcome" aria-live="polite"></div><details class="memo" '+(f.extra?'open':'')+'><summary>处理备注（选填）</summary>'+fld('extra','备注',f.extra)+'</details>';
 const confirm=debt?'确认结清':f.mode==='manual'?'确认归档':roll?'确认续存':'确认入账并归档';
 body+='<div class="submit settlement-submit"><button class="primary" type="submit">'+confirm+'</button><small>仅在本地记账，不会操作银行账户</small></div>';
 modalBox('settle',x.name,body);
 previewSettlement();
}
function previewSettlement(){
 const x=find(settleKey),cur=x.cur,f=settlementFields(),panel=$('outcome');
 try{
   const a=L.settlementAmounts(x,f);
   const fmt=(n,sign=false)=>money(n,cur,sign);
   const fields=$('accountFields'),fx=$('fxFields');
   if(fields)fields.hidden=!a.transfer;
   if(fx)fx.hidden=!a.income;
   let lines='';
   if(a.transfer){
     const account=f.create?{name:f.newName||'新账户',value:0}:find(f.target);
     if(account)lines+=kv(account.name+(a.included?' · 余额不变':' · 入账后'),fmt(L.safe(account.value+a.credit)));
     lines+=kv('本次增加余额',fmt(a.credit,true));
   }
   if(a.reinvest)lines+=kv('续存金额',fmt(a.reinvest));
   if(['term','wealth'].includes(x.kind))lines+=kv('本次计入收益',fmt(a.income,true));
   if(a.gain<0&&x.kind==='term')lines+=note('到账少于本金，请核对。勾选收益时差额记为亏损。');
   panel.innerHTML=lines;
 }catch(e){panel.innerHTML=note(e.message)}
}
function calendar(){
 const all=L.live(db).filter(x=>x.due).sort((x,y)=>x.due.localeCompare(y.due));
 const monthly=all.filter(x=>x.due.slice(0,7)===month),first=month+'-01',start=(new Date(first+'T12:00:00').getDay()+6)%7;
 let dates='';for(let j=0;j<start;j++)dates+='<span></span>';
 for(let i=1;i<=31;i++){
    let dt=month+'-'+L.pad(i);if(!L.validDay(dt))break;
    let n=monthly.filter(x=>x.due===dt).length;
    dates+=btn('day',i+(n?'<i></i>':''),dt,(dt===chosen?'picked ':'')+(dt===today()?'now':''));
 }
 const bills=monthly.filter(x=>x.kind==='debt'),assets=monthly.filter(x=>x.kind!=='debt'&&x.event!=='缴费');
 let html=header('到期日历',icb('page','bell','设置提醒','alerts'))+`<div class="body"><section><div class="spread">${icb('month','left','上月',-1)}<b>${month.replace('-',' 年 ')} 月</b>${icb('month','right','下月',1)}</div><div class="calendar">${[...'一二三四五六日'].map(t=>`<small>${t}</small>`).join('')}${dates}</div>
 <div class="metrics">${stat('本月到期资产',money(L.totals(db,assets).a))}${stat('本月到期负债',money(L.totals(db,bills).l))}</div>${caution(L.totals(db,monthly))}</section>`;
 html+=`<div class="period">${[['due','待办'],['month','本月'],['all','全部日程'],['past','已处理']].map(([n,t])=>btn('calMode',t,n,calMode===n?'chosen':'plain')).join('')}</div>`;
 const group=(title,set)=>section(title,set.map(itemRow).join('')||empty('暂无记录'));
 if(chosen)html+=group(chosen,all.filter(x=>x.due===chosen));
 else if(calMode==='due'){
    let late=all.filter(x=>x.due<today());if(late.length)html+=group('已到期，待处理',late);
    html+=group('今天至未来 3 天',all.filter(x=>x.due>=today()&&L.urgent(x)<=3));
    let soon=all.filter(x=>L.urgent(x)>3&&L.urgent(x)<=30);if(soon.length)html+=group('未来 4 至 30 天',soon);
 }else if(calMode==='past')html+=group('已处理',db.items.filter(x=>x.status==='closed').reverse());
 else html+=group(calMode==='all'?'全部日程':'本月日程',calMode==='all'?all:monthly);
 return html+'</div>';
}


let updateId=0,updateStage='';
function startCheck(){
 updateId++;
 updateStage='checking';
 modalBox('update','检查更新',kv('当前版本','v'+APP_VERSION)+'<p class="hint" id="updateProgress" role="status">正在从 GitHub 获取最新正式版…</p>'+btn('close','取消','','minor'),false);
 dev.update('check',updateId);
}
function showInstall(){
 const allowed=dev.canInstall();
 modalBox('update','安装包已验证',note('文件、版本、包名和签名均已核对。请在系统提示中确认覆盖安装，无需卸载原应用。')+
   (allowed?'':note('请先允许「立核资产」安装应用，返回后再点「安装更新」。'))+
   btn('installUpdate',allowed?'安装更新':'前往授权','','primary')+btn('close','稍后再说','','minor'),false);
}
function updateStatus(m){
 if(dlg!=='update'||m.id!==updateId)return;
 if(m.state==='retry'){$('updateProgress').textContent=m.detail;return}
 updateStage=m.state;
 const versions=kv('当前版本','v'+APP_VERSION);
 switch(m.state){
 case 'current':return modalBox('update','已是最新版本',versions+kv('最新正式版','v'+m.detail)+btn('close','完成','','primary'),false);
 case 'available':return modalBox('update','发现新版本 v'+m.version,versions+
    kv('下载大小',Math.ceil(m.size/1024)+' KB')+'<p class="hint" style="white-space:pre-wrap">'+esc(m.notes)+'</p>'+
    note('覆盖安装保留本机账本，建议先导出加密备份。')+
    btn('downloadUpdate','下载更新','','primary')+btn('page','先去备份','backup','minor'),false);
 case 'progress':$('updateProgress').textContent=m.detail==='100'?'正在校验安装包…':'正在下载 '+m.detail+'%';return;
 case 'ready':return showInstall();
 case 'installer':return close();
 case 'error':return modalBox('update','更新未完成',note(m.detail)+note('原应用和账本保持不变。')+
    btn('checkUpdate','重试','','primary')+btn('close','关闭','','minor'),false);
 }
}
function mePage(){
 let p=db.prefs;
 return header('我的')+`<div class="body"><div class="brand">${icon('shield',31)}<div><h2>本地加密账本</h2><small>立核资产 · v${APP_VERSION}</small></div></div>`+
 section('账本管理',row('report','收益与年度报告','page','report')+row('swap','外币汇率','page','rates')+row('dots','分类管理','page','cats')+row('history','变更记录','page','history')+row('bin','回收站','page','trash',db.items.filter(x=>x.status==='trash').length+' 笔'))+
 section('数据与提醒',row('bell','提醒设置','page','alerts',android&&dev.allowed()?'可通知':'仅应用内')+row('shield','备份与恢复','page','backup')+row('grid','Excel 导入导出','page','excel'))+
 section('显示与隐私',`<div class="spread"><b>主题</b><div class="switch">${[['system','系统'],['light','浅色'],['dark','深色']].map(([k,n])=>btn('theme',n,k,p.theme===k?'chosen':'plain')).join('')}</div></div>`+
 ck('pref-hide','隐藏金额',p.hide)+ck('pref-debt','在首页显示负债与净资产',p.debt)+ck('pref-widget','在桌面小组件上显示资产金额',p.widget)+note('小组件默认隐藏金额。开启全局隐藏后，桌面也会遮挡金额。各手机账本独立保存，不自动同步。'))+
 (android?section('应用更新',row('download','检查更新','checkUpdate','','v'+APP_VERSION)+note('仅手动检查和下载时连接 GitHub，不上传账本。'))+btn('diagnose','本机自检与测试通知','','minor'):'')+note('仅作个人记录。金额、估值和收益以你核实录入的内容为准。')+'</div>';
}
function report(){
 const r=L.annual(db,reportYear),now=year()===reportYear;
 const yopts=[...new Set([year(),...db.history.map(h=>h.date.slice(0,4)),...db.income.map(h=>h.date.slice(0,4))])].sort().reverse();
 const breakdown=arr=>arr.map(e=>kv(e.name,money(e.value)+'  /  '+pct(e.value,r.last.a))).join('')||empty('暂无数据');
 const floating=L.live(db).filter(x=>['stock','wealth','flex'].includes(x.kind));
 const known=floating.filter(x=>x.cost!=null&&L.rate(db,x.cur));
 let out=header('收益与年度报告',eye())+`<div class="body"><div class="spread"><select id="year" aria-label="选择年度">${opts(yopts,reportYear)}</select>${btn('xlsx','导出年报','year','link')}</div>`;
 if(r.first&&r.last)out+=section('资产变化',note(r.from+' 至 '+r.to)+['a','l','net'].map((k,i)=>`<h3>${['总资产','总负债','净资产'][i]}</h3><div class="metrics">${stat('期初',money(r.first[k]))}${stat('期末',money(r.last[k]))}${stat('变动',money(r.last[k]-r.first[k],'CNY',true))}</div>`).join('')+caution(r.last));
 out+=section('已确认收益',`<div class="big">${money(r.gain,'CNY',true)}</div>`+['实际利息','分红','已实现盈亏'].map(t=>kv(t,money(L.sum(r.income.filter(k=>k.type===t).map(k=>k.base))))).join('')+kv('汇率变动影响（单列）',money(r.fx,'CNY',true))+
 note('手工登记仅用于收益统计。收款后请同步核对账户余额，已在到期处理中确认的收益无需重复登记。')+btn('income','登记收益','','minor'));
 if(r.income.length)out+=section('收益明细',r.income.slice().reverse().map(x=>btn('deleteIncome',`<div class="grow"><b>${esc(x.name)}</b><small>${x.date} · ${esc(x.type)}</small></div><b>${money(x.value,x.cur)}</b>${icon('bin',16)}`,x.id,'line')).join(''));
 if(now)out+=section('当前持仓浮动盈亏',kv('已知成本部分',known.length?money(L.sum(known.map(x=>L.converted(db,{...x,value:x.value-x.cost}))),'CNY',true):'暂无可比数据')+note((floating.length-known.length)+' 笔缺少成本或汇率。浮动盈亏未计入已确认收益。'));
 if(r.last)out+=section('期末分类分布',breakdown(r.last.groups))+section('期末机构分布',breakdown(r.last.banks));
 return out+'</div>';
}
function newIncome(){
 modalBox('income','登记收益',fld('name','名称','','text','例如 基金分红','maxlength="70"')+pick('type','类型',['实际利息','分红','已实现盈亏'],'实际利息')+pair(fld('value','金额，可填负数','','money'),pick('cur','币种',L.currencies,'CNY'))+fld('date','实际日期',today(),'date')+submit());
}
function ratePage(){
 let set=L.currencies.slice(1).map(cur=>({cur,r:L.rate(db,cur)}));
 const history=db.rates.slice().reverse().map(x=>kv(x.date+' · '+x.cur,String(x.rate/1000000))).join('');
 return header('外币汇率',btn('rate','新增','','create'))+`<div class="body">${section('每单位外币折合人民币',note('手工录入汇率，保留每次更新。历史资产快照保持原值。')+set.map(({cur,r})=>row('swap',cur,'rate',cur,r===null?'未设置':String(r/1000000))).join(''))}${history?section('汇率录入历史',history):''}</div>`;
}
function categoryPage(){
 return header('分类管理',btn('newCat','新增','','create'))+`<div class="body">${note('隐藏分类仅从首页卡片和新建列表中移除。已有金额仍计入资产分布和汇总。')}<section>${catChoices().map(([k,t])=>{
   const c=L.cat(db,k);
   return `<div class="line">${dot(c.color)}${btn('editCat',esc(t)+(c.hidden?' · 隐藏':''),c.id,'grow cattext')}${icb('orderup','up','向上移动',c.id)}${icb('orderdown','down','向下移动',c.id)}${icb('hideCat',c.hidden?'blind':'eye','隐藏或显示',c.id)}</div>`}).join('')}</section></div>`;
}
function categoryEditor(k){
 catKey=k;let c=L.cat(db,k);
 let body=fld('name','分类名称',c?c.name:'','text','例如 美元存款','maxlength="20"');
 if(!c)body+=pick('parent','上级分类',[['','独立大类'],...db.cats.filter(c=>!c.parent).map(c=>[c.id,c.name])],'')+pick('kind','独立大类使用的表单',L.kinds.filter(k=>k!=='debt').map((k,i)=>[k,L.names[i]]),'other')+note('子类自动沿用上级表单。');
 if(c&&!L.kinds.includes(k))body+=btn('deleteCat','删除分类',k,'danger');
 modalBox('cate',c?'修改分类':'新建分类',body+submit());
}
function delcat(k){
 const c=L.cat(db,k);
 L.check(c&&!L.kinds.includes(k)&&!db.cats.some(b=>b.parent===k),'请先处理此类别的子类');
 const others=db.cats.filter(e=>e.id!==k&&e.kind===c.kind);
 let count=db.items.filter(e=>e.cat===k).length;
 modalBox('delcat','删除分类',note('将移除「'+c.name+'」。'+(count?count+' 笔记录将移入下方同类型分类，历史快照不变。':''))+(count?pick('to','迁入分类',others.map(c=>[c.id,c.name]),others[0].id):'')+submit('确认删除'));
}
function alertPage(){
 const p=db.prefs,ok=android&&dev.allowed();
 return header('提醒设置')+`<div class="body">${section(ok?'系统通知已开启':'系统通知未开启',note('应用内始终在到期前 3 天显示感叹号。系统通知仅显示笔数，省电限制可能延迟通知。')+btn('permit',ok?'查看系统通知设置':'允许通知','','minor')+btn('system','前往系统设置','','link'))}
 <form id="prefs" novalidate><section>${ck('notify','启用到期通知',p.notify)}<h3>提前天数（可多选）</h3><div class="days">${[30,15,7,3,1,0].map(d=>ck('d'+d,d?d+' 天':'当天',p.days.includes(d))).join('')}</div>${fld('time','期望通知时间',p.time,'time')}${pick('stale','应用内提示估值过期',[['0','关闭'],['30','30 天'],['90','90 天'],['180','180 天'],['365','365 天']],p.stale)}${ck('backup','每 30 天提醒备份',p.backup)}${submit('保存提醒设置')}</section></form></div>`;
}
function transferPage(){
 let at=android?Number(dev.lastBackup()):0;
 return header('备份与恢复')+`<div class="body">${section('加密备份',kv('最近成功备份',at?L.day(new Date(at)):'本机尚未备份')+note('导出包含账户、负债、历史、分类、收益、汇率及设置的 .jzb 文件。将副本另存至电脑或移动硬盘。请牢记密码，丢失后无法找回。')+btn('filepw','导出加密备份','backup','primary'))}
 ${section('恢复账本',note('换机前请在原手机先备份。恢复时会先验证文件和密码，核对数据后才覆盖。不同手机不会自动同步。')+btn('filepw','选择备份并恢复','restore','minor')+(android&&dev.previous()?btn('undo','查看上一次覆盖前的账本','','minor'):''))}${note('卸载或清除应用数据前务必先备份，避免账本丢失。')}</div>`;
}
function excelPage(){
 return header('Excel 导入导出')+`<div class="body">${section('批量录入',note('下载 .xlsx 模板，在第一张表填写。请保留列名，分类须与账本一致。日期使用 YYYY-MM-DD，年化 2% 请填 2。请勿使用公式，每批最多 5000 行。')+btn('template','保存空白模板','','minor')+btn('import','选择表格并预览','','primary'))}
 ${section('导出明细',note('导出当前资产、负债、分类、收益及汇总。Excel 是明文文件，不包含完整变更历史。换机请用加密备份。')+btn('xlsx','导出 Excel','excel','minor'))}</div>`;
}
function workbook(kind){
 const sheet=(name,rows)=>({name,rows});
 if(kind==='template')return [sheet('资产负债',[L.headers]),sheet('可用分类',[['分类','使用表单'],...db.cats.map(c=>[c.name,L.names[L.kinds.indexOf(c.kind)]])])];
 const r=L.annual(db,kind==='year'?reportYear:year()),t=kind==='year'?r.last:L.totals(db),inc=kind==='year'?r.income:db.income;
 const arr=kind==='year'?[]:[sheet('资产负债',L.rows(db))];
 let rows=[['统计项目','期末人民币金额']];
 if(kind==='year'){
   rows.push(['年度',reportYear],['起始日',r.from||'—'],['截止日',r.to],['已确认收益',L.cents(r.gain)],['汇率变动影响',L.cents(r.fx)]);
   if(r.first)rows.push(['期初总资产',L.cents(r.first.a)],['期初负债',L.cents(r.first.l)],['期初净资产',L.cents(r.first.net)],['净资产变化',L.cents(t.net-r.first.net)]);
 }
 if(t)rows.push(['总资产',L.cents(t.a)],['总负债',L.cents(t.l)],['净资产',L.cents(t.net)],['缺汇率未计入的笔数',t.missing.length]);
 arr.push(sheet('汇总',rows));
 if(t)for(let [key,name] of [['groups','分类'],['banks','机构']])arr.push(sheet(name,[[name,'折合人民币','占比'],...t[key].map(g=>[g.name,L.cents(g.value),pct(g.value,t.a)])]));
 arr.push(sheet('收益',[['日期','名称','类型','原币金额','币种','折合人民币'],...inc.map(v=>[v.date,v.name,v.type,L.cents(v.value),v.cur,L.cents(v.base)])]));
 return arr;
}
function file(kind,data='',pw=''){
 L.check(android,'请在安卓应用内操作文件');L.check(!waiting,'正在处理文件');
 L.check(dev.file(kind,data,pw),'文件操作进行中');waiting=true;close();$('modal').innerHTML='<div class="shade loading">正在处理文件…</div>';
}
function restoreDialog(raw){
 let candidate=L.migrate(JSON.parse(raw));
 let t=L.totals(candidate);
 restore=candidate;
 modalBox('restoreOk','核对恢复内容',kv('备份日期',candidate.exported||'上次覆盖前')+kv('持有记录',L.live(candidate).length+' 笔')+kv('总资产',money(t.a))+kv('总负债',money(t.l))+note('将完整替换当前账本，保留一份本机回退副本。提醒将按导入设置重建。')+submit('确认覆盖当前账本'));
}
function receive(event,value){
 safeRun(()=>{
   if(event==='update'){updateStatus(JSON.parse(value));return}
   if(event==='resume'&&dlg==='update'&&updateStage==='ready'){showInstall();return}
   if(event==='photo'){pictureBusy(false);if(value)toast(value);return}
   if(event==='resume'||event==='theme')motionSettings();
   if(event==='resume'||event==='theme'){theme();if(blocked)return;const r=dev.route();if(r&&!dlg&&!waiting)go(r,true);else if(!dlg&&!waiting)render();return}
   if(event==='permission'){if(!dlg)render();toast(dev.allowed()?'系统通知已开启':'未开启通知，应用内警示仍保留');return}
 waiting=false;close();
 if(event==='diagnosis'){modalBox('diagnosis','本机自检结果',value.split('；').map(note).join('')+note('请在通知栏核实是否收到测试通知。定时到达时间还会受到手机省电设置影响。')+btn('close','完成','','primary'),false);return;}
   if(event==='restore')restoreDialog(value);
   if(event==='import'){
     preview=L.preview(db,JSON.parse(value));
     modalBox('importOk','导入预览',kv('可新增',preview.ok.length+' 笔')+kv('跳过',preview.errors.length+' 行')+note('疑似重复或无效的记录不会写入。')+preview.errors.slice(0,60).map(note).join('')+(preview.errors.length>60?note('仅列出前 60 条错误'):'')+preview.ok.slice(0,12).map(x=>kv(x.name,money(x.value,x.cur))).join('')+(preview.ok.length?submit('确认新增 '+preview.ok.length+' 笔'):''));
   }
   if(event==='ok'||event==='error'){if(!blocked)render();toast(value)}
 });
}
window.receive=receive;
function historyRow(h){
 const describe=x=>!x?'新增':x.status==='trash'?'回收站':x.status==='closed'?'已归档':money(x.value,x.cur);
 const changes=(h.changes||[]).map(diff=>kv(diff.name,describe(diff.before)+' → '+describe(diff.after))).join('');
 const heading='<b>'+esc(h.title)+'</b><small>'+esc(h.date)+' · 净资产 '+money(h.a-h.l)+'</small>';
 return changes?'<details><summary>'+heading+'</summary>'+changes+'</details>':'<div class="log">'+heading+'</div>';
}


function render(){
 const views={home,list:listPage,cal:calendar,me:mePage,report,rates:ratePage,cats:categoryPage,alerts:alertPage,backup:transferPage,excel:excelPage,
 trash:()=>header('回收站')+'<div class="body"><section>'+(db.items.filter(x=>x.status==='trash').reverse().map(itemRow).join('')||empty('回收站为空'))+'</section></div>',
 history:()=>header('变更记录')+'<div class="body">'+section('最近变更',db.log.slice().reverse().map(historyRow).join('')||empty('还没有变更记录'))+'</div>'};
 main.innerHTML=views[screen]();
 let active=stack[0]||screen;
 bar.innerHTML=[['home','首页'],['list','资产'],['cal','日历'],['me','我的']].map(([k,n])=>btn('tab',icon(k,22)+`<span>${n}</span>`+(k==='cal'&&L.live(db).some(x=>L.urgent(x)<=3)?'<i></i>':''),k,active===k?'active':'plain')).join('');
}
function saved(msg='已保存'){close();render();toast(msg)}
function promptNotifications(){
 if(!android||dev.allowed()||!db.prefs.notify||db.prefs.asked||!L.live(db).some(x=>x.due))return;
 commit(s=>s.prefs.asked=true);dev.permit()
}
function action(a,v){
 if(waiting)return;
 switch(a){
 case 'checkUpdate':return startCheck();
 case 'downloadUpdate':
    if(updateStage!=='available')return;
    updateStage='progress';
    modalBox('update','下载更新','<p class="hint" id="updateProgress" role="status">正在连接 GitHub…</p>'+btn('close','取消下载','','minor'),false);
    return dev.update('download',updateId);
 case 'installUpdate':if(updateStage==='ready')dev.update('install',updateId);return;
 case 'diagnose':return modalBox('diagnose','本机自检',note('用单独的测试数据验证本机密钥、加密文件、备份和 Excel 读写，不改变你的账目。已获通知权限时会发送一条测试通知。')+submit('开始自检'));
 case 'tab':return go(v,true);
 case 'page':return go(v);
 case 'back':return back();
 case 'close':return close();
 case 'mode':mode=v;selected='';break;
 case 'segment':return chooseSegment(v);
 case 'picture':return openPicture();
 case 'imageOut':return exportPicture(v);
 case 'drill':filters=mode==='bank'?{org:v}:{cat:v};return go('list');
 case 'group':filters={cat:v};return go('list');
 case 'resetfilter':filters={};break;
 case 'emptycats':filters.showempty=true;break;
 case 'hide':commit(s=>s.prefs.hide=!s.prefs.hide);break;
 case 'fold':commit(s=>s.prefs.chart=!s.prefs.chart);break;
 case 'theme':commit(s=>s.prefs.theme=v);break;
 case 'point':point=v;break;
 case 'range':range=Number(v);point='';break;
 case 'new':return editForm();
 case 'edit':return editForm(find(v));
 case 'detail':return detail(v);
 case 'remove':edit=v;return modalBox('remove','移到回收站',note('将「'+find(v).name+'」从总额和提醒中移除，之后可恢复。')+submit('确认删除'));
 case 'recover':commit(s=>s.items.find(r=>r.id===v).status='live','恢复 '+find(v).name);return saved('已恢复');
 case 'settle':return settlement(v);
 case 'createTarget':case 'existingTarget':return settlement(settleKey,{...formData(),create:a==='createTarget'});
 case 'day':chosen=chosen===v?'':v;calMode='month';break;
 case 'month':month=L.day(new Date(+month.slice(0,4),Number(month.slice(5))-1+Number(v),1)).slice(0,7);chosen='';calMode='month';break;
 case 'calMode':calMode=v;chosen='';break;
 case 'income':return newIncome();
 case 'deleteIncome':edit=v;return modalBox('deleteIncome','移除收益记录',note('仅从收益分析移除，资产余额不会改变。')+submit('确认移除'));
 case 'rate':return modalBox('rate','手动录入汇率',pick('cur','外币',L.currencies.slice(1),v||'USD')+fld('rate','1 单位外币折合人民币','','money','最多 6 位小数')+fld('date','汇率日期',today(),'date')+submit());
 case 'newCat':return categoryEditor('');
 case 'editCat':return categoryEditor(v);
 case 'hideCat':commit(s=>{let c=L.cat(s,v);c.hidden=!c.hidden});break;
 case 'orderup':case 'orderdown':
   commit(s=>{let i=s.cats.findIndex(c=>c.id===v),inc=a==='orderup'?-1:1,j=i+inc;
     while(s.cats[j]&&s.cats[j].parent!==s.cats[i].parent)j+=inc;
     L.check(s.cats[j],'已经到边界了');[s.cats[i],s.cats[j]]=[s.cats[j],s.cats[i]];
   });break;
 case 'deleteCat':return delcat(v);
 case 'permit':if(android){if(dev.allowed())dev.settings();else dev.permit()}return;
 case 'system':if(android)dev.settings();return;
 case 'template':return file('template',JSON.stringify(workbook('template')));
 case 'xlsx':return modalBox('export','导出明文 Excel',note('即使开启金额隐藏，表格仍包含真实金额。请仅保存到你信任的位置。')+`<input name="kind" type="hidden" value="${v}">`+submit('继续导出'));
 case 'import':return file('import');
 case 'filepw':return modalBox(v,v==='backup'?'导出加密备份':'恢复加密备份',fld('pw','备份密码','','password',v==='backup'?'至少 8 个字符':'输入备份时的密码','maxlength="128"')+(v==='backup'?fld('pw2','确认密码','','password','再次输入','maxlength="128"'):'')+submit(v==='backup'?'选择保存位置':'选择 .jzb 文件'));
 case 'undo':return restoreDialog(dev.load(true));
 }
 render()
}
function saveForm(f,tag){
 switch(tag){
 case 'diagnose':close();waiting=true;modal.innerHTML='<div class="shade loading">正在自检…</div>';dev.diagnose();return;
 case 'edit':{
   const x=L.rec(db,f,edit?find(edit):null);
   commit(s=>L.update(s,x),(edit?'修改 ':'新增 ')+x.name);
   if(screen==='list'&&filters.cat&&!L.category(db,filters.cat).includes(x.cat))filters={};
   if(edit)saved('修改已保存');
   else{close();render();createdNotice();if(main.querySelector)moveIn(main.querySelector('.balance strong'),'translateY(4px)',260)}
   promptNotifications();return;
 }
 case 'remove':commit(s=>s.items.find(r=>r.id===edit).status='trash','删除 '+find(edit).name);return saved('已移入回收站');
 case 'deleteIncome':commit(s=>s.income=s.income.filter(i=>i.id!==edit),'移除收益记录');return saved();
 case 'settle':commit(s=>L.settle(s,settleKey,settlementFields(f)),'结清 '+find(settleKey).name);saved('已处理，旧记录已归档');promptNotifications();return;
 case 'income':L.check(f.name.trim(),'请填写收益名称');commit(s=>L.register(s,f.name.trim(),f.type,L.money(f.value,f.cur,true),f.cur,f.date),'登记收益 '+f.name);reportYear=f.date.slice(0,4);break;
 case 'rate':commit(s=>L.setRate(s,f.cur,f.rate,f.date),'更新 '+f.cur+' 汇率');break;
 case 'cate':{
   let name=f.name.trim();L.check(name&&name.length<=20,'请填写分类名称');
   L.check(!db.cats.some(c=>c.name===name&&c.id!==catKey),'分类名称已存在');
   commit(s=>{
     if(catKey)L.cat(s,catKey).name=name;
     else{let par=L.cat(s,f.parent);s.cats.push({id:L.id(),name,parent:f.parent,kind:par?par.kind:f.kind,color:par?par.color:L.colors[s.cats.length%L.colors.length],hidden:false})}
   },'保存分类 '+name);break
 }
 case 'delcat':commit(s=>{
   s.items.forEach(x=>{if(x.cat===catKey)x.cat=f.to});
   s.cats=s.cats.filter(c=>c.id!==catKey)
 },'迁移并删除分类');filters={};break;
 case 'export':return file(f.kind,JSON.stringify(workbook(f.kind)));
 case 'backup':L.check(f.pw.length>=8&&f.pw===f.pw2,'密码至少 8 位，且两次输入须一致');return file('backup',JSON.stringify({...db,exported:today()}),f.pw);
 case 'restore':L.check(f.pw,'请输入备份密码');return file('restore','',f.pw);
 case 'restoreOk':{
    const state=restore;L.check(state,'请重新选择文件');
    commit(s=>{for(const k of Object.keys(s))delete s[k];Object.assign(s,state)},'恢复本地备份',true);
    blocked=false;selected='';reportYear=year();go('home',true);toast('账本已恢复');return;
 }
 case 'importOk':{
   L.check(preview&&preview.ok.length,'无有效行');
   commit(s=>s.items.push(...preview.ok),'批量导入 '+preview.ok.length+' 笔');
   go('list',true);promptNotifications();return;
 }
 case 'prefs':{
   let days=[30,15,7,3,1,0].filter(k=>f['d'+k]);L.check(days.length||!f.notify,'至少选择一个提醒日');L.check(f.time,'请设置提醒时间');
   commit(s=>Object.assign(s.prefs,{days,notify:f.notify,time:f.time,backup:f.backup,stale:Number(f.stale)}));saved();
   if(android&&(f.notify||f.backup)&&!dev.allowed())dev.permit();return;
 }
 }
 saved()
}
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-act]');if(!button)return;
 e.preventDefault();safeRun(()=>action(button.dataset.act,button.dataset.v||''))
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='search'){filters.q=el.value;$('items').innerHTML=itemsView()}
 if(dlg==='edit')calc();
 if(dlg==='settle')previewSettlement();
});
document.addEventListener('change',e=>safeRun(()=>{
 let el=e.target;
 if(dlg==='picture'&&el.name==='picMask'){paintPicture(el.checked);return}
 if(dlg==='edit'&&el.name==='cat'){
   let f=formData(),c=L.cat(db,f.cat),prior=L.cat(db,draft.cat);
   if(c.kind!==prior.kind)f={cat:f.cat,name:f.name===prior.name?'':f.name,notes:f.notes,cur:f.cur,value:f.value,asof:today()};
   editForm(null,f);return;
 }
 if(dlg==='settle'){
   if(el.name==='mode'||el.name==='newKind'){settlement(settleKey,formData());return}
   if(el.name==='target')$('entry').elements.credit.checked=true;
   previewSettlement();return;
 }
 if(el.name&&el.name.startsWith('pref-')){commit(s=>s.prefs[el.name.slice(5)]=el.checked);render();return}
 if(el.id==='year'){reportYear=el.value;render()}
 if(el.id==='slider'){point=el.value;render()}
 if(['catFilter','orgFilter','sortFilter'].includes(el.id)){filters[el.id.replace('Filter','')]=el.value;render()}
}));
document.addEventListener('submit',e=>{
 e.preventDefault();if(waiting)return;
 const prefs=e.target.id==='prefs';safeRun(()=>{
    let data={};for(let el of e.target.elements)if(el.name)data[el.name]=el.type==='checkbox'?el.checked:el.value;
    saveForm(data,prefs?'prefs':dlg);
 })
});
function init(){
 try{
   let raw=android?dev.load(false):'';
   db=raw?L.migrate(JSON.parse(raw)):L.initial();
   motionSettings();
   theme();
   if(android){let route=dev.route();if(route)screen=route}
   render();
 }catch(e){
   db=L.initial();blocked=true;bar.innerHTML='';
   main.innerHTML='<div class="body">'+section('原账本无法读取',note('已停止写入，保留原文件。请先重新打开应用，或使用已保存的加密备份。')+btn('filepw','使用备份恢复','restore','primary'))+'</div>';
 }
}
init();
