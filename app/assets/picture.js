'use strict';
// Preview and PNG share the same draw operation. No WebView or screen capture.
const OverviewPicture=(()=>{
 const W=540,top=478,head=58,rowH=56;
 const titleColor='#F1D199',paper='#FBFBF9',ink='#112C43',slate='#536879';
 function money(n){return Ledger.cents(n).replace(/\B(?=(\d{3})+\.)/g,',')}
 function percent(value,total){
    if(!total)return '—';
    const p=value/total*100;
    if(p>0&&p<.05)return '<0.1%';
    return p.toFixed(1).replace(/\.0$/,'')+'%';
 }
 // Only formatted category summaries go to the painter. No ledger record or bank-level data.
 function summary(s,mask=s.prefs.hide,date=Ledger.day()){
    const assets=Ledger.live(s).filter(x=>x.kind!=='debt');
    const t=Ledger.totals(s,assets,date);
    const groups=[];
    for(const x of t.groups){
       const hidden=Ledger.cat(s,x.id).hidden;
       if(hidden){
          let pile=groups.find(g=>g.hidden);
          if(!pile){pile={hidden:true,name:'已隐藏分类',color:'#97A4B4',value:0};groups.push(pile)}
          pile.value+=x.value;
       }else groups.push({name:x.name,value:x.value,color:x.color});
    }
    groups.sort((a,b)=>b.value-a.value);
    const display=n=>mask?'••••••':money(n);
    return {date,masked:!!mask,missing:t.missing.length,total:display(t.a),
      rows:groups.map(g=>({name:g.name,color:g.color,share:t.a?g.value/t.a:0,percent:percent(g.value,t.a),amount:display(g.value)}))};
 }
 function draw(canvas,model){
    const {rows,date,total,masked,missing}=model;
    const amountRows=Math.max(1,rows.length);
    const height=top+head+rowH*amountRows+(missing?50:18);
    const scale=Math.min(2,Math.floor(8191/height*W)/W);
    if(scale<.95)throw Error('分类过多，请先合并或隐藏部分分类后再生成');
    canvas.width=Math.round(W*scale);canvas.height=Math.ceil(height*scale);
    const c=canvas.getContext('2d');
    if(!c)throw Error('当前设备无法生成预览，请更新系统 WebView 后重试');
    c.scale(scale,scale);
    function fill(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
    function font(px,weight=400){c.font=weight+' '+px+'px "Roboto", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'}
    function line(x1,y1,x2,y2,width,col){
       c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=col;c.lineWidth=width;c.stroke();
    }
    function text(s,x,y,size,col,align='left',weight=400,max=W-64){
       s=String(s);font(size,weight);
       while(size>13&&c.measureText(s).width>max){size-=.5;font(size,weight)}
       c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;c.fillText(s,x,y,max);
    }
    function ring(r,start,end,w,color){
       c.beginPath();c.arc(270,318,r,start,end);c.lineWidth=w;c.strokeStyle=color;c.stroke();
    }
    const bg=c.createLinearGradient(15,0,518,420);
    bg.addColorStop(0,'#0A1F35');bg.addColorStop(.58,'#12314E');bg.addColorStop(1,'#0B243C');
    fill(0,0,W,height,paper);fill(0,0,W,top,bg);
    c.strokeStyle=titleColor;c.lineWidth=2.3;c.lineJoin='round';
    c.beginPath();c.moveTo(34,37);c.lineTo(48,29);c.lineTo(62,37);c.lineTo(48,45);c.closePath();
    for(let i=0;i<2;i++){let y=44+7*i;c.moveTo(34,y);c.lineTo(48,y+8);c.lineTo(62,y)}
    c.stroke();
    text('立核资产',76,44,22,'#F3F6F9','left',600);
    text(date.replace(/-/g,'.'),505,45,17,'#CDD8E5','right',400);
    line(34,80,506,80,.8,'rgba(238,217,172,0.29)');
    text(missing?'已折算总资产（元）':'总资产（元）',270,114,17,'#C5D4E3','center');
    text((masked?'':'¥ ')+total,270,160,44,titleColor,'center',600,470);
    for(let j=0;j<16;j++){
      c.beginPath();
      c.moveTo(-8,303+j*5.6);
      c.bezierCurveTo(132,205+j*8,171,480-j*4,311,401-j*5);
      c.bezierCurveTo(398,356-j*4,430,221+j*6,548,244+j*5.4);
      c.lineWidth=.67;c.strokeStyle='rgba(230,200,146,.22)';c.stroke();
    }
    const tau=2*Math.PI,base=-Math.PI/2;
    c.beginPath();c.arc(270,318,117,0,tau);c.fillStyle='#102C47';c.fill();
    ring(119,0,tau,.75,'rgba(235,214,177,.38)');
    ring(96,0,tau,23,'#29445F');
    let start=base,active=rows.filter(g=>g.share>0);
    for(const g of active){
       let part=tau*g.share,margin=active.length===1?0:Math.min(part*.13,.012);
       ring(96,start+margin,start+part-margin,23,g.color);
       start+=part;
    }
    text(rows.length?rows.length+' 类':'暂无记录',270,308,rows.length?32:23,'#FFF9ED','center',600,138);
    text('资产分布',270,344,16,'#C4D5E5','center');
    c.beginPath();c.moveTo(0,top);c.quadraticCurveTo(0,top-21,23,top-21);
    c.lineTo(W-23,top-21);c.quadraticCurveTo(W,top-21,W,top);c.fillStyle=paper;c.fill();
    const y0=top+head-16;
    text('资产分类',34,y0-29,16,slate,'left',500);
    text('占比',300,y0-29,16,slate,'right',500);
    text('金额（元）',505,y0-29,16,slate,'right',500);
    line(34,y0,506,y0,1,'#C7D2DC');
    rows.forEach((g,i)=>{
       const y=y0+rowH*i+rowH/2;
       c.fillStyle=g.color;c.beginPath();c.arc(41,y,6.2,0,tau);c.fill();
       font(19,500);
       if(c.measureText(g.name).width>175){
          const chars=Array.from(g.name),half=Math.ceil(chars.length/2);
          text(chars.slice(0,half).join(''),60,y-10,15,ink,'left',500,170);
          text(chars.slice(half).join(''),60,y+10,15,ink,'left',500,170);
       }else text(g.name,60,y,19,ink,'left',500,173);
       text(g.percent,300,y,17,slate,'right',400,66);
       text(g.amount,505,y,19,ink,'right',600,190);
       if(i+1<rows.length)line(34,y+rowH/2,506,y+rowH/2,.75,'#DEE4E8');
    });
    if(!rows.length)text(missing?'暂无可折算的资产':'暂无资产记录',270,y0+rowH/2,18,slate,'center');
    const footer=y0+amountRows*rowH;
    line(34,footer,506,footer,1,'#CCB284');
    if(missing)text('有 '+missing+' 笔资产缺少汇率，未计入本图。',34,footer+30,15,'#795722');
    return canvas;
 }
 return {draw,summary};
})();
if(typeof module!=='undefined')module.exports=OverviewPicture;
