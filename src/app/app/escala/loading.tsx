import { Topbar } from "@/components/shell/topbar";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <>
      <Topbar titulo="Escala" />
      <main className="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8">
        <Skeleton className="h-96 w-full" />
      </main>
    </>
  );
}
