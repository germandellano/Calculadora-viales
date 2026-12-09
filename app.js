'use strict';
const $=id=>document.getElementById(id), M=VialMath, KEY='viales-web-v1';
const fresh=()=>({tara:null,density:null,run:new Date().toISOString(),rows:[]});
let data=fresh();try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&Array.isArray(saved.rows))data={...data,...saved};}catch(e){$('resultMsg').textContent='No se pudo recuperar el historial local.';}
let worker=null,loading=null,stream=null,active=false,starting=false,generation=0,busy=false,paused=false,manualMode=false, candidate=null,streak=0,current=null,source='',lastSeen=0,blocked=null,torchOn=false,localMotor=false;
let needsReview=true;
const base=new URL('./',location.href);const CDN='https://cdn.jsdelivr.net/npm/';const vendor=new URL('vendor/',base).href;
const assets=['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','tesseract-core-lstm.wasm','tesseract-core-simd-lstm.wasm','eng.traineddata.gz'];
const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d',{willReadFrequently:true});
const configured=()=>Number.isFinite(data.tara)&&data.tara>=0&&Number.isFinite(data.density)&&data.density>0;
const fmt=n=>n.toFixed(4);const status=s=>{$('status').textContent=s;};
function persist(next){try{localStorage.setItem(KEY,JSON.stringify(next));data=next;return true;}catch(e){$('resultMsg').textContent='No se pudo guardar. Comprueba el almacenamiento del navegador.';return false;}}
function render(){ $('params').textContent=configured()?`Tara: ${data.tara} g · Densidad: ${data.density} g/mL`:'Configura la tara y la densidad antes de calcular.';$('run').textContent='Corrida: '+new Date(data.run).toLocaleString();$('count').textContent=data.rows.length;$('csv').disabled=!data.rows.length;$('history').replaceChildren();data.rows.forEach((r,i)=>{const tr=document.createElement('tr');[i+1,fmt(r.gross),fmt(r.net),fmt(r.volume),r.source,new Date(r.time).toLocaleTimeString()].forEach(v=>{const td=document.createElement('td');td.textContent=v;tr.append(td);});$('history').append(tr);});result();}
function result(){let valid=false;$('gross').textContent=current!==null?fmt(Number(current))+' g':'—';$('origin').textContent=current===null?'':source==='OCR'?(streak<3?'Lectura provisional: verifica contra el ticket':needsReview?'Lectura OCR dudosa: verifica contra el ticket':'Lectura OCR: verifica contra el ticket'):'Entrada manual';$('net').textContent=$('volume').textContent='—';if(current!==null&&configured()){try{const r=M.calc(Number(current),data.tara,data.density);$('net').textContent=fmt(r.net);$('volume').textContent=fmt(r.volume);valid=true;}catch(e){$('resultMsg').textContent=e.message;}}$('save').disabled=!valid|| (source==='OCR'&&(!active||paused||streak<3||performance.now()-lastSeen>12000));}
function reset(keepBlock=true){candidate=null;streak=0;current=null;source='';lastSeen=0;needsReview=true;if(!keepBlock)blocked=null;result();}
function openSettings(){paused=true;generation++;reset();$('tara').value=data.tara??'';$('density').value=data.density??'';$('settingsMsg').textContent='';$('dialog').showModal();}
$('settings').onclick=openSettings;$('cancel').onclick=()=>$('dialog').close();$('dialog').onclose=()=>{paused=false;generation++;};
$('settingsForm').onsubmit=e=>{e.preventDefault();const t=M.decimal($('tara').value),d=M.decimal($('density').value);if(!Number.isFinite(t)||t<0||!Number.isFinite(d)||d<=0){$('settingsMsg').textContent='Introduce tara no negativa y densidad mayor que cero.';return;}if(data.rows.length&&(t!==data.tara||d!==data.density)){ $('settingsMsg').textContent='Exporta e inicia una nueva corrida antes de cambiar los parámetros.';return;}if(!persist({...data,tara:t,density:d})){$('settingsMsg').textContent='No se pudo guardar la configuración.';return;}render();$('dialog').close();};
function loadScript(url){return new Promise((ok,fail)=>{const s=document.createElement('script');s.src=url;s.onload=ok;s.onerror=()=>fail(Error('No se pudo descargar el motor OCR.'));document.head.append(s);});}
async function initOCR(){if(worker)return worker;if(loading)return loading;loading=(async()=>{let response;try{response=await fetch(vendor+'tesseract.min.js');localMotor=response.ok&&/javascript|ecmascript|octet-stream/i.test(response.headers.get('content-type')||'');}catch(e){localMotor=false;}if(!localMotor&&!navigator.onLine)throw Error('Motor OCR no disponible sin conexión.');await loadScript(localMotor?vendor+'tesseract.min.js':CDN+'tesseract.js@6.0.1/dist/tesseract.min.js');const opts=localMotor?{workerPath:vendor+'worker.min.js',corePath:vendor,langPath:vendor.replace(/\/$/,''),workerBlobURL:false}:{workerPath:CDN+'tesseract.js@6.0.1/dist/worker.min.js',corePath:CDN+'tesseract.js-core@6.0.0',langPath:CDN+'@tesseract.js-data/eng@1.0.0/4.0.0_best_int'};opts.logger=m=>{if(!worker&&m.status)status('Preparando OCR: '+m.status+' '+Math.round((m.progress||0)*100)+'%');};worker=await Tesseract.createWorker('eng',1,opts);await worker.setParameters({tessedit_pageseg_mode:Tesseract.PSM.SINGLE_LINE,tessedit_char_whitelist:'0123456789.,gG ',user_defined_dpi:'300'});return worker;})().catch(async e=>{if(worker){try{await worker.terminate();}catch{}worker=null;}throw e;}).finally(()=>loading=null);return loading;}
function geometry(){const v=$('video'),box=$('cameraBox'),r=v.getBoundingClientRect(),b=box.getBoundingClientRect(),w=v.videoWidth,h=v.videoHeight;if(!w||!h||!r.width||!r.height)return null;const scale=Math.min(r.width/w,r.height/h),dw=w*scale,dh=h*scale;const sw=Math.round(w*.82),sh=Math.round(Math.min(h*.075,w*.14)),sx=Math.round((w-sw)/2),sy=Math.round((h-sh)/2);Object.assign($('target').style,{display:'block',left:(r.left-b.left+(r.width-dw)/2+sx*scale)+'px',top:(r.top-b.top+(r.height-dh)/2+sy*scale)+'px',width:sw*scale+'px',height:sh*scale+'px'});return {sx,sy,sw,sh};}
new ResizeObserver(()=>{if(active)geometry();}).observe($('cameraBox'));
async function start(){if(active||starting)return;if(!configured()){openSettings();return;}if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){status('La cámara necesita una página HTTPS (o localhost en este mismo dispositivo).');return;}starting=true;manualMode=false;$('start').disabled=true;try{status('Solicitando cámara…');stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});$('video').srcObject=stream;$('video').hidden=false;$('placeholder').hidden=true;await $('video').play();active=true;generation++;geometry();$('stop').disabled=false;const track=stream.getVideoTracks()[0];$('torch').disabled=!track.getCapabilities?.().torch;track.onended=()=>stop('La cámara se desconectó.');status('Cargando motor OCR…');await initOCR();if(active)status('Apunta a una sola línea de peso (OCR v2.2).');}catch(e){stop('No se pudo iniciar: '+(e.message||e));}finally{starting=false;$('start').disabled=active;}}
function stop(message='Cámara apagada.'){active=false;manualMode=false;generation++;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;$('video').hidden=true;$('placeholder').hidden=false;$('target').style.display='none';$('stop').disabled=true;$('start').disabled=starting;$('torch').disabled=true;torchOn=false;$('torch').textContent='Linterna';reset();status(message);}
$('start').onclick=start;$('stop').onclick=()=>stop();$('torch').onclick=async()=>{try{const track=stream.getVideoTracks()[0];await track.applyConstraints({advanced:[{torch:!torchOn}]});torchOn=!torchOn;$('torch').textContent=torchOn?'Apagar luz':'Linterna';}catch(e){status('La linterna no está disponible.');}};
// OCR v2: crop a single line, stretch grayscale contrast, add a white border.
const preview=document.createElement('canvas');
preview.style.cssText='display:block;width:100%;max-height:120px;object-fit:contain;border:1px solid #a5bab7;background:white;margin-top:8px';
preview.setAttribute('aria-label','Imagen exacta analizada por el OCR');
$('raw').after(preview);
function prepareFrame(r){
  const scale=Math.max(1,Math.min(4,160/Math.max(1,r.sh)));
  const w=Math.round(r.sw*scale),h=Math.round(r.sh*scale),pad=24;
  canvas.width=w+2*pad;canvas.height=h+2*pad;
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  ctx.drawImage($('video'),r.sx,r.sy,r.sw,r.sh,pad,pad,w,h);
  const im=ctx.getImageData(pad,pad,w,h),a=im.data,hist=new Uint32Array(256);
  for(let i=0;i<a.length;i+=4){const g=Math.round(.299*a[i]+.587*a[i+1]+.114*a[i+2]);a[i]=a[i+1]=a[i+2]=g;hist[g]++;}
  function percentile(p){let n=0;for(let i=0;i<256;i++){n+=hist[i];if(n>=w*h*p)return i;}return 255;}
  const low=percentile(.02),high=percentile(.95),range=high-low;
  if(range>=25){for(let i=0;i<a.length;i+=4){const g=Math.max(0,Math.min(255,Math.round((a[i]-low)*255/range)));a[i]=a[i+1]=a[i+2]=g;}}
  ctx.putImageData(im,pad,pad);
  preview.width=canvas.width;preview.height=canvas.height;
  preview.getContext('2d').drawImage(canvas,0,0);
}
// Accept one complete decimal token only; the unit can be outside the crop.
// No missing digit or decimal separator is inferred or corrected.
function parseWeightOCR(text){
  const line=String(text).trim();
  const m=line.match(/^(\d{1,6})[ \t]*[.,][ \t]*(\d{4})[ \t]*(g)?$/i);
  if(!m)return null;
  return {value:m[1]+'.'+m[2],unit:!!m[3]};
}
async function scan(){
  if(!active||paused||manualMode||!worker||busy||document.hidden)return;
  const r=geometry();if(!r)return;busy=true;const gen=generation;
  try{
    prepareFrame(r);const {data:ocr}=await worker.recognize(canvas);
    if(gen!==generation||!active||paused||manualMode||document.hidden)return;
    const confidence=Number(ocr.confidence)||0;
    $('raw').textContent=ocr.text+'\nConfianza: '+Math.round(confidence)+'%';
    const parsed=parseWeightOCR(ocr.text);
    if(!parsed||Number(parsed.value)<data.tara){reset();status('Centra un único peso completo con cuatro decimales.');return;}
    const value=parsed.value;
    if(value===blocked){reset();status('Peso ya guardado. Cambia al siguiente vial; si tiene el mismo peso, usa la entrada manual.');return;}
    const doubtful=confidence<70||!parsed.unit;
    if(value!==candidate){candidate=value;streak=1;needsReview=doubtful;}
    else{streak=Math.min(3,streak+1);needsReview=needsReview||doubtful;}
    current=value;source='OCR';lastSeen=performance.now();
    if(streak<3)status('Resultado provisional · verificando '+streak+'/3: '+value+' g');
    else if(needsReview)status('3 lecturas coinciden. Confianza baja o unidad ausente: comprueba el peso y la g en el ticket antes de guardar.');
    else status('Lectura estable. Verifica el número y confirma.');
    result();
  }catch(e){if(gen===generation){reset();status('Error OCR: '+e.message);}}
  finally{busy=false;}
}
setInterval(()=>{if(current!==null&&source==='OCR'&&performance.now()-lastSeen>12000)reset();scan();},650);
$('manual').onclick=()=>{const text=$('manualInput').value.trim().replace(',','.');if(!/^\d{1,6}\.\d{4}$/.test(text)){ $('resultMsg').textContent='Introduce el peso con cuatro decimales, por ejemplo 17.7007.';return;}if(!configured()){openSettings();return;}manualMode=true;generation++;reset();current=text;source='Manual';$('resultMsg').textContent='Entrada manual: verifica el peso antes de confirmar.';result();};
$('save').onclick=()=>{if($('save').disabled||current===null)return;const gross=Number(current);if(source==='OCR'&&needsReview&&!confirm('Lectura OCR dudosa: '+fmt(gross)+' g. ¿Confirmas que los cuatro decimales y la unidad g coinciden exactamente con el ticket?'))return;let c;try{c=M.calc(gross,data.tara,data.density);}catch(e){return;}const row={gross,...c,tara:data.tara,density:data.density,source,time:new Date().toISOString()};if(!persist({...data,rows:[...data.rows,row]}))return;if(source==='OCR')blocked=current;manualMode=false;generation++;reset();$('manualInput').value='';$('resultMsg').textContent='Lectura guardada.';render();};
$('newRun').onclick=()=>{if(!confirm('¿Iniciar nueva corrida y borrar el historial actual? Exporta primero si necesitas conservarlo. La tara y densidad se mantienen.'))return;if(persist({...data,run:new Date().toISOString(),rows:[]})){manualMode=false;generation++;reset(false);render();$('resultMsg').textContent='Nueva corrida iniciada. Puedes cambiar los parámetros.';}};
$('csv').onclick=()=>{const lines=['numero,fecha_iso,peso_bruto_g,tara_g,densidad_g_ml,peso_neto_g,volumen_ml,origen',...data.rows.map((r,i)=>[i+1,r.time,fmt(r.gross),r.tara,r.density,fmt(r.net),fmt(r.volume),r.source].join(','))];const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='viales-'+data.run.slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop('Cámara detenida al salir de la pantalla.');});window.addEventListener('pagehide',()=>{if(stream)stream.getTracks().forEach(t=>t.stop());});
let swReady=null;if('serviceWorker'in navigator&&isSecureContext&&location.protocol!=='file:'){swReady=navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready).catch(()=>null);}
$('prepare').onclick=async()=>{const p=$('offline');$('prepare').disabled=true;try{if(!swReady||!await swReady)throw Error('Abre la app desde HTTPS para activar la caché.');const cache=await caches.open('viales-assets-v1');let count=0;for(const file of assets){const url=vendor+file;const r=await fetch(url,{cache:'reload'});if(!r.ok||/text\/html/i.test(r.headers.get('content-type')||''))throw Error('Falta '+file+' en la carpeta vendor. Consulta la guía.');await cache.put(url,r);p.textContent='Guardando motor OCR: '+(++count)+'/'+assets.length;}p.textContent='Archivos OCR guardados. Cierra, activa modo avión y vuelve a abrir para verificar la cámara y el OCR.';}catch(e){p.textContent=e.message;}finally{$('prepare').disabled=false;}};
render();
const versionNote=document.createElement('div');versionNote.textContent='Versión OCR 2.2';document.querySelector('footer').append(versionNote);
