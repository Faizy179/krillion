/* Pixel-sized, layered scenery. The whole dive follows one animation clock. */
const Sea = (() => {
  const canvas=document.querySelector('#waves');
  const ctx=canvas.getContext('2d');
  const root=document.documentElement;
  const swimmer=document.getElementById('swimmer');
  const pointer=document.getElementById('pointer');
  let W,H,screen,scale,still=false,start=0,last=0,time=0,frame,dive=false,depth=0;
  const stars=Array.from({length:60},()=>[Math.random(),Math.random(),Math.random()]);
  const fish=Array.from({length:22},(_,i)=>[Math.random(),Math.random(),i%3?1:-1,Math.random()]);
  const birds=[[.244,.234,1],[.269,.20,.7],[.216,.219,.65],[.774,.336,.9],[.805,.322,.62]];
  function rect(x,y,w,h,color){
    ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h))
  }
  function resize(){
    const size=canvas.getBoundingClientRect();
    scale=Math.max(1.25,Math.min(size.width/410,size.height/445,3.2));
    canvas.width=W=Math.round(size.width/scale);
    canvas.height=H=Math.round(size.height/scale);
    screen=H*.534;lastDepth=NaN;
    if(still) render(last);
  }
  function bubble(x,y,r,alpha){
    ctx.globalAlpha=alpha;
    const c='#8cefff';
    if(r<1){rect(x,y,1,1,c);return}
    rect(x-r+1,y-r,2*r-1,1,c);rect(x-r,y-r+1,1,2*r-1,c);
    rect(x+r,y-r+1,1,2*r-1,c);rect(x-r+1,y+r,2*r-1,1,c);
    rect(x-r+1,y-r+1,1,1,'#fff');
  }
  function swim(x,y,s,dir,t,c){
    ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(dir*s,s);
    rect(-4,-1,8,3,c);rect(-2,-2,5,5,c);rect(-6,-1,2,3,c);
    if(Math.sin(t*4)>-.4){rect(-7,-2,1,5,c);rect(-8,-2,1,1,c);rect(-8,2,1,1,c)}
    rect(-1,-3,2,1,c);rect(2,-1,1,1,'#5cb2d3');ctx.restore();
  }
  // The camera follows the measured depth. Ruler labels and the horizon
  // use the same distance scale, so each 100 metres covers a quarter screen.
  const marks=document.getElementById('marks');
  const flecks=Array.from({length:190},()=>[Math.random(),Math.random(),Math.random()]);
  let displayDepth=0,lastDepth=NaN,lastTick=NaN,flight=null;
  let pose=0,targetPose=0,prevMs=0;
  // Recycle just eight ruler sections. No DOM rebuilds or layout reads while diving.
  const scales=Array.from({length:8},(_,i)=>{
    const el=document.createElement('span');
    el.style.top=(i*25)+'%';marks.append(el);return el;
  });
  function gauge(d,sky,eye){
    if(d===lastDepth)return;
    lastDepth=d;
    const block=Math.floor(d/100)-2;
    if(lastTick!==block){
      scales.forEach((el,i)=>{
        const tick=(i+block)*100;
        el.hidden=tick<=0;el.classList.remove('aligned');
        el.textContent='-'+tick+'m';
      });
      lastTick=block;
    }
    // Keep the pink player marker readable as a major tick passes it.
    const near=Math.round(d/100);
    for(const i of [2,3])scales[i].classList.toggle('aligned',i+block===near&&Math.abs(d-near*100)<7);
    const pos=eye*100;
    marks.style.transform='translate3d(0,'+(pos+(block*100-d)/4)+'%,0)';
    if(pointer.style.top!==pos+'%')pointer.style.top=pos+'%';
    const light=sky>H*.089?'#233959':'#c3d5ec';
    if(root.style.getPropertyValue('--progress-color')!==light)root.style.setProperty('--progress-color',light);
  }
  function kelp(x,h,wide,side,t,c,alpha){
    ctx.fillStyle=c;ctx.globalAlpha=alpha;ctx.beginPath();
    for(let i=0;i<10;i++){
      const f=i/10,dx=side*(Math.sin(f*5+t*.52+x)*h*.028*f+f*h*.065);
      const xx=x+dx, yy=H-h*f;
      ctx.rect(xx-wide*.33,yy-h*.12,wide*.66,h*.135);
      if(!i)continue;
      const sign=i%2?side:-side;
      for(let j=0;j<6;j++){
        const w=wide*(1-.5*f)*(j===5?.7:1.16);
        ctx.rect(xx+sign*wide*j*.76*(1-.54*f)-w*.5,yy-h*(.01*j+.003*j*j),w,h*.054);
      }
    }
    ctx.fill();
  }
  function seabed(t,d){
    const visible=Math.min(1,d/260);
    if(visible===0)return;
    const sway=Math.sin(d*.009)*.07;
    kelp(W*.206,H*(.23+sway)*visible,W*.0036,-1,t,'#06192f',.58);
    kelp(W*.948,H*(.36+sway)*visible,W*.0056,-1,t,'#05152d',.62);
    kelp(W*.07,H*(.49-sway)*visible,W*.007,1,t,'#030e22',.86);
    kelp(W*.987,H*(.21-sway)*visible,W*.004,-1,t,'#061327',.8);
    ctx.globalAlpha=1;
  }
  function swimTrail(d,sky,t,dt,progress,speed){
    if(flight)pose=flight.startPose+(1-flight.startPose)*progress;
    else pose=still?targetPose:targetPose+(pose-targetPose)*Math.exp(-dt*.0075);
    const fx=Math.max(.034,38/(W*scale))+(W>H?.126:.026)*pose;
    const fy=.78-.52*pose+.10*speed;
    const x=fx*W,y=fy*H;
    const rotation=speed*26+Math.sin(t*1.8)*4;
    swimmer.style.transform='translate3d('+x*scale+'px,'+y*scale+'px,0) translate(-50%,-50%) rotate('+rotation+'deg)';
    if(still||H*scale<=430)return;
    for(let i=0;i<9;i++){
      const f=(t*.48+i/9)%1;
      const yy=y-f*(H*.135+speed*H*.2);
      if(yy>sky+1)bubble(x-3-f*9+Math.sin(i+t*2.1)*1.5,yy,i%3===0?1:0,(1-f)*.67);
    }
    if(speed>.01){
      for(let i=0;i<36;i++){
        const f=(t*.9+i*.173)%1;
        const bx=x-Math.sin(i*2.37)*(3+f*13)-f*W*.052;
        const by=y-f*H*.34;
        if(by>sky)bubble(bx,by,i%6===0?2:i%3===0?1:0,speed*(1-f)*.74);
      }
    }
  }
  function boat(t,y){
    const px=Math.max(.52,Math.min(2.25,W/278,H/159));
    const x=W*(W/H<.9?.34:.3)+Math.sin(.32*t)*1.7;
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y+Math.sin(t*1.6)*.8));
    ctx.scale(px,px);
    const ink='#0a2034';
    rect(-1,-19,1,17,ink);
    const wave=Math.round(Math.sin(3*t)*.55);
    rect(-3,-18,2,4,'#f65e8d');rect(-5,-17,2,3,'#f65e8d');rect(-7,-16+wave,2,2,'#f65e8d');
    rect(-5,-8,10,1,ink);rect(-4,-7,1,4,ink);rect(-2,-7,1,4,ink);rect(0,-7,1,4,ink);
    rect(2,-7,2,4,ink);rect(-4,-5,8,2,ink);
    rect(-13,-4,2,2,ink);rect(-14,-3,26,2,ink);
    rect(7,-5,8,1,ink);rect(7,-4,6,1,ink);
    rect(-13,-1,23,2,ink);rect(-12,1,19,1,ink);
    ctx.restore();
  }
  function openWater(ms,dt){
    const t=time;
    const u=flight&&!still?Math.min(1,Math.max(0,(ms-flight.start)/flight.duration)):1;
    const k=u*u*(3-2*u),speed=flight?4*k*(1-k):0;
    if(flight){
      displayDepth=flight.from+(depth-flight.from)*k;
      flight.onFrame(displayDepth);
    }
    const d=displayDepth,eye=.25+.175*Math.max(0,Math.min(1,(d-100)/200)),sky=H*(eye-d/400);
    const deepness=Math.min(1,d/4700);
    ctx.globalAlpha=1;
    if(sky>-3){
      const light=ctx.createLinearGradient(0,sky-H*.25,0,sky);
      light.addColorStop(0,'#d8eef5');light.addColorStop(1,'#f3fcff');
      ctx.fillStyle=light;ctx.fillRect(0,0,W,Math.max(0,sky+4));
      boat(t,sky);
    }
    const top=Math.max(-5,sky);
    const water=ctx.createLinearGradient(0,top,0,H);
    water.addColorStop(0,'#123a59');water.addColorStop(.26,'#1d557c');water.addColorStop(.57,'#1a486c');water.addColorStop(.83,'#102942');water.addColorStop(1,'#060f21');
    ctx.fillStyle=water;
    if(top<=-4){ctx.fillRect(0,0,W,H)}else{
    ctx.beginPath();ctx.moveTo(0,H);
    for(let x=0;x<W+3;x+=2){
      ctx.lineTo(x,top+Math.sin(x*.043+t*.68)*1.12+Math.sin(x*.089-t*.51)*.5);
    }
    ctx.lineTo(W,H);ctx.closePath();ctx.fill();
    }
    // Refracted light and two layers of vegetation scroll at different rates.
    ctx.save();
    ctx.beginPath();ctx.rect(0,top+2,W,H);ctx.clip();
    for(let i=0;i<7;i++){
      const x=W*(.1+i*.135+.015*Math.sin(t*.2+i+d*.00065));
      ctx.fillStyle='#65d6f3';ctx.globalAlpha=.018+.012*Math.sin(t*.55+i);
      ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x+W*.06,top);
      ctx.lineTo(x+W*(.18-.03*i),H);ctx.lineTo(x+W*(.07-.03*i),H);ctx.closePath();ctx.fill();
    }
    ctx.restore();seabed(t,d);
    if(deepness){
      ctx.globalAlpha=Math.min(.87,Math.sqrt(deepness)*.73);
      rect(0,Math.max(0,sky+2),W,H,'#01091b');
      ctx.globalAlpha=1;
    }
    for(const [x,y,z] of flecks){
      const fy=H*(1-((y+t*.006*(.3+z)+d*(.0006+z*.0014))%1));
      if(fy<=sky+2)continue;
      ctx.globalAlpha=.07+.23*z;
      const fx=x*W+Math.sin(t*.4+z*15)*1.8;
      if(z>.98)bubble(fx,fy,1,.28);
      else{ctx.fillStyle='#9fceec';ctx.fillRect(fx,fy,.7+z*.4,.75+speed*z*5)}
    }
    for(let i=0;i<fish.length;i++){
      const [x,y,dir,z]=fish[i];
      const fy=H*((y+1-(d*.0013)%1)%1)+Math.sin(t*.69+i*2)*1.6;
      if(fy<sky+5)continue;
      const fx=(((x*(W+40)+t*(1.4+z*3)*dir)%(W+40)+W+40)%(W+40))-20;
      ctx.save();ctx.translate(fx,fy);
      const size=(.55+z*.62)*(W<300?1.4:1);
      ctx.scale(size*dir,size);ctx.fillStyle=deepness>.38?'#3b93ba':'#020e1e';
      ctx.globalAlpha=(deepness>.38?.3:.7)*(1-.83*pose*Math.max(0,1-Math.abs(fx/W-.5)*4));
      ctx.beginPath();ctx.ellipse(0,0,4.3,1.8,0,0,2*Math.PI);ctx.fill();
      const fin=1.55+Math.sin(t*3.5+i)*.48;
      ctx.beginPath();ctx.moveTo(-3,0);ctx.lineTo(-6,-fin);ctx.lineTo(-6,fin);ctx.fill();
      ctx.restore();
    }
    swimTrail(d,sky,t,dt,k,speed);
    ctx.globalAlpha=1;gauge(d,sky,eye);
    if(flight&&u>=1){
      const end=flight.done;flight=null;end();
    }
  }
  function render(ms){
    const dt=Math.min(70,Math.max(0,ms-prevMs));prevMs=ms;
    time=still?0:ms/1000;last=ms;
    ctx.clearRect(0,0,W,H);
    if(dive&&document.body.classList.contains('playing')){
      openWater(ms,dt);
      if(!still)frame=requestAnimationFrame(render);
      return;
    }
    const t=time, ratio=Math.min(1,(ms-start)/850),k=still?1:ratio*ratio*(3-2*ratio);
    const progress=dive?k:1-k;
    const surface=screen-H*progress;
    ctx.globalAlpha=1;
    if(surface>0){
      for(let i=0;i<42;i++){
        const x=(i*127+Math.sin(t*1.5+i)*3)%W,y=surface+Math.sin(t*2+i)*1.2+(i%5)-2;
        ctx.globalAlpha=Math.max(0,Math.sin(t*2.4+i*43))*.9;
        rect(x,y,2+i%9,1,'#edfffd');
        if(i%2)rect(x+3,y-1,2,1,'#b7ffff');
      }
      for(const [ix,iy,z] of birds){
        if(W/H<1.22) continue;
        const x=W*ix+Math.sin(t*.2+ix*3)*6,y=iy*H-H*progress+Math.sin(t*.38+iy*200)*2;
        ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(z,z);ctx.globalAlpha=.92;
        const c='#145178', u=Math.sin(t*2.2+ix*90)>.65?1:-1;
        rect(-1,0,2,1,c);rect(-3,u,2,1,c);rect(1,u,2,1,c);rect(-5,2*u,2,1,c);rect(3,2*u,2,1,c);
        ctx.restore()
      }
    }
    stars.forEach(([x,y,z],i)=>{
      const span=H-Math.max(surface,0);
      const by=H-(((y+t*(.012+z*.04))%1)*span);
      const bx=W*x+Math.sin(t+z*9)*2;
      if(by<surface+4 || (Math.abs(bx-W/2)<W*.21 && !dive))return;
      bubble(bx,by,z>.9?2:z>.75?1:0,(.24+.42*y)*Math.min(1,(by-surface)/18));
    });
    ctx.globalAlpha=1;
    for(let i=0;i<fish.length;i++){
      const [x,y,d,z]=fish[i];
      const fy=(dive?H*(.12+y*.8):screen+H*(.06+.27*y));
      const fx=((x*(W+50)+t*(4+z*4)*d+W*50)%(W+50))-25;
      if(!dive&&(i>11||Math.abs(fx-W/2)<W*.24))continue;
      ctx.globalAlpha=dive?.32:.5;
      swim(fx,fy,Math.round(z*1.2)+1,d,t+x,dive?'#001438':'#043661');
    }
    ctx.globalAlpha=1;
    if(!still)frame=requestAnimationFrame(render);
  }
  function update(meters){
    flight=null;depth=displayDepth=meters;
    root.style.setProperty('--depth',String(depth/7000));
    if(still)render(last);
  }
  function descend(meters,onFrame,done){
    const duration=940+Math.min(570,(meters-displayDepth)*.64);
    depth=meters;targetPose=1;
    flight={from:displayDepth,startPose:pose,start:performance.now(),duration,onFrame,done};
    if(still)render(last);
  }
  function settle(){
    if(!flight)return;
    const end=flight.done;
    displayDepth=depth;flight=null;pose=1;end();
  }
  function result(active){
    targetPose=active?1:0;
    if(still)render(last);
  }
  function scene(under){
    if(under!==dive)start=performance.now();
    dive=under;pose=targetPose=0;lastDepth=NaN;
    document.body.id=dive?'deep':'surface';update(0);
  }
  function motion(enabled){
    still=!enabled;document.body.classList.toggle('still',still);
    cancelAnimationFrame(frame);last=0;render(performance.now());
  }
  addEventListener('resize',resize);
  new ResizeObserver(resize).observe(canvas);
  resize();start=-1000;
  return {scene,update,motion,descend,settle,result};
})();
