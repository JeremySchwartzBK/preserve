// Video blocks a visitor clicks to watch (gap row 15): Squarespace's player script is left out, so this drives the
// player markup the capture kept. Clicking the picture or the big button plays or pauses (with sound); the time, the
// seek bar, mute, volume and full screen follow the video; the controls fade while it plays and the mouse is still,
// and come back on a move. The classes are the player's own, so the site's stylesheet draws each state.
// Two looks the stylesheet can't keep on its own: the seek and volume bars fill to the --value the script sets (the
// copy's stylesheet holds the look the bars had at capture), and the big button shows Squarespace's pause icon while
// playing (its player swaps the icon the button points to).
export const PLAYER_SCRIPT = `<script id="preserve-player">(function(){
var st=document.createElement('style');st.textContent='.plyr input[data-plyr=seek]::-webkit-slider-runnable-track,.plyr input[data-plyr=volume]::-webkit-slider-runnable-track{background-image:linear-gradient(to right,currentColor var(--value,0%),transparent var(--value,0%))!important}.plyr input[data-plyr=seek]::-moz-range-track,.plyr input[data-plyr=volume]::-moz-range-track{background-image:linear-gradient(to right,currentColor var(--value,0%),transparent var(--value,0%))!important}';document.head.appendChild(st);
[].forEach.call(document.querySelectorAll('video[data-pv-player]'),function(v){
var pl=v.closest('.plyr');if(!pl)return;var bare=v.getAttribute('data-pv-player')==='bare';
function q(s){return pl.querySelector(s)}function qa(s){return [].slice.call(pl.querySelectorAll(s))}
function mm(t){t=Math.max(0,Math.floor(t||0));var m=Math.floor(t/60),s=t%60;return (m<10?'0':'')+m+':'+(s<10?'0':'')+s}
function cls(c,on){pl.classList.toggle(c,!!on)}
function load(){if(!v.__pv){[].forEach.call(v.querySelectorAll('source[data-pv-src]'),function(s){s.src=s.getAttribute('data-pv-src');s.removeAttribute('data-pv-src')});v.__pv=1;v.preload='auto';v.load()}}
function toggle(e){if(e){e.preventDefault();e.stopPropagation()}load();if(v.paused){var p=v.play();if(p&&p.catch)p.catch(function(){})}else v.pause()}
var idle;function wake(){cls('plyr--hide-controls',false);clearTimeout(idle);if(!v.paused)idle=setTimeout(function(){cls('plyr--hide-controls',true)},2000)}
function state(){cls('plyr--playing',!v.paused);cls('plyr--paused',v.paused);if(!v.paused)cls('plyr--stopped',false);
qa('[data-plyr="play"]').forEach(function(b){b.classList.toggle('plyr__control--pressed',!v.paused);b.setAttribute('aria-pressed',String(!v.paused));b.setAttribute('aria-label',v.paused?'Play':'Pause');
[].forEach.call(b.querySelectorAll('use'),function(u){var h=u.getAttribute('href')||u.getAttribute('xlink:href')||'',n=h.replace(/-(play|pause)$/,v.paused?'-play':'-pause');if(n!==h&&document.getElementById(n.slice(1))){u.setAttribute('href',n);u.setAttribute('xlink:href',n)}})});wake()}
function time(){var d=v.duration||0,c=q('.plyr__time--current');if(c)c.textContent=mm(v.currentTime);var dd=q('.plyr__time--duration');if(dd&&d)dd.textContent=mm(d);
var s=q('input[data-plyr="seek"]');if(s&&d){var x=v.currentTime/d*100;s.value=x;s.style.setProperty('--value',x+'%');s.setAttribute('aria-valuenow',v.currentTime.toFixed(1))}}
function vol(){var m=v.muted||v.volume===0;qa('[data-plyr="mute"]').forEach(function(b){b.classList.toggle('plyr__control--pressed',m);b.setAttribute('aria-pressed',String(m))});cls('plyr--muted',m);
var r=q('input[data-plyr="volume"]');if(r){var x=v.muted?0:v.volume;r.value=x;r.style.setProperty('--value',x*100+'%')}}
['play','pause','ended'].forEach(function(e){v.addEventListener(e,state)});v.addEventListener('timeupdate',time);v.addEventListener('loadedmetadata',time);v.addEventListener('volumechange',vol);
if(bare){pl.addEventListener('click',toggle);return}
qa('[data-plyr="play"]').forEach(function(b){b.addEventListener('click',toggle)});
var w=q('.plyr__video-wrapper');if(w)w.addEventListener('click',toggle);var pp=q('.plyr__poster');if(pp)pp.addEventListener('click',toggle);
qa('[data-plyr="mute"]').forEach(function(b){b.addEventListener('click',function(e){e.stopPropagation();v.muted=!v.muted})});
var r=q('input[data-plyr="volume"]');if(r)r.addEventListener('input',function(){v.volume=+r.value;v.muted=+r.value===0});
var s=q('input[data-plyr="seek"]');if(s)s.addEventListener('input',function(){load();if(v.duration)v.currentTime=s.value/100*v.duration});
qa('[data-plyr="fullscreen"]').forEach(function(b){b.addEventListener('click',function(e){e.stopPropagation();if(document.fullscreenElement)document.exitFullscreen();else if(pl.requestFullscreen)pl.requestFullscreen()})});
document.addEventListener('fullscreenchange',function(){cls('plyr--fullscreen-active',document.fullscreenElement===pl)});
pl.addEventListener('mousemove',wake);pl.addEventListener('mouseleave',function(){if(!v.paused)cls('plyr--hide-controls',true)});
});
})();</script>`;
