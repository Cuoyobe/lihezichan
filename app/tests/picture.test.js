'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const L=global.Ledger=require('../assets/ledger.js'),P=require('../assets/picture.js');
const d='2026-12-22',old='定期及其他理财';
function legacy(){
 const s=L.initial(d);
 delete s.categoryRevision;
 L.cat(s,'wealth').name=old;
 s.items.push(L.rec(s,{cat:'wealth',name:'产品名称',value:'12345.67',bank:'机构信息',notes:'测试备注'},null,d));
 L.log(s,'创建',d);
 return s;
}
test('新建和旧账本仅升级默认分类，记录、历史余额及分类 ID 保持一致',()=>{
 const base=L.initial(d),s=legacy(),before=JSON.stringify(s.items);
 a.equal(L.cat(base,'term').name,'定期存款');a.equal(L.cat(base,'wealth').name,'其他理财');
 const original=L.rows(s);L.migrate(s);
 a.equal(L.cat(s,'wealth').name,'其他理财');a.equal(L.cat(s,'term').name,'定期存款');
 a.equal(JSON.stringify(s.items),before);
 a.equal(s.history[0].groups[0].name,'其他理财');a.equal(s.history[0].a,1234567);
 a.equal(L.rows(s)[1][0],'其他理财');a.equal(original[1][0],old);
 const imp=L.preview(base,original);
 a.equal(imp.errors.length,0);a.equal(imp.ok[0].cat,'wealth');a.equal(imp.ok[0].value,1234567);
 a.equal(L.preview(s,original).ok.length,0);
});
test('保留个性化分类、解决同名冲突、更新只执行一次',()=>{
 const s=legacy();L.cat(s,'wealth').name='自由理财';
 L.migrate(s);a.equal(L.cat(s,'wealth').name,'自由理财');
 L.cat(s,'wealth').name=old;L.migrate(s);a.equal(L.cat(s,'wealth').name,old);
 const t=legacy();t.cats.push({...L.cat(t,'wealth'),id:'extra',name:'其他理财'});
 L.migrate(t);a.equal(L.cat(t,'extra').name,'其他理财');a.equal(L.cat(t,'wealth').name,'其他理财（系统）');
 a.equal(L.totals(t).a,1234567);
});
test('仅输出活跃资产的分类汇总，排除机构、备注、负债和已移除记录',()=>{
 const s=L.migrate(legacy());
 for(const [cat,value,status] of [['debt','7400','live'],['cash','2.33','live'],['cash','61','closed'],['cash','302','trash']]){
   s.items.push({...L.rec(s,{cat,value},null,d),status});
 }
 const p=P.summary(s,false,d);a.equal(p.total,'12,348.00');a.equal(p.date,d);
 a.deepEqual(p.rows.map(r=>r.name),['其他理财','现金']);
 a.ok(Math.abs(p.rows.reduce((x,y)=>x+y.share,0)-1)<1e-10);
 a.doesNotMatch(JSON.stringify(p),/机构信息|产品名称|测试备注|负债|7400/);
 s.prefs.hide=true;const q=P.summary(s);
 a.equal(q.total,'••••••');a.ok(q.rows.every(r=>r.amount==='••••••'));
 a.deepEqual(q.rows.map(r=>r.percent),p.rows.map(r=>r.percent));
 a.doesNotMatch(JSON.stringify(q),/12,345\.67|12,348\.00|2\.33/);
});
test('隐藏的分类合并显示，缺汇率项目单独提示，子分类归入上级',()=>{
 const s=L.migrate(legacy());s.cats.push({...L.cat(s,'cash'),id:'sub',parent:'cash',name:'私密子类'});
 for(const [cat,value,cur] of [['cash','100','CNY'],['sub','75','CNY'],['stock','40','CNY'],['house','38200','USD'],['debt','13300','JPY']]){
   s.items.push(L.rec(s,{cat,value,cur},null,d));
 }
 L.cat(s,'wealth').hidden=L.cat(s,'stock').hidden=true;
 const p=P.summary(s,false,d);
 a.equal(p.total,'12,560.67');a.equal(p.missing,1);
 a.deepEqual(p.rows.map(r=>[r.name,r.amount]),[['已隐藏分类','12,385.67'],['现金','175.00']]);
 a.doesNotMatch(JSON.stringify(p),/私密子类|其他理财|证券基金/);
});
test('空账本与零金额没有无效占比，扇区与金额使用同一天的汇率',()=>{
 const s=L.initial(d);a.deepEqual(P.summary(s).rows,[]);
 s.items.push(L.rec(s,{cat:'cash',value:'0'},null,d));
 a.equal(P.summary(s).rows[0].percent,'—');
 s.items.push(L.rec(s,{cat:'bank',value:'5',cur:'USD',bank:'甲'},null,d));
 s.rates.push({cur:'USD',rate:7000000,date:d},{cur:'USD',rate:8000000,date:L.add(d,1)});
 const p=P.summary(s,false,d);a.equal(p.total,'35.00');a.equal(p.rows[0].percent,'100%');
 a.equal(P.summary(s,false,L.add(d,1)).total,'40.00');
});
