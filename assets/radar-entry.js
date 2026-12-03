/* The typed code unlocks the contact file in memory; no code is stored anywhere.
   After unlocking, the contacts (not the code) are kept for this browser tab, so a refresh stays open.
   Lock clears them. */
(()=>{'use strict';const root=document.documentElement,gate=document.getElementById('accessGate'),form=document.getElementById('accessForm');
// No form on this page is ever sent to a server: stop the browser's own submit so a click made before a section finishes loading cannot reload the page.
document.addEventListener('submit',e=>e.preventDefault(),true);
const mounted=()=>document.readyState!=='loading'&&document.body.classList.contains('radar-v34');
function reveal(){root.removeAttribute('data-radar-locked');gate.hidden=true;requestAnimationFrame(()=>window.PublicRadarBridge?.getMap()?.invalidateSize());}
// The entry screen stays up until the finished layout is in place, so the unfinished page is never shown.
function show(){if(mounted()){reveal();return;}const note=document.getElementById('accessError');note.textContent='Opening Radar…';const started=Date.now(),timer=setInterval(()=>{if(mounted()||Date.now()-started>20000){clearInterval(timer);note.textContent='';reveal();}},60);}
form.addEventListener('submit',async e=>{e.preventDefault();const input=document.getElementById('accessPassword'),button=form.querySelector('button');button.disabled=true;try{if(!window.RadarExecutiveVault){document.getElementById('accessError').textContent='Opening Radar…';for(let i=0;i<400&&!window.RadarExecutiveVault;i++)await new Promise(r=>setTimeout(r,50));}await window.RadarExecutiveVault.unlockExecutiveContactVault(input.value.trim().toUpperCase());show();}catch(err){document.getElementById('accessError').textContent=/not found|failed to fetch|network/i.test(String(err?.message||''))?'The contact file is unavailable right now. Please try again shortly.':'Code not recognized. Please try again.';}finally{input.value='';button.disabled=false;}});
form.querySelector('button').disabled=false;
function lock(){window.RadarExecutiveVault?.lockExecutiveContactVault();root.setAttribute('data-radar-locked','');gate.hidden=false;document.getElementById('accessPassword').focus();}
function resume(){if(window.RadarExecutiveVault?.restoreVaultSession?.())show();}
window.RadarEntry={lock};/* Listening on the window runs this after every section has set itself up, so a refresh reopens in one step. */if(document.readyState==='loading')window.addEventListener('DOMContentLoaded',resume);else resume();document.addEventListener('DOMContentLoaded',()=>document.getElementById('lockRadar')?.addEventListener('click',lock));})();
