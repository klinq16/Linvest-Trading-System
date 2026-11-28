export function reportURL(value, origin) {
  const url = new URL(value);
  if (url.origin !== new URL(origin).origin || url.username || url.password || url.hash ||
      !/^\/report\/[A-Z0-9]{2,12}$/.test(url.pathname) ||
      !/^[a-f0-9]{32}$/.test(url.searchParams.get("snapshot") || "") ||
      url.searchParams.get("render") !== "1" ||
      [...url.searchParams.keys()].some(k => !["snapshot", "render"].includes(k))) {
    throw new Error("Invalid report URL");
  }
  return url.href;
}
