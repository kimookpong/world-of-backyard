/* ภาพหลังเรนเดอร์: ระยะชัด แสงฟุ้ง โทนสี */
import * as THREE from 'three/webgpu';
import {
  convertToTexture,
  dot,
  length,
  mix,
  pass,
  pow,
  screenSize,
  screenUV,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { NOFX, QS, U, aimGhost, camera, ghostCam, renderer, scene, sun } from './stage.js';

export const post = new THREE.RenderPipeline(renderer);
export const scenePass = pass(scene, camera);
export const uFocus = uniform(9),
  uRange = uniform(15);
/** ความเจ็บหรืออันตราย: ขอบจอแดงเข้ม */
export const uHurt = uniform(0);
const useDof = QS.dof && !NOFX.has('dof');
/** ชั้นของที่บังกล้อง วาดครึ่งความละเอียด ของที่อยู่ชิดกล้องจึงนุ่มเหมือนหลุดโฟกัส */
export const ghostPass = pass(scene, ghostCam, { samples: 0 });
ghostPass.setResolutionScale(0.5);
{
  // เงาของดวงอาทิตย์วาดไปแล้วในภาพหลัก ไม่ต้องวาดซ้ำ
  const draw = ghostPass.updateBefore;
  ghostPass.updateBefore = function (frame) {
    aimGhost();
    sun.shadow.autoUpdate = false;
    draw.call(this, frame);
    sun.shadow.autoUpdate = true;
  };
}
export const sceneDepth = texture(scenePass.renderTarget.depthTexture);
const clean = scenePass.getTextureNode(),
  veil = ghostPass.getTextureNode(),
  soft = [
    [0, 0, 0.36],
    [1, 0.4, 0.16],
    [-0.4, 1, 0.16],
    [-1, -0.4, 0.16],
    [0.4, -1, 0.16],
  ]
    .map(([x, y, w]) => veil.sample(screenUV.add(vec2(x, y).mul(2.2).div(screenSize))).mul(w))
    .reduce((a, b) => a.add(b)),
  over = vec4(clean.rgb.mul(soft.a.oneMinus()).add(soft.rgb), 1);
const col = NOFX.has('ghost') ? clean : convertToTexture(over);
let base = useDof ? dof(col, scenePass.getViewZNode(), uFocus, uRange, uniform(2.2)) : col;
if (!NOFX.has('bloom')) base = base.add(bloom(base, 0.34, 0.65, 0.95));
let c = base.rgb;
c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, mix(1.16, 1.1, U.night)).max(0);
c = pow(c.div(0.18), vec3(1.16)).mul(0.18);
const v = length(screenUV.sub(0.5).mul(vec2(1.05, 0.95)));
c = c.mul(smoothstep(0.98, 0.32, v).mul(0.42).add(0.58)).mul(U.exp);
c = mix(c, vec3(0.35, 0.03, 0.02), smoothstep(0.35, 0.8, v).mul(uHurt));
post.outputNode = vec4(c, 1);
