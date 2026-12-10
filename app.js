'use strict';
const $=id=>document.getElementById(id), M=window.VialMath, KEY='viales-settings-v3';
let data={tara:null,density:null};
try{const saved=JSON.parse(localStorage.getItem(KEY)||localStorage.getItem('viales-web-v1'));if(saved){data={tara:saved.tara??null,density:saved.density??null};localStorage.setItem(KEY,JSON.stringify(data));}}catch(e){$('resultMsg').textContent='No se pudo recuperar la configuración.';}
let worker=null,loading=null,stream=null,active=false,starting=false,generation=0,busy=false,paused=false,manualMode=false,candidate=null,streak=0,current=null,source='',lastSeen=0,torchOn=false,localMotor=false;
let needsReview=true,frozen=false;
const base=new URL('./',location.href);const CDN='https://cdn.jsdelivr.net/npm/';const vendor=new URL('vendor/',base).href;
const assets=['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','tesseract-core-lstm.wasm','tesseract-core-simd-lstm.wasm','eng.traineddata.gz'];
const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d',{willReadFrequently:true});
const configured=()=>Number.isFinite(data.tara)&&data.tara>=0&&Number.isFinite(data.density)&&data.density>0;
const fmt=n=>n.toFixed(4);const status=s=>{$('status').textContent=s;};
function persist(next){data=next;try{localStorage.setItem(KEY,JSON.stringify(next));}catch(e){$('resultMsg').textContent='Configuración válida solo en esta sesión: el navegador bloquea el almacenamiento.';}return true;}
function render(){ $('params').textContent=configured()?`Tara: ${data.tara} g · Densidad: ${data.density} g/mL`:'Configura la tara y la densidad antes de calcular.';result();}
function result(){
  let valid=false;$('gross').textContent=current!==null?fmt(Number(current)):'—';
  $('origin').textContent=current===null?'':source==='OCR'?(streak<3?'Lectura provisional ('+streak+'/3). Verifica el ticket.':needsReview?'Lectura coincidente, pero dudosa. Verifica el ticket.':'3 lecturas coinciden. Verifica el ticket.'):'Entrada manual';
  $('net').textContent=$('volume').textContent='—';
  if(current!==null&&configured()){try{const r=M.calc(Number(current),data.tara,data.density);$('net').textContent=fmt(r.net);$('volume').textContent=r.volume.toFixed(6);valid=true;}catch(e){$('resultMsg').textContent=e.message;}}
  $('pauseReading').textContent=frozen?'Reanudar lectura':'Pausar lectura';
  $('pauseReading').disabled=!frozen&&!valid;
  $('frozenLabel').hidden=!frozen;
  $('frozenCrop').hidden=!(frozen&&source==='OCR');
  $('settings').disabled=frozen;
  $('manual').disabled=frozen;
  $('start').disabled=active||starting||frozen;
}
function reset(){candidate=null;streak=0;current=null;source='';lastSeen=0;needsReview=true;result();}
function closeSettings(){const d=$('dialog');if(typeof d.close==='function'){d.close();}else{d.removeAttribute('open');paused=false;generation++;}}
function openSettings(){if(frozen)return;paused=true;generation++;reset();$('tara').value=data.tara??'';$('density').value=data.density??'';$('settingsMsg').textContent='';const d=$('dialog');if(typeof d.showModal==='function'){if(!d.open)d.showModal();}else{d.classList.add('fallback');d.setAttribute('open','');}}
$('settings').onclick=openSettings;$('cancel').onclick=closeSettings;$('dialog').onclose=()=>{paused=false;generation++;};
$('settingsForm').onsubmit=e=>{e.preventDefault();const t=M.decimal($('tara').value),d=M.decimal($('density').value);if(!Number.isFinite(t)||t<0||!Number.isFinite(d)||d<=0){$('settingsMsg').textContent='Introduce tara no negativa y densidad mayor que cero.';return;}if(!persist({tara:t,density:d})){$('settingsMsg').textContent='No se pudo guardar la configuración.';return;}render();closeSettings();};
function loadScript(url){return new Promise((ok,fail)=>{const s=document.createElement('script');s.src=url;s.onload=ok;s.onerror=()=>fail(Error('No se pudo descargar el motor OCR.'));document.head.append(s);});}
async function initOCR(){if(worker)return worker;if(loading)return loading;loading=(async()=>{let response;try{response=await fetch(vendor+'tesseract.min.js');localMotor=response.ok&&/javascript|ecmascript|octet-stream/i.test(response.headers.get('content-type')||'');}catch(e){localMotor=false;}if(!localMotor&&!navigator.onLine)throw Error('Motor OCR no disponible sin conexión.');await loadScript(localMotor?vendor+'tesseract.min.js':CDN+'tesseract.js@6.0.1/dist/tesseract.min.js');const opts=localMotor?{workerPath:vendor+'worker.min.js',corePath:vendor,langPath:vendor.replace(/\/$/,''),workerBlobURL:false}:{workerPath:CDN+'tesseract.js@6.0.1/dist/worker.min.js',corePath:CDN+'tesseract.js-core@6.0.0',langPath:CDN+'@tesseract.js-data/eng@1.0.0/4.0.0_best_int'};opts.logger=m=>{if(!worker&&m.status)status('Preparando OCR: '+m.status+' '+Math.round((m.progress||0)*100)+'%');};worker=await Tesseract.createWorker('eng',1,opts);await worker.setParameters({tessedit_pageseg_mode:Tesseract.PSM.SINGLE_LINE,tessedit_char_whitelist:'0123456789.,gG ',user_defined_dpi:'300'});return worker;})().catch(async e=>{if(worker){try{await worker.terminate();}catch{}worker=null;}throw e;}).finally(()=>loading=null);return loading;}
function geometry(){const v=$('video'),box=$('cameraBox'),r=v.getBoundingClientRect(),b=box.getBoundingClientRect(),w=v.videoWidth,h=v.videoHeight;if(!w||!h||!r.width||!r.height)return null;const scale=Math.min(r.width/w,r.height/h),dw=w*scale,dh=h*scale;const sw=Math.round(w*.82),sh=Math.round(Math.min(h*.075,w*.14)),sx=Math.round((w-sw)/2),sy=Math.round((h-sh)/2);Object.assign($('target').style,{display:'block',left:(r.left-b.left+(r.width-dw)/2+sx*scale)+'px',top:(r.top-b.top+(r.height-dh)/2+sy*scale)+'px',width:sw*scale+'px',height:sh*scale+'px'});return {sx,sy,sw,sh};}
if(typeof ResizeObserver==='function'){new ResizeObserver(()=>{if(active)geometry();}).observe($('cameraBox'));}else{window.addEventListener('resize',()=>{if(active)geometry();});}
async function start(){if(active||starting||frozen)return;if(!configured()){openSettings();return;}if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){status('La cámara no está disponible en este navegador. Abre el enlace directamente en Chrome (Android) o Safari (iPhone), no dentro de WhatsApp.');return;}starting=true;manualMode=false;$('start').disabled=true;try{status('Solicitando cámara…');stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});$('video').srcObject=stream;$('video').hidden=false;$('placeholder').hidden=true;await $('video').play();active=true;generation++;geometry();$('stop').disabled=false;const track=stream.getVideoTracks()[0];$('torch').disabled=true;try{$('torch').disabled=!(track.getCapabilities&&track.getCapabilities().torch);}catch(e){}track.onended=()=>stop('La cámara se desconectó.');status('Cargando motor OCR…');await initOCR();if(active)status('Apunta a una sola línea de peso (OCR v3.3).');}catch(e){const msg=e.name==='NotAllowedError'?'Permiso de cámara denegado. Activa Cámara en permisos del sitio y vuelve a intentar.':e.name==='NotFoundError'?'No se encontró cámara disponible.':e.name==='NotReadableError'?'La cámara está ocupada o no se puede iniciar. Cierra otras aplicaciones de cámara.':'No se pudo iniciar: '+(e.message||e);stop(msg);}finally{starting=false;result();}}
function stop(message='Cámara apagada.'){active=false;manualMode=false;generation++;if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;$('video').hidden=true;$('placeholder').hidden=false;$('target').style.display='none';$('stop').disabled=true;$('start').disabled=starting;$('torch').disabled=true;torchOn=false;$('torch').textContent='Linterna';if(!frozen)reset();else result();status(frozen?'Lectura pausada. '+message:message);}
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
  if(!active||paused||frozen||manualMode||!worker||busy||document.hidden)return;
  const r=geometry();if(!r)return;busy=true;const gen=generation;
  try{
    prepareFrame(r);const {data:ocr}=await worker.recognize(canvas);
    if(gen!==generation||!active||paused||frozen||manualMode||document.hidden)return;
    preview.width=canvas.width;preview.height=canvas.height;preview.getContext('2d').drawImage(canvas,0,0);
    const confidence=Number(ocr.confidence)||0;
    $('raw').textContent=ocr.text+'\nConfianza: '+Math.round(confidence)+'%';
    const parsed=parseWeightOCR(ocr.text);
    if(!parsed||Number(parsed.value)<data.tara){reset();status('Centra un único peso completo con cuatro decimales.');return;}
    const value=parsed.value;
    const doubtful=confidence<70||!parsed.unit;
    if(value!==candidate){candidate=value;streak=1;needsReview=doubtful;}
    else{streak=Math.min(3,streak+1);needsReview=needsReview||doubtful;}
    current=value;source='OCR';lastSeen=performance.now();
    if(streak<3)status('Resultado provisional · verificando '+streak+'/3: '+value+' g');
    else if(needsReview)status('3 lecturas coinciden. Confianza baja o unidad ausente: comprueba el peso y la g en el ticket antes de utilizar el resultado.');
    else status('Lectura estable. Puedes pausar y verificar.');
    result();
  }catch(e){if(gen===generation){reset();status('Error OCR: '+e.message);}}
  finally{busy=false;}
}
setInterval(()=>{if(!frozen&&current!==null&&source==='OCR'&&performance.now()-lastSeen>12000)reset();scan();},650);
$('manual').onclick=()=>{if(frozen)return;const text=$('manualInput').value.trim().replace(',','.');if(!/^\d{1,6}\.\d{4}$/.test(text)){ $('resultMsg').textContent='Introduce el peso con cuatro decimales, por ejemplo 17.7007.';return;}if(!configured()){openSettings();return;}manualMode=true;generation++;reset();current=text;source='Manual';$('resultMsg').textContent='Entrada manual: verifica el peso antes de utilizar el resultado.';result();};
$('pauseReading').onclick=async()=>{
  if(frozen){
    frozen=false;manualMode=false;generation++;reset();$('raw').textContent='—';$('manualInput').value='';$('resultMsg').textContent='';
    if(active){status('Apunta al siguiente peso.');}else{await start();}
    return;
  }
  if(current===null||!configured())return;
  try{M.calc(Number(current),data.tara,data.density);}catch(e){return;}
  generation++;frozen=true;
  if(source==='OCR'){
    const img=$('frozenCrop');img.width=preview.width;img.height=preview.height;img.getContext('2d').drawImage(preview,0,0);
  }
  $('resultMsg').textContent='Comprueba el peso y su unidad en el ticket antes de utilizar el resultado.';
  status('Lectura pausada. La cámara no actualizará los valores.');result();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop('Cámara detenida al salir de la pantalla.');});window.addEventListener('pagehide',()=>{if(stream)stream.getTracks().forEach(t=>t.stop());});
let swReady=null;if('serviceWorker'in navigator&&isSecureContext&&location.protocol!=='file:'){try{swReady=navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{reg.update().catch(()=>{});return navigator.serviceWorker.ready;}).catch(()=>null);}catch(e){swReady=null;}}
$('prepare').onclick=async()=>{const p=$('offline');$('prepare').disabled=true;try{if(!swReady||!await swReady)throw Error('Abre la app desde HTTPS para activar la caché.');const cache=await caches.open('viales-assets-v1');let count=0;for(const file of assets){const url=vendor+file;const r=await fetch(url,{cache:'reload'});if(!r.ok||/text\/html/i.test(r.headers.get('content-type')||''))throw Error('Falta '+file+' en la carpeta vendor. Consulta la guía.');await cache.put(url,r);p.textContent='Guardando motor OCR: '+(++count)+'/'+assets.length;}p.textContent='Archivos OCR guardados. Cierra, activa modo avión y vuelve a abrir para verificar la cámara y el OCR.';}catch(e){p.textContent=e.message;}finally{$('prepare').disabled=false;}};
render();
if($('startup'))$('startup').hidden=true;
const versionNote=document.createElement('div');versionNote.textContent='Versión 3.3 · Lectura pausada';document.querySelector('footer').append(versionNote);
