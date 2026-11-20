import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { COLORS } from '../theme';
import { LOOK } from './look';

/**
 * Dopo la scena: la luce (lineare, HDR, in un buffer a mezza precisione)
 * passa per il bloom selettivo (solo sopra soglia), poi per il tone mapping
 * ACES e la conversione sRGB, e infine si somma al fondo #050913 come se il
 * canvas fosse trasparente sopra la pagina (somma nello spazio dello schermo).
 *
 * NaN: un solo pixel non valido, sfocato dal bloom, annerirebbe tutto lo
 * schermo. Il filtro di luminosità del bloom e il passaggio finale scartano
 * i valori non validi (e negli shader le basi di pow() sono sempre ≥ 0).
 */
export interface Post {
  render(): void;
  setSize(width: number, height: number, dpr: number): void;
}

const sanitize = /* glsl */ `
  vec4 texel = texture2D( tDiffuse, vUv );
  texel.rgb = any( isnan( texel.rgb ) ) || any( isinf( texel.rgb ) ) ? vec3( 0.0 ) : max( texel.rgb, vec3( 0.0 ) );
`;

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, mobile: boolean): Post {
  const composer = new EffectComposer(renderer);
  composer.renderToScreen = true;
  composer.addPass(new RenderPass(scene, camera, undefined, new THREE.Color(0x000000), 1));

  const b = mobile ? LOOK.bloom.mobile : LOOK.bloom.desktop;
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), b.strength, b.radius, b.threshold);
  // UnrealBloomPass parte già da metà della dimensione che riceve: per partire
  // da una frazione f del canvas gli si passa 2f volte la dimensione.
  const bloomSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w: number, h: number) => bloomSetSize(Math.max(2, Math.round(w * 2 * b.resolution)), Math.max(2, Math.round(h * 2 * b.resolution)));
  const hp = bloom.materialHighPassFilter;
  hp.fragmentShader = hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', sanitize);
  hp.needsUpdate = true;
  composer.addPass(bloom);

  // Il fondo si somma DOPO la conversione: servono i valori sRGB dell'esadecimale così come sono.
  const hex = parseInt(COLORS.bg.slice(1), 16);
  const bgSrgb = new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  const output = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      toneMappingExposure: { value: LOOK.output.exposure },
      uBg: { value: bgSrgb },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <tonemapping_pars_fragment>
      uniform sampler2D tDiffuse;
      uniform vec3 uBg;
      varying vec2 vUv;
      void main() {
        ${sanitize}
        vec3 c = ACESFilmicToneMapping( texel.rgb );
        c = sRGBTransferOETF( vec4( c, 1.0 ) ).rgb;
        gl_FragColor = vec4( min( c + uBg, vec3( 1.0 ) ), 1.0 );
      }
    `,
  });
  composer.addPass(output);

  return {
    render: () => composer.render(),
    setSize(width, height, dpr) {
      composer.setPixelRatio(dpr);
      composer.setSize(width, height);
    },
  };
}
