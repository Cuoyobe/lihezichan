'use strict';
const test=require('node:test'),a=require('node:assert/strict'),L=require('../assets/ledger.js');
const day='2025-12-01';
function fresh(){return L.initial('2025-01-01')}
function put(s,cat,value,fields={}){const r=L.rec(s,{cat,value:String(value),...fields},null,day);s.items.push(r);return r}
function term(s){return put(s,'term',100000,{start:'2024-12-01',due:day,bank:'示例银行',rate:'2'})}
test('现金、定期、负债。机构与分类金额一致',()=>{
 let s=fresh();put(s,'cash',20000);put(s,'term',80000,{start:'2025-01-01',due:day,bank:'甲行',rate:'1.5'});put(s,'debt',30000);
 let x=L.totals(s);a.equal(x.a,10000000);a.equal(x.net,7000000);a.equal(x.groups[0].value/x.a,.8);a.equal(L.sum(x.banks.map(g=>g.value)),x.a);
});
test('负净资产，空总额和记账精度',()=>{
 let s=fresh();put(s,'debt','0.3');a.equal(L.totals(s).net,-30);put(s,'cash','0.1');put(s,'cash','0.2');a.equal(L.totals(s).net,0);
 a.throws(()=>L.money('3.045'));a.throws(()=>L.money('-0.01'));a.throws(()=>L.money('4.6','JPY'));a.throws(()=>L.money('1e5'));a.throws(()=>L.money('9007199254740991'));
});
test('到期前 4、3、0 天及过期记录',()=>{
 for(let days of [4,3,0,-1])a.equal(L.urgent({status:'live',due:L.add(day,days)},day),days);
 a.equal(L.urgent({status:'trash',due:day}),Infinity);a.equal(L.urgent({status:'live'}),Infinity);
});
test('日期、必填字段、类别切换',()=>{
 let s=fresh();a.throws(()=>put(s,'term',10));a.throws(()=>put(s,'term',10,{start:'2024-04-02',due:'2024-04-01',bank:'甲',rate:'2'}));
 a.equal(L.validDay('2024-02-29'),true);a.equal(L.validDay('2025-02-29'),false);
 let x=put(s,'cash',90,{start:day,due:day,rate:'99'});a.equal(x.due,undefined);a.equal(x.rate,undefined);
});
test('年化单利不计入总额，允许没有成本的理财',()=>{
 let s=fresh(),t=term(s);a.deepEqual(L.estimate(t),{days:365,interest:200000,total:10200000});a.equal(L.totals(s).a,10000000);
 a.equal(L.estimate(put(s,'wealth',10,{bank:'甲行',start:'2024-10-20',due:day,rate:'2.3'})),null);
});
test('实际转入活期，拒绝重复处理',()=>{
 let s=fresh(),t=term(s),w=put(s,'bank',10000,{bank:'甲行'});
 let form={mode:'cash',target:w.id,real:'102000',gains:true};
 L.settle(s,t.id,form,day);a.equal(w.value,11200000);a.equal(L.totals(s).a,11200000);a.equal(s.income[0].base,200000);a.throws(()=>L.settle(s,t.id,form,day));a.equal(L.live(s).length,1);
});
test('已经到账时只关联，手动结清不虚增余额',()=>{
 let s=fresh(),t=term(s),w=put(s,'cash',112000);
 L.settle(s,t.id,{mode:'cash',real:'102000',target:w.id,included:true},day);a.equal(L.totals(s).a,11200000);
 let d=put(s,'debt',20);L.settle(s,d.id,{mode:'manual',real:'20'},day);a.equal(L.totals(s).net,11200000);
});
for(const mode of ['both','principal'])test('续存 '+mode+' 只保留下一期，收益只计一次',()=>{
 let s=fresh(),t=term(s),w=put(s,'cash',10000);
 L.settle(s,t.id,{mode,target:w.id,real:'102000',rate:'2',start:day,due:'2026-12-01',gains:true},day);
 a.equal(L.totals(s).a,11200000);a.equal(w.value,mode==='principal'?1200000:1000000);a.equal(s.income.length,1);a.equal(L.live(s).find(x=>x.kind==='term').due,'2026-12-01');
});
test('错误转账目标不应更改本金',()=>{
 let s=fresh(),t=term(s),w=put(s,'cash',500,{cur:'USD'});
 a.throws(()=>L.settle(s,t.id,{mode:'cash',target:w.id,real:'102000'},day));a.equal(t.status,'live');
});
test('外币缺汇率，汇率更新与快照独立',()=>{
 let s=fresh();put(s,'cash',100,{cur:'USD'});a.deepEqual(L.totals(s).missing,['USD']);a.equal(L.totals(s).a,0);
 L.setRate(s,'USD','7.12','2025-02-20','2025-02-20');L.log(s,'初次记录','2025-02-20');L.setRate(s,'USD','7.3','2025-03-03','2025-03-03');L.log(s,'重估','2025-03-03');
 a.equal(s.history[0].a,71200);a.equal(s.history[1].a,73000);a.equal(s.fx[0].value,1800);a.equal(L.annual(s,'2025').gain,0);a.equal(L.annual(s,'2025').fx,1800);
});
test('跨年补录汇率只影响录入当年的持仓估值，不改写往年年报',()=>{
 const s=fresh();put(s,'cash',100,{cur:'USD'});
 L.setRate(s,'USD','7.12','2025-12-01','2025-12-01');L.log(s,'首次','2025-12-01');
 L.setRate(s,'USD','7.30','2025-12-31','2026-01-02');L.log(s,'补录','2026-01-02');
 a.equal(L.annual(s,'2025').last.a,71200);a.equal(L.annual(s,'2025').fx,0);
 a.equal(L.annual(s,'2026').last.a,73000);a.equal(L.annual(s,'2026').fx,1800);
});
test('保额不计入，贵金属重量与单价按分四舍五入',()=>{
 let s=fresh();put(s,'insurance',3300,{face:'500000'});put(s,'metal',0,{weight:'1.005',unit:'克',price:'100.00'});
 a.equal(L.totals(s).a,340050);
});
test('子类聚合、隐藏、回收站及恢复',()=>{
 let s=fresh();s.cats.push({...s.cats[0],id:'sub',parent:'cash',hidden:true,name:'备用金'});
 let x=put(s,'sub',10);put(s,'cash',20);L.checkState(s);a.equal(L.totals(s).groups.length,1);x.status='trash';a.equal(L.totals(s).a,2000);x.status='live';a.equal(L.totals(s).a,3000);
});
test('13 种表单全部导出再导入，逐笔金额一致',()=>{
 let s=fresh();for(let c of L.kinds)put(s,c,10,{bank:'甲',start:'2025-01-01',due:day,weight:'1',price:'10',rate:'2',face:'500',cost:'9',qty:'1'});
 let r=L.preview(fresh(),L.rows(s));a.deepEqual(r.errors,[]);a.equal(r.ok.length,13);a.equal(L.totals(s,r.ok).net,L.totals(s).net);
});
test('模板错误和重复行跳过，预览不写入',()=>{
 let s=fresh();put(s,'cash',20);const grid=L.rows(s);grid.push(['现金','测试','CNY','21'],['现金','测试','CNY','21'],['错误','测试','CNY','22']);
 let p=L.preview(s,grid);a.equal(p.ok.length,1);a.equal(p.errors.length,3);a.equal(s.items.length,1);a.throws(()=>L.preview(s,[['不匹配'],[]]));
});
test('坏账本、重复 ID 和错误日期会被拒绝',()=>{
 let s=fresh(),x=term(s);L.checkState(s);s.items.push(x);a.throws(()=>L.checkState(s));s.items.pop();x.due='not a date';a.throws(()=>L.checkState(s));a.throws(()=>L.checkState({version:1}));
});
test('历史保留当日最后一条汇总，已确认盈亏独立于本金',()=>{
 let s=fresh();put(s,'cash',50);L.log(s,'录入',day);put(s,'cash',75);L.log(s,'补录',day);L.register(s,'股票','已实现盈亏',-1500,'CNY',day);
 a.equal(s.history.length,1);a.equal(s.log.length,2);a.equal(s.history[0].a,12500);a.equal(L.annual(s,'2025').gain,-1500);
});
