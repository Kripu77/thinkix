import { useEffect, useMemo } from 'react';
import { getFrameRect, type Frame } from '@thinkix/plait-utils';
import { PlaneGeometry, ShaderMaterial, Vector2, type Vector3 } from 'three';

const BLUR = 60;
const HALVES_AT = 100;

const VERTEX = `
  varying vec2 vPoint;
  varying float vRise;
  void main() {
    vPoint = position.xy;
    vRise = length(modelMatrix[2].xyz);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = `
  uniform vec2 halfSize;
  uniform float strength;
  varying vec2 vPoint;
  varying float vRise;
  void main() {
    vec2 past = max(abs(vPoint) - halfSize + ${BLUR}.0, 0.0);
    float shade = 1.0 - smoothstep(0.0, ${BLUR * 2}.0, length(past));
    gl_FragColor = vec4(0.0, 0.0, 0.0, shade * strength * vRise);
  }
`;

export function FrameShadow({ frame, offset }: { frame: Frame; offset: Vector3 }) {
  const { x, y, width, height } = getFrameRect(frame);
  const plane = useMemo(() => new PlaneGeometry(width + BLUR * 2, height + BLUR * 2), [width, height]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { halfSize: { value: new Vector2(width / 2, height / 2) }, strength: { value: 0 } },
        transparent: true,
        depthWrite: false,
      }),
    [width, height],
  );
  useEffect(() => () => plane.dispose(), [plane]);
  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh
      geometry={plane}
      material={material}
      material-uniforms-strength-value={0.3 / (1 + offset.z / HALVES_AT)}
      position={[x + width / 2 + offset.x, y + height / 2 + offset.y, 1]}
      renderOrder={0.5}
    />
  );
}
