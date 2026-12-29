// CPU rendering for browsers without WebGL 2. Consume the same animated
// Three.js scene so controls, picking and combat have one source of truth.
window.createSoftwareRenderer=function(THREE){
  const surface=document.createElement('canvas');
  const ctx=surface.getContext('2d',{alpha:false});
  if(!ctx)return null;
  surface.className='software-view';
  surface.setAttribute('aria-hidden','true');
  let w,h,frame,pixels,depth;
  const view=new THREE.Matrix4(),transform=new THREE.Matrix4();
  const instance=new THREE.Matrix4(),model=new THREE.Matrix4();
  const normal=new THREE.Matrix3(),colors=new WeakMap();
  let vertices=new Float32Array(4096);
  const translucent=[],lines=[];

  function setSize(width,height){
    const scale=Math.min(1.5,Math.sqrt(1000000/Math.max(1,width*height)));
    w=surface.width=Math.max(1,Math.round(width*scale));
    h=surface.height=Math.max(1,Math.round(height*scale));
    frame=ctx.createImageData(w,h);
    pixels=frame.data;
    depth=new Float32Array(w*h);
  }

  // Interpolate depth and lighting with screen-space barycentric weights.
  function triangle(a,b,c,r,g,blue,alpha,twoSided,overlay){
    const v=vertices;
    const x=v[a],y=v[a+1],bx=v[b],by=v[b+1],cx=v[c],cy=v[c+1];
    const dx=bx-x,dy=by-y,ex=cx-x,ey=cy-y;
    const area=dx*ey-dy*ex;
    if((!twoSided&&area>=0)||Math.abs(area)<.001)return;
    const left=Math.max(0,Math.ceil(Math.min(x,bx,cx)));
    const right=Math.min(w-1,Math.floor(Math.max(x,bx,cx)));
    const top=Math.max(0,Math.ceil(Math.min(y,by,cy)));
    const bottom=Math.min(h-1,Math.floor(Math.max(y,by,cy)));
    if(left>right||top>bottom)return;
    const du=ey/area,dv=-dy/area;
    const z=v[a+2],zb=v[b+2]-z,zc=v[c+2]-z;
    const l=v[a+3],lb=v[b+3]-l,lc=v[c+3]-l;
    const keep=1-alpha;
    for(let j=top;j<=bottom;j++){
      let u=((left-x)*ey-(j-y)*ex)/area,t=((j-y)*dx-(left-x)*dy)/area;
      for(let i=left;i<=right;i++,u+=du,t+=dv){
        if(u<0||t<0||u+t>1)continue;
        const k=j*w+i,d=z+u*zb+t*zc;
        if(!overlay&&d>=depth[k])continue;
        const p=k*4,s=(l+u*lb+t*lc)*alpha;
        if(alpha===1){
          depth[k]=d;
          pixels[p]=r*s;pixels[p+1]=g*s;pixels[p+2]=blue*s;
        }else{
          pixels[p]=r*s+keep*pixels[p];
          pixels[p+1]=g*s+keep*pixels[p+1];
          pixels[p+2]=blue*s+keep*pixels[p+2];
        }
      }
    }
  }

  function mesh(object,matrix){
    const geometry=object.geometry,mat=object.material;
    const pos=geometry.attributes.position.array,normals=geometry.attributes.normal?.array;
    const index=geometry.index?.array;
    const m=transform.multiplyMatrices(view,matrix).elements;
    const n=normal.getNormalMatrix(matrix).elements;
    const lit=normals&&!mat.isMeshBasicMaterial;
    const count=pos.length/3;
    if(vertices.length<count*4)vertices=new Float32Array(count*4);
    const v=vertices;
    for(let i=0,k=0;i<pos.length;i+=3,k+=4){
      const x=pos[i],y=pos[i+1],z=pos[i+2];
      const d=m[3]*x+m[7]*y+m[11]*z+m[15];
      if(d<.1)return;
      v[k]=(1+(m[0]*x+m[4]*y+m[8]*z+m[12])/d)*w*.5;
      v[k+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])/d)*h*.5;
      v[k+2]=-1/d;
      if(!lit){v[k+3]=1;continue}
      const a=normals[i],b=normals[i+1],c=normals[i+2];
      const nx=n[0]*a+n[3]*b+n[6]*c,ny=n[1]*a+n[4]*b+n[7]*c,nz=n[2]*a+n[5]*b+n[8]*c;
      const length=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;
      const diffuse=Math.max(0,(-.38*nx+.78*ny+.49*nz)/length);
      v[k+3]=.65+.14*ny/length+.46*diffuse+.22*mat.metalness*diffuse**8;
    }
    let rgb=colors.get(mat);
    if(!rgb){
      const color=mat.color.clone().convertLinearToSRGB();
      rgb=[color.r*255,color.g*255,color.b*255];colors.set(mat,rgb);
    }
    const end=index?index.length:count;
    for(let i=0;i<end;i+=3){
      const a=index?index[i]:i,b=index?index[i+1]:i+1,c=index?index[i+2]:i+2;
      triangle(a*4,b*4,c*4,rgb[0],rgb[1],rgb[2],mat.opacity,mat.side===THREE.DoubleSide,!mat.depthTest);
    }
  }

  function draw(object){
    if(!object.isInstancedMesh)return mesh(object,object.matrixWorld);
    for(let i=0;i<object.count;i++){
      object.getMatrixAt(i,instance);
      mesh(object,model.multiplyMatrices(object.matrixWorld,instance));
    }
  }

  function line(object){
    const points=object.geometry.attributes.position,p=new THREE.Vector3();
    transform.multiplyMatrices(view,object.matrixWorld);
    ctx.strokeStyle=object.material.color.getStyle();
    ctx.globalAlpha=object.material.opacity;
    ctx.lineWidth=object.renderOrder?2:1;
    ctx.beginPath();
    for(let i=0;i<points.count;i++){
      p.fromBufferAttribute(points,i).applyMatrix4(transform);
      const x=(p.x+1)*w*.5,y=(1-p.y)*h*.5;
      if(!i||(object.isLineSegments&&i%2===0))ctx.moveTo(x,y);
      else ctx.lineTo(x,y);
    }
    ctx.stroke();
  }

  function render(scene,camera){
    camera.updateMatrixWorld();scene.updateMatrixWorld();
    view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    depth.fill(Infinity);
    for(let i=0;i<pixels.length;i+=4){
      pixels[i]=14;pixels[i+1]=25;pixels[i+2]=22;pixels[i+3]=255;
    }
    lines.length=translucent.length=0;
    const eye=camera.matrixWorldInverse.elements;
    scene.traverseVisible(object=>{
      if(object.isLine)lines.push(object);
      if(!object.isMesh||!object.material.visible)return;
      if(!object.material.transparent)return draw(object);
      const m=object.matrixWorld.elements;
      const z=eye[2]*m[12]+eye[6]*m[13]+eye[10]*m[14];
      translucent.push({object,z});
    });
    translucent.sort((a,b)=>a.object.renderOrder-b.object.renderOrder||a.z-b.z);
    for(const entry of translucent)draw(entry.object);
    ctx.putImageData(frame,0,0);
    for(const item of lines)line(item);
  }
  return {surface,setSize,render};
};
