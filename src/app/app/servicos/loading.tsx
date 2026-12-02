import { Topbar } from "@/components/shell/topbar";
import { LinhasSkeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <>
      <Topbar titulo="Serviços" />
      <main className="mx-auto w-full max-w-6xl p-4 sm:p-6 lg:p-8">
        <LinhasSkeleton linhas={4} />
      </main>
    </>
  );
}
