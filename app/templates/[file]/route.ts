import { listBoardFiles } from '@/features/templates/list';

export const dynamic = 'force-static';
export const dynamicParams = false;

export const generateStaticParams = () => listBoardFiles().map((file) => ({ file }));

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const board = await import(`@/features/templates/boards/${file}.json`);
  return Response.json(board.default.elements);
}
