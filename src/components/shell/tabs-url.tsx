import Link from "next/link";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type AbaDescritor = {
  valor: string;
  rotulo: string;
  href: string;
};

export function TabsUrl({
  abaAtiva,
  abas,
}: {
  abaAtiva: string;
  abas: AbaDescritor[];
}) {
  return (
    <Tabs value={abaAtiva} className="w-full">
      <TabsList className="h-auto w-full justify-start overflow-x-auto p-1 sm:w-auto">
        {abas.map((a) => (
          <TabsTrigger key={a.valor} value={a.valor} asChild>
            <Link href={a.href}>{a.rotulo}</Link>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
