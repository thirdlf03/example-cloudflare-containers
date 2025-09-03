import { Container, getRandom } from "@cloudflare/containers";

const INSTANCE_COUNT = 3;

export class Backend extends Container {
  defaultPort = 8080; // pass requests to port 8080 in the container
  sleepAfter = "2h"; // only sleep a container if it hasn't gotten requests in 2 hours
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    
    // Handle WebSocket requests
    if (url.pathname.startsWith("/ws/")) {
      // Check if this is a WebSocket upgrade request
      const upgradeHeader = request.headers.get("Upgrade");
      if (upgradeHeader === "websocket") {
        // Forward WebSocket requests to a container instance
        const containerInstance = await getRandom(env.BACKEND, INSTANCE_COUNT);
        return containerInstance.fetch(request);
      }
    }
    
    // Handle API requests
    if (url.pathname.startsWith("/api")) {
      // note: "getRandom" to be replaced with latency-aware routing in the near future
      const containerInstance = await getRandom(env.BACKEND, INSTANCE_COUNT);
      return containerInstance.fetch(request);
    }

    // Handle health check
    if (url.pathname === "/health") {
      const containerInstance = await getRandom(env.BACKEND, INSTANCE_COUNT);
      return containerInstance.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};