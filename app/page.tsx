import { redirect } from "next/navigation";

export default function Home() {
  redirect("/chat"); // middleware sends logged-out users to /login
}
