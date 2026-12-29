'use strict';
const Ledger=(()=>{
const kinds=['cash','bank','term','flex','wealth','stock','insurance','metal','house','goods','loan','other','debt'];
const names=['现金','活期与钱包','定期存款','活期理财','其他理财','证券基金','保险','贵金属','不动产','实物资产','应收款项','其他资产','负债'];
const OLD_WEALTH='定期及其他理财';
const currencies=['CNY','USD','HKD','EUR','SGD','GBP','AUD','CAD','JPY','CHF','NZD','TWD','KRW','THB','MYR'];
const colors=['#E4BB76','#407797','#C58B51','#53A596','#555C97','#849DCA','#B77983','#B49A55','#748796','#7E9576','#A07FAD','#918A86','#AC5648'];
const debtNames=['房贷','车贷','信用卡','个人借款','其他负债'];
const valuation=['stock','insurance','metal','goods','house','wealth','flex'];
const pad=n=>String(n).padStart(2,'0');
const day=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const add=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const gap=(to,from=day())=>Math.round((Date.parse(to)-Date.parse(from))/86400000);
const validDay=x=>typeof x==='string'&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&add(x,0)===x;
function id(){let a=new Uint32Array(4);if(typeof crypto!=='undefined'&&crypto.getRandomValues)crypto.getRandomValues(a);else for(let i=0;i<4;i++)a[i]=Math.random()*4294967296;return Array.from(a,x=>x.toString(36)).join('');}
function check(ok,reason){if(!ok)throw Error(reason)}
function safe(n){check(Number.isSafeInteger(n)&&Math.abs(n)<9000000000000000,'金额超出可精确计算的范围');return n}
function decimal(x,n=2,label='金额',negative=false){
 let s=String(x==null?'':x).trim(),sign=1;
 if(negative&&s[0]==='-'){sign=-1;s=s.slice(1)}
 check(/^\d+(\.\d+)?$/.test(s),label+'请填写有效数字');
 let [a,b='']=s.split('.');check(b.length<=n,label+(n?'最多 '+n+' 位小数':'请填写整数'));
 return safe(sign*Number(a+b.padEnd(n,'0')));
}
function money(x,cur='CNY',neg=false,label='金额'){return ['JPY','KRW'].includes(cur)?safe(decimal(x,0,label,neg)*100):decimal(x,2,label,neg)}
function cents(n){return (n<0?'-':'')+Math.floor(Math.abs(n)/100)+'.'+pad(Math.abs(n)%100)}
function amount(n,cur){return ['JPY','KRW'].includes(cur)?String(n/100):cents(n)}
function mul(n,r,base){
 if(typeof BigInt==='function'){
   let p=BigInt(n)*BigInt(r),b=BigInt(base);
   return safe(Number(p<0?-((-p+b/BigInt(2))/b):((p+b/BigInt(2))/b)));
 }
 return safe(Math.round(safe(n*r)/base));
}
const sum=a=>a.reduce((v,n)=>safe(v+n),0);
const live=s=>s.items.filter(x=>x.status==='live');
const cat=(s,key)=>s.cats.find(x=>x.id===key);
const group=(s,x)=>{let c=cat(s,x.cat);return c.parent?cat(s,c.parent):c};
const cname=(s,x)=>cat(s,x.cat).name;
const category=(s,key)=>s.cats.filter(c=>c.parent===key||c.id===key).map(c=>c.id);
function initial(today=day()){return {version:2,categoryRevision:1,created:today,items:[],income:[],fx:[],rates:[],history:[],log:[],
 cats:kinds.map((k,i)=>({id:k,name:names[i],kind:k,color:colors[i],hidden:false,parent:''})),
 prefs:{theme:'system',hide:false,widget:false,notify:true,days:[3],time:'09:00',backup:true,debt:true,stale:90,asked:false,chart:true}}}
function rate(s,c,d=day()){
 if(c==='CNY')return 1000000;
 let r=null;for(const candidate of s.rates)if(candidate.cur===c&&candidate.date<=d&&(!r||candidate.date>=r.date))r=candidate;
 return r?r.rate:null;
}
function converted(s,x,d=day()){let r=rate(s,x.cur,d);return r==null?null:mul(x.value,r,1000000)}
function totals(s,items=live(s),d=day()){
 let a=0,l=0,missing=[],groups=[],banks=[];
 function plus(arr,key,name,value,color){
   let g=arr.find(t=>t.id===key);if(!g){g={id:key,name,value:0,color};arr.push(g)}
   g.value=safe(g.value+value);
 }
 for(let x of items){
   const v=converted(s,x,d);
   if(v==null){missing.push(x.cur);continue}
   if(x.kind==='debt'){l=safe(l+v);continue}
   a=safe(a+v);
   const g=group(s,x);
   plus(groups,g.id,g.name,v,g.color);plus(banks,x.bank||'未指定',x.bank||'未指定',v,g.color);
 }
 for(let set of [groups,banks])set.sort((x,y)=>y.value-x.value);
 return {a,l,net:a-l,missing,groups,banks};
}
function rec(s,form,old=null,today=day()){
 let get=k=>String(form[k]==null?'':form[k]).trim();
 let c=cat(s,get('cat'));check(c,'请先选择有效类别');
 const kind=c.kind,cur=get('cur')||'CNY';
 check(currencies.includes(cur),'币种不支持');
 let x={id:old?old.id:id(),status:'live',cat:c.id,kind,cur,name:get('name')||c.name,notes:get('notes'),bank:['cash','goods','house','metal'].includes(kind)?'':get('bank'),created:old?old.created:today,updated:today};
 check(x.name.length<=70&&x.notes.length<=500&&x.bank.length<=60,'名称、机构或备注过长');
 if(['term','bank','flex','wealth'].includes(kind))check(x.bank,'请填写银行或平台名称');
 if(kind==='metal'){
   x.weight=get('weight');x.unit=get('unit')||'克';x.price=get('price');
   check(['克','千克','盎司'].includes(x.unit),'计量单位不正确');
   const w=decimal(x.weight,6,'重量'),p=decimal(x.price,4,'单价');check(w>0&&p>0,'重量和单价须大于零');
   x.value=mul(w,p,100000000);
 }else{
    let v=get('value')||(kind==='wealth'?get('cost'):'');
    x.value=money(v,cur);
 }
 if(kind==='term')check(x.value>0,'定期本金须大于零');
 if(['term','wealth','flex'].includes(kind)){
   if(get('rate')||kind==='term'){x.rate=get('rate');check(decimal(x.rate,5,'年化利率')<=100000000,'请核对年化利率')}
   if(kind!=='flex'){
     x.start=get('start');x.basis=get('basis')||'365';
     check(['360','365','366'].includes(x.basis),'计息基数不正确');
     if(kind==='term'||x.start)check(validDay(x.start),'请选择正确起息日');
   }
 }
 if(['term','wealth','insurance','loan','other','debt'].includes(kind)){
   x.due=get('due');
   if(kind==='term'||x.due)check(validDay(x.due),'请选择正确日期');
   if(x.start&&x.due)check(x.due>=x.start,'到期日不能早于起息日');
 }
 if(valuation.includes(kind)){
    x.asof=get('asof')||today;check(validDay(x.asof)&&x.asof<=today,'估值日期不能晚于今天');
 }
 if(['stock','wealth','flex'].includes(kind)&&get('cost'))x.cost=money(get('cost'),cur,false,'本金或成本');
 if(kind==='insurance'){
    if(get('face'))x.face=money(get('face'),cur,false,'保额');
    x.event=get('event')==='缴费'?'缴费':'到期';
 }
 if(kind==='stock'){x.code=get('code');x.qty=get('qty');if(x.qty)decimal(x.qty,6,'数量')}
 if(kind==='debt'){x.debt=get('debt')||'其他负债';check(debtNames.includes(x.debt),'负债类型不正确')}
 return x;
}
function formFor(x){let o={...x};for(let k of ['value','cost','face'])if(o[k]!=null)o[k]=amount(o[k],x.cur);return o}
function estimate(x){
 if(!x.start||!x.due||x.rate==null||!x.basis)return null;
 let days=gap(x.due,x.start),p=x.kind==='term'?x.value:x.cost;
 if(p==null)return null;
 const unit=['JPY','KRW'].includes(x.cur)?100:1;
 const interest=safe(mul(p,decimal(x.rate,5)*days,Number(x.basis)*10000000*unit)*unit);
 return {days,interest,total:safe(p+interest)};
}
function update(s,x){let i=s.items.findIndex(r=>r.id===x.id);if(i<0)s.items.push(x);else s.items[i]=x}
function log(s,title,today=day(),previous=null){
 let t=totals(s,live(s),today),record={date:today,...t};
 s.history=s.history.filter(h=>h.date!==today);s.history.push(record);s.history.sort((a,b)=>a.date.localeCompare(b.date));
 let changes=[];
 if(previous){
   const before=new Map(previous.items.map(r=>[r.id,r]));
   for(const x of s.items){
      const old=before.get(x.id);
      if(old&&JSON.stringify(old)===JSON.stringify(x))continue;
      changes.push({id:x.id,name:x.name,before:old?{value:old.value,cur:old.cur,status:old.status}:null,after:{value:x.value,cur:x.cur,status:x.status}});
   }
 }
 s.log.push({date:today,title,at:Date.now(),a:t.a,l:t.l,changes});
}
function setRate(s,cur,value,date,today=day()){
 check(cur!=='CNY'&&currencies.includes(cur)&&validDay(date)&&date<=today,'币种或汇率日期不正确');
 const v=decimal(value,6,'汇率');check(v>0,'汇率必须大于零');
 const before=totals(s,live(s),today).net,prior=rate(s,cur,today);
 s.rates.push({cur,date,rate:v});
 const after=totals(s,live(s),today).net;
 if(prior!=null&&prior!==rate(s,cur,today))s.fx.push({date:today,value:after-before,cur});
}
function register(s,name,type,val,cur,date,source=''){
 check(validDay(date)&&date<=day(),'收益日期不正确');
 check(['实际利息','分红','已实现盈亏'].includes(type),'请选择收益类型');
 check(currencies.includes(cur),'收益币种不正确');
 let base=converted(s,{value:val,cur},date);
 check(base!=null,'请先录入收益日或更早的 '+cur+' 汇率');
 s.income.push({id:id(),name,type,value:val,cur,date,base,source});
}
function recipients(s,x){
 const rank=t=>t.kind==='cash'?2:t.bank===x.bank?0:1;
 return live(s).filter(t=>t.id!==x.id&&t.cur===x.cur&&['bank','cash'].includes(t.kind)).sort((a,b)=>rank(a)-rank(b));
}
function defaultAmount(x,today=day()){
 const e=x.kind==='term'&&x.due<=today?estimate(x):null;
 return amount(e?e.total:x.value,x.cur);
}
// The preview and the saved entry must agree, including partial renewals and losses.
function settlementAmounts(x,f){
 const cur=x.cur,mode=f.mode;
 check(['cash','both','principal','manual'].includes(mode),'请选择处理方式');
 if(x.kind==='debt')check(mode==='manual','负债只能手动结清');
 const real=money(f.real,cur,false,'实际金额'), principal=x.kind==='wealth'&&x.cost!=null?x.cost:x.value;
 const gain=real-principal;
 if(mode==='principal')check(gain>=0,'实际金额低于本金，不能只续存本金');
 const transfer=mode==='cash'?real:mode==='principal'?gain:0;
 const reinvest=mode==='both'?real:mode==='principal'?principal:0;
 const included=transfer>0&&!f.create&&!!f.included;
 const income=f.gains&&['term','wealth'].includes(x.kind)?gain:0;
 return {principal,real,gain,transfer,reinvest,included,income,credit:included?0:transfer};
}
function settle(s,key,f,today=day()){
 const x=live(s).find(t=>t.id===key);check(x,'该笔已处理，请勿重复入账');
 const cur=x.cur,mode=f.mode;
 const {real,transfer,reinvest,included,income,credit}=settlementAmounts(x,f);
 const renew=mode==='both'||mode==='principal';
 if(renew)check(['term','wealth'].includes(x.kind),'此记录不支持续存');
 let next;
 if(renew){
   let val=reinvest;
   next=rec(s,{...formFor(x),value:amount(val,cur),cost:amount(val,cur),rate:f.rate,start:f.start,due:f.due,asof:today},null,today);
   check(next.due&&next.due>today&&next.start&&next.due>next.start,'请填写有效的新期限');
   check(next.rate!=null,'请填写新利率');
 }
 let target;
 if(transfer){
    if(f.create){
       check(['bank','cash'].includes(f.newKind),'请选择活期或现金账户');
       check(String(f.newName||'').trim(),'请填写新账户名称');
       target=rec(s,{cat:f.newKind,bank:f.newBank,name:f.newName,cur,value:'0'},null,today);
       check(!recipients(s,x).some(t=>t.name===target.name&&t.bank===target.bank&&t.kind===target.kind),'已有同名账户，请直接选择或换个名称');
    }else{
       target=recipients(s,x).find(r=>r.id===f.target);
       check(target,'请选择或新建同币种的活期或现金账户');
    }
    safe(target.value+credit);
 }
 if(income){
    if(!rate(s,cur,today)&&f.fx)setRate(s,cur,f.fx,today,today);
    register(s,x.name,income<0||x.kind==='wealth'?'已实现盈亏':'实际利息',income,cur,today,key);
 }
 if(target&&credit){target.value+=credit;target.updated=today;if(f.create)s.items.push(target)}
 if(next)s.items.push(next);
 Object.assign(x,{status:'closed',closed:today,real,mode,target:target?target.name:'',targetId:target?target.id:'',included,credit,income,extra:String(f.extra||''),next:next?next.id:''});
}
function urgent(x,today=day()){return x.status==='live'&&x.due?gap(x.due,today):Infinity}
// Shared by local open, a restored backup and the rollback copy. Keep IDs, balances and custom labels.
function migrate(s){
 checkState(s);
 if(s.categoryRevision>=1)return s;
 let w=cat(s,'wealth');
 if(w.name===OLD_WEALTH){
    let label='其他理财',n=1;
    while(s.cats.some(c=>c!==w&&c.name===label)){
       label='其他理财（系统'+(n===1?'':n)+'）';n++;
    }
    w.name=label;
    for(let h of s.history)for(let g of h.groups)if(g.id==='wealth'&&g.name===OLD_WEALTH)g.name=label;
 }
 s.categoryRevision=1;return s;
}
function checkState(s){
 check(s&&s.version===2&&validDay(s.created)&&s.prefs&&Array.isArray(s.items)&&Array.isArray(s.history)&&Array.isArray(s.log)&&Array.isArray(s.income)&&Array.isArray(s.rates)&&Array.isArray(s.fx)&&Array.isArray(s.cats),'账本格式不兼容');
 let p=s.prefs;
 check(Array.isArray(p.days)&&p.days.every(n=>[30,15,7,3,1,0].includes(n))&&/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time),'提醒设置无效');
 let keys=new Set();
 for(let c of s.cats){
    check(/^[a-z0-9]{1,64}$/.test(c.id)&&kinds.includes(c.kind)&&typeof c.name==='string'&&/^#[a-fA-F0-9]{6}$/.test(c.color)&&!keys.has(c.id),'分类数据错误');
    keys.add(c.id);
    if(c.parent){let par=cat(s,c.parent);check(par&&!par.parent&&par.kind===c.kind,'上级分类错误')}
 }
 for(let k of kinds)check(keys.has(k),'缺少基础分类');
 keys.clear();
 for(let x of s.items){
   check(cat(s,x.cat)&&cat(s,x.cat).kind===x.kind&&/^[a-z0-9]+$/.test(x.id)&&!keys.has(x.id)&&currencies.includes(x.cur)&&['live','closed','trash'].includes(x.status)&&(!x.due||validDay(x.due))&&safe(x.value)>=0,'记录校验失败');
   keys.add(x.id);
 }
 for(let r of s.rates)check(validDay(r.date)&&currencies.includes(r.cur)&&safe(r.rate)>0,'汇率校验失败');
 for(let h of s.history)check(validDay(h.date)&&Array.isArray(h.groups)&&Array.isArray(h.banks)&&safe(h.a)-safe(h.l)===h.net,'历史数据无效');
 for(let t of s.income)check(validDay(t.date)&&Number.isSafeInteger(t.base)&&Number.isSafeInteger(t.value),'收益数据无效');
 totals(s);return s;
}
function annual(s,y){
 let pre=s.history.filter(h=>h.date<y+'-01-01').pop();
 let list=s.history.filter(h=>h.date.slice(0,4)===String(y));
 let first=pre||list[0],last=list[list.length-1]||pre;
 let income=s.income.filter(r=>r.date.slice(0,4)===String(y));
 let fx=sum(s.fx.filter(r=>r.date.slice(0,4)===String(y)).map(r=>r.value));
 return {first,last,income,fx,gain:sum(income.map(r=>r.base)),from:pre?y+'-01-01':first&&first.date,to:String(y)===day().slice(0,4)?day():y+'-12-31'};
}
const headers=['分类','名称','币种','金额','机构','年化利率(%)','起息日','到期日','备注','本金或成本','估值日','证券代码','数量','保额','重量','单位','单价','负债类型','计息基数','保险事项'];
const fields=['cat','name','cur','value','bank','rate','start','due','notes','cost','asof','code','qty','face','weight','unit','price','debt','basis','event'];
function rows(s){return [headers,...live(s).map(x=>{let f={...formFor(x),cat:cname(s,x)};return fields.map(k=>f[k]==null?'':String(f[k]))})]}
function preview(s,grid){
 check(grid.length>1&&headers.every((v,i)=>grid[0][i]===v),'表头不符或没有明细，请使用本应用导出的模板');
 const key=x=>JSON.stringify([x.cat,x.name,x.cur,x.value,x.bank,x.due||'']);
 let known=new Set(live(s).map(key)),ok=[],errors=[];
 grid.slice(1).forEach((row,i)=>{
   if(!row.some(v=>String(v).trim()))return;
   try{
     let f={};fields.forEach((k,j)=>{f[k]=String(row[j]==null?'':row[j]).trim()});
     let c=s.cats.find(c=>c.name===f.cat)||(f.cat===OLD_WEALTH?cat(s,'wealth'):null);check(c,'找不到分类「'+f.cat+'」');f.cat=c.id;
     for(let k of ['start','due','asof'])if(/^\d{5}$/.test(f[k]))f[k]=add('1899-12-30',Number(f[k]));
     const x=rec(s,f),finger=key(x);check(!known.has(finger),'疑似重复，已跳过');known.add(finger);ok.push(x);
   }catch(e){errors.push('第 '+(i+2)+' 行 · '+e.message)}
 });
 return {ok,errors};
}
return {kinds,names,currencies,colors,debtNames,valuation,pad,day,add,gap,validDay,id,check,safe,decimal,money,cents,amount,mul,sum,live,cat,group,cname,category,initial,rate,converted,totals,rec,formFor,estimate,update,log,setRate,register,recipients,defaultAmount,settlementAmounts,settle,urgent,checkState,migrate,annual,headers,rows,preview};
})();
if(typeof module!=='undefined')module.exports=Ledger;
