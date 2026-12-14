/* Responsive Hairline signal. Musical state comes from the existing transport. */
import { turntable } from './vendor/hairline-turntable.js';
const portrait = matchMedia('(max-width:700px) and (orientation:portrait)');
const desktop = matchMedia('(min-width:1101px)');
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const play = document.getElementById('playBtn');
let figure = null;
let holder = null;
function sync() {
  const parent = document.querySelector('.v6-transport');
  const enabled = parent && (portrait.matches || desktop.matches) && document.body.classList.contains('v6-layout') && document.documentElement.dataset.theme === 'dark';
  if (!enabled) {
    if (figure) figure.destroy();
    holder?.remove();
    figure = null; holder = null;
    return;
  }
  const playing = play.getAttribute('aria-pressed') === 'true';
  if (!figure) {
    holder = document.createElement('div');
    holder.className = 'console-signal-figure';
    holder.setAttribute('aria-hidden', 'true');
    parent.prepend(holder);
    figure = turntable(holder, { theme:'dark', intensity:.35, play:playing && !reduced.matches });
  } else {
    figure.update({play:playing && !reduced.matches});
  }
}
new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']});
new MutationObserver(sync).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
new MutationObserver(sync).observe(play,{attributes:true,attributeFilter:['aria-pressed']});
portrait.addEventListener('change',sync);
desktop.addEventListener('change',sync);
reduced.addEventListener('change',sync);
sync();
