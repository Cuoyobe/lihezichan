'use strict';
const test=require('node:test'),a=require('node:assert/strict'),L=require('../assets/ledger.js');
const today='2025-12-31';
function setup(cur='CNY'){
 const s=L.initial('2024-12-31');
 const x=L.rec(s,{cat:'term',bank:'甲行',value:'10000',cur,start:s.created,due:today,rate:'2'},null,s.created);
 s.items.push(x);
 return {s,x};
}
test('存满 365 天预填本息，提前支取只预填本金，日元和韩元取整',()=>{
 const {x}=setup();
 a.equal(L.defaultAmount(x,today),'10200.00');
 a.equal(L.defaultAmount(x,'2025-12-30'),'10000.00');
 for(const cur of ['JPY','KRW']){
  const {x}=setup(cur);x.rate='2.005';
  a.equal(L.defaultAmount(x,today),'10201');
 }
});
test('同币种优先同机构，排除不同币种、已归档和回收站',()=>{
 const {s,x}=setup();
 for(const [cat,bank,cur,status] of [['cash','','CNY'],['bank','乙行','CNY'],['bank','甲行','USD'],['bank','甲行','CNY'],['bank','丙行','CNY','closed'],['cash','','CNY','trash']]){
  s.items.push({...L.rec(s,{cat,value:'10',bank,cur}),status:status||'live'});
 }
 a.deepEqual(L.recipients(s,x).map(t=>t.bank),['甲行','乙行','']);
});
for(const included of [true,false])for(const gains of [true,false]){
 test('余额和收益独立处理，已更新余额='+included+'，统计收益='+gains,()=>{
   const {s,x}=setup(),w=L.rec(s,{cat:'bank',bank:'甲行',value:included?'10698.80':'500'});
   s.items.push(w);
   const f={mode:'cash',target:w.id,real:'10198.80',included,gains};
   const p=L.settlementAmounts(x,f);
   L.settle(s,x.id,f,today);
   a.equal(w.value,1069880);a.equal(L.totals(s).a,1069880);
   a.equal(x.credit,p.credit);a.equal(p.credit,included?0:1019880);
   a.equal(L.annual(s,'2025').gain,gains?19880:0);
   a.throws(()=>L.settle(s,x.id,f,today),/重复/);
 });
}
test('新建外币账户和补录汇率，错误时不产生空账户，成功时只增加一次',()=>{
 const {s,x}=setup('USD'),raw=JSON.stringify(s);
 const f={mode:'cash',real:'10200',gains:true,create:true,newKind:'bank',newName:'美元活期',newBank:'甲行'};
 for(const bad of [{},{fx:'0'},{fx:'7.1',newKind:'debt'},{fx:'7.1',newBank:''},{fx:'7.1',newName:''}]){
   a.throws(()=>L.settle(s,x.id,{...f,...bad},today));a.equal(JSON.stringify(s),raw);
 }
 L.settle(s,x.id,{...f,fx:'7.10'},today);
 const w=L.live(s)[0];a.equal(w.cur,'USD');a.equal(w.value,1020000);
 a.equal(x.targetId,w.id);a.equal(s.rates.length,1);a.equal(s.income[0].base,142000);
});
test('本金续存时仅把利息转入新账户。零利息不创建账户',()=>{
 for(const real of ['10000','10200']){
   const {s,x}=setup();
   const f={mode:'principal',real,gains:true,create:true,newKind:'cash',newName:'现金',start:today,due:'2026-12-31',rate:'2'};
   L.settle(s,x.id,f,today);
   a.equal(L.live(s).find(t=>t.kind==='term').value,1000000);
   a.equal(L.live(s).length,real==='10000'?1:2);
   a.equal(L.totals(s).a,Number(real)*100);
 }
});
test('其他理财按成本计算盈亏，预览和入账一致',()=>{
 const s=L.initial(today),x=L.rec(s,{cat:'wealth',bank:'甲行',value:'1100',cost:'1000'});
 s.items.push(x);
 const f={mode:'cash',real:'990',gains:true,create:true,newKind:'cash',newName:'钱包'};
 a.equal(L.settlementAmounts(x,f).income,-1000);
 L.settle(s,x.id,f,today);
 a.equal(s.income[0].value,-1000);a.equal(L.totals(s).a,99000);
});
