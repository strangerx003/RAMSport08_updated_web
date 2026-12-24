import { requirePageAdmin } from "@/server/page-guard";

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  await requirePageAdmin();
  return children;
}
