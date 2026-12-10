/** Geographic name for administrative interfaces; consumer branding stays in display_name. */
export function geographicMarketName(displayName: string): string {
  return displayName.replace(/\s+For Lease$/i, "");
}
