const $=id=>document.getElementById(id);
const rev='ac07d3e24f38e58781d29f3bc4d8593d5edb409d';
const repo='https://github.com/chillboy67/calopy2java';
const file=repo+'/blob/'+rev+'/';
$('docs').href=file+'README.cn.md';
$('input').href=file+'example_csv.csv';
$('export').href=file+'calojava/src/test/java/com/calopy/maths/filter/ExportJavaResults.java';
const methods=[
 ['滚动均值','窗口 5','RollingWindowMean'],
 ['三角加权','窗口 5','RollingWindowTriangular'],
 ['高斯加权','窗口 5 · 标准差 1','RollingWindowGaussian'],
 ['Savitzky–Golay','窗口 9 · 三阶多项式','Savgol'],
 ['Cosinor','周期 144 个采样点','SingleComponentCosinor'],
 ['广义加性模型','GAM · 20 个三次样条基','GeneralizedAdditive'],
 ['固定参数样条','FITPACK · s = 10','UnivariateSpline'],
 ['自动拟合样条','FITPACK · 网格搜索','UnivariateSplineAutofit'],
 ['直通滤波','与原始输入比较','DoNothingOnSeries']
];
pairs.push([raw,raw]);
let java,ref,point=60,offset=0,count,step;
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
const fmt=x=>x===0?'0':x.toExponential(3);
function draw(){
 const w=canvas.clientWidth,h=canvas.clientHeight,d=devicePixelRatio;
 canvas.width=w*d;canvas.height=h*d;ctx.scale(d,d);
 const values=raw.slice(offset,offset+count).concat(java.slice(offset,offset+count));
 const low=Math.floor(Math.min(...values)/5)*5,high=Math.ceil(Math.max(...values)/5)*5;
 step=(w-46)/(count-1);
 const x=i=>36+(i-offset)*step,y=v=>h-22-(h-44)*(v-low)/(high-low);
 ctx.fillStyle='#52635c';ctx.font='12px monospace';
 for(let k=0;k<=4;k++){
  const v=low+(high-low)*k/4;
  ctx.fillText(+v.toFixed(1),0,y(v)+4);
  ctx.fillStyle='#e4e9e6';ctx.fillRect(36,y(v),w-36,1);ctx.fillStyle='#52635c';
 }
 for(const [data,color,width,dash] of [[raw,'#a0adaa',1.3,[]],[java,'#096552',2.5,[]],[ref,'#db7538',1.4,[4,7]]]){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.beginPath();
  for(let i=offset;i<offset+count;i++)ctx.lineTo(x(i),y(data[i]));
  ctx.stroke();
 }
 ctx.fillRect(x(point),9,1,h-18);ctx.beginPath();ctx.arc(x(point),y(java[point]),4,0,Math.PI*2);ctx.fill();
 $('readout').innerHTML='#'+(point+1)+'　原始 '+raw[point]+'　<b>Java '+java[point].toFixed(5)+'</b>　<i>'+($('methods').lastChild.ariaPressed==='true'?'输入':'Python')+' '+ref[point].toFixed(5)+'</i>　绝对差 '+fmt(Math.abs(java[point]-ref[point]));
}
function range(){
 count=+$('span').value;
 $('start').max=raw.length-count;$('start').disabled=count===raw.length;
 offset=+$('start').value;point=offset+Math.floor(count/2);
 $('range').textContent='第 '+(offset+1)+'–'+(offset+count)+' 点';draw();
}
methods.forEach(([name,param,cls],i)=>{
 const b=document.createElement('button');
 b.innerHTML='<small>0'+(i+1)+'</small>'+name;
 $('methods').append(b);
 b.onclick=()=>{
  document.querySelectorAll('button').forEach(btn=>btn.setAttribute('aria-pressed',btn===b));
  $('methods').scrollLeft=b.offsetLeft-$('methods').offsetLeft-12;
  $('name').textContent=name;$('param').textContent=param;
  $('source').textContent=cls+'Filter.java · '+rev.slice(0,7);
  $('source').href=file+'calojava/src/main/java/com/calopy/maths/filter/'+cls+'Filter.java';
  [java,ref]=pairs[i];
  const diff=java.map((v,k)=>Math.abs(v-ref[k]));
  $('mean').textContent=fmt(diff.reduce((a,b)=>a+b,0)/raw.length);
  $('max').textContent=fmt(Math.max(...diff));
  document.querySelector('nav i').textContent=i===8?'┄ 输入':'┄ Python';
  range();
 };
});
canvas.onpointermove=canvas.onpointerdown=e=>{
 point=offset+Math.min(count-1,Math.max(0,Math.round((e.offsetX-36)/step)));draw();
};
canvas.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();point=Math.min(offset+count-1,Math.max(offset,point+(e.key==='ArrowRight'?1:-1)));draw();
};
$('span').onchange=$('start').oninput=range;
document.querySelector('button').click();
window.onresize=draw;
