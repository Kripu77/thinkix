import { getShaderColorFromString, ShaderMount } from '@paper-design/shaders';
import { INK_SHADER } from './ink-shader';

const BELOW_CARDS = 120;

function fitAroundCards(place: HTMLElement, page: HTMLElement) {
  const { left, top } = page.getBoundingClientRect();
  const cards = (page.querySelector('[data-ink-frame]') ?? page).getBoundingClientRect();
  place.style.height = `${cards.bottom - top + BELOW_CARDS}px`;
  return [cards.left - left + cards.width / 2, cards.top - top + cards.height / 2, cards.width / 2, cards.height / 2];
}

export function drawInk(place: HTMLElement, visit: AbortSignal) {
  const page = place.parentElement;
  if (!page || !document.createElement('canvas').getContext('webgl2')) return;

  const isDark = document.documentElement.classList.contains('dark');
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const style = getComputedStyle(place);
  const readColor = (token: string) => getShaderColorFromString(style.getPropertyValue(token));
  const uniforms = {
    u_cards: fitAroundCards(place, page),
    u_ink: readColor('--spark'),
    u_wash: readColor(isDark ? '--spark' : '--spark-glow'),
    u_soak: isDark ? 0.4 : 1,
  };
  const ink = new ShaderMount(place, INK_SHADER, uniforms, undefined, isStill ? 0 : 1);
  place.dataset.drawn = '';

  const resize = new ResizeObserver(() => ink.setUniforms({ u_cards: fitAroundCards(place, page) }));
  resize.observe(page);

  const clear = () => {
    resize.disconnect();
    ink.dispose();
  };
  visit.addEventListener('abort', clear, { once: true });
  ink.canvasElement.addEventListener('webglcontextlost', clear, { once: true, signal: visit });
}
