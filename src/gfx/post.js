/* ภาพหลังเรนเดอร์: ระยะชัด แสงฟุ้ง โทนสี */
import * as THREE from 'three/webgpu';
import { dot, length, mix, pass, pow, screenUV, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { NOFX, QS, U, camera, renderer, scene } from './stage.js';

export const post = new THREE.RenderPipeline(renderer);
export const scenePass = pass(scene, camera);
export const uFocus = uniform(9),
  uRange = uniform(15);
/** ความเจ็บหรืออันตราย: ขอบจอแดงเข้ม */
export const uHurt = uniform(0);
const useDof = QS.dof && !NOFX.has('dof');
const col = scenePass.getTextureNode();
let base = useDof ? dof(col, scenePass.getViewZNode(), uFocus, uRange, uniform(2.2)) : col;
if (!NOFX.has('bloom')) base = base.add(bloom(base, 0.34, 0.65, 0.95));
let c = base.rgb;
c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, mix(1.16, 1.1, U.night)).max(0);
c = pow(c.div(0.18), vec3(1.16)).mul(0.18);
const v = length(screenUV.sub(0.5).mul(vec2(1.05, 0.95)));
c = c.mul(smoothstep(0.98, 0.32, v).mul(0.42).add(0.58)).mul(U.exp);
c = mix(c, vec3(0.35, 0.03, 0.02), smoothstep(0.35, 0.8, v).mul(uHurt));
post.outputNode = vec4(c, 1);
