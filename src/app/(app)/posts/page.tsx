import { redirect } from "next/navigation";

// Preserve bookmarks to the former library.
export default function PostsPage() {
  redirect("/dashboard");
}
