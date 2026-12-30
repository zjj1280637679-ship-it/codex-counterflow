 // One faceted navigation light and two inclined orbits. The rear and
 // front halves are sorted around the rotating double pyramid.
 function jewel(c,t){
   c.save()
   c.clearRect(0,0,c.canvas.width,c.canvas.height)
   c.scale(c.canvas.width/144,c.canvas.height/144);c.translate(72,72)
   const spin=t*tau*2.36, tilt=.16+.32*Math.sin(t*tau*2.1)
   const cool=light?'#167689':'#68eeff',gold=light?'#ad6220':'#ffdc99'
   glow(c,0,0,60,cool,.4)
   glow(c,0,0,33,light?'#eaffff':'#72bcff',.58)
   c.rotate(tilt)
   function band(i,front){
     const radius=i?25:32,yRadius=radius*(.29+.145*Math.cos(t*tau*1.2+i))
     const start=front?0:Math.PI,theta=spin*(i?-1:1)+.6
     const color=i?cool:gold
     c.save();c.rotate((i?1:-1)*(.59+Math.sin(t*tau*1.16)*.38))
     c.beginPath();c.ellipse(0,0,radius,yRadius,0,start,start+Math.PI)
     stroke(c,color+(front?'db':'77'),i?.62:.85)
     c.beginPath();c.ellipse(0,0,radius+2,yRadius+.8,0,start+.1,start+.95)
     stroke(c,color+'a6',.5)
     for(let k=0;k<3;k++){
       const a=theta+k*tau/3
       if((Math.sin(a)>0)!==front)continue
       const u=Math.cos(a)*radius,v=Math.sin(a)*yRadius
       glow(c,u,v,k?3:6,color,k?.54:.8);circle(c,u,v,k?.69:1.38,k?color:'#fffaeb')
       if(!k)flare(c,u,v,2.5,'#fffeef')
     }
     c.restore()
   }
   band(0,false);band(1,false)
   const ct=Math.cos(tilt*.68),st=Math.sin(tilt*.68)
   const vertex=(a,b,d)=>[a,ct*b-st*d,st*b+ct*d]
   const middle=Array.from({length:6},(_,i)=>{
     const a=i*tau/6+spin
     return vertex(11.2*Math.cos(a),0,11.2*Math.sin(a))
   })
   const facets=[]
   for(let i=0;i<6;i++)for(const top of [-1,1]){
     const p=vertex(0,top*21.5,0),a=middle[i],b=middle[(i+1)%6]
     facets.push({z:p[2]+a[2]+b[2],p,a,b,top,i})
   }
   for(const {p,a,b,top,i} of facets.sort((a,b)=>a.z-b.z)){
     const k=Math.sin(spin+(i+.5)*tau/6+.84)*.5+.5
     const tone=top<0?['#1d6292','#42bfcf','#a0f9f9','#ffffff']:['#102954','#30589a','#548ace','#a3e1e8']
     const face=gradient(c.createLinearGradient(p[0],p[1],b[0],b[1]),[[0,top<0?'#f2ffff':'#78dbff'],[.82,tone[Math.floor(3.999*k)]],[1,top<0?'#baeeff':'#526db2']])
     c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.closePath()
     c.fillStyle=face;c.fill();stroke(c,'#e4fcffb3',.45)
   }
   c.beginPath();c.moveTo(0,-22);c.lineTo(0,22);stroke(c,'#ffffffa3',.6)
   for(const sign of [-1,1]){
     circle(c,0,sign*23,1.2,gold);flare(c,0,sign*28,1.8,gold)
   }
   band(1,true);band(0,true)
   glow(c,0,0,12,'#d4ffff',.72)
   flare(c,0,0,4.9+1.35*Math.sin(t*tau*5),'#ffffff')
   c.restore()
 }
 function impact(c,u,mode){
   const near=mode==='near',floor=mode==='environment'
   const tone=light?'#06738e':floor?'#ffda99':'#93f1ff'
   c.save();c.clearRect(0,0,c.canvas.width,c.canvas.height)
   const unit=c.canvas.width/200
   c.translate(c.canvas.width*.5,c.canvas.height*.5);c.scale(unit,unit)
   if(floor)c.scale(1,.28)
   else c.rotate(-.32)
   const r=7+78*(1-(1-u)**2.6)
   glow(c,0,0,26+24*u,tone,.65*(1-u))
   for(let i=0;i<3;i++){
     const radius=r*(1-.12*i)
     c.beginPath();c.ellipse(0,0,radius,radius*(near?1:.81),0,0,tau)
     c.globalAlpha=(1-u)**1.7*(i?.45:.9)
     stroke(c,tone,i?.68:1.35)
   }
   const rng=random(727)
   for(let i=0;i<(near?42:19);i++){
     const a=rng()*tau,d=r*(.37+.78*rng()),b=d*(.91+.08*rng())
     c.globalAlpha=(1-u)*rng()
     c.beginPath();c.moveTo(Math.cos(a)*b,Math.sin(a)*b);c.lineTo(Math.cos(a)*d,Math.sin(a)*d)
     stroke(c,i%3?tone:light?'#b56d29':'#ffda96',rng()+.35)
   }
   c.restore()
 }
