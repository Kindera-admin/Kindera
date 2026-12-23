import { cldImage } from '@/lib/cloudinary';
import { cn } from '@/lib/utils';

// An organisation or person: their picture, or their initial on a coloured tile.
// className gives the size, shape and the tile's colours.
export default function Avatar({ name, src, initials, className }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={cldImage(src, 160)} alt="" loading="lazy" decoding="async" className={cn('shrink-0', className, 'border border-gray-200 bg-white bg-none object-contain p-0.5')} />;
  }
  return (
    <div aria-hidden="true" className={cn('flex shrink-0 items-center justify-center font-bold', className)}>
      {initials || (name || '?').trim().charAt(0).toUpperCase()}
    </div>
  );
}
