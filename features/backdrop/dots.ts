import { defineShader, simulate, wgsl } from 'shaders/std';
import { fbm2, mixOklab } from 'shaders/std/wgsl';

export const dots = defineShader({
  name: 'Dots',
  animatedTime: { speed: 'speed' },
  props: {
    page: { default: 'white', ui: { type: 'color' } },
    pen: { default: 'black', ui: { type: 'color' } },
    spark: { default: 'orange', ui: { type: 'color' } },
    speed: { default: 1 },
  },
  helpers: wgsl`
    const ROWS = 64.0;
    const COLUMNS = 160u;
  `,
  inputs: {
    fbm2,
    mixOklab,
    water: simulate.fluid({ velocity: 128, dye: { res: 128 }, stir: 1, dissipation: 1.4 }),
    field: simulate.particles({
      count: 160 * 64,
      splat: 'soft',
      draw: wgsl`
        let cell = vec2f(f32(index % COLUMNS), f32(index / COLUMNS)) + 0.5;
        let ratio = targetSize.x / targetSize.y;
        let place = (cell - vec2f(80.0, 0.0)) / ROWS + vec2f(ratio * 0.5, 0.0);
        let home = place / vec2f(ratio, 1.0);

        let current = water.velocity(home).xy * vec2f(ratio, 1.0);
        let force = min(length(current) * 2.2, 1.0);
        let wave = fbm2(place * 1.5 - vec2f(time * 0.05, time * 0.03), 2);
        let swell = smoothstep(-0.3, 0.45, wave);
        let middle = (home.x - 0.5) * ratio / 0.55;
        let calm = 1.0 - 0.75 * exp(-middle * middle * middle * middle);

        let spot = place + current * 0.13 + vec2f(wave, -wave) * 0.012;
        let size = (3.0 + 6.0 * swell * calm + 5.0 * force) * targetSize.y / 1080.0;
        let light = calm * (0.1 + 0.22 * swell) + 0.45 * force * calm;
        return Point(spot / vec2f(ratio, 1.0), size, vec4f(1.0, light, force, 1.0));
      `,
    }),
  },
  paint: wgsl`
    let mark = field(uv);
    let cover = smoothstep(0.25, 0.6, mark.r);
    let light = min(mark.g / max(mark.r, 1e-3), 0.9);
    let warmth = min(mark.b / max(mark.r, 1e-3) * 1.8, 1.0);
    return mixOklab(page, mixOklab(pen, spark, warmth), cover * light);
  `,
});
