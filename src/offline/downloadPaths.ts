/**
 * The file's own name, from a saved address. An app update can move the app's private folder (iOS does it every
 * time), so a downloaded file is found again by its name in wherever the folder is now, not by the saved address.
 */
export function fileNameOf(uri: string): string {
  const name = uri.split(/[?#]/)[0].split('/').filter(Boolean).pop() ?? '';
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
