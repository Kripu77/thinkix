export async function setup() {
  if (!process.env.TEST_DATABASE_URL) return;
  process.env.DATABASE_URL_UNPOOLED = process.env.TEST_DATABASE_URL;
  await import('../../app/api/db/migrate');
}
