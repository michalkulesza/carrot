self.addEventListener("notificationclick", (event) => {
  // Don't close — leave it in the OS notification centre for history
  // Only same-origin targets: resolve against our origin and reject anything that leaves it.
  let url = "/";
  try {
    const target = new URL(event.notification.data?.url || "/", self.location.origin);
    if (target.origin === self.location.origin) {
      url = target.pathname + target.search + target.hash;
    }
  } catch {
    // Malformed URL: fall back to the app root.
  }
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      if (list.length > 0) {
        list[0].postMessage({ type: "TIMER_NAVIGATE", url });
        return list[0].focus();
      }
      return clients.openWindow(url);
    })
  );
});
