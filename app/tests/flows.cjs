'use strict';
const {chromium}=require('playwright'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'), path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'../..');
const output=path.resolve(root,'docs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.EDGE_BIN||undefined,headless:true});
 try{
  const page=await b.newPage({viewport:{width:390,height:866},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'zh-CN'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.calls=[];window.saveCount=0;window.raw='';
   window.Device={load:()=>window.raw,route:()=>'',save:s=>{window.raw=s;window.saveCount++;return true},
    reduceMotion:()=>true,allowed:()=>true,dark:()=>false,lastBackup:()=>0,previous:()=>false,canInstall:()=>!!window.permitInstall,
    update:(a,id)=>window.calls.push([a,id])};
  });
  await page.goto(pathToFileURL(path.join(root,'work/build/assets/index.html')).href);
  const q=s=>page.locator(s),act=a=>q('[data-act="'+a+'"]'),field=n=>q('#entry [name="'+n+'"]'),submit=()=>q('#entry button[type=submit]').click();
  const state=()=>page.evaluate(()=>JSON.parse(window.raw));
  const open=async(kind='both')=>page.evaluate(kind=>{
    db=L.initial();db.prefs.asked=true;
    const insert=(cat,value,name,opt={})=>db.items.push(L.rec(db,{cat,value,name,bank:'示例银行',...opt}));
    insert('term','10000','一年期定期',{start:L.add(today(),-365),due:today(),rate:'2'});
    insert('bank','999','美元账户',{cur:'USD'});
    if(kind==='both'){
     insert('cash','100','零钱');
     insert('bank','500','工资卡');
    }
    go('home',true);
    action('detail',db.items[0].id);
    document.querySelector('[data-act=settle]').click();
  },kind);
  const capture=async file=>{
    if(!process.env.CAPTURE_DOCS)return;
    fs.mkdirSync(output,{recursive:true});
    await page.screenshot({path:path.join(output,file+'.png'),animations:'disabled'});
  };
  await open();
  assert.equal(await field('real').inputValue(),'10200.00');
  assert.equal(await field('target').locator('option').count(),2);
  assert.match(await field('target').locator('option:checked').textContent(),/工资卡/);
  assert.doesNotMatch(await field('target').innerText(),/选择同币种|美元/);
  assert.match(await q('#outcome').innerText(),/10,700.00/);
  assert.equal(await page.evaluate(()=>window.saveCount),0);
  await capture('settlement');
  await field('credit').uncheck();
  assert.match(await q('#outcome').innerText(),/余额不变/);
  await field('gains').uncheck();
  await submit();
  let saved=await state();
  assert.equal(saved.items[3].value,50000);assert.equal(saved.income.length,0);
  await open();await field('real').fill('10199.75');
  await act('createTarget').click();
  assert.equal(await field('real').inputValue(),'10199.75');
  await act('existingTarget').click();
  assert.equal(await field('real').inputValue(),'10199.75');
  await submit();saved=await state();
  assert.equal(saved.items[3].value,1069975);assert.equal(saved.income[0].value,19975);
  await open('empty');
  assert.equal(await field('target').count(),0);
  assert.equal(await field('newKind').inputValue(),'bank');
  await field('newName').fill('收款卡');
  await page.setViewportSize({width:390,height:1000});
  await q('[name=newName]').blur();
  await capture('new-account');
  await page.setViewportSize({width:390,height:866});
  await act('close').last().click();
  assert.equal(await page.evaluate(()=>window.saveCount),2);
  await open('empty');
  await field('newKind').selectOption('cash');
  await field('newName').fill('备用金');
  await submit();saved=await state();
  assert.equal(saved.items[2].value,1020000);assert.equal(saved.items[2].cur,'CNY');assert.equal(saved.items[2].kind,'cash');
  assert.equal(saved.income[0].value,20000);
  await open();
  await field('mode').selectOption('principal');
  assert.match(await q('#outcome').innerText(),/700.00/);
  await field('mode').selectOption('both');
  assert.equal(await field('target').count(),0);
  await field('mode').selectOption('cash');
  await page.setViewportSize({width:320,height:640});
  assert(await page.evaluate(()=>document.querySelector('.sheet').scrollWidth<=document.querySelector('.sheet').clientWidth));
  await page.setViewportSize({width:390,height:866});
  await act('close').last().click();
  await q('[data-act=tab][data-v=me]').click();
  assert.deepEqual(await page.evaluate(()=>window.calls),[]);
  await act('checkUpdate').click();
  const update=(s,opt={})=>page.evaluate(([s,opt])=>receive('update',JSON.stringify({state:s,id:updateId,...opt})),[s,opt]);
  await update('available',{notes:'测试 <b>内容</b>',size:123456,version:'2.2.0'});
  assert.match(await q('#modal').innerText(),/<b>内容/);
  await act('downloadUpdate').click();await update('progress',{detail:'50'});
  assert.match(await q('#updateProgress').innerText(),/50%/);
  await update('ready');assert.equal(await act('installUpdate').innerText(),'前往授权');
  await page.evaluate(()=>{window.permitInstall=true;receive('resume','')});
  await act('installUpdate').click();
  await update('installer');
  assert.deepEqual(await page.evaluate(()=>window.calls.map(x=>x[0])),['check','download','install','cancel']);
  await act('checkUpdate').click();await update('error',{detail:'检查网络'});
  await act('checkUpdate').last().click();await update('current',{detail:'2.1.0'});
  assert.match(await q('#modal').innerText(),/已是最新版本/);
  assert.equal(await page.evaluate(()=>window.saveCount),3);
  assert.deepEqual(errors,[]);
  console.log('PASS: packaged WebView UI, 390/320 px, deposit, inline account, renewals, manual updates & no data writes');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
