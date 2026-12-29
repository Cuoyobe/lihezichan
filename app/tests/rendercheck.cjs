const {createCanvas}=require('@napi-rs/canvas'),fs=require('fs'),assert=require('assert/strict');
global.Ledger=require('../assets/ledger.js');
const L=Ledger,P=require('../assets/picture.js');
const d=L.initial('2026-12-22');
let next=0;
const make=(cat,value,cur='CNY')=>{
 d.items.push({id:'row'+(++next),cur,cat,kind:L.cat(d,cat).kind,name:'不得出现的产品名称',notes:'不得出现的个人备注',bank:'某合作银行',value:value*100,status:'live'});
};
function paint(file,hidden=false,s=d){
 const model=P.summary(s,hidden,'2026-12-22'),printed=[];
 const canvas=createCanvas(1,1),ctx=canvas.getContext('2d'),paint=ctx.fillText.bind(ctx);
 ctx.fillText=(text,...rest)=>{printed.push(text);return paint(text,...rest)};
 P.draw(canvas,model);
 const b=canvas.toBuffer('image/png');
 const plain=printed.join('|');
 assert(!/不得出现|某合作银行/.test(plain));
 if(hidden)assert(!/[\d,]{2,}\.\d{2}\b/.test(plain.replace('2026.12.22',''))&&!plain.includes('¥'));
 assert(printed.length>5);assert(b.readUInt32BE(16)===canvas.width);
 fs.writeFileSync(require('path').resolve(__dirname,'../../work',file+'.png'),b);
 console.log(file,canvas.width,canvas.height,printed.slice(0,10));
}
paint('picEmpty');
make('cash',20000);make('stock',92200);make('term',175000);make('bank',55600.50);make('wealth',35200);make('debt',3560.55);
paint('picNormal');
paint('picMasked',true);
make('insurance',50,'USD');make('house',300000);
d.cats.find(c=>c.id==='wealth').name='这是一个用于检查分类标题换行的二十字名称';
d.items[0].value=6399999999999999;
paint('picLong');
paint('picHidden',true);
for(let i=0;i<36;i++){
 const c={...L.cat(d,'cash'),id:'group'+i,name:'第'+(i+1)+'个测试分类'};
 d.cats.push(c);make(c.id,21000+i);
}
paint('picTall');
