export const INK_SHADER = `#version 300 es
precision highp float;

uniform mediump vec2 u_resolution;
uniform mediump float u_pixelRatio;
uniform float u_time;
uniform vec4 u_cards;
uniform vec4 u_ink;
uniform vec4 u_wash;
uniform float u_soak;
out vec4 color;

const float CORNER = 12.0;

vec2 hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return 2.0 * fract((q.xx + q.yz) * q.zy) - 1.0;
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = p - cell;
  vec2 ease = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float top = mix(dot(hash(cell), f), dot(hash(cell + vec2(1, 0)), f - vec2(1, 0)), ease.x);
  float bottom = mix(dot(hash(cell + vec2(0, 1)), f - vec2(0, 1)), dot(hash(cell + 1.0), f - 1.0), ease.x);
  return 1.6 * mix(top, bottom, ease.y);
}

float cloud(vec2 p) {
  return 0.55 * noise(p) + 0.25 * noise(p * 2.03 + 7.1) + 0.08 * noise(p * 4.1 + 3.7);
}

vec2 tideMark(float inward) {
  return smoothstep(-0.6, 0.6, inward) * exp(-max(inward, 0.0) / vec2(1.6, 26.0));
}

void main() {
  vec2 page = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y) / u_pixelRatio;
  vec2 fromCards = page - u_cards.xy;
  vec2 outside = abs(fromCards) - u_cards.zw;
  vec2 corner = outside + CORNER;
  float gap = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - CORNER;

  float drift = u_time * 0.02;
  vec2 place = page / 520.0;
  vec2 bend = vec2(cloud(place + vec2(drift, 0.0)), cloud(place + vec2(5.2, 1.3 - drift)));
  float marks = cloud(place * 0.9 + bend * 1.5 + vec2(0.0, drift * 0.6));
  float wet = exp(-max(gap, 0.0) / 240.0) * 1.15 + marks * 0.55 - 0.62;
  float slope = max(length(vec2(dFdx(wet), dFdy(wet))) * u_pixelRatio, 0.0012);
  vec2 edges = tideMark(wet / slope) + 0.55 * tideMark((wet - 0.2) / slope);
  float soaked = smoothstep(-0.6, 0.6, wet / slope);
  float wash = soaked * smoothstep(0.0, 0.6, wet);
  float grain = 0.9 + 0.1 * noise(page * vec2(0.35, 0.6));

  float above = smoothstep(0.0, 56.0, -fromCards.y - u_cards.w);
  float quiet = 1.0 - above * (1.0 - smoothstep(-40.0, 150.0, outside.x));
  float ends = 1.0 - smoothstep(-80.0, 100.0, fromCards.y - u_cards.w);
  float strength = (0.75 * edges.x + u_soak * (0.34 * edges.y + 0.18 * wash)) * grain * quiet * ends * smoothstep(-0.5, 0.5, gap);
  vec3 tone = mix(u_wash.rgb, u_ink.rgb, clamp(edges.x + edges.y + 0.2, 0.0, 1.0));
  color = vec4(tone * strength, strength);
}`;
