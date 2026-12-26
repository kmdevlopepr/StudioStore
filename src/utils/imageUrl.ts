const SOURCE_IMAGE_PREFIX = '/src/assets/images/';

export function localImageUrl(filename: string): string {
  return `${import.meta.env.BASE_URL}src/assets/images/${filename}`;
}

export function resolveImageUrl(url: string): string {
  return url.startsWith(SOURCE_IMAGE_PREFIX)
    ? `${import.meta.env.BASE_URL}${url.slice(1)}`
    : url;
}
