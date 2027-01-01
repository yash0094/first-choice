import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'CareerDesk | GCB Career Ecosystem', description: 'Build a stronger career with professional resumes, interview preparation and career resources.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
