export const createRandomId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;


const randomByte = (): number => {
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto;
  if (cryptoApi?.getRandomValues) return cryptoApi.getRandomValues(new Uint8Array(1))[0] ?? 0;

  return Math.floor(Math.random() * 256);
};

/** RFC 4122 v4 UUID that also works where `crypto.randomUUID` doesn't (insecure http, old Safari, React Native). */
export const createUuid = (): string => {
  const bytes = Array.from({ length: 16 }, randomByte);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0"));

  return [hex.slice(0, 4), hex.slice(4, 6), hex.slice(6, 8), hex.slice(8, 10), hex.slice(10)]
    .map((part) => part.join(""))
    .join("-");
};
