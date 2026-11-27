import { requirePageUser } from '@/lib/auth';
import { isPro } from '@/lib/entitlement';
import { PageHeading } from '@/components/ui';
import { ExerciseLibrary } from '@/components/exercise-library';
export const metadata = { title: 'Practice studio' };
export default async function Practice({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const user = await requirePageUser();
  const { category } = await searchParams;
  return (
    <>
      <PageHeading
        eyebrow="THE PRACTICE STUDIO"
        title="Find your next good conversation."
        description="Real-world prompts. A moment to prepare. A chance to get clearer."
      />
      <ExerciseLibrary pro={isPro(user)} initialCategory={category || 'All exercises'} />
    </>
  );
}
