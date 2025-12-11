/**
 * Generates a default SVG avatar with initials
 */
export function generateAvatarSVG(initials: string, size: number = 256): string {
  // Get colors from CSS variables
  const mainColor = typeof window !== 'undefined'
    ? getComputedStyle(document.documentElement).getPropertyValue('--main').trim() || '#EB6D00'
    : '#EB6D00';
  const textColor = typeof window !== 'undefined'
    ? getComputedStyle(document.documentElement).getPropertyValue('--background').trim() || '#1f1f1f'
    : '#1f1f1f';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <rect width="100%" height="100%" fill="${mainColor}"/>
      <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
        font-family="system-ui, -apple-system, Segoe UI" font-size="${size * 0.375}" font-weight="bold" fill="${textColor}">${initials}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/**
 * Gets the avatar URL, either from profile or generates default SVG
 */
export function getAvatarUrl(
  avatarPath: string | null | undefined,
  firstName: string,
  lastName: string,
  apiBase: string = 'http://localhost:8082'
): string {
  if (avatarPath) {
    return `${apiBase}${avatarPath}`;
  }
  
  const initials = `${firstName[0] || ''}${lastName[0] || ''}`.toUpperCase();
  return generateAvatarSVG(initials);
}
