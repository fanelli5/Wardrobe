import type { Item } from '../domain/types';
import { useObjectUrl } from '../hooks/useObjectUrl';

/** List-size image of an item: the cutout thumbnail when ready, else the photo thumbnail. */
export function ItemThumb({ item, className }: { item: Item; className?: string }) {
  const url = useObjectUrl(item.thumb);
  const isPhoto = item.cutoutStatus !== 'done';
  return url ? <img src={url} alt="" draggable={false} className={(isPhoto ? 'full ' : '') + (className ?? '')} /> : null;
}

export function ItemTile({ item }: { item: Item }) {
  return (
    <div className={'ph' + (item.cutoutStatus === 'pending' ? ' pending' : '')}>
      <ItemThumb item={item} />
    </div>
  );
}
