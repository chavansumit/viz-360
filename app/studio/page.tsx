import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getStudioData } from "@/lib/db";
import { StudioApp } from "@/components/StudioApp";

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return <StudioApp initialData={getStudioData()} userName={session.name} />;
}
