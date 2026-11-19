import { mat } from './runtime/kit/materials.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
// 모든 형상은 코드로 생성하고, 움직임은 시간의 순수 함수로 고정한다.
export default {
 meta:{title:'해 질 녘 전철',duration:5,fps:30,aspect:'16:9',style:'anime',anime:{time:'sunset'},fov:43,background:'#645884',exposure:1,toon:{outline:.022,outlineColor:'#26263c'},form:{detail:'none'},look:{environment:'outdoor',setting:'outdoor',mood:'교외의 노을과 전철'}},
 scenes:[{id:'s1',label:'노을 속 건널목',start:0,end:5}],
 build(ctx){
 const T=ctx.THREE;
 const M=(name,color,extra={})=>mat(ctx,'matte',{name,color,...extra});
 const ink=M('rail_ink','#343346'),grass=M('grass','#4d6356'),metal=M('pole','#59616a'),body=M('train_ivory','#e4d7ba'),stripe=M('train_stripe','#597e7e');
 const windows=M('window_light','#ffcd83',{emissive:'#ffb459',emissiveIntensity:1.4});
 const add=(id,g,m,p,parent,outline=true)=>{const o=new T.Mesh(g,m);o.position.set(...p);o.castShadow=true;o.receiveShadow=true;ctx.add(id,o,{parent,upgrade:{outline,detail:'none'}});return o;};
 const box=(id,d,m,p,parent,outline=true)=>add(id,new T.BoxGeometry(...d),m,p,parent,outline);
 const rod=(id,a,b,r,m,parent)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A);const o=add(id,new T.CylinderGeometry(r,r,d.length(),8),m,A.add(B).multiplyScalar(.5).toArray(),parent);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o;};
 const flat=(id,pts,z,m)=>{const sh=new T.Shape();pts.forEach((p,i)=>i?sh.lineTo(...p):sh.moveTo(...p));sh.closePath();return add(id,new T.ShapeGeometry(sh),m,[0,0,z],undefined,false);};
 const sg=new T.PlaneGeometry(360,160,1,80),colors=[],stops=[[-80,'#ffb76c'],[3,'#f4ab84'],[19,'#c483a5'],[47,'#5d588a'],[80,'#303c65']];
 for(let i=0;i<sg.attributes.position.count;i++){const y=sg.attributes.position.getY(i);let k=1;while(k<stops.length-1&&y>stops[k][0])k++;const a=stops[k-1],b=stops[k],c=new T.Color(a[1]).lerp(new T.Color(b[1]),Math.max(0,Math.min(1,(y-a[0])/(b[0]-a[0]))));colors.push(c.r,c.g,c.b);}
 sg.setAttribute('color',new T.Float32BufferAttribute(colors,3));add('sky_backdrop',sg,new T.MeshBasicMaterial({name:'sky_gradient',vertexColors:true}),[0,0,-105],undefined,false);
 add('sun_disc',new T.CircleGeometry(4,96),M('sun_glow','#ffd69c',{emissive:'#ffbd70',emissiveIntensity:3}),[36,8,-98],undefined,false);
 for(let l=0;l<3;l++){const pts=[[-150,-8]];for(let i=0;i<=36;i++)pts.push([-150+i*8.4,1+l*.4+3.8*Math.sin(i*.47+l*1.7)**2+2*Math.sin(i*1.6+l)]);pts.push([155,-8]);flat(`mountain_${l}`,pts,-78+l*11,M(`mountain_${l}`,['#8a7797','#746e87','#60677e'][l]));}
 for(let c=0;c<3;c++)for(let j=0;j<9;j++){const r=2.5+ctx.rng()*3.2,o=add(`cloud_${c}_${j}`,new T.SphereGeometry(r,24,16),M(`cloud_${c}_${j}`,j%3===0?'#df9eac':'#f4c1af'),[[-36,3,43][c]+(j-4)*2.8,[24,29,22][c]+Math.sin(j*1.8)*1.5,-72-c*4+ctx.rng()*2],undefined,false);o.scale.set(1.4,1.15,.65);}
 const hm=M('village','#596176'),rm=M('village_roof','#4d526c');
 for(let i=0;i<40;i++){const x=-86+i*4.5,h=1.2+ctx.rng()*2,w=2+ctx.rng()*1.5,z=-34-ctx.rng()*9;box(`house_${i}`,[w,h,2.8],hm,[x,h/2,z],undefined,false);flat(`roof_${i}`,[[x-w*.65,h],[x,h+1.2],[x+w*.65,h]],z+1.42,rm);if(i%3===0)box(`house_lamp_${i}`,[.32,.4,.02],windows,[x,h*.6,z+1.42],undefined,false);}
 box('field',[240,.3,170],grass,[0,-.6,-25],undefined,false);box('embankment',[180,1,5.2],M('bank','#65664f'),[0,-.05,-1],undefined,false);box('ballast',[180,.22,3.1],M('ballast','#6c6779'),[0,.55,-1],undefined,false);
 for(let i=0;i<90;i++)box(`sleeper_${i}`,[.18,.13,2.8],ink,[-89+i*2,.7,-1],undefined,false);
 for(let i=0;i<2;i++)box(`rail_${i}`,[180,.14,.09],metal,[0,.83,-1.85+i*1.7]);
 box('paddy',[150,.025,18],M('paddy_water','#a08d9f',{metalness:.35,roughness:.2}),[0,-.36,13],undefined,false);
 for(let i=0;i<52;i++){const z=5+ctx.rng()*15,x=-55+ctx.rng()*110;box(`reflection_${i}`,[1+ctx.rng()*4,.012,.035+ctx.rng()*.07],M(`reflection_${i}`,i%3?'#c7969f':'#efbb98'),[x,-.335,z],undefined,false);}
 for(const z of [4,21])box(`levee_${z}`,[180,.3,.6],grass,[0,-.2,z],undefined,false);
 for(let i=0;i<22;i++){const x=-35+i*3.4,z=21+ctx.rng()*3,v=[];for(let j=0;j<5;j++){const dx=(j-2)*.17,h=.4+ctx.rng()*.8;v.push(dx-.05,0,0,dx+.2,h,0,dx+.06,0,0);}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.computeVertexNormals();add(`foreground_grass_${i}`,g,M(`fg_${i}`,'#394f4d',{side:T.DoubleSide}),[x,-.15,z],undefined,false);}
 for(let i=0;i<8;i++){const x=-58+i*17;rod(`pole_${i}`,[x,.7,-3.5],[x,9,-3.5],.1,metal);rod(`crossarm_${i}`,[x-2,8.7,-3.5],[x+2,8.7,-3.5],.065,metal);for(let j=0;j<2;j++)rod(`insulator_${i}_${j}`,[x-1.5+j*3,8.7,-3.5],[x-1.5+j*3,9.1,-3.5],.12,body);if(i<7)for(let l=0;l<2;l++){const pts=[];for(let k=0;k<=12;k++)pts.push(new T.Vector3(x+17*k/12,8.65-.65*Math.sin(Math.PI*k/12),-2.5-l*1.5));add(`wire_${i}_${l}`,new T.TubeGeometry(new T.CatmullRomCurve3(pts),24,.023,5,false),ink,[0,0,0],undefined,false);}}
 rod('crossing_post',[-14,.3,3],[-14,5.5,3],.12,metal);const yellow=M('warning_yellow','#f8c974');for(let i=0;i<8;i++)box(`post_band_${i}`,[.28,.3,.27],i%2?ink:yellow,[-14,.5+i*.58,3]);for(const s of [-1,1]){const o=box(`crossbuck_${s>0?'r':'l'}`,[2,.19,.16],body,[-14,5.3,3]);o.rotation.z=s*.65;}
 for(let i=0;i<2;i++){add(`signal_case_${i}`,new T.CylinderGeometry(.36,.36,.25,32),ink,[-14-.55+i*1.1,4.45,3.1]).rotation.x=Math.PI/2;add(`signal_${i}`,new T.SphereGeometry(.22,20,12),M(`signal_red_${i}`,'#5f263c',{emissive:'#ff3025',emissiveIntensity:0}),[-14-.55+i*1.1,4.45,3.3]);}
 ctx.add('train',new T.Group(),{label:'3량 전철'});
 for(let c=0;c<3;c++){const x=-c*5.8;add(`train_body_${c}`,new RoundedBoxGeometry(5.45,1.65,2.15,3,.13),body,[x,1.95,-1],'train');box(`train_band_${c}`,[5.47,.24,2.17],stripe,[x,1.48,-1],'train');add(`train_roof_${c}`,new RoundedBoxGeometry(5.35,.27,2.15,2,.12),metal,[x,2.88,-1],'train');box(`underframe_${c}`,[4.6,.28,1.65],ink,[x,.98,-1],'train');
 for(const side of ['f','b']){const z=side==='f'?.086:-2.086;box(`window_band_${c}_${side}`,[5.05,.68,.027],ink,[x,2.18,z],'train');for(let w=0;w<8;w++)box(`win_${c}_${side}_${w}`,[.44,.49,.038],windows,[x-2.02+w*.58,2.19,z+(side==='f'?.02:-.02)],'train');for(const d of [-1.55,1.55]){const id=`${c}_${side}_${d>0?'r':'l'}`;box(`door_${id}`,[.62,1.38,.05],body,[x+d,1.91,z+(side==='f'?.045:-.045)],'train');box(`door_win_${id}`,[.42,.48,.06],windows,[x+d,2.2,z+(side==='f'?.08:-.08)],'train');}}
 for(const dx of [-1.65,1.65])for(const z of [-.12,-1.88]){const o=add(`wheel_${c}_${dx>0?'r':'l'}_${z>-.5?'f':'b'}`,new T.CylinderGeometry(.32,.32,.16,20),ink,[x+dx,.99,z],'train');o.rotation.x=Math.PI/2;}
 box(`aircon_${c}`,[1.3,.22,1.1],body,[x,3.08,-1],'train');if(c!==1)for(const s of [-1,1]){rod(`panto_a_${c}_${s>0?'r':'l'}`,[x-.7,3,-1+s*.18],[x,3.65,-1+s*.18],.035,ink,'train');rod(`panto_b_${c}_${s>0?'r':'l'}`,[x,3.65,-1+s*.18],[x+.7,3,-1+s*.18],.035,ink,'train');}}
 box('front_glass',[.035,.73,1.6],ink,[2.74,2.2,-1],'train');for(const z of [-.3,-1.7])box(`headlamp_${z>-.5?'f':'b'}`,[.04,.18,.28],windows,[2.77,1.54,z],'train');
 const sun=new T.DirectionalLight('#ffd2a5',2.3);sun.position.set(36,18,-36);sun.target.position.set(0,0,0);sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-65,right:65,top:40,bottom:-40,near:1,far:180});sun.shadow.mapSize.set(2048,2048);ctx.light('sun_key',sun);ctx.light('sky_fill',new T.HemisphereLight('#a7a5db','#655064',1.1));
 },
 timeline(tl){tl.camera({position:[[0,[6,3.6,29]],[5,[7.2,3.6,29],'linear']],target:[[0,[0,4,-12]],[5,[1.2,4,-12],'linear']]});},
 update(t,ctx){ctx.get('train').position.set(-44+18.6*t,0,0);for(let i=0;i<2;i++){const on=Math.floor(t*2.5)%2===i,m=ctx.get(`signal_${i}`).material;m.emissiveIntensity=on?4:.04;m.color.set(on?'#ff563d':'#5f263c');}}
};


