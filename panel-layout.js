
const body=document.body, handle=document.getElementById('panel-resize'), dock=document.getElementById('panel-dock');
let width=Number(localStorage.getItem('laser-panel-width'))||300;
const resize=n=>{
 width=Math.round(Math.max(220,Math.min(innerWidth*.7,n)));
 body.style.setProperty('--panel-width',width+'px');
 handle.setAttribute('aria-valuenow',width);
 localStorage.setItem('laser-panel-width',width);
};
const label=()=>dock.textContent=body.classList.contains('panel-right')?'← Panneau à gauche':'Panneau à droite →';
body.classList.toggle('panel-right',localStorage.getItem('laser-panel-side')==='right'); label(); resize(width);
dock.onclick=()=>{body.classList.toggle('panel-right');localStorage.setItem('laser-panel-side',body.classList.contains('panel-right')?'right':'left');label();};
handle.onpointerdown=e=>{
 handle.setPointerCapture(e.pointerId);
 handle.onpointermove=e=>resize(body.classList.contains('panel-right')?innerWidth-e.clientX:e.clientX);
 handle.onpointerup=()=>{handle.onpointermove=null;};
};
handle.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();
 resize(width+(e.key==='ArrowRight'?20:-20)*(body.classList.contains('panel-right')?-1:1));
};
addEventListener('resize',()=>resize(width));
