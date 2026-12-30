 function random(seed){
   return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 }
 function gradient(g,stops){for(const [p,c] of stops)g.addColorStop(p,c);return g}
 function circle(c,x,y,r,fill){
   c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
 }
 function glow(c,x,y,r,color,alpha=1){
   if(r<.04||alpha<=0)return
   const g=gradient(c.createRadialGradient(x,y,0,x,y,r),[[0,color],[.19,color+'8a'],[.55,color+'27'],[1,color+'00']])
   c.save();c.globalAlpha*=alpha;circle(c,x,y,r,g);c.restore()
 }
 function stroke(c,color,width=.7){
   c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 function flare(c,x,y,size,col){
   c.save();c.translate(x,y);c.scale(size,size)
   c.beginPath();c.moveTo(0,-1.35)
   for(let i=0;i<4;i++){
     c.quadraticCurveTo(.035,-.04,1.35,0);c.rotate(Math.PI/2)
   }
   c.fillStyle=col;c.fill();c.restore()
 }
