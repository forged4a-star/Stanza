/** In the browser an export is downloaded straight away; there is no gallery. */
export async function saveToGallery(_uri: string): Promise<boolean> {
  return false;
}
export async function shareVideo(_uri: string, _mime: string): Promise<void> {}
export const savesToGallery = false;
