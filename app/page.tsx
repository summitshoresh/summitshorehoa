import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { homePath } from "@/lib/permissions";

export default async function Home() {
  redirect(homePath((await requireUser()).role));
}
