import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// List of valid routes in the application
const validRoutes = [
  '/',
  '/profile',
  '/chats',
  '/groups',
  '/chat',
];

// Routes that use dynamic segments (we'll check these separately)
const dynamicRoutePatterns = [
  /^\/profile\/\d+$/, // /profile/[id]
  /^\/posts\/\d+$/,   // /posts/[id]
];

/**
 * Checks if a route is valid
 */
function isValidRoute(pathname: string): boolean {
  // Check exact matches
  if (validRoutes.includes(pathname)) {
    return true;
  }

  // Check dynamic route patterns
  for (const pattern of dynamicRoutePatterns) {
    if (pattern.test(pathname)) {
      return true;
    }
  }

  // Allow Next.js internal routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/uploads') ||
    pathname === '/favicon.ico'
  ) {
    return true;
  }

  return false;
}

/**
 * Finds the closest valid route based on the invalid path
 * For example: /postsjdfbksjbfksjdf -> /posts
 */
function findClosestValidRoute(pathname: string): string {
  // Try to find a valid route that the pathname starts with
  for (const route of validRoutes) {
    if (route !== '/' && pathname.startsWith(route)) {
      return route;
    }
  }

  // Check if it looks like a profile route
  const profileMatch = pathname.match(/^\/profile\/(.+)$/);
  if (profileMatch) {
    const id = profileMatch[1];
    if (/^\d+$/.test(id)) {
      return pathname; // Valid profile route
    }
    return '/profile';
  }

  // Check if it looks like a post detail route
  const postMatch = pathname.match(/^\/posts\/(.+)$/);
  if (postMatch) {
    const id = postMatch[1];
    if (/^\d+$/.test(id)) {
      return pathname; // Valid post route
    }
    return '/';
  }

  // Default to home
  return '/';
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip middleware for valid routes
  if (isValidRoute(pathname)) {
    return NextResponse.next();
  }

  // Invalid route - silently redirect to closest valid route
  const closestRoute = findClosestValidRoute(pathname);
  const url = request.nextUrl.clone();
  url.pathname = closestRoute;
  // Don't add any query params, just redirect silently

  // Redirect to valid route
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api (API routes)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api|_next/static|_next/image|favicon.ico).*)',
  ],
};

