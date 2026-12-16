/* Hairline instrument signal, tied to the existing playback state in every workspace. */
import { turntable } from './vendor/hairline-turntable.js';
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const play = document.getElementById('playBtn');
const train = document.getElementById('trainBtn');
let figure=null, holder=null, palette=null;
function sync() {
  const parent=document.querySelector('.v6-transport,.studio-transport');
  const enabled=parent && document.body.dataset.workspace && document.body.dataset.workspace!=='audio-lab';
  const theme=document.documentElement.dataset.theme==='light'?'light':'dark';
  if (!enabled || holder?.parentNode!==parent || palette!==theme) {
    figure?.destroy(); holder?.remove(); figure=null; holder=null; palette=null;
  }
  if(!enabled)return;
  const playing=(document.body.dataset.workspace==='training'?train:play).getAttribute('aria-pressed')==='true';
  if(!figure){
    holder=document.createElement('div');holder.className='console-signal-figure';holder.setAttribute('aria-hidden','true');
    parent.prepend(holder);palette=theme;
    figure=turntable(holder,{theme,intensity:.35,play:playing&&!reduced.matches});
  }else figure.update({play:playing&&!reduced.matches});
}
const observer=new MutationObserver(sync);
observer.observe(document.body,{attributes:true,attributeFilter:['class','data-workspace','data-mobile-pane','data-experience']});
observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
for(const button of [play,train])observer.observe(button,{attributes:true,attributeFilter:['aria-pressed','hidden','class']});
window.addEventListener('resize',sync);
reduced.addEventListener('change',sync);
sync();
