'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
function run(initial,canSave=true){
 const html=fs.readFileSync(path.join(root,'../work/build/assets/index.html'),'utf8');
 let nodes={},storage=initial||'',events={};
 const element=id=>nodes[id]||(nodes[id]={innerHTML:'',classList:{add(){},remove(){}},elements:[],dataset:{}});
 Object.defineProperty(element('entry'),'elements',{get(){
    const text=element('modal').innerHTML;
    const fields=[...text.matchAll(/<input name="([^"]+)"[^>]*value="([^"]*)"/g)].map(m=>({name:m[1],value:m[2]}));
    for(const sel of text.matchAll(/<select name="([^"]+)">([\s\S]*?)<\/select>/g)){
       const options=[...sel[2].matchAll(/<option value="([^"]*)"([^>]*)>/g)];
       const selected=options.find(o=>o[2].includes('selected'))||options[0];
       fields.push({name:sel[1],value:selected?selected[1]:''});
    }
    return fields;
 }});
 const document={documentElement:element('html'),getElementById:element,body:element('body'),addEventListener:(k,v)=>events[k]=v};
 const Device={load:()=>storage,save:(raw)=>{if(canSave)storage=raw;return canSave},route:()=>'',allowed:()=>true,dark:()=>false,lastBackup:()=>0,previous:()=>false,permit:()=>{}};
 const window={scrollTo(){}};
 document.createElement=()=>({style:{}});
 document.body.insertBefore=()=>{};
 const context=vm.createContext({document,window,Device,crypto:global.crypto,setTimeout(){},clearTimeout(){}});
 const scripts=[...html.matchAll(/<script [^>]*>([\s\S]*?)<\/script>/g)];a.equal(scripts.length,3);
 scripts.forEach(m=>vm.runInContext(m[1],context));
 const js=code=>vm.runInContext(code,context);
 return {js,element,events,saved:()=>storage,html:()=>nodes.main.innerHTML,modal:()=>nodes.modal.innerHTML,act:(k,v='')=>js('action('+JSON.stringify(k)+','+JSON.stringify(v)+')')};
}
test('打包界面首页初始化、四个主导航和设置页可生成',()=>{
 const t=run();a.equal(t.js('blocked'),false);a.match(t.html(),/还没有资产/);
 for(let n of ['home','list','me','cal']){t.act('tab',n);a.ok(t.html().length>200)}
 for(let n of ['alerts','rates','cats','excel','backup','report','trash','history']){t.act('page',n);a.ok(t.html().length>100);t.act('back')}
});
test('资产创建、分类占比、编辑和隐私状态在重载后保持',()=>{
 const t=run();t.act('new');a.ok(!t.modal().includes('name="rate"'));
 t.js('saveForm({cat:"cash",value:"20000",name:"零钱"},"edit")');
 t.act('new');t.js('saveForm({cat:"term",bank:"测试银行",name:"定期",rate:"2",value:"80000",start:L.add(today(),-362),due:L.add(today(),3)},"edit")');
 t.act('segment','term');a.match(t.html(),/80%/);a.match(t.html(),/100,000.00/);a.match(t.html(),/1 笔到期待办/);
 t.act('group','term');a.match(t.html(),/年化 2%/);a.match(t.html(),/还剩 3 天/);
 const key=t.js('db.items[1].id');t.act('detail',key);a.match(t.modal(),/预计利息/);
 t.act('edit',key);a.match(t.modal(),/name="due"/);a.match(t.modal(),/name="basis"/);
 t.js('saveForm({...L.formFor(db.items[1]),value:"100000"},"edit")');t.act('tab','home');
 t.act('hide');a.doesNotMatch(t.html(),/120,000.00/);const restored=run(t.saved());a.equal(restored.js('db.prefs.hide'),true);restored.act('hide');a.match(restored.html(),/120,000.00/);
});
test('删除恢复、特殊字符显示、日历和报表',()=>{
 const t=run();t.act('new');
 t.js('saveForm({cat:"cash",value:"300.50",name:"<img onerror=oops>"},"edit")');
 let k=t.js('db.items[0].id');t.act('tab','list');a.match(t.html(),/&lt;img onerror=oops&gt;/);a.doesNotMatch(t.html(),/<img onerror/);
 t.act('remove',k);t.js('saveForm({},"remove")');a.equal(t.js('L.totals(db).a'),0);
 t.act('recover',k);a.equal(t.js('L.totals(db).a'),30050);t.act('tab','cal');t.act('month','1');t.act('calMode','month');a.match(t.html(),/本月日程/);
 t.act('page','report');a.match(t.html(),/300.50/);a.ok(t.js('workbook("excel").length')>=5);
});
test('写入失败不覆盖内存，读取失败禁止修改',()=>{
 let t=run('',false);t.act('new');a.throws(()=>t.js('saveForm({cat:"cash",value:"3"},"edit")'));a.equal(t.js('db.items.length'),0);a.equal(t.saved(),'');
 let damaged=run('ERROR');a.equal(damaged.js('blocked'),true);a.match(damaged.html(),/原账本无法读取/);
});
test('导入预览、重复检测、恢复时必须先确认',()=>{
 let t=run();t.js('receive("import",JSON.stringify([L.headers,["现金","零钱","CNY","19.99"],["现金","零钱","CNY","19.99"]]))');
 a.ok(t.modal().includes('疑似重复'));a.equal(t.saved(),'');t.js('saveForm({},"importOk")');a.equal(t.js('db.items.length'),1);
 t.js('receive("restore",JSON.stringify(L.initial()))');a.equal(t.js('db.items.length'),1);t.act('close');a.equal(t.js('db.items.length'),1);
 t.js('receive("restore",JSON.stringify(L.initial()))');t.js('saveForm({},"restoreOk")');a.equal(t.js('db.items.length'),0);
});
test('选择每个类别时生成相应表单，切换账户和机构',()=>{
 let t=run();
 t.js('for(const c of db.cats){editForm(null,{cat:c.id});if(!modal.innerHTML.includes("保存记录"))throw Error(c.name)}');
 t.act('close');t.act('new');t.js('saveForm({cat:"bank",bank:"银行 A",value:"500.66"},"edit")');t.act('mode','bank');t.act('segment','银行 A');a.match(t.html(),/银行 A/);t.act('drill','银行 A');a.match(t.html(),/500.66/);
});
test('桌面样例在 APK 内保持禁用，样例与正式账本隔离',()=>{
 const t=run();
 const demo=fs.readFileSync(path.join(root,'tools/sample.js'),'utf8');
 t.js(demo);a.equal(t.js('db.items.length'),0);
 t.js(demo.replace('if(!android)','if(true)'));a.equal(t.js('db.items.length'),6);a.match(t.html(),/378,000.50/);
 a.equal(t.saved(),'');a.equal(t.js('db.history.length'),10);a.match(t.html(),/1 笔到期待办/);
});
test('自定义子类、改名、迁移、明细变更记录',()=>{
 const t=run();t.act('newCat');t.js('saveForm({name:"抽屉现金",kind:"other",parent:"cash"},"cate")');
 const key=t.js('db.cats[db.cats.length-1].id');
 t.act('group',key);t.act('new');t.js('saveForm({cat:filters.cat,value:"123",name:"备用"},"edit")');
 t.act('tab','me');t.act('page','cats');t.act('editCat',key);t.js('saveForm({name:"零钞"},"cate")');
 t.act('editCat',key);t.act('deleteCat',key);t.js('saveForm({to:"cash"},"delcat")');a.equal(t.js('db.items[0].cat'),'cash');
 t.act('page','history');a.match(t.html(),/123.00/);a.equal(t.js('L.totals(db).net'),12300);
});
test('提醒偏好保存和异常时间拒绝',()=>{
 const t=run();t.act('page','alerts');
 t.js('saveForm({d30:true,d3:true,d0:true,time:"09:30",notify:true,backup:true,stale:"90"},"prefs")');
 a.equal(t.js('db.prefs.days.join()'),'30,3,0');
 a.throws(()=>t.js('saveForm({d3:true,time:"28:72",notify:true},"prefs")'));
 a.equal(t.js('db.prefs.time'),'09:30');
});
test('旧版账本本地打开、恢复预览及下次保存都对应新版分类',()=>{
 const start=run();const raw=start.js(`(()=>{
   const s=L.initial();delete s.categoryRevision;L.cat(s,'wealth').name='定期及其他理财';
   s.items.push(L.rec(s,{cat:"wealth",name:"例子",bank:"甲",value:"7500.42"}));L.log(s,'记账');
   return JSON.stringify(s);
 })()`);
 const t=run(raw);a.match(t.html(),/其他理财/);a.doesNotMatch(t.html(),/定期及其他理财/);
 t.act('hide');a.equal(JSON.parse(t.saved()).categoryRevision,1);a.equal(JSON.parse(t.saved()).items[0].value,750042);
 start.js(`receive('restore',${JSON.stringify(raw)})`);start.js('saveForm({},"restoreOk")');
 a.equal(start.js('L.cat(db,"wealth").name'),'其他理财');a.match(start.html(),/7,500.42/);
});
function fakeCanvas(t){
 let text=[];const c=t.element('photoCanvas');
 const ctx=new Proxy({
  measureText:s=>({width:s.length*16}),
  createLinearGradient:()=>({addColorStop(){}}),
  fillText:s=>text.push(s)
 },{get:(o,k)=>o[k]||(()=>{})});
 c.getContext=()=>{text=[];return ctx};
 c.toDataURL=type=>'data:'+type+';base64,'+Buffer.from(text.join('|')).toString('base64');
 return ()=>text.join('|');
}
test('首页预览、隐藏金额、保存、分享使用同一画布，连续点击只触发一次',()=>{
 const t=run(),printed=fakeCanvas(t);
 t.act('new');t.js('saveForm({cat:"cash",value:"3265.77",name:"私人名称",notes:"私人备注"},"edit")');
 a.match(t.html(),/生成图片/);a.match(t.element('toast').innerHTML,/记录已创建/);
 t.js(`window.calls=[];Device.picture=(op,data)=>{window.calls.push({op,data});return true}`);
 const old=t.saved();t.act('picture');a.match(t.modal(),/图片预览/);a.match(t.modal(),/保存到相册/);a.match(t.modal(),/分享/);
 a.match(printed(),/3,265\.77/);a.doesNotMatch(printed(),/私人/);a.equal(t.js('window.calls.length'),0);
 a.equal(t.element('photoCanvas').width,1080);
 t.events.change({target:{name:'picMask',checked:true}});
 a.match(printed(),/••••••/);a.doesNotMatch(printed(),/3,265\.77|¥/);
 const drawn=printed();
 t.act('imageOut','save');t.act('imageOut','share');a.equal(t.js('window.calls.length'),1);
 a.equal(t.js('window.calls[0].op'),'save');a.equal(Buffer.from(t.js('window.calls[0].data'),'base64').toString(),drawn);
 t.js(`receive("photo","已保存到相册")`);a.equal(t.js('waiting'),false);
 t.act('imageOut','share');a.equal(t.js('window.calls[1].op'),'share');
 a.equal(t.js('window.calls[1].data'),t.js('window.calls[0].data'));
 t.js('receive("photo","")');t.act('close');a.equal(t.element('photoCanvas').width,1);
 a.equal(t.saved(),old);a.equal(t.js('db.prefs.hide'),false);
 t.act('hide');t.act('picture');a.match(printed(),/••••••/);
 t.events.change({target:{name:'picMask',checked:false}});a.match(printed(),/3,265\.77/);
 a.equal(t.js('db.prefs.hide'),true);t.act('close');t.act('picture');a.match(printed(),/••••••/);
});
test('取消、导出异常及预览绘制失败不会写入账本或误发',()=>{
 const t=run();fakeCanvas(t);t.act('picture');
 t.js(`Device.picture=()=>false`);a.throws(()=>t.act('imageOut','share'),/正在处理/);
 a.equal(t.js('waiting'),false);t.act('close');
 t.element('photoCanvas').getContext=()=>null;
 a.throws(()=>t.act('picture'),/无法生成预览/);a.equal(t.js('dlg'),'');a.equal(t.saved(),'');
});
test('点选切换和取消保留原图节点，页面过渡尊重系统减弱动画',()=>{
 const t=run();
 t.js(`for(const [cat,value] of [['cash','25'],['stock','75']])db.items.push(L.rec(db,{cat,value}));render()`);
 const original=t.html(),state=id=>({dataset:{v:id},flags:{},classList:{toggle(k,v){this.node.flags[k]=v}},setAttribute(k,v){this[k]=v}});
 const arcs=['cash','stock'].map(state),keys=['cash','stock'].map(state);
 for(const item of [...arcs,...keys])item.classList.node=item;
 t.element('main').querySelectorAll=selector=>selector==='.slice'?arcs:keys;
 t.act('segment','cash');a.equal(arcs[0].flags.raised,true);a.equal(arcs[1].flags.muted,true);
 a.match(t.element('chartLabel').innerHTML,/25%/);a.equal(keys[0]['aria-pressed'],'true');
 t.act('segment','stock');a.equal(arcs[0].flags.raised,false);a.equal(arcs[1].flags.raised,true);a.match(t.element('chartLabel').innerHTML,/75%/);
 t.act('segment','stock');a.ok(arcs.every(v=>!v.flags.raised&&!v.flags.muted));
 a.equal(t.element('chartDrill').innerHTML,'');a.equal(t.html(),original);
 let count=0;t.element('main').animate=()=>{count++;return {cancel(){}}};
 t.act('tab','list');t.act('page','cats');t.act('back');a.equal(count,3);
 t.js('Device.reduceMotion=()=>true;motionSettings()');t.act('tab','home');a.equal(count,3);
 t.js('Device.reduceMotion=()=>false;window.matchMedia=()=>({matches:true});motionSettings()');
 t.act('tab','me');a.equal(count,3);
});
