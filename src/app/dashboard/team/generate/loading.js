import { PageSkeleton } from '@/components/SkeletonPulse';

export default function Loading() {
  return <PageSkeleton variant="form" count={6} />;
}
