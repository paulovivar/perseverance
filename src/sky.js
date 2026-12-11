import * as THREE from 'three';

// Cúpula de cielo marciano: caramelo polvoriento, halo azulado alrededor del sol
// (en Marte el atardecer es azul cerca del sol por la dispersión del polvo fino).
export function createSky(sunDir, horizonColor) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      sunDir: { value: sunDir.clone() },
      horizon: { value: horizonColor.clone() },
      zenith: { value: new THREE.Color(0x7a4a2e) },
      glow: { value: new THREE.Color(0xffb36b) },
      halo: { value: new THREE.Color(0x9fb4d0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // siempre al fondo
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir, horizon, zenith, glow, halo;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.0);
        vec3 col = mix(horizon, zenith, pow(y, 0.55));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        col += glow * pow(s, 4.0) * 0.55;                 // resplandor cálido amplio
        col = mix(col, halo * 1.4, pow(s, 40.0) * 0.4);   // halo azulado
        col += vec3(1.0, 0.95, 0.85) * pow(s, 1400.0) * 5.0; // disco solar
        col += vec3(1.0, 0.8, 0.55) * pow(s, 150.0) * 0.35;
        col = mix(col, horizon, exp(-abs(d.y) * 14.0) * 0.6); // bruma del horizonte
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}
