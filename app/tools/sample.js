if(!android){
 const dt=today(), before=n=>L.add(dt,-n), ahead=n=>L.add(dt,n);
 db=L.initial(before(120));db.prefs.theme='light';
 function addSample(cat,name,value,other={}){
    db.items.push(L.rec(db,{cat,name,value,...other},null,dt));
 }
 addSample('term','一年期定期','175000',{bank:'示例银行',rate:'2.00',start:before(363),due:ahead(2)});
 addSample('cash','随身现金','20000');
 addSample('bank','日常备用','55600.50',{bank:'示例银行'});
 addSample('stock','指数基金','92200',{bank:'示例证券',cost:'90000',asof:dt});
 addSample('wealth','稳健理财','35200',{bank:'示例机构',cost:'35000',asof:dt});
 addSample('debt','本期账单','3560.55',{bank:'示例银行',debt:'信用卡',due:ahead(10)});
 const fund=db.items[3];for(const [days,v] of [[120,83500],[92,84300],[49,88750],[29,87700],[23,89120],[18,90800],[13,89000],[8,91100],[4,91300],[0,92200]]){
   fund.value=v*100;L.log(db,'模拟行情',before(days));
 }
 L.register(db,'示例分红','分红',13250,'CNY',dt);
 theme();render();
 let banner=document.createElement('div');banner.textContent='虚构数据演示　刷新后重置　请勿输入真实信息';
 banner.style.cssText='background:#ead4af;color:#142a43;padding:8px 10px;text-align:center;font-size:13px';
 document.body.insertBefore(banner,document.body.firstChild);
}
