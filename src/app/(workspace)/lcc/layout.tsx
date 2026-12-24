import { requireAnyPageModule } from "@/server/page-guard";

export default async function LccLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requireAnyPageModule(["lcc-pm", "lcc-cm"]);
  return children;
}
