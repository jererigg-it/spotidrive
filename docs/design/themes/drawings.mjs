// Reference only: the source of the pictures in this folder, with every colour, size and path.
// It isn't part of either app, and it can't be run from here. See ../../superpowers/specs/2026-12-29-themes-design.md
import fs from 'fs';
const W=412,H=915;
const FONTS={
 road:'https://fonts.googleapis.com/css2?family=Lexend:wght@400;600;800&display=swap',
 sign:'https://fonts.googleapis.com/css2?family=Overpass:wght@600;700;900&display=swap',
 tape:'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,500..900&family=Kalam:wght@700&display=swap'};
const FAM={road:"Lexend, Roboto, system-ui, sans-serif",sign:"Overpass, 'Arial Narrow', Arial, sans-serif",tape:"Archivo, Roboto, system-ui, sans-serif"};
const SYS="Roboto, system-ui, sans-serif";
const PIC={
drive:"M4 12l2-5.4A2 2 0 0 1 7.9 5.3h8.2A2 2 0 0 1 18 6.6L20 12v4H4v-4ZM4 12h16M4 16v2.6h3V16M17 16v2.6h3V16M7 14h1.4M15.6 14H17",
walk:"M13.4 5.6a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8ZM12 8.4l-1.6 5.8 3 3 1 4.3M10.4 14.2 7.8 21.4M12 8.4l-3.8 2-.9 3.4M12 8.4l2.4 3.4 3.2 1",
bicycle:"M5.5 19.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM18.5 19.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM5.5 16 9 9h6l3.5 7M9 9l3.4 7H5.5M12.4 16 15 9l-.9-2.6h2.6M7.4 9H10",
transit:"M6 4h12a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 16V5.5A1.5 1.5 0 0 1 6 4ZM4.5 12h15M12 4v8M7 17.5V20M17 17.5V20M7.5 14.8h1M15.5 14.8h1",
star:"M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1L3.2 9.6l6.1-.8Z"};
const cover=(n,s)=>{const a=[
 `<rect width="48" height="48" fill="#F3B6C8"/><circle cx="33" cy="16" r="10" fill="#E8442E"/><path d="M0 48 20 22l12 14 6-6 10 18Z" fill="#40233F"/>`,
 `<rect width="48" height="48" fill="#F6E27A"/><rect x="9" y="9" width="30" height="30" fill="#2C6FB3"/><path d="M24 9v30M9 24h30" stroke="#F6E27A" stroke-width="3"/>`,
 `<rect width="48" height="48" fill="#2A7F86"/><path d="M0 34c12-10 24 8 48-8v22H0Z" fill="#F4EDE2"/><circle cx="14" cy="14" r="6" fill="#F4EDE2"/>`,
 `<rect width="48" height="48" fill="#F4EDE2"/><path d="M8 48V22a16 16 0 0 1 32 0v26Z" fill="#E8762E"/><path d="M17 48V26a7 7 0 0 1 14 0v22Z" fill="#40233F"/>`,
 `<rect width="48" height="48" fill="#5A4FB0"/><path d="M0 0h24v24H0zM24 24h24v24H24z" fill="#F3B6C8"/>`][n];
 return `<svg aria-hidden="true" viewBox="0 0 48 48" width="${s}" height="${s}" style="flex: none; border-radius: 4px; display: block">${a}</svg>`};
const icon=(d,s,extra='')=>`<svg aria-hidden="true" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex: none; display: block" ${extra}><path d="${d}"/></svg>`;
const gear=icon("M4 7h9M17 7h3M4 17h3M11 17h9M15 9.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8ZM9 19.4a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8Z",26);

// ---- shared logic, copied into the artboards that need it
const SONGS=`const SONGS = [
  { id: 'good', name: 'Good Directions', artist: 'The Overpass', s: 218 },
  { id: 'left', name: 'Left at the Lights', artist: 'Paper Saints', s: 204 },
  { id: 'window', name: 'Window Seat', artist: 'Mona Vale', s: 242 },
  { id: 'slow', name: 'Slow Lane', artist: 'Cardigan Club', s: 171 },
  { id: 'blocks', name: 'Two More Blocks', artist: 'Neon Garage', s: 189 },
  { id: 'porch', name: 'Porch Light', artist: 'Juno Hale', s: 256 },
];
const clock = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');`;
const MODES=`const MODES = [
  ['drive', 'Drive', '${PIC.drive}'],
  ['walk', 'Walk', '${PIC.walk}'],
  ['bicycle', 'Cycle', '${PIC.bicycle}'],
  ['transit', 'Transit', '${PIC.transit}'],
];`;
const RIBBON=`// Turns a curve into a road that narrows with distance; a stretch of it is one song.
function road(curves, near, far) {
  const pts = [];
  curves.forEach((c, k) => { for (let i = k ? 1 : 0; i <= 60; i++) { const t = i / 60, u = 1 - t;
    const f = (a) => u*u*u*c[a] + 3*u*u*t*c[a+2] + 3*u*t*t*c[a+4] + t*t*t*c[a+6];
    pts.push([f(0), f(1)]); } });
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i-1] + Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]));
  const total = len[len.length - 1];
  const at = (f) => { const d = Math.max(0, Math.min(1, f)) * total; let i = 1; while (i < len.length - 1 && len[i] < d) i++;
    const r = (d - len[i-1]) / (len[i] - len[i-1] || 1), a = pts[i-1], b = pts[i], h = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1;
    return { x: a[0]+(b[0]-a[0])*r, y: a[1]+(b[1]-a[1])*r, nx: -(b[1]-a[1])/h, ny: (b[0]-a[0])/h }; };
  const strip = (from, to, part) => { if (to - from < 0.002) return ''; const l = [], r = [], n = Math.max(3, Math.ceil((to-from)*90));
    for (let i = 0; i <= n; i++) { const f = from + (to-from)*i/n, p = at(f), w = (near + (far-near)*f) * part / 2;
      l.push((p.x+p.nx*w).toFixed(1)+' '+(p.y+p.ny*w).toFixed(1)); r.unshift((p.x-p.nx*w).toFixed(1)+' '+(p.y-p.ny*w).toFixed(1)); }
    return 'M' + l.join('L') + 'L' + r.join('L') + 'Z'; };
  const dashes = (from, to, n) => { let d = ''; for (let i = 0; i < n; i++) { const a = from + (to-from)*(i+0.25)/n; d += strip(a, a + (to-from)*0.5/n, 0.09); } return d; };
  return { at, strip, dashes };
}`;
const page=({file,title,kind,body,js='',vals='return {};',state='',props={},css='',root='',w=W,h=H})=>{
 const dp=JSON.stringify({...props,$preview:{width:w,height:h}}).replace(/&/g,'&amp;').replace(/'/g,'&#39;');
 fs.writeFileSync('project/'+file+'.dc.html',`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="${FONTS[kind]}">
<style>
body{margin:0}
${css}
</style>
</helmet>
<div style="position: relative; width: ${w}px; height: ${h}px; box-sizing: border-box; overflow: hidden; font-family: ${FAM[kind]}; ${root}">
${body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='${dp}'>
${js}
class Component extends DCLogic {
${state}
renderVals() {
${vals}
}
}
</script>
</body>
</html>
`)};

/* ================= ROAD ================= */
const INK='#331538',SUN='#FFD02E',PEACH='#FFC9A6',CORAL='#F4573E';
// low-poly trees and a house, drawn once
const tree=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-2.5 0h5v9h-5z" fill="#5B2145"/><path d="M0-34 -13 1H0Z" fill="#2C8C7E"/><path d="M0-34 13 1H0Z" fill="#1C6A66"/></g>`;
const rock=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-14 6-7-6 3-9 6 6Z" fill="#FF8A66"/><path d="M3-9 13-1 16 6H6Z" fill="#B93A35"/></g>`;
const tower=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 0h30v6h-30z" fill="#B93A35" opacity=".5"/><path d="M-5-58h5V0h-8z" fill="#FFF3E8"/><path d="M0-58h5L8 0H0z" fill="#D9B3B5"/><path d="M-15-72h15v14h-11z" fill="#FFF3E8"/><path d="M0-72h15l-4 14H0z" fill="#D9B3B5"/><path d="M-13-69h26v4h-26z" fill="${SUN}"/><path d="M-9-78h18l5 6h-28z" fill="#E8442E"/><path d="M-1-92h2v14h-2z" fill="${INK}"/></g>`;
const car=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="20" rx="36" ry="7" fill="#1D0B20" opacity=".45"/><path d="M-29 13h12v9h-12zM17 13h12v9H17z" fill="#1D0B20"/><path d="M-20-25h40l8 20H-28z" fill="#0E6F78"/><path d="M-16.500-21h33l5.500 14H-22z" fill="#BFEDEA"/><path d="M2-21h14.500l5.500 14H-4z" fill="#8CD3D2"/><path d="M-20-25h40l-3-5h-34z" fill="#3CC4C0"/><path d="M-31-6h62l2 9v13h-66V3z" fill="#1FA6A6"/><path d="M0-6h31l2 9v13H0z" fill="#17898C"/><path d="M-32-1h12v7h-12zM20-1h12v7H20z" fill="#FF3B2F"/><path d="M-9 4H9v6H-9z" fill="#FFF3E8"/><path d="M-33 11h66v5h-66z" fill="#0E5C64"/></g>`;
const hills=(o)=>`<path d="M0 ${o+40} 60 ${o} 128 ${o+34} 205 ${o-14} 290 ${o+30} 350 ${o+4} 412 ${o+38}V915H0Z" fill="{{c.far}}"/><path d="M60 ${o} 128 ${o+34} 96 ${o+60}ZM205 ${o-14} 290 ${o+30} 232 ${o+62}ZM350 ${o+4} 412 ${o+38} 372 ${o+64}Z" fill="{{c.farShade}}"/>
<path d="M0 ${o+72} 84 ${o+42} 176 ${o+84} 262 ${o+50} 412 ${o+88}V915H0Z" fill="{{c.mid}}"/><path d="M84 ${o+42} 176 ${o+84} 118 ${o+122}ZM262 ${o+50} 412 ${o+88} 318 ${o+120}Z" fill="{{c.midShade}}"/>
<path d="M0 ${o+118} 150 ${o+104} 412 ${o+126}V915H0Z" fill="{{c.land}}"/>`;
const facets=`<path d="M0 480 74 430 30 580ZM412 470 344 560 412 610ZM210 640 300 610 262 700ZM0 640 60 610 48 720 0 730Z" fill="{{c.landShade}}"/><path d="M250 420 330 396 300 452ZM150 520 214 494 206 560Z" fill="{{c.landLight}}"/>`;
const PAL=`const DAY = { sky: '${PEACH}', far: '#FF9F7E', farShade: '#F78568', mid: '#FF7B5C', midShade: '#EC6248', land: '${CORAL}', landShade: '#DB4333', landLight: '#FF7559', road: '${INK}', ink: '${INK}', soft: '#6E3344', now: '#FFFFFF', next: '#FFB3C4', dash: '#8A5E8C', panel: '${INK}', glow: 0 };
const NIGHT = { sky: '#170C1F', far: '#2C1734', farShade: '#24122B', mid: '#381C3C', midShade: '#2E1633', land: '#43203F', landShade: '#381A36', landLight: '#522A4C', road: '#0D0611', ink: '#FFF1E6', soft: '#D9B9C6', now: '#FFFFFF', next: '#FF9DB4', dash: '#75527A', panel: '#0D0611', glow: 0.5 };`;
const btn=(href,t,bg,fg,h=64)=>`<a href="${href}.dc.html" style="display: flex; align-items: center; justify-content: center; height: ${h}px; border-radius: 20px; background: ${bg}; color: ${fg}; font-size: 20px; font-weight: 800; text-decoration: none">${t}</a>`;


const road=new Function(RIBBON+';return road')();
const DAY=new Function(PAL+';return DAY')(),NIGHT=new Function(PAL+';return NIGHT')();
const paint=(svg,p)=>svg.replace(/\{\{c\.(\w+)\}\}/g,(_,k)=>p[k]);
const HAND='Kalam, cursive';
const B='#2B57B0',BD='#1E4190',OR='#FF6A21',SI='#DDE1E6',PAPER='#F5F6F7',PEN='#1B2A6B';
const reel=(x,r,spin)=>`<g transform="translate(${x} 128)"><circle r="${r}" fill="#4A2C22"/><circle r="${r-3}" fill="none" stroke="#5E3A2D" stroke-width="1.500"/><circle r="${(r+16)/2}" fill="none" stroke="#5E3A2D" stroke-width="1"/><g class="${spin?'spin':''}"><circle r="17" fill="#FFFFFF"/><circle r="10" fill="#1C1E24"/><path d="M-2.500-13h5v6h-5zM-2.500 7h5v6h-5zM7-2.500h6v5H7zM-13-2.500h6v5h-6z" fill="#FFFFFF"/></g></g>`;
const cassette=(l,r,spin,label,side)=>`<div style="position: relative; width: 364px; height: 232px"><svg aria-hidden="true" viewBox="0 0 364 232" width="364" height="232" style="position: absolute; inset: 0; display: block">
<rect x="0" y="6" width="364" height="226" rx="16" fill="#142E68" opacity=".6"/><rect width="364" height="226" rx="16" fill="#23262E"/><path d="M16 0h332a16 16 0 0 1 16 16v4a16 16 0 0 0-16-16H16A16 16 0 0 0 0 20v-4A16 16 0 0 1 16 0Z" fill="#4A4F5C"/>
<rect x="18" y="18" width="328" height="164" rx="10" fill="${PAPER}"/><path d="M18 84h328v14H18z" fill="${OR}"/><path d="M18 98h328v8H18z" fill="#FFB08A"/><path d="M18 158h328v14a10 10 0 0 1-10 10H28a10 10 0 0 1-10-10z" fill="${SI}"/>
<rect x="66" y="92" width="232" height="72" rx="36" fill="#23262E"/><clipPath id="w${side}"><rect x="70" y="96" width="224" height="64" rx="32"/></clipPath><g clip-path="url(#w${side})"><rect x="70" y="96" width="224" height="64" fill="#565B68"/>${reel(118,l,spin)}${reel(246,r,spin)}</g>
<path d="M78 226l12-36h184l12 36z" fill="#30343E"/><circle cx="118" cy="210" r="6" fill="#14161B"/><circle cx="246" cy="210" r="6" fill="#14161B"/><circle cx="16" cy="210" r="4.500" fill="#5B606D"/><circle cx="348" cy="210" r="4.500" fill="#5B606D"/></svg>
${label}</div>`;
const spinCss=`@keyframes spin{to{transform:rotate(-360deg)}}.spin{animation:spin 5s linear infinite}@media (prefers-reduced-motion: reduce){.spin{animation:none}}`;

/* ============ the two themes: colours, lettering, corners and pictures only ============ */
const full=(inner,shift=0)=>`<svg aria-hidden="true" viewBox="0 0 412 915" width="412" height="915" style="position: absolute; inset: 0"><g transform="translate(0 ${shift})">${inner}</g></svg>`;
const strip=(inner)=>`<svg aria-hidden="true" viewBox="0 0 412 290" width="412" height="290" style="position: absolute; top: 146px; left: 0">${inner}</svg>`;
const lab=(l,t,name,sub,c)=>`<div style="position: absolute; left: ${l}px; top: ${t}px; padding: 7px 13px 8px; border-radius: 14px; background: ${c}; color: ${INK}; font-family: ${SYS}; white-space: nowrap"><div style="font-size: 17px; font-weight: 700; line-height: 1.2">${name}</div><div style="font-size: 14px; line-height: 1.25">${sub}</div></div>`;
const emptyRoad=()=>{const r=road([[206,800,206,740,206,690,206,650],[206,650,206,575,292,600,292,545],[292,545,292,490,126,522,150,462],[150,462,166,430,214,436,210,418]],98,12);
 return paint(`${hills(300)}${facets}<path d="${r.strip(0,1,1)}" fill="${INK}"/><path d="${r.dashes(0,1,13)}" fill="{{c.dash}}"/>${tower(212,418,.62)}${tree(58,500,1)}${tree(84,512,.8)}${tree(346,470,.85)}${tree(372,482,1.05)}${tree(40,668,1.5)}${rock(352,640,1.3)}${rock(110,604,1)}${car(206,672,1.04)}`,DAY)};
const roadBand=(marks)=>{const c=[[-24,206,60,206,70,70,150,70],[150,70,236,70,196,196,282,196],[282,196,356,196,330,92,366,74]],r=road(c,50,20);
 return strip(paint(`<path d="M0 50 70 16 150 44 236 6 330 40 412 14V290H0Z" fill="{{c.far}}"/><path d="M70 16 150 44 108 74ZM236 6 330 40 268 72Z" fill="{{c.farShade}}"/><path d="M0 92 120 70 260 98 412 72V290H0Z" fill="{{c.land}}"/><path d="M120 70 260 98 176 134ZM0 150 50 128 30 190ZM330 150 412 120V200Z" fill="{{c.landShade}}"/><path d="${r.strip(0,1,1)}" fill="${INK}"/>${marks(r)}${tower(367,82,.8)}${tree(226,92,.8)}${tree(248,98,.6)}${tree(108,196,.95)}${rock(180,212,.8)}`,DAY))};
const roadDrive=(p)=>{const r=road([[206,800,206,740,206,690,206,650],[206,650,206,570,306,598,306,524],[306,524,306,450,80,496,92,400],[92,400,104,336,262,372,264,306]],86,24);
 let f0=0;while(r.at(f0).y>646)f0+=.002;const at=s=>f0+s/1080*(1-f0);
 return full(paint(`${hills(232)}${facets}<path d="${r.strip(0,1,1)}" fill="{{c.road}}"/><path d="${r.strip(f0,at(130),.74)}" fill="{{c.now}}"/><path d="${r.strip(at(130)+.006,at(301),.74)}" fill="{{c.next}}"/><path d="${r.dashes(at(301),at(635),7)}" fill="{{c.dash}}"/><path d="${r.strip(at(635),at(824)-.003,.74)+r.strip(at(824)+.003,1,.74)}" fill="${SUN}"/>${p.glow?`<defs><radialGradient id="lamp"><stop offset="0" stop-color="${SUN}"/><stop offset="1" stop-color="${SUN}" stop-opacity="0"/></radialGradient></defs><circle cx="266" cy="244" r="96" fill="url(#lamp)" opacity=".5"/>`:''}${tower(266,308,.95)}${tree(44,376,.7)}${tree(28,392,.9)}${tree(388,300,.6)}${rock(52,478,1.1)}${tree(34,610,1.4)}${rock(376,640,1.1)}<g class="move">${car(206,664,.92)}</g>`,p))+lab(98,526,'Slow Lane','next','#FFD9E1')+lab(216,404,'Still choosing','5 min','#F1DFF0')+lab(272,330,'Porch Light','last song',SUN)};
const roadHere=()=>{const r=road([[206,830,206,720,206,620,206,512]],150,74);
 return full(paint(`${hills(190)}${facets}<path d="M96 500 206 474 320 500 330 540 206 566 84 540Z" fill="{{c.landShade}}"/><path d="${r.strip(0,1,1)}" fill="${INK}"/><path d="${r.strip(0,.985,.8)}" fill="${SUN}"/>${tower(206,514,2.5)}${tree(58,440,1.3)}${tree(92,456,1)}${tree(356,560,1.7)}${tree(322,444,.9)}${rock(62,612,1.4)}<g class="move">${car(206,600,1.4)}</g>`,DAY))};
const cas=(y,l,r,spin,o={})=>`<div style="position: absolute; left: 24px; top: ${y}px">${cassette(l,r,spin,`<div style="position: absolute; left: 34px; top: 30px; color: ${PEN}; font: 700 36px ${HAND}; line-height: 1.3; white-space: nowrap">Calgary Tower</div>`,'c').replaceAll(PAPER,o.paper||PAPER)}</div>`;
// the cassette door it sits behind
const door=(y,h)=>full(`<rect x="8" y="${y}" width="396" height="${h}" rx="26" fill="#17336F"/><rect x="8" y="${y}" width="396" height="${h-7}" rx="26" fill="${BD}"/><rect x="16" y="${y+8}" width="380" height="${h-23}" rx="20" fill="#152E66"/><path d="M120 ${y+h-40}h172" stroke="${BD}" stroke-width="7" stroke-linecap="round"/><path d="M150 ${y+22}h112" stroke="${BD}" stroke-width="5" stroke-linecap="round"/>`);
const bigReel=(x,r)=>`<circle cx="${x}" cy="92" r="${r}" fill="#4A2C22"/>${[.86,.7,.55].map(k=>r*k>30?`<circle cx="${x}" cy="92" r="${(r*k).toFixed(1)}" fill="none" stroke="#63402F" stroke-width="1.500"/>`:'').join('')}<circle cx="${x}" cy="92" r="26" fill="#FFFFFF"/><circle cx="${x}" cy="92" r="15" fill="#1C1E24"/><g transform="translate(${x} 92)" fill="#FFFFFF"><path d="M-4-20h8v10h-8zM-4 10h8v10h-8zM10-4h10v8H10zM-20-4h10v8h-10z"/></g>`;
const tapeBand=(marks)=>strip(`<rect x="24" y="4" width="364" height="214" rx="20" fill="#152E66"/><path d="M44 116 40 176M341 92 373 180" stroke="#4A2C22" stroke-width="5"/>${bigReel(108,72)}${bigReel(312,30)}<rect x="40" y="172" width="332" height="34" rx="4" fill="#23262E"/>${marks}<circle cx="42" cy="189" r="13" fill="${SI}"/><circle cx="42" cy="189" r="5" fill="#23262E"/><circle cx="370" cy="189" r="13" fill="${SI}"/><circle cx="370" cy="189" r="5" fill="#23262E"/>`);
const jcard=(bg,ink,dim,line)=>`<div style="position: absolute; left: 24px; right: 24px; top: 448px; background: ${bg}; border-radius: 6px; color: ${ink}; padding-bottom: 10px; overflow: hidden"><div style="height: 14px; background: ${OR}"></div>${[['Slow Lane','next',ink],['Still choosing','5 min',dim],['Porch Light','last song',ink]].map(([a,b,c])=>`<div style="display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid ${line}; padding: 10px 16px 0; color: ${c}"><span style="font: 700 27px ${HAND}; line-height: 1.4; white-space: nowrap">${a}</span><span style="font-size: 17px; font-weight: 700">${b}</span></div>`).join('')}</div>`;

const ROAD={id:'Road',kind:'road',name:'Road',f:'Lexend, Roboto, sans-serif',hw:800,k:1,hx:'letter-spacing: -0.03em',big:104,r:20,
 bg:PEACH,ink:INK,soft:'#6E3344',field:'#FFFFFF',fieldInk:INK,chip:'#FFE3D0',on:INK,onInk:'#FFFFFF',panel:INK,panelInk:'#FFFFFF',panelSoft:'#E7CFE0',cta:SUN,ctaInk:INK,alt:'#5A3560',altInk:'#FFFFFF',sheet:'#FFF6EF',sheetInk:INK,sheetSoft:'#6E3344',line:'#FFE0CC',tint:'#FFE0CC',star:'#FFC400',starLine:'#8A5A00',done:'#0E6F6A',
 css:`@keyframes hum{50%{transform:translateY(-1.5px)}}.move{animation:hum .5s ease-in-out infinite}@media (prefers-reduced-motion: reduce){.move{animation:none}}`,
 where:()=>full(emptyRoad()),maps:()=>full(emptyRoad(),-72),lists:()=>roadBand(r=>`<path d="${r.dashes(.04,1,16)}" fill="#8A5E8C"/>`),
 music:()=>roadBand(()=>`<path d="{{fill}}" fill="#FFB3C4"/><path d="{{dash}}" fill="${INK}"/><path d="{{favs}}" fill="${SUN}"/>`),
 drive:()=>roadDrive(DAY),here:roadHere,
 js:RIBBON,vals:`const r = road([[-24, 206, 60, 206, 70, 70, 150, 70], [150, 70, 236, 70, 196, 196, 282, 196], [282, 196, 356, 196, 330, 92, 366, 74]], 50, 20), f0 = 0.05;
const bits = fav.map((s) => { const a = f0 + from / trip * (1 - f0); from += s.s; return r.strip(a + 0.006, f0 + from / trip * (1 - f0), 0.74); });
const pic = { fill: r.strip(f0, f0 + rest / trip * (1 - f0) - 0.004, 0.74), dash: r.dashes(f0, f0 + rest / trip * (1 - f0), 11), favs: bits.join('') };`};
const TAPE={id:'Tape',kind:'tape',name:'Tape',f:'Archivo, Roboto, sans-serif',hw:900,k:.8,hx:'font-stretch: 125%; letter-spacing: -0.03em',big:92,r:12,
 bg:B,ink:'#FFFFFF',soft:'#D5E0F8',field:'#FFFFFF',fieldInk:PEN,chip:SI,on:OR,onInk:'#1C1E24',chipInk:'#1C1E24',panel:'#142A5C',panelInk:'#FFFFFF',panelSoft:'#D5E0F8',cta:OR,ctaInk:'#1C1E24',alt:SI,altInk:'#1C1E24',sheet:PAPER,sheetInk:'#16224F',sheetSoft:'#4B5570',line:'#D3D9E8',tint:'#DDE3F0',segOn:BD,star:OR,starLine:'#B8430B',done:'#0F6B4F',
 css:spinCss,
 where:()=>door(330,366)+cas(388,44,18,false),maps:()=>door(196,420)+cas(282,44,18,false),lists:()=>tapeBand(`<path d="M46 177h320v24H46z" fill="#6A4637"/>`),
 music:()=>tapeBand(`<path d="{{fill}}" fill="#8A5A45"/><path d="{{favs}}" fill="${OR}"/>`),
 drive:()=>cas(200,36.3,28.6,true)+jcard(PAPER,PEN,'#4B5570','#C5CCE0'),here:()=>door(196,420)+cas(282,18,43.4,true),
 js:'',vals:`const x = (s) => 56 + s / trip * 300, box = (a, b) => 'M' + x(a).toFixed(1) + ' 177H' + x(b).toFixed(1) + 'V201H' + x(a).toFixed(1) + 'Z';
const bits = fav.map((s) => { const a = from; from += s.s; return box(a + 9, from); });
const pic = { fill: box(0, rest), dash: '', favs: bits.join('') };`};
const night=(T,o)=>({...T,...o});
const ROADN=night(ROAD,{bg:NIGHT.sky,ink:NIGHT.ink,soft:NIGHT.soft,panel:NIGHT.panel,drive:()=>roadDrive(NIGHT)});
const TAPEN=night(TAPE,{bg:'#0C1630',ink:'#EEF2FC',soft:'#AFC0E6',panel:'#050A18',alt:'#2A3A66',altInk:'#FFFFFF',drive:()=>cas(200,36.3,28.6,true,{paper:'#AEB6C6'})+jcard('#1A2849','#E3EAFB','#AFC0E6','#33456F')});

/* ============ one layout for both ============ */
const h1=(T,t,s)=>`<h1 style="margin: 0; font-size: ${Math.round(s*T.k)}px; line-height: 1; font-weight: ${T.hw}; ${T.hx}; white-space: nowrap; color: ${T.ink}">${t}</h1>`;
const sq=(T,href,label,ic)=>`<a href="${href}.dc.html" aria-label="${label}" style="width: 48px; height: 48px; flex: none; border-radius: ${Math.min(16,T.r)}px; background: ${T.chip}; color: ${T.chipInk||T.ink}; display: grid; place-items: center">${ic}</a>`;
const back=icon('M14.5 5 7.5 12l7 7',28);
const link=(T,href,t,o={})=>`<a href="${href}.dc.html" style="display: flex; align-items: center; justify-content: center; height: ${o.h||64}px; border-radius: ${T.r}px; background: ${o.alt?T.alt:T.cta}; color: ${o.alt?T.altInk:T.ctaInk}; font-size: ${o.fs||20}px; font-weight: 800; text-decoration: none; text-align: center">${t}</a>`;
const panel=(T,h,inner)=>`<div style="position: absolute; left: 0; right: 0; bottom: 0; height: ${h}px; box-sizing: border-box; padding: 20px 24px 24px; background: ${T.panel}; color: ${T.panelInk}; border-radius: ${T.r+12}px ${T.r+12}px 0 0; display: flex; flex-direction: column; justify-content: space-between">${inner}</div>`;
const sheet=(T,top,inner,gap=14)=>`<div style="position: absolute; left: 0; right: 0; top: ${top}px; bottom: 0; background: ${T.sheet}; color: ${T.sheetInk}; border-radius: ${T.r+12}px ${T.r+12}px 0 0; box-sizing: border-box; padding: 20px 24px 24px; display: flex; flex-direction: column; gap: ${gap}px">${inner}</div>`;
const two=(a,b,gap=12)=>`<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: ${gap}px">${a}${b}</div>`;
const field=(T,id,label,v,bg)=>`<div style="display: flex; flex-direction: column; gap: 4px"><label for="${id}" style="font-size: 14px; font-weight: 600; color: ${T.sheetSoft}">${label}</label><input id="${id}" value="${v}" style="box-sizing: border-box; width: 100%; height: 52px; border: 0; border-radius: ${Math.min(14,T.r)}px; background: ${T.tint}; color: ${T.sheetInk}; padding: 0 16px; font: 600 17px ${T.f}"></div>`;
const now=(T,n,name,sub)=>`<div style="display: flex; align-items: center; gap: 16px">${cover(n,72)}<div style="min-width: 0; font-family: ${SYS}"><div style="font-size: 32px; font-weight: 700; line-height: 1.1; white-space: nowrap">${name}</div><div style="font-size: 22px; color: ${T.panelSoft}; line-height: 1.3; white-space: nowrap">${sub}</div></div></div>`;
const at=(top,inner)=>`<div style="position: absolute; top: ${top}px; left: 24px; right: 24px">${inner}</div>`;
const mk=(T,s,title,o)=>page({file:T.id==='Road'&&s==='Where'?'Main':T.id+s,title:`${T.name}: ${title}`,kind:T.kind,css:T.css,root:`background: ${T.bg}; color: ${T.ink}`,...o});
const home=T=>T.id==='Road'?'Main':T.id+'Where';
const mini={Road:`<svg aria-hidden="true" viewBox="0 0 160 100" width="100%" style="display: block; border-radius: 10px"><path d="M0 0h160v100H0z" fill="${PEACH}"/><path d="M0 48 30 28 66 46 104 22 160 44V100H0Z" fill="#FF9F7E"/><path d="M0 60 70 48 160 60V100H0Z" fill="${CORAL}"/><path d="M58 100C58 76 112 84 104 66 100 56 78 62 84 50L90 51C88 60 112 54 118 66 126 84 96 80 94 100Z" fill="${INK}"/><path d="M64 100C66 84 112 84 107 67 114 82 92 82 88 100Z" fill="${SUN}"/>${tower(88,52,.36)}</svg>`,
 Tape:`<svg aria-hidden="true" viewBox="0 0 160 100" width="100%" style="display: block; border-radius: 10px"><path d="M0 0h160v100H0z" fill="${B}"/><rect x="22" y="15" width="116" height="72" rx="6" fill="#23262E"/><rect x="28" y="21" width="104" height="52" rx="4" fill="${PAPER}"/><path d="M28 42h104v7H28z" fill="${OR}"/><rect x="44" y="45" width="72" height="22" rx="11" fill="#23262E"/><circle cx="60" cy="56" r="7" fill="#FFFFFF"/><circle cx="100" cy="56" r="7" fill="#FFFFFF"/><circle cx="60" cy="56" r="3" fill="#23262E"/><circle cx="100" cy="56" r="3" fill="#23262E"/><path d="M36 32h46" stroke="${PEN}" stroke-width="3" stroke-linecap="round"/></svg>`};

function build(T,N){
 const I=T.id;
 mk(T,'Where','where to',{js:MODES,state:`state = { mode: 'drive' };`,
 vals:`return { modes: MODES.map(([id, label, d]) => { const on = id === this.state.mode; return { id, label, d, on, bg: on ? '${T.on}' : '${T.chip}', fg: on ? '${T.onInk}' : '${T.chipInk||T.ink}', pick: () => this.setState({ mode: id }) }; }) };`,
 body:`${T.where()}
<div style="position: absolute; top: 44px; left: 24px; right: 24px; display: flex; flex-direction: column; gap: 16px">
<div style="display: flex; justify-content: space-between; align-items: center">${h1(T,'Where to?',60)}${sq(T,I+'Settings','Settings',gear)}</div>
<label for="to" style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%)">Place or address</label>
<input id="to" value="Calgary Tower" style="box-sizing: border-box; width: 100%; height: 72px; border: 0; border-radius: ${T.r}px; background: ${T.field}; color: ${T.fieldInk}; padding: 0 22px; font: 600 24px ${T.f}">
<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px"><sc-for list="{{modes}}" as="m" hint-placeholder-count="4"><button type="button" onClick="{{m.pick}}" aria-pressed="{{m.on}}" style="height: 76px; border: 0; border-radius: ${T.r-2}px; background: {{m.bg}}; color: {{m.fg}}; font: 600 14px ${T.f}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 0"><svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="{{m.d}}"/></svg>{{m.label}}</button></sc-for></div>
</div>
${panel(T,196,`${link(T,I+'Maps','Start in Maps',{h:72})}<p style="margin: 0; font-size: 15px; line-height: 1.45; color: ${T.panelSoft}">Let Maps share your trip when it asks. You can also share a place here straight from Google Maps.</p>`)}`});

 mk(T,'Maps','waiting for Maps',{body:`${T.maps()}
${at(44,`${h1(T,'Over to Maps',50)}<p style="margin: 12px 0 0; font-size: 18px; line-height: 1.35; font-weight: 600; color: ${T.soft}">Start navigation there, then come back.</p>`)}
${panel(T,264,`<p style="margin: 0; font-size: 16px; line-height: 1.45; color: ${T.panelSoft}">Your time can take a minute to arrive. If Maps was already navigating, end that first.</p>${link(T,I+'Playlists','Open Maps',{h:72})}${two(link(T,I+'Playlists','Choose music',{alt:1,h:56,fs:16}),link(T,home(T),'Change place',{alt:1,h:56,fs:16}))}`)}`});

 const pl=[[1,'Sunday Gravel','42 songs'],[2,'Songs for the Bridge','18 songs'],[3,'Loud and Late','67 songs'],[4,'Mum Approved','31 songs']];
 mk(T,'Playlists','pick a playlist',{body:`${T.lists()}
${at(44,`${h1(T,'28 min to fill',44)}<p style="margin: 10px 0 0; font-size: 17px; font-weight: 600; color: ${T.soft}">Calgary Tower at 5:42</p>`)}
${sheet(T,384,`<h2 style="margin: 0; font-size: 22px; font-weight: 800">Pick a playlist</h2>${field(T,'find','Name contains','')}
<div style="flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: 10px">${pl.map(([n,a,b])=>`<a href="${I}Music.dc.html" style="flex: none; display: flex; align-items: center; gap: 14px; min-height: 64px; color: ${T.sheetInk}; text-decoration: none; font-family: ${SYS}">${cover(n,60)}<span style="flex: 1; min-width: 0"><span style="display: block; font-size: 18px; font-weight: 600">${a}</span><span style="display: block; font-size: 15px; color: ${T.sheetSoft}">${b}</span></span>${icon('M9.5 5l7 7-7 7',24)}</a>`).join('')}</div>
<p style="margin: 0; font-size: 14px; color: ${T.sheetSoft}">Playlists and covers come from Spotify.</p>`)}`});

 mk(T,'Music','fill the drive',{js:SONGS+'\n'+T.js,state:`state = { how: 'shuffle', stars: ['blocks', 'porch'], ask: false, end: 'arrive' };`,
 vals:`const trip = 1680, fav = SONGS.filter((s) => this.state.stars.includes(s.id));
let from = Math.max(0, trip - fav.reduce((n, s) => n + s.s, 0)); const rest = from;
${T.vals}
const shuffled = Math.round(rest / 60), ends = { arrive: ['Finish the song, then stop', 'Whatever is playing when you arrive plays to its end.'], continue: ['Keep the music going', 'Spotify carries on with its own songs after yours.'] };
return { ...pic, shuffled, starred: 28 - shuffled, hasFav: fav.length > 0, ask: this.state.ask, open: () => this.setState({ ask: true }), close: () => this.setState({ ask: false }), ending: ends[this.state.end][0],
  ends: Object.entries(ends).map(([id, [t, d]]) => ({ t, d, on: id === this.state.end, ring: id === this.state.end ? '${T.segOn||T.on}' : '${T.line}', pick: () => this.setState({ end: id }) })),
  hows: [['shuffle', 'Shuffle'], ['order', 'In order'], ['pick', 'Pick']].map(([id, label]) => { const on = id === this.state.how; return { id, label, on, bg: on ? '${T.segOn||T.on}' : 'transparent', fg: on ? '#FFFFFF' : '${T.sheetInk}', pick: () => this.setState({ how: id }) }; }),
  songs: [...SONGS].reverse().map((s) => { const on = this.state.stars.includes(s.id); return { ...s, len: clock(s.s), on, say: 'End on ' + s.name, fill: on ? '${T.star}' : 'none', line: on ? '${T.starLine}' : '#7D7388', star: () => this.setState({ stars: on ? this.state.stars.filter((x) => x !== s.id) : [...this.state.stars, s.id] }) }; }) };`,
 body:`${T.music()}
${at(44,`${h1(T,'28 min to fill',44)}<p style="margin: 10px 0 0; font-size: 17px; font-weight: 600; color: ${T.soft}">{{shuffled}} min shuffled<sc-if value="{{hasFav}}" hint-placeholder-val="{{ true }}">, {{starred}} min of favourites</sc-if></p>`)}
${sheet(T,384,`<div style="display: flex; justify-content: space-between; align-items: center"><h2 style="margin: 0; font: 700 22px ${SYS}">Sunday Gravel</h2><a href="#" style="font-size: 15px; font-weight: 600; color: ${T.sheetInk}; padding: 12px 0">Open Spotify</a></div>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); background: ${T.tint}; border-radius: ${T.r-2}px; padding: 4px"><sc-for list="{{hows}}" as="h" hint-placeholder-count="3"><button type="button" onClick="{{h.pick}}" aria-pressed="{{h.on}}" style="height: 48px; border: 0; border-radius: ${T.r-6}px; background: {{h.bg}}; color: {{h.fg}}; font: 600 16px ${T.f}; padding: 0">{{h.label}}</button></sc-for></div>
<p style="margin: 0; font-size: 15px; color: ${T.sheetSoft}">Star the songs you want to arrive to.</p>
<div style="flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; gap: 2px"><sc-for list="{{songs}}" as="s" hint-placeholder-count="4"><div style="display: flex; align-items: center; gap: 12px; flex: none"><div style="flex: 1; min-width: 0; font-family: ${SYS}"><div style="font-size: 17px; font-weight: 600; white-space: nowrap">{{s.name}}</div><div style="font-size: 14px; color: ${T.sheetSoft}">{{s.artist}}, {{s.len}}</div></div><button type="button" onClick="{{s.star}}" aria-pressed="{{s.on}}" aria-label="{{s.say}}" style="width: 48px; height: 48px; border: 0; background: transparent; padding: 0; display: grid; place-items: center"><svg aria-hidden="true" viewBox="0 0 24 24" width="32" height="32" fill="{{s.fill}}" stroke="{{s.line}}" stroke-width="1.6" stroke-linejoin="round"><path d="${PIC.star}"/></svg></button></div></sc-for></div>
<div style="display: flex; justify-content: space-between; align-items: center; border-top: 2px solid ${T.line}; padding-top: 12px"><div><div style="font-size: 14px; color: ${T.sheetSoft}">When you arrive</div><div style="font-size: 16px; font-weight: 600">{{ending}}</div></div><button type="button" onClick="{{open}}" style="height: 48px; padding: 0 16px; border: 0; border-radius: ${T.r-6}px; background: ${T.tint}; color: ${T.sheetInk}; font: 600 15px ${T.f}">Change</button></div>
${link(T,I+'Drive','Start the music')}`)}
<sc-if value="{{ask}}" hint-placeholder-val="{{ false }}"><div style="position: absolute; inset: 0; background: rgba(16,8,24,.6)">${`<div style="position: absolute; left: 0; right: 0; bottom: 0; background: ${T.sheet}; color: ${T.sheetInk}; border-radius: ${T.r+12}px ${T.r+12}px 0 0; padding: 28px 24px 24px; display: flex; flex-direction: column; gap: 14px"><h2 style="margin: 0; font-size: ${Math.round(32*(T.k<1?.85:1))}px; font-weight: ${T.hw}; ${T.hx}">When you arrive</h2><sc-for list="{{ends}}" as="e" hint-placeholder-count="2"><button type="button" onClick="{{e.pick}}" aria-pressed="{{e.on}}" style="text-align: left; border: 3px solid {{e.ring}}; border-radius: ${T.r}px; background: transparent; color: ${T.sheetInk}; padding: 16px; font: 700 18px ${T.f}">{{e.t}}<span style="display: block; margin-top: 4px; font-size: 15px; font-weight: 400; line-height: 1.4; color: ${T.sheetSoft}">{{e.d}}</span></button></sc-for><button type="button" onClick="{{close}}" style="height: 64px; border: 0; border-radius: ${T.r}px; background: ${T.cta}; color: ${T.ctaInk}; font: 800 20px ${T.f}">Done</button></div>`}</div></sc-if>`});

 for(const [t,s] of [[T,'Drive'],[N,'Night']]) mk(t,s,s==='Drive'?'on the way':'on the way, at night',{body:`${t.drive()}
${at(40,`<h1 style="margin: 0; font-size: ${t.big}px; line-height: 0.95; font-weight: ${t.hw}; ${t.hx}; letter-spacing: -0.05em; white-space: nowrap"><a href="${I}Arrived.dc.html" style="color: inherit; text-decoration: none">18 min</a></h1><p style="margin: 8px 0 0; font-size: 22px; font-weight: 600; white-space: nowrap; color: ${t.soft}">Calgary Tower at 5:42</p>`)}
${panel(t,216,`${now(t,0,'Window Seat','Mona Vale')}${two(link(t,I+'Add','Add a song',{h:76}),link(t,I+'Playlists','Stop music',{alt:1,h:76}))}`)}`});

 mk(T,'Add','add a song',{js:`const HITS = [['Night Bus Home', 'Harbour Lights', '3:41'], ['Night Bus Home (Live)', 'Harbour Lights', '4:26'], ['Night Bus', 'Harbour Lights', '2:58']];`,state:`state = { added: [0] };`,
 vals:`return { hits: HITS.map(([name, artist, len], i) => { const on = this.state.added.includes(i); return { name, artist, len, on, say: 'Add ' + name, label: on ? 'Added' : 'Add', bg: on ? 'transparent' : '${T.segOn||T.on}', fg: on ? '${T.done}' : '#FFFFFF', add: () => this.setState({ added: on ? this.state.added : [...this.state.added, i] }) }; }) };`,
 body:`${at(44,`<div style="display: flex; align-items: center; gap: 14px">${sq(T,I+'Drive','Back to your trip',back)}${h1(T,'Add a song',44)}</div>`)}
${sheet(T,124,`${field(T,'song','Song','Night Bus')}${field(T,'artist','Artist','Harbour Lights')}<button type="button" style="height: 64px; border: 0; border-radius: ${T.r}px; background: ${T.cta}; color: ${T.ctaInk}; font: 800 20px ${T.f}">Search</button>
<h2 style="margin: 10px 0 0; font-size: 22px; font-weight: 800">Results</h2>
<sc-for list="{{hits}}" as="h" hint-placeholder-count="3"><div style="display: flex; align-items: center; gap: 14px">${cover(4,60)}<div style="flex: 1; min-width: 0; font-family: ${SYS}"><div style="font-size: 17px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{{h.name}}</div><div style="font-size: 15px; color: ${T.sheetSoft}">{{h.artist}}, {{h.len}}</div></div><button type="button" onClick="{{h.add}}" aria-label="{{h.say}}" style="flex: none; width: 76px; height: 48px; border: 0; border-radius: ${T.r-6}px; background: {{h.bg}}; color: {{h.fg}}; font: 700 16px ${T.f}; padding: 0">{{h.label}}</button></div></sc-for>
<div style="flex: 1"></div><p style="margin: 0; font-size: 16px; line-height: 1.45; color: ${T.sheetSoft}">It plays after any song that's already queued. The rest of your trip is planned around it.</p>`,16)}`});

 mk(T,'Arrived','arrived',{body:`${T.here()}
${at(44,`${h1(T,"You're here",60)}<p style="margin: 10px 0 0; font-size: 22px; font-weight: 600; color: ${T.soft}">Calgary Tower, 5:42</p>`)}
${panel(T,264,`${now(T,3,'Porch Light','Juno Hale')}<p style="margin: 0; font-size: 18px; font-weight: 600; color: ${T.panelSoft}">The music stops when this song ends.</p>${two(link(T,home(T),'Keep playing',{h:76}),link(T,home(T),'Stop now',{alt:1,h:76}))}`)}`});

 const card=(id)=>{const on=id===I;return `<a href="${id}Settings.dc.html" aria-current="${on}" style="display: block; border: 4px solid ${on?(T.segOn||T.on):T.line}; border-radius: ${T.r}px; padding: 6px 6px 0; color: ${T.sheetInk}; text-decoration: none">${mini[id]}<span style="display: flex; align-items: center; justify-content: space-between; height: 46px; padding: 0 8px; font-size: 18px; font-weight: 800">${id}${on?icon('M5 12.5l4.800 4.800L19 7.500',26):''}</span></a>`};
 const line=(a,b,act)=>`<div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 60px; border-top: 2px solid ${T.line}"><div style="min-width: 0"><div style="font-size: 17px; font-weight: 600">${a}</div>${b?`<div style="font-size: 15px; color: ${T.sheetSoft}">${b}</div>`:''}</div>${act}</div>`;
 const act=(t)=>`<button type="button" style="flex: none; height: 48px; padding: 0 16px; border: 0; border-radius: ${T.r-6}px; background: ${T.tint}; color: ${T.sheetInk}; font: 600 15px ${T.f}">${t}</button>`;
 mk(T,'Settings','settings',{state:`state = { dark: true };`,vals:`const on = this.state.dark; return { on, track: on ? '${T.segOn||T.on}' : '#8C8794', knob: on ? 'translateX(24px)' : 'none', flip: () => this.setState({ dark: !on }) };`,
 body:`${at(44,`<div style="display: flex; align-items: center; gap: 14px">${sq(T,home(T),'Back',back)}${h1(T,'Settings',44)}</div>`)}
${sheet(T,124,`<h2 style="margin: 0; font-size: 22px; font-weight: 800">Theme</h2>${two(card('Road'),card('Tape'))}
<div style="display: flex; flex-direction: column; gap: 6px; padding-top: 4px">
${line('Dark at night','Follows your phone',`<button type="button" role="switch" aria-checked="{{on}}" aria-label="Dark at night" onClick="{{flip}}" style="flex: none; width: 60px; height: 48px; border: 0; padding: 0; background: transparent"><span style="display: block; width: 60px; height: 36px; border-radius: 18px; background: {{track}}; padding: 4px; box-sizing: border-box"><span style="display: block; width: 28px; height: 28px; border-radius: 14px; background: #FFFFFF; transform: {{knob}}"></span></span></button>`)}
${line('Spotify','Connected',act('Disconnect'))}
${line('Server','Connected',act('Change'))}
${line('Signed in as Sam','',act('Sign out'))}
${line('Privacy policy','',act('Read'))}
</div>`)}`});
}
build(ROAD,ROADN);build(TAPE,TAPEN);

const old=JSON.parse(fs.readFileSync('live-canvas.json','utf8'));
const cols=[['Where','Where to'],['Maps','Waiting for Maps'],['Playlists','Pick a playlist'],['Music','Fill the drive'],['Drive','On the way'],['Night','On the way, at night'],['Add','Add a song'],['Arrived','Arrived'],['Settings','Settings']];
const boards={};
['Road','Tape'].forEach((id,k)=>cols.forEach(([s,t],i)=>{boards[(id==='Road'&&s==='Where'?'Main':id+s)+'.dc.html']={x:i*(W+80),y:k*1300,w:W,h:H,title:t,page:'themes',is_interactive:true}}));
for(const k of ['SignsWhere','SignsMusic','SignsDrive']){const b=old.boards[k+'.dc.html'];boards[k+'.dc.html']={...b,y:0,page:'signs'}}
const ttl=(y,text,page)=>({x:0,y:y-280,text,kind:'title1',maxW:4348,page});
const idx={...old,pages:[{id:'themes',name:'Road and Tape'},{id:'signs',name:'Signs'}],launch:{view:'canvas',page:'themes'},boards,order:Object.keys(boards),notes:{road:ttl(0,'Road: every song is a stretch of the drive','themes'),tape:ttl(1300,'Tape: the same screens, played on a cassette','themes'),signs:{...ttl(0,'Signs: songs listed like towns on a road sign','signs'),maxW:1396},sample:{...old.notes.sample,x:9*(W+80),y:0,page:'themes'}}};
fs.writeFileSync('project/canvas.json',JSON.stringify(idx,null,1));
