import { redirect } from "next/navigation";

export default function CoupleRedirect() {
  redirect("/invitations?cat=couple");
}

