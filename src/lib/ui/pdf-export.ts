/** Return a finished download only while its originating data mode remains active. */
export async function preparePdfDownload<T>(
  isCurrent: () => boolean,
  read: () => Promise<T>,
  render: (data: T) => Promise<Blob>,
): Promise<Blob | null> {
  if (!isCurrent()) return null;
  const data = await read();
  if (!isCurrent()) return null;
  const blob = await render(data);
  return isCurrent() ? blob : null;
}
