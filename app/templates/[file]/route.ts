import { listBoardFiles } from '@/features/templates/list';
import { readBoardFile } from '@/features/templates/read-board-file';

export const dynamic = 'force-static';
export const dynamicParams = false;

export const generateStaticParams = () => listBoardFiles().map((file) => ({ file }));

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return Response.json(await readBoardFile(file));
}
