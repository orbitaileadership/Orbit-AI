import { materialType } from '@/lib/courses/file-display';
import { HubIcon } from './course-hub-icons';

/** File-type tile: a colour tells PDFs, documents, slides, sheets and images apart; the name beside it has the type. */
export function FileTile({ name, kind, size = 40 }: { name: string; kind?: string; size?: number }) {
  const type = { images: 'img', pdf: 'pdf', docs: 'doc', slides: 'ppt', sheets: 'xls', other: 'other' }[materialType({ name, kind })];
  return <span aria-hidden className={`ft ft-${type} grid shrink-0 place-items-center rounded-xl`} style={{ width: size, height: size }}><HubIcon name="file" size={size * 0.55} /></span>;
}
