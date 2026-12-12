import type { Metadata } from "next";
import "./style.css";
export const metadata: Metadata = {
  title: "On Our Block · Oakwood",
  description: "Borrow, share and make things happen with your neighbors.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
