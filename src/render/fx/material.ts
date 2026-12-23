import * as THREE from 'three';

/** An effect's material. The same name and source always end up as the same shader. */
export const fxMaterial = (name: string, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms, glslVersion: THREE.GLSL3, side: THREE.DoubleSide, ...extra });
