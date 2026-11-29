import {createRenderer,toGrid} from './renderer.js';
import {detectFeatures} from './vision.js';

const $=id=>document.getElementById(id);
const canvas=$('portrait'), file=$('file'), drop=$('drop');
const motion=$('motion'), palette=$('palette'), density=$('density'), contrast=$('contrast');
const auto=$('auto'), status=$('status');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
motion.checked=!reduce.matches;
const renderer=createRenderer(canvas,()=>({motion:motion.checked,palette:palette.value}));
let photo,features,grid,sequence=0,activeRequest,scheduled;
const setStatus=(message,error=false)=>{status.textContent=message;status.dataset.error=String(error);};
function setButtons(enabled){for(const id of ['auto','replay','export','copy'])$(id).disabled=!enabled;}
function redraw(){
  $('densityValue').value=density.value;
  $('contrastValue').value=Number(contrast.value).toFixed(2);
  if(!photo)return;
  grid=toGrid(photo,Number(density.value),Number(contrast.value),features);
  $('dimensions').textContent=grid.cols+' × '+grid.rows;
  renderer.setGrid(grid);
}
async function loadImage(url,name,revoke=false){
  const ticket=++sequence;
  activeRequest?.abort();
  activeRequest=null;
  setButtons(false);
  setStatus('Decoding image…');
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    if(ticket!==sequence)return;
    const ratio=Math.min(1,1024/Math.max(img.naturalWidth,img.naturalHeight));
    const resized=document.createElement('canvas');
    resized.width=Math.max(1,Math.round(img.naturalWidth*ratio));
    resized.height=Math.max(1,Math.round(img.naturalHeight*ratio));
    resized.getContext('2d').drawImage(img,0,0,resized.width,resized.height);
    photo=resized;
    features={};
    $('filename').textContent=name;
    redraw();renderer.replay();setButtons(true);
    setStatus('ASCII ready. Checking for portrait features…');
    detectFeatures(photo).then(result=>{
      if(ticket!==sequence)return;
      features=result;
      redraw();
      if(!activeRequest) setStatus(result.eyes.length?'Portrait effects ready. Move or tap to send a ripple.':'Move or tap the canvas to send a ripple.');
    }).catch(()=>{
      if(ticket===sequence&&!activeRequest)setStatus('Image ready. Face and hair detection is unavailable.');
    });
  }catch{
    if(ticket===sequence){setButtons(Boolean(photo));setStatus('This image could not be opened. Try a different file.',true);}
  }finally{if(revoke)URL.revokeObjectURL(url);}
}
function loadFile(selected){
  if(!selected)return;
  if(!['image/jpeg','image/png','image/webp'].includes(selected.type)||selected.size>20*1024*1024){
    setStatus('Choose a JPEG, PNG, or WebP image under 20 MB.',true);
    return;
  }
  loadImage(URL.createObjectURL(selected),selected.name,true);
}
file.addEventListener('change',()=>{loadFile(file.files[0]);file.value='';});
drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('drag');});
drop.addEventListener('dragleave',()=>drop.classList.remove('drag'));
drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('drag');loadFile(e.dataTransfer.files[0]);});
const demo=()=>loadImage('/astronaut.png','NASA sample portrait');
$('demo').addEventListener('click',demo);
for(const input of [density,contrast]) input.addEventListener('input',()=>{
  cancelAnimationFrame(scheduled);
  scheduled=requestAnimationFrame(redraw);
});
palette.addEventListener('change',renderer.invalidate);
motion.addEventListener('change',()=>motion.checked?renderer.replay():renderer.invalidate());
$('replay').addEventListener('click',()=>{motion.checked=true;renderer.replay();});
$('export').addEventListener('click',()=>canvas.toBlob(blob=>{
  if(!blob){setStatus('PNG export failed.',true);return;}
  const url=URL.createObjectURL(blob), link=document.createElement('a');
  link.href=url;link.download='ascii-portrait.png';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}));
$('copy').addEventListener('click',async()=>{
  const lines=Array.from({length:grid.rows},()=>[]);
  for(const cell of grid.cells)lines[cell.row].push(cell.glyph);
  try{await navigator.clipboard.writeText(lines.map(line=>line.join('')).join('\n'));setStatus('ASCII copied.');}
  catch{setStatus('Clipboard unavailable. Try Save PNG.',true);}
});
function makePreview(source){
  const preview=document.createElement('canvas'), ratio=Math.min(1,512/Math.max(source.width,source.height));
  preview.width=Math.max(1,Math.round(source.width*ratio));preview.height=Math.max(1,Math.round(source.height*ratio));
  const ctx=preview.getContext('2d');
  ctx.fillStyle='#101018';ctx.fillRect(0,0,preview.width,preview.height);
  ctx.drawImage(source,0,0,preview.width,preview.height);
  const pixels=ctx.getImageData(0,0,preview.width,preview.height).data;
  let sum=0, squares=0, warmth=0, count=0;
  for(let i=0;i<pixels.length;i+=16){
    const luminance=(.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])/255;
    sum+=luminance;squares+=luminance*luminance;
    warmth+=(pixels[i]-pixels[i+2])/255;count++;
  }
  const mean=sum/count;
  return {image:preview.toDataURL('image/jpeg',.77),metrics:{
    brightness:mean, tonalSpread:Math.sqrt(Math.max(0,squares/count-mean*mean)),
    warmth:warmth/count, hasFace:Boolean(features.focus)
  }};
}
auto.addEventListener('click',async()=>{
  const ticket=sequence, request=new AbortController();
  activeRequest=request;
  auto.disabled=true;
  setStatus('Groq is analyzing a compressed preview…');
  try{
    const response=await fetch('/api/analyze',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(makePreview(photo)),signal:request.signal});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'Auto Style is unavailable.');
    if(ticket!==sequence)return;
    palette.value=data.palette;density.value=data.detail;contrast.value=data.contrast;
    redraw();
    setStatus('Groq style applied. You can fine-tune the controls.');
  }catch(error){
    if(ticket===sequence)setStatus(error instanceof SyntaxError?'Auto Style is unavailable. The current portrait is ready.':error.message,true);
  }finally{
    if(ticket===sequence){activeRequest=null;auto.disabled=false;}
  }
});
demo();
