import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default async function Page() {
  redirect((await getSession()) ? "/studio" : "/sign-in");
}
