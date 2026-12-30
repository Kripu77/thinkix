import { defineShader, pass, simulate, wgsl } from 'shaders/std';
import { blueDither, fbm2, hash22, mixOklab } from 'shaders/std/wgsl';

export const galaxy = defineShader({
  name: 'Galaxy',
  animatedTime: { speed: 'speed' },
  props: {
    page: { default: 'black', ui: { type: 'color' } },
    core: { default: 'white', ui: { type: 'color' } },
    arms: { default: 'white', ui: { type: 'color' } },
    stars: { default: 'white', ui: { type: 'color' } },
    center: { default: { x: 0.5, y: 0.5 }, ui: { type: 'position' } },
    size: { default: 1.3 },
    speed: { default: 0.5 },
  },
  helpers: wgsl`
    const TILT = 0.53;
    const ROLL = 0.35;
    const TWIST = 2.6;
    const TURN = 0.05;

    fn turned(p: vec2f, angle: f32) -> vec2f {
      return vec2f(p.x * cos(angle) - p.y * sin(angle), p.x * sin(angle) + p.y * cos(angle));
    }

    fn windAt(r: f32) -> f32 { return TWIST * log(r + 0.08) + time * TURN; }
  `,
  inputs: {
    blueDither,
    fbm2,
    hash22,
    mixOklab,
    field: simulate.particles({
      count: 60000,
      splat: 'soft',
      draw: wgsl`
        let id = f32(index);
        let a = hash22(vec2f(id, 1.7));
        let b = hash22(vec2f(id, 9.2));
        let c = hash22(vec2f(id, 23.4));
        let shine = pow(c.x, 9.0);
        let pixel = targetSize.y / 1080.0;
        if (index < 5000u) {
          let far = 0.12 + shine * 0.7;
          return Point(a, (1.2 + shine * 2.2) * pixel, vec4f(0.0, 0.0, far, far));
        }
        let r = -log(1.0 - a.x * 0.97) * 0.27;
        let spread = (b.x + b.y + c.y - 1.5) * (0.95 + 0.12 / (r + 0.08));
        let angle = floor(a.y * 2.0) * 3.14159265 + spread + windAt(r);
        let flat = r * vec2f(cos(angle), sin(angle)) * vec2f(1.0, TILT);
        let spot = center + turned(flat, ROLL) * size / vec2f(targetSize.x / targetSize.y, 1.0);
        let warm = exp(-r * 6.0);
        let light = (0.2 + shine * 0.9) * (0.55 + 0.45 * exp(-r * 3.0));
        return Point(spot, (1.3 + shine * 2.6) * pixel, vec4f(light * warm, light * (1.0 - warm), light * (0.35 + shine), light));
      `,
    }),
    gas: pass(
      wgsl`
        let p = turned((uv - center) * vec2f(aspect, 1.0) / size, -ROLL) / vec2f(1.0, TILT);
        let r = length(p);
        let phase = atan2(p.y, p.x) - windAt(r);
        let still = turned(p, -time * TURN);
        let cloud = fbm2(still * 5.0, 5);
        let fine = fbm2(still * 13.0 + 7.0, 4);
        let arm = pow(max(0.5 + 0.5 * cos(2.0 * phase + cloud * 1.1), 0.0), 1.7);
        let gap = smoothstep(0.55, 1.0, 0.5 + 0.5 * cos(2.0 * phase + 1.1 + cloud * 1.6));
        let lane = gap * smoothstep(0.05, 0.16, r) * smoothstep(-0.35, 0.15, fine);
        let disc = exp(-r * 2.9) * (0.2 + arm * 1.25) * max(0.75 + cloud * 0.9 + fine * 0.5, 0.0) * (1.0 - lane * 0.8);
        let glow = exp(-r * 6.5) * 0.9 * (1.0 - lane * 0.6);
        let bulge = exp(-r * r * 260.0) + exp(-r * 17.0) * 0.6;
        return vec4f(bulge, disc + glow, 0.0, 1.0);
      `,
      { scale: 0.5 },
    ),
  },
  paint: wgsl`
    let mist = gas(uv).rg;
    let point = field(uv).rgb;
    let outer = mixOklab(page, arms, 1.0 - exp(-(mist.y * 1.1 + point.y * 0.9)));
    let inner = mixOklab(outer, core, 1.0 - exp(-(mist.x * 1.6 + point.x)));
    let lit = mixOklab(inner, stars, 1.0 - exp(-(point.z * 1.3 + mist.x * mist.x * 0.9)));
    return vec4f(lit.rgb + (blueDither(uv * viewport) - 0.5) / 255.0, 1.0);
  `,
});
