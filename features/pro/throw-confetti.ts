const COLORS = ['--spark', '--spark-alt', '--spark-glow'];

export async function throwConfetti(from: Element): Promise<void> {
  const { left, top, width, height } = from.getBoundingClientRect();
  const style = getComputedStyle(from);
  const { default: confetti } = await import('canvas-confetti');
  await confetti({
    colors: COLORS.map((name) => style.getPropertyValue(name)),
    disableForReducedMotion: true,
    origin: { x: (left + width / 2) / innerWidth, y: (top + height / 2) / innerHeight },
    particleCount: 60,
    scalar: 0.8,
    spread: 75,
    startVelocity: 28,
    ticks: 110,
  });
}
