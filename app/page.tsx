import { redirect } from "next/navigation";

// The app opens on the review screen, like the prototype.
export default function Home() {
  redirect("/review");
}
