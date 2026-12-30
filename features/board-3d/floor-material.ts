import { CanvasTexture, Color, LinearMipmapLinearFilter, ShaderMaterial, Texture, Vector4 } from 'three';
import type { RectangleClient } from '@plait/core';

const VERTEX = `
  attribute vec4 side;
  varying vec2 vPoint;
  varying vec4 vSide;
  varying float vRise;
  void main() {
    vRise = length(modelMatrix[2].xyz);
    vPoint = position.xy;
    vSide = side;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHADE = 0.32;

const FRAGMENT = `
  uniform sampler2D overview;
  uniform sampler2D detail;
  uniform vec4 overviewArea;
  uniform vec4 detailArea;
  uniform vec3 paper;
  uniform float backing;
  uniform sampler2D shadow;
  varying vec2 vPoint;
  varying vec4 vSide;
  varying float vRise;
  void main() {
    vec2 near = (vPoint - detailArea.xy) / detailArea.zw;
    vec2 whole = (vPoint - overviewArea.xy) / overviewArea.zw;
    vec4 far = texture2D(overview, whole);
    vec4 sharp = texture2D(detail, near);
    vec2 inside = step(vec2(0.0), near) * step(near, vec2(1.0));
    vec4 picture = mix(far, sharp, inside.x * inside.y);
    picture += vec4(paper, 1.0) * (1.0 - picture.a) * backing;
    float shade = texture2D(shadow, whole).a * ${SHADE} * vRise * (1.0 - backing);
    picture = vec4(picture.rgb * (1.0 - shade), picture.a + shade * (1.0 - picture.a));
    gl_FragColor = mix(vec4(vSide.rgb, 1.0), picture, vSide.a);
  }
`;

const NOWHERE = new Vector4(0, 0, -1, -1);

export interface FloorMaterials {
  sheet: ShaderMaterial;
  solid: ShaderMaterial;
}

export function createFloorMaterials(): FloorMaterials {
  const shared = {
    overview: { value: new Texture() },
    detail: { value: new Texture() },
    overviewArea: { value: NOWHERE.clone() },
    detailArea: { value: NOWHERE.clone() },
    paper: { value: new Color() },
    shadow: { value: new Texture() },
  };
  const shaders = { vertexShader: VERTEX, fragmentShader: FRAGMENT };
  return {
    sheet: new ShaderMaterial({
      ...shaders,
      uniforms: { ...shared, backing: { value: 0 } },
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    }),
    solid: new ShaderMaterial({ ...shaders, uniforms: { ...shared, backing: { value: 1 } } }),
  };
}

export function setShadow({ sheet }: FloorMaterials, shadow: Texture): void {
  sheet.uniforms.shadow.value = shadow;
}

export type Layer = 'overview' | 'detail';

export function setPicture(
  { sheet }: FloorMaterials,
  layer: Layer,
  picture: { canvas: HTMLCanvasElement; area: RectangleClient } | null,
  anisotropy = 1,
): void {
  const { uniforms } = sheet;
  uniforms[layer].value.dispose();
  const texture = picture ? new CanvasTexture(picture.canvas) : new Texture();
  Object.assign(texture, { flipY: false, premultiplyAlpha: true, minFilter: LinearMipmapLinearFilter, anisotropy });
  uniforms[layer].value = texture;
  const area = uniforms[`${layer}Area`].value as Vector4;
  if (picture) area.set(picture.area.x, picture.area.y, picture.area.width, picture.area.height);
  else area.copy(NOWHERE);
}

export function disposeMaterials({ sheet, solid }: FloorMaterials): void {
  sheet.uniforms.overview.value.dispose();
  sheet.uniforms.detail.value.dispose();
  sheet.dispose();
  solid.dispose();
}
