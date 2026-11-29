import "./globals.css";

export const metadata = {
  title: "PriceScope — Competitor Price Monitoring",
  description: "High-precision, bounded price observation and competitor tracking.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#090a0f] text-[#f4f5f8] antialiased selection:bg-blue-600 selection:text-white">
        {children}
      </body>
    </html>
  );
}
