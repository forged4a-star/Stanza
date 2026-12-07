/** Browsers keep showing the last frame during bursts instead; no stills are made. */
export async function stillFrame(_uri: string, _seconds: number): Promise<string | null> {
  return null;
}
