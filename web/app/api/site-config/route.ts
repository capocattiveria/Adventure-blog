import { NextResponse } from 'next/server';
import { getSiteConfig } from '@/lib/siteConfig';

// Exposes the server-only YAML config to Client Components (which can't
// touch fs directly), e.g. the dashboard header and the login form title.
export async function GET() {
  return NextResponse.json(getSiteConfig());
}
