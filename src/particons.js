// Orthographic miniatures used by the parts drawer. Each inline SVG gets
// private paint servers so switching tabs never changes a neighbour's finish.
let serial=0;
const hard='#101622',edge='#e8f3ff',ink='#243349',gray='#8394aa';
const colors=[
 ['#e1edff','#5c7f9f','#172634'],
 ['#fff598','#ff7220','#941702'],
 ['#dcffff','#31c6ff','#1646c8'],
 ['#ebffca','#3de4a2','#037475'],
 ['#ffddff','#b96aff','#5122a6'],
 ['#fffec7','#ffcd36','#a4540d']
];
const circ=(r,x=0,y=0)=>`M${x-r} ${y}a${r} ${r} 0 1 0 ${r*2} 0a${r} ${r} 0 1 0 ${r*-2} 0z`;
const ring=(r,h,x=0)=>circ(r)+circ(h,x);
const p=(d,c,s='none',w=1.5)=>`<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${w}" fill-rule="evenodd"/>`;
const g=(t,a)=>`<g transform="${t}">${a}</g>`;
const repeat=(n,art,a=0)=>Array.from({length:n},(_,i)=>g('rotate('+(a+360*i/n)+')',art)).join('');
const deck=(y,a,tilt=.66)=>g(`translate(0 ${y}) scale(1 ${tilt})`,a);
const oval=(x,y,rx,ry,f,s='none',w=1)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
const grad=(id,palette,extra='')=>{
 const radial=extra==='radial',tag=radial?'radialGradient':'linearGradient';
 const attrib=radial?'cx=".32" cy=".32" r=".7"':extra;
 return `<${tag} id="${id}" ${attrib}>`+palette.map((c,i)=>`<stop offset="${i/(palette.length-1)}" stop-color="${c}"/>`).join('')+`</${tag}>`;
};
function paints(prefix,i){
 const [lit,mid,deep]=colors[i],slant='x1=".12" y1=".02" x2=".8" y2=".91"';
 const defs={
   ti:[[gray,edge,'#96a5b9','#52647d','#d8e7fa','#6c7a8d'],slant],
   wall:[['#28384e','#8296ad','#f1faff','#7f92ad','#3a526c','#182032','#526780','#142038']],
   rim:[['#fff','#98adc1','#ebf7ff','#637487','#c7e1fb'],slant],
   black:[['#445773','#111621','#3e4f69','#080c16','#273244','#070912']],
   tone:[[deep,lit,mid,mid,deep]],
   color:[[lit,mid,mid,deep],slant],
   orb:[['#fff','#c4d5e2','#637992','#1b283e','#8499b1'],'radial']
 };
 const tint={lit,mid,deep,defs:''};
 for(const [name,args] of Object.entries(defs)){
   tint.defs+=grad(prefix+name,...args);tint[name]='url(#'+prefix+name+')';
 }
 return tint;
}
const bolt=(r,n=4,angle=0)=>repeat(n,p(circ(3.7,0,-r),hard,gray,1)+p(`M-1.8 -${r+1.8}l3.6 3.6`,'none',edge,1.8),angle);
// The outer shape, ground edge, and enamel inset of each family of blades.
const cutters=[
 [3,7,'M-28 -3L-28 -31 -17 -47 19 -55 38 -41 15 -37 1 -15Z','M-28 -31L-17 -47 19 -55 38 -41 12 -45 -14 -39Z','M-22 -28L-11 -37 15 -42 -1 -32 -7 -20Z'],
 [9,12,'M-16 -21L-19 -43 9 -60 6 -50 16 -46 9 -20Z','M-19 -43L9 -60 6 -50 -12 -38 -13 -25Z','M-3 -40L11 -46 6 -37 -1 -26Z'],
 [6,-15,'M-19 -20L-26 -39 -13 -54 13 -54 25 -40 17 -18Z','M-26 -39L-13 -54 13 -54 25 -40 8 -47 -11 -47Z','M-15 -39L-9 -44 9 -44 16 -36 0 -29Z'],
 [4,-11,'M-31 -7Q-45 -39 -6 -54Q14 -62 42 -36Q-1 -46 9 -17Z','M-33 -20Q-30 -67 25 -47Q-16 -53 -33 -20Z','M-26 -21Q-22 -46 10 -43L-6 -34 -18 -18Z'],
 [5,-12,'M-26 -6L-42 -37 -14 -56 18 -55 31 -41 3 -46 -7 -35 9 -20Z','M-42 -37L-14 -56 18 -55 31 -41 8 -51 -12 -47 -33 -31Z','M-29 -26L-13 -41 -19 -29 -10 -17Z'],
 [2,60,'M-25 11L-32 -24 -16 -54 5 -59 27 -45 9 -44 15 -28 33 -17 8 -16Z','M-32 -24L-16 -54 5 -59 27 -45 2 -50 -10 -46 -25 -21Z','M-23 -18L-8 -43 3 -41 -9 -19 13 -22 -8 -10Z']
];
function plate(i,c){
 const [n,angle,blade,facet,accent]=cutters[i];
 const art=p(blade,c.ti,ink,2.2)+p(facet,c.rim,edge,1.1)+p(accent,c.color,hard,1.9);
 return deck(10,p(circ(33),c.black,ink,3)+repeat(n,p(blade,c.wall,hard,4),angle))+
   deck(5,repeat(n,p(blade,c.wall,ink,3),angle))+
   deck(0,repeat(n,art,angle)+p(ring(34,14),c.black,hard,2))+
   deck(-3,p(ring(32,15),c.wall,edge)+p(ring(26,15),hard)+p(ring(24,16),c.color,c.deep,1)+bolt(28,n===9?3:n===2?4:n,angle+12))+
   deck(-6,p(ring(19,13),c.ti,edge,1));
}
function core(i,c){
 const count=[4,3,6,8,4,3][i],start=[10,-13,0,16,44,28][i];
 const lobes=['M-18 -26L-19 -47 -12 -51 12 -51 19 -47 18 -26Z',
 'M-22 -17L-28 -41 -6 -56 25 -45 12 -40 16 -18Z',
 'M-17 -20L-22 -43 -12 -50 12 -50 22 -43 17 -20Z',
 'M-10 -21L-14 -50 13 -50 12 -23Z',
 'M-10 -21L-21 -34 -8 -50 13 -51 29 -34 15 -29 6 -18Z',
 'M-26 -15L-34 -33Q0 -72 34 -33L26 -15Z'];
 const lob=lobes[i],n=i===3?10:14;
 let top=repeat(count,p(lob,c.ti,hard,2)+p(`M-${n} -40L-6 -47 8 -46 ${n} -35 -8 -31Z`,c.color,ink,1.5),start);
 if(i===3)top+=repeat(8,p('M-6 -38h13M-6 -43h13','none',c.lit,2),start);
 if(i===4)top+=repeat(4,p('M5 -33L19 -38 5 -44','none',c.lit,3),start);
 const hub=['M-11 -15h22v7h8V8h-8v7h-22v-7h-8V-8h8Z','M0 -20L18 13H-18Z','M-18 0L-10 -16H10L18 0 10 16H-10Z',circ(15),'M-15 -15H15V15H-15Z',circ(18)][i];
 return deck(15,p(circ(42),c.black,hard,2))+
   deck(8,p(circ(44),c.tone,ink,2))+
   deck(5,p(circ(46),c.wall,hard,2)+repeat(count,p(lob,c.black,hard,3),start))+
   deck(-7,p(circ(46),c.black,gray,2)+top)+
   deck(-10,p(circ(36),c.wall,hard,1.5)+p(circ(30),c.color,c.deep,2)+bolt(33,i===3?4:count,start))+
   deck(-16,p(circ(24),c.rim,gray)+p(hub,c.black,hard,2)+p(circ(7),c.color,ink,1));
}
// A true hollow cylinder with a recessed inner wall, viewed from above.
function hoop(y,r,h,height,wall,face,border=gray,x=0){
 const v=.6,ry=r*v,hy=h*v;
 const side=`M-${r} ${y}v${height}a${r} ${ry} 0 0 0 ${r*2} 0v-${height}a${r} ${ry} 0 0 1 -${r*2} 0Z`;
 const inner=`M${x-h} ${y}a${h} ${hy} 0 0 1 ${h*2} 0v${height}a${h} ${hy} 0 0 0 -${h*2} 0Z`;
 return p(inner,wall,hard,1.2)+p(side,wall,hard,1.2)+deck(y,p(ring(r,h,x),face,border,1.9),v);
}
function weight(i,c){
 let a='';
 if(i===0){
   a=hoop(-5,52,30,17,c.wall,c.ti)+deck(-5,p(ring(46,40),c.black)+p(ring(38,35),c.rim)+bolt(43,6,15),.6);
 }else if(i===1){
   const outer=hoop(-4,55,46,10,c.wall,c.rim);
   const strut='M-8 -18L-15 -46 0 -49 5 -19Z';
   a=outer+deck(1,repeat(6,p(strut,c.black,hard),12),.6)+deck(-5,repeat(6,p(strut,c.color,ink),12),.6)+hoop(-7,27,17,11,c.wall,c.ti,edge);
 }else if(i===2){
   a=hoop(6,54,27,12,c.wall,c.ti)+hoop(-4,52,26,12,c.tone,c.ti)+hoop(-13,55,25,12,c.wall,c.ti)+deck(-13,p(ring(47,42),ink)+p(ring(33,29),c.color)+bolt(44,8,12),.6);
 }else if(i===3){
   a=hoop(-7,53,23,17,c.wall,c.ti,gray,-14)+deck(-7,p('M10 -37A42 42 0 0 1 10 37L9 24A31 31 0 0 0 9 -24Z',c.color,ink,2)+g('translate(-14 0)',p(ring(27,23),c.rim,gray))+p(circ(5,32),hard),.6);
 }else if(i===4){
   a=hoop(-4,56,19,11,c.wall,c.ti)+deck(-4,p(ring(51,44),c.color,ink)+p(ring(35,32),gray)+bolt(38,6),.6)+hoop(-10,26,18,7,c.black,c.rim);
 }else{
   a=hoop(-9,53,27,19,c.black,c.black)+deck(-9,repeat(15,p('M-5 -52L1 -41 4 -41 -1 -52Z',gray))+p(ring(41,34),c.color)+p(ring(34,27),c.ti),.6);
 }
 return a;
}
function bit(i,c){
 function cylinder(y,r,h,wall,face,r2=r){
   return p(`M-${r} ${y}L-${r2} ${y+h}a${r2} ${r2*.28} 0 0 0 ${r2*2} 0L${r} ${y}Z`,wall,hard,1.8)+oval(0,y,r,.28*r,face,gray,1.4);
 }
 const shaft=[34,24,27,32,28,31][i];
 let nose='';
 if(i===0)nose=cylinder(24,18,14,c.black,c.ti)+cylinder(19,23,10,c.tone,ink)+cylinder(8,31,10,c.wall,c.ti,25);
 if(i===1)nose=cylinder(15,16,32,c.wall,c.rim,2)+cylinder(9,19,11,c.black,c.ti,15)+cylinder(6,23,8,c.tone,c.color);
 if(i===2)nose=oval(0,19,23,23,c.orb,ink,2)+cylinder(12,29,8,c.black,c.ti,26)+cylinder(5,43,9,c.tone,c.rim);
 if(i===3)nose=cylinder(18,29,15,c.black,ink,32)+p('M-25 22v15M-14 25v16M-2 25v16M12 24v17M24 21v15','none',gray,3)+cylinder(7,24,14,c.tone,c.ti,32);
 if(i===4)nose=cylinder(6,21,35,c.wall,ink,7)+[26,18,10].map((y,j)=>g(`translate(0 ${y}) rotate(-14)`,cylinder(0,17+j*6,6,c.tone,c.rim))).join('');
 if(i===5)nose=cylinder(29,17,10,c.wall,ink,14)+cylinder(25,29,7,c.tone,c.rim)+cylinder(6,14,19,c.black,c.rim)+cylinder(4,39,7,c.tone,c.rim);
 const ribs=Array.from({length:6},(_,j)=>{
   const x=(j/5*1.72-.86),t=-19+shaft*.28*Math.sqrt(1-x*x);
   return p(`M${shaft*x-2.7} ${t}h5.4v22h-5.4Z`,c.ti,hard,1.3);
 }).join('');
 return g('rotate(13)',nose+cylinder(-17,shaft,25,c.black,c.rim)+ribs+cylinder(-24,shaft+1,8,c.tone,c.color)+cylinder(-36,20,13,c.wall,c.rim)+oval(0,-36,12,3.8,ink,edge));
}
const makers={plate,core,weight,bit};
export function partIcon(key,index){
 const c=paints('spinPart'+(++serial)+'-',index);
 const art=makers[key](index,c);
 return '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 128 108" fill="none" stroke-linejoin="round"><defs>'+c.defs+'</defs>'+g('translate(64 53)',art)+'</svg>';
}
