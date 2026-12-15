// 이 파일은 테스트 프로젝트의 scene.js로 복사해서 실행한다.
import { loft, sweep } from './runtime/kit/shape.js';
import { pathMotion, flight, response } from './runtime/kit/kinematics.js';
import { threePoint } from './runtime/kit/env.js';

const path = [[-2,0,0],[-1,0.4,0],[0,0,0],[1,-0.4,0],[2,0,0]];
const move = pathMotion(path, {t1:2});
const jump = flight([-1,0.8,0], [1,0.8,0], {t1:2, gravity:[0,-1,0]});
export default {
  meta: {
    width:640, height:360, fps:20, duration:2, title:'통과와 반응', background:'#122536',
    beats: [
      {t:0.6, label:'경로 위의 두 물체가 분리되어 보인다', subjects:['cursor','orb'], span:0.1},
      {t:1, label:'가림 검사용 순간', subjects:['cursor']},
      {t:1.4, label:'가림 뒤로부터 다시 나타난다', subjects:['cursor']}
    ]
  },
  build(ctx) {
    const T = ctx.THREE;
    const mesh = (geo,color) => new T.Mesh(geo, new T.MeshStandardMaterial({color,roughness:0.45}));
    threePoint(ctx);
    const gate = mesh(loft([{y:-1.1,rx:0.6},{y:0.2,rx:0.46,rz:0.34},{y:0.65,rx:0.6,rz:0.32,twist:0.35}]),0x228783);
    gate.position.z = 1;
    ctx.add('gate',gate,{track:true});
    const rail = mesh(sweep(path,[[-0.025,0],[0,0.03],[0.025,0],[0,-0.03]]),0x99babe);
    ctx.add('rail',rail);
    ctx.add('cursor',mesh(new T.ConeGeometry(0.17,0.45,24).rotateX(Math.PI/2),0xff7b24));
    ctx.add('orb',mesh(new T.SphereGeometry(0.14),0xffdb77));
    ctx.add('base',mesh(new T.BoxGeometry(4.5,0.12,0.9),0x285573));
  },
  timeline(tl) {
    tl.camera({position:[[0,[0,0,6]]],target:[[0,[0,0,0]]]});
  },
  update(t, ctx) {
    move(t,ctx.get('cursor'));
    ctx.get('orb').position.fromArray(jump(t));
    ctx.get('base').position.y = -1.22 + response(t,{at:1,amplitude:0.06});
  }
};
