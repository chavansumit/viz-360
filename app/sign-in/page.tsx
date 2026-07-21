import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { SignIn } from "@/components/SignIn";

export default async function SignInPage() {
  if (await getSession()) redirect("/studio");
  return <SignIn />;
}
