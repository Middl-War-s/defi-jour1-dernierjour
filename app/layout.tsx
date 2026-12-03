export const metadata = {
  title: "DefiRH Backend",
  description: "Backend Next.js + Supabase pour DefiRH",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
