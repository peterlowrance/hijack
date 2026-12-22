import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { setPalette, shared } from './material';
import type { InkPalette } from './palettes';
import { inkVariants } from './variants';
import { fxScreenGlsl, fxScreenUniforms } from '../fx/screen';
import { compositeFragment, FRONT_DEPTH, fullscreenVertex, haloBlurFragment, haloPickFragment, skyFragment } from './shaders';

export interface InkOptions {
  palette?: InkPalette;
  /** Half-width of scenery lines, in pixels at 1080p. */
  lineWidth?: number;
  /** Halftone pitch in pixels at 1080p. */
  dotSize?: number;
  /** Slip between the colour plates, in pixels at 1080p. */
  misregistration?: number;
  /** Width of the pale halo around enemies, the player's gear and rip targets. 0 turns it off. */
  keylineWidth?: number;
  /** Soft halo around signal and glow surfaces, 0..1. 0 skips its three small passes. */
  halo?: number;
  antialias?: boolean;
}

export interface InkStats {
  drawCalls: number;
  triangles: number;
  /** Scene and full-screen passes; the shadow map is extra. */
  passes: number;
  renderTargets: number;
}

/** The player's hands or cockpit: a second small scene printed over the world. */
export interface InkFront {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Size of the scene's units, so its lines match the world's. 10 = decimetres. Default 1. */
  unitsPerMetre?: number;
}

export interface InkPipeline {
  /** Live settings; change them at any time. */
  readonly options: Required<Omit<InkOptions, 'palette'>>;
  /**
   * Draws to the canvas. `time` in seconds only drives the signal pulse.
   * Every visible object needs an inkMaterial: WebGL refuses to draw stock three
   * materials here because they write one output, not two.
   * `front` can never be clipped by the world. Its lights are its own and must not cast shadows.
   */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time?: number, front?: InkFront): void;
  /**
   * Builds every shader the game can ask for. Call once behind a loading screen, after the
   * scenes have their final set of lights: a different number of lights is a different shader.
   * The canvas shows rubbish for one frame. `progress` runs from 0 to 1.
   */
  warmUp(scene: THREE.Scene, camera: THREE.PerspectiveCamera, front?: InkFront, progress?: (done: number) => void): Promise<void>;
  /** Call after renderer.setSize or setPixelRatio. */
  resize(): void;
  setPalette(palette: InkPalette): void;
  /** Whole last frame, shadow map and post passes included. */
  readonly stats: InkStats;
  dispose(): void;
}

export function createInkPipeline(renderer: THREE.WebGLRenderer, options: InkOptions = {}): InkPipeline {
  const live = {
    lineWidth: 1.5, dotSize: 17, misregistration: 1.6, keylineWidth: 4, halo: 0.75, antialias: true,
    ...options,
  };
  if (options.palette) setPalette(options.palette);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const gbuffer = new THREE.WebGLRenderTarget(1, 1, { count: 2, depthTexture, generateMipmaps: false });
  gbuffer.textures[1].minFilter = gbuffer.textures[1].magFilter = THREE.NearestFilter;
  const flat = { depthBuffer: false, generateMipmaps: false };
  const composed = new THREE.WebGLRenderTarget(1, 1, flat);
  const haloA = new THREE.WebGLRenderTarget(1, 1, flat);
  const haloB = new THREE.WebGLRenderTarget(1, 1, flat);

  const texel = { value: new THREE.Vector2() };
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, glsl3 = false) =>
    new FullScreenQuad(
      new THREE.ShaderMaterial({
        vertexShader: fullscreenVertex, fragmentShader, uniforms,
        glslVersion: glsl3 ? THREE.GLSL3 : null, depthTest: false, depthWrite: false,
      }),
    );
  const uniformsOf = (q: FullScreenQuad) => (q.material as THREE.ShaderMaterial).uniforms;

  const sky = pass(skyFragment, {
    uZenith: shared.zenith, uMiddle: shared.middle, uHorizon: shared.horizon, uCloud: shared.cloud,
    uFades: shared.fades, uCover: shared.cover, uPixel: shared.pixel, uDotSize: shared.dotSize,
    uTan: { value: new THREE.Vector2() }, uCameraToWorld: { value: new THREE.Matrix3() }, uHeight: { value: 1 },
  }, true);
  const haloPick = pass(haloPickFragment, {
    tColor: { value: gbuffer.textures[0] }, tInfo: { value: gbuffer.textures[1] }, uTexel: texel,
  });
  const haloBlur = pass(haloBlurFragment, { tHalo: { value: null }, uStep: { value: new THREE.Vector2() } });
  const compositeWithEffects = compositeFragment
    .replace('void main()', `${fxScreenGlsl}\nvoid main()`)
    .replace('gl_FragColor = vec4(col, 1.0)', 'gl_FragColor = vec4(fxScreen(col, vUv, uTexel, glow), 1.0)');
  const composite = pass(compositeWithEffects, {
    ...fxScreenUniforms,
    tColor: { value: gbuffer.textures[0] }, tInfo: { value: gbuffer.textures[1] }, tDepth: { value: depthTexture },
    tHalo: { value: haloA.texture }, uTexel: texel, uInvZ: { value: new THREE.Vector2() }, uInvZFront: { value: new THREE.Vector2() }, uPixel: shared.pixel,
    uLine: { value: 0 }, uKeyWidth: { value: 0 }, uMisregister: { value: 0 }, uHalo: { value: 0 }, uContrast: { value: 0 },
    uLineColor: shared.line, uLineOnInk: shared.lineOnInk, uKey: shared.key,
  });
  const fxaa = pass(FXAAShader.fragmentShader, { tDiffuse: { value: composed.texture }, resolution: texel });

  const stats: InkStats = { drawCalls: 0, triangles: 0, passes: 0, renderTargets: 0 };
  const size = new THREE.Vector2();

  function resize(): void {
    renderer.getDrawingBufferSize(size);
    gbuffer.setSize(size.x, size.y);
    composed.setSize(size.x, size.y);
    const qx = Math.max(1, size.x >> 2), qy = Math.max(1, size.y >> 2);
    haloA.setSize(qx, qy);
    haloB.setSize(qx, qy);
    texel.value.set(1 / size.x, 1 / size.y);
    shared.pixel.value = size.y / 1080;
    uniformsOf(sky).uHeight.value = size.y;
  }
  resize();

  const gl = renderer.getContext();
  // The front layer owns the nearest slice of depth. three draws the shadow map inside the scene
  // draw, and shadows need the whole range or they vanish close to whatever casts them.
  let nearest = 0, farthest = 1;
  const slice = (near: number, far: number): void => gl.depthRange((nearest = near), (farthest = far));
  const drawShadows = renderer.shadowMap.render;
  renderer.shadowMap.render = (...args) => {
    gl.depthRange(0, 1);
    drawShadows.apply(renderer.shadowMap, args);
    gl.depthRange(nearest, farthest);
  };

  function render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time = 0, front?: InkFront): void {
    const autoClear = renderer.autoClear;
    renderer.info.reset();
    shared.time.value = time;
    shared.dotSize.value = live.dotSize;

    // Scene: colour, normals, ids and depth in one go, over a sky drawn first.
    camera.updateMatrixWorld();
    const s = uniformsOf(sky);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
    s.uTan.value.set(tan * camera.aspect, tan);
    s.uCameraToWorld.value.setFromMatrix4(camera.matrixWorld);
    renderer.setRenderTarget(gbuffer);
    renderer.clear();
    renderer.autoClear = false;
    sky.render(renderer);
    slice(FRONT_DEPTH, 1);
    renderer.render(scene, camera);
    if (front) {
      slice(0, FRONT_DEPTH);
      renderer.render(front.scene, front.camera);
    }
    slice(0, 1);

    const u = uniformsOf(composite);
    let small = 0;
    if (live.halo > 0) {
      const b = uniformsOf(haloBlur);
      const spread = Math.max(1, 1.6 * shared.pixel.value);
      renderer.setRenderTarget(haloA);
      haloPick.render(renderer);
      b.tHalo.value = haloA.texture;
      b.uStep.value.set((spread * 4) / size.x, 0);
      renderer.setRenderTarget(haloB);
      haloBlur.render(renderer);
      b.tHalo.value = haloB.texture;
      b.uStep.value.set(0, (spread * 4) / size.y);
      renderer.setRenderTarget(haloA);
      haloBlur.render(renderer);
      small = 3;
    }

    u.uInvZ.value.set(1 / camera.near, 1 / camera.near - 1 / camera.far);
    if (front) {
      const { near, far } = front.camera;
      u.uInvZFront.value.set(1 / near, 1 / near - 1 / far).multiplyScalar(front.unitsPerMetre ?? 1);
    }
    u.uLine.value = live.lineWidth;
    u.uKeyWidth.value = live.keylineWidth;
    u.uContrast.value = live.keylineWidth > 0 ? 1 : 0;
    u.uMisregister.value = live.misregistration;
    u.uHalo.value = live.halo;
    renderer.setRenderTarget(live.antialias ? composed : null);
    composite.render(renderer);
    if (live.antialias) {
      renderer.setRenderTarget(null);
      fxaa.render(renderer);
    }
    renderer.autoClear = autoClear;

    stats.drawCalls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
    stats.passes = 1 + small + (live.antialias ? 2 : 1);
    stats.renderTargets = 1 + (small ? 2 : 0) + (live.antialias ? 1 : 0);
  }

  /** Never drawn again; they only keep the shaders alive between biomes. */
  const warm: THREE.Material[] = [];
  async function warmUp(
    scene: THREE.Scene, camera: THREE.PerspectiveCamera, front?: InkFront, progress?: (done: number) => void,
  ): Promise<void> {
    const layers = [{ scene, camera, set: inkVariants(false) }];
    if (front) layers.push({ scene: front.scene, camera: front.camera, set: inkVariants(true) });
    const total = layers.reduce((n, l) => n + l.set.objects.length, 0);
    let done = 0;
    // The bound target is part of a shader's identity, so it has to match the real pass.
    renderer.setRenderTarget(gbuffer);
    // Started all at once, so the browser can build them on several threads.
    const ready = layers.flatMap((l) => l.set.objects.map((object) =>
      renderer.compileAsync(object, l.camera, l.scene).then(() => progress?.((++done / total) * 0.95))));
    renderer.setRenderTarget(null);
    await Promise.all(ready);
    for (const l of layers) {
      l.set.group.position.setFromMatrixPosition(l.camera.matrixWorld);
      l.scene.add(l.set.group);
    }
    // Drivers finish some work only on first use, so draw everything once: shadow and post passes too.
    render(scene, camera, 0, front);
    // Reading a pixel back is the only thing that really waits for the driver.
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const l of layers) {
      l.scene.remove(l.set.group);
      l.set.dispose();
      warm.push(...l.set.materials);
    }
    progress?.(1);
  }

  return {
    options: live,
    render,
    warmUp,
    resize,
    setPalette,
    stats,
    dispose() {
      renderer.shadowMap.render = drawShadows;
      for (const t of [gbuffer, composed, haloA, haloB]) t.dispose();
      depthTexture.dispose();
      warm.forEach((m) => m.dispose());
      for (const q of [sky, haloPick, haloBlur, composite, fxaa]) {
        (q.material as THREE.Material).dispose();
        q.dispose();
      }
    },
  };
}
