// Authored mesh coordinates. Wing tips use this same local coordinate system.
const wingSpace=278
// Hinged, cambered wings. Each vein and spot lives on the same surface as its wing.
function makeMorpho(node) {
  // Keep the hundreds of tiny vein and scale paths on the small CPU-backed surface.
  const g=node.getContext('2d',{willReadFrequently:true}), pi=Math.PI,{sin,cos}=Math
  const fore=[
    [3,-7],[16,-42,60,-79,93,-79],[105,-79,101,-69,99,-62],
    [103,-57,97,-52,98,-48],[101,-43,96,-40,95,-36],
    [97,-31,93,-26,91,-24],[93,-16,84,-14,82,-10],
    [81,-6,72,-4,66,-1],[50,6,26,6,4,0],[3,-7]
  ]
  const hind=[
    [4,-4],[26,-4,59,-21,73,-11],[85,-6,81,6,78,12],
    [81,20,76,23,72,26],[74,32,68,37,62,38],
    [61,46,55,49,50,49],[46,55,42,57,38,55],
    [34,63,26,58,23,56],[13,57,10,47,7,39],[3,24,4,3,4,-4]
  ]
  const cells=[
    [[5,-6],[30,-41,61,-69,92,-75],[70,-59,31,-15,5,-6]],
    [[8,-7],[33,-28,55,-48,83,-61],[90,-45,71,-36,62,-31],[34,-13,26,-11,8,-7]],
    [[8,1],[34,-3,57,-4,71,4],[72,21,52,40,32,45],[11,36,16,21,8,1]]
  ]
  const foreTips=[[93,-76],[98,-59],[97,-45],[94,-32],[91,-20],[82,-10],[71,-4],[53,2]]
  const hindTips=[[77,13],[72,25],[62,38],[50,49],[38,55],[24,56],[11,50]]
  function veins(tips,front){
    const root=front?[4,-6]:[5,1],fork=front?[43,-26]:[34,15]
    return tips.map(([u,v],i)=>{
      const t=i/(tips.length-1)
      const a=fork[0]-(t-.5)*(front?18:29),b=fork[1]+(t-.5)*(front?23:14)
      return [root,[root[0]+10,root[1]+(front?-3:1),a*.79,b*.82,a,b],[a*1.2,b*1.22,u*.83,v*.81,u,v]]
    })
  }
  const foreVeins=veins(foreTips,true),hindVeins=veins(hindTips,false)
  const dust=[]
  let seed=4757
  for(let i=0;i<195;i++){
    seed=(seed*16807)%2147483647
    const u=seed/2147483647
    seed=(seed*16807)%2147483647
    dust.push([u*99,seed/2147483647*140-80,.17+.34*(i%5)/5])
  }
  // Only the two emitted tips escape the drawing call. Reuse three control points for paths.
  const p0=[0,0],p1=[0,0],p2=[0,0]
  function contour(P,list,fill,ink,weight){
    P(list[0][0],list[0][1],p0)
    g.beginPath();g.moveTo(p0[0],p0[1])
    for(let i=1;i<list.length;i++){
      const a=list[i]
      P(a[0],a[1],p0)
      if(a.length===6){
        P(a[2],a[3],p1);P(a[4],a[5],p2)
        g.bezierCurveTo(p0[0],p0[1],p1[0],p1[1],p2[0],p2[1])
      }else g.lineTo(p0[0],p0[1])
    }
    if(fill){g.closePath();g.fillStyle=fill;g.fill()}
    if(ink){g.strokeStyle=ink;g.lineWidth=weight;g.stroke()}
  }
  function tint(P,a,b,stops){
    P(a[0],a[1],p0);P(b[0],b[1],p1)
    const c=g.createLinearGradient(p0[0],p0[1],p1[0],p1[1])
    for(const [pos,col] of stops)c.addColorStop(pos,col)
    return c
  }
  function bead(P,u,v,rx,ry,color,slant=0){
    const x=rx*cos(slant),y=rx*sin(slant),a=-ry*sin(slant),b=ry*cos(slant)
    const o=P(u,v,p0),p=P(u+x,v+y,p1),q=P(u+a,v+b,p2)
    g.save();g.transform(p[0]-o[0],p[1]-o[1],q[0]-o[0],q[1]-o[1],o[0],o[1])
    g.beginPath();g.arc(0,0,1,0,2*pi);g.fillStyle=color;g.fill();g.restore()
  }
  return function paintMorpho({heading,pitch,bank,stroke,near,light,pixels}){
    let res=wingResolution[0][1]
    for(let i=1;i<wingResolution.length&&pixels>wingResolution[i][0];i++)res=wingResolution[i][1]
    if(node.width!==res)node.width=node.height=res
    g.setTransform(res/wingSpace,0,0,res/wingSpace,res/2,res/2);g.clearRect(-wingSpace/2,-wingSpace/2,wingSpace,wingSpace)
    g.lineJoin='round';g.lineCap='round'
    const co=cos(heading),si=sin(heading),cp=cos(pitch),sp=sin(pitch),cb=cos(bank),sb=sin(bank)
    // Positive world Z is toward the eye. Fold, bank, pitch and project in that order.
    function project(x,y,z,out){
      const X=x*cb-z*sb,V=z*cb+x*sb,Y=y*cp-V*sp,Z=y*sp+V*cp,k=525/(525-Z)
      out[0]=(X*co-Y*si)*k;out[1]=(Y*co+X*si)*k
      return out
    }
    const sides=bank<0?[1,-1]:[-1,1],emitters=[]
    for(const side of sides)for(const front of [false,true]){
      const phase=stroke-(front?0:.34)+side*bank*.21
      const beat=sin(phase)+.09*sin(2*phase)
      const tilt=.29+beat*(.98-.29*near)*(front?1:.86)
      const rim=tilt+bank*side
      const gleam=cos(rim-.42+side*.26)
      const bend=.18*cos(phase),lift=4.3*sin(phase-.75)
      function P(u,v,out){
        const r=Math.max(0,u-3)
        const a=tilt-bend*(r/96)+.0016*v
        return project(side*(3+r*cos(a)),v+lift*(r/100),
          r*sin(a)+.0026*r*(91-r)-.0015*v*v,out)
      }
      if(front)emitters[side===1?1:0]=P(95,-51,[])
      const shape=front?fore:hind
      const glow=Math.max(0,Math.min(1,gleam))
      const iridescent='rgb('+(31+22*glow)+','+(159+60*glow)+','+(228+15*glow)+')'
      const field=tint(P,[4,front?-4:4],front?[90,-41]:[59,40],[
        [0,'#07233d'],[.14,'#194cac'],[.36,'#057bdd'],[.59,iridescent],
        [.75,'#0c98ec'],[.85,'#2150ba'],[.903,'#0d2455'],[1,'#070d22']])
      contour(P,shape,field,'#05142b',1.9)
      if(pixels<19)continue
      g.save();g.clip()
      if(front){
        contour(P,cells[0],'#b6ffff6b')
        contour(P,cells[1],'#54eaff58')
        contour(P,[[52,-53],[75,-65,87,-51,79,-34],[86,-21,75,-12,64,0],[99,-3],[119,-87],[75,-89]],'#07142af0')
        contour(P,[[11,-14],[38,-48,71,-69,94,-75],[55,-66,32,-42,11,-14]],'#9af9ff85')
      }else{
        contour(P,cells[2],'#80fff969')
        contour(P,[[3,16],[27,68,61,34,73,7],[77,-3,76,-16,75,-24],[89,-19],[97,74],[0,70]],'#09152c')
      }
      const tips=front?foreTips:hindTips,branches=front?foreVeins:hindVeins
      for(let i=0;i<tips.length;i++){
        const [u,v]=tips[i]
        contour(P,branches[i],null,'#aefaff4a',2.55)
        g.strokeStyle='#061f5299';g.lineWidth=.96;g.stroke()
        if(i>0&&i<tips.length-1){
          bead(P,u*.937,v*.915,1.25,1.69,'#fce9b4',.21)
          bead(P,u*.89,v*.86,.84,1.15,'#93ddff',.21)
        }
      }
      contour(P,front?[[5,-9],[22,-28,48,-44,51,-37],[52,-28,36,-11,7,-6]]:
        [[6,2],[26,1,46,8,43,14],[32,24,14,11,6,2]],null,'#0a397dbd',1.14)
      if(front){
        for(const [u,v,r] of [[78,-62,3.5],[84,-53,3.1],[86,-44,2.15],[85,-36,1.46],[92,-67,1.4]]){
          bead(P,u,v,r*1.36,r*.65,'#ffedbf',-.8)
        }
      }else{
        for(const [u,v,r] of [[49,39,4.4],[35,46,5.6],[24,47,2.4]]){
          bead(P,u,v,r,r*.9,'#ffac36')
          bead(P,u-1,v-.94,r*.78,r*.78,'#0b0f26')
          bead(P,u-1,v-1,r*.52,r*.31,'#6cdaff')
          bead(P,u,v-2,.69,.69,'#fff')
        }
      }
      if(pixels>98){
        g.fillStyle='#c2fcff98'
        for(const [u,v,r] of dust){
          if(front?v>5:v<-11)continue
          P(u,v,p0);g.fillRect(p0[0],p0[1],r*1.4,r)
        }
      }
      g.globalAlpha=Math.min(1,.08+.48*gleam*gleam)
      const d=46+19*sin(rim)
      const sheen=tint(P,[d-25,9],[d+25,-9],[[0,'#73faff00'],[.52,'#bffeff9c'],[1,'#73fcff00']])
      g.fillStyle=sheen;g.fillRect(-139,-139,278,278)
      g.globalAlpha=.18+.32*(1-gleam)
      g.fillStyle=light?'#0f2772':'#11216b';g.fillRect(-139,-139,278,278)
      g.restore()
      contour(P,shape,null,'#b9fdffca',.84)
      if(front)contour(P,[[4,-9],[18,-44,66,-80,94,-79]],null,'#ffecad',1.02)
    }
    const body=(u,v,out)=>project(u,v,3.6-.005*v*v,out)
    for(const s of sides){
      const end=[s*(18+1.7*cos(stroke)),-41]
      contour(body,[[s*1.7,-13],[s*3,-24,s*10,-37,...end]],null,'#041228',1.1)
      bead(body,...end,1.02,2.24,'#0c2442',s*.8)
      bead(body,end[0],-42,.77,.85,'#ffe7a3')
    }
    const gloss=tint(body,[-4,0],[4,0],[[0,'#070d1e'],[.27,'#226b83'],[.48,'#1a384f'],[1,'#050c21']])
    bead(body,0,13,3.6,18.6,gloss)
    for(let i=0;i<7;i++)contour(body,[[-2.6+i*.16,7+i*3.24],[0,8+i*3.24],[2.6-i*.16,7+i*3.24]],null,'#b7daed88',.8)
    bead(body,0,-3,5.02,10.4,gloss);bead(body,0,-14,4.23,4.7,'#070d1f')
    for(const s of sides){
      bead(body,s*3.23,-15,1.78,2.38,'#152c40')
      bead(body,s*3.23,-16,.69,.85,'#ffdda0')
      bead(body,s*3,-6,.65,3,'#72bed4')
    }
    return emitters
  }
}
