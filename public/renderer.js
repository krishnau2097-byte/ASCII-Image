const RAMP = ' .,:;irsXA253hMHGS#9B&@';
const DUST = '.:+*';
const PALETTES = {silver:[219,232,255],amber:[255,193,92],lilac:[228,178,255]};
const clamp = (n, lo, hi) => Math.max(lo,Math.min(hi,n));
const ease = n => {const u=clamp(n,0,1);return u*u*(3-2*u)};
const random = n => {const v=Math.sin(n*91.717+19.31)*16349.82;return v-Math.floor(v)};

export function toGrid(image, cols, contrast, features = {}) {
  const scratch = document.createElement('canvas');
  const aspect = image.width / image.height;
  const actualCols = Math.min(cols, Math.max(12, Math.round(240 * aspect / .54)));
  const rows = clamp(Math.round(actualCols * .54 / aspect), 3, 240);
  scratch.width = actualCols * 2;
  scratch.height = rows * 2;
  const ctx = scratch.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(image,0,0,scratch.width,scratch.height);
  const data = ctx.getImageData(0,0,scratch.width,scratch.height).data;
  const cells=[];
  for(let row=0;row<rows;row++){
    for(let col=0;col<actualCols;col++){
      const x=(col+.5)/actualCols, y=(row+.5)/rows;
      let red=0,green=0,blue=0,light=0,peak=0,opacity=0;
      for(let sy=0;sy<2;sy++) for(let sx=0;sx<2;sx++){
        const i=((row*2+sy)*scratch.width+col*2+sx)*4;
        const a=data[i+3]/255;
        const lum=(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])*a;
        red+=data[i]*a;green+=data[i+1]*a;blue+=data[i+2]*a;
        opacity+=a;light+=lum;peak=Math.max(peak,lum);
      }
      let lum=clamp(((light*.205+peak*.18)/255-.42)*contrast+.42,0,1);
      if(opacity<.05) lum=0;
      const px=x*actualCols*.54, py=y*rows;
      let eye=null;
      for(const target of features.eyes ?? []){
        const ex=(x-target.x)*aspect, ey=y-target.y;
        const angle=Math.atan2(Math.sin(target.angle),Math.cos(target.angle)*aspect);
        const u=(ex*Math.cos(angle)+ey*Math.sin(angle))/(target.rx*aspect);
        const v=(-ex*Math.sin(angle)+ey*Math.cos(angle))/(target.ry*1.3);
        if(u*u+v*v<1) eye={u,v};
      }
      const mask=features.hair;
      const hair=mask?.pixels[Math.floor(y*mask.height)*mask.width+Math.floor(x*mask.width)]===1;
      const seed=random(col+row*actualCols);
      const glyph=lum<.055 ? ' ' : RAMP[Math.max(1,Math.round(lum**.8*(RAMP.length-1)))];
      cells.push({px,py,luma:lum,glyph,row,col,eye,hair,seed,color:[red/4,green/4,blue/4]});
    }
  }
  return {cells,rows,cols:actualCols,width:actualCols*.54,height:rows,focus:features.focus};
}

export function createRenderer(canvas, options) {
  const ctx=canvas.getContext('2d',{alpha:false});
  let grid, start=performance.now(), width=1,height=1,dpr=1,frame;
  let pointer=null, rings=[];
  let snapshot={scale:1,x:0,y:0};
  const resize=()=>{
    const bounds=canvas.getBoundingClientRect();
    width=Math.max(1,bounds.width);height=Math.max(1,bounds.height);
    dpr=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    invalidate();
  };
  new ResizeObserver(resize).observe(canvas);
  function invalidate(){ if(frame===undefined) frame=requestAnimationFrame(render); }
  function locate(event){
    const rect=canvas.getBoundingClientRect();
    return {x:event.clientX-rect.left,y:event.clientY-rect.top};
  }
  function ripple(p){
    const {x,y,scale}=snapshot;
    rings.push({x:(p.x-x)/scale,y:(p.y-y)/scale,time:performance.now()});
    if(rings.length>5)rings.shift();
  }
  let lastWake=0;
  canvas.addEventListener('pointermove',event=>{
    const p=locate(event), now=performance.now();
    if(pointer && now-lastWake>180 && Math.hypot(p.x-pointer.x,p.y-pointer.y)>12){ripple(p);lastWake=now;}
    pointer=p;invalidate();
  });
  canvas.addEventListener('pointerdown',event=>{ripple(locate(event));invalidate();});
  canvas.addEventListener('pointerleave',()=>{pointer=null;invalidate();});
  function render(now){
    frame=undefined;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#09080d';ctx.fillRect(0,0,width,height);
    if(!grid)return;
    const {motion,palette}=options(), t=motion?(now-start)/1000:20;
    const fit=Math.min((width-24)/grid.width,(height-48)/grid.height);
    const zoom=motion&&grid.focus ? ease((t-3.1)/2.6) : 0;
    const scale=Math.max(.2,fit*(1+zoom*(.29+.012*Math.sin(t*1.1))));
    const x=(width-grid.width*scale)/2+(grid.focus ? clamp(.5-grid.focus.x,-.24,.24)*grid.width*scale*zoom : 0);
    const y=(height-grid.height*scale)/2+(grid.focus ? clamp(.46-grid.focus.y,-.24,.24)*grid.height*scale*zoom : 0);
    snapshot={x,y,scale};
    const px=pointer?(pointer.x-x)/scale:-1e4, py=pointer?(pointer.y-y)/scale:-1e4;
    const blink=motion ? Math.max(0,1-Math.abs((Math.max(0,t-4.9)%5.8)-.2)/.16) : 0;
    rings=rings.filter(r=>now-r.time<900);
    const buckets=Array.from({length:24},()=>[]);
    ctx.font=Math.max(2,scale)+'px ui-monospace,Consolas,monospace';
    ctx.textAlign='center';ctx.textBaseline='middle';
    for(const c of grid.cells){
      let gx=c.px,gy=c.py,lum=c.luma,glyph=c.glyph;
      const arrival=.27+c.py/grid.height*2.28+c.seed*.47;
      const reveal=ease((t-arrival+.86)/.86);
      if(reveal<=0)continue;
      if(motion){
        if(reveal<1){
          gy-=(1-reveal)**2*(15+grid.height*.52);
          gx+=(1-reveal)*(c.seed-.5)*14;
          glyph=DUST[Math.floor((t*15+c.seed*6)%DUST.length)];
          lum*=reveal;
        } else {
          gy+=Math.sin(t*1.1+c.py*.02)*.25;
          if(c.hair){
            const wave=Math.sin(c.py*.21+c.px*.07-t*2.15);
            gx+=wave*(.6+c.py/grid.height*1.55);
            lum=clamp(lum+wave*.035,0,1);
          }
          if(c.eye){
            const {u,v}=c.eye;
            const gaze=pointer?clamp((pointer.x-width/2)/width,-.26,.26):.055*Math.sin(t);
            if(blink>.15 && v<blink*1.63-.91){
              lum=Math.abs(v-(blink*1.63-.91))<.24 ? .14 : .47;
            }else{
              const base=Math.exp(-8*(u*u+v*v));
              const shifted=Math.exp(-8*((u-gaze)**2+v*v));
              const shine=Math.exp(-50*((u-gaze+.12)**2+(v+.22)**2));
              lum=clamp(lum+(base-shifted)*.29+shine*.19,0,1);
            }
            glyph=RAMP[Math.round(lum**.8*(RAMP.length-1))];
          }
        }
        const dx=gx-px,dy=gy-py,d=Math.hypot(dx,dy),radius=110/scale;
        if(d<radius&&d>.05){
          const force=(1-d/radius)**2*(c.hair?2.1:.75);
          gx+=dx/d*force;gy+=dy/d*force;lum+=force*.045;
        }
        for(const r of rings){
          const age=(now-r.time)/900, dist=Math.hypot(gx-r.x,gy-r.y);
          const strength=Math.max(0,1-Math.abs(dist-age*170/scale)/(15/scale))*(1-age);
          if(strength>0&&dist>.1){
            gx+=(gx-r.x)/dist*strength;gy+=(gy-r.y)/dist*strength;lum+=strength*.15;
          }
        }
      }
      if(glyph===' '||lum<.035)continue;
      const sx=x+gx*scale,sy=y+gy*scale;
      if(sx<-10||sx>width+10||sy<-10||sy>height+10)continue;
      const bucket=clamp(Math.round(lum*(buckets.length-1)),1,buckets.length-1);
      buckets[bucket].push({sx,sy,glyph,color:c.color});
    }
    const tone=PALETTES[palette]??PALETTES.silver;
    for(let i=1;i<buckets.length;i++){
      const light=.18+.82*(i/(buckets.length-1))**.78;
      ctx.fillStyle='rgb('+tone.map(v=>Math.round(v*light)).join(',')+')';
      for(const item of buckets[i]){
        if(palette==='original')ctx.fillStyle='rgb('+item.color.map(v=>Math.round(clamp(v*.88+light*42,0,255))).join(',')+')';
        ctx.fillText(item.glyph,item.sx,item.sy);
      }
    }
    if(motion)invalidate();
  }
  return {
    setGrid(value){grid=value;invalidate();},
    replay(){start=performance.now();rings=[];invalidate();},
    invalidate
  };
}
